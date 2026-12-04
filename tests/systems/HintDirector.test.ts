import { describe, it, expect } from 'vitest';
import { HintDirector } from '../../src/systems/HintDirector';
import { HINT_IDLE_T1_S, HINT_FAILS_T1, HINT_IDLE_T2_S, HINT_IDLE_T3_S, HINT_FAILS_T3, HINT_FAILS_T4 } from '../../src/config/tuning';

describe('HintDirector', () => {
  it('emits tier 2 after idle time', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    const events = hd.tick(HINT_IDLE_T2_S + 1);
    expect(events.some((e) => e.tier === 2)).toBe(true);
  });

  it('emits tier 3 after HINT_FAILS_T3 fails', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    for (let i = 0; i < HINT_FAILS_T3; i++) hd.onFail();
    const events = hd.tick(0.1);
    expect(events.some((e) => e.tier === 3)).toBe(true);
  });

  it('emits tier 3 after idle HINT_IDLE_T3_S', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    // Tick past tier 2 and tier 3 idle
    const events = hd.tick(HINT_IDLE_T3_S + 1);
    expect(events.some((e) => e.tier === 3)).toBe(true);
  });

  it('emits tier 4 after HINT_FAILS_T4 fails', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    for (let i = 0; i < HINT_FAILS_T4; i++) hd.onFail();
    const events = hd.tick(0.1);
    expect(events.some((e) => e.tier === 4)).toBe(true);
  });

  it('player input resets idle timer (tier 2 not sent early)', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    hd.tick(HINT_IDLE_T2_S - 5);
    hd.onPlayerInput();   // resets idle
    const events = hd.tick(5);  // only 5s since reset, not enough for t2
    expect(events.some((e) => e.tier === 2)).toBe(false);
  });

  it('completeStep resets state', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    for (let i = 0; i < HINT_FAILS_T4; i++) hd.onFail();
    hd.completeStep();
    // After reset, tier is 1 (no active step)
    expect(hd.currentTier()).toBe(1);
  });

  it('each tier is sent at most once per step', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    const e1 = hd.tick(HINT_IDLE_T2_S + 1);
    const e2 = hd.tick(HINT_IDLE_T2_S + 1);
    const t2Count = [...e1, ...e2].filter((e) => e.tier === 2).length;
    expect(t2Count).toBe(1);
  });
});

describe('HintDirector tier 1 (outline only after a pause or a miss)', () => {
  it('sends nothing before the idle threshold and no misses', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    expect(hd.tick(HINT_IDLE_T1_S - 1).some((e) => e.tier === 1)).toBe(false);
  });

  it('emits tier 1 once after the idle threshold', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    const a = hd.tick(HINT_IDLE_T1_S + 1);
    const b = hd.tick(1);
    expect([...a, ...b].filter((e) => e.tier === 1)).toHaveLength(1);
  });

  it('emits tier 1 after the first failed print', () => {
    const hd = new HintDirector();
    hd.startStep('p1_develop');
    for (let i = 0; i < HINT_FAILS_T1; i++) hd.onFail();
    expect(hd.tick(0.1).some((e) => e.tier === 1)).toBe(true);
  });
});
