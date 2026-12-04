# Requirements Document — darkroom-core

## Introduction

*The Last Darkroom* is a single-screen browser horror-puzzle game (Phaser 3 + TypeScript) for the Kiroween 2026 Costume Contest category. The darkroom is the whole interface: the player develops, dodges, overlays and re-crops photographs to discover who was cut out of a group picture. This spec covers the paper processing state machine, chemistry and the reserve bottle, the solvability guarantee, the opening hook, three puzzles, the climax, the ending, the in-world hint system, the diegetic interface, runtime photo compositing, accessibility, audio, data and deployment.

Notation: EARS (`WHEN … THE SYSTEM SHALL …`, plus `WHILE`, `IF … THEN`, `WHERE`). "Critical" = required to reach the ending. All numbers referenced by name live in JSON data or `src/config/tuning.ts`.

**Task 0 thin-slice status (approved deviations, not requirement changes):**
- Req 13 (photo compositing): procedural silhouettes in Task 0; real FrameComposer pending Task 2.
- Req 15 (audio): AudioDirector and SFX pending Task 6.
- Req 1.3 (DevelopPipeline shader): shader exists but not wired to scene rendering; pending Task 2.2.
- Req 10.2 (loupe magnification): loupe UI present; actual magnification pending Task 3.1.
- All solvability guarantees (Req 3), systems (Req 1–2), clue graph (Req 10), and hints (Req 11) are fully implemented and tested.


## Glossary
- **Sheet** — one piece of photographic paper moving through the process.
- **Frame** — one image on the film roll (`f11`, `f12`, `f12a`, `f13`, `f14a`), composited at runtime from layers.
- **Development time (t)** — seconds a sheet has spent in the developer.
- **Reveal window** — `[peakStart, peakEnd]`, when a target layer is readable.
- **Dodge coverage** — fraction of the exposure during which the disc covered the dodge region.
- **Reserve bottle** — Mara's labelled spare developer that funds critical prints when chemistry is short.

---

### Requirement 1 — Paper processing state machine

**User Story:** As a player, I want to handle paper the way a real darkroom works (expose → develop → stop → fix → inspect), so that the interface itself feels physical.

#### Acceptance Criteria
1. WHEN the player loads a frame in the enlarger and switches the lamp on THE SYSTEM SHALL create a sheet in state `exposed`, recording exposure time, crop rectangle and dodge coverage.
2. WHEN an `exposed` sheet is dropped into the developer tray THE SYSTEM SHALL move it to `developing` and start accumulating development time.
3. WHILE a sheet is `developing` THE SYSTEM SHALL render the image density from development time continuously (≥ 30 updates per second).
4. WHILE a sheet is `developing` and the player rocks the tray THE SYSTEM SHALL multiply the development rate by `AGITATION_RATE_MULT` and play the slosh sound.
5. WHEN the player lifts a `developing` sheet with tongs into the stop bath THE SYSTEM SHALL freeze its density and move it to `stopped`.
6. WHEN a `stopped` sheet has been in the fixer for `FIX_TIME_S` THE SYSTEM SHALL move it to `fixed` and make it inspectable with the loupe and pinnable on the clue board.
7. IF a sheet is moved out of order THEN THE SYSTEM SHALL return it to its previous station and show a one-line handwritten hint.
8. IF a sheet stays in the developer beyond `fogStart` THEN THE SYSTEM SHALL fog it progressively and mark it `ruined` once density exceeds `RUINED_DENSITY`.
9. WHEN a sheet becomes `fixed` THE SYSTEM SHALL evaluate which clue layers are readable from its frozen parameters and emit `clue:found` for each newly readable clue.
10. WHEN any sheet becomes `fixed` THE SYSTEM SHALL show a blank "Printed by: ____" line on its back.

### Requirement 2 — Chemistry and the reserve bottle

**User Story:** As a player, I want limited chemistry so that careless test prints matter, without ever being locked out.

#### Acceptance Criteria
1. WHEN a new game starts THE SYSTEM SHALL set chemistry to `CHEM_START` and show it as the liquid level in a bottle (shape and luminance, not colour).
2. WHEN a sheet enters the developer THE SYSTEM SHALL deduct that print's `chemCost`.
3. IF a non-critical print is started with chemistry below its `chemCost` THEN THE SYSTEM SHALL refuse it and show the empty-bottle note.
4. IF a print required for an unfound critical clue is started with chemistry below its `chemCost` THEN THE SYSTEM SHALL fund it from the reserve bottle at zero cost.
5. WHEN the reserve bottle is used for the first time THE SYSTEM SHALL reveal its handwritten label "For when you need it. — M."
6. THE SYSTEM SHALL never let chemistry go below zero.

