# AI Asset Log

This file records the art intake history. The dated entries describe their individual snapshots. The current asset credits are in [CREDITS.md](../public/assets/CREDITS.md). Bulk visual evidence cited below is kept in the development checkout.

| File | Tool | Date | Prompt (summary) | Manual edits |
|---|---|---|---|---|
| `public/assets/figures/fig_ilse.webp` | ChatGPT ImageGen (per owner delivery notes) | 2026-12-04 | Verbatim prompt in `docs/provenance/task-2-7/ASSET-NOTES.md` (### fig_ilse). Reference photo: `plate_clubroom.webp` for lighting/viewing height only | **None by a human editor.** Automated script `layout.py` (Pillow): crop to alpha bounds, Lanczos resize into box (238,330)–(436,668), grayscale, tone range 2–174, lossless WebP. Generated with ImageGen, scripted processing, visual review by 奶蛙. Stage-cleared for the local candidate by Wenjian (pending final art sign-off); no manual-retouch gate |
| `public/assets/figures/fig_tomas.webp` | ChatGPT ImageGen | 2026-12-04 | Verbatim in ASSET-NOTES.md (### fig_tomas); same reference | None by a human editor. Automated: same pipeline, box (559,333)–(791,668), tone range 4–187 |
| `public/assets/figures/fig_june.webp` | ChatGPT ImageGen | 2026-12-04 | Verbatim in ASSET-NOTES.md (### fig_june); same reference | None by a human editor. Automated: same pipeline, box (909,307)–(1111,668), tone range 2–177 |
| `public/assets/figures/fig_mara_body.webp` | ChatGPT ImageGen (one image, `mara_combined.png`, shared with `fig_mara_hand`) | 2026-12-04 | Verbatim in ASSET-NOTES.md (### fig_mara_body + fig_mara_hand) | None by a human editor. Automated (`layout.py`): five-zone mesh warp to pin fingertips, cuff, elbow, head and hanging wrist to game geometry; grayscale + tone curve with the face, resting hand and bare wrist protected from the cardigan grade; hem extension; sleeve-edge warp so the program's watch (1660,645) sits on skin; alpha occlusion along the table edge; split at (0,437)–(1474,568) so the arm goes to the hand layer. Revised once by the owner at 12:55:38 BJT (left cuff only) |
| `public/assets/figures/fig_mara_hand.webp` | same image as `fig_mara_body` | 2026-12-04 | same | None by a human editor. Automated: the arm rectangle (0,437)–(1474,568) of the same processed image, so cuff and hand are a separate layer with their own development window; unchanged by the 12:55:38 revision |
| `public/assets/plates/plate_clubroom.webp` | ChatGPT image generation (direct output, per owner) | not recorded | Not recorded. The brief in `asset-list.md` was only a suggested prompt; the exact prompt entered is unknown | None by a human (owner-confirmed: direct output, no manual retouching). Automated intake only (2026-12-03, `scripts/tools/intake-art.ts`): 2400×1600 PNG → 1800×1200 grayscale (Rec.709 luma) WebP, 387,674 B. No crop, curve or content edit |
| `public/assets/plates/plate_window_night.webp` | ChatGPT image generation (direct output, per owner) | not recorded | Not recorded; the brief in `asset-list.md` was only a suggestion | None by a human (owner-confirmed). Automated intake only (2026-12-03): 2400×1600 PNG → 1800×1200 grayscale WebP, 335,836 B. No crop, curve or content edit |
| `public/assets/room/room_bg.webp` | ChatGPT image generation (direct output, per owner) | not recorded | Not recorded; the brief in `asset-list.md` was only a suggestion | None by a human (owner-confirmed). Automated intake only (2026-12-03): 2560×1440 PNG → colour WebP, 493,572 B, no resize, no grading |

## Notes
- Task 0 uses procedural silhouettes and Canvas 2D drawing only. No AI image assets yet.
- Real photo layers (`plate_clubroom.webp`, `fig_mara_body.webp`, etc.) are pending Tasks 1.7, 2.7, 3.5.
- When AI-generated images are added, log each here before committing.

## Task 1.7 intake (2026-12-03) — delivered and accepted by the owner as-is

Owner-supplied originals (read-only, not committed; SHA-256 of the PNGs):

| Key | Original | SHA-256 | Delivered file | Bytes | Limit |
|---|---|---|---|---|---|
| `plate_clubroom` | 2400×1600 RGB PNG, 4,242,821 B | `d369b5346ff4ddcda11bf9aa11e42a72613f2366ea0fa95262a9dc170eca91fd` | `public/assets/plates/plate_clubroom.webp` 1800×1200 grayscale | 387,674 | 409,600 |
| `plate_window_night` | 2400×1600 RGB PNG, 3,447,815 B | `f1c0f8123d8534b51e0d1609ccbef1547a6d595593ed6b1d4d6aef1254c348c4` | `public/assets/plates/plate_window_night.webp` 1800×1200 grayscale | 335,836 | 409,600 |
| `room_bg` | 2560×1440 RGB PNG, 3,314,112 B | `d904b23a41a9451b7c086558023912ccc840c1c9deaa42ac7bb5effe4fbdf58e` | `public/assets/room/room_bg.webp` 2560×1440 colour | 493,572 | 716,800 |

Facts, stated plainly:
- **Source (resolved):** the owner confirmed all three images are direct ChatGPT image-generation outputs with no manual retouching. This question is closed.
- **Not recorded, not invented:** the exact prompts entered and the generation date. `asset-list.md` briefs were only suggested prompts.
- **Automated intake (separate from any human edit):** resize (plates only, 3:2 → 3:2), grayscale by Rec.709 luma (plates only), lossy WebP encode in headless Chromium at the highest quality under 95% of the byte cap. Decoded check: plates have max channel difference 1 (neutral grey), PSNR 46.6 and 49.0 dB against the grayscale source; the room background is colour (mean RGB 47.5/19.4/13.3), PSNR 46.4 dB. No cwebp/libwebp is installed here, so `scripts/tools/intake-art.ts` encodes through Chromium; re-run it to regenerate from the originals.
- **Acceptance decision (owner, item 24, final):** Task 1 is accepted on the current version. The three delivered assets are accepted without the art plan's human editing (manual grayscale/curve for the plates, manual clean-up of the room background) and without the `tech.md` visible-edit step. The human editing was not performed; this is a recorded, scope-specific acceptance for these three files only, not a change to the requirements for other assets. Source history is unchanged: direct ChatGPT outputs, automated export only.
- Not yet reviewed: the art against the identity, no-text/no-logo and camera/light rules in `asset-list.md` beyond the visual look.

Still missing (later tasks): `fig_ilse`, `fig_tomas`, `fig_june`, `fig_mara_body`, `fig_mara_hand` (Task 2.7); `fig_mara_back`, `refl_mara_camera`, station sprites (Task 3.5).

## Task 2 (2026-12-03): compositing, shader, interim art
- Real photographs on screen are composited at runtime from the three delivered images only (`plate_clubroom`, `plate_window_night`, `room_bg`, accepted as-is) plus code-rendered text, the shared crack path and code-drawn rebate/edge codes.
- **Interim, not final art (superseded 2026-12-04 for the five Task 2.7 layers, see the intake below; only `fig_mara_back` and `refl_mara_camera`, Task 3.5, remain interim):** the seven character/reflection layers (five are Task 2.7, `fig_mara_back` and `refl_mara_camera` are Task 3.5: `fig_ilse`, `fig_tomas`, `fig_june`, `fig_mara_body`, `fig_mara_hand`, `fig_mara_back`, `refl_mara_camera`) do not exist. `src/photo/InterimArt.ts` draws flat code silhouettes in their place at runtime. No AI was used for them and no file is written to `public/assets/`. Task 2.7 remains open; handoff in `docs/ART-HANDOFF.md`.
- Station sprites (`st_*`) are generated in code at start-up (`src/stations/StationSprites.ts`); no files.
- `public/assets/props/crack.svg`: hand-authored vector, original. Fonts: see `public/assets/CREDITS.md`.

## Task 2.7 intake (2026-12-04): five character layers
Delivered by the owner in the owner's original art delivery (read-only). Imported byte-for-byte into `public/assets/figures/` (`cmp` identical, SHA-256 matches the delivery's `SHA256.txt`).

| File | Bytes | SHA-256 |
|---|---|---|
| `fig_ilse.webp` | 29,330 | `7056f0549468233fa87eda4b86d5afb5c6081d2e5216010017afd56da8f724e1` |
| `fig_tomas.webp` | 29,880 | `3f65b7cff8406488d9a9d40bc3ad5acfd337d9c204a5b73f97285c5439060400` |
| `fig_june.webp` | 39,764 | `177f237014398601b56ddc43487e6f3aed70e426b752db8c4d1db2b7671c811c` |
| `fig_mara_body.webp` | 67,978 | `b5c909f73f862c89e5c41949a3657b2063675583691897a31d3a77e0382715dd` |
| `fig_mara_hand.webp` | 12,360 | `62bf9788ac2efb987eebd2eaaf5b026e1f8137b8452135a07e3f11535f5ff7c0` |

- **Delivery changed during intake.** At first read `fig_mara_body.webp` was 68,042 B / `d848b948…5fd7`; the owner replaced it at 12:55:38 BJT (68,042 → 67,978 B, new SHA above, plus `layout.py`, notes, validation and a `f14a-watch-revised.jpg` preview). The imported file is the revised one. The other four are unchanged.
- **Source images** (not committed; the owner's `originals/` folder), SHA-256: `fig_ilse.png` `7cf0393b104a8159c26b7394fd42454253261d79475f2cbc4d2bcaa10540899b`; `fig_tomas.png` `a1087b39eba96003f065349f7b4ac33ff0f20f6d11073c3c716ef3fc5adef518`; `fig_june.png` `9de75a31790e57769277ddb8d9b1df852bf91f8490c63d5f82017e3fe520d5e2`; `mara_combined.png` (source of both Mara layers) `dcd4e72e73badcdaad40b9c89de0dc2e25425188c650ab7001e1a0ea7ef294d1`.
- **Prompts:** exact prompts are in `docs/provenance/task-2-7/ASSET-NOTES.md`; the processing script is `docs/provenance/task-2-7/layout.py`. Generation date 2026-12-04 and tool ChatGPT ImageGen are the owner's statements in those notes.
- **Processing, stated plainly:** all pixel processing was done by the script (crop, resize, grayscale, tone curve, mesh warp, mask, split) and is automated, not hand editing. Provenance for these figure layers is: ImageGen / scripted processing / visual review by 奶蛙. Wenjian authorized stage clearance only (local candidate, pending final art sign-off; no manual-retouch gate). This log does not claim any manual edit.
- **Not part of this batch:** `fig_mara_back.webp` and `refl_mara_camera.webp` were left for the Task 3.5 intake below.

## Task 3.5 intake (2026-12-04): `fig_mara_back` and `refl_mara_camera`
Imported byte-for-byte (`cmp` identical) from the owner's original art delivery into `public/assets/figures/`; SHA-256 matches the delivery's `SHA256.txt`, which is stored unchanged in `docs/provenance/task-2-7/` with `ASSET-NOTES.md` (prompts, tool ChatGPT ImageGen, dates), `layout.py` and `validation-all.json`.

| File | Bytes | SHA-256 |
|---|---|---|
| `fig_mara_back.webp` | 200,390 | `48419f6133fb5684ed2e20054d785886851ba1d6ae1cb0dd38931a3388727c4d` |
| `refl_mara_camera.webp` | 62,670 | `93e8b410337f8ca36440e68aabb4fcd1bb80586f5da0e7ee80447debb133c13b` |

- Source PNGs (not committed): `fig_mara_back.png` `0f51299b6e3fb020ae50a66b5ad432bc578143989aa55fa7d609d90138fcba8a`; `refl_mara_camera.png` `cf871714eef1c11b75f600561e9a2086207c0863e987db5e194df5dc0d8dbb9c`.
- Decoded check (`scripts/tools/inspect-layers-3-5.cjs`, `docs/evidence/task3-5/layer_inspection.json`): both 1800×1200, alpha 0–255 (reflection max 178 = 0.7), maxChannelDiff 0 (grayscale). The reflection lies fully inside the window pane (x1005–1585, y140–650; 0 visible pixels outside, bounds 1118,252–1465,639); its wrist at (1350,365) is bare mid-grey (lum 0.32), with no watch in the file. `fig_mara_back` bounds 1080,320–1668,1200; three tripod legs at row 1100 (x 1099–1112, 1204–1215, 1364–1381), feet reach the bottom edge.
- Processing was scripted (crop, mesh warp, grayscale, alpha ×0.7 for the reflection), not manual retouching. Same provenance: ImageGen / scripted processing / visual review by 奶蛙; stage-cleared by Wenjian for the local candidate, pending final art sign-off.
- `src/photo/InterimArt.ts` and the `__INTERIM_ART__` hook were removed: all seven character layers are real files, and a missing one now throws.
- Evidence: `docs/evidence/task3-5/` (production-build frame exports, P2 pointer-dodge screenshots, comparison with the delivered `f11-back.jpg` and `f13-reflection.jpg`).

## Station props (2026-12-04): photographic room props rendered offline
Replaces the flat code-drawn station icons (the old `src/stations/StationSprites.ts` shapes). **No AI image generation and no downloaded or third-party asset is involved.**
- **Method:** every prop is modelled from Blender primitives (boxes, cylinders, tori, lathed profiles, subdivided sheets) with procedural materials (brushed steel, enamel, rubber, leather, cork, glass, liquid) and rendered with Cycles in Blender 5.2 (`blender -b`). Lighting: one soft area light from the upper right (the safelight side), a faint fill and rim; the game's safelight multiply layer then tints it red. Each prop also has a separate baked contact-shadow image (shadow-catcher pass).
- **Files in `public/assets/room/`:** `st_enlarger.webp`, `st_tray_dev.webp`, `st_tray_stop.webp`, `st_tray_fix.webp`, `st_loupe.webp`, `st_bottle_empty.webp`, `st_bottle_full.webp`, `st_board.webp`, `st_card.webp`, `st_slot.webp`, `st_pin.webp`, `st_contact_sheet.webp`, `st_watch.webp`, `st_watch_glare.webp`, `st_paper.webp`, `st_tongs.webp`, `st_easel_tape.webp`; shadows: `st_board_shadow.webp`, `st_bottle_empty_shadow.webp`, `st_bottle_full_shadow.webp`, `st_card_shadow.webp`, `st_contact_sheet_shadow.webp`, `st_easel_tape_shadow.webp`, `st_enlarger_shadow.webp`, `st_loupe_shadow.webp`, `st_paper_shadow.webp`, `st_pin_shadow.webp`, `st_slot_shadow.webp`, `st_tongs_shadow.webp`, `st_tray_dev_shadow.webp`, `st_tray_fix_shadow.webp`, `st_tray_stop_shadow.webp`.
- **Perspective pass (2026-12-04):** the enlarger, trays, loupe, bottle, contact sheet, paper and tongs were re-rendered with a level perspective camera that matches the `room_bg` bench (horizon, vanishing point and focal length estimated in `docs/evidence/perspective/README.md`, uncertainty stated there) instead of per-prop orthographic views at 12-62 degrees. Same models and materials; the loupe now lies flat and the contact sheet is 0.72 scale. `propMeta.json` gained `ox` (placement point inside the sprite) and the contact sheet's film-strip corner anchors.
- **Procedural textures:** the cork grain, the contact-sheet film strip and sprocket holes are painted by numpy code in `scripts/tools/props/render_props.py`; no photographs or scans.
- **Reproduce:** `blender -b -P scripts/tools/props/render_props.py -- /tmp/props` then `blender -b -P scripts/tools/props/to_webp.py -- /tmp/props public/assets/room src/stations/propMeta.json` (`propMeta.json` records each sprite's size, shadow offset and anchor points such as the lens and the easel).
- **Text on props:** none; labels are drawn by the game (so they can be translated).
- Generated and reviewed by the Kiro agent in the owner's local worktree; not a manual retouch. Licence: MIT with the repository.
