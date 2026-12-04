/**
 * Task 2 controls check (production build, real pointer input):
 *  - Req 1.10: the back of every FIXED sheet shows a blank "Printed by: ____" via the Turn over control;
 *    nothing to turn over while developing or after a sheet is ruined.
 *  - Req 1.4: holding the developer tray rocks it and multiplies the development rate by AGITATION_RATE_MULT.
 *  - Req 1.8: a sheet left in the developer is ruined.
 *  - Tier 2 note and tier 3 watch-tick assist are real on-screen objects (hint ownership is Task 3).
 *  - Safelight: shader path and `?safelight=canvas` fallback both boot with no console errors; reduced motion boots.
 *  - Every composited frame (f11, f12, f12a, f13, f14a) exports as a PNG.
 *
 * Run: npx tsx scripts/tools/with-preview.ts node tests/acceptance/task2-controls.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdirSync, writeFileSync } = require('fs');
const { join } = require('path');

const BASE = process.env.DARKROOM_URL;
const DIR = process.env.DARKROOM_SHOT_DIR || '/tmp/darkroom-task2-controls';
mkdirSync(DIR, { recursive: true });
const EXPOSE = [775, 547], LIFT = [340, 551], DEV_TRAY = [340, 475], TURN = [475, 414];
const MULT = 1.4; // AGITATION_RATE_MULT from src/config/tuning.ts
const passed = [], failed = [];
const assert = (c, l) => { (c ? passed : failed).push(l); console.log(`${c ? '  ✓' : '  ✗ FAIL:'} ${l}`); };

async function open(browser, query = '', ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...ctxOpts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + query, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true);
  await page.waitForTimeout(3000);
  const box = await page.locator('canvas').boundingBox();
  const pt = (x, y) => ({ x: box.x + (x * box.width) / 1280, y: box.y + (y * box.height) / 720 });
  const api = {
    page, errors,
    st: () => page.evaluate(() => window.__DARKROOM_STATE__),
    click: async ([x, y]) => { const p = pt(x, y); await page.mouse.click(p.x, p.y); },
    shot: async (name) => { await page.screenshot({ path: join(DIR, `${name}.png`) }); },
    wait: (fn, arg, t = 30000) => page.waitForFunction(fn, arg, { timeout: t }),
    down: async ([x, y]) => { const p = pt(x, y); await page.mouse.move(p.x, p.y); await page.mouse.down(); },
    up: async () => page.mouse.up(),
  };
  await api.click([640, 450]);
  await page.waitForFunction(() => window.__DARKROOM_STATE__ && window.__DARKROOM_STATE__.watchElapsed > 0.1, null, { timeout: 25000 });
  await page.waitForTimeout(500);
  return api;
}

(async () => {
  const browser = await chromium.launch({ headless: true });

  // ---------------- main run: shader safelight ----------------
  const g = await open(browser);
  assert((await g.page.evaluate(() => window.__SAFELIGHT_MODE__)) === 'shader', 'Safelight runs as a shader (post-FX multiply layer)');
  let s = await g.st();
  assert(s.fixedOnDisplay === false && s.printBack === null, 'Req 1.10: while the opening sheet is still developing there is no back to show');
  await g.click(LIFT);
  await g.wait(() => window.__DARKROOM_STATE__.step === 'p1_develop', null, 15000);
  s = await g.st();
  assert(s.fixedOnDisplay === true, 'Req 1.10: opening sheet is fixed and can be turned over');
  await g.page.waitForTimeout(400);
  await g.click(TURN);
  await g.page.waitForTimeout(300);
  s = await g.st();
  assert(s.printBack === 'Printed by: ____', `Req 1.10: opening sheet back shows the blank line (got ${JSON.stringify(s.printBack)})`);
  await g.shot('01_opening_back_printed_by');
  await g.click(TURN);
  await g.page.waitForTimeout(300);
  assert((await g.st()).printBack === null, 'Turn back returns to the front of the print');

  // --- agitation (Req 1.4) on a real sheet ---
  await g.click(EXPOSE);
  await g.wait(() => window.__DARKROOM_STATE__.sheetState === 'developing', null, 10000);
  s = await g.st();
  assert(s.fixedOnDisplay === false && s.printBack === null, 'Req 1.10: nothing to turn over while a new sheet is developing');
  await g.page.waitForTimeout(600);
  const a0 = (await g.st()).sheetDevTime; await g.page.waitForTimeout(2000); const a1 = (await g.st()).sheetDevTime;
  const still = (a1 - a0) / 2;
  await g.down(DEV_TRAY);
  await g.page.waitForTimeout(250);
  assert((await g.st()).agitating === true, 'Holding the developer tray sets agitating');
  const b0 = (await g.st()).sheetDevTime; await g.page.waitForTimeout(2000); const b1 = (await g.st()).sheetDevTime;
  await g.shot('02_agitating_tray_held');
  await g.up();
  await g.page.waitForTimeout(250);
  assert((await g.st()).agitating === false, 'Releasing the pointer stops agitating');
  const rocked = (b1 - b0) / 2;
  assert(Math.abs(rocked / still - MULT) < 0.15, `Req 1.4: development rate ${still.toFixed(2)}→${rocked.toFixed(2)} dev-s per s = ×${(rocked / still).toFixed(2)} (expected ×${MULT})`);

  // lift early → fixed failure; its back can be turned over too (fixed is fixed)
  await g.click(LIFT);
  await g.wait(() => window.__DARKROOM_STATE__.sheetState === null, null, 10000);
  await g.page.waitForTimeout(500);
  s = await g.st();
  assert(s.fixedOnDisplay === true && !s.cluesFound.includes('clue_extra_hand'), 'A failed (early) print is fixed and can be turned over');
  await g.click(TURN); await g.page.waitForTimeout(300);
  assert((await g.st()).printBack === 'Printed by: ____', 'Req 1.10: failed print back shows the blank line');
  await g.shot('03_failed_print_back');

  // second early failure → tier-3 assist (watch ticks) per hints.json
  await g.page.waitForTimeout(1600);
  await g.click(EXPOSE);
  await g.wait(() => window.__DARKROOM_STATE__.sheetState === 'developing', null, 10000);
  await g.page.waitForTimeout(800);
  await g.click(LIFT);
  await g.wait(() => window.__DARKROOM_STATE__.sheetState === null, null, 10000);
  await g.page.waitForTimeout(1500);
  s = await g.st();
  assert(s.hintTier >= 3, `Two failed prints raise the hint tier to ≥3 (got ${s.hintTier})`);
  await g.shot('04_tier3_watch_ticks');

  // tier 2 note: 45 s idle from the last input
  await g.page.waitForTimeout(46000);
  await g.shot('05_tier2_note_under_door');

  // ruin (Req 1.8): leave a sheet in the developer, rocking it to hurry; no back for a ruined sheet
  await g.click(EXPOSE);
  await g.wait(() => window.__DARKROOM_STATE__.sheetState === 'developing', null, 10000);
  await g.down(DEV_TRAY);
  await g.wait(() => window.__DARKROOM_STATE__.sheetDevTime > 25, null, 30000);
  await g.shot('06_overdeveloped_fog');
  await g.wait(() => window.__DARKROOM_STATE__.sheetState === null, null, 20000);
  await g.up();
  await g.page.waitForTimeout(600);
  s = await g.st();
  assert(s.fixedOnDisplay === false && s.printBack === null, 'Req 1.8/1.10: a ruined sheet is discarded and has no back');
  await g.shot('07_ruined_no_turn_button');

  // frames export
  const frames = {};
  for (const id of ['f11', 'f12', 'f12a', 'f13', 'f14a']) {
    const url = await g.page.evaluate((i) => window.__DARKROOM_FRAME_PNG__(i), id);
    assert(url.startsWith('data:image/png;base64,') && url.length > 20000, `Frame ${id} composites and exports (${Math.round(url.length / 1024)} KB)`);
    writeFileSync(join(DIR, `frame_${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
    frames[id] = url.length;
  }
  assert(g.errors.length === 0, `No console errors in the main run (${g.errors.length})`);
  g.errors.forEach((e) => console.log('   error:', e));
  await g.page.context().close();

  // ---------------- fallback safelight ----------------
  const f = await open(browser, '?safelight=canvas');
  assert((await f.page.evaluate(() => window.__SAFELIGHT_MODE__)) === 'canvas', 'Fallback: ?safelight=canvas uses the canvas multiply layer');
  await f.shot('08_safelight_canvas_fallback');
  await f.click(LIFT);
  await f.wait(() => window.__DARKROOM_STATE__.step === 'p1_develop', null, 15000);
  assert(f.errors.length === 0, `Fallback run reaches puzzle 1 with no console errors (${f.errors.length})`);
  await f.page.context().close();

  // ---------------- reduced motion ----------------
  const r = await open(browser, '', { reducedMotion: 'reduce' });
  await r.shot('09_reduced_motion_opening');
  await r.click(LIFT);
  await r.wait(() => window.__DARKROOM_STATE__.step === 'p1_develop', null, 15000);
  assert(r.errors.length === 0, `prefers-reduced-motion run reaches puzzle 1 with no console errors (${r.errors.length})`);
  await r.page.context().close();

  await browser.close();
  console.log(`\nPASSED ${passed.length}  FAILED ${failed.length}`);
  writeFileSync(join(DIR, 'summary.json'), JSON.stringify({ passed, failed }, null, 2));
  if (failed.length) process.exit(1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
