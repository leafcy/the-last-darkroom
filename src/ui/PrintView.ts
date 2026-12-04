/**
 * PrintView — draws a composited frame through the live DevelopPipeline (Req 1.3, 13.1).
 * Two sprites share one rect: the base layer and the clue layer (own reveal window). A projection image
 * shows the easel preview before the sheet is in the developer; blades mask the area outside the crop.
 */
import Phaser from 'phaser';
import { DevelopPipeline, DEFAULT_UNIFORMS, type DevelopUniforms } from '../fx/DevelopPipeline';
import { FrameComposer } from '../photo/FrameComposer';
import type { PuzzleDef, Rect } from '../data/types';
import {
  BACK_LABEL_FONT_PX, BACK_PAPER_COLOR, CUFF_PRINT_TONE_LIFT, DEPTH, EASEL_PREVIEW_ALPHA,
  EXPOSURE_GAIN, FONT, P1_EARLY_PLATE_DENSITY, P1_PLATE_CONTRAST_RAMP, PAPER_COLOR,
} from '../config/tuning';

export interface PrintRect { cx: number; cy: number; w: number; h: number; }

export interface SheetLook {
  devTime: number;
  still?: boolean;
  /** Dodge coverage 0..1 of the puzzle's dodge region (puzzle with a dodge rule only). */
  dodge: number;
  crop: Rect;
}

export interface PrintEmulsion {
  baseTexture: string;
  clueTexture: string | null;
  plate: DevelopUniforms;
  clue: DevelopUniforms | null;
  crop: Rect;
}

