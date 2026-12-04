---
inclusion: always
---

# Tech stack & engineering rules

## Stack
- **Phaser 3** (latest 3.x), **TypeScript** (strict), **Vite**.
- Static deploy to **GitHub Pages** (Vite `base` = repo name; output `dist/`).
- Tests: **Vitest** for logic; **fast-check** for property-based tests of the systems; a headless **Playwright** (Chromium only) smoke test that loads the built game and checks it boots without console errors.
- JSON Schema validation with **Ajv**. Node scripts run with **tsx**.
- No backend, no runtime network calls, no analytics, no external CDNs.

## Target platform
- Desktop Chrome / Edge / Firefox, latest. 1280×720 logical resolution, `Phaser.Scale.FIT`. Mouse first; `M` toggles mute. No mobile layout.
- WebGL required for the development shader; otherwise show a plain message.

## Architecture rules
- **Data-driven.** Puzzles (`src/data/puzzles/`), photo frame compositions (`src/data/frames/`), hints (`src/data/hints.json`) and story text (`src/data/story.json`) are JSON validated by schemas in `src/data/schema/`. Code reads data; it never hard-codes puzzle facts.
- **No magic numbers.** Timings, thresholds, costs, colours, layout, volumes and hint delays come from JSON or `src/config/tuning.ts` (named, commented constants). A literal in a scene or system is a review failure unless it is 0, 1 or an index.
- **Pure logic is separate from rendering.** `src/systems/` (paper state machine, chemistry budget, clue graph, print evaluator, hint director, game state) has no Phaser imports, so it can be unit-tested, property-tested and driven by the solvability checker.
- **One source of truth.** A single in-memory `GameState` (no save/load). Stations subscribe to events; they never mutate each other.
- **Solvability is enforced by tooling.** `npm run check:puzzles` must pass before any task is done. Property tests assert that for *any* sequence of player actions, the ending remains reachable.

## Photos are composited at runtime
- Every in-game photograph is built by `FrameComposer` from a frame JSON: a base plate + figure layers + prop layers + code-rendered text (seat tags, name cards, edge codes, "Printed by"). The same character always uses the **same layer file**, so frames stay consistent.
- Negatives, sprocket holes, notches, the contact sheet, latent maps, dodge masks and grain are generated in code from the composited image. Do not ask for these as hand-made assets.
- The watch crack is a single SVG path (`public/assets/props/crack.svg`) used by both the UI watch and the photo watch.

## Rendering & effects
- Development effect: custom Phaser `PostFXPipeline` mapping development time to per-pixel density from a latent map, with over-development fog. Uniforms named after the darkroom concept (`uDevTime`, `uFogStart`, `uExposureGain`, `uDodgeMask`).
- Dodging uses a fixed circular disc. Physically correct: dodging **reduces** exposure, so a dodged area prints **lighter**.
- Safelight red is a final multiply layer (ambience only). Interactive outlines render above it.
- Respect `prefers-reduced-motion`: reduce shake/flicker/tremor, never remove information.
- Dev-only `?grayscale=1` URL flag desaturates the final frame for accessibility checks and the demo video.

## Accessibility rules (non-negotiable)
- Clues are distinguishable by **luminance contrast and shape**, never hue alone, never sound alone.
- One shared outline style for every interactive object on hover/focus.
- Visible mute control at all times; `M` toggles it.
- No sudden loud sounds: every one-shot is capped at `MAX_SFX_GAIN`.

## Assets
- Photo layers: grayscale, 1800×1200, WebP with alpha, ≤ 400 KB each. Room background 2560×1440 ≤ 700 KB. Audio: OGG + MP3, ambient ≤ 1.5 MB, SFX ≤ 150 KB.
- Fonts (bundled, open licences): Caveat (OFL) for notes, Special Elite (Apache-2.0) for stamps/labels, IBM Plex Mono (OFL) for edge codes.
- No real people's photographs. AI-generated images are allowed only from tools whose terms let the user own and commercially use the output (default: ChatGPT image generation). Every AI asset must be visibly edited/composited and logged in `docs/ASSETS.md` (tool, date, prompt, edits). The README must disclose AI-assisted assets. AI images must contain no text, logos or brand names; film brand is the fictional "ORION 400".
- Licences and sources go in `public/assets/CREDITS.md`. The preload list is generated (`npm run assets:check`); never edit it by hand.

## Commands
- `npm run dev` · `npm run typecheck` · `npm run test` (Vitest + fast-check)
- `npm run check:puzzles` — schema + cross-field rules + solvability simulation
- `npm run assets:check` — naming/size check + regenerate preload manifest
- `npm run smoke` — build, preview, headless boot test
- `npm run verify` — typecheck + test + check:puzzles + build + smoke
- `npm run deploy` — publish `dist/` to GitHub Pages

## Hackathon constraint
Core work must be done with Kiro's own agent. Keep `.kiro/` committed (never in `.gitignore`).
