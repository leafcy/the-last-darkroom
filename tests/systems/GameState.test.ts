// Req 2.2–2.6, 3.1, 1.9, 5.6, 7.3, 11.6: GameState actions against the real puzzle data.
import { describe, it, expect } from 'vitest';
import { GAME_DATA, puzzle } from '../../src/data';
import { GameState } from '../../src/systems/GameState';
import { Events } from '../../src/systems/events';
import { idealParams, failingParams, playPrint } from '../../src/systems/SolvabilitySim';
import { CHEM_START, HINT_FAILS_T3, HINT_FAILS_T4 } from '../../src/config/tuning';

it('keeps the session mute choice across playthrough resets and emits only on a toggle', () => {
  const gs = new GameState();
  const changes: boolean[] = [];
  gs.emitter.on(Events.MUTE_CHANGED, () => changes.push(gs.muted));
  expect(gs.muted).toBe(false);

  gs.toggleMute();
  gs.reset();
  expect(gs.muted).toBe(true);
  expect(new GameState().muted).toBe(false);

  gs.toggleMute();
  gs.reset();
  expect(gs.muted).toBe(false);
  expect(changes).toEqual([true, false]);
});

describe('GameState chemistry and the reserve bottle', () => {
  it('starts at CHEM_START and deducts the puzzle chemCost', () => {
    const gs = new GameState();
    expect(gs.chemistry.amount).toBe(CHEM_START);
    const r = gs.startPuzzlePrint('p1_develop');
    expect(r).toMatchObject({ ok: true, source: 'budget' });
    expect(gs.chemistry.amount).toBe(CHEM_START - puzzle('p1_develop').chemCost);
  });

  it('exhausted chemistry: every critical print for an unfound clue is funded by the reserve at zero cost', () => {
    const gs = new GameState();
    gs.chemistry = { ...gs.chemistry, amount: 0 };
    const revealed: unknown[] = [];
    gs.emitter.on(Events.CHEM_RESERVE_REVEALED, (p) => revealed.push(p));
    for (const id of ['p1_develop', 'p2_dodge', 'p4_reprint']) {
      expect(gs.startPuzzlePrint(id)).toMatchObject({ ok: true, source: id === 'p4_reprint' ? 'budget' : 'reserve' });
      expect(gs.chemistry.amount).toBe(0);
    }
    expect(revealed).toHaveLength(1); // label revealed once, on first reserve use (Req 2.5)
    expect(gs.chemistry.reserveRevealed).toBe(true);
  });

  it('a non-critical print is refused when chemistry is short, and a found clue loses the reserve', () => {
    const gs = new GameState();
    gs.chemistry = { ...gs.chemistry, amount: 0 };
    expect(gs.tryStartPrint(1, false, [])).toMatchObject({ ok: false, reason: 'empty' });
    playPrint(gs, 'p1_develop', idealParams(puzzle('p1_develop'))); // finds clue_extra_hand via reserve
    expect(gs.clueGraph.isFound('clue_extra_hand')).toBe(true);
    expect(gs.startPuzzlePrint('p1_develop')).toMatchObject({ ok: false, reason: 'empty' });
  });
});

describe('GameState clue acquisition', () => {
  it('emits clue:found only for clues the print really shows, and step:completed on success', () => {
    const gs = new GameState();
    const events: string[] = [];
    gs.emitter.on(Events.CLUE_FOUND, (p) => events.push((p as { clueId: string }).clueId));
    gs.emitter.on(Events.STEP_COMPLETED, () => events.push('completed'));
    gs.emitter.on(Events.STEP_FAILED, () => events.push('failed'));
    gs.advanceStep('p1_develop');
    playPrint(gs, 'p1_develop', failingParams(puzzle('p1_develop'))[0].params);
    playPrint(gs, 'p1_develop', idealParams(puzzle('p1_develop')));
    expect(events).toEqual(['failed', 'clue_extra_hand', 'completed']);
  });

  it('an out-of-order print cannot award later clues (prerequisites enforced)', () => {
    const gs = new GameState();
    const out = playPrint(gs, 'p4_reprint', idealParams(puzzle('p4_reprint')));
    expect(out.kind === 'fixed' && out.success).toBe(false);
    expect(gs.clueGraph.foundClues()).toEqual([]);
  });

  it('pinOverlay: misaligned fails and counts as a failed attempt; unknown puzzle throws', () => {
    const gs = new GameState();
    gs.markClueFound('clue_extra_hand'); gs.inspectContactSheet('f14a');
    playPrint(gs, 'p2_dodge', idealParams(puzzle('p2_dodge')));
    gs.advanceStep('p3_overlay');
    const fails: unknown[] = [];
    gs.emitter.on(Events.STEP_FAILED, (p) => fails.push(p));
    expect(gs.pinOverlay('p3_overlay', { x: 0.2, y: 0 })).toEqual({ ok: false });
    expect(fails).toHaveLength(1);
    expect(() => gs.pinOverlay('p1_develop', { x: 0, y: 0 })).toThrow();
  });

  it('data is injectable (checker and tests use their own copy)', () => {
    const custom = { ...GAME_DATA, story: { ...GAME_DATA.story, clues: GAME_DATA.story.clues.slice(0, 1) } };
    const gs = new GameState(custom);
    expect(gs.clueGraph.definitions()).toHaveLength(1);
  });
});

describe('hint escalation through real failed prints (Req 11.3, 11.4, 11.6)', () => {
  it('failed prints escalate tiers; success resets the step', () => {
    const gs = new GameState();
    gs.advanceStep('p1_develop');
    const bad = failingParams(puzzle('p1_develop'))[0].params;
    for (let i = 0; i < HINT_FAILS_T3; i++) playPrint(gs, 'p1_develop', bad);
    expect(gs.hintDirector.tick(0.1).map((e) => e.tier)).toContain(3);
    for (let i = HINT_FAILS_T3; i < HINT_FAILS_T4; i++) playPrint(gs, 'p1_develop', bad);
    expect(gs.hintDirector.tick(0.1).map((e) => e.tier)).toContain(4);
    playPrint(gs, 'p1_develop', idealParams(puzzle('p1_develop')));
    expect(gs.hintDirector.currentTier()).toBe(1);
  });
});
