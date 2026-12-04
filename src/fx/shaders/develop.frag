// Development shader (design.md "Rendering: the development effect"; Req 1.3, 1.8, 6.1–6.4).
// Input pixel = the composited frame layer (what the negative would project). Output = what the paper shows
// after `uDevTime` seconds in the developer. Uniform names follow the darkroom concept.
#define SHADER_NAME DEVELOP_FS
precision mediump float;

uniform sampler2D uMainSampler;
varying vec2 outTexCoord;

uniform vec4  uRect;          // on-screen rect of the print, 0..1, y from the top: x, y, w, h
uniform float uIsClue;        // 0 = base layer, 1 = clue layer with its own reveal window
uniform float uRevealStart;
uniform float uPeakStart;
uniform float uPeakEnd;
uniform float uFogStart;
uniform vec3 uPaperTint;

// EMULSION

void main() {
  vec4 src = texture2D(uMainSampler, outTexCoord);
  if (src.a < 0.002) { gl_FragColor = vec4(0.0); return; }
  vec2 local = (vec2(outTexCoord.x, 1.0 - outTexCoord.y) - uRect.xy) / uRect.zw;
  vec4 timing = vec4(uRevealStart, uPeakStart, uPeakEnd, uFogStart);
  float grain = filmGrain(local);
  float L = filmLuma(src);
  vec2 tone = uIsClue < 0.5 ? vec2(plateTone(L, local, timing, grain), 1.0) : clueTone(L, timing, grain);
  float alpha = src.a * tone.y;
  gl_FragColor = vec4(uPaperTint * tone.x * alpha, alpha);
}