### Requirement 3 — Solvability guarantee

**User Story:** As a player, I want every mistake to be recoverable, so that the game is always finishable in one sitting.

#### Acceptance Criteria
1. THE SYSTEM SHALL allow every critical print to be repeated an unlimited number of times.
2. WHEN a critical sheet is `ruined` THE SYSTEM SHALL keep the frame, enlarger settings and crop so the player can reprint immediately.
3. WHEN any data file in `src/data/` changes THE SYSTEM (tooling) SHALL validate it against its schema, check cross-field rules, and simulate the clue graph under worst-case chemistry spend, failing with a readable error if any critical clue is unreachable or unrecoverable.
4. THE SYSTEM SHALL include a property-based test asserting that for any generated sequence of player actions followed by the ideal remaining actions, the ending is reachable and chemistry never goes negative.
5. THE SYSTEM SHALL include a golden-path test that plays from the opening to the ending through `GameState` without rendering, and a "clumsy" variant that ruins every critical print once first.

### Requirement 4 — Opening hook

**User Story:** As a judge opening the link cold, I want something striking to happen and to know my goal within 30 seconds.

#### Acceptance Criteria
1. WHEN preloading runs THE SYSTEM SHALL show progress as film being drawn out of a canister.
2. WHEN loading completes THE SYSTEM SHALL show the title developing like a print in a tray, with a single "Enter the darkroom" action and the mute control.
3. WHEN the player enters THE SYSTEM SHALL start in darkness, play the safelight switch sound, and fade the safelight up over `SAFELIGHT_FADE_S`.
4. WHEN the safelight is up THE SYSTEM SHALL develop, without player input, a sheet already in the developer showing the cropped group photo (three people and an empty chair), then develop the words "Who was cut out?" along its edge.
5. WHEN the opening sheet has finished developing THE SYSTEM SHALL start the watch timer and outline only the tongs and stop bath, so the first action is to lift the sheet.
6. WHEN the opening sheet reaches `fixed` THE SYSTEM SHALL pin it to the clue board and outline the contact sheet and enlarger.
7. THE SYSTEM SHALL not use pop-up tutorial dialogs.

### Requirement 5 — Puzzle 1: Development time (tutorial)

**User Story:** As a player, I want to learn development by timing a print, so that I discover the first clue.

#### Acceptance Criteria
1. WHILE the climax has not started THE SYSTEM SHALL keep the enlarger easel locked to the old crop, shown as taped down with the note "Not until you know who."
2. WHEN the player prints frame `f14a` THE SYSTEM SHALL use the reveal windows in `p1_develop.json`.
3. IF the sheet is stopped before the hand layer's `peakStart` THEN THE SYSTEM SHALL produce a faint print with the hand unreadable.
4. IF the sheet is stopped after the hand layer's `peakEnd` THEN THE SYSTEM SHALL produce a dark print with the hand unreadable.
5. WHEN the sheet is stopped inside the hand layer's reveal window THE SYSTEM SHALL produce a print in which a hand with a light knitted cuff on chair 4's back is readable, and emit `clue_extra_hand`.
6. WHEN the player inspects frame `14A` on the contact sheet with the loupe after `clue_extra_hand` THE SYSTEM SHALL show that the frame extends beyond the print's right edge while a coffee ring obscures who is there, and emit `clue_frame_wider`.
7. WHEN both P1 clues are found THE SYSTEM SHALL unlock frame `f13` and the dodging disc.

### Requirement 6 — Puzzle 2: Dodging

**User Story:** As a player, I want to hold back light from part of a print, so that I can rescue detail hidden in a dark window.

#### Acceptance Criteria
1. WHEN the player prints frame `f13` with its required exposure and no dodging THE SYSTEM SHALL render the window region near-black, with the reflection unreadable.
2. WHILE the lamp is on and the player holds the dodging disc THE SYSTEM SHALL accumulate dodge coverage of the window region per frame.
3. WHEN the exposure ends with coverage inside `[dodge.min, dodge.max]` THE SYSTEM SHALL print the window lighter so that the reflection (a photographer in a light cardigan with a cracked watch) is readable after development, and emit `clue_cracked_watch`.
4. IF coverage is below `dodge.min` THEN THE SYSTEM SHALL leave the window too dark; IF coverage is above `dodge.max` THEN THE SYSTEM SHALL leave it washed out and flat; in both cases the reflection SHALL be unreadable and the print repeatable.
5. THE SYSTEM SHALL offer only a fixed-size circular disc on a wire, never free-hand painting.
6. WHERE `prefers-reduced-motion` is set THE SYSTEM SHALL disable simulated hand tremor on the disc.

