/**
 * FrameComposer — Req 13.1–13.4. Builds every in-game photograph from its frame JSON at runtime:
 * plate + figure layers + code-rendered text + shared-crack watch + edge-code rebate.
 * The same layer file is used for a character in every frame (Req 13.2).
 *
 * For a puzzle the frame is split into two textures so the develop shader can give the clue layer its own
 * reveal window (design.md "Rendering"): `base` (everything except the clue group) and `clue`
 * (only the clue group, transparent elsewhere). Layers whose id or `group` equals the clue layer id
 * belong to the clue group.
 */
import Phaser from 'phaser';
import { GAME_DATA } from '../data';
import type { FrameDef, FrameLayer, Rect } from '../data/types';
import { COMPOSE_SCALE, SEALED_FRAME, WATCH_PHOTO_BLUR_PX, WATCH_PHOTO_DIAM_FRAC } from '../config/tuning';
import { drawEdgeCode, drawTextLayer } from './TextLayer';
import { propMeta } from '../stations/StationSprites';
import { CRACK_VIEW_HALF, parseCrackSvg, type CrackPolylines } from './crackPath';

export const CRACK_SVG_CACHE_KEY = 'prop_crack_svg';

export interface ComposedPuzzleFrame { base: string; clue: string | null; w: number; h: number; }

const inClueGroup = (layer: FrameLayer, clueId: string): boolean => layer.id === clueId || layer.group === clueId;

export class FrameComposer {
  constructor(private readonly scene: Phaser.Scene) {}

  /** An unexposed frame: dark, with only its edge number. Used wherever a thumbnail must not show the picture yet. */
  sealed(frameId: string): string {
    const key = `frame_${frameId}_sealed`;
    if (this.scene.textures.exists(key)) return key;
    const frame = GAME_DATA.frames[frameId];
    if (!frame) throw new Error(`Unknown frame "${frameId}"`);
    const { w, h, luma } = SEALED_FRAME;
    const tex = this.scene.textures.createCanvas(key, w, h);
    if (!tex) throw new Error(`Could not create canvas texture ${key}`);
    const ctx = tex.getContext();
    ctx.fillStyle = `rgb(${luma},${luma},${luma})`;
    ctx.fillRect(0, 0, w, h);
    drawEdgeCode(ctx, frame.edgeCode, w, h);
    tex.refresh();
    return key;
  }

  /** Texture key of a variant; created on first use and cached in the texture manager. */
  private build(frameId: string, variant: string, pick: (l: FrameLayer) => boolean, withRebate: boolean): string {
    const key = `frame_${frameId}_${variant}`;
    if (this.scene.textures.exists(key)) return key;
    const frame = GAME_DATA.frames[frameId];
    if (!frame) throw new Error(`Unknown frame "${frameId}"`);
    const w = Math.round(frame.size.w * COMPOSE_SCALE);
    const h = Math.round(frame.size.h * COMPOSE_SCALE);
    const tex = this.scene.textures.createCanvas(key, w, h);
    if (!tex) throw new Error(`Could not create canvas texture ${key}`);
    const ctx = tex.getContext();
    ctx.save();
    ctx.scale(COMPOSE_SCALE, COMPOSE_SCALE);
    ctx.imageSmoothingQuality = 'high';
    for (const layer of frame.layers) {
      if (pick(layer)) this.drawLayer(ctx, frame, layer);
    }
    if (withRebate) drawEdgeCode(ctx, frame.edgeCode, frame.size.w, frame.size.h);
    ctx.restore();
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }

  private drawLayer(ctx: CanvasRenderingContext2D, frame: FrameDef, layer: FrameLayer, watchDetail = false): void {
    const { w, h } = frame.size;
    if (layer.type === 'image' && layer.key) {
      if (this.scene.textures.exists(layer.key)) {
        ctx.drawImage(this.scene.textures.get(layer.key).getSourceImage() as CanvasImageSource, 0, 0, w, h);
      } else {
        // All seven character layers are delivered: a missing file fails loudly, never a silent stand-in.
        throw new Error(`Frame ${frame.id}: missing image "${layer.key}"`);
      }
    } else if (layer.type === 'text') {
      drawTextLayer(ctx, layer, w, h);
    } else if (layer.type === 'watch') {
      this.drawWatch(ctx, layer, w, h, watchDetail);
    }
  }

