const SCREEN_W = 800;
const SCREEN_H = 600;

// width of a field line in pixels, glow included
const LINE_WIDTH = 16;
// approximate distance in pixels between the points of a line
const POINT_SPACING = 8;

// preset modes: particle speed in pixels per second, and at most this fraction of c
const PRESET_SPEED = 120;
const PRESET_MAX_BETA = 0.6;
// "start and stop": the particle goes from -PATH_X to +PATH_X
const PATH_X = 250;
// "start and stop": seconds spent at rest before, accelerating / braking, and at rest after
const REST_BEFORE = 1;
const ACCELERATION_TIME = 0.3;
const REST_AFTER = 4;
// amplitude of the oscillator, in pixels
const AMPLITUDE = 30;
// manual mode: stiffness of the spring pulling the particle to the mouse (higher = less lag)
const SPRING_FREQUENCY = 7;

let instance = new p5(p => {
  // 'manual', 'start-stop' or 'oscillator'
  let mode = 'manual';
  // speed of light (EM waves), in pixels per second
  let c = 200;
  // last known state of the particle
  let lastPosition;
  let lastAcceleration;
  // fixed time step of the simulation, in seconds
  let dt = 1 / 60;
  // simulation time, and real time not yet simulated
  let time = 0;
  let accumulator = 0;
  // where the particle was at each time step, oldest first
  let positionHistory = [];
  // entries older than this can't affect anything on screen
  let maxAge;
  // HTML controls
  let modeSelect;
  let speedSlider;
  let linesSlider;
  let originalCheckbox;
  let correctedCheckbox;
  let particleShader;
  let lineShader;
  // where the mouse or finger last was on the canvas: the particle follows it in manual mode
  let target;
  // velocity of the particle divided by c, at the latest time step
  let lastBeta;
  // simulation time at which the current preset loop started
  let presetStart = 0;

  p.preload = () => {
    particleShader = p.loadShader('/lib/shaders/default.vert', '/lib/shaders/Particles.frag');
    lineShader = p.loadShader('electromagnetic-waves.vert', 'electromagnetic-waves.frag');
  };

  p.setup = () => {
    p.createCanvas(SCREEN_W, SCREEN_H, p.WEBGL);
    // in WEBGL mode (0, 0) is the center of the canvas
    lastPosition = p.createVector(0, 0);
    lastAcceleration = p.createVector(0, 0);
    target = p.createVector(0, 0);
    lastBeta = p.createVector(0, 0);

    modeSelect = document.getElementById('mode');
    speedSlider = document.getElementById('c');
    linesSlider = document.getElementById('lines');
    originalCheckbox = document.getElementById('show-original');
    correctedCheckbox = document.getElementById('show-corrected');
    // time the slowest wave takes to cross the canvas diagonal
    maxAge = Math.hypot(SCREEN_W, SCREEN_H) / Number(speedSlider.min);
    // the browser may keep the previous values after a reload, so read them now
    mode = modeSelect.value;
    c = Number(speedSlider.value);
    modeSelect.addEventListener('change', () => {
      mode = modeSelect.value;
      if (mode === 'manual') {
        // stay where we are until the mouse moves
        target.set(lastPosition.x, lastPosition.y);
      } else {
        restartPreset();
      }
    });
    speedSlider.addEventListener('input', () => {
      c = Number(speedSlider.value);
      if (mode !== 'manual') {
        restartPreset();
      }
    });
    if (mode !== 'manual') {
      restartPreset();
    }
  };

  const presetSpeed = () => Math.min(PRESET_SPEED, PRESET_MAX_BETA * c);

  // duration of one loop of the preset; periodic motions never need to restart
  const presetDuration = () => {
    const travelTime = 2 * PATH_X / presetSpeed();
    if (mode === 'start-stop') {
      return REST_BEFORE + travelTime + ACCELERATION_TIME + REST_AFTER;
    }
    return Infinity;
  };

  // where the particle is, t seconds after the loop started (t < 0 is the past)
  const presetPosition = t => {
    const v = presetSpeed();
    if (mode === 'start-stop') {
      return p.createVector(-PATH_X + startStopDistance(t - REST_BEFORE, v), 0);
    }
    // oscillator: v is the speed at the center, where it is highest
    const w = v / AMPLITUDE;
    return p.createVector(AMPLITUDE * Math.sin(w * t), 0);
  };

  // distance covered s seconds after starting: accelerate, cruise at speed v, brake
  const startStopDistance = (s, v) => {
    const total = 2 * PATH_X;
    const brakingStart = total / v;
    const stop = brakingStart + ACCELERATION_TIME;
    const acceleration = v / ACCELERATION_TIME;
    if (s <= 0) {
      return 0;
    }
    if (s < ACCELERATION_TIME) {
      return acceleration * s * s / 2;
    }
    if (s < brakingStart) {
      return v * (s - ACCELERATION_TIME / 2);
    }
    if (s < stop) {
      return total - acceleration * (stop - s) * (stop - s) / 2;
    }
    return total;
  };

  // velocity / c of the preset motion, from the positions one time step apart
  const presetBeta = t => p5.Vector.sub(presetPosition(t), presetPosition(t - dt)).div(c * dt);

  // start a new loop, with a history as if the particle had always been moving like this.
  // Without it, the jump back to the start would break the field lines
  const restartPreset = () => {
    presetStart = time;
    positionHistory = [];
    for (let k = Math.ceil(maxAge / dt); k > 0; k--) {
      positionHistory.push({ position: presetPosition(-k * dt), beta: presetBeta(-k * dt), time: time - k * dt });
    }
    lastPosition = presetPosition(0);
  };

  const updateTarget = () => {
    // ignore positions outside the canvas, e.g. while using the controls
    if (p.mouseX >= 0 && p.mouseX <= p.width && p.mouseY >= 0 && p.mouseY <= p.height) {
      // the mouse is measured from the top-left corner, WEBGL from the center
      target.set(p.mouseX - p.width / 2, p.mouseY - p.height / 2);
    }
  };
  // p5 sets mouseX / mouseY for touches too
  p.mouseMoved = updateTarget;
  p.mouseDragged = updateTarget;
  p.mousePressed = updateTarget;
  p.touchStarted = updateTarget;
  p.touchMoved = updateTarget;

  const moveParticle = () => {
    if (mode === 'manual') {
      // the mouse pulls the particle with a damped spring, so that its velocity changes smoothly
      const velocity = p5.Vector.mult(lastBeta, c);
      const pull = p5.Vector.sub(target, lastPosition).mult(SPRING_FREQUENCY * SPRING_FREQUENCY);
      // this damping is just enough to never overshoot the target
      const damping = p5.Vector.mult(velocity, 2 * SPRING_FREQUENCY);
      velocity.add(pull.sub(damping).mult(dt));
      // a charged particle is always slower than light
      velocity.limit(0.8 * c);
      lastPosition.add(p5.Vector.mult(velocity, dt));
      lastBeta = velocity.div(c);
    } else {
      if (time - presetStart >= presetDuration()) {
        restartPreset();
      }
      lastPosition = presetPosition(time - presetStart);
      lastBeta = presetBeta(time - presetStart);
    }
  };

  const step = () => {
    time += dt;
    moveParticle();
    positionHistory.push({ position: lastPosition.copy(), beta: lastBeta.copy(), time });
    // oldest first: count the expired entries, then remove them all at once
    // (the entry just added is never expired, so findIndex always finds one)
    const expired = positionHistory.findIndex(entry => entry.time >= time - maxAge);
    if (expired > 0) {
      positionHistory.splice(0, expired);
    }
  };

  p.draw = () => {
    // deltaTime is in milliseconds; capped to avoid a burst of steps after the tab was hidden
    accumulator += Math.min(p.deltaTime, 100) / 1000;
    while (accumulator >= dt) {
      step();
      accumulator -= dt;
    }

    p.background(0);
    // the particle goes last: its full-screen rectangle would hide the lines behind it
    drawFieldLines();
    drawParticle(lastPosition);
  };

  // the history entries used as points of the field lines, newest first
  const sampleHistory = () => {
    // take one entry every `stride` steps: always the same ones, so the lines don't shimmer
    const stride = Math.max(1, Math.round(POINT_SPACING / (c * dt)));
    const newest = positionHistory.length - 1;
    const samples = [];
    for (let i = newest; i >= 0; i--) {
      if (i === newest || Math.round(positionHistory[i].time / dt) % stride === 0) {
        samples.push(positionHistory[i]);
      }
    }
    return samples;
  };

  // relativistic aberration: turns a direction (unit vector) seen by the particle
  // into the direction seen on screen, for a particle moving with velocity beta = v / c
  const aberrate = (dirX, dirY, beta) => {
    const inverseGamma = Math.sqrt(1 - beta.x * beta.x - beta.y * beta.y);
    const dot = beta.x * dirX + beta.y * dirY;
    // 1 / (1 + inverseGamma) is gamma / (gamma + 1)
    const along = 1 + dot / (1 + inverseGamma);
    return {
      x: (dirX * inverseGamma + beta.x * along) / (1 + dot),
      y: (dirY * inverseGamma + beta.y * along) / (1 + dot)
    };
  };

  const drawFieldLines = () => {
    const samples = sampleHistory();
    if (samples.length < 2) {
      return;
    }

    p.push();
    p.blendMode(p.ADD);
    p.noStroke();
    p.shader(lineShader);
    const density = p.pixelDensity();
    lineShader.setUniform('pixelDensity', density);
    lineShader.setUniform('particle', [
      (lastPosition.x + p.width / 2) * density,
      (p.height / 2 - lastPosition.y) * density
    ]);
    p.textureMode(p.NORMAL);

    const lineCount = Number(linesSlider.value);
    const angleStep = p.TWO_PI / lineCount;

    // one pass of field lines, with or without the aberration correction
    const drawLines = (color, corrected) => {
      lineShader.setUniform('color', color);
      for (let line = 0; line < lineCount; line++) {
        drawLine(line * angleStep, corrected);
      }
    };

    const drawLine = (angle, corrected) => {
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);

      // each field dot left the particle at `sample.time` and moves at speed c
      const points = [];
      for (const sample of samples) {
        const distance = c * (time - sample.time);
        const direction = corrected ? aberrate(dirX, dirY, sample.beta) : { x: dirX, y: dirY };
        const x = sample.position.x + direction.x * distance;
        const y = sample.position.y + direction.y * distance;
        points.push({ x, y });
        // stop at the first point outside the canvas
        if (Math.abs(x) > p.width / 2 + LINE_WIDTH || Math.abs(y) > p.height / 2 + LINE_WIDTH) {
          break;
        }
      }

      // the line is a ribbon: two vertices per point, on opposite sides of it
      p.beginShape(p.TRIANGLE_STRIP);
      points.forEach((point, i) => {
        const previous = points[Math.max(i - 1, 0)];
        const next = points[Math.min(i + 1, points.length - 1)];
        const tx = next.x - previous.x;
        const ty = next.y - previous.y;
        const length = Math.hypot(tx, ty) || 1;
        // perpendicular to the line, half a line width long
        const nx = -ty / length * LINE_WIDTH / 2;
        const ny = tx / length * LINE_WIDTH / 2;
        p.vertex(point.x + nx, point.y + ny, 0, 0, 0);
        p.vertex(point.x - nx, point.y - ny, 0, 1, 0);
      });
      p.endShape();
    };

    // original lines, without aberration: fainter orange, drawn first
    if (originalCheckbox.checked) {
      drawLines([0.45, 0.2, 0.05], false);
    }
    if (correctedCheckbox.checked) {
      drawLines([0.25, 0.6, 1], true);
    }
    p.pop();
  };

  // the glow is two shader "particles" in the same place: a small bright core and a wide faint halo
  const drawParticle = (position) => {
    // shader coordinates: (0, 0) is bottom-left, y goes up, both axes are divided by the width
    const x = (position.x + p.width / 2) / p.width;
    const y = (p.height / 2 - position.y) / p.width;

    p.push();
    // add the light to what is already drawn, instead of covering it with black
    p.blendMode(p.ADD);
    p.noStroke();
    p.shader(particleShader);
    // shaders work in physical pixels (gl_FragCoord), not in canvas units
    particleShader.setUniform('resolution', [p.width * p.pixelDensity(), p.height * p.pixelDensity()]);
    particleShader.setUniform('partCount', 2);
    //                                      core         halo
    particleShader.setUniform('particles', [x, y,        x, y]);
    particleShader.setUniform('partColors', [1, 1, 0.5,  0.6, 0.5, 0]);
    particleShader.setUniform('partFalloff', [600,      50]);
    particleShader.setUniform('partHalo', [1,            1]);
    // default.vert stretches this rectangle over the whole canvas
    p.rect(0, 0, 1, 1);
    p.pop();
  };

});
