// Req 3.3, 3.4, 3.5: drive the REAL GameState, PaperStateMachine and ChemistryBudget through
// the data-defined puzzles. Shared by scripts/check-puzzles.ts, the golden-path test and the
// property tests, so no clue, window or cost is duplicated. No Phaser imports.
import { FIX_TIME_S } from '../config/tuning';
import type { GameData, PuzzleDef, Rect } from '../data/types';
import { GameState, type PuzzleStep } from './GameState';
import {
  developParamsFor,
  moveToDeveloper,
  moveToFixer,
  moveToStop,
  tickDeveloping,
  tickFixer,
  type Sheet,
} from './PaperStateMachine';
import type { SheetParams } from './PrintEvaluator';

/** Simulation step in seconds; small relative to every window so boundaries are respected. */
const SIM_DT_S = 0.25;
/** How far outside a window the "too early / too late" probes sit. */
const PROBE_MARGIN_S = 0.5;

export type PrintOutcome =
  | { kind: 'refused' }
  | { kind: 'ruined'; source: 'budget' | 'reserve' }
  | { kind: 'fixed'; source: 'budget' | 'reserve'; clues: string[]; success: boolean };

/** Layers that carry a clue (the ones the player must make readable). */
function clueLayers(puzzle: PuzzleDef) {
  return puzzle.layers.filter((l) => l.clue);
}

