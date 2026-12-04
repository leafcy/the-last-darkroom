// All named constants for the game — Req 16.3: no magic numbers in scene or system code.
// Numbers here are tuning values; puzzle-specific facts live in src/data/.

// --- Chemistry ---
/** Starting developer volume in arbitrary units. Req 2.1 */
export const CHEM_START = 10;

// --- Paper processing ---
/** Seconds in fixer before a sheet is fixed. Req 1.6 */
export const FIX_TIME_S = 3;
/** Development rate multiplier during tray agitation. Req 1.4 */
export const AGITATION_RATE_MULT = 1.4;
/** Deliberate pause in the stop bath during a continuous transfer on later prints. */
export const STOP_DIP_S = 0.4;
/** Developer drains from lifted paper. Residual developer still acts until the stop bath. */
export const LIFTED_DEVELOP_RATE = 0.25;
/** The clock runs faster while ordinary paper develops to completion. */
export const ROUTINE_DEVELOP_RATE = 2;
/** Normalised density threshold above which a sheet is ruined. Req 1.8 */
export const RUINED_DENSITY = 0.95;
/** Minimum acceptable peak window (peakEnd − peakStart) in seconds. Req 3.3 */
export const MIN_FAIR_WINDOW_S = 3;

/** Seconds over which fog ramps from fogStart to full fog (fogEnd = fogStart + this). Req 1.8 */
export const FOG_RAMP_S = 6;
/** Minimum real-time width of a reveal window while agitating: (peakEnd − peakStart) / AGITATION_RATE_MULT. Req 3.3 */
export const MIN_AGITATED_WINDOW_S = 2.5;
/** Minimum width of a dodge coverage band (max − min), so the hold is humanly achievable. Req 6.3 */
export const MIN_DODGE_BAND = 0.2;
/** Dodge and crop tolerance for imprecise dragging (normalised). Req 8.2 */
export const CROP_TOLERANCE = 0.01;

// --- Overlay carrier (Puzzle 3). Req 7.2 ---
/** The top negative starts this many carrier pixels off-register, so the player must drag it. */
export const OVERLAY_START_OFFSET_X_PX = 64;
/** Carrier width in pixels; converts drag pixels to the normalised offsets used by puzzle data. */
export const OVERLAY_CARRIER_W_PX = 400;
export const OVERLAY_CARRIER_H_PX = 267;

// --- Photo quality ---
/** Minimum luminance delta for a clue layer to be accepted. Req 14.1 */
export const MIN_CLUE_LUMA_DELTA = 0.18;
/** Loupe magnification scale. Req 10.2 */
export const LOUPE_ZOOM = 2.5;

// --- Audio ---
/** Master gain cap for one-shot SFX. Req 9.6 */
export const MAX_SFX_GAIN = 0.6;
/** Ambient loop gain. Req 15.1 */
export const AMBIENT_GAIN = 0.3;

// --- Timing ---
/** Safelight fade-up duration in seconds. Req 4.3 */
export const SAFELIGHT_FADE_S = 2.5;
/** Signature reveal animation duration in seconds. Req 9.2 */
export const SIGNATURE_REVEAL_S = 3;
/** Ending whiteout fade duration in seconds. Req 9.4 */
export const ENDING_WHITEOUT_S = 3.2;

// --- Hint system ---
/** Idle seconds before tier 1 (the shared outline on objects relevant to this step). Nothing is outlined before. */
export const HINT_IDLE_T1_S = 30;
/** Fail count that triggers tier 1 straight away: after one miss the relevant objects are outlined. */
export const HINT_FAILS_T1 = 1;
/** Idle seconds before tier-2 note slides under door. Req 11.2 */
export const HINT_IDLE_T2_S = 45;
/** Idle seconds before tier-3 tool assist. Req 11.3 */
export const HINT_IDLE_T3_S = 90;
/** Fail count that triggers tier-3. Req 11.3 */
export const HINT_FAILS_T3 = 2;
/** Fail count that triggers tier-4. Req 11.4 */
export const HINT_FAILS_T4 = 4;

