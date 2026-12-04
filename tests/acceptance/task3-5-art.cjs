/**
 * Art integration check for the Task 3.5 pair (fig_mara_back, refl_mara_camera) on the production build.
 * - serves/decodes all seven character layers from the built site and compares bytes to the files on disk;
 * - proves f11/f13 use the REAL textures: the exported frame matches an independent plate+layer composite
 *   built in the page from the served files (stand-ins no longer exist in src/);
 * - checks the code-rendered watch sits on the reflection wrist (1350,365) in the f13 export;
 * - plays opening → P1 → contact sheet → P2 with pointer-driven dodge (hold on the window) and captures
 *   the print as the reflection surfaces, plus the f11 contact-sheet-style export.
 * Run: npx tsx scripts/tools/with-preview.ts node tests/acceptance/task3-5-art.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdirSync, writeFileSync, readFileSync } = require('fs');
const { join } = require('path');
const { createHash } = require('crypto');

const BASE = process.env.DARKROOM_URL;
const DIR = process.env.DARKROOM_SHOT_DIR || '/tmp/darkroom-art-3-5';
mkdirSync(DIR, { recursive: true });
const SEVEN = ['fig_ilse', 'fig_tomas', 'fig_june', 'fig_mara_body', 'fig_mara_hand', 'fig_mara_back', 'refl_mara_camera'];
const passed = [], failed = [];
const assert = (c, l) => { (c ? passed : failed).push(l); console.log(`${c ? '  ✓' : '  ✗ FAIL:'} ${l}`); };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const expected = Object.fromEntries(SEVEN.map((k) => [k, sha(readFileSync(join(__dirname, '../../public/assets/figures', `${k}.webp`)))]));

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], hits = {};
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', async (r) => {
    const m = /\/assets\/figures\/(\w+)\.webp$/.exec(r.url());
    if (m) hits[m[1]] = { status: r.status(), sha: sha(await r.body()) };
  });
  const pt = async (lx, ly) => { const b = await page.locator('canvas').boundingBox(); return { x: b.x + lx * b.width / 1280, y: b.y + ly * b.height / 720 }; };
  const click = async (lx, ly) => { const p = await pt(lx, ly); await page.mouse.click(p.x, p.y); };
  const state = () => page.evaluate(() => window.__DARKROOM_STATE__);
  const waitStep = (s, t) => page.waitForFunction((x) => window.__DARKROOM_STATE__?.step === x, s, { timeout: t }).then(() => true).catch(() => false);
  const shot = async (name) => { await page.screenshot({ path: join(DIR, `${name}.png`) }); };

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true);
  await page.waitForTimeout(3000);
  await click(640, 450);
  await page.waitForFunction(() => typeof window.__DARKROOM_FRAME_PNG__ === 'function', null, { timeout: 15000 });

  // 1. served bytes for all seven layers
  for (const k of SEVEN) {
    assert(hits[k]?.status === 200, `${k}: served by the production build (status ${hits[k]?.status})`);
    assert(hits[k]?.sha === expected[k], `${k}: served bytes match the file SHA-256`);
  }

  // 2. real-texture proof + watch alignment on the exports
  const exp = {};
  for (const id of ['f11', 'f13']) {
    const url = await page.evaluate((i) => window.__DARKROOM_FRAME_PNG__(i), id);
    writeFileSync(join(DIR, `frame_${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
    exp[id] = url;
  }
  const cmp = await page.evaluate(async ({ exp, base }) => {
    const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
    const S = 0.5, W = 900, H = 600;
    const out = {};
    const jobs = { f11: ['plate_clubroom', 'fig_mara_back'], f13: ['plate_window_night', 'refl_mara_camera'] };
    for (const [id, [plate, layer]] of Object.entries(jobs)) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
      g.drawImage(await load(`${base}assets/plates/${plate}.webp`), 0, 0, W, H);
      g.drawImage(await load(`${base}assets/figures/${layer}.webp`), 0, 0, W, H);
      const ref = g.getImageData(0, 0, W, H).data;
      const e = document.createElement('canvas'); e.width = W; e.height = H;
      const eg = e.getContext('2d', { willReadFrequently: true }); eg.drawImage(await load(exp[id]), 0, 0);
      const got = eg.getImageData(0, 0, W, H).data;
      // Compare the interior (rebate/edge code lives at the border); skip the watch box on f13.
      let sum = 0, n = 0, max = 0;
      for (let y = 60; y < H - 60; y++) for (let x = 60; x < W - 60; x++) {
        if (id === 'f13' && Math.abs(x - 675) < 60 && Math.abs(y - 182) < 70) continue;
        const o = (y * W + x) * 4; const d = Math.abs(ref[o] - got[o]); sum += d; n++; if (d > max) max = d;
      }
      out[id] = { meanAbsDiff: +(sum / n).toFixed(3), maxDiff: max };
    }
    // watch dial: pale disc (rgb 214) centred on the wrist (1350,365) → (675,182.5) in the half-scale export
    const e = document.createElement('canvas'); e.width = W; e.height = H;
    const eg = e.getContext('2d', { willReadFrequently: true }); eg.drawImage(await load(exp.f13), 0, 0);
    const lum = (x, y) => eg.getImageData(x, y, 1, 1).data[0];
    out.watch = { centre: lum(675, 183), ring: [lum(675 + 14, 183), lum(675 - 14, 183)], farLeft: lum(675 - 44, 183) };
    return out;
  }, { exp, base: new URL('./', BASE).href });
  console.log(JSON.stringify(cmp));
  assert(cmp.f11.meanAbsDiff < 1.5, `f11 export equals plate + real fig_mara_back (mean abs diff ${cmp.f11.meanAbsDiff})`);
  assert(cmp.f13.meanAbsDiff < 1.5, `f13 export equals plate + real refl_mara_camera (mean abs diff ${cmp.f13.meanAbsDiff})`);
  assert(cmp.watch.centre > 150 || cmp.watch.ring.some((v) => v > 150), `f13 watch dial is pale at the wrist anchor (centre ${cmp.watch.centre}, ring ${cmp.watch.ring})`);

  // 3. play to P2 and dodge with the pointer
  await page.waitForFunction(() => window.__DARKROOM_STATE__?.watchElapsed > 0.1, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  await click(340, 551);                                   // lift opening print
  assert(await waitStep('p1_develop', 10000), 'P1 reached');
  await click(775, 547);                                   // expose P1
  await page.waitForTimeout(18100);
  await click(340, 551);                                   // lift in the peak window
  await page.waitForTimeout(4500);
  await page.waitForFunction(() => window.__DARKROOM_STATE__?.cluesFound.includes('clue_extra_hand'), null, { timeout: 4000 });
  await page.waitForTimeout(2500);
  await click(100, 488);                                   // contact sheet
  assert(await waitStep('p2_dodge', 8000), 'P2 reached');
  await click(775, 547);                                   // expose P2
  await page.waitForTimeout(500);
  const wp = await pt(567, 160);                           // dodge hit zone over the window pane
  await page.mouse.move(wp.x, wp.y); await page.mouse.down();
  await page.waitForTimeout(7500);
  await shot('p2_dodge_holding');
  await page.mouse.up();
  await page.waitForTimeout(5000);
  const cov = (await state()).sheetDodgeCoverage;
  assert(cov >= 0.35 && cov <= 0.8, `P2 pointer dodge coverage ${(cov * 100).toFixed(0)}% in [35%, 80%]`);
  await page.waitForTimeout(16000);
  await shot('p2_in_peak_reflection');
  await click(340, 551);
  await page.waitForTimeout(4500);
  await shot('p2_success');
  const found = await page.waitForFunction(() => window.__DARKROOM_STATE__?.cluesFound.includes('clue_cracked_watch'), null, { timeout: 3000 }).then(() => true).catch(() => false);
  assert(found, 'P2: clue_cracked_watch found after the pointer-driven dodge');
  assert(errors.length === 0, `No console errors (${errors.length})`);
  errors.forEach((e) => console.log('   error:', e));
  await browser.close();
  console.log(`\nPASSED ${passed.length}  FAILED ${failed.length}`);
  writeFileSync(join(DIR, 'summary.json'), JSON.stringify({ passed, failed, hits, cmp }, null, 2));
  if (failed.length) process.exit(1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
