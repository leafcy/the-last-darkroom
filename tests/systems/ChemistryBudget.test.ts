import { describe, it, expect } from 'vitest';
import {
  initialChemistry,
  canStart,
  deduct,
} from '../../src/systems/ChemistryBudget';
import { CHEM_START } from '../../src/config/tuning';

describe('ChemistryBudget', () => {
  it('initialises to CHEM_START', () => {
    const s = initialChemistry();
    expect(s.amount).toBe(CHEM_START);
    expect(s.reserveRevealed).toBe(false);
  });

  it('can start when chemistry is sufficient', () => {
    const s = initialChemistry();
    const r = canStart(s, 1, false, false);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.source).toBe('budget');
  });

  it('refuses non-critical when empty', () => {
    const s = { amount: 0, reserveRevealed: false };
    const r = canStart(s, 1, false, false);
    expect(r.ok).toBe(false);
  });

  it('allows critical unfound clue from reserve when empty', () => {
    const s = { amount: 0, reserveRevealed: false };
    const r = canStart(s, 1, true, false);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.source).toBe('reserve');
  });

  it('refuses critical when clue already found and empty', () => {
    const s = { amount: 0, reserveRevealed: false };
    const r = canStart(s, 1, true, true);
    expect(r.ok).toBe(false);
  });

  it('deduct reduces amount and never goes below 0', () => {
    const s = initialChemistry();
    const { state } = deduct(s, CHEM_START + 5, 'budget');
    expect(state.amount).toBe(0);
  });

  it('reserve deduct does not change amount and reveals on first use', () => {
    const s = { amount: 0, reserveRevealed: false };
    const { state, firstReserveUse } = deduct(s, 1, 'reserve');
    expect(state.amount).toBe(0);
    expect(firstReserveUse).toBe(true);
    expect(state.reserveRevealed).toBe(true);
  });

  it('reserve does not fire firstReserveUse twice', () => {
    let s = { amount: 0, reserveRevealed: false };
    const r1 = deduct(s, 1, 'reserve');
    expect(r1.firstReserveUse).toBe(true);
    s = r1.state;
    const r2 = deduct(s, 1, 'reserve');
    expect(r2.firstReserveUse).toBe(false);
  });
});
