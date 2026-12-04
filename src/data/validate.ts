// Req 3.3, 16.1, 16.2: schema + cross-field validation of every file in src/data/.
// Shared by scripts/check-puzzles.ts (build, Kiro hook), the dev-time load check and tests.
// Every issue names the file and the JSON pointer of the failing value.
import Ajv2020 from 'ajv/dist/2020.js';
import type { ErrorObject, ValidateFunction } from 'ajv';
import {
  AGITATION_RATE_MULT, CHEM_START, HINT_FAILS_T3, HINT_FAILS_T4, HINT_IDLE_T2_S, HINT_IDLE_T3_S,
  MIN_AGITATED_WINDOW_S, MIN_CLUE_LUMA_DELTA, MIN_DODGE_BAND, MIN_FAIR_WINDOW_S,
  OVERLAY_CARRIER_W_PX, OVERLAY_START_OFFSET_X_PX,
} from '../config/tuning';
import { ClueGraph } from '../systems/ClueGraph';
import { commonPeakWindow, simulateSolvability } from '../systems/SolvabilitySim';
import frameSchema from './schema/frame.schema.json';
import hintsSchema from './schema/hints.schema.json';
import puzzleSchema from './schema/puzzle.schema.json';
import storySchema from './schema/story.schema.json';
import type { FrameDef, GameData, HintsDef, PuzzleDef, RawData, StoryDef } from './types';

export interface Issue { file: string; pointer: string; message: string; }

export function formatIssues(issues: Issue[]): string {
  return issues.map((i) => `  ${i.file}${i.pointer ? ` at ${i.pointer}` : ''}: ${i.message}`).join('\n');
}

// Ajv's ESM/CJS default export differs between Node, tsx and Vite; unwrap either shape.
type AjvCtor = new (opts: object) => { addSchema(s: object): void; compile(s: object): ValidateFunction };
const Ajv = ((Ajv2020 as unknown as { default?: AjvCtor }).default ?? (Ajv2020 as unknown as AjvCtor));

function makeValidators(): Record<'puzzle' | 'frame' | 'hints' | 'story', ValidateFunction> {
  const ajv = new Ajv({ allErrors: true, strict: false });
  return {
    puzzle: ajv.compile(puzzleSchema),
    frame: ajv.compile(frameSchema),
    hints: ajv.compile(hintsSchema),
    story: ajv.compile(storySchema),
  };
}

function schemaKind(file: string): 'puzzle' | 'frame' | 'hints' | 'story' | null {
  if (/^src\/data\/puzzles\/[^/]+\.json$/.test(file)) return 'puzzle';
  if (/^src\/data\/frames\/[^/]+\.json$/.test(file)) return 'frame';
  if (file === 'src/data/hints.json') return 'hints';
  if (file === 'src/data/story.json') return 'story';
  return null;
}

function ajvIssues(file: string, errors: ErrorObject[] | null | undefined): Issue[] {
  return (errors ?? []).map((e) => ({
    file,
    pointer: e.instancePath || '/',
    message: `${e.message ?? 'invalid'}${e.params && Object.keys(e.params).length ? ` ${JSON.stringify(e.params)}` : ''}`,
  }));
}

