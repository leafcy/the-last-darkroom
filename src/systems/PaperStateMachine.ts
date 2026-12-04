// Req 1: Paper processing state machine — pure logic, no Phaser imports.
import { AGITATION_RATE_MULT, FIX_TIME_S, FOG_RAMP_S, RUINED_DENSITY } from '../config/tuning';
import type { PuzzleDef } from '../data/types';

export type PaperState =
  | 'exposed'
  | 'developing'
  | 'stopped'
  | 'fixing'
  | 'fixed'
  | 'ruined';

export interface CropRect {
  x: number; y: number; w: number; h: number;
}

export interface Sheet {
  id: string;
  frameId: string;
  state: PaperState;
  exposureS: number;
  dodgeCoverage: number;
  crop: CropRect;
  devTime: number;        // accumulated development seconds
  density: number;        // 0–1 normalised
  fogStart: number;       // seconds from puzzle data
  fogEnd: number;
  fixTimeAccum: number;   // seconds in fixer
  cluesFound: string[];
  critical: boolean;
  puzzleId: string;
}

export interface DevelopParams {
  // Per-layer windows from puzzle JSON (we evaluate the main/plate layer here)
  peakStart: number;
  peakEnd: number;
  fogStart: number;
  fogEnd: number;
}

/** Compute normalised density for a development time (0–1). */
export function computeDensity(devTime: number, params: DevelopParams): number {
  const { peakStart, peakEnd, fogStart, fogEnd } = params;
  if (devTime < peakStart) {
    return devTime / peakStart * 0.6; // underexposed ramp
  }
  if (devTime <= peakEnd) {
    return 0.6 + (devTime - peakStart) / (peakEnd - peakStart) * 0.3;
  }
  // Over the peak: fog increases toward 1
  const fog = Math.min(1, (devTime - fogStart) / Math.max(1, fogEnd - fogStart));
  return Math.min(1, 0.9 + fog * 0.1);
}

export type MoveResult =
  | { ok: true; sheet: Sheet }
  | { ok: false; hintKey: string };

/** Advance development by dt seconds, with optional agitation. Req 1.3, 1.4 */
export function tickDeveloping(
  sheet: Sheet,
  dt: number,
  agitating: boolean,
  params: DevelopParams,
): Sheet {
  if (sheet.state !== 'developing') return sheet;
  const rate = agitating ? AGITATION_RATE_MULT : 1;
  const newDevTime = sheet.devTime + dt * rate;
  const newDensity = computeDensity(newDevTime, params);
  const ruined = newDensity >= RUINED_DENSITY;
  return {
    ...sheet,
    devTime: newDevTime,
    density: newDensity,
    state: ruined ? 'ruined' : 'developing',
  };
}

/** Move a sheet into the developer. Req 1.2 */
export function moveToDeveloper(sheet: Sheet): MoveResult {
  if (sheet.state !== 'exposed') {
    return { ok: false, hintKey: 'hint_wrong_order_develop' };
  }
  return { ok: true, sheet: { ...sheet, state: 'developing', devTime: 0 } };
}

/** Lift a developing sheet into the stop bath. Req 1.5 */
export function moveToStop(sheet: Sheet): MoveResult {
  if (sheet.state !== 'developing') {
    return { ok: false, hintKey: 'hint_wrong_order_stop' };
  }
  return { ok: true, sheet: { ...sheet, state: 'stopped' } };
}

/** A stopped sheet can wait indefinitely. Only immersion in fixer starts fixing. */
export function moveToFixer(sheet: Sheet): MoveResult {
  if (sheet.state !== 'stopped') {
    return { ok: false, hintKey: 'hint_wrong_order_fix' };
  }
  return { ok: true, sheet: { ...sheet, state: 'fixing', fixTimeAccum: 0 } };
}

/** Tick the fixer timer; return fixed sheet when done. Req 1.6 */
export function tickFixer(sheet: Sheet, dt: number): Sheet {
  if (sheet.state !== 'fixing') return sheet;
  const newAccum = sheet.fixTimeAccum + dt;
  if (newAccum >= FIX_TIME_S) {
    return { ...sheet, fixTimeAccum: newAccum, state: 'fixed' };
  }
  return { ...sheet, fixTimeAccum: newAccum };
}

/** Attempt an out-of-order move; returns a failure hint. Req 1.7 */
export function attemptIllegalMove(sheet: Sheet, action: string): MoveResult {
  return { ok: false, hintKey: `hint_wrong_order_${action}` };
}

/**
 * Whole-print development curve for a puzzle: the base `plate` layer decides when the sheet
 * as a whole fogs and ruins. Windows come from puzzle data; the fog ramp from tuning. Req 1.8
 */
export function developParamsFor(puzzle: PuzzleDef): DevelopParams {
  const plate = puzzle.layers.find((l) => l.layerId === 'plate') ?? puzzle.layers[0];
  if (!plate) throw new Error(`Puzzle ${puzzle.id} has no layers to develop`);
  return {
    peakStart: plate.peakStart,
    peakEnd: plate.peakEnd,
    fogStart: plate.fogStart,
    fogEnd: plate.fogStart + FOG_RAMP_S,
  };
}

/**
 * Req 1.10: the back of a sheet. Only a `fixed` sheet can be turned over, and its "Printed by" line is
 * blank until the ending develops it. Returns null for any other state (nothing to turn over).
 */
export function backOfPrint(sheet: Pick<Sheet, 'state'>, blankLabel: string): string | null {
  return sheet.state === 'fixed' ? blankLabel : null;
}
