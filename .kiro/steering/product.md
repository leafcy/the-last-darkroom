---
inclusion: always
---

# Product: The Last Darkroom

## One-line pitch
A ~10-minute browser horror-puzzle game in a single red-lit darkroom. The darkroom *is* the interface: the player develops, dodges, overlays and re-crops old photographs to answer one question — **who was cut out of the picture?**

Tagline: *A red-lit darkroom horror puzzle: develop, dodge and re-crop old photographs to find who was cut out of the picture.*

## Why this exists
- Entry for **Kiroween 2026**, **Costume Contest** category ("a haunting user interface that's polished and unforgettable; spooky design elements that enhance your app's function"), targeting **Best Student Project: Costume Contest**.
- Judging, 20% each: Potential Impact, Technological Implementation (how deeply Kiro is used), Design (complete, coherent, polished), Innovation, Presentation (3-minute video). Prefer choices that make the game **complete, polished and demo-able in 3 minutes** over choices that add scope.
- Deadline: submit by 2026-12-04 (Asia/Taipei); hard cutoff 2026-12-05 06:00 Asia/Taipei. Feature freeze 2026-12-01.

## Audience & impact
- Primary: a judge on a desktop browser, no instructions, 5–10 minutes. They must know what to do within 30 seconds.
- Players of short narrative puzzle games, and a generation that has never seen a darkroom: the game teaches real analog printing (development time, dodging, sandwiching negatives, full-frame printing) by doing.
- Theme: cropping as erasure — a light media-literacy moment about how framing edits history.
- Reusable accessibility pattern: an all-red UI that carries every piece of information through luminance and shape.

## Experience pillars
1. **The darkroom is the interface.** No floating HUD. Timer = a cracked wristwatch. Chemistry = liquid level in a bottle. Progress = empty pin slots on the clue board. Hints = notes slipped under the door. Loading = film pulled from a canister. Mute = an old radio knob (plus a standard mute icon). Restart = a "Develop again" stamp. Cursor changes to the active tool (tongs, dodging disc, loupe).
2. **Slow dread, no jump scares.** Unease from sound, slow reveals and small wrongness. No sudden loud stings, no faces popping on screen.
3. **Fair puzzles, never stuck.** One new action per puzzle. A four-tier in-world hint system. Critical prints are always repeatable; a reserve bottle funds them when chemistry runs out.
4. **Readable in red.** Every clue reads through luminance and shape, never hue or sound alone.
5. **Identity without faces.** Faces are lost in backlight and halation. People are recognised by silhouette, garment brightness, accessories and seat number.

## Characters
| Name | Seat | Identity cues |
|---|---|---|
| Ilse | 1 | bob haircut, dark turtleneck |
| Tomas | 2 | flat cap, mid-grey coat, round glasses glint |
| June | 3 | high ponytail, dark checked shirt |
| **Mara** | 4 (standing, hand on the chair back) | shoulder-length hair, **light knitted cardigan (brightest garment)**, **cracked watch on left wrist** |

## Story & flow (single ending)
Film roll frames used: 11 (Mara from behind, setting the self-timer), 12 (numbered seats), 12A (name cards, same tripod), 13 (night window), 14A (the group photo).

1. **Opening hook (0:00–0:30).** Darkness, a click, the safelight blooms. A sheet already lying in the developer surfaces *by itself*: three people and an empty chair. The watch starts ticking; "Who was cut out?" develops at the paper's edge. First action: lift it with tongs into the stop bath.
2. **Puzzle 1 — Development time (tutorial).** Reprint frame 14A with the enlarger's taped-down old crop. Too short = faint; too long = black. Lifted in the window, a hand with a light knitted cuff appears on chair 4's back at the right edge. The loupe on the contact sheet shows frame 14A is wider than the print, but a coffee ring hides who is there.
3. **Puzzle 2 — Dodging.** Frame 13 needs a long exposure for the room, which buries the window in black. Holding the fixed dodging disc over the window during exposure lightens it and reveals a reflection: the photographer, light cardigan, a **cracked watch**.
4. **Puzzle 3 — Overlay.** Sandwich frames 12 and 12A, aligned by sprocket notches. Seat numbers meet name cards: **seat 4 = Mara**, the empty chair.
5. **Climax — Reprint.** The easel tape ("Not until you know who.") falls away. Exposing the old crop cuts Mara out again (free reprint). Widening the crop to the film edge keeps her face and the edge code "14A" (proof it is the full original frame).
6. **Ending.** The full print surfaces. The loupe finds Mara's wrist: the same crack as the player's watch (one shared vector path). The blank "Printed by: ____" on the back develops into "Mara". The door opens for the first time; white light floods in. Credits end with *For everyone who was cropped out.* "Develop again" restarts.

Foreshadowing beats, in order: cracked watch timer → every print's blank "Printed by" (the board print's is scratched out) → light cuff on the hand → contact sheet frame 11 (someone in a light cardigan at the tripod) → cracked watch in the reflection → seat 4 = Mara → ending.

## Hint tiers (all in-world, never pop-ups)
1. Only objects relevant to the current step get the shared outline.
2. Idle ≈45 s → a handwritten note slides under the door ("Too soon." / "Hold back the light." / "Line up the notches." / "All of it. Borders too.").
3. Two fails or idle ≈90 s → a tool-level assist (window ticks on the watch face, a faint disc shadow over the window, glowing notches).
4. Four fails → the safelight flickers toward the right object; the note is nearly explicit. Never solve it for the player.

## Must have
Opening hook, the three puzzles, the climax, the ending, restart, hint tiers, ambient loop + ~10 SFX, mute, deploy to GitHub Pages, AI-asset disclosure in README.

## Explicitly out of scope (do not build, do not suggest)
Free walking / multiple rooms, real-time fluid simulation, voice acting, branching endings, save/load, settings menu, mobile/touch layout, a fake "old computer" OS shell, live-action photography of real people.

## Tone & copy
English only. Short, plain sentences. Notes read like handwriting on tape. Never explain the twist before the ending.