// --- Asset limits (tech.md "Assets"; enforced by scripts/check-assets.ts). Req 17.2 ---
/** Photo layer pixel size (width × height) and byte cap. */
export const PHOTO_LAYER_W = 1800;
export const PHOTO_LAYER_H = 1200;
export const PHOTO_LAYER_MAX_KB = 400;
/** Room background pixel size and byte cap. */
export const ROOM_BG_W = 2560;
export const ROOM_BG_H = 1440;
export const ROOM_BG_MAX_KB = 700;
/** Audio byte caps. */
export const AMBIENT_MAX_KB = 1536;
export const SFX_MAX_KB = 150;

// --- Accessibility ---
/** Minimum UI text size in logical pixels. Req 14.6 */
export const MIN_TEXT_PX = 14;

// --- Performance ---
/** Maximum total download in megabytes. Req 17.2 */
export const MAX_BUNDLE_MB = 20;

// --- Layout (1280×720 logical canvas). Req 17.3 ---
// Aligned to public/assets/room/room_bg.webp (2560×1440 shown at half size): the counter top
// is the band y≈420–530 from x=0 to x≈1085, the sink sits at x≈875–1075, the door at x≈1095–1265
// and the safelight at x≈880, y≈50–140. Stations stand ON the counter top, never below its front edge.
export const LAYOUT = {
  width: 1280,
  height: 720,
  titleFontSize: 64,
  fallbackFontSize: 28,

  /** Counter top band in logical pixels (where objects may stand). */
  counterTopY: 425, counterFrontY: 535,
  /** Front edge of the counter's top surface (room_bg art), measured where the lit top meets the dark
   *  front lip. Every object resting on the counter has its base anchor placed on this line so props of
   *  different heights (the tall enlarger, the squat trays) all read as standing on the same surface. */
  counterSurfaceY: 513,
  /** Where standing props touch the bench: their front-bottom edge sits this far inside the table's front edge
   *  (counterSurfaceY), so nothing is perched on the lip. The bench top is seen at roughly 24 degrees from the
   *  camera (docs/evidence/perspective); props are rendered at that elevation (TABLE_ELEV in render_props.py). */
  propBaseY: 502,

  // Station X positions (logical pixels). Y is derived from counterSurfaceY and each sprite's own height
  // (see DarkroomScene's `onCounter` helper) so every object's base lands on the same surface line
  // regardless of how tall its render is.
  contactSheetX: 68,
  loupeX: 232,
  trayDevX: 340,
  trayStopX: 485,
  trayFixX: 630,
  enlargerX: 800,
  exposeBtnX: 833, exposeBtnY: 325,
  chemBottleX: 930,
  clueBoardX: 126, clueBoardY: 226,
  watchX: 1009, watchY: 479,
  radioX: 1010, radioY: 150,
  doorX: 1180, doorY: 362,
  safelightX: 880, safelightY: 120,

  /** Tray footprint and the tray-side sheet thumbnail. */
  trayW: 132, trayH: 66,
  /** The easel / print window on the wall (centre and size, 3:2). */
  printViewX: 475, printViewY: 222, printViewW: 420, printViewH: 280,
  /** Gap between a prop's bottom edge and its name label. */
  labelGap: 9,

  // Clue board pin slots (up to 5)
  boardPins: [
    { x: 60, y: 120 },
    { x: 130, y: 120 },
    { x: 200, y: 120 },
    { x: 60, y: 200 },
    { x: 130, y: 200 },
  ],
} as const;

export const BACKGROUND_COLOR = '#000000';
/** Safelight red used for the multiply layer */
export const SAFELIGHT_COLOR = '#ff2200';
export const TITLE_COLOR = '#ff2a1a';
export const FALLBACK_TEXT_COLOR = '#ffffff';
/** Shared outline colour / style (above safelight tint to preserve luminance). Req 14.3 */