  /** The metal case is the same as the bench watch; the band curves away behind the wrist. */
  private drawWatch(ctx: CanvasRenderingContext2D, layer: FrameLayer, w: number, h: number, detail: boolean): void {
    if (!layer.anchor) return;
    const svg = this.scene.cache.text.get(CRACK_SVG_CACHE_KEY) as string | undefined;
    if (!svg) throw new Error('crack.svg was not preloaded');
    const crack: CrackPolylines = parseCrackSvg(svg);
    const r = WATCH_PHOTO_DIAM_FRAC * w * (layer.scale ?? 1) / 2;
    const asset = this.scene.textures.get('st_watch_detail').getSourceImage() as HTMLImageElement;
    const meta = propMeta('st_watch_detail');
    const [cx, cy] = meta.anchors.dial;
    const halfBand = 30;
    const sy = asset.height / meta.h;
    const scale = r / (meta.anchors.dialRight[0] - cx);
    const k = r / CRACK_VIEW_HALF;
    const reflection = layer.group === 'reflection';

    ctx.save();
    ctx.translate(layer.anchor.x * w, layer.anchor.y * h);
    ctx.rotate((layer.angle ?? 0) * Math.PI / 180);
    ctx.scale(1, reflection ? 0.77 : 0.90);
    if (!detail) ctx.filter = `blur(${reflection ? 0.7 : WATCH_PHOTO_BLUR_PX}px)`;
    ctx.globalAlpha = reflection ? 0.77 : 0.97;
    ctx.fillStyle = reflection ? '#191919' : '#323232';
    ctx.beginPath();
    ctx.ellipse(r * 0.05, r * 0.10, r * 1.22, r * 1.31, 0, 0, Math.PI * 2);
    ctx.fill();

    // Keep the lugs and the part of the leather that wraps across the wrist.
    ctx.filter = `${detail ? '' : ctx.filter + ' '}grayscale(1) brightness(${reflection ? 0.76 : 0.89})`;
    ctx.drawImage(asset, 0, (cy - halfBand) * sy, asset.width, 2 * halfBand * sy,
      -cx * scale, -halfBand * scale, meta.w * scale, 2 * halfBand * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#514e4a';
    ctx.lineWidth = r * 0.11;
    ctx.beginPath();
    ctx.moveTo(-0.30 * r, 0.39 * r); ctx.lineTo(0, 0); ctx.lineTo(-0.70 * r, -0.23 * r);
    ctx.stroke();
    ctx.strokeStyle = '#161616';
    ctx.lineWidth = r * (detail ? 0.11 : 0.12);
    for (const line of crack) {
      ctx.beginPath();
      line.forEach((p, i) => (i ? ctx.lineTo(p.x * k, p.y * k) : ctx.moveTo(p.x * k, p.y * k)));
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The complete frame (all layers + rebate). */
  compose(frameId: string): string {
    return this.build(frameId, 'full', () => true, true);
  }

  /** Full-width reference copy with the given clue layers absent from its pixels. */
  composeReference(frameId: string, hiddenClues: readonly string[]): string {
    return this.build(frameId, `reference_${hiddenClues.join('+')}`,
      (layer) => !hiddenClues.some((id) => inClueGroup(layer, id)), true);
  }

  /** Render the real wrist crop at lens resolution so the crack stays sharp under magnification. */
  composeWatchDetail(frameId: string, box: Rect, diameter: number): string {
    const key = `frame_${frameId}_watch_detail`;
    if (this.scene.textures.exists(key)) return key;
    const frame = GAME_DATA.frames[frameId];
    const { w, h } = frame.size;
    const tex = this.scene.textures.createCanvas(key, diameter, diameter);
    if (!tex) throw new Error(`Could not create canvas texture ${key}`);
    const ctx = tex.getContext();
    ctx.save();
    ctx.beginPath();
    ctx.arc(diameter / 2, diameter / 2, diameter / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(diameter / (box.w * w), diameter / (box.h * h));
    ctx.translate(-box.x * w, -box.y * h);
    for (const layer of frame.layers) this.drawLayer(ctx, frame, layer, true);
    ctx.restore();
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }

  /** Split a frame for a puzzle whose clue lives in the layer group `clueId` (or none). */
  composeForPuzzle(frameId: string, clueId: string | null): ComposedPuzzleFrame {
    const frame = GAME_DATA.frames[frameId];
    const inClue = (l: FrameLayer): boolean => clueId !== null && inClueGroup(l, clueId);
    const base = this.build(frameId, clueId ? `base_${clueId}` : 'base', (l) => !inClue(l), true);
    const clue = clueId ? this.build(frameId, `clue_${clueId}`, inClue, false) : null;
    return { base, clue, w: Math.round(frame.size.w * COMPOSE_SCALE), h: Math.round(frame.size.h * COMPOSE_SCALE) };
  }
}
