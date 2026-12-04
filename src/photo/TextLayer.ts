// Req 13.1: code-rendered text layers (seat tags, name cards, edge codes) with bundled fonts.
import {
  CARD_INK_LUMA, CARD_PAPER_LUMA, EDGE_CODE_FONT_FRAC, EDGE_CODE_INK_LUMA, REBATE_BAND_LUMA, REBATE_FRAC,
} from '../config/tuning';
import type { FrameLayer } from '../data/types';

const gray = (v: number, a = 1): string => `rgba(${v},${v},${v},${a})`;

/** Draw one text layer in frame space (ctx already scaled so that 1 unit = 1 source pixel). */
export function drawTextLayer(ctx: CanvasRenderingContext2D, layer: FrameLayer, w: number, h: number): void {
  if (!layer.text || !layer.font || !layer.anchor || !layer.size) return;
  const px = Math.round(layer.size * h);
  ctx.save();
  ctx.font = `${px}px ${layer.font}, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const x = layer.anchor.x * w;
  const y = layer.anchor.y * h;
  if (layer.card) {
    // A card/tag is a small light rectangle: readable by luminance, not by hue (Req 14.1).
    const tw = Math.max(ctx.measureText(layer.text).width + px * 0.9, px * 1.6);
    const th = px * 1.5;
    ctx.fillStyle = gray(CARD_PAPER_LUMA);
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.08;
    ctx.fillRect(x - tw / 2, y - th / 2, tw, th);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = gray(CARD_INK_LUMA);
  } else {
    ctx.fillStyle = gray(CARD_INK_LUMA);
  }
  ctx.fillText(layer.text, x, y + px * 0.04);
  ctx.restore();
}

/** Film rebate along the top of the frame carrying the edge code, e.g. "ORION 400  14A". Req 13.3 */
export function drawEdgeCode(ctx: CanvasRenderingContext2D, code: string, w: number, h: number): void {
  const band = Math.round(REBATE_FRAC * h);
  const px = Math.round(EDGE_CODE_FONT_FRAC * h);
  ctx.save();
  ctx.fillStyle = gray(REBATE_BAND_LUMA, 0.92);
  ctx.fillRect(0, 0, w, band);
  ctx.font = `${px}px ibm-plex-mono, monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = gray(EDGE_CODE_INK_LUMA);
  ctx.fillText(code, w - Math.round(0.012 * w), band / 2);
  ctx.restore();
}
