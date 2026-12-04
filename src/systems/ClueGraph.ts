// Req 3, 10: Clue dependency graph — pure logic, no Phaser imports.
// The graph itself (ids, prerequisites, criticality, producer) is data: story.json "clues".
import { GAME_DATA } from '../data';
import type { ClueDef } from '../data/types';

/** Clue ids are data-defined (story.json); tests/data keeps the code and data in step. */
export type ClueId = string;

export class ClueGraph {
  private found: Set<ClueId> = new Set();
  private readonly defs: ClueDef[];
  private readonly byId: Map<ClueId, ClueDef>;

  constructor(defs: ClueDef[] = GAME_DATA.story.clues) {
    this.defs = defs;
    this.byId = new Map(defs.map((d) => [d.id, d]));
  }

  definitions(): readonly ClueDef[] { return this.defs; }

  def(clueId: ClueId): ClueDef | undefined { return this.byId.get(clueId); }

  isFound(clueId: ClueId): boolean {
    return this.found.has(clueId);
  }

  /** The ending needs every critical clue. Req 3.1 */
  allFound(): boolean {
    return this.defs.filter((d) => d.critical).every((d) => this.found.has(d.id));
  }

  /** Mark a clue found. Returns true only if it is newly found and its prerequisites are met. */
  markFound(clueId: ClueId): boolean {
    const def = this.byId.get(clueId);
    if (!def || this.found.has(clueId)) return false;
    if (!def.requires.every((p) => this.found.has(p))) return false;
    this.found.add(clueId);
    return true;
  }

  foundClues(): ClueId[] {
    return this.defs.filter((d) => this.found.has(d.id)).map((d) => d.id);
  }

  /** Is a clue currently available to be found (prereqs done, not yet found)? */
  isAvailable(clueId: ClueId): boolean {
    const def = this.byId.get(clueId);
    if (!def || this.found.has(clueId)) return false;
    return def.requires.every((p) => this.found.has(p));
  }

  /** Clues in dependency order (prerequisites first). Throws on a cycle or unknown prerequisite. */
  topologicalOrder(): ClueId[] {
    const order: ClueId[] = [];
    const state = new Map<ClueId, 'visiting' | 'done'>();
    const visit = (id: ClueId, trail: ClueId[]): void => {
      const s = state.get(id);
      if (s === 'done') return;
      if (s === 'visiting') throw new Error(`Clue dependency cycle: ${[...trail, id].join(' -> ')}`);
      const def = this.byId.get(id);
      if (!def) throw new Error(`Unknown clue "${id}" (required by ${trail[trail.length - 1] ?? 'root'})`);
      state.set(id, 'visiting');
      for (const r of def.requires) visit(r, [...trail, id]);
      state.set(id, 'done');
      order.push(id);
    };
    for (const d of this.defs) visit(d.id, []);
    return order;
  }

  reset(): void {
    this.found = new Set();
  }
}
