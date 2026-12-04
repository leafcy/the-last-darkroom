/**
 * Fair timing, Req 3.3, 5.2–5.5, 11: the windows the data defines are playable under the real
 * paper state machine, with and without tray agitation, and a sheet never ruins inside them.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DATA } from '../../src/data';
import { developParamsFor, moveToDeveloper, tickDeveloping, type Sheet } from '../../src/systems/PaperStateMachine';
import { commonPeakWindow } from '../../src/systems/SolvabilitySim';
import { AGITATION_RATE_MULT, HINT_FAILS_T3, HINT_FAILS_T4, HINT_IDLE_T2_S, HINT_IDLE_T3_S, MIN_FAIR_WINDOW_S, MIN_AGITATED_WINDOW_S } from '../../src/config/tuning';
import { ROOT } from '../helpers';

const PRINTS = Object.values(GAME_DATA.puzzles).filter((p) => p.kind !== 'overlay');
const TICK_S = 0.1;

function sheet(): Sheet {
  return { id: 's', frameId: 'f14a', state: 'exposed', exposureS: 1, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, devTime: 0, density: 0, fogStart: 0, fogEnd: 0, fixTimeAccum: 0, cluesFound: [], critical: true, puzzleId: 'x' };
}

describe('development windows are playable', () => {
  for (const p of PRINTS) {
    for (const agitating of [false, true]) {
      it(`${p.id}${agitating ? ' (rocking the tray)' : ''}: player can lift inside the window, and the sheet is intact there`, () => {
        const dev = developParamsFor(p);
        const win = commonPeakWindow(p)!;
        const moved = moveToDeveloper(sheet());
        if (!moved.ok) throw new Error('enter developer');
        let s = moved.sheet;
        let liftChances = 0; // distinct real-time ticks at which stopping lands inside the window
        for (let guard = 0; guard < 2000 && s.state === 'developing' && s.devTime < win.end + 5; guard++) {
          s = tickDeveloping(s, TICK_S, agitating, dev);
          if (s.devTime >= win.start && s.devTime <= win.end) {
            expect(s.state, `ruined inside the window at t=${s.devTime}`).toBe('developing');
            liftChances++;
          }
        }
        const realSeconds = liftChances * TICK_S;
        expect(realSeconds).toBeGreaterThanOrEqual(MIN_AGITATED_WINDOW_S - TICK_S);
        if (!agitating) expect(realSeconds).toBeGreaterThanOrEqual(MIN_FAIR_WINDOW_S - TICK_S);
      });
    }
    it(`${p.id}: over-developing really ruins the sheet after the window`, () => {
      const dev = developParamsFor(p);
      let s = (moveToDeveloper(sheet()) as { ok: true; sheet: Sheet }).sheet;
      for (let i = 0; i < 5000 && s.state === 'developing'; i++) s = tickDeveloping(s, TICK_S, false, dev);
      expect(s.state).toBe('ruined');
      expect(s.devTime).toBeGreaterThan(commonPeakWindow(p)!.end);
    });
  }
  it('agitation constant keeps the windows reachable (MIN window / AGITATION >= MIN_AGITATED)', () => {
    expect(MIN_FAIR_WINDOW_S / AGITATION_RATE_MULT).toBeGreaterThanOrEqual(MIN_AGITATED_WINDOW_S - 1);
  });
});

describe('hint timing and copy', () => {
  it('tiers escalate in the right order (idle T2 < T3, fails T3 < T4)', () => {
    expect(HINT_IDLE_T2_S).toBeLessThan(HINT_IDLE_T3_S);
    expect(HINT_FAILS_T3).toBeLessThan(HINT_FAILS_T4);
  });
  it('every puzzle step has tier 2–4 copy and an assist in hints.json (and no strays)', () => {
    const ids = Object.keys(GAME_DATA.puzzles).sort();
    expect(Object.keys(GAME_DATA.hints).filter((k) => k !== '$schema').sort()).toEqual(ids);
    for (const id of ids) {
      const h = GAME_DATA.hints[id] as { t2: string; t3: { assist: string }; t4: string };
      expect(h.t2.length).toBeGreaterThan(0);
      expect(h.t4.length).toBeGreaterThan(0);
      expect(h.t3.assist.length).toBeGreaterThan(0);
    }
  });
});

describe('no duplicated puzzle facts in scene code (Req 16.3)', () => {
  it('scenes read windows, costs and clues from data, not literals', () => {
    for (const file of readdirSync(join(ROOT, 'src/scenes'))) {
      const code = readFileSync(join(ROOT, 'src/scenes', file), 'utf8');
      expect(code, `${file}: layer window literal`).not.toMatch(/(peakStart|peakEnd|fogStart|revealStart)\s*:\s*\d/);
      expect(code, `${file}: tryStartPrint with literal cost`).not.toMatch(/tryStartPrint\(\s*\d/);
      expect(code, `${file}: markClueFound literal`).not.toMatch(/markClueFound\(\s*['"]clue_/);
    }
  });
});
