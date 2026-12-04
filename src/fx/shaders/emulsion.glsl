uniform float uDevTime;       // seconds in the developer (agitation already applied)
uniform float uFogRamp;
uniform float uExposureGain;
uniform float uPlateDensity;
uniform float uClueToneLift;
uniform float uLatentSpread;  // seconds of head start for deep shadows (latent image)
uniform float uOverDarken;
uniform float uClueRamp;
uniform float uClueGhost;
uniform vec4  uDodgeGlass;    // inner glass min and max, frame UV
uniform float uDodgeCoverage;
uniform vec3  uDodgeBand;     // min, max, soft; min < 0 disables dodging
uniform float uDodgeLighten;
uniform float uGrain;
uniform float uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float filmGrain(vec2 local) {
  return (hash(floor(local * vec2(900.0, 600.0)) + uTime) - 0.5) * uGrain;
}

// timing: reveal start, peak start, peak end, fog start.
float plateTone(float L, vec2 local, vec4 timing, float grain) {
  float e = 1.0 - L;
  if (uDodgeBand.x >= 0.0) {
    // Lift the glass tones across the pane. The disc still scores against
    // the target region, but its silhouette does not print as a bright circle.
    vec2 distanceToEdge = min(local - uDodgeGlass.xy, uDodgeGlass.zw - local);
    float glass = smoothstep(0.0, 0.032, min(distanceToEdge.x, distanceToEdge.y));
    float shade = smoothstep(0.0, uDodgeBand.x, uDodgeCoverage);
    float excess = smoothstep(uDodgeBand.y, 1.0, uDodgeCoverage);
    e *= 1.0 - glass * (uDodgeLighten * shade + 0.48 * excess);
  }
  float tEff = uDevTime + e * uLatentSpread;
  float p = smoothstep(timing.x, timing.y, tEff);
  float ink = e * p * uExposureGain * uPlateDensity;
  ink *= 1.0 + uOverDarken * smoothstep(timing.z, timing.w, uDevTime);
  float fog = smoothstep(timing.w, timing.w + uFogRamp, uDevTime);
  ink = mix(ink, 1.0, fog);
  return 1.0 - clamp(ink + grain, 0.0, 1.0);
}

// Returns the clue luminance and visible fraction of its original alpha.
vec2 clueTone(float L, vec4 timing, float grain) {
  float ghost = uClueGhost * smoothstep(timing.x, timing.y, uDevTime);
  float ramp = smoothstep(timing.y - uClueRamp, timing.y, uDevTime);
  float vis = max(ghost, ramp);
  float lose = smoothstep(timing.z, timing.w, uDevTime);
  if (uClueToneLift > 0.0) {
    // The cuff detail crosses half contrast at both scoring boundaries.
    vis = smoothstep(timing.x, 2.0 * timing.y - timing.x, uDevTime);
    lose = smoothstep(2.0 * timing.z - timing.w, timing.w, uDevTime);
  }
  vis *= 1.0 - lose;
  if (uDodgeBand.x >= 0.0) {
    float cov = uDodgeCoverage;
    float soft = uDodgeBand.z;
    vis *= smoothstep(uDodgeBand.x - soft, uDodgeBand.x, cov) * (1.0 - smoothstep(uDodgeBand.y, uDodgeBand.y + soft, cov));
  }
  float printTone = mix(L, 1.0, uClueToneLift);
  return vec2(clamp(printTone * (1.0 - 0.5 * lose) + grain * 0.5, 0.0, 1.0), vis);
}

float filmLuma(vec4 src) {
  return dot(src.rgb / max(src.a, 0.002), vec3(0.299, 0.587, 0.114));
}
