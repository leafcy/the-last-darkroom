import { describe, it, expect } from 'vitest';
import {
  moveToDeveloper,
  moveToFixer,
  moveToStop,
  tickDeveloping,
  tickFixer,
  computeDensity,
  backOfPrint,
  type Sheet,
  type DevelopParams,
} from '../../src/systems/PaperStateMachine';
import { FIX_TIME_S, RUINED_DENSITY } from '../../src/config/tuning';

function makeSheet(overrides: Partial<Sheet> = {}): Sheet {
  return {
    id: 'test-1',
    frameId: 'f14a',
    state: 'exposed',
    exposureS: 8,
    dodgeCoverage: 0,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    devTime: 0,
    density: 0,
    fogStart: 22,
    fogEnd: 28,
    fixTimeAccum: 0,
    cluesFound: [],
    critical: true,
    puzzleId: 'p1_develop',
    ...overrides,
  };
}

const params: DevelopParams = {
  peakStart: 13,
  peakEnd: 19,
  fogStart: 22,
  fogEnd: 28,
};

describe('PaperStateMachine', () => {
  it('moveToDeveloper: exposed → developing', () => {
    const result = moveToDeveloper(makeSheet());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.sheet.state).toBe('developing');
  });

  it('moveToDeveloper: illegal from stopped', () => {
    const result = moveToDeveloper(makeSheet({ state: 'stopped' }));
    expect(result.ok).toBe(false);
  });

  it('moveToStop: developing → stopped', () => {
    const sheet = makeSheet({ state: 'developing' });
    const result = moveToStop(sheet);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.sheet.state).toBe('stopped');
  });

  it('moveToStop: illegal from exposed', () => {
    const result = moveToStop(makeSheet());
    expect(result.ok).toBe(false);
  });

  it('tickDeveloping: accumulates devTime', () => {
    const sheet = makeSheet({ state: 'developing' });
    const ticked = tickDeveloping(sheet, 5, false, params);
    expect(ticked.devTime).toBe(5);
  });

  it('tickDeveloping: agitation multiplies rate', () => {
    const sheet = makeSheet({ state: 'developing' });
    const normal = tickDeveloping(sheet, 5, false, params);
    const agitated = tickDeveloping(sheet, 5, true, params);
    expect(agitated.devTime).toBeGreaterThan(normal.devTime);
  });

  it('tickDeveloping: ruins sheet beyond fogStart', () => {
    const sheet = makeSheet({ state: 'developing' });
    // Tick well past fogStart to ruin it
    let s = sheet;
    for (let i = 0; i < 40; i++) {
      s = tickDeveloping(s, 1, false, params);
      if (s.state === 'ruined') break;
    }
    expect(s.state).toBe('ruined');
    expect(s.density).toBeGreaterThanOrEqual(RUINED_DENSITY);
  });

  it('requires deliberate transfer to fixer and preserves the stopped image', () => {
    const sheet = makeSheet({ state: 'stopped', devTime: 15, density: 0.7 });
    expect(tickFixer(sheet, FIX_TIME_S * 10)).toBe(sheet);
    expect(moveToFixer(makeSheet({ state: 'developing' })).ok).toBe(false);
    const result = moveToFixer(sheet);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const immersed = tickFixer(result.sheet, FIX_TIME_S - 0.1);
    expect(immersed.state).toBe('fixing');
    const fixed = tickFixer(immersed, 0.2);
    expect(fixed).toMatchObject({ state: 'fixed', devTime: sheet.devTime, density: sheet.density });
  });

  it('computeDensity: underexposed produces low density', () => {
    const d = computeDensity(2, params);
    expect(d).toBeLessThan(0.5);
  });

  it('computeDensity: peak produces high density', () => {
    const d = computeDensity(16, params);
    expect(d).toBeGreaterThan(0.6);
    expect(d).toBeLessThan(RUINED_DENSITY);
  });
});

describe('backOfPrint (Req 1.10)', () => {
  const label = 'Printed by: ____';
  it('shows the blank line only on a fixed sheet', () => {
    for (const state of ['exposed', 'developing', 'stopped', 'fixing', 'ruined'] as const) {
      expect(backOfPrint({ state }, label)).toBeNull();
    }
    expect(backOfPrint({ state: 'fixed' }, label)).toBe(label);
  });
});
