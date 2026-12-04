precision mediump float;

varying vec2 fragCoord;
uniform vec2 resolution;
uniform sampler2D iChannel0;
uniform sampler2D iChannel1;
uniform vec4 uPlateTiming;
uniform vec4 uClueTiming;
uniform float uClueEnabled;
uniform vec4 uCrop;
uniform vec3 uPaper;
uniform vec3 uBathTint;
uniform vec4 uPose;         // projected width, height, skew, slope
uniform vec4 uSurface;      // perspective, curl, near liquid edge, held

// EMULSION

float sag(vec2 uv) {
  float loose = 1.0 - uv.x;
  return uSurface.y * loose * loose * (0.4 + 0.6 * uv.y);
}

// Recover continuous paper coordinates on the curved, foreshortened face.
vec2 paperUV(vec2 p) {
  vec2 uv = p / uPose.xy + 0.5;
  for (int i = 0; i < 3; i++) {
    uv.x = 0.5 + (p.x - uPose.z * (uv.y - 0.5)) / (uPose.x * (1.0 + uSurface.x * (uv.y - 0.5)));
    uv.y = 0.5 + (p.y - uPose.w * (uv.x - 0.5) - sag(uv)) / uPose.y;
  }
  return uv;
}

float distanceInside(vec2 uv) {
  vec2 d = min(uv, 1.0 - uv) * uPose.xy;
  return min(d.x, d.y);
}

void main() {
  vec2 p = vec2(fragCoord.x, resolution.y - fragCoord.y) - resolution * 0.5;
  vec2 uv = paperUV(p);
  float edge = distanceInside(uv);
  float face = smoothstep(-0.8, 0.6, edge);
  float thickness = smoothstep(-0.8, 0.45, distanceInside(paperUV(p - vec2(-0.6, 1.25))));
  float water = 1.0 - uSurface.w;
  // Keep the original tray artwork in front, including its bright inner lip.
  float rim = uSurface.z + p.x * 0.018;
  float opening = mix(1.0, 1.0 - smoothstep(rim - 0.7, rim + 0.35, p.y), water);
  if (opening < 0.001) { gl_FragColor = vec4(0.0); return; }

  // The lamp is above and right of the bench. The floating paper casts a close shadow below-left.
  float shadow = water * 0.32 * smoothstep(-3.6, 0.8, distanceInside(paperUV(p - vec2(-2.3, 2.2))));
  vec4 color = vec4(vec3(0.09, 0.053, 0.035) * shadow, shadow);
  float edgeAlpha = thickness * (1.0 - face);
  color = vec4(vec3(0.46, 0.33, 0.27) * edgeAlpha, edgeAlpha) + color * (1.0 - edgeAlpha);
  if (face > 0.001) {
    vec2 local = clamp(uv, 0.0, 1.0);
    float grain = filmGrain(local);
    float cropEdge = min(local.x - uCrop.x, local.y - uCrop.y);
    cropEdge = min(cropEdge, min(uCrop.x + uCrop.z - local.x, uCrop.y + uCrop.w - local.y));
    float exposed = smoothstep(-0.008, 0.008, cropEdge);
    vec4 plate = texture2D(iChannel0, local);
    vec3 emulsion = mix(uPaper, vec3(plateTone(filmLuma(plate), local, uPlateTiming, grain)), plate.a * exposed);
    if (uClueEnabled > 0.5) {
      vec4 clue = texture2D(iChannel1, local);
      vec2 tone = clueTone(filmLuma(clue), uClueTiming, grain);
      emulsion = mix(emulsion, vec3(tone.x), clue.a * tone.y * exposed);
    }

    // One coherent coat over emulsion and paper margin. A lifted curl catches a broader highlight.
    float normalLight = mix(0.89 + local.x * 0.10, 0.83 + local.x * 0.15 - 0.07 * local.y, uSurface.w);
    float reflected = (local.y - (0.23 + 0.24 * local.x + 0.16 * sag(local) / uPose.y));
    float sheen = exp(-reflected * reflected * mix(530.0, 140.0, uSurface.w)) * mix(0.072, 0.15, uSurface.w);
    float grazing = (1.0 - smoothstep(0.25, 2.0, edge)) * max(local.x, 1.0 - local.y) * 0.18;
    float submerged = water * smoothstep(rim - 5.2, rim - 0.4, p.y);
    vec3 surface = mix(emulsion * normalLight, emulsion * normalLight * uBathTint, 0.35 * water + submerged * 0.6);
    surface += vec3(1.0, 0.83, 0.67) * (sheen + grazing) * (1.0 - submerged * 0.65);
    color = vec4(clamp(surface, 0.0, 1.0) * face, face) + color * (1.0 - face);
  }
  gl_FragColor = color * opening;
}
