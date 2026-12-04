/**
 * inspect-layers-3-5.cjs — read-only decode check of fig_mara_back and refl_mara_camera.
 * Decodes in headless Chromium: size, alpha range, grayscale (max channel diff on visible pixels),
 * opaque bounds, tripod foot clusters, share of the reflection outside the window pane (x1005-1585,
 * y140-650 of plate_window_night) and the pixels at the wrist anchor (1350,365).
 * Usage: node scripts/tools/inspect-layers-3-5.cjs   (prints JSON)
 */
'use strict';
const { chromium } = require('@playwright/test');
const { readFileSync } = require('fs');
const { join, resolve } = require('path');
const { createHash } = require('crypto');
const DIR = resolve('public/assets/figures');
const PANE = { x0: 1005, y0: 140, x1: 1585, y1: 650 };
const WRIST = { x: 1350, y: 365 };
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const out = {};
  for (const key of ['fig_mara_back', 'refl_mara_camera']) {
    const buf = readFileSync(join(DIR, `${key}.webp`));
    const m = await page.evaluate(async ({ url, PANE, WRIST }) => {
      const img = new Image(); img.src = url; await img.decode();
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data;
      let amin = 255, amax = 0, maxDiff = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, vis = 0, outside = 0, inside = 0, lmin = 255, lmax = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4, a = d[o + 3];
        if (a < amin) amin = a; if (a > amax) amax = a;
        if (a === 0) continue;
        vis++;
        maxDiff = Math.max(maxDiff, Math.abs(d[o] - d[o + 1]), Math.abs(d[o + 1] - d[o + 2]), Math.abs(d[o] - d[o + 2]));
        if (a >= 20) {
          if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
          const inPane = i >= PANE.x0 && i < PANE.x1 && j >= PANE.y0 && j < PANE.y1;
          inPane ? inside++ : outside++;
          if (d[o] < lmin) lmin = d[o]; if (d[o] > lmax) lmax = d[o];
        }
      }
      // opaque column runs at a given row (tripod feet clusters)
      const runs = (j) => { const r = []; let s = -1; for (let i = 0; i <= w; i++) { const on = i < w && d[(j * w + i) * 4 + 3] >= 20; if (on && s < 0) s = i; if (!on && s >= 0) { r.push([s, i - 1]); s = -1; } } return r; };
      const px = (i, j) => { const o = (j * w + i) * 4; return [d[o], d[o + 3]]; };
      const box = (cx, cy, r) => { let s = 0, n = 0, a = 0; for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) { const o = (j * w + i) * 4; if (d[o + 3] < 20) continue; s += d[o]; a += d[o + 3]; n++; } return { n, meanLum: n ? +(s / n / 255).toFixed(3) : null, meanAlpha: n ? +(a / n).toFixed(1) : null }; };
      return {
        w, h, alphaMin: amin, alphaMax: amax, visiblePixels: vis, maxChannelDiff: maxDiff,
        bounds: [x0, y0, x1 + 1, y1 + 1], lumRange: [lmin, lmax],
        insidePane: inside, outsidePane: outside,
        runsRow1100: runs(1100), runsRow1180: runs(1180), runsRow1190: runs(1190),
        wristPixel: px(WRIST.x, WRIST.y), wristBox8: box(WRIST.x, WRIST.y, 8), wristBox24: box(WRIST.x, WRIST.y, 24),
        leftOfWrist: box(WRIST.x - 40, WRIST.y, 12), rightOfWrist: box(WRIST.x + 40, WRIST.y, 12),
      };
    }, { url: `data:image/webp;base64,${buf.toString('base64')}`, PANE, WRIST });
    out[key] = { bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), ...m };
  }
  await browser.close();
  console.log(JSON.stringify(out, null, 2));
})();
