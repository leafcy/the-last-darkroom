/**
 * intake-art.ts — Task 1.7 automated export of owner-supplied PNG originals to game WebP.
 * Usage: tsx scripts/tools/intake-art.ts <plate|room> <input.png> <output.webp>
 * - plate: resize to PHOTO_LAYER_W×H (high-quality smoothing), convert to grayscale (Rec.709 luma),
 *          WebP at the highest quality that stays under the byte cap with headroom.
 * - room:  keep colour, resize only if needed, same quality search against the room cap.
 * No tone curve, crop, retouching or content change is applied (framing stays as supplied).
 * Encoding runs in headless Chromium (no cwebp/libwebp is installed on this machine).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { PHOTO_LAYER_H, PHOTO_LAYER_MAX_KB, PHOTO_LAYER_W, ROOM_BG_H, ROOM_BG_MAX_KB, ROOM_BG_W } from '../../src/config/tuning';

const [mode, input, output] = process.argv.slice(2);
if ((mode !== 'plate' && mode !== 'room') || !input || !output) {
  console.error('usage: intake-art.ts <plate|room> <input.png> <output.webp>');
  process.exit(2);
}
const W = mode === 'plate' ? PHOTO_LAYER_W : ROOM_BG_W;
const H = mode === 'plate' ? PHOTO_LAYER_H : ROOM_BG_H;
/** Stay a little under the cap so the limit is not met by a hair. */
const MAX_BYTES = Math.floor((mode === 'plate' ? PHOTO_LAYER_MAX_KB : ROOM_BG_MAX_KB) * 1024 * 0.95);

const browser = await chromium.launch();
const page = await browser.newPage();
const b64 = await page.evaluate(async ({ data, w, h, gray, maxBytes }) => {
  const blob = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' });
  const bmp = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  if (gray) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const y = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = y;
    }
    ctx.putImageData(img, 0, 0);
  }
  let lo = 0.3, hi = 0.98, best: Blob | null = null, bestQ = 0;
  for (let i = 0; i < 9; i++) {
    const q = (lo + hi) / 2;
    const out = await canvas.convertToBlob({ type: 'image/webp', quality: q });
    if (out.size <= maxBytes) { best = out; bestQ = q; lo = q; } else hi = q;
  }
  if (!best) throw new Error('could not reach the size cap');
  const buf = new Uint8Array(await best.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { b64: btoa(s), quality: bestQ };
}, { data: readFileSync(input).toString('base64'), w: W, h: H, gray: mode === 'plate', maxBytes: MAX_BYTES });
await browser.close();
const bytes = Buffer.from(b64.b64, 'base64');
writeFileSync(output, bytes);
console.log(`[intake-art] ${output}: ${W}×${H} ${mode === 'plate' ? 'grayscale' : 'colour'} WebP, ${(bytes.length / 1024).toFixed(1)} KB, quality ${b64.quality.toFixed(3)}`);
