---
inclusion: always
---

# Project structure & conventions

```
/
├─ .kiro/
│  ├─ steering/            product.md, tech.md, structure.md, puzzle-data.md
│  ├─ specs/darkroom-core/ requirements.md, design.md, tasks.md
│  └─ hooks/               *.json (v1 hook files)
├─ docs/
│  └─ ASSETS.md            AI asset log: tool, date, prompt, manual edits
├─ public/
│  └─ assets/
│     ├─ plates/           plate_<name>.webp           e.g. plate_clubroom.webp
│     ├─ figures/          fig_<character>_<pose>.webp e.g. fig_mara_hand.webp, refl_mara_camera.webp
│     ├─ props/            crack.svg, prop_<name>.webp
│     ├─ room/             room_bg.webp, st_<station>[_<state>].webp e.g. st_tray_dev.webp
│     ├─ fonts/            caveat.woff2, special-elite.woff2, ibm-plex-mono.woff2 (+ licence files)
│     ├─ audio/            amb_<name>.ogg|mp3, sfx_<name>.ogg|mp3
│     └─ CREDITS.md
├─ src/
│  ├─ main.ts              Phaser config + scene list only
│  ├─ config/tuning.ts     all named constants (timings, layout, volumes, hint delays)
│  ├─ data/
│  │  ├─ frames/           f11.json, f12.json, f12a.json, f13.json, f14a.json (layer compositions)
│  │  ├─ puzzles/          p1_develop.json, p2_dodge.json, p3_overlay.json, p4_reprint.json
│  │  ├─ hints.json        hint tiers per puzzle step
│  │  ├─ story.json        clue graph, notes, ending text
│  │  ├─ schema/           *.schema.json (JSON Schema 2020-12)
│  │  └─ preload-manifest.json   (generated — do not edit)
│  ├─ scenes/              BootScene, PreloadScene, TitleScene, DarkroomScene, EndingScene
│  ├─ stations/            ContactSheet, Enlarger, Trays, Loupe, ClueBoard, Door, Radio
│  ├─ systems/             PaperStateMachine, ChemistryBudget, ClueGraph, PrintEvaluator, HintDirector, GameState, events.ts (no Phaser imports)
│  ├─ photo/               FrameComposer.ts, NegativeMaker.ts, ContactSheetMaker.ts, TextLayer.ts
│  ├─ fx/                  DevelopPipeline.ts, shaders/develop.frag
│  ├─ audio/               AudioDirector.ts
│  └─ ui/                  Outline.ts, Notes.ts, WatchTimer.ts, MuteToggle.ts, ToolCursor.ts
├─ scripts/                check-puzzles.ts, check-assets.ts, smoke.ts
├─ tests/                  mirrors src/ (tests/systems/*.test.ts, tests/properties/*.prop.test.ts, tests/golden-path.test.ts)
├─ index.html, vite.config.ts, tsconfig.json, package.json, LICENSE (MIT), README.md
```

## Naming
- TypeScript: `PascalCase.ts` for classes/scenes, `camelCase.ts` for helpers. One exported class per file.
- Asset files: lowercase snake_case, prefix by type (`plate_`, `fig_`, `refl_`, `prop_`, `st_`, `amb_`, `sfx_`). Asset key = file name without extension.
- Frame IDs match the film edge numbers: `f11`, `f12`, `f12a`, `f13`, `f14a`.
- Puzzle IDs: `p1_develop`, `p2_dodge`, `p3_overlay`, `p4_reprint`. Clue IDs: `clue_<noun>` (`clue_extra_hand`, `clue_frame_wider`, `clue_cracked_watch`, `clue_name_mara`, `clue_full_print`).
- Events: `domain:verb`, defined once in `src/systems/events.ts` (`paper:stateChanged`, `clue:found`, `chem:changed`, `hint:show`).

## Imports
- `systems/` must not import from `scenes/`, `stations/`, `photo/`, `fx/` or `phaser`.
- `stations/` may import `systems/`, `ui/`, `photo/`, `config/`; never another station directly.
- Relative imports only.

## Code style
- Strict TypeScript, no `any`. Small pure functions. Comment the *why*, especially darkroom concepts.
- Reference requirement IDs where a rule is enforced: `// Req 3.2: critical print can always be reprinted`.

## Tests
- Every system has a Vitest file. Properties live in `tests/properties/` (fast-check).
- `tests/golden-path.test.ts` plays the whole game through `GameState` without rendering and must reach the ending; a "clumsy" variant ruins every print once first.
