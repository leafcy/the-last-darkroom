// Single source of truth for all event strings. Req: structure.md naming rule.
// systems/ must not import from scenes/, stations/, photo/, fx/ or phaser.

export const Events = {
  PAPER_STATE_CHANGED: 'paper:stateChanged',
  CLUE_FOUND: 'clue:found',
  CHEM_CHANGED: 'chem:changed',
  CHEM_RESERVE_REVEALED: 'chem:reserveRevealed',
  HINT_SHOW: 'hint:show',
  STEP_STARTED: 'step:started',
  STEP_FAILED: 'step:failed',
  STEP_COMPLETED: 'step:completed',
  MUTE_CHANGED: 'audio:muteChanged',
  GAME_RESET: 'game:reset',
} as const;

export type EventName = (typeof Events)[keyof typeof Events];
