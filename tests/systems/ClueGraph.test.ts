import { describe, it, expect } from 'vitest';
import { ClueGraph } from '../../src/systems/ClueGraph';

describe('ClueGraph', () => {
  it('starts empty', () => {
    const g = new ClueGraph();
    expect(g.foundClues()).toHaveLength(0);
    expect(g.allFound()).toBe(false);
  });

  it('marks clue found when prereqs met', () => {
    const g = new ClueGraph();
    expect(g.markFound('clue_extra_hand')).toBe(true);
    expect(g.isFound('clue_extra_hand')).toBe(true);
  });

  it('refuses to mark when prereq missing', () => {
    const g = new ClueGraph();
    expect(g.markFound('clue_frame_wider')).toBe(false);
    expect(g.isFound('clue_frame_wider')).toBe(false);
  });

  it('chains correctly through all 5 clues', () => {
    const g = new ClueGraph();
    g.markFound('clue_extra_hand');
    g.markFound('clue_frame_wider');
    g.markFound('clue_cracked_watch');
    g.markFound('clue_name_mara');
    g.markFound('clue_full_print');
    expect(g.allFound()).toBe(true);
  });

  it('reset clears all state', () => {
    const g = new ClueGraph();
    g.markFound('clue_extra_hand');
    g.reset();
    expect(g.isFound('clue_extra_hand')).toBe(false);
  });

  it('isAvailable returns true when prereqs met and not yet found', () => {
    const g = new ClueGraph();
    expect(g.isAvailable('clue_extra_hand')).toBe(true);
    g.markFound('clue_extra_hand');
    expect(g.isAvailable('clue_extra_hand')).toBe(false);
    expect(g.isAvailable('clue_frame_wider')).toBe(true);
  });
});