// --- Task 2: compositing, shader, enlarger (Req 1.x, 13.x) ---
/** Composited frame textures are built at this fraction of the 1800×1200 source (display size is ≤ 420 px). Req 13.1 */
export const COMPOSE_SCALE = 0.5;
/** Seconds the enlarger lamp stays lit in the (time-lapsed) exposure of puzzle 1 and 4. Req 1.1 */
export const LAMP_ANIM_S = 1.6;
/** Extra development seconds that deep shadows get as a head start (latent image); shadows surface first. Req 1.3 */
export const LATENT_SPREAD_S = 3;
/** Overall exposure gain fed to the develop shader. Req 1.3 */
export const EXPOSURE_GAIN = 1.0;
/** Film grain strength in the develop shader (0 = none). */
export const GRAIN_STRENGTH = 0.07;
/** Width of the soft edge of the dodge band, as a fraction of coverage. Req 6.4 */
export const DODGE_BAND_SOFT = 0.08;
/** Dodging disc radius as a multiple of the target region radius (fixed size, never free-hand). Req 6.5 */
export const DODGE_DISC_R_MULT = 1.3;
/** Hand tremor of the dodging disc in logical px (disabled with prefers-reduced-motion). Req 6.6 */
export const DODGE_TREMOR_PX = 2;
/** How far the window's burnt-in black is lightened by a dodge inside the band (0–1). Req 6.3 */
export const DODGE_LIGHTEN = 0.075;
/** Inner glass of frame 13's upper sash, normalized to the source plate. */
export const DODGE_GLASS = [1003 / 1800, 148 / 1200, 1580 / 1800, 645 / 1200] as const;
/** Extra darkening of a developing print between its peak end and the fog start (0–1). Req 1.8 */
export const OVERDEVELOP_DARKEN = 0.3;
/** Peak of the Gaussian-ish tray rocking motion in px while agitating. Req 1.4 */
export const AGITATE_ROCK_PX = 3;
/** Edge-code band height as a fraction of the frame height (film rebate at the top of every frame). Req 13.3 */
export const REBATE_FRAC = 0.075;
/** Opacity of the dimmed easel projection preview. */
export const EASEL_PREVIEW_ALPHA = 0.55;

/** Depth ladder: everything below SAFELIGHT is lit by the safelight; outlines render above it (tech.md). */
export const DEPTH = {
  room: 0, stations: 20, print: 50, darkness: 88, glow: 89, safelight: 90,
  status: 95, hud: 100,
} as const;

/** UI font families (bundled in public/assets/fonts; loaded in PreloadScene). */
/** The Latin faces carry English; the trailing CJK families are system fonts (nothing is downloaded) that give
 *  Simplified Chinese real glyphs on macOS, Windows, Linux and Android instead of an arbitrary browser pick. */
const CJK_SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Micro Hei"';
const CJK_HAND = '"Kaiti SC", "STKaiti", "KaiTi", "Noto Serif CJK SC"';
const CJK_SERIF = '"Songti SC", "STSong", "SimSun", "Noto Serif CJK SC"';
export const FONT = {
  ui: `ibm-plex-mono, ${CJK_SANS}, monospace`,
  note: `caveat, ${CJK_HAND}, ${CJK_SANS}, cursive`,
  stamp: `special-elite, ${CJK_SERIF}, ${CJK_SANS}, monospace`,
  title: `serif, ${CJK_SERIF}`,
} as const;
/** Language switch (top right, left of the mute control). */
export const LANG_SWITCH = { x: 1280 - 62, y: 20, width: 72, height: 34, hitHeight: 64, fontPx: 20 } as const;