function unionRect(rects: Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Intersection of every clue layer's peak window; a print stopped inside it shows them all.
 * Returns null when the windows do not overlap (a data error the checker reports).
 */
export function commonPeakWindow(puzzle: PuzzleDef): { start: number; end: number } | null {
  const ls = clueLayers(puzzle);
  if (ls.length === 0) return null;
  const start = Math.max(...ls.map((l) => l.peakStart));
  const end = Math.min(...ls.map((l) => l.peakEnd));
  return start <= end ? { start, end } : null;
}

/** Ideal parameters derived purely from data: window midpoint, dodge band midpoint, containing crop. */
export function idealParams(puzzle: PuzzleDef): SheetParams {
  const win = commonPeakWindow(puzzle);
  if (!win) throw new Error(`Puzzle ${puzzle.id}: clue layer windows do not overlap`);
  const dodge = clueLayers(puzzle).find((l) => l.dodge)?.dodge;
  const must = clueLayers(puzzle).flatMap((l) => l.mustContain ?? []);
  return {
    devTime: (win.start + win.end) / 2,
    dodgeCoverage: dodge ? (dodge.min + dodge.max) / 2 : 0,
    crop: must.length > 0 ? unionRect(must) : (puzzle.presetCrop ?? { x: 0, y: 0, w: 1, h: 1 }),
  };
}

/** Labelled wrong attempts for a puzzle (each must NOT yield the clue). Req 5.3, 5.4, 6.4, 8.2 */
export function failingParams(puzzle: PuzzleDef): Array<{ label: string; params: SheetParams }> {
  const ideal = idealParams(puzzle);
  const win = commonPeakWindow(puzzle)!;
  const out: Array<{ label: string; params: SheetParams }> = [
    { label: 'too early', params: { ...ideal, devTime: Math.max(0, win.start - PROBE_MARGIN_S) } },
    { label: 'too late', params: { ...ideal, devTime: win.end + PROBE_MARGIN_S } },
  ];
  const dodge = clueLayers(puzzle).find((l) => l.dodge)?.dodge;
  if (dodge) {
    out.push({ label: 'no dodge', params: { ...ideal, dodgeCoverage: 0 } });
    out.push({ label: 'over-dodged', params: { ...ideal, dodgeCoverage: 1 } });
  }
  const must = clueLayers(puzzle).flatMap((l) => l.mustContain ?? []);
  if (must.length > 0) {
    out.push({ label: 'old crop', params: { ...ideal, crop: puzzle.presetCrop ?? { x: 0, y: 0, w: 0.5, h: 1 } } });
  }
  return out;
}

/**
 * Play one print through the real pipeline: chemistry → exposure → developer → stop → fixer →
 * evaluation. `holdDevTime` is the development time at which the player lifts the sheet.
 */
export function playPrint(gs: GameState, puzzleId: string, params: SheetParams): PrintOutcome {
  const puzzle = gs.data.puzzles[puzzleId];
  const start = gs.startPuzzlePrint(puzzleId);
  if (!start.ok || !start.source) return { kind: 'refused' };
  const source = start.source;

  const dev = developParamsFor(puzzle);
  const base: Sheet = {
    id: `sim-${puzzleId}`, frameId: puzzle.frame, state: 'exposed',
    exposureS: puzzle.requiredExposureS ?? 0, dodgeCoverage: params.dodgeCoverage, crop: params.crop,
    devTime: 0, density: 0, fogStart: dev.fogStart, fogEnd: dev.fogEnd,
    fixTimeAccum: 0, cluesFound: [], critical: puzzle.critical, puzzleId,
  };
  const moved = moveToDeveloper(base);
  if (!moved.ok) throw new Error('exposed sheet must enter the developer');
  let sheet = moved.sheet;
  while (sheet.state === 'developing' && sheet.devTime < params.devTime) {
    sheet = tickDeveloping(sheet, SIM_DT_S, false, dev);
  }
  if (sheet.state === 'ruined') {
    gs.recordFail();
    return { kind: 'ruined', source };
  }
  const stopped = moveToStop(sheet);
  if (!stopped.ok) throw new Error('developing sheet must reach the stop bath');
  const fixing = moveToFixer(stopped.sheet);
  if (!fixing.ok) throw new Error('stopped sheet must reach the fixer');
  sheet = tickFixer(fixing.sheet, FIX_TIME_S);
  if (sheet.state !== 'fixed') throw new Error('sheet must be fixed after FIX_TIME_S');
  const res = gs.submitPrint(puzzleId, { devTime: sheet.devTime, dodgeCoverage: sheet.dodgeCoverage, crop: sheet.crop });
  return { kind: 'fixed', source, clues: res.clues, success: res.success };
}

export interface IdealOptions {
  /** Ruin/miss every critical print once before solving it (the "clumsy" run). Req 3.5 */
  clumsy?: boolean;
  /** Called with a short description for each action, for test diagnostics. */
  log?: (line: string) => void;
}

/**
 * From the current state, perform the ideal remaining actions in clue order until the ending.
 * Only public GameState/pipeline actions are used; nothing is awarded directly.
 */
export function playIdeal(gs: GameState, opts: IdealOptions = {}): { ending: boolean } {
  const log = opts.log ?? (() => undefined);
  for (const clueId of gs.clueGraph.topologicalOrder()) {
    if (gs.clueGraph.isFound(clueId)) continue;
    const def = gs.clueGraph.def(clueId)!;
    const src = def.source;
    if (src.kind === 'loupe') {
      const r = gs.inspectContactSheet(src.frame);
      log(`loupe ${src.frame} -> ${r.ok ? r.clue : r.reason}`);
      continue;
    }
    const puzzle = gs.data.puzzles[src.puzzle];
    gs.advanceStep(puzzle.id as PuzzleStep);
    if (src.kind === 'overlay') {
      if (opts.clumsy) gs.pinOverlay(puzzle.id, { x: 0.5, y: 0.5 });
      const r = gs.pinOverlay(puzzle.id, { x: 0, y: 0 });
      log(`overlay ${puzzle.id} -> ${r.ok}`);
      continue;
    }
    if (opts.clumsy) {
      const [first] = failingParams(puzzle);
      const o = playPrint(gs, puzzle.id, first.params);
      log(`clumsy ${puzzle.id} (${first.label}) -> ${o.kind}`);
    }
    const o = playPrint(gs, puzzle.id, idealParams(puzzle));
    log(`ideal ${puzzle.id} -> ${o.kind}`);
  }
  return { ending: gs.clueGraph.allFound() };
}

export interface SimIssue { message: string }

/**
 * Worst case, Req 3.3: chemistry already exhausted, every critical print ruined/missed once
 * first, wrong attempts never yield the clue, ideal attempts always do, chemistry never < 0,
 * and the contact-sheet clue is not available before its prerequisite.
 */
export function simulateSolvability(data: GameData, chemistryAtStart: number): SimIssue[] {
  const issues: SimIssue[] = [];
  const fail = (m: string): void => { issues.push({ message: m }); };

  try {
    // 1. Worst case: every critical print missed once, with chemistry exhausted.
    const gs = new GameState(data);
    gs.chemistry = { ...gs.chemistry, amount: chemistryAtStart };
    const lines: string[] = [];
    const { ending } = playIdeal(gs, { clumsy: true, log: (l) => lines.push(l) });
    if (!ending) fail(`ending unreachable under worst-case chemistry (${lines.join('; ')})`);
    if (gs.chemistry.amount < 0) fail('chemistry went below zero');

    // 2. Wrong attempts must not award clues; the loupe must not pre-award.
    for (const puzzle of Object.values(data.puzzles)) {
      if (puzzle.kind === 'overlay') continue;
      for (const { label, params } of failingParams(puzzle)) {
        const g = new GameState(data);
        // Unlock prerequisites by playing ideally up to this puzzle's clues.
        for (const c of puzzle.yields) {
          const def = g.clueGraph.def(c);
          for (const req of def?.requires ?? []) {
            for (const id of g.clueGraph.topologicalOrder()) {
              if (g.clueGraph.isFound(req)) break;
              playIdealUntil(g, id);
            }
          }
        }
        const o = playPrint(g, puzzle.id, params);
        if (o.kind === 'fixed' && o.success) fail(`${puzzle.id}: "${label}" print still yields its clue`);
      }
    }
    const early = new GameState(data);
    for (const d of early.clueGraph.definitions()) {
      if (d.source.kind === 'loupe' && d.requires.some((r) => !early.clueGraph.isFound(r))) {
        if (early.inspectContactSheet(d.source.frame).ok) fail(`${d.id} awarded before ${d.requires.join(', ')}`);
      }
    }
  } catch (e) {
    fail(`simulation threw: ${(e as Error).message}`);
  }
  return issues;
}

/** Ideal play for exactly one clue (helper for probing prerequisites). */
function playIdealUntil(gs: GameState, clueId: string): void {
  const def = gs.clueGraph.def(clueId);
  if (!def || gs.clueGraph.isFound(clueId)) return;
  const src = def.source;
  if (src.kind === 'loupe') { gs.inspectContactSheet(src.frame); return; }
  const puzzle = gs.data.puzzles[src.puzzle];
  gs.advanceStep(puzzle.id as PuzzleStep);
  if (src.kind === 'overlay') { gs.pinOverlay(puzzle.id, { x: 0, y: 0 }); return; }
  playPrint(gs, puzzle.id, idealParams(puzzle));
}
