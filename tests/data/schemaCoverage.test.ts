/**
 * Prove the schemas and cross-field rules cover the data. Req 3.3, 16.1, 16.2
 * - every data file on disk is bundled by the loader and covered by a schema
 * - the shipped data is valid (schemas + cross-field rules + worst-case solvability)
 * - every leaf in every file rejects a wrong type; every object rejects an unknown key
 * - each documented cross-field rule fires, naming the file and JSON pointer
 */
import { describe, it, expect } from 'vitest';
import { RAW_DATA, GAME_DATA } from '../../src/data';
import { validateRawData, toGameData, type Issue } from '../../src/data/validate';
import { loadRawData } from '../../scripts/lib/loadRaw';
import type { RawData } from '../../src/data/types';
import { ROOT } from '../helpers';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const dataset = (): RawData => clone(RAW_DATA);

function mutate(file: string, fn: (d: any) => void): Issue[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  const raw = dataset();
  fn(raw[file]);
  return validateRawData(raw);
}

type Path = Array<string | number>;
/** Every path to a leaf (string/number/boolean) and to every non-array object. */
function walk(value: unknown, path: Path, leaves: Path[], objects: Path[]): void {
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, i], leaves, objects));
  else if (value && typeof value === 'object') {
    objects.push(path);
    for (const [k, v] of Object.entries(value)) walk(v, [...path, k], leaves, objects);
  } else leaves.push(path);
}
function at(root: any, path: Path): any { return path.reduce((o, k) => o[k], root); } // eslint-disable-line @typescript-eslint/no-explicit-any

describe('data files and loader', () => {
  it('the loader bundles exactly the data files on disk (nothing unvalidated, nothing stale)', () => {
    const disk = loadRawData(ROOT);
    expect(disk.parseErrors).toEqual([]);
    expect(Object.keys(RAW_DATA).sort()).toEqual(Object.keys(disk.raw).sort());
    expect(RAW_DATA).toEqual(disk.raw); // runtime imports == what check-puzzles validates
  });

  it('shipped data is valid, and runtime data equals the validated data', () => {
    expect(validateRawData(clone(RAW_DATA))).toEqual([]);
    expect(toGameData(RAW_DATA)).toEqual(GAME_DATA);
  });

  it('a file with no schema is an error', () => {
    const raw = dataset();
    raw['src/data/mystery.json'] = {};
    expect(validateRawData(raw).some((i) => i.file === 'src/data/mystery.json')).toBe(true);
  });
});

describe('schema strictness over every shipped value', () => {
  for (const file of Object.keys(RAW_DATA)) {
    it(`${file}: wrong types and unknown keys are all rejected`, () => {
      const leaves: Path[] = [];
      const objects: Path[] = [];
      walk(RAW_DATA[file], [], leaves, objects);
      expect(leaves.length).toBeGreaterThan(0);

      for (const path of leaves) {
        if (path.length === 1 && path[0] === '$schema') continue; // free-form editor hint
        const wrong = mutate(file, (d) => {
          const parent = at(d, path.slice(0, -1));
          const k = path[path.length - 1];
          parent[k] = typeof parent[k] === 'string' ? 12345 : 'not-a-valid-value';
        });
        expect(wrong.some((i) => i.file === file), `${file} ${path.join('/')} accepted a wrong type`).toBe(true);
      }
      for (const path of objects) {
        const extra = mutate(file, (d) => { at(d, path).__unexpected = 1; });
        expect(extra.some((i) => i.file === file), `${file} /${path.join('/')} accepted an unknown key`).toBe(true);
      }
    });
  }
});

