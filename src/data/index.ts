// Runtime access to validated data. Req 16.1, 16.2, 16.3.
// Explicit imports (not globs) so the same module works in Vite, Vitest and tsx.
// Req 16.1: in development every file is validated against its schema at load time
// (see validateAtLoad below); the build/hook path validates through scripts/check-puzzles.ts.
import p1 from './puzzles/p1_develop.json';
import p2 from './puzzles/p2_dodge.json';
import p3 from './puzzles/p3_overlay.json';
import p4 from './puzzles/p4_reprint.json';
import f11 from './frames/f11.json';
import f12 from './frames/f12.json';
import f12a from './frames/f12a.json';
import f13 from './frames/f13.json';
import f14a from './frames/f14a.json';
import hints from './hints.json';
import story from './story.json';
import type { FrameDef, GameData, HintsDef, PuzzleDef, RawData, StoryDef } from './types';

/** Repo-relative path → parsed JSON, exactly what the validator expects. */
export const RAW_DATA: RawData = {
  'src/data/puzzles/p1_develop.json': p1,
  'src/data/puzzles/p2_dodge.json': p2,
  'src/data/puzzles/p3_overlay.json': p3,
  'src/data/puzzles/p4_reprint.json': p4,
  'src/data/frames/f11.json': f11,
  'src/data/frames/f12.json': f12,
  'src/data/frames/f12a.json': f12a,
  'src/data/frames/f13.json': f13,
  'src/data/frames/f14a.json': f14a,
  'src/data/hints.json': hints,
  'src/data/story.json': story,
};

function byId<T extends { id: string }>(items: unknown[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items as T[]) out[item.id] = item;
  return out;
}

export const GAME_DATA: GameData = {
  puzzles: byId<PuzzleDef>([p1, p2, p3, p4]),
  frames: byId<FrameDef>([f11, f12, f12a, f13, f14a]),
  hints: hints as unknown as HintsDef,
  story: story as unknown as StoryDef,
};

/** Look up a puzzle by id; scenes and systems read puzzle facts through this, never literals. */
export function puzzle(id: string): PuzzleDef {
  const p = GAME_DATA.puzzles[id];
  if (!p) throw new Error(`Unknown puzzle "${id}"`);
  return p;
}

/**
 * Req 16.1/16.2: development-only load-time validation. Ajv is imported dynamically so
 * production bundles never contain it. Throws with file path and JSON pointer.
 */
export async function validateAtLoad(): Promise<void> {
  if (!import.meta.env?.DEV) return;
  const { validateRawData, formatIssues } = await import('./validate');
  const issues = validateRawData(RAW_DATA);
  if (issues.length > 0) throw new Error(`Invalid game data:\n${formatIssues(issues)}`);
}
