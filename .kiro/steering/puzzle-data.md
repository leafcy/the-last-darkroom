---
inclusion: fileMatch
fileMatchPattern: ["src/data/**/*.json", "scripts/check-puzzles.ts"]
---

# Puzzle & frame data rules (loaded only when editing data)

- Every data file validates against its schema in `src/data/schema/`. Change the schema first, then the data, then the checker.
- Clues the ending depends on are `"critical": true`. A critical clue must have a recovery path: its print can always be redone, funded by the reserve bottle if chemistry is short. Never make a critical clue depend on a one-time action.
- Development windows: `revealStart < peakStart < peakEnd < fogStart` (seconds). `peakEnd - peakStart ≥ MIN_FAIR_WINDOW_S`.
- Dodging is physical: dodging lowers exposure and **lightens** the region. A dodge clue layer must be unreadable (too dark) at zero coverage and readable only for coverage in `[min, max]`.
- All coordinates (dodge regions, crop rects, notch points, layer anchors) are normalised 0–1, never pixels.
- Clue layers record their measured `lumaDelta`; it must be ≥ `MIN_CLUE_LUMA_DELTA`.
- Frames: a character appears through exactly one layer file across all frames (`fig_mara_body`, `fig_mara_hand`, ...). Text (names, numbers, edge codes) is a `text` layer, never baked into an image.
- Every puzzle step has entries for hint tiers 2–4 in `hints.json`.
- After editing, run `npm run check:puzzles` (a hook runs it automatically when Kiro saves these files) and fix every error before moving on.
