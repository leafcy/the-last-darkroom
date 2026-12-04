# Implementation Plan — darkroom-core

Schedule (Asia/Taipei): Day 0 = 2026-11-26 … Day 8 = 2026-12-04. Hard cutoff 2026-12-05 06:00. Feature freeze end of Day 5 (12-01).
One top-level task per day. Sub-tasks cite requirement IDs. Run tasks from Kiro's task view so the `PostTaskExec` verify hook fires after each one.

- [x] 0. Task 0 — Bootstrap + Thin-slice Playable Build
  - [x] 0.1 Scaffold Vite + TypeScript (strict) + Phaser 3; `vite.config.ts` `base` = repo name; MIT `LICENSE`; `.gitignore` does NOT ignore `.kiro/`
    - _Requirements: 17.1_
  - [x] 0.2 npm scripts (`check:puzzles`, `assets:check`, `smoke`, `verify`), Vitest, fast-check, Ajv, tsx, Playwright, @types/node
    - _Requirements: 3.3, 17.5_
  - [x] 0.3 `src/config/tuning.ts` with all named constants (CHEM_START, FIX_TIME_S, AGITATION_RATE_MULT, RUINED_DENSITY, MIN_FAIR_WINDOW_S, MIN_CLUE_LUMA_DELTA, LOUPE_ZOOM, MAX_SFX_GAIN, AMBIENT_GAIN, SAFELIGHT_FADE_S, SIGNATURE_REVEAL_S, ENDING_WHITEOUT_S, HINT_IDLE_T2_S, HINT_IDLE_T3_S, HINT_FAILS_T3, HINT_FAILS_T4, MIN_TEXT_PX, MAX_BUNDLE_MB, LAYOUT)
    - _Requirements: 16.3_
  - [x] 0.4 Boot → Preload → Title → Darkroom → Ending; WebGL fallback; `window.__DARKROOM_READY__`
    - _Requirements: 17.4, 17.5_
  - [x] 0.5 (Approved thin-slice addition) Full playable build with procedural silhouettes:
    - Systems: PaperStateMachine, ChemistryBudget, ClueGraph, PrintEvaluator, HintDirector, GameState, events.ts
    - Data: frame JSONs (f11, f12, f12a, f13, f14a), puzzle JSONs (p1–p4), hints.json, story.json
    - Schemas: frame, puzzle, hints, story
    - Scripts: check-puzzles (real, not stub), check-assets, smoke (real Playwright)
    - Tests: 46 unit + golden-path + property-based (all passing)
    - DarkroomScene: opening hook (scripted, cannot ruin), P1 develop, P2 dodge, P3 overlay, P4 reprint climax
    - EndingScene: watch match, signature reveal, door, whiteout, credits, restart
    - `window.__DARKROOM_STATE__` inspector updated every frame; `window.__ENDING_PHASE__` for ending assertions
    - `tests/acceptance/darkroom-playthrough.cjs`: 38/38 assertions pass (canvas-relative pointer coords,
      real press/hold/drag, actual observable game state; no forced wins or scene injection)
    - `npm run verify` fully green (typecheck + 46 tests + check:puzzles + build + smoke)
    - _Requirements: 2–10, 12–14 (thin-slice, procedural visuals)_

  **Thin-slice deviations (approved):** Procedural silhouettes instead of real photo assets (Task 1.7 plates and room background delivered and accepted; Tasks 2.7, 3.5 pending); no audio (Task 6.1 pending); DevelopPipeline shader not wired to scene (shader pending Task 2.2); check-assets size limits are enforced (Task 1.6); only the three Task 1.7 assets exist so far.

