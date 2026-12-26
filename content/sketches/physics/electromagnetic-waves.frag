#ifdef GL_ES
precision mediump float;
#endif

uniform vec3 color;
// particle position in physical pixels, from the bottom-left corner
uniform vec2 particle;
uniform float pixelDensity;

// x goes from 0 to 1 across the width of the line
varying vec2 vTexCoord;

void main() {
    // distance from the middle of the line: 0 in the middle, 1 on the edges
    float d = abs(vTexCoord.x * 2.0 - 1.0);
    // thin bright core, plus a soft glow that fades out at the edges
    float core = exp(-80.0 * d * d);
    float glow = 0.15 * exp(-1.0 * d * d) * (2.0 - d);
    // fade out near the particle, or all the lines would add up to white and hide it
    float fade = smoothstep(8.0, 30.0, distance(gl_FragCoord.xy, particle) / pixelDensity);
    gl_FragColor = vec4(color * (core + glow) * fade, 1.0);
}