describe('required fields', () => {
  const required: Array<[string, Path]> = [
    ['src/data/puzzles/p1_develop.json', ['id']],
    ['src/data/puzzles/p1_develop.json', ['kind']],
    ['src/data/puzzles/p1_develop.json', ['frame']],
    ['src/data/puzzles/p1_develop.json', ['chemCost']],
    ['src/data/puzzles/p1_develop.json', ['critical']],
    ['src/data/puzzles/p1_develop.json', ['layers']],
    ['src/data/puzzles/p1_develop.json', ['yields']],
    ['src/data/puzzles/p1_develop.json', ['requiredExposureS']],
    ['src/data/puzzles/p1_develop.json', ['layers', 0, 'fogStart']],
    ['src/data/puzzles/p1_develop.json', ['layers', 1, 'lumaDelta']],
    ['src/data/puzzles/p2_dodge.json', ['layers', 1, 'dodge', 'region']],
    ['src/data/puzzles/p2_dodge.json', ['layers', 1, 'dodge', 'min']],
    ['src/data/puzzles/p3_overlay.json', ['overlay']],
    ['src/data/puzzles/p3_overlay.json', ['overlay', 'snapTolerance']],
    ['src/data/puzzles/p4_reprint.json', ['layers', 1, 'mustContain', 0, 'w']],
    ['src/data/frames/f14a.json', ['edgeCode']],
    ['src/data/frames/f14a.json', ['size']],
    ['src/data/frames/f14a.json', ['layers', 0, 'key']],
    ['src/data/frames/f14a.json', ['layers', 6, 'font']],
    ['src/data/frames/f14a.json', ['layers', 6, 'anchor']],
    ['src/data/hints.json', ['p2_dodge']],
    ['src/data/hints.json', ['p3_overlay', 't3']],
    ['src/data/hints.json', ['p4_reprint', 't4']],
    ['src/data/story.json', ['reserveLabel']],
    ['src/data/story.json', ['clues']],
    ['src/data/story.json', ['clues', 0, 'source']],
    ['src/data/story.json', ['clues', 1, 'requires']],
  ];
  for (const [file, path] of required) {
    it(`${file} /${path.join('/')} is required`, () => {
      const issues = mutate(file, (d) => {
        const parent = at(d, path.slice(0, -1));
        const k = path[path.length - 1];
        if (Array.isArray(parent)) parent.splice(k as number, 1); else delete parent[k];
      });
      expect(issues.length).toBeGreaterThan(0);
    });
  }
});

