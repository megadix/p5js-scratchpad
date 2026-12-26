(() => {
  // Menu drawer
  const toggle = document.getElementById('menu-toggle');
  const menu = document.getElementById('menu');
  const content = document.getElementById('content');

  function setMenu(open) {
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', open);
    content.inert = open;
    if (open) {
      menu.querySelector('summary').focus();
    }
  }

  toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  document.getElementById('backdrop').addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') setMenu(false);
  });
  matchMedia('(min-width: 1024px)').addEventListener('change', () => setMenu(false));

  // Custom controls are written in the sketch's HTML, which ends up in the Info dialog: move them out
  const panel = document.getElementById('sketch-controls');
  if (panel) {
    const controls = document.getElementById(panel.dataset.controls);
    if (controls) panel.appendChild(controls);
    else console.warn(`custom-controls: no element with id "${panel.dataset.controls}"`);
  }

  // Sketch pages only. Every sketch declares `let instance = new p5(...)`
  const stage = document.getElementById('stage');
  if (!stage || typeof instance === 'undefined') return;

  const pause = document.getElementById('pause');
  const info = document.getElementById('info');
  let resumeOnClose = false;

  // p5 listens on window: keep taps and clicks on the page's controls away from the sketch
  for (const type of ['mousedown', 'click', 'dblclick', 'touchstart', 'wheel']) {
    document.body.addEventListener(type, e => {
      if (!stage.contains(e.target)) e.stopPropagation();
    }, {passive: true});
  }
  document.body.addEventListener('keydown', e => {
    if (info.open || document.body.classList.contains('menu-open')) {
      if (e.key === 'Escape') setMenu(false);
      e.stopPropagation();
    }
  });

  const updateLabel = () => {
    if (pause) pause.textContent = instance.isLooping() ? 'Pause' : 'Play';
  };

  function resume() {
    // Otherwise the first frameRate() after a pause is near zero, which breaks the physics
    instance._lastFrameTime = performance.now() - 1000 / 60;
    instance.loop();
  }

  document.getElementById('reset').addEventListener('click', () => location.reload());

  document.getElementById('info-open').addEventListener('click', () => {
    resumeOnClose = instance.isLooping();
    instance.noLoop();
    info.showModal();
  });
  info.addEventListener('click', e => {
    if (e.target === info || e.target.closest('[data-close]')) info.close();
  });
  info.addEventListener('close', () => {
    if (resumeOnClose) resume();
    updateLabel();
  });

  if (pause) {
    pause.addEventListener('click', () => {
      if (instance.isLooping()) instance.noLoop();
      else resume();
      updateLabel();
    });
    // Some sketches start and stop from the keyboard
    document.addEventListener('keyup', updateLabel);
  }

  // Numbers the stylesheet needs to keep the whole sketch and its buttons on screen
  function fit() {
    const below = document.querySelector('.toolbar').offsetHeight;
    stage.style.setProperty('--ratio', instance.width / instance.height);
    stage.style.setProperty('--chrome', `${stage.getBoundingClientRect().top + scrollY + below + 8}px`);
  }

  // Move the canvas into the page once p5 has run setup()
  (function attach() {
    if (!instance._setupDone || !instance.canvas) {
      requestAnimationFrame(attach);
      return;
    }
    stage.appendChild(instance.canvas);
    fit();
    addEventListener('resize', fit);
    if (instance.mouseWheel) {
      stage.addEventListener('wheel', e => e.preventDefault(), {passive: false});
    }
    if (pause) {
      pause.disabled = false;
      updateLabel();
    }
  })();
})();
