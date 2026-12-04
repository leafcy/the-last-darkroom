// Safelight multiply layer (ambience only). Drawn with MULTIPLY blending as the last full-screen layer,
// under the interactive outlines (tech.md; design.md render order). Output = tint colour; MULTIPLY
// makes the scene dimmer and redder, never brighter, so clue luminance order is preserved.
precision mediump float;

uniform vec2 resolution;      // canvas size in px (provided by Phaser's Shader object)
uniform float uIntensity;     // 0..1 fade-in over SAFELIGHT_FADE_S; 0 = no tint at all
uniform float uFlicker;       // 0..1 tier-4 brightening at the lamp (steady glow when reduced motion)
uniform vec2 uLamp;           // lamp position in px, y from the top
uniform float uRadius;        // falloff radius in px
uniform float uMidStop;
uniform float uBoost;
uniform vec3 uCentre;
uniform vec3 uMid;
uniform vec3 uEdge;

void main() {
  vec2 p = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y);
  float f = clamp(length(p - uLamp) / uRadius, 0.0, 1.0);
  vec3 tint = f < uMidStop
    ? mix(uCentre, uMid, f / uMidStop)
    : mix(uMid, uEdge, (f - uMidStop) / (1.0 - uMidStop));
  tint = min(tint + uFlicker * uBoost * (1.0 - f), vec3(1.0));
  gl_FragColor = vec4(mix(vec3(1.0), tint, uIntensity), 1.0);
}
