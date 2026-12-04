// Req 2: Chemistry budget with reserve bottle — pure logic, no Phaser imports.
import { CHEM_START } from '../config/tuning';

export interface ChemistryState {
  amount: number;
  reserveRevealed: boolean;
}

export type CanStartResult =
  | { ok: true; source: 'budget' | 'reserve' }
  | { ok: false; reason: 'empty' };

/** Initial chemistry state. Req 2.1 */
export function initialChemistry(): ChemistryState {
  return { amount: CHEM_START, reserveRevealed: false };
}

/**
 * Check whether a print can start.
 * Critical prints with no found clue are funded from the reserve at zero cost. Req 2.3, 2.4
 */
export function canStart(
  state: ChemistryState,
  chemCost: number,
  critical: boolean,
  clueAlreadyFound: boolean,
): CanStartResult {
  if (state.amount >= chemCost) {
    return { ok: true, source: 'budget' };
  }
  // Critical clue not yet found → reserve bottle funds it. Req 2.4
  if (critical && !clueAlreadyFound) {
    return { ok: true, source: 'reserve' };
  }
  return { ok: false, reason: 'empty' };
}

/**
 * Deduct chemistry (never below zero). Req 2.2, 2.6
 * Returns updated state; also returns whether the reserve bottle should be revealed for the first time.
 */
export function deduct(
  state: ChemistryState,
  chemCost: number,
  source: 'budget' | 'reserve',
): { state: ChemistryState; firstReserveUse: boolean } {
  if (source === 'reserve') {
    // Reserve is free; reveal its label on first use. Req 2.5
    const firstReserveUse = !state.reserveRevealed;
    return {
      state: { ...state, reserveRevealed: true },
      firstReserveUse,
    };
  }
  const newAmount = Math.max(0, state.amount - chemCost);
  return {
    state: { ...state, amount: newAmount },
    firstReserveUse: false,
  };
}