export class PrintView {
  private readonly paper: Phaser.GameObjects.Rectangle;
  private readonly frameLine: Phaser.GameObjects.Rectangle | null;
  private readonly projection: Phaser.GameObjects.Image;
  private readonly baseSprite: Phaser.GameObjects.Image;
  private readonly clueSprite: Phaser.GameObjects.Image;
  private readonly blades: Phaser.GameObjects.Graphics;
  private readonly backText: Phaser.GameObjects.Text;
  private readonly composer: FrameComposer;
  private base!: DevelopPipeline;
  private clue!: DevelopPipeline;
  private puzzle: PuzzleDef | null = null;
  private timedP1 = false;
  private texW = 1;
  private texH = 1;
  private offX = 0;
  private offY = 0;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly scene: Phaser.Scene, private rect: PrintRect, depth: number = DEPTH.print, framed = true) {
    this.composer = new FrameComposer(scene);
    const { cx, cy, w, h } = rect;
    this.frameLine = framed ? scene.add.rectangle(cx, cy, w + 12, h + 12, 0x140a08).setStrokeStyle(2, 0x6a4030).setDepth(depth - 1) : null;
    this.paper = scene.add.rectangle(cx, cy, w, h, PAPER_COLOR).setDepth(depth);
    this.projection = scene.add.image(cx, cy, '__DEFAULT').setDepth(depth + 1).setVisible(false).setTint(0xffd2b0);
    this.baseSprite = scene.add.image(cx, cy, '__DEFAULT').setDepth(depth + 2).setVisible(false);
    this.clueSprite = scene.add.image(cx, cy, '__DEFAULT').setDepth(depth + 3).setVisible(false);
    this.blades = scene.add.graphics().setDepth(depth + 4);
    this.backText = scene.add.text(cx, cy + h * 0.3, '', { color: '#24140f', fontSize: `${BACK_LABEL_FONT_PX}px`, fontFamily: FONT.stamp })
      .setOrigin(0.5).setDepth(depth + 5).setVisible(false);
    this.setVisible(false);
  }

  setVisible(v: boolean): void {
    this.frameLine?.setVisible(v);
    for (const o of [this.paper, this.blades]) o.setVisible(v);
    if (!v) { this.backText.setVisible(false); this.paper.setFillStyle(PAPER_COLOR); this.projection.setVisible(false); this.baseSprite.setVisible(false); this.clueSprite.setVisible(false); this.blades.clear(); }
  }

  /** Illuminate just the dry print by drawing it above the room's safelight layer. */
  setDepth(depth: number): void {
    this.frameLine?.setDepth(depth - 1);
    this.paper.setDepth(depth);
    this.projection.setDepth(depth + 1);
    this.baseSprite.setDepth(depth + 2);
    this.clueSprite.setDepth(depth + 3);
    this.blades.setDepth(depth + 4);
    this.backText.setDepth(depth + 5);
  }

  /** Nudge the whole print (tray rocking). */
  setOffset(dx: number, dy: number): void {
    this.offX = dx; this.offY = dy;
    const { cx, cy } = this.rect;
    this.frameLine?.setPosition(cx + dx, cy + dy);
    for (const o of [this.paper, this.projection, this.baseSprite, this.clueSprite]) o.setPosition(cx + dx, cy + dy);
    this.backText.setPosition(cx + dx, cy + dy + this.rect.h * 0.3);
  }

  /** Prepare textures and pipelines for a puzzle's frame. Req 2.1 */
  configure(puzzle: PuzzleDef, clueLayerId: string | null, projectionShowsClue = false): void {
    this.puzzle = puzzle;
    this.timedP1 = puzzle.id === 'p1_develop' && clueLayerId !== null;
    const set = this.composer.composeForPuzzle(puzzle.frame, clueLayerId);
    this.texW = set.w; this.texH = set.h;
    // Size AFTER the texture swap: setTexture keeps the old scale, which would blow up a 900×600 canvas.
    // The dense negative hides its clue until the print is developed; only the climax negative is fully
    // readable on the easel, so widening the blades reveals her (Req 8.1).
    this.projection.setTexture(projectionShowsClue ? this.composer.compose(puzzle.frame) : set.base);
    this.baseSprite.setTexture(set.base);
    if (!this.baseSprite.hasPostPipeline) this.baseSprite.setPostPipeline(DevelopPipeline.KEY);
    this.base = this.baseSprite.getPostPipeline(DevelopPipeline.KEY) as DevelopPipeline;
    if (set.clue) {
      this.clueSprite.setTexture(set.clue);
      if (!this.clueSprite.hasPostPipeline) this.clueSprite.setPostPipeline(DevelopPipeline.KEY);
      this.clue = this.clueSprite.getPostPipeline(DevelopPipeline.KEY) as DevelopPipeline;
    }
    for (const s of [this.projection, this.baseSprite, this.clueSprite]) s.setDisplaySize(this.rect.w, this.rect.h);
    this.clueSprite.setVisible(false);
    this.setOffset(0, 0);
    this.applyCrop({ x: 0, y: 0, w: 1, h: 1 });
  }

  private applyCrop(c: Rect): void {
    for (const s of [this.projection, this.baseSprite, this.clueSprite]) {
      s.setCrop(c.x * this.texW, c.y * this.texH, c.w * this.texW, c.h * this.texH);
    }
  }

  private uniformsFor(layerId: string, isClue: boolean, look: SheetLook): DevelopUniforms {
    const puzzle = this.puzzle!;
    const layer = puzzle.layers.find((l) => l.layerId === layerId) ?? puzzle.layers[0];
    const { cx, cy, w, h } = this.rect;
    const dodgeRule = puzzle.layers.find((l) => l.dodge)?.dodge;
    const peakStart = puzzle.layers.find((l) => l.clue)?.peakStart ?? layer.peakStart;
    return {
      ...DEFAULT_UNIFORMS,
      rect: [(cx + this.offX - w / 2) / this.scene.scale.gameSize.width, (cy + this.offY - h / 2) / this.scene.scale.gameSize.height,
        w / this.scene.scale.gameSize.width, h / this.scene.scale.gameSize.height],
      isClue,
      devTime: look.devTime,
      revealStart: layer.revealStart, peakStart: layer.peakStart, peakEnd: layer.peakEnd, fogStart: layer.fogStart,
      exposureGain: EXPOSURE_GAIN,
      plateDensity: this.timedP1 && !isClue
        ? Phaser.Math.Linear(P1_EARLY_PLATE_DENSITY, 1, Phaser.Math.SmoothStep(
          look.devTime, peakStart - P1_PLATE_CONTRAST_RAMP.before, peakStart + P1_PLATE_CONTRAST_RAMP.after,
        )) : 1,
      clueToneLift: isClue && layer.layerId === 'hand' ? CUFF_PRINT_TONE_LIFT : 0,
      dodgeCoverage: look.dodge,
      dodgeBand: dodgeRule ? [dodgeRule.min, dodgeRule.max] : null,
      reducedMotion: look.still || this.reducedMotion,
    };
  }

  /** The bench sheet and the reading view use the same frame, crop and development state. */
  emulsionFor(look: SheetLook, withClue: boolean): PrintEmulsion {
    const layer = withClue && this.puzzle?.layers.find((entry) => entry.clue);
    return {
      baseTexture: this.baseSprite.texture.key,
      clueTexture: layer ? this.clueSprite.texture.key : null,
      plate: this.uniformsFor('plate', false, look),
      clue: layer ? this.uniformsFor(layer.layerId, true, look) : null,
      crop: look.crop,
    };
  }

  /** A frozen crop of the base emulsion, with the same development curve as the full print. */
  addBaseSample(box: Rect, display: PrintRect, devTime: number, depth: number): Phaser.GameObjects.Image {
    const { cx, cy, w, h } = display;
    const fullW = w / box.w, fullH = h / box.h;
    const left = cx - w / 2 - box.x * fullW;
    const top = cy - h / 2 - box.y * fullH;
    const image = this.scene.add.image(left, top, this.baseSprite.texture.key).setOrigin(0)
      .setDisplaySize(fullW, fullH).setCrop(box.x * this.texW, box.y * this.texH, box.w * this.texW, box.h * this.texH)
      .setDepth(depth).setPostPipeline(DevelopPipeline.KEY);
    const pipeline = image.getPostPipeline(DevelopPipeline.KEY) as DevelopPipeline;
    const { width, height } = this.scene.scale.gameSize;
    pipeline.params = {
      ...this.uniformsFor('plate', false, { devTime, still: true, dodge: 0, crop: box }),
      rect: [left / width, top / height, fullW / width, fullH / height],
    };
    return image;
  }

  /** The back of a fixed sheet: bare paper with the blank "Printed by" line. Req 1.10 */
  showBack(line: string): void {
    this.setVisible(true);
    this.projection.setVisible(false); this.baseSprite.setVisible(false); this.clueSprite.setVisible(false);
    this.blades.clear();
    this.paper.setFillStyle(BACK_PAPER_COLOR);
    this.backText.setText(line).setVisible(true);
  }

  /** Text currently printed on the back (null while the front is showing); for tests and the inspector. */
  get backLine(): string | null { return this.backText.visible ? this.backText.text : null; }

  /** Show the sheet at `look.devTime` through the develop shader. */
  showSheet(look: SheetLook, withClue = true): void {
    if (!this.puzzle) return;
    this.setVisible(true);
    this.backText.setVisible(false);
    this.paper.setFillStyle(PAPER_COLOR);
    this.projection.setVisible(false);
    this.blades.clear();
    this.applyCrop(look.crop);
    const emulsion = this.emulsionFor(look, withClue);
    this.baseSprite.setVisible(true);
    this.base.params = emulsion.plate;
    this.clueSprite.setVisible(!!emulsion.clue);
    if (emulsion.clue) this.clue.params = emulsion.clue;
  }

  /** Easel preview: dim projection of the negative with the crop blades. `pointer` draws nothing else. */
  showEasel(crop: Rect, opts: { blank: boolean; opaqueBlades?: boolean }): void {
    if (!this.puzzle) return;
    this.setVisible(true);
    this.baseSprite.setVisible(false);
    this.clueSprite.setVisible(false);
    this.applyCrop({ x: 0, y: 0, w: 1, h: 1 });
    this.backText.setVisible(false);
    this.paper.setFillStyle(PAPER_COLOR);
    this.projection.setVisible(!opts.blank).setAlpha(EASEL_PREVIEW_ALPHA);
    this.drawBlades(crop, opts.opaqueBlades ? 1 : 0.92);
  }

  private drawBlades(crop: Rect, opacity: number): void {
    const { cx, cy, w, h } = this.rect;
    const x0 = cx + this.offX - w / 2, y0 = cy + this.offY - h / 2;
    const g = this.blades; g.clear();
    g.fillStyle(0x050302, opacity);
    const rx = x0 + (crop.x + crop.w) * w;
    if (crop.x > 0) g.fillRect(x0, y0, crop.x * w, h);
    if (rx < x0 + w) g.fillRect(rx, y0, x0 + w - rx, h);
    if (crop.y > 0) g.fillRect(x0, y0, w, crop.y * h);
    const by = y0 + (crop.y + crop.h) * h;
    if (by < y0 + h) g.fillRect(x0, by, w, y0 + h - by);
  }

  /** Print region on screen for hit-testing and the dodging disc. */
  get bounds(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.rect.cx - this.rect.w / 2, this.rect.cy - this.rect.h / 2, this.rect.w, this.rect.h);
  }

  get texture(): { w: number; h: number } { return { w: this.texW, h: this.texH }; }

  get photoLayers(): readonly Phaser.GameObjects.Image[] { return [this.baseSprite, this.clueSprite]; }

  destroy(): void {
    this.frameLine?.destroy();
    for (const o of [this.paper, this.projection, this.baseSprite, this.clueSprite, this.blades, this.backText]) o.destroy();
  }
}
