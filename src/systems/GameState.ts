// Req 3, 9.5: Single in-memory GameState — no save/load. Pure logic, no Phaser imports.
import { ChemistryState, initialChemistry, canStart, deduct } from './ChemistryBudget';
import { ClueGraph, ClueId } from './ClueGraph';
import { GAME_DATA } from '../data';
import type { GameData, Point } from '../data/types';
import { evaluateClues, overlayError, type SheetParams } from './PrintEvaluator';
import { HintDirector } from './HintDirector';
import { Events } from './events';

type Listener = (payload?: unknown) => void;

/** Minimal event emitter (no Phaser dependency). */
class Emitter {
  private handlers: Map<string, Listener[]> = new Map();
  on(event: string, fn: Listener): void {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event)!.push(fn);
  }
  off(event: string, fn: Listener): void {
    const arr = this.handlers.get(event);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx !== -1) arr.splice(idx, 1);
  }
  emit(event: string, payload?: unknown): void {
    this.handlers.get(event)?.forEach((fn) => fn(payload));
  }
}

export type PuzzleStep =
  | 'opening'
  | 'p1_develop'
  | 'p2_dodge'
  | 'p3_overlay'
  | 'p4_reprint'
  | 'ending';

export class GameState {
  readonly emitter = new Emitter();

  /** Validated game data; injectable so tests and the solvability checker can use their own copy. */
  readonly data: GameData;

  chemistry: ChemistryState = initialChemistry();
  clueGraph: ClueGraph;
  hintDirector: HintDirector = new HintDirector();

  currentStep: PuzzleStep = 'opening';
  watchRunning = false;
  watchElapsed = 0;        // seconds
  /** Audio preference for this browser session, across playthroughs. */
  muted = false;

  // Thin-slice state: track clue board pin count
  boardPins: string[] = [];

  constructor(data: GameData = GAME_DATA) {
    this.data = data;
    this.clueGraph = new ClueGraph(data.story.clues);
  }

  /** Start a fresh playthrough while keeping the session's mute preference. */
  reset(): void {
    this.chemistry = initialChemistry();
    this.clueGraph = new ClueGraph(this.data.story.clues);
    this.hintDirector = new HintDirector();
    this.currentStep = 'opening';
    this.watchRunning = false;
    this.watchElapsed = 0;
    this.boardPins = [];
    this.emitter.emit(Events.GAME_RESET);
  }

  startWatch(): void {
    this.watchRunning = true;
  }

  tickWatch(dt: number): void {
    if (this.watchRunning) this.watchElapsed += dt;
  }

  /**
   * Attempt to start a print. Returns whether it was allowed and which source funded it.
   * Req 2.2, 2.3, 2.4
   */
  tryStartPrint(chemCost: number, critical: boolean, yieldsClues: ClueId[]): {
    ok: boolean;
    source?: 'budget' | 'reserve';
    firstReserveUse?: boolean;
    reason?: string;
  } {
    const clueAlreadyFound = yieldsClues.every((c) => this.clueGraph.isFound(c));
    const result = canStart(this.chemistry, chemCost, critical, clueAlreadyFound);
    if (!result.ok) return { ok: false, reason: result.reason };
    const { state: newChem, firstReserveUse } = deduct(this.chemistry, chemCost, result.source);
    this.chemistry = newChem;
    this.emitter.emit(Events.CHEM_CHANGED, { amount: this.chemistry.amount });
    if (firstReserveUse) {
      this.emitter.emit(Events.CHEM_RESERVE_REVEALED);
    }
    return { ok: true, source: result.source, firstReserveUse };
  }

  /**
   * Mark a clue found (from PrintEvaluator result). Emits clue:found if newly found.
   * Req 1.9
   */
  markClueFound(clueId: ClueId): boolean {
    const isNew = this.clueGraph.markFound(clueId);
    if (isNew) {
      this.emitter.emit(Events.CLUE_FOUND, { clueId });
    }
    return isNew;
  }