describe('cross-field rules (each reports file + JSON pointer)', () => {
  const P1 = 'src/data/puzzles/p1_develop.json';
  const P2 = 'src/data/puzzles/p2_dodge.json';
  const P3 = 'src/data/puzzles/p3_overlay.json';
  const P4 = 'src/data/puzzles/p4_reprint.json';
  const STORY = 'src/data/story.json';
  const HINTS = 'src/data/hints.json';

  const cases: Array<[string, string, (d: any) => void, string, string | RegExp]> = [ // eslint-disable-line @typescript-eslint/no-explicit-any
    ['window order: peakEnd before peakStart', P1, (d) => { d.layers[1].peakEnd = d.layers[1].peakStart - 1; }, '/layers/1/peakEnd', /peakStart/],
    ['window must end before fog', P1, (d) => { d.layers[1].fogStart = d.layers[1].peakEnd - 1; }, '/layers/1/fogStart', /fogStart/],
    ['unfair window (< MIN_FAIR_WINDOW_S)', P1, (d) => { d.layers[1].peakEnd = d.layers[1].peakStart + 1; }, '/layers/1/peakEnd', /MIN_FAIR_WINDOW_S/],
    ['window too narrow when agitating', P1, (d) => { d.layers[1].peakEnd = d.layers[1].peakStart + 3.1; }, '/layers/1/peakEnd', /MIN_AGITATED_WINDOW_S/],
    ['clue layer below MIN_CLUE_LUMA_DELTA', P1, (d) => { d.layers[1].lumaDelta = 0.05; }, '/layers/1/lumaDelta', /MIN_CLUE_LUMA_DELTA/],
    ['layer missing from frame', P1, (d) => { d.layers[1].layerId = 'ghost'; }, '/layers/1/layerId', /not in frame/],
    ['frame does not exist', P1, (d) => { d.frame = 'f99'; }, '/frame', /does not exist/],
    ['chemCost above CHEM_START', P1, (d) => { d.chemCost = 99; }, '/chemCost', /CHEM_START/],
    ['id must match file name', P1, (d) => { d.id = 'p1_other'; }, '/id', /file name/],
    ['clue not defined in story', P1, (d) => { d.layers[1].clue = 'clue_nope'; d.yields = ['clue_nope']; }, '/layers/1/clue', /not defined/],
    ['yield no layer emits', P1, (d) => { d.layers[1].clue = undefined; }, '/yields/0', /no layer/],
    ['dodge.min must be > 0 (dodging lightens)', P2, (d) => { d.layers[1].dodge.min = 0; }, '/layers/1/dodge/min', /zero coverage/],
    ['dodge.max must be < 1', P2, (d) => { d.layers[1].dodge.max = 1; }, '/layers/1/dodge/max', /washes/],
    ['dodge band too narrow', P2, (d) => { d.layers[1].dodge.min = 0.5; d.layers[1].dodge.max = 0.55; }, '/layers/1/dodge/max', /MIN_DODGE_BAND/],
    ['dodge.min >= dodge.max', P2, (d) => { d.layers[1].dodge.min = 0.9; }, '/layers/1/dodge/max', /dodge.min/],
    ['dodge region leaves frame', P2, (d) => { d.layers[1].dodge.region.x = 0.99; }, '/layers/1/dodge/region', /0–1/],
    ['overlay starts pre-aligned', P3, (d) => { d.overlay.snapTolerance = 0.5; }, '/overlay/snapTolerance', /start offset|starts aligned/],
    ['overlay notch counts differ', P3, (d) => { d.overlay.notchesTop.pop(); }, '/overlay/notchesBottom', /notch counts/],
    ['overlay frame missing', P3, (d) => { d.overlay.top = 'f98'; }, '/overlay/top', /does not exist/],
    ['mustContain rect leaves frame', P4, (d) => { d.layers[1].mustContain[0].x = 0.9; d.layers[1].mustContain[0].w = 0.5; }, '/layers/1/mustContain/0', /0–1|maximum|must be/],
    ['reprint needs the old crop', P4, (d) => { delete d.presetCrop; }, '/presetCrop', /old crop/],
    ['story: unknown prerequisite', STORY, (d) => { d.clues[2].requires = ['clue_ghost']; }, '/clues/2/requires/0', /unknown prerequisite/],
    ['story: dependency cycle', STORY, (d) => { d.clues[0].requires = ['clue_full_print']; }, '/clues', /cycle|without prerequisites/],
    ['story: critical clue on a non-critical puzzle', P2, (d) => { d.critical = false; }, '/clues/2/critical', /non-critical/],
    ['story: clue without board caption', STORY, (d) => { delete d.clueBoard.clue_name_mara; }, '/clueBoard', /no board caption/],
    ['story: puzzle does not yield clue', P3, (d) => { d.yields = ['clue_full_print']; }, '/yields/0', /not produced by/],
    ['hints: step without entry', HINTS, (d) => { delete d.p4_reprint; }, '/', /required|p4_reprint/],
    ['hints: unknown assist', HINTS, (d) => { d.p1_develop.t3.assist = 'magic'; }, '/p1_develop/t3/assist', /allowed|enum/],
  ];
  for (const [name, file, fn, pointer, message] of cases) {
    it(name, () => {
      const issues = mutate(file, fn);
      expect(issues.length, 'rule did not fire').toBeGreaterThan(0);
      const hit = issues.find((i) => i.pointer === pointer);
      expect(hit, JSON.stringify(issues)).toBeDefined();
      expect(issues.some((i) => (message instanceof RegExp ? message.test(i.message) : i.message.includes(message)))
        , `no message matching ${message} in ${JSON.stringify(issues)}`).toBe(true);
    });
  }

  it('two frames using different files for one character layer', () => {
    const raw = dataset();
    (raw['src/data/frames/f11.json'] as any).layers.push({ type: 'image', id: 'mara', key: 'fig_mara_other' }); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(validateRawData(raw).some((i) => /two different files/.test(i.message))).toBe(true);
  });

  it('a frame whose edge code does not match its id', () => {
    const issues = mutate('src/data/frames/f13.json', (d) => { d.edgeCode = 'ORION 400  99'; });
    expect(issues.some((i) => i.pointer === '/edgeCode')).toBe(true);
  });

  it('a clue made unwinnable by the data is caught by the solvability simulation', () => {
    // Layer windows that never overlap the plate's ruin point do not matter, but a dodge band no
    // coverage can reach does: make the band unreachable by moving the clue's window past the plate.
    const issues = mutate(P2, (d) => { d.layers[1].peakStart = 40; d.layers[1].peakEnd = 50; d.layers[1].fogStart = 60; });
    expect(issues.some((i) => i.file === '(solvability simulation)')).toBe(true);
  });
});
