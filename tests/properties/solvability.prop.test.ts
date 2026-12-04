/**
 * Property-based solvability tests. Req 3.4, 11, 2.6, 3.1
 * Random player behaviour is applied through the REAL GameState and print pipeline against the
 * validated puzzle data; afterwards ideal play must still reach the ending.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { GAME_DATA } from '../../src/data';
import { GameState } from '../../src/systems/GameState';
import { HintDirector } from '../../src/systems/HintDirector';
import { playIdeal, playPrint } from '../../src/systems/SolvabilitySim';
import { CHEM_START } from '../../src/config/tuning';

const PRINT_PUZZLES = Object.values(GAME_DATA.puzzles).filter((p) => p.kind !== 'overlay').map((p) => p.id);
const OVERLAY = Object.values(GAME_DATA.puzzles).find((p) => p.kind === 'overlay')!.id;

type Action =
  | { t: 'print'; puzzle: string; devTime: number; coverage: number; crop: { x: number; y: number; w: number; h: number } }
  | { t: 'waste'; amount: number }
  | { t: 'loupe'; frame: string }
  | { t: 'pin'; x: number; y: number }
  | { t: 'tick'; dt: number }
  | { t: 'input' };

const unit = fc.double({ min: 0, max: 1, noNaN: true });
const actionArb: fc.Arbitrary<Action> = fc.oneof(
  fc.record({
    t: fc.constant('print' as const),
    puzzle: fc.constantFrom(...PRINT_PUZZLES),
    devTime: fc.double({ min: 0, max: 45, noNaN: true }),
    coverage: unit,
    crop: fc.record({ x: unit, y: unit, w: unit, h: unit }),
  }),
  fc.record({ t: fc.constant('waste' as const), amount: fc.integer({ min: 0, max: 12 }) }),
  fc.record({ t: fc.constant('loupe' as const), frame: fc.constantFrom('f11', 'f12', 'f13', 'f14a') }),
  fc.record({ t: fc.constant('pin' as const), x: fc.double({ min: -0.3, max: 0.3, noNaN: true }), y: fc.double({ min: -0.3, max: 0.3, noNaN: true }) }),
  fc.record({ t: fc.constant('tick' as const), dt: fc.double({ min: 0, max: 120, noNaN: true }) }),
  fc.record({ t: fc.constant('input' as const) }),
);

function apply(gs: GameState, a: Action): void {
  switch (a.t) {
    case 'print': playPrint(gs, a.puzzle, { devTime: a.devTime, dodgeCoverage: a.coverage, crop: a.crop }); break;
    case 'waste': gs.tryStartPrint(a.amount, false, []); break;
    case 'loupe': gs.inspectContactSheet(a.frame); break;
    case 'pin': gs.pinOverlay(OVERLAY, { x: a.x, y: a.y }); break;
    case 'tick': gs.hintDirector.tick(a.dt); break;
    case 'input': gs.hintDirector.onPlayerInput(); break;
  }
}

describe('Solvability properties', () => {
  it('(a) after ANY action sequence and any starting chemistry, ideal play reaches the ending', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: CHEM_START }),
      fc.array(actionArb, { maxLength: 40 }),
      fc.boolean(),
      (startChem, actions, clumsy) => {
        const gs = new GameState();
        gs.chemistry = { ...gs.chemistry, amount: startChem };
        for (const a of actions) {
          apply(gs, a);
          // (b) chemistry never negative; clues only exist with all prerequisites found.
          expect(gs.chemistry.amount).toBeGreaterThanOrEqual(0);
          for (const id of gs.clueGraph.foundClues()) {
            expect(gs.clueGraph.def(id)!.requires.every((r) => gs.clueGraph.isFound(r))).toBe(true);
          }
        }
        expect(playIdeal(gs, { clumsy }).ending).toBe(true);
        expect(gs.chemistry.amount).toBeGreaterThanOrEqual(0);
      },
    ), { numRuns: 400 });
  });

  it('(c) a critical print for an unfound clue is always startable, even at zero chemistry', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 60 }), (wasted) => {
      const gs = new GameState();
      for (let i = 0; i < wasted; i++) gs.tryStartPrint(1, false, []);
      for (const id of PRINT_PUZZLES) {
        const p = GAME_DATA.puzzles[id];
        if (p.critical && !p.yields.every((y) => gs.clueGraph.isFound(y))) {
          expect(gs.startPuzzlePrint(id).ok).toBe(true);
        }
      }
      expect(gs.chemistry.amount).toBeGreaterThanOrEqual(0);
    }), { numRuns: 100 });
  });

  it('(d) hint tier never decreases within a step and resets on completion', () => {
    const op = fc.oneof(
      fc.record({ k: fc.constant('tick' as const), dt: fc.double({ min: 0, max: 80, noNaN: true }) }),
      fc.record({ k: fc.constant('fail' as const) }),
      fc.record({ k: fc.constant('input' as const) }),
    );
    fc.assert(fc.property(fc.array(op, { maxLength: 60 }), (ops) => {
      const hd = new HintDirector();
      hd.startStep('p1_develop');
      let last = hd.currentTier();
      for (const o of ops) {
        if (o.k === 'tick') hd.tick(o.dt);
        else if (o.k === 'fail') hd.onFail();
        else hd.onPlayerInput();
        const t = hd.currentTier();
        expect(t).toBeGreaterThanOrEqual(last);
        last = t;
      }
      hd.completeStep();
      expect(hd.currentTier()).toBe(1);
      hd.startStep('p2_dodge');
      expect(hd.currentTier()).toBe(1);
    }), { numRuns: 200 });
  });

  it('(e) restart after any play leaves a fully replayable game', () => {
    fc.assert(fc.property(fc.array(actionArb, { maxLength: 25 }), (actions) => {
      const gs = new GameState();
      for (const a of actions) apply(gs, a);
      gs.reset();
      expect(gs.chemistry.amount).toBe(CHEM_START);
      expect(gs.clueGraph.foundClues()).toEqual([]);
      expect(playIdeal(gs).ending).toBe(true);
    }), { numRuns: 100 });
  });
});