### Requirement 7 — Puzzle 3: Overlay

**User Story:** As a player, I want to sandwich two negatives by their sprocket notches, so that seat numbers and names combine.

#### Acceptance Criteria
1. WHEN `clue_cracked_watch` is found THE SYSTEM SHALL make negatives `f12` (numbered seats) and `f12a` (name cards) available at the overlay carrier.
2. WHEN both negatives are in the carrier THE SYSTEM SHALL let the player drag the top negative within the carrier.
3. WHEN the notch alignment error is within `snapTolerance` THE SYSTEM SHALL snap them together, play the snap sound, flash the shared outline, and show the combined image.
4. WHILE aligned THE SYSTEM SHALL show each name card above its seat number, with seat 4 reading "Mara".
5. WHEN the player pins the aligned overlay to the clue board THE SYSTEM SHALL emit `clue_name_mara` and mark the empty chair on the board print.
6. IF misaligned THEN THE SYSTEM SHALL show a doubled, unreadable image and no clue.

### Requirement 8 — Climax: the reprint choice

**User Story:** As a player, I want to choose to widen the crop, so that I put Mara back into the photograph myself.

#### Acceptance Criteria
1. WHEN `clue_name_mara` is found THE SYSTEM SHALL drop the easel tape, load `f14a` with the old crop, and make the four crop edges draggable within the negative bounds.
2. IF the player exposes with a crop that does not fully contain both `maraFaceRect` and `edgeCodeRect` THEN THE SYSTEM SHALL produce a print without Mara (the empty chair again) and allow an immediate reprint at no chemistry cost.
3. WHEN the player exposes with a crop containing both rectangles and develops inside the reveal window THE SYSTEM SHALL emit `clue_full_print` and start the ending.
4. THE SYSTEM SHALL show the edge code "ORION 400 14A" on the full print, matching the contact sheet frame number.

### Requirement 9 — Ending and restart

**User Story:** As a player, I want a quiet, surprising ending that recontextualises everything I saw.

#### Acceptance Criteria
1. WHEN the ending starts THE SYSTEM SHALL move the loupe to Mara's left wrist and show her watch beside the player's watch timer, with an identical crack shape rendered from the same vector path.
2. WHEN the player turns the print over THE SYSTEM SHALL develop the blank "Printed by" line into "Mara" over `SIGNATURE_REVEAL_S`.
3. WHEN the signature is complete THE SYSTEM SHALL make the darkroom door interactive for the first time.
4. WHEN the player opens the door THE SYSTEM SHALL fade to white over `ENDING_WHITEOUT_S`, then show credits ending with "For everyone who was cropped out." and a "Develop again" stamp.
5. WHEN the player clicks "Develop again" THE SYSTEM SHALL reset `GameState` without reloading the page.
6. THE SYSTEM SHALL have exactly one ending and SHALL NOT use jump scares (no one-shot above `MAX_SFX_GAIN`, no sudden full-screen image).

### Requirement 10 — Clue board, loupe and contact sheet

**User Story:** As a player, I want to collect and inspect evidence and see my progress.

#### Acceptance Criteria
1. WHEN a clue is found THE SYSTEM SHALL pin its print or note to the clue board with a short handwritten caption.
2. WHEN the player drags the loupe over a fixed print or the contact sheet THE SYSTEM SHALL magnify the area at `LOUPE_ZOOM`.
3. THE SYSTEM SHALL show progress as filled versus empty pin slots on the board, without numeric counters.
4. THE SYSTEM SHALL render the contact sheet from the composited frames, including frame `11` (a figure in a light cardigan at a tripod, seen from behind).

### Requirement 11 — In-world hint system

**User Story:** As a player who is stuck, I want gentle in-world nudges that escalate, so that I never quit.

#### Acceptance Criteria
1. WHILE a puzzle step is active THE SYSTEM SHALL outline only the objects relevant to that step (tier 1).
2. WHEN the player is idle on a step for `HINT_IDLE_T2_S` THE SYSTEM SHALL slide a handwritten note under the door with that step's tier-2 text from `hints.json`.
3. WHEN the player fails a step `HINT_FAILS_T3` times or is idle for `HINT_IDLE_T3_S` THE SYSTEM SHALL show the step's tool-level assist (watch-face ticks for reveal windows, a faint disc shadow over the window, glowing notches, crop guide at the film edge).
4. WHEN the player fails a step `HINT_FAILS_T4` times THE SYSTEM SHALL flicker the safelight toward the relevant object and show the tier-4 note.
5. THE SYSTEM SHALL never perform the solving action for the player.
6. WHEN a step is completed THE SYSTEM SHALL reset that step's hint timers and counters.

