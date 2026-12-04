/**
 * Golden-path tests. Req 3.5, 5.6
 * Play the whole game through the real GameState / PaperStateMachine / ChemistryBudget
 * using the validated puzzle JSON (no copied constants, no rendering).
 * - Ideal run: every puzzle solved on the first attempt.
 * - Clumsy run: every critical print ruined or missed once first, starting from empty chemistry.
 * No clue is awarded directly: each one comes from a print, a loupe inspection or a pin.
 */
import { describe, it, expect } from 'vitest';
import { GAME_DATA, puzzle } from '../src/data';
import { GameState } from '../src/systems/GameState';
import { developParamsFor } from '../src/systems/PaperStateMachine';
import { CHEM_START, FOG_RAMP_S } from '../src/config/tuning';
import { failingParams, idealParams, playIdeal, playPrint } from '../src/systems/SolvabilitySim';

const CHAIN = GAME_DATA.story.clues.map((c) => c.id);

describe('Golden path (data-driven, real systems)', () => {
  it('ideal run reaches the ending without touching the reserve', () => {
    const gs = new GameState();
    const log: string[] = [];
    expect(playIdeal(gs, { log: (l) => log.push(l) }).ending).toBe(true);
    expect(gs.clueGraph.foundClues()).toEqual(CHAIN);
    expect(gs.chemistry.reserveRevealed).toBe(false);
    expect(gs.chemistry.amount).toBeLessThanOrEqual(CHEM_START);
    expect(gs.chemistry.amount).toBeGreaterThanOrEqual(0);
    // The loupe step really happened as an action, not a pre-award.
    expect(log.some((l) => l.startsWith('loupe f14a -> clue_frame_wider'))).toBe(true);
  });

  it('clumsy run (every critical print missed once, chemistry exhausted) still reaches the ending', () => {
    const gs = new GameState();
    gs.chemistry = { ...gs.chemistry, amount: 0 };
    const log: string[] = [];
    expect(playIdeal(gs, { clumsy: true, log: (l) => log.push(l) }).ending).toBe(true);
    expect(gs.chemistry.amount).toBe(0);
    expect(gs.chemistry.reserveRevealed).toBe(true); // Req 2.5 state: the reserve was used
    expect(log.filter((l) => l.startsWith('clumsy')).length).toBe(3); // p1, p2, p4 each missed once
  });

  it('every print puzzle can really be RUINED by over-development, then reprinted', () => {
    for (const p of Object.values(GAME_DATA.puzzles).filter((x) => x.kind !== 'overlay')) {
      const fresh = unlockBefore(p.id);
      const ruinTime = developParamsFor(p).fogStart + FOG_RAMP_S;
      const ruined = playPrint(fresh, p.id, { ...idealParams(p), devTime: ruinTime });
      expect(ruined.kind, p.id).toBe('ruined');
      const again = playPrint(fresh, p.id, idealParams(p));
      expect(again.kind === 'fixed' && again.success, p.id).toBe(true);
    }
  });

  it('wrong prints never award the clue (too early, too late, no dodge, over-dodge, old crop)', () => {
    for (const p of Object.values(GAME_DATA.puzzles).filter((x) => x.kind !== 'overlay')) {
      for (const { label, params } of failingParams(p)) {
        const gs = unlockBefore(p.id);
        const out = playPrint(gs, p.id, params);
        expect(out.kind === 'fixed' && out.success, `${p.id} ${label}`).toBe(false);
        expect(p.yields.some((y) => gs.clueGraph.isFound(y)), `${p.id} ${label}`).toBe(false);
      }
    }
  });

  it('the contact-sheet clue is never pre-awarded and needs the hand first (Req 5.6)', () => {
    const gs = new GameState();
    expect(gs.clueGraph.isFound('clue_frame_wider')).toBe(false);
    expect(gs.inspectContactSheet('f14a')).toEqual({ ok: false, reason: 'locked' });
    expect(gs.clueGraph.isFound('clue_frame_wider')).toBe(false);
    // A missed print does not unlock it either.
    playPrint(gs, 'p1_develop', failingParams(puzzle('p1_develop'))[0].params);
    expect(gs.inspectContactSheet('f14a').ok).toBe(false);
    // The real hand print does.
    const out = playPrint(gs, 'p1_develop', idealParams(puzzle('p1_develop')));
    expect(out.kind === 'fixed' && out.clues).toEqual(['clue_extra_hand']);
    expect(gs.clueGraph.isFound('clue_frame_wider')).toBe(false); // still not awarded by the print
    expect(gs.inspectContactSheet('f14a')).toEqual({ ok: true, clue: 'clue_frame_wider' });
    expect(gs.inspectContactSheet('f14a')).toEqual({ ok: false, reason: 'already' });
    expect(gs.inspectContactSheet('f11').ok).toBe(false); // other frames carry no clue
  });

  it('the overlay clue needs real alignment within snapTolerance (Req 7.3, 7.6)', () => {
    const gs = new GameState();
    playIdealUntilOverlay(gs);
    const tol = puzzle('p3_overlay').overlay!.snapTolerance;
    expect(gs.pinOverlay('p3_overlay', { x: tol * 4, y: 0 }).ok).toBe(false);
    expect(gs.clueGraph.isFound('clue_name_mara')).toBe(false);
    expect(gs.pinOverlay('p3_overlay', { x: tol / 4, y: 0 }).ok).toBe(true);
    expect(gs.clueGraph.isFound('clue_name_mara')).toBe(true);
  });

  it('restart resets all state', () => {
    const gs = new GameState();
    playIdeal(gs);
    gs.startWatch();
    gs.reset();
    expect(gs.clueGraph.allFound()).toBe(false);
    expect(gs.clueGraph.foundClues()).toEqual([]);
    expect(gs.chemistry.amount).toBe(CHEM_START);
    expect(gs.chemistry.reserveRevealed).toBe(false);
    expect(gs.watchRunning).toBe(false);
    expect(gs.currentStep).toBe('opening');
    expect(playIdeal(gs).ending).toBe(true); // and the game is replayable
  });
});

/** A fresh game where everything needed before `puzzleId` was done through real actions. */
function unlockBefore(puzzleId: string): GameState {
  const gs = new GameState();
  for (const id of gs.clueGraph.topologicalOrder()) {
    const src = gs.clueGraph.def(id)!.source;
    if (src.kind !== 'loupe' && src.puzzle === puzzleId) break;
    if (src.kind === 'loupe') gs.inspectContactSheet(src.frame);
    else if (src.kind === 'overlay') gs.pinOverlay(src.puzzle, { x: 0, y: 0 });
    else playPrint(gs, src.puzzle, idealParams(puzzle(src.puzzle)));
  }
  return gs;
}

function playIdealUntilOverlay(gs: GameState): void {
  for (const id of gs.clueGraph.topologicalOrder()) {
    const def = gs.clueGraph.def(id)!;
    if (def.source.kind === 'overlay') return;
    if (def.source.kind === 'loupe') gs.inspectContactSheet(def.source.frame);
    else playPrint(gs, def.source.puzzle, idealParams(puzzle(def.source.puzzle)));
  }
}
