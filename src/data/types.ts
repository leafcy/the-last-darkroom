// Typed shapes of the validated JSON in src/data/. Req 16.1.
// The JSON Schemas in src/data/schema/ are the source of truth; these types mirror them
// and tests/data/schemaCoverage.test.ts keeps both honest.

export interface Rect { x: number; y: number; w: number; h: number; }
export interface Circle { x: number; y: number; r: number; }
export interface Point { x: number; y: number; }

export interface DodgeRule { region: Circle; min: number; max: number; }

export interface LayerWindow {
  layerId: string;
  revealStart: number;
  peakStart: number;
  peakEnd: number;
  fogStart: number;
  lumaDelta: number;
  clue?: string;
  dodge?: DodgeRule;
  mustContain?: Rect[];
}

export interface OverlayDef {
  top: string;
  bottom: string;
  notchesTop: Point[];
  notchesBottom: Point[];
  snapTolerance: number;
}

export type PuzzleKind = 'develop' | 'dodge' | 'overlay' | 'reprint';

export interface PuzzleDef {
  $schema?: string;
  id: string;
  kind: PuzzleKind;
  frame: string;
  chemCost: number;
  critical: boolean;
  requiredExposureS?: number;
  presetCrop?: Rect;
  layers: LayerWindow[];
  overlay?: OverlayDef;
  yields: string[];
}

export interface FrameLayer {
  type: 'image' | 'text' | 'watch' | 'stain';
  id: string;
  key?: string;
  text?: string;
  font?: string;
  anchor?: Point;
  size?: number;
  scale?: number;
  /** The dial orientation on the wrist, in degrees clockwise. */
  angle?: number;
  /** Puzzle clue layer this layer belongs to (e.g. a watch inside the reflection). Req 13.1 */
  group?: string;
  /** Text is printed on a light card/tag (seat tags, name cards). */
  card?: boolean;
}

export interface FrameDef {
  $schema?: string;
  id: string;
  edgeCode: string;
  size: { w: number; h: number };
  layers: FrameLayer[];
}

export interface HintEntry {
  t2: string;
  t3: { assist: 'watchTicks' | 'discShadow' | 'notchGlow' | 'cropGuide' };
  t4: string;
}
export type HintsDef = { $schema?: string } & Record<string, HintEntry | string>;

export type ClueSource =
  | { kind: 'print' | 'overlay'; puzzle: string }
  | { kind: 'loupe'; frame: string };

export interface ClueDef {
  id: string;
  requires: string[];
  critical: boolean;
  source: ClueSource;
}

export interface StoryDef {
  $schema?: string;
  openingQuestion: string;
  reserveLabel: string;
  easelTapeNote: string;
  creditsLine: string;
  restartLabel: string;
  /** Blank line printed on the back of every fixed sheet (Req 1.10). */
  printedByLabel: string;
  clueBoard: Record<string, string>;
  clues: ClueDef[];
}

/** Everything the game reads from src/data/. */
export interface GameData {
  puzzles: Record<string, PuzzleDef>;
  frames: Record<string, FrameDef>;
  hints: HintsDef;
  story: StoryDef;
}

/** Raw files keyed by repo-relative path, as read from disk or bundled by Vite. */
export type RawData = Record<string, unknown>;