- [x] 1. Day 1 — Systems depth + real schemas + tooling (accepted; 1.7 accepted on the owner's scope-specific decision below)
  - [x] 1.1 Schemas for puzzles, frames, hints, story (clue graph now in `story.json`); data loaded through `src/data/index.ts`, validated by `src/data/validate.ts`; scene reads puzzle facts from JSON
    - _Requirements: 16.1, 16.2, 16.3_
  - [x] 1.2 `PaperStateMachine` + unit tests; `developParamsFor(puzzle)` derives windows from data
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8_
  - [x] 1.3 `ChemistryBudget` with reserve bottle + unit tests; exhausted-chemistry recovery covered by unit, property, golden-path and a real-browser run
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  - [x] 1.4 `ClueGraph` (data-driven), `PrintEvaluator`, `HintDirector` + unit tests; `GameState` actions `submitPrint`, `inspectContactSheet`, `pinOverlay`
    - _Requirements: 1.9, 3.1, 5.3, 5.4, 5.5, 5.6, 6.3, 6.4, 7.3, 8.2, 8.3, 11.2, 11.3, 11.4, 11.6_
  - [x] 1.5 `check-puzzles.ts` (Ajv + cross-field + worst-case simulation on the real systems), golden-path + clumsy tests, fast-check properties, schema-coverage and fairness tests
    - _Requirements: 3.3, 3.4, 3.5_
  - [x] 1.6 `check-assets.ts` (prefix naming, size/dimension limits, provenance, audio pairs, generated manifest); `docs/ASSETS.md` + `public/assets/CREDITS.md` templates. Grayscale cannot be verified by the script and stays a manual check.
    - _Requirements: 17.2, 17.6_
  - [x] 1.7 (Manual, outside Kiro) Generate and edit `plate_clubroom`, `plate_window_night`, `room_bg` following `asset-list.md`; log each in `docs/ASSETS.md` — **accepted**: owner-confirmed direct ChatGPT outputs, no manual retouching; automated intake only (`scripts/tools/intake-art.ts`: 1800×1200 grayscale plates 387,674 / 335,836 B, 2560×1440 colour room 493,572 B). Prompts and dates are not recorded. **Owner decision (item 24, final, "按现版验收任务 1"):** accept these three delivered assets as they are, without the art plan's manual edit/retouch step. The decision applies only to these three assets; art requirements of other stages (2.7, 3.5, etc.) are unchanged.
    - _Requirements: 13.5, 17.6_

- [x] 2. Day 2 — Compositing, shader, real photo assets (2.1–2.6 verified in the production browser; 2.7 five layers delivered 2026-12-04 and accepted, see below)
  - [x] 2.1 `FrameComposer`, `TextLayer`, watch layer from `crack.svg`; frames `f14a`, `f12`, `f12a`, `f13`, `f11` — all five composite and export (task2-controls.cjs); figure layers use interim stand-ins until 2.7
    - _Requirements: 13.1, 13.2, 13.4_
  - [x] 2.2 `DevelopPipeline` (latent map, reveal, fog, grain) — wired into DarkroomScene (early/late/correct P1 prints and 12 dev-time samples in docs/evidence/task2)
    - _Requirements: 1.3, 1.8_
  - [x] 2.3 Station sprites (code-baked vector shapes, `src/stations/StationSprites.ts`), shared outline depth fix, safelight multiply **shader** (`SafelightPipeline`: post-FX on a MULTIPLY layer under the outlines; canvas gradient fallback with `?safelight=canvas`; both exercised). Design.md/tech.md only require a "multiply layer/tint", so the shader is an implementation choice that meets both wordings
    - _Requirements: 12.2, 14.3_
  - [x] 2.4 Opening hook with real FrameComposer output. Reserved to Task 6.1: the safelight switch *sound* in Req 4.3
    - _Requirements: 4.3, 4.4, 4.5, 4.6_
  - [x] 2.5 Enlarger exposure, agitation (hold the developer tray: ×`AGITATION_RATE_MULT`, measured ×1.38 in browser), real P1 hand window, blank "Printed by: ____" on the back of every fixed sheet via **Turn over** (Req 1.10; none for ruined sheets). Reserved to later tasks: slosh sound (1.4, Task 6.1), out-of-order handling (1.7, not in this ID list), the scratched-out line on the board print (Task 4.2) and the signature developing into "Mara" (9.2, Task 5.2)
    - _Requirements: 1.1–1.6, 1.10, 5.1–5.5_
  - [x] 2.6 Watch timer UI polish (cracked dial from `crack.svg`, per-second tick pulse, development seconds on the sweep hand while a sheet develops)
    - _Requirements: 12.1_
  - [x] 2.7 (Manual, outside Kiro) Character layers — exactly five files: `fig_ilse`, `fig_tomas`, `fig_june`, `fig_mara_body`, `fig_mara_hand` — **delivered 2026-12-04, imported byte-identical, accepted on technical criteria** (1800×1200 lossless WebP with alpha 0–255, strictly neutral grey, 12–68 KB each, transparent backgrounds, chair-aligned seated figures, Mara's cardigan 0.56 vs 0.07–0.14 for the others, ribbed cuff/hand separate from the body with a continuous seam, bare wrist under the program's watch, faces unreadable). Seen in the production build for P1 (narrow crop: cuff/hand develop on their own window, Mara's body outside the crop) and P4 (wrong crop cuts her out, wide crop shows her at chair four, edge code and watch). Evidence: `docs/evidence/task2/art27/`; provenance: `docs/ASSETS.md`, `docs/provenance/task-2-7/`. **Provenance and clearance:** ImageGen, scripted processing (`layout.py`), visual review by 奶蛙; no human retouching is claimed. Wenjian authorized stage clearance only, for the local candidate, pending final art sign-off; there is no manual-retouch gate (this applies to the seven figure/reflection files). tech.md ("visibly edited/composited and logged") is met; the external draft `asset-list.md` §七 asks for "人工加工", which is not performed. Interim stand-ins for these five were removed (a missing file now fails loudly). `fig_mara_back` and `refl_mara_camera` are in the delivery folder but belong to 3.5 and are not imported
    - _Requirements: 13.2, 13.5_

- [ ] 3. Day 3 — NegativeMaker, loupe, chemistry UI, hints
  - [ ] 3.1 [PARTIAL in candidate: loupe viewer magnifies the real composed frame 14A with print edge + coffee ring, awards `clue_frame_wider` on opening; optional cuff loupe over the P1 print. NOT done: `NegativeMaker` (inverted negatives, sprocket generation), `ContactSheetMaker` (the small contact sheet is still scaled composed frames; frame 11 has no loupe moment)] `NegativeMaker` + `ContactSheetMaker` with coffee ring; loupe magnification; `clue_frame_wider`; unlock `f13`
    - _Requirements: 5.6, 5.7, 10.2, 10.4, 13.3_
  - [x] 3.2 Dodging disc coverage accumulation, `uDodgeMask`, tremor + reduced-motion — **done (candidate):** fixed-size disc follows the pointer, coverage accumulates only while held, `uDodgeMask` drives the window, tremor off under reduced motion; real-input run reached 63% and cleared the clue. Wrong-coverage messages are logic-tested, not shown on screen in the e2e.
    - _Requirements: 6.1–6.6_
  - [x] 3.3 Chemistry bottle visual, empty note, reserve bottle + label reveal; ruined-print recovery — **done (candidate):** liquid-level bottle, reserve bottle + handwritten label appear when chemistry is 0 (`docs/evidence/candidate/reserve_label_empty_slots.png`), ruined/failed prints are repeatable. The empty-bottle refusal note (Req 2.3) applies only to non-critical prints and none exist in the game. Cosmetic: the Chemistry/Reserve captions touch and the label is small.
    - _Requirements: 2.1, 2.3–2.5, 3.1, 3.2_
  - [x] 3.4 Clue board pins + captions; notes under door; hint tiers 1–4 wired to HintDirector — **done (candidate):** board has six pin slots that fill with cards (empty slots show progress, Req 10.3); tier-2 notes slide under the door, tier-3 assists (disc ring, notch glow, crop guide, watch ticks) and tier-4 safelight flicker + note were all seen with real input. Evidence in `docs/evidence/candidate/hint_*.png`.
    - _Requirements: 10.1, 10.3, 11.1–11.5_
  - [x] 3.5 (Manual) `refl_mara_camera`, `fig_mara_back`, station sprites (delivered files exist in the owner's folder but are NOT imported or reviewed yet; interim stand-ins remain) — **done for the local candidate:** `refl_mara_camera` and `fig_mara_back` imported (c7fca01); station sprites stay code-baked vectors. Provenance: ImageGen / scripted processing / visual review by 奶蛙; stage-cleared by Wenjian pending final art sign-off.
    - _Requirements: 13.5_

- [ ] 4. Day 4 — Overlay + diegetic UI polish
  - [x] 4.1 Overlay carrier: drag, notch error, snap tween + outline flash, combined composite, misaligned doubling — **done (candidate):** carrier shows the real composed frames 12 and 12A, top negative draggable with pointer, misaligned = visible doubled plate and name cards under the wrong seats, snap tween + outline flash, seat-4 bracket. Verified by pointer e2e + screenshots (`docs/evidence/candidate/`).
    - _Requirements: 7.1–7.4, 7.6_
  - [x] 4.2 Pin overlay → `clue_name_mara`; mark empty chair on board print — **done (candidate):** pin button after alignment → `clue_name_mara`. Not done: marking the empty chair on the board print itself (the board holds text cards only).
    - _Requirements: 7.5_
  - [ ] 4.3 [NOT DONE: canister preload (loading bar only), developing title (plain fade), radio knob (♪ icon + `M` only), stamp-style buttons outside the ending] Canister preload, developing title, radio knob + mute icon + `M`, stamp button style
    - _Requirements: 4.1, 4.2, 12.1, 12.3, 14.4_

- [ ] 5. Day 5 — Climax, ending, restart — FEATURE FREEZE tonight
  - [x] 5.1 Tape falls; draggable crop to film edge; containment check; wrong crop → empty chair + free reprint; edge code on print — **done (candidate):** tape falls on entry, draggable crop with containment check, narrow crop cuts Mara out with a free reprint, wide crop keeps her and the 14A edge code.
    - _Requirements: 8.1–8.4_
  - [x] 5.2 `EndingScene` polish: watch match from same SVG path, signature develops, door, whiteout, credits, stamp — **done (candidate):** real full print surfaces, loupe tweens to the wrist and magnifies the photo watch beside a large dial drawn from the same `crack.svg` path, back of the print with "Printed by: ____" developing into "Mara", door opens onto light, whiteout, credits, "Develop again" stamp restarts into a fresh darkroom.
    - _Requirements: 9.1–9.6_
  - [ ] 5.3 Fresh-tester playthrough; tune JSON only (timings, hint delays); target ≈10 minutes
    - _Requirements: 11.2, 11.3_

- [ ] 6. Day 6 — Audio, accessibility, performance
  - [ ] 6.1 [NOT DONE: no audio assets/AudioDirector; the build is silent. Req 15] `AudioDirector`: ambient, ≥11 SFX, unlock on first input, gain cap
    - _Requirements: 15.1–15.3, 9.6_
  - [ ] 6.2 Visual pair for every informative sound
    - _Requirements: 14.2_
  - [ ] 6.3 `?grayscale=1` pass, text size/contrast, reduced-motion (tier-4 flicker → steady glow)
    - _Requirements: 14.1, 14.5–14.7_
  - [ ] 6.4 60 fps check, bundle size, asset compression
    - _Requirements: 17.2, 17.3_

- [ ] 7. Day 7 — Deploy, docs, video
  - [ ] 7.1 Deploy to GitHub Pages; test from a clean browser profile
    - _Requirements: 17.1_
  - [ ] 7.2 README update: play link, controls, real Kiro hook example, AI-asset disclosure, credits, licence
    - _Requirements: 17.6_
  - [ ] 7.3 Record ≤ 2:55 video per `concept-zh.md` outline; upload public on YouTube
  - [ ] 7.4 Fill the Devpost draft from `application-pitch.md`; replace every placeholder with what was actually built

- [ ] 8. Day 8 — Submit
  - [ ] 8.1 Final `npm run verify` green; repo public; `.kiro/` committed; licence visible in About
    - _Requirements: 3.3, 3.5, 17.5_
  - [ ] 8.2 Submit on Devpost (Costume Contest + Best Student Project + Blog + Social Blitz) before 2026-12-05 06:00 Asia/Taipei