### Requirement 12 — Diegetic interface

**User Story:** As a player, I want every control to be an object in the room, so that the interface itself is haunting.

#### Acceptance Criteria
1. THE SYSTEM SHALL present the timer as the cracked wristwatch, chemistry as a bottle level, progress as board pins, hints as notes under the door, loading as film from a canister, and restart as a stamp.
2. WHEN the active tool changes THE SYSTEM SHALL change the cursor to that tool (tongs, dodging disc, loupe) while keeping a clear hotspot.
3. THE SYSTEM SHALL provide a radio knob on the shelf for sound plus a standard mute icon that is always visible.

### Requirement 13 — Runtime photo compositing

**User Story:** As the developer, I want photos composited from shared layers, so that characters stay consistent across frames without real photography.

#### Acceptance Criteria
1. WHEN a frame is needed THE SYSTEM SHALL composite it from its frame JSON: base plate, figure layers, prop layers and text layers rendered with bundled fonts.
2. THE SYSTEM SHALL use exactly one layer file per character pose across all frames.
3. THE SYSTEM SHALL generate negatives (inversion, base fog, sprocket holes, notches, edge codes) and the contact sheet from composited frames in code.
4. THE SYSTEM SHALL render the photo watch from the same crack SVG used by the UI watch.
5. THE SYSTEM SHALL keep all faces without identifiable detail; identity cues are silhouette, garment luminance, accessories and seat.

### Requirement 14 — Accessibility

**User Story:** As a colour-blind or sound-off player, I want every clue to remain perceivable.

#### Acceptance Criteria
1. THE SYSTEM SHALL convey every clue and interactive state through luminance contrast ≥ `MIN_CLUE_LUMA_DELTA` and/or shape, never hue alone.
2. THE SYSTEM SHALL pair every information-carrying sound with a simultaneous visual cue.
3. WHEN the pointer hovers an interactive object THE SYSTEM SHALL show the same outline style for every object.
4. WHEN the player clicks the mute icon, turns the radio knob off, or presses `M` THE SYSTEM SHALL toggle all audio and reflect the state on the icon.
5. WHERE `prefers-reduced-motion` is set THE SYSTEM SHALL reduce flicker, shake and tremor while preserving all information (tier-4 flicker becomes a steady glow).
6. THE SYSTEM SHALL keep UI text ≥ `MIN_TEXT_PX` logical pixels with contrast ≥ 4.5:1.
7. WHERE the dev URL flag `grayscale=1` is present THE SYSTEM SHALL desaturate the final frame for verification.

### Requirement 15 — Audio

**User Story:** As a player, I want a quiet, textured soundscape.

#### Acceptance Criteria
1. WHEN the darkroom scene starts THE SYSTEM SHALL loop the ambient track at `AMBIENT_GAIN`.
2. THE SYSTEM SHALL provide at least: enlarger switch, watch tick, paper into tray, slosh, tongs, negative slide, notch snap, loupe, note under door, door handle, ending swell.
3. THE SYSTEM SHALL start audio only after the first user interaction.

### Requirement 16 — Data-driven content

**User Story:** As the developer, I want all puzzle, frame, hint and story facts in validated JSON.

#### Acceptance Criteria
1. THE SYSTEM SHALL load puzzles, frames, hints and story from `src/data/` and validate them against `src/data/schema/` at build time and in development at load time.
2. IF a data file fails validation THEN THE SYSTEM SHALL stop with the file path and failing JSON pointer.
3. THE SYSTEM SHALL contain no puzzle-specific literal numbers in scene or system code.

### Requirement 17 — Performance, deployment and disclosure

**User Story:** As a judge, I want the game to open instantly from a link, and I want honesty about how it was made.

#### Acceptance Criteria
1. WHEN deployed THE SYSTEM SHALL be reachable at the public GitHub Pages URL with all asset paths resolving under the repository base path.
2. THE SYSTEM SHALL keep total download under `MAX_BUNDLE_MB` and show preload progress.
3. WHILE the darkroom scene runs on a mid-range laptop THE SYSTEM SHALL sustain 60 fps.
4. IF WebGL is unavailable THEN THE SYSTEM SHALL show a plain message that a WebGL-capable browser is required.
5. WHEN the built game loads in the headless smoke test THE SYSTEM SHALL reach the title scene with zero console errors.
6. THE SYSTEM's README and credits SHALL disclose AI-assisted assets and list fonts and audio sources with licences.
