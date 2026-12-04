/**
 * Puzzle 1 timing evidence (Task 2.5): real production build, real pointer input.
 * Three real prints — early, correct, late — each lifted by clicking the tongs, fixed, and judged by the game.
 * One long development is also sampled every few development-seconds (print window crop) to record exactly
 * when the hand appears and when it is buried.
 *
 * Run: npx tsx scripts/tools/with-preview.ts node tests/acceptance/p1-timing-shots.cjs
 * Output: DARKROOM_SHOT_DIR (default /tmp/darkroom-p1-timing) + a JSON summary on stdout.
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdirSync, writeFileSync, readFileSync } = require('fs');
const { join } = require('path');

const BASE = process.env.DARKROOM_URL;
const DIR = process.env.DARKROOM_SHOT_DIR || '/tmp/darkroom-p1-timing';
mkdirSync(DIR, { recursive: true });
const EXPOSE = [775, 547], LIFT = [340, 551];
// Print window (logical px): centre 475,222, 420×280.
const VIEW = { x: 265, y: 82, width: 420, height: 280 };

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const st = () => page.evaluate(() => window.__DARKROOM_STATE__);
  const pt = async (x, y) => { const b = await page.locator('canvas').boundingBox(); return { x: b.x + x * b.width / 1280, y: b.y + y * b.height / 720 }; };
  const click = async ([x, y]) => { const p = await pt(x, y); await page.mouse.click(p.x, p.y); };
  const waitDev = (t) => page.waitForFunction((v) => { const s = window.__DARKROOM_STATE__; return s && s.sheetDevTime !== null && s.sheetDevTime >= v; }, t, { timeout: 60000 });
  const shot = async (name, clip) => {
    const f = join(DIR, `${name}.png`);
    if (clip) {
      const a = await pt(clip.x, clip.y), b = await pt(clip.x + clip.width, clip.y + clip.height);
      await page.screenshot({ path: f, clip: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y } });
    } else await page.screenshot({ path: f });
    return f;
  };
  const results = { runs: [], samples: [] };
  // Pixel metrics of a print-window crop (clip coordinates = logical px offsets inside the 420×280 window).
  // Regions are frame fractions of f14a: chair-4 cuff (1340–1400, 490–560 of 1800×1200), resting hand
  // (1210–1330, 505–540) and the paper strip right of the 78 % crop where Mara's body would be.
  const mp = await browser.newPage();
  const metrics = async (buf) => mp.evaluate(async (b64) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
    const reg = (x0, y0, x1, y1) => {
      const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data; let s = 0, s2 = 0, n = 0;
      for (let k = 0; k < d.length; k += 4) { const l = d[k] / 255; s += l; s2 += l * l; n++; }
      const m = s / n; return { mean: +m.toFixed(3), std: +Math.sqrt(Math.max(0, s2 / n - m * m)).toFixed(3) };
    };
    const W = i.width / 420; // 1 when the screenshot is 1:1
    const f = (x0, y0, x1, y1) => reg(Math.round(x0 / 1800 * 420 * W), Math.round(y0 / 1200 * 280 * W), Math.round(x1 / 1800 * 420 * W), Math.round(y1 / 1200 * 280 * W));
    return { cuff: f(1340, 490, 1400, 560), hand: f(1210, 505, 1330, 540), seated: f(250, 400, 1100, 660), strip: reg(Math.round(338 * W), Math.round(24 * W), Math.round(414 * W), Math.round(262 * W)) };
  }, buf.toString('base64'));

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true);
  await page.waitForTimeout(3000);
  await click([640, 450]);
  await page.waitForFunction(() => window.__DARKROOM_STATE__ && window.__DARKROOM_STATE__.watchElapsed > 0.1, null, { timeout: 25000 });
  await page.waitForTimeout(500);
  await click(LIFT);
  await page.waitForFunction(() => window.__DARKROOM_STATE__.step === 'p1_develop', null, { timeout: 15000 });
  await shot('00_opening_fixed_print_window', VIEW);
  await page.waitForTimeout(500);

  async function run(name, liftAt) {
    await click(EXPOSE);
    await page.waitForFunction(() => window.__DARKROOM_STATE__.sheetState === 'developing', null, { timeout: 10000 }).catch(async (e) => { await shot('debug_expose_timeout'); console.log(JSON.stringify(await st())); throw e; });
    await waitDev(liftAt);
    const before = await st();
    await shot(`${name}_developer_full`);
    await click(LIFT);
    await page.waitForFunction(() => window.__DARKROOM_STATE__.sheetState === 'stopped' || window.__DARKROOM_STATE__.sheetState === null, null, { timeout: 5000 });
    // Fixed result stays in the print window until the next exposure.
    await page.waitForFunction(() => window.__DARKROOM_STATE__.sheetState === null || window.__DARKROOM_STATE__.sheetState === 'fixed', null, { timeout: 8000 });
    await page.waitForTimeout(600);
    const after = await st();
    await shot(`${name}_fixed_print_window`, VIEW);
    await shot(`${name}_fixed_full`);
    results.runs.push({ name, liftAtDevTime: Number(before.sheetDevTime.toFixed(2)), clueFound: after.cluesFound.includes('clue_extra_hand'), chemistry: after.chemistry });
    await page.waitForTimeout(2200);
  }

  // Order matters: after the correct print the game moves on (no more P1 exposures), so the failures come first.
  await run('01_early', 4);
  await run('02_late', 24);

  // Dense sampling of one long development, lifted at 26.5 s (before ruin ≈ 29 s): a late print as well.
  await click(EXPOSE);
  await page.waitForFunction(() => window.__DARKROOM_STATE__.sheetState === 'developing', null, { timeout: 10000 });
  for (const t of [3, 6, 9, 11, 12.5, 13, 16, 19, 20.5, 22, 24, 26.5]) {
    await waitDev(t);
    const s = await st();
    const f = await shot(`04_sample_dev_${String(t).replace('.', '_')}s`, VIEW);
    results.samples.push({ targetDevTime: t, actualDevTime: Number(s.sheetDevTime.toFixed(2)), file: f, ...(await metrics(readFileSync(f))) });
  }
  await click(LIFT);
  await page.waitForFunction(() => window.__DARKROOM_STATE__.sheetState === null, null, { timeout: 10000 });
  await page.waitForTimeout(2500);

  await run('03_correct', 16);
  results.errors = errors;
  writeFileSync(join(DIR, 'summary.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
