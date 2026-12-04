# Asset Credits

## Fonts
Bundled from the npm packages `@fontsource/*` 5.3.0 (latin subset, unmodified WOFF2). Licence texts sit next to the files in `public/assets/fonts/`.
- `caveat.woff2` — Caveat (weight 500), SIL OFL 1.1, © The Caveat Project Authors — https://github.com/googlefonts/caveat
- `special-elite.woff2` — Special Elite (400), Apache-2.0 — https://github.com/astiggo/special-elite
- `ibm-plex-mono.woff2` — IBM Plex Mono (400), SIL OFL 1.1, © IBM Corp. — https://github.com/IBM/plex

## Vector art
- `props/crack.svg` — the single watch-crack path, hand-authored for this project (original work, MIT with the repo). Shared by the UI watch, the photo watch and the ending comparison.

## Photographic artwork
The clubroom and night-window plates and the darkroom background were generated with ChatGPT and processed for the game by script. 奶蛙 generated the seven figure and reflection layers with ImageGen and visually reviewed the processed images. These layers were cropped, resized, tonally adjusted, warped or masked for compositing. For the source records, see `docs/ASSETS.md` and `docs/provenance/task-2-7/` in the source distribution.

The shipped `refl_mara_camera.webp` repositions and masks the original layer to fit the upper and lower window sashes.

## Rendered props
- `room/st_watch_detail.webp` and `room/st_watch_shadow.webp` — original Blender geometry, materials and contact shadow rendered by `scripts/tools/props/render_props.py` (MIT with the repo).

## Third-party code
- Phaser 3 (MIT) — https://phaser.io
- Vite (MIT) — https://vitejs.dev
- Vitest (MIT) — https://vitest.dev
- fast-check (MIT) — https://fast-check.dev
- Ajv (MIT) — https://ajv.js.org
- Playwright (Apache-2.0) — https://playwright.dev

Runtime copyright and license notices are in `../THIRD-PARTY-NOTICES.txt`.