  /**
   * Start a puzzle's print using the costs and criticality in its puzzle JSON.
   * Req 2.2–2.4, 3.1: a critical print for an unfound clue can always start.
   */
  startPuzzlePrint(puzzleId: string): ReturnType<GameState['tryStartPrint']> {
    const puzzle = this.data.puzzles[puzzleId];
    if (!puzzle) return { ok: false, reason: 'unknown puzzle' };
    return this.tryStartPrint(puzzle.chemCost, puzzle.critical, puzzle.yields);
  }

  /**
   * A print has been fixed: evaluate it against the puzzle's layer windows and award the
   * clues it actually shows. A print that shows none counts as a failed attempt (hint
   * escalation). Req 1.9, 5.3–5.5, 6.3–6.4, 8.2–8.3
   */
  submitPrint(puzzleId: string, params: SheetParams): { clues: ClueId[]; success: boolean } {
    const puzzle = this.data.puzzles[puzzleId];
    if (!puzzle) throw new Error(`Unknown puzzle "${puzzleId}"`);
    const readable = evaluateClues(params, puzzle.layers);
    const awarded: ClueId[] = [];
    for (const clueId of readable) {
      if (this.markClueFound(clueId)) awarded.push(clueId);
    }
    const success = puzzle.yields.every((c) => this.clueGraph.isFound(c));
    if (success) this.completeStep();
    else this.recordFail();
    return { clues: awarded, success };
  }

  /**
   * The player looks at a contact-sheet frame through the loupe. Awards the clue whose
   * source is that loupe frame, but only when its prerequisites are found (Req 5.6): the
   * contact sheet can never be used to pre-award the clue.
   */
  inspectContactSheet(frameId: string): { ok: boolean; clue?: ClueId; reason?: 'nothing' | 'locked' | 'already' } {
    const def = this.clueGraph.definitions().find((d) => d.source.kind === 'loupe' && d.source.frame === frameId);
    if (!def) return { ok: false, reason: 'nothing' };
    if (this.clueGraph.isFound(def.id)) return { ok: false, reason: 'already' };
    if (!this.markClueFound(def.id)) return { ok: false, reason: 'locked' };
    return { ok: true, clue: def.id };
  }

  /**
   * Pin the overlay carrier to the board. Succeeds only when the notch error is within the
   * puzzle's snapTolerance; misalignment is a failed attempt. Req 7.3, 7.5, 7.6
   */
  pinOverlay(puzzleId: string, offset: Point): { ok: boolean; clue?: ClueId } {
    const puzzle = this.data.puzzles[puzzleId];
    if (!puzzle?.overlay) throw new Error(`Puzzle "${puzzleId}" has no overlay`);
    const o = puzzle.overlay;
    if (overlayError(o.notchesTop, o.notchesBottom, offset) > o.snapTolerance) {
      this.recordFail();
      return { ok: false };
    }
    const clue = puzzle.yields[0];
    const isNew = this.markClueFound(clue);
    if (isNew) this.completeStep();
    return { ok: isNew || this.clueGraph.isFound(clue), clue };
  }

  advanceStep(next: PuzzleStep): void {
    this.currentStep = next;
    this.hintDirector.startStep(next);
    this.emitter.emit(Events.STEP_STARTED, { step: next });
  }

  recordFail(): void {
    this.hintDirector.onFail();
    this.emitter.emit(Events.STEP_FAILED, { step: this.currentStep });
  }

  completeStep(): void {
    this.hintDirector.completeStep();
    this.emitter.emit(Events.STEP_COMPLETED, { step: this.currentStep });
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.emitter.emit(Events.MUTE_CHANGED);
  }

  addBoardPin(clueId: string): void {
    if (!this.boardPins.includes(clueId)) {
      this.boardPins.push(clueId);
    }
  }
}

// Singleton shared across scenes (no save/load). Req 9.5
export const gameState = new GameState();
