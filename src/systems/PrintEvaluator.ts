// Req 5–8: Pure print evaluation — shared by gameplay, shader uniforms, and check-puzzles.
// No Phaser imports.
import { CROP_TOLERANCE } from '../config/tuning';

export interface CropRect { x: number; y: number; w: number; h: number; }
export interface DodgeDef { region: { x: number; y: number; r: number }; min: number; max: number; }

export interface LayerDef {
  layerId: string;
  revealStart: number;
  peakStart: number;
  peakEnd: number;
  fogStart: number;
  lumaDelta: number;
  clue?: string;
  dodge?: DodgeDef;
  mustContain?: CropRect[];
}

export interface SheetParams {
  devTime: number;         // seconds in developer when stopped
  dodgeCoverage: number;   // 0–1 fraction of exposure dodging covered the region
  crop: CropRect;          // normalised 0–1
}

/** True when `crop` covers `rect`, within CROP_TOLERANCE for drag imprecision. Req 8.2 */
export function cropContains(c: CropRect, r: CropRect): boolean {
  const TOL = CROP_TOLERANCE;
  return c.x <= r.x + TOL && c.y <= r.y + TOL && c.x + c.w >= r.x + r.w - TOL && c.y + c.h >= r.y + r.h - TOL;
}

/**
 * Returns the IDs of layers that are readable given the sheet parameters.
 * Readable iff:
 *   devTime ∈ [peakStart, peakEnd]
 *   && (no dodge rule OR coverage ∈ [dodge.min, dodge.max])
 *   && (no mustContain OR crop ⊇ every rect, with 1% tolerance)
 * Req 5.3–5.5, 6.3, 6.4, 8.2–8.3
 */
export function evaluate(sheet: SheetParams, layers: LayerDef[]): string[] {
  const readable: string[] = [];
  for (const layer of layers) {
    if (sheet.devTime < layer.peakStart) continue;
    if (sheet.devTime > layer.peakEnd) continue;
    if (layer.dodge) {
      const { min, max } = layer.dodge;
      if (sheet.dodgeCoverage < min || sheet.dodgeCoverage > max) continue;
    }
    if (layer.mustContain && !layer.mustContain.every((r) => cropContains(sheet.crop, r))) continue;
    readable.push(layer.layerId);
  }
  return readable;
}

/**
 * Collect which clues are emitted by readable layers.
 */
export function evaluateClues(sheet: SheetParams, layers: LayerDef[]): string[] {
  const readableLayers = new Set(evaluate(sheet, layers));
  return layers
    .filter((l) => l.clue && readableLayers.has(l.layerId))
    .map((l) => l.clue as string);
}

export interface Pt { x: number; y: number; }

/**
 * Mean distance between corresponding sprocket notches once the top negative is shifted by
 * `offset` (normalised). Req 7.2, 7.3: aligned iff error <= snapTolerance.
 */
export function overlayError(notchesTop: Pt[], notchesBottom: Pt[], offset: Pt): number {
  const n = Math.min(notchesTop.length, notchesBottom.length);
  if (n === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += Math.hypot(notchesTop[i].x + offset.x - notchesBottom[i].x, notchesTop[i].y + offset.y - notchesBottom[i].y);
  }
  return sum / n;
}