/** Paper white of an unexposed sheet (warm, so it reads under the red multiply). */
export const PAPER_COLOR = 0xe9dfcf;
/** Photo watch face diameter as a fraction of frame width at layer scale 1 (rasterised from crack.svg). Req 13.4 */
export const WATCH_PHOTO_DIAM_FRAC = 0.035;
/** Blur applied to the photo watch so it matches film softness, in frame px. Req 13.4 */
export const WATCH_PHOTO_BLUR_PX = 1.2;
/** Luminance of text cards (seat tags, name cards) and their ink, 0–255. */
export const CARD_PAPER_LUMA = 224;
export const CARD_INK_LUMA = 24;
/** Edge-code rebate: band darkness and ink luminance (0–255) and font size as a fraction of frame height. */
export const REBATE_BAND_LUMA = 14;
export const EDGE_CODE_INK_LUMA = 214;
export const EDGE_CODE_FONT_FRAC = 0.032;
/** Seconds before the clue layer's peak over which it fades from its faint ghost to fully readable. Req 5.3 */
export const CLUE_RAMP_S = 1.5;
/** Opacity of the faint pre-peak ghost of a clue layer (well under MIN_CLUE_LUMA_DELTA once multiplied by lumaDelta). Req 5.3 */
export const CLUE_GHOST_ALPHA = 0.12;
/** Contrast lift for the small portion of the cuff inside the narrow first print. */
export const CUFF_PRINT_TONE_LIFT = 0.46;
/** Lower right chair back, inside the old crop and below the cuff (1800 × 1200 frame). */
export const P1_CHAIR_DETAIL = { x: 1250 / 1800, y: 570 / 1200, w: 150 / 1800, h: 96 / 1200 } as const;
/** The early plate holds shallow density until the fine chair detail starts to separate. */
export const P1_EARLY_PLATE_DENSITY = 0.16;
/** Development seconds on each side of the scoring boundary over which contrast opens up. */
export const P1_PLATE_CONTRAST_RAMP = { before: 0.18, after: 0.48 } as const;
/** Grain animation rate in frames per second (frozen with prefers-reduced-motion). */
export const GRAIN_FPS = 12;
/** Extra pixels around an object's bounds for the shared outline. */
/** Seconds the tier-3 watch window marks stay lit. Req 11.3 */
export const WATCH_LIT_SECONDS = 8;

// --- Safelight multiply layer (Task 2.3; design.md render order, tech.md) ---
/** Falloff radius of the safelight tint from the lamp, in logical px. */
export const SAFELIGHT_RADIUS_PX = 1000;
/** Tint colours (0–255 RGB) at the lamp, midway and at the edge. Multiplied onto the scene, so they only dim and warm it. */
export const SAFELIGHT_TINT = {
  centre: [255, 226, 214],
  mid: [240, 160, 142],
  edge: [172, 88, 76],
} as const;
/** Position of the mid colour stop along the falloff (0–1). */
export const SAFELIGHT_MID_STOP = 0.45;
/** Extra brightening of the tint at the lamp during the tier-4 flicker (0–1). Req 11.4 */
export const SAFELIGHT_FLICKER_BOOST = 0.12;
/** Label printed on the back of every fixed sheet; the blank is developed into a name in the ending. Req 1.10 */
export const BACK_LABEL_FONT_PX = 24;
export const BACK_PAPER_COLOR = 0xd8cdb9;

// --- Task 4.1 / 3.1 / 5.2: real overlay, loupe and ending visuals ---
/** Alpha of the top negative (frame 12A) over the bottom one (frame 12) while they are sandwiched. Req 7.1 */
export const OVERLAY_TOP_ALPHA = 0.55;
/** Loupe viewer: size of the enlarged frame on screen, and how far a clue-edge zoom magnifies. Req 5.6, 10.2 */
export const LOUPE_VIEW_W_PX = 600;
export const LOUPE_VIEW_H_PX = 400;
/** Coffee stain centre in frame units, and radius as a fraction of frame width. */
export const COFFEE_RING = { x: 0.84, y: 0.42, r: 0.155 } as const;
/** Magnification of the loupe over the cuff on the fixed P1 print (crop box in frame units). */
export const CUFF_LOUPE_BOX = { x: 0.6, y: 0.3, w: 0.18, h: 0.27 } as const;
/** Ending: size of the final print on screen and the wrist lens. Req 9.1 */
export const ENDING_PRINT_W_PX = 600;
export const ENDING_PRINT_H_PX = 400;
export const ENDING_LENS_R_PX = 120;
/** Half-extent in frame units of the region magnified around the wrist. */
export const ENDING_LENS_HALF_FRAC = 0.045;
/** Seconds for the door to swing open before the whiteout. Req 9.3 */
export const DOOR_OPEN_S = 2.2;
/** Ending layout (logical px): the print, the wrist lens, the player's large watch dial, and the door rectangle in room_bg. */
export const ENDING_LAYOUT = {
  print: { x: 380, y: 330 },
  lens: { x: 960, y: 215 },
  dial: { x: 954, y: 458, r: 43 },
  door: { x: 1092, y: 76, w: 172, h: 570 },
} as const;