/** Validate every raw data file. Returns [] when the data is valid and internally consistent. */
export function validateRawData(raw: RawData): Issue[] {
  const issues: Issue[] = [];
  const v = makeValidators();
  const bad = (file: string, pointer: string, message: string): void => { issues.push({ file, pointer, message }); };

  // 1. Schemas: every file must have one; unknown data files are an error (coverage).
  let schemaOk = true;
  for (const [file, content] of Object.entries(raw)) {
    const kind = schemaKind(file);
    if (!kind) { bad(file, '', 'no schema covers this data file'); schemaOk = false; continue; }
    if (!v[kind](content)) { issues.push(...ajvIssues(file, v[kind].errors)); schemaOk = false; }
  }
  for (const needed of ['src/data/hints.json', 'src/data/story.json']) {
    if (!(needed in raw)) { bad(needed, '', 'file is missing'); schemaOk = false; }
  }
  if (!Object.keys(raw).some((f) => f.includes('/puzzles/'))) { bad('src/data/puzzles', '', 'no puzzle files'); schemaOk = false; }
  if (!Object.keys(raw).some((f) => f.includes('/frames/'))) { bad('src/data/frames', '', 'no frame files'); schemaOk = false; }
  if (!schemaOk) return issues; // cross-field rules assume well-formed shapes

  const puzzleFiles = Object.entries(raw).filter(([f]) => schemaKind(f) === 'puzzle') as Array<[string, PuzzleDef]>;
  const frameFiles = Object.entries(raw).filter(([f]) => schemaKind(f) === 'frame') as Array<[string, FrameDef]>;
  const hints = raw['src/data/hints.json'] as HintsDef;
  const story = raw['src/data/story.json'] as StoryDef;
  const puzzles = new Map(puzzleFiles.map(([, p]) => [p.id, p]));
  const frames = new Map(frameFiles.map(([, f]) => [f.id, f]));

  // 2. Tuning sanity (hint tiers must escalate, never invert).
  if (!(HINT_IDLE_T2_S < HINT_IDLE_T3_S)) bad('src/config/tuning.ts', '', 'HINT_IDLE_T2_S must be < HINT_IDLE_T3_S');
  if (!(HINT_FAILS_T3 < HINT_FAILS_T4)) bad('src/config/tuning.ts', '', 'HINT_FAILS_T3 must be < HINT_FAILS_T4');

  // 3. Frames.
  const keyToLayer = new Map<string, string>();
  const layerToKey = new Map<string, string>();
  for (const [file, f] of frameFiles) {
    if (file.split('/').pop() !== `${f.id}.json`) bad(file, '/id', `id "${f.id}" must match the file name`);
    if (!f.edgeCode.endsWith(f.id.slice(1).toUpperCase())) bad(file, '/edgeCode', `edge code "${f.edgeCode}" must end with the frame number ${f.id.slice(1).toUpperCase()}`);
    const seen = new Set<string>();
    f.layers.forEach((l, i) => {
      if (seen.has(l.id)) bad(file, `/layers/${i}/id`, `duplicate layer id "${l.id}"`);
      seen.add(l.id);
      if (l.type !== 'image' || !l.key || l.id === 'plate') return;
      // Same character => same layer file in every frame; one file per layer id.
      const prevId = keyToLayer.get(l.key);
      if (prevId && prevId !== l.id) bad(file, `/layers/${i}/key`, `layer file "${l.key}" is used as both "${prevId}" and "${l.id}"`);
      keyToLayer.set(l.key, l.id);
      const prevKey = layerToKey.get(l.id);
      if (prevKey && prevKey !== l.key) bad(file, `/layers/${i}/key`, `layer "${l.id}" uses two different files ("${prevKey}", "${l.key}")`);
      layerToKey.set(l.id, l.key);
    });
  }

  // 4. Puzzles.
  const clueIds = new Set(story.clues.map((c) => c.id));
  let criticalCost = 0;
  for (const [file, p] of puzzleFiles) {
    if (file.split('/').pop() !== `${p.id}.json`) bad(file, '/id', `id "${p.id}" must match the file name`);
    const frame = frames.get(p.frame);
    if (!frame) bad(file, '/frame', `frame "${p.frame}" does not exist`);
    if (p.chemCost > CHEM_START) bad(file, '/chemCost', `chemCost ${p.chemCost} exceeds CHEM_START (${CHEM_START})`);
    if (p.critical) criticalCost += p.chemCost;

    const ids = new Set<string>();
    p.layers.forEach((l, i) => {
      const at = `/layers/${i}`;
      if (ids.has(l.layerId)) bad(file, `${at}/layerId`, `duplicate layerId "${l.layerId}"`);
      ids.add(l.layerId);
      if (frame && !frame.layers.some((fl) => fl.id === l.layerId)) bad(file, `${at}/layerId`, `layer "${l.layerId}" is not in frame ${p.frame}`);
      if (!(l.revealStart < l.peakStart)) bad(file, `${at}/peakStart`, `revealStart (${l.revealStart}) must be < peakStart (${l.peakStart})`);
      if (!(l.peakStart < l.peakEnd)) bad(file, `${at}/peakEnd`, `peakStart (${l.peakStart}) must be < peakEnd (${l.peakEnd})`);
      if (!(l.peakEnd < l.fogStart)) bad(file, `${at}/fogStart`, `peakEnd (${l.peakEnd}) must be < fogStart (${l.fogStart})`);
      if (l.peakEnd - l.peakStart < MIN_FAIR_WINDOW_S) bad(file, `${at}/peakEnd`, `window ${l.peakEnd - l.peakStart}s is shorter than MIN_FAIR_WINDOW_S (${MIN_FAIR_WINDOW_S}s)`);
      if ((l.peakEnd - l.peakStart) / AGITATION_RATE_MULT < MIN_AGITATED_WINDOW_S) bad(file, `${at}/peakEnd`, `window shrinks below MIN_AGITATED_WINDOW_S (${MIN_AGITATED_WINDOW_S}s) when the tray is rocked`);
      if ((l.clue || l.dodge) && l.lumaDelta < MIN_CLUE_LUMA_DELTA) bad(file, `${at}/lumaDelta`, `lumaDelta ${l.lumaDelta} is below MIN_CLUE_LUMA_DELTA (${MIN_CLUE_LUMA_DELTA})`);
      if (l.clue && !clueIds.has(l.clue)) bad(file, `${at}/clue`, `clue "${l.clue}" is not defined in story.json`);
      if (l.clue && !p.yields.includes(l.clue)) bad(file, `${at}/clue`, `clue "${l.clue}" is not listed in yields`);
      if (l.dodge) {
        const d = l.dodge;
        if (!(d.min < d.max)) bad(file, `${at}/dodge/max`, `dodge.min (${d.min}) must be < dodge.max (${d.max})`);
        if (!(d.min > 0)) bad(file, `${at}/dodge/min`, 'dodge.min must be > 0: the clue must be unreadable at zero coverage (dodging lightens)');
        if (!(d.max < 1)) bad(file, `${at}/dodge/max`, 'dodge.max must be < 1 so over-dodging washes the window out');
        if (d.max - d.min < MIN_DODGE_BAND) bad(file, `${at}/dodge/max`, `coverage band ${(d.max - d.min).toFixed(2)} is narrower than MIN_DODGE_BAND (${MIN_DODGE_BAND})`);
        if (d.region.x - d.region.r < 0 || d.region.x + d.region.r > 1 || d.region.y - d.region.r < 0 || d.region.y + d.region.r > 1) bad(file, `${at}/dodge/region`, 'dodge region leaves the 0–1 frame');
      }
      (l.mustContain ?? []).forEach((r, j) => {
        if (r.x + r.w > 1 || r.y + r.h > 1) bad(file, `${at}/mustContain/${j}`, 'rect leaves the 0–1 frame');
      });
    });
    if (p.presetCrop && (p.presetCrop.x + p.presetCrop.w > 1 || p.presetCrop.y + p.presetCrop.h > 1)) bad(file, '/presetCrop', 'rect leaves the 0–1 frame');
    if (p.kind !== 'overlay' && !commonPeakWindow(p)) bad(file, '/layers', 'clue layer windows do not overlap, or no layer emits a clue');
    if (p.kind === 'reprint' && !p.presetCrop) bad(file, '/presetCrop', 'a reprint puzzle needs the old crop (presetCrop) to show the cut-out print');

    // yields must be produced by this puzzle.
    p.yields.forEach((y, i) => {
      const def = story.clues.find((c) => c.id === y);
      if (!def) { bad(file, `/yields/${i}`, `clue "${y}" is not defined in story.json`); return; }
      if (!('puzzle' in def.source) || def.source.puzzle !== p.id) bad(file, `/yields/${i}`, `story.json says "${y}" is not produced by ${p.id}`);
      if (p.kind !== 'overlay' && !p.layers.some((l) => l.clue === y)) bad(file, `/yields/${i}`, `no layer of ${p.id} emits "${y}"`);
    });

    if (p.overlay) {
      const o = p.overlay;
      if (!frames.has(o.top)) bad(file, '/overlay/top', `frame "${o.top}" does not exist`);
      if (!frames.has(o.bottom)) bad(file, '/overlay/bottom', `frame "${o.bottom}" does not exist`);
      if (o.notchesTop.length !== o.notchesBottom.length) bad(file, '/overlay/notchesBottom', 'notch counts differ');
      if (o.snapTolerance >= OVERLAY_START_OFFSET_X_PX / OVERLAY_CARRIER_W_PX) bad(file, '/overlay/snapTolerance', 'snapTolerance must be smaller than the start offset, or the overlay starts aligned');
    }

    const h = hints[p.id];
    if (!h || typeof h === 'string') bad('src/data/hints.json', `/${p.id}`, `missing hint tiers 2–4 for step ${p.id}`);
  }
  if (criticalCost > CHEM_START) bad('src/data/puzzles', '', `critical prints cost ${criticalCost}, more than CHEM_START (${CHEM_START})`);
  for (const key of Object.keys(hints)) {
    if (key !== '$schema' && !puzzles.has(key)) bad('src/data/hints.json', `/${key}`, `hint entry for unknown step "${key}"`);
  }

  // 5. Story / clue graph.
  const seen = new Set<string>();
  story.clues.forEach((c, i) => {
    const at = `/clues/${i}`;
    if (seen.has(c.id)) bad('src/data/story.json', `${at}/id`, `duplicate clue "${c.id}"`);
    seen.add(c.id);
    c.requires.forEach((r, j) => { if (!clueIds.has(r)) bad('src/data/story.json', `${at}/requires/${j}`, `unknown prerequisite "${r}"`); });
    if (c.source.kind === 'loupe') {
      if (!frames.has(c.source.frame)) bad('src/data/story.json', `${at}/source/frame`, `frame "${c.source.frame}" does not exist`);
    } else {
      const p = puzzles.get(c.source.puzzle);
      if (!p) bad('src/data/story.json', `${at}/source/puzzle`, `puzzle "${c.source.puzzle}" does not exist`);
      else {
        if (!p.yields.includes(c.id)) bad('src/data/story.json', `${at}/source/puzzle`, `${p.id} does not yield "${c.id}"`);
        // Req 3.1: a critical clue's print must itself be critical, so the reserve bottle can fund a redo.
        if (c.critical && !p.critical) bad('src/data/story.json', `${at}/critical`, `critical clue "${c.id}" depends on non-critical puzzle ${p.id}`);
        if ((c.source.kind === 'overlay') !== (p.kind === 'overlay')) bad('src/data/story.json', `${at}/source/kind`, `source kind "${c.source.kind}" does not match puzzle kind "${p.kind}"`);
      }
    }
    if (!(c.id in story.clueBoard)) bad('src/data/story.json', '/clueBoard', `no board caption for "${c.id}"`);
  });
  for (const k of Object.keys(story.clueBoard)) if (!clueIds.has(k)) bad('src/data/story.json', `/clueBoard/${k}`, 'caption for an unknown clue');
  if (!story.clues.some((c) => c.requires.length === 0)) bad('src/data/story.json', '/clues', 'no clue without prerequisites: the chain can never start');
  try { new ClueGraph(story.clues).topologicalOrder(); } catch (e) { bad('src/data/story.json', '/clues', (e as Error).message); }
  if (issues.length > 0) return issues;

  // 6. Worst-case solvability against the real systems (Req 3.3): chemistry already exhausted.
  const data: GameData = { puzzles: Object.fromEntries(puzzles), frames: Object.fromEntries(frames), hints, story };
  for (const s of simulateSolvability(data, 0)) bad('(solvability simulation)', '', s.message);
  return issues;
}

/** Build GameData from validated raw files. Call only after validateRawData returned []. */
export function toGameData(raw: RawData): GameData {
  const get = <T>(prefix: string): Record<string, T> => Object.fromEntries(
    Object.entries(raw).filter(([f]) => f.startsWith(prefix)).map(([, v]) => [(v as { id: string }).id, v as T]));
  return {
    puzzles: get<PuzzleDef>('src/data/puzzles/'),
    frames: get<FrameDef>('src/data/frames/'),
    hints: raw['src/data/hints.json'] as HintsDef,
    story: raw['src/data/story.json'] as StoryDef,
  };
}
