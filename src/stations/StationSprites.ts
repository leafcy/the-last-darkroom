/**
 * Station sprites. The props are offline Blender/Cycles renders (public/assets/room/st_*.webp, see
 * docs/ASSETS.md and scripts/tools/props/), each with a separate soft contact-shadow image so the shadow can sit
 * under the object without enlarging its hit area. propMeta.json (generated next to the images) holds each
 * sprite's size in logical px, the shadow offset and a few named anchor points (lens, easel, glass level, ...).
 */
import Phaser from 'phaser';
import META from './propMeta.json';
import { DEPTH, LAYOUT, PROP_SHADOW_ALPHA } from '../config/tuning';

export type PropKey = keyof typeof META;

interface PropMeta {
  w: number;
  h: number;
  anchors: Record<string, [number, number]>;
  /** Where the spot the prop is placed on (front-edge centre, or the loupe's ring) falls inside the sprite. Props
   *  rendered with the room's perspective camera are lopsided (their side faces show), so they are placed by this. */
  ox?: number;
  shadow?: { dx: number; dy: number; w: number; h: number };
}

export const propMeta = (key: PropKey): PropMeta => META[key] as unknown as PropMeta;

/**
 * Centre Y for a prop standing on the counter: its own base sits on `LAYOUT.propBaseY`, a few px inside
 * `LAYOUT.counterSurfaceY` (the line where the room_bg counter's lit top meets its front lip), regardless of the
 * sprite's own height.
 * Keeps every standing object (the tall enlarger, the squat trays) looking like it rests on the same
 * surface instead of each needing its own hand-tuned Y.
 */
export function onCounter(key: PropKey, scale = 1): number {
  return LAYOUT.propBaseY - (propMeta(key).h * scale) / 2;
}

/** X offset from the placement point to the sprite centre: 0 for symmetric (orthographic) sprites. */
export function centreShift(key: PropKey, scale = 1): number {
  const m = propMeta(key);
  return m.ox === undefined ? 0 : (m.w / 2 - m.ox) * scale;
}

/** Logical x of an anchor (lens, tip...) of a prop placed at `x`. */
export function anchorX(key: PropKey, anchor: string, x: number, scale = 1): number {
  const m = propMeta(key);
  return x + centreShift(key, scale) + (m.anchors[anchor][0] - m.w / 2) * scale;
}

/** Logical size of the stations other code lays out around (labels, lamp cone, board). */
export const STATION_SIZE = {
  st_enlarger: { w: META.st_enlarger.w, h: META.st_enlarger.h },
  st_board: { w: META.st_board.w, h: META.st_board.h },
  st_tray: { w: META.st_tray_dev.w, h: META.st_tray_dev.h },
} as const;

export interface PlacedProp {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image | null;
}

/**
 * Put a prop on the scene with its centre at (x, y). The shadow image is placed relative to the object's
 * top-left corner using the offset recorded at render time (light from the upper right, so it falls left/down).
 */
export function placeProp(
  scene: Phaser.Scene, key: PropKey, x: number, y: number, depth: number = DEPTH.stations, scale = 1, shadowKey: string | null = `${key}_shadow`,
): PlacedProp {
  const m = propMeta(key);
  const px = x + centreShift(key, scale);
  const img = scene.add.image(px, y, key).setDepth(depth).setDisplaySize(m.w * scale, m.h * scale);
  let shadow: Phaser.GameObjects.Image | null = null;
  if (shadowKey && m.shadow && scene.textures.exists(shadowKey)) {
    const s = m.shadow;
    // The shadows were baked with the light on the right. The safelight hangs at x = LAYOUT.safelightX, so
    // a prop to its right must throw its shadow the other way: mirror the baked shadow about the sprite.
    const mirror = x > LAYOUT.safelightX;
    const dx = mirror ? m.w - s.w - s.dx : s.dx;
    shadow = scene.add.image(px - (m.w / 2) * scale + dx * scale, y - (m.h / 2) * scale + s.dy * scale, shadowKey)
      .setOrigin(0, 0).setDisplaySize(s.w * scale, s.h * scale).setDepth(depth - 1).setAlpha(PROP_SHADOW_ALPHA).setFlipX(mirror);
  }
  return { img, shadow };
}