// --- Station props (Blender renders): see src/stations/StationSprites.ts ---
/** Opacity of the baked contact-shadow image under each prop (light from the upper right). */
export const PROP_SHADOW_ALPHA = 0.7;
/** Wood strip under the liquid: fraction of the bottle's inner height that stays dark when the chemistry is at 0. */
export const BOTTLE_MIN_FILL = 0.02;
/** Where tongs rest on the paper (offset from the sheet centre) while a sheet is in a tray. */
/** Margin around each frame on the contact sheet's film strip, in strip units (a frame cell is 200 x 200). */
export const CONTACT_FRAME_GAP = 6;
/** Frames on the contact sheet and in guide cards stay unexposed (dark, edge number only) until the step where the
 *  player may see them, so a thumbnail never answers a question before the puzzle asks it. Order of steps below. */
export const STEP_ORDER = ['opening', 'p1_develop', 'p2_dodge', 'p3_overlay', 'p4_reprint', 'ending'] as const;
export const FRAME_REVEAL_STEP = { f14a: 'p2_dodge', f11: 'p2_dodge', f13: 'p3_overlay', f12: 'p4_reprint', f12a: 'p4_reprint' } as const;
/** Grey level (0–255) of an unexposed frame and its canvas size in px (guide-card thumbnails are 96 x 64 logical). */
export const SEALED_FRAME = { luma: 22, w: 192, h: 128 } as const;
/** Tilt of the tongs about their tips (negative = handles raised to the right). */
export const TONGS_ANGLE_DEG = -28;
/** Status line: widest line before it wraps (leaves a margin on a 1280 px canvas). */
export const STATUS_MAX_W_PX = 1100;
/** The rendered bottle (52 px wide) is shown at this scale so it matches the old 44 px station footprint. */
export const BOTTLE_SCALE = 0.87;
/** Darkness of the recess behind an empty evidence slot (0 = none). */
export const SLOT_RECESS_ALPHA = 0.28;
/** Loupe view caption wraps at this width (Chinese needs a little more room than the English 760). */
export const LOUPE_CAPTION_MAX_W_PX = 900;
/** Horizontal spacing of the two bottles on the counter. */
export const RESERVE_BOTTLE_DX = 84;

// --- Onboarding: bench note (the guide card under the counter), hover tips, gesture feedback ---
/** The paper guide card on the cabinet front: bottom edge, horizontal span, and thumbnail size (logical px). */
export const BENCH_NOTE = { x: 60, right: 980, bottom: 688, pad: 12, bodyPx: 18, fadeMs: 450 } as const;
/** Hover tip: font size, wrap width and the gap above the pointer. */
export const TIP = { fontPx: 15, maxW: 320, gapPx: 22 } as const;
/** Opacity of the dodging disc when it is shading the window. */
export const DISC_ALPHA_SHADING = 0.6;
/** Seconds between refreshes of the live "shaded so far" readout during a dodge exposure. */
export const DODGE_READOUT_S = 0.3;
/** How close (in multiples of the snap tolerance) the negatives must be before the notches start to brighten. */
export const NOTCH_HEAT_RANGE = 8;

/** Opacity of the black backdrop behind the loupe view: high enough that the bench behind it reads as a dim shape, not as text. */
export const LOUPE_BACKDROP_ALPHA = 0.94;

/** Small-window readability: a 1280-wide canvas fitted to ~900px shrinks text by ~30%, so station labels and the title footer are set larger. */
export const LABEL_PX = 17;
export const TITLE_FOOTER = { fontPx: 18, color: '#d98a6a' } as const;
