# Design Document — darkroom-core

## Overview

One Phaser game, five scenes, one in-memory `GameState`. All darkroom rules live in pure TypeScript systems driven by validated JSON. Photographs are **composited at runtime** from shared layers (no real photography), then rendered through a small WebGL shader that makes them surface in the tray. A Node script and property tests reuse the same systems to prove the game is always solvable; Kiro hooks run them automatically.

```mermaid
flowchart LR
  subgraph Data["src/data (JSON + schemas)"]
    FR[frames/*.json] ; PZ[puzzles/*.json] ; HN[hints.json] ; SY[story.json]
  end
  T[config/tuning.ts]
  subgraph Systems["systems/ (pure TS)"]
    GS[GameState] ; PSM[PaperStateMachine] ; CB[ChemistryBudget]
    CG[ClueGraph] ; PE[PrintEvaluator] ; HD[HintDirector]
  end
  subgraph Render["Phaser"]
    FC[photo/FrameComposer] --> NM[NegativeMaker] & CS[ContactSheetMaker]
    FX[fx/DevelopPipeline]
    ST[stations/*] ; AU[AudioDirector] ; UI[ui/*]
  end
  FR --> FC
  PZ & HN & SY --> GS
  T --> Systems & Render
  GS <--> PSM & CB & CG & HD
  PSM --> PE --> CG
  ST -- input --> GS
  GS -- events --> ST & FX & AU & UI
  CK[scripts/check-puzzles.ts] --> Systems
  PBT[tests/properties] --> Systems
```

## Scenes

| Scene | Responsibility | Req |
|---|---|---|
| `BootScene` | WebGL check (fallback message), load manifest + fonts | 17.4 |
| `PreloadScene` | Load assets; progress = film drawn from a canister | 4.1, 17.2 |
| `TitleScene` | Title develops in a tray; "Enter the darkroom"; mute; unlock audio | 4.2, 15.3 |
| `DarkroomScene` | The single screen: opening hook, stations, puzzles, climax | 1–8, 10–14 |
| `EndingScene` | Watch match, signature develops, door, whiteout, credits, stamp | 9 |

### DarkroomScene layout (1280×720 logical; coordinates in `tuning.ts` → `LAYOUT`)

```
┌───────────────────────────────────────────────────────────────┐
│ [Clue board + pins]      [Safelight]       [Shelf: radio,     │
│                                             reserve bottle] [Door]│
│ [Contact sheet]   [Enlarger: lamp, easel(tape), crop, disc,   │
│                    overlay carrier]                           │
│ [Loupe] [Developer] [Stop] [Fixer]  [Chem bottle]   [Watch]   │
└───────────────────────────────────────────────────────────────┘
```

Render order: room → stations → sheets → notes → **safelight multiply tint (ambience only)** → outlines (above tint so they keep luminance) → mute icon → tool cursor.

## Opening sequence (Req 4)

```mermaid
sequenceDiagram
  participant P as Player
  participant D as DarkroomScene
  participant G as GameState
  P->>D: Enter the darkroom
  D->>D: black, sfx_enlarger click, safelight fade (SAFELIGHT_FADE_S)
  D->>G: spawnSheet(f14a, oldCrop, state=developing, scripted=true)
  D->>D: print surfaces by itself; "Who was cut out?" develops at the edge
  D->>G: startWatch(); outline(tongs, stopTray)
  P->>D: lift sheet with tongs → stop → fixer
  G-->>D: fixed → pin to board → outline(contactSheet, enlarger)
```

The scripted opening sheet uses the same pipeline with a fixed `t` curve, so it is identical to a player print.

## Systems

### PaperStateMachine (Req 1)

