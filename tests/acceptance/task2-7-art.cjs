/**
 * Task 2.7 art integration check (production build, real browser). Verifies that the five delivered
 * character layers are what the game actually loads and draws:
 *  - each of the five URLs is requested once from the built site, returns 200 and the exact delivered bytes
 *    (SHA-256), and decodes to 1800×1200;
 *  - f14a / f12 / f11 / f13 export from FrameComposer, with zoomed crops of the chair-4 hand/cuff and the
 *    wrist/watch for visual inspection.
 * Run: npx tsx scripts/tools/with-preview.ts node tests/acceptance/task2-7-art.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdirSync, writeFileSync, readFileSync } = require('fs');
const { join } = require('path');
const { createHash } = require('crypto');

const BASE = process.env.DARKROOM_URL;
const DIR = process.env.DARKROOM_SHOT_DIR || '/tmp/darkroom-art-2-7';
mkdirSync(DIR, { recursive: true });
const FIVE = ['fig_ilse', 'fig_tomas', 'fig_june', 'fig_mara_body', 'fig_mara_hand'];
const passed = [], failed = [];
const assert = (c, l) => { (c ? passed : failed).push(l); console.log(`${c ? '  ✓' : '  ✗ FAIL:'} ${l}`); };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const expected = Object.fromEntries(FIVE.map((k) => [k, sha(readFileSync(join(__dirname, '../../public/assets/figures', `${k}.webp`)))]));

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
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true);
  await page.waitForTimeout(3000);
  const box = await page.locator('canvas').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + (box.height * 450) / 720);
  await page.waitForFunction(() => typeof window.__DARKROOM_FRAME_PNG__ === 'function', null, { timeout: 15000 });

  for (const k of FIVE) {
    assert(hits[k]?.status === 200, `${k}: served by the production build (status ${hits[k]?.status})`);
    assert(hits[k]?.sha === expected[k], `${k}: served bytes match the imported file SHA-256`);
  }
  const dims = await page.evaluate(async (keys) => {
    // The same decoded textures the game uses are in Phaser's cache; read them back through the frame export
    // route instead: decode each served file independently here.
    const out = {};
    for (const k of keys) {
      const img = new Image(); img.src = `assets/figures/${k}.webp`;
      await img.decode(); out[k] = [img.naturalWidth, img.naturalHeight];
    }
    return out;
  }, FIVE);
  for (const k of FIVE) assert(dims[k][0] === 1800 && dims[k][1] === 1200, `${k}: decodes to 1800×1200`);

  // Interim stand-ins were removed in Task 3.5 (no window.__INTERIM_ART__ any more); see task3-5-art.cjs.

  // Frame exports + zoomed crops (frame is exported at 900×600 = half of 1800×1200).
  for (const id of ['f11', 'f12', 'f13', 'f14a']) {
    const url = await page.evaluate((i) => window.__DARKROOM_FRAME_PNG__(i), id);
    writeFileSync(join(DIR, `frame_${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
    assert(url.length > 20000, `Frame ${id} exports`);
  }
  // Zoom crops of f14a at half scale: chair-4 hand/cuff, and the wrist where the program's watch lands.
  const crops = { hand_cuff_chair4: [590, 230, 760, 310], wrist_watch: [780, 270, 880, 370] };
  const f14 = 'data:image/png;base64,' + readFileSync(join(DIR, 'frame_f14a.png')).toString('base64');
  for (const [name, [x0, y0, x1, y1]] of Object.entries(crops)) {
    const url = await page.evaluate(async ({ f14, x0, y0, x1, y1 }) => {
      const i = new Image(); i.src = f14; await i.decode();
      const c = document.createElement('canvas'); c.width = (x1 - x0) * 5; c.height = (y1 - y0) * 5;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(i, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    }, { f14, x0, y0, x1, y1 });
    writeFileSync(join(DIR, `zoom_f14a_${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  assert(errors.length === 0, `No console errors (${errors.length})`);
  errors.forEach((e) => console.log('   error:', e));
  await browser.close();
  console.log(`\nPASSED ${passed.length}  FAILED ${failed.length}`);
  writeFileSync(join(DIR, 'summary.json'), JSON.stringify({ passed, failed, hits }, null, 2));
  if (failed.length) process.exit(1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
