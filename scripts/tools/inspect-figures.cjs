/**
 * inspect-figures.cjs — read-only technical inspection of the Task 2.7 character layers.
 * Decodes each WebP in headless Chromium (no image library is installed) and measures: decoded size,
 * alpha range, fully transparent fraction, opaque bounds, neutral grayscale (max channel difference on
 * opaque pixels), luminance of garment regions, the cuff/hand ↔ body seam and the bare wrist.
 *
 * Usage: node scripts/tools/inspect-figures.cjs [dir=public/assets/figures]
 * Prints JSON. Never writes to the inspected directory.
 */
'use strict';
const { chromium } = require('@playwright/test');
const { readFileSync, readdirSync, statSync, writeFileSync } = require('fs');
const { join, resolve } = require('path');
const { createHash } = require('crypto');

const DIR = resolve(process.argv[2] || 'public/assets/figures');
const KEYS = (process.env.INSPECT_KEYS ? process.env.INSPECT_KEYS.split(',') : ['fig_ilse', 'fig_tomas', 'fig_june', 'fig_mara_body', 'fig_mara_hand']);
// Chair centres and top rail of plate_clubroom (1800×1200); watch anchor of f14a.
const CHAIRS = { fig_ilse: 337, fig_tomas: 675, fig_june: 1008 };
const WATCH = { x: 0.922 * 1800, y: 0.5375 * 1200, r: 0.035 * 1800 / 2 };

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const out = { dir: DIR, files: {} };
  for (const key of KEYS) {
    const file = join(DIR, `${key}.webp`);
    const buf = readFileSync(file);
    const url = `data:image/webp;base64,${buf.toString('base64')}`;
    const m = await page.evaluate(async ({ url, watch }) => {
      const img = new Image(); img.src = url; await img.decode();
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data;
      let amin = 255, amax = 0, transparent = 0, maxDiff = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, opaque = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4; const a = d[o + 3];
        if (a < amin) amin = a; if (a > amax) amax = a;
        if (a === 0) { transparent++; continue; }
        opaque++;
        const diff = Math.max(Math.abs(d[o] - d[o + 1]), Math.abs(d[o + 1] - d[o + 2]), Math.abs(d[o] - d[o + 2]));
        if (diff > maxDiff) maxDiff = diff;
        if (a >= 20) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
      }
      // Mean luminance (0..1) of opaque pixels (alpha ≥ 200) inside a box.
      const mean = (bx0, by0, bx1, by1) => {
        let s = 0, n = 0;
        for (let j = by0; j < by1; j++) for (let i = bx0; i < bx1; i++) {
          const o = (j * w + i) * 4; if (d[o + 3] < 200) continue; s += d[o] / 255; n++;
        }
        return n ? { mean: +(s / n).toFixed(3), n } : { mean: null, n: 0 };
      };
      const alphaAt = (i, j) => d[(j * w + i) * 4 + 3];
      const col = (i, j0, j1) => { let s = 0, n = 0; for (let j = j0; j < j1; j++) { s += alphaAt(i, j); n++; } return +(s / n / 255).toFixed(2); };
      const wr = mean(Math.round(watch.x - watch.r), Math.round(watch.y - watch.r), Math.round(watch.x + watch.r), Math.round(watch.y + watch.r));
      return {
        w, h, alphaMin: amin, alphaMax: amax, transparentFraction: +(transparent / (w * h)).toFixed(4), opaquePixels: opaque,
        bounds: [x0, y0, x1 + 1, y1 + 1], maxChannelDiff: maxDiff,
        torso: mean(x0, Math.max(y0, 480), x1 + 1, 660),
        wholeFigure: mean(x0, y0, x1 + 1, y1 + 1),
        // Hand layer seam: alpha along the split edge x=1473 (hand) — and x=1474 (body) measured by the caller.
        edgeCol1473: col(1473, 437, 568), edgeCol1474: col(1474, 437, 568),
        watchDisc: wr, watchDiscOpaqueFraction: +(wr.n / (Math.PI * watch.r * watch.r)).toFixed(2),
        sleeveAboveWrist: mean(1625, 575, 1690, 600), skinUnderWatch: mean(1650, 625, 1672, 668),
        handCuffRegion: mean(1340, 490, 1400, 560), handRegion: mean(1210, 500, 1330, 540),
      };
    }, { url, watch: WATCH });
    out.files[key] = { bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), ...m };
  }
  await browser.close();
  console.log(JSON.stringify(out, null, 2));
  if (process.env.INSPECT_OUT) writeFileSync(process.env.INSPECT_OUT, JSON.stringify(out, null, 2));
})();