```mermaid
stateDiagram-v2
  [*] --> exposed: lamp on/off at enlarger
  exposed --> developing: into developer (chem or reserve deducted)
  developing --> developing: tick(dt, agitating)
  developing --> stopped: tongs → stop bath (density frozen)
  developing --> ruined: t > fogStart && density > RUINED_DENSITY
  stopped --> fixed: FIX_TIME_S in fixer
  fixed --> inspected: loupe / pin
  ruined --> [*]: discard (frame + settings kept)
```

Transition table `{from, action, to, guard}`; illegal moves return `{ok:false, hintKey}`.

### ChemistryBudget (Req 2)
`canStart(print) → {ok, source:'budget'|'reserve'} | {ok:false, reason:'empty'}`; reserve only when `print.critical && !clueGraph.isFound(print.yields)`. First reserve use emits `chem:reserveRevealed`.

### ClueGraph (Req 3, 10)

| Clue | Requires | Produced by | Critical |
|---|---|---|---|
| `clue_extra_hand` | — | p1 print, hand layer in window | ✓ |
| `clue_frame_wider` | `clue_extra_hand` | loupe on contact sheet frame 14A | ✓ |
| `clue_cracked_watch` | `clue_frame_wider` | p2 dodged print | ✓ |
| `clue_name_mara` | `clue_cracked_watch` | p3 aligned overlay pinned | ✓ |
| `clue_full_print` | `clue_name_mara` | p4 wide-crop print in window | ✓ |

### PrintEvaluator (Req 5–8)

Pure function shared by gameplay, shader uniforms and the checker:
```ts
evaluate(sheet: SheetParams, puzzle: PuzzleDef): LayerId[]
// layer readable iff
//   t ∈ [layer.peakStart, layer.peakEnd]
//   && (no dodge rule || coverage ∈ [dodge.min, dodge.max])
//   && (no mustContain || crop ⊇ every rect)
```

### HintDirector (Req 11)

Per active step: `idleTimer`, `failCount`, `tier`. Inputs: `step:started`, `step:failed`, `step:completed`, any player input (resets idle). Outputs `hint:show {tier, stepId}`. Tier rules use `HINT_IDLE_T2_S`, `HINT_IDLE_T3_S`, `HINT_FAILS_T3`, `HINT_FAILS_T4`. Text and assist type come from `hints.json`:

```json
{ "p1.develop": {
    "t2": "Too soon. Or too late.",
    "t3": { "assist": "watchTicks" },
    "t4": "Lift it when the hand appears." },
  "p2.dodge":   { "t2": "Hold back the light.", "t3": { "assist": "discShadow" }, "t4": "Cover the window while the lamp is on." },
  "p3.overlay": { "t2": "Line up the notches.", "t3": { "assist": "notchGlow" }, "t4": "Seat by seat." },
  "p4.reprint": { "t2": "All of it. Borders too.", "t3": { "assist": "cropGuide" }, "t4": "Keep her. Keep the number." } }
```

## Photo compositing (Req 13)

### Frame JSON (abridged schema)

```json
{
  "id": "f14a",
  "edgeCode": "ORION 400  14A",
  "size": { "w": 1800, "h": 1200 },
  "layers": [
    { "type": "image", "id": "plate",  "key": "plate_clubroom" },
    { "type": "image", "id": "ilse",   "key": "fig_ilse" },
    { "type": "image", "id": "tomas",  "key": "fig_tomas" },
    { "type": "image", "id": "june",   "key": "fig_june" },
    { "type": "image", "id": "mara",   "key": "fig_mara_body" },
    { "type": "image", "id": "hand",   "key": "fig_mara_hand" },
    { "type": "watch", "id": "watch",  "anchor": { "x": 0.88, "y": 0.62 }, "scale": 0.02 },
    { "type": "text",  "id": "seat4",  "text": "4", "font": "special-elite", "anchor": { "x": 0.74, "y": 0.48 }, "size": 0.02 }
  ]
}
```
- Layer types: `image` (full-canvas transparent WebP, so no offsets), `watch` (rasterised from `crack.svg` + watch vector, then blurred/grained to match), `text` (bundled font), `stain` (procedural coffee ring / scratches).
- `FrameComposer.compose(frameId) → RenderTexture`, cached. Puzzle JSON refers to layer IDs in frames; the shader receives each puzzle-relevant layer as its own texture so it can have its own reveal window.
- `NegativeMaker`: invert, add base fog, draw rebate with sprocket holes, notches (from puzzle JSON) and edge code.
- `ContactSheetMaker`: lays out frames 9–14A on one sheet, overlays the coffee ring on 14A's right portion.

### Puzzle JSON (abridged schema)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "puzzle.schema.json",
  "type": "object",
  "required": ["id", "kind", "frame", "chemCost", "critical", "layers", "yields"],
  "properties": {
    "id": { "type": "string", "pattern": "^p[1-4]_[a-z]+$" },
    "kind": { "enum": ["develop", "dodge", "overlay", "reprint"] },
    "frame": { "type": "string", "pattern": "^f[0-9]+a?$" },
    "chemCost": { "type": "integer", "minimum": 0 },
    "critical": { "type": "boolean" },
    "requiredExposureS": { "type": "number", "exclusiveMinimum": 0 },
    "presetCrop": { "$ref": "#/$defs/rect" },
    "layers": { "type": "array", "items": {
      "type": "object",
      "required": ["layerId", "revealStart", "peakStart", "peakEnd", "fogStart"],
      "properties": {
        "layerId": { "type": "string" },
        "revealStart": { "type": "number" }, "peakStart": { "type": "number" },
        "peakEnd": { "type": "number" }, "fogStart": { "type": "number" },
        "lumaDelta": { "type": "number", "minimum": 0, "maximum": 1 },
        "dodge": { "type": "object", "required": ["region", "min", "max"],
          "properties": { "region": { "$ref": "#/$defs/circle" }, "min": { "type": "number" }, "max": { "type": "number" } } },
        "mustContain": { "type": "array", "items": { "$ref": "#/$defs/rect" } },
        "clue": { "type": "string", "pattern": "^clue_[a-z_]+$" } } } },
    "overlay": { "type": "object", "required": ["top", "bottom", "notchesTop", "notchesBottom", "snapTolerance"] },
    "yields": { "type": "array", "items": { "type": "string" } }
  },
  "$defs": {
    "point":  { "type": "object", "required": ["x", "y"] },
    "rect":   { "type": "object", "required": ["x", "y", "w", "h"] },
    "circle": { "type": "object", "required": ["x", "y", "r"] }
  }
}
```

Cross-field rules in `check-puzzles.ts`: window ordering, `peakEnd − peakStart ≥ MIN_FAIR_WINDOW_S`, `dodge.min < dodge.max`, rects within 0–1, `lumaDelta ≥ MIN_CLUE_LUMA_DELTA`, every referenced `layerId` exists in the frame, every step has hint tiers 2–4.

### Example `p1_develop.json` (placeholder values)

```json
{
  "id": "p1_develop", "kind": "develop", "frame": "f14a",
  "chemCost": 1, "critical": true, "requiredExposureS": 8,
  "presetCrop": { "x": 0.0, "y": 0.0, "w": 0.78, "h": 1.0 },
  "layers": [
    { "layerId": "plate", "revealStart": 3, "peakStart": 12, "peakEnd": 20, "fogStart": 24 },
    { "layerId": "hand",  "revealStart": 8, "peakStart": 13, "peakEnd": 19, "fogStart": 21,
      "lumaDelta": 0.32, "clue": "clue_extra_hand" }
  ],
  "yields": ["clue_extra_hand"]
}
```

## Rendering: the development effect

1. Each relevant layer has a **latent map** generated in code (inverted, slightly blurred luminance), so shadows develop first like real paper. Clue layers can override reveal timing via their JSON window.
2. `DevelopPipeline` uniforms: `uDevTime`, `uRevealStart`, `uPeakStart`, `uPeakEnd`, `uFogStart`, `uExposureGain`, `uDodgeMask`, `uDodgeStrength`.
3. Fragment sketch:
   ```glsl
   float p = smoothstep(uRevealStart, uPeakStart, uDevTime + latent * LATENT_SPREAD);
   float exposure = uExposureGain * (1.0 - dodge * uDodgeStrength); // dodging = less light
   float density = p * imageDensity * exposure;                     // less light → less silver → lighter
   float fog = smoothstep(uFogStart, uFogStart + FOG_RAMP_S, uDevTime) * FOG_MAX;
   float outLuma = 1.0 - clamp(density + fog, 0.0, 1.0);
   ```
   Constants injected from `tuning.ts` as `#define`s.
4. Grain: tiled noise, animated only without `prefers-reduced-motion`.
5. Safelight tint applied after; `?grayscale=1` desaturates the final output (dev only).

### Dodging (Req 6) — physically correct
`f13` requires a long exposure so the room reads; at that exposure the window region (dense on the print) goes near-black. While the lamp is on, each frame computes the analytic circle–circle overlap between the disc and `dodge.region`: `coverage += overlap * dt / exposureTime`. The disc also renders into `uDodgeMask`. Coverage in `[min, max]` → window prints mid-grey and the reflection layer (`refl_mara_camera`) reads; below → still black; above → washed out, flat.

### Overlay (Req 7)
Top negative draggable; error = mean distance between corresponding notch points. `error ≤ snapTolerance` → tween to exact alignment, switch to combined composite (names over numbers). No rotation.

### Reprint crop (Req 8)
Four draggable edges clamped to the negative incl. rebate and `MIN_CROP_SIZE`. `edgeCodeRect` lies on the rebate, so the player must open the crop to the film edge ("All of it. Borders too.").

### Ending (Req 9)
Loupe tween to Mara's wrist; side-by-side watch sprites both drawn from `crack.svg`. The back-of-print texture runs through `DevelopPipeline` with its own window so "Mara" *develops*. Door becomes interactive → whiteout → credits.

## Audio
`AudioDirector` maps events to manifest keys; gains from `tuning.ts`; `MAX_SFX_GAIN` caps one-shots; radio knob and mute icon share one muted flag.

## Error handling

| Situation | Behaviour |
|---|---|
| Invalid data (dev) | Throw at load with file + JSON pointer; dev overlay |
| Invalid data (build/hook) | `check-puzzles` exits non-zero; stderr goes to the Kiro agent |
| Missing asset key | Dev: "Missing asset: <key>"; smoke test fails |
| WebGL unavailable | Plain message |
| Illegal action | Sheet returns + handwritten hint |

## Testing strategy

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | State machine transitions/illegal moves; budget + reserve; clue graph; evaluator boundaries (just inside/outside windows, coverage min/max, crop containment); HintDirector tier escalation |
| Property | fast-check | (a) any action sequence + ideal completion → ending reachable; (b) chemistry never < 0; (c) a critical print is always startable; (d) hint tier never decreases within a step and resets on completion |
| Data | `check-puzzles.ts` | Ajv + cross-field rules + worst-case solvability simulation |
| Golden path | Vitest | Ideal run and clumsy run reach the ending |
| Smoke | Playwright | `vite preview`; wait for `window.__DARKROOM_READY__`; fail on console errors or 404s |
| Manual | checklist | `?grayscale=1` pass, muted pass, reduced-motion pass, fresh-tester 10-minute run |

## Kiro integration
- Steering: `product.md`, `tech.md`, `structure.md` (always); `puzzle-data.md` (fileMatch on `src/data/**/*.json`).
- Spec: this spec; requirement IDs are cited in code comments and every task. Use Kiro's property-based testing support for Req 3.4 where available.
- Hooks: data solvability on save/create; asset intake on create/delete; full verify after each spec task.
