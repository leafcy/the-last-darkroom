/**
 * Language + props acceptance run. Plays the real game with real pointer input in headless Chromium and
 * saves screenshots plus a results JSON. Derived from tests/acceptance/darkroom-playthrough.cjs.
 *
 *   URL=http://127.0.0.1:4190/the-last-darkroom/ OUT=docs/evidence/i18n-props/zh START=zh node scripts/tools/evidence-run.cjs
 *
 * Env: URL, OUT (screenshot dir), START (''|en|zh: choose through the title selector), SWITCH ("marker:lang,...",
 *      switches through the in-game selector at that marker), DRAIN=1 (waste prints until the reserve bottle is used),
 *      SCALE (device scale factor, default 1), VIEW ("1280x720" default; use "900x560" for the narrow check).
 * Markers: title, opening, p1, p1dev, p2, p2dev, p3, p4, p4dev, ending, credits.
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdirSync, writeFileSync } = require('fs');
const { join } = require('path');

const URL = process.env.URL || 'http://127.0.0.1:4190/the-last-darkroom/';
const OUT = process.env.OUT || '/tmp/tld-run';
const START = process.env.START || '';
const DRAIN = process.env.DRAIN === '1';
const SCALE = Number(process.env.SCALE || 1);
const [VW, VH] = (process.env.VIEW || '1280x720').split('x').map(Number);
const PLAN = Object.fromEntries((process.env.SWITCH || '').split(',').filter(Boolean).map((x) => x.split(':')));
const TAG = process.env.TAG || START || 'en';
mkdirSync(OUT, { recursive: true });

const results = { url: URL, start: START, plan: PLAN, passed: [], failed: [], notes: [], textIssues: [], shots: [] };
let n = 0;
const log = (m) => process.stdout.write(m + '\n');
const ok = (c, label) => { (c ? results.passed : results.failed).push(label); log(`  ${c ? '✓' : '✗ FAIL'} ${label}`); };
// Words that legitimately stay Latin in Chinese mode: names, frame ids, film brand, key hint.
const KEEP = /^(Mara|Ilse|Tomas|June|ORION|400|14A|M|English|M\.|ORION 400)$/;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: SCALE });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  const box = () => page.locator('canvas').boundingBox();
  const pt = async (lx, ly) => { const b = await box(); return { x: b.x + lx * (b.width / 1280), y: b.y + ly * (b.height / 720) }; };
  const click = async (lx, ly) => { const p = await pt(lx, ly); await page.mouse.click(p.x, p.y); };
  const drag = async (a, b, c, d, steps) => {
    const f = await pt(a, b), t = await pt(c, d);
    await page.mouse.move(f.x, f.y); await page.mouse.down();
    for (let i = 1; i <= steps; i++) { await page.mouse.move(f.x + (t.x - f.x) * i / steps, f.y + (t.y - f.y) * i / steps); await page.waitForTimeout(15); }
    await page.mouse.up();
  };
  const hold = async (lx, ly, ms) => { const p = await pt(lx, ly); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };
  const state = () => page.evaluate(() => window.__DARKROOM_STATE__);
  const lang = () => page.evaluate(() => window.__TLD_LANG__());
  const texts = () => page.evaluate(() => window.__TLD_TEXTS__());

  async function audit(name) {
    const L = await lang();
    const ts = await texts();
    for (const t of ts) {
      const words = t.text.match(/[A-Za-z][A-Za-z']{2,}/g) || [];
      if (L === 'zh' && t.name !== 'langEn') {
        const bad = words.filter((w) => !KEEP.test(w));
        if (bad.length) results.textIssues.push({ shot: name, kind: 'english-in-zh', text: t.text, words: bad });
      }
      if (L === 'en' && t.name !== 'langZh' && /[\u3400-\u9fff]/.test(t.text)) results.textIssues.push({ shot: name, kind: 'cjk-in-en', text: t.text });
      if (t.x < -1 || t.y < -1 || t.x + t.w > 1281 || t.y + t.h > 721) results.textIssues.push({ shot: name, kind: 'outside-canvas', text: t.text, box: [t.x, t.y, t.w, t.h].map(Math.round) });
    }
  }
  async function shot(name) {
    const f = `${String(n++).padStart(2, '0')}_${TAG}_${name}.png`;
    await page.screenshot({ path: join(OUT, f) });
    results.shots.push(f);
    await audit(name);
    log(`  shot ${f}`);
  }
  async function pick(l) {
    if (await lang() === l) return;
    const ts = await texts();
    const t = ts.find((x) => x.name === (l === 'zh' ? 'langZh' : 'langEn'));
    if (!t) throw new Error('language selector not found');
    await click(t.x + t.w / 2, t.y + t.h / 2);
    await page.waitForTimeout(400);
  }
  async function marker(name) {
    const want = PLAN[name];
    if (!want) return;
    const before = await state().catch(() => null);
    const L0 = await lang();
    await pick(want);
    const after = await state().catch(() => null);
    ok((await lang()) === want, `switch at ${name}: ${L0} -> ${want}`);
    if (before && after) {
      ok(JSON.stringify(before.cluesFound) === JSON.stringify(after.cluesFound), `switch at ${name}: clues unchanged (${after.cluesFound.length})`);
      ok(before.step === after.step, `switch at ${name}: step unchanged (${after.step})`);
      ok(after.chemistry === before.chemistry, `switch at ${name}: chemistry unchanged (${after.chemistry})`);
      ok(after.watchElapsed >= before.watchElapsed && after.watchElapsed - before.watchElapsed < 2, `switch at ${name}: watch kept running (${before.watchElapsed.toFixed(1)}→${after.watchElapsed.toFixed(1)})`);
      ok(before.sheetState === after.sheetState || (before.sheetState === 'developing' && after.sheetState), `switch at ${name}: sheet state ${before.sheetState}→${after.sheetState}`);
      ok(JSON.stringify(before.boardPins) === JSON.stringify(after.boardPins), `switch at ${name}: board pins unchanged`);
    }
    await shot(`switch_${name}_${want}`);
  }
  const waitStep = (s, t = 12000) => page.waitForFunction((x) => window.__DARKROOM_STATE__?.step === x, s, { timeout: t }).then(() => true).catch(() => false);
  const waitClue = (c, t = 6000) => page.waitForFunction((x) => window.__DARKROOM_STATE__?.cluesFound.includes(x), c, { timeout: t }).then(() => true).catch(() => false);
  const waitEnd = (p, t = 20000) => page.waitForFunction((x) => window.__ENDING_PHASE__ === x, p, { timeout: t }).then(() => true).catch(() => false);

  // --- title
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true, null, { timeout: 20000 });
  await page.waitForTimeout(3600);
  ok((await lang()) === 'en', 'first launch (no stored choice) is English');
  ok(await page.evaluate(() => document.documentElement.lang === 'en'), 'html lang is en');
  await shot('title');
  if (START === 'zh') {
    await pick('zh');
    ok((await lang()) === 'zh', 'title selector switches to 简体中文');
    await shot('title_zh_selected');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__DARKROOM_READY__ === true, null, { timeout: 20000 });
    await page.waitForTimeout(3600);
    ok((await lang()) === 'zh', 'choice survives a page refresh');
    ok(await page.evaluate(() => document.documentElement.lang === 'zh-Hans'), 'html lang is zh-Hans');
    await shot('title_after_refresh');
  }
  await marker('title');
  await click(640, 450);

  // --- opening
  await page.waitForFunction(() => window.__DARKROOM_STATE__?.watchElapsed > 0.1, null, { timeout: 25000 });
  await page.waitForTimeout(2500);
  await shot('opening_ready');
  await marker('opening');
  await click(340, 551);
  ok(await waitStep('p1_develop'), 'opening print lifted → p1_develop');
  await page.waitForTimeout(500);
  await shot('p1_start');

  // --- P1: bad then good
  await click(775, 547); await page.waitForTimeout(3000); await click(340, 551); await page.waitForTimeout(4600);
  await shot('p1_bad_result');
  let st = await state();
  ok(!st.cluesFound.includes('clue_extra_hand'), 'P1 early lift: no clue');
  if (DRAIN) {
    let g = 0;
    while (st.chemistry > 0 && g++ < 14) {
      await click(775, 547); await page.waitForTimeout(2300); await click(340, 551); await page.waitForTimeout(5300);
      st = await state();
    }
    ok(st.chemistry === 0, `chemistry exhausted by play (${st.chemistry})`);
    await shot('chemistry_empty');
    await click(775, 547); await page.waitForTimeout(2300);
    st = await state();
    ok(st.sheetState === 'developing' && st.reserveRevealed, 'recovery: reserve bottle funds the critical print');
    await shot('reserve_in_use');
    await click(340, 551); await page.waitForTimeout(5300);
  }
  await click(775, 547);
  await page.waitForTimeout(8000);
  await marker('p1dev');
  const mid = PLAN.p1dev ? 0 : 0;
  await page.waitForTimeout(9700 - mid);
  await shot('p1_in_peak');
  await click(340, 551); await page.waitForTimeout(4600);
  ok(await waitClue('clue_extra_hand'), 'P1: hand found');
  await shot('p1_success');
  await marker('p1');
  await page.waitForTimeout(2500);
  await click(232, 473); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__LOUPE_OPEN__ === true), 'loupe station opens the cuff view');
  await shot('loupe_cuff');
  await click(640, 684); await page.waitForTimeout(300);
  await click(104, 473); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__LOUPE_OPEN__ === true), 'contact sheet opens frame 14A view');
  await shot('contact_loupe');
  await click(640, 684); await page.waitForTimeout(400);
  ok(await waitClue('clue_frame_wider'), 'contact sheet: frame wider found');

  // --- P2
  ok(await waitStep('p2_dodge'), 'p2_dodge started');
  await shot('p2_start');
  await marker('p2');
  await click(775, 547); await page.waitForTimeout(500);
  await shot('p2_exposing');
  await hold(567, 160, 7500);
  await page.waitForTimeout(5000);
  st = await state();
  ok(st.sheetDodgeCoverage >= 0.35 && st.sheetDodgeCoverage <= 0.8, `P2 dodge coverage ${(st.sheetDodgeCoverage * 100).toFixed(0)}%`);
  await shot('p2_developing');
  await page.waitForTimeout(6000);
  await marker('p2dev');
  await page.waitForTimeout(10000);
  await click(340, 551); await page.waitForTimeout(4600);
  ok(await waitClue('clue_cracked_watch'), 'P2: cracked watch found');
  await shot('p2_success');

  // --- P3
  ok(await waitStep('p3_overlay'), 'p3_overlay started');
  await page.waitForTimeout(600);
  await shot('p3_carrier');
  await marker('p3');
  await drag(539, 227, 515, 227, 8); await shot('p3_misaligned');
  await drag(515, 227, 475, 227, 12); await page.waitForTimeout(400);
  ok((await state()).overlayAligned, 'P3 aligned');
  await shot('p3_aligned');
  await click(475, 397); await page.waitForTimeout(400);
  ok(await waitClue('clue_name_mara'), 'P3: Mara found');
  await shot('p3_pinned');

  // --- P4 (wrong then right)
  ok(await waitStep('p4_reprint'), 'p4_reprint started');
  await page.waitForTimeout(1300);
  await shot('p4_start');
  await marker('p4');
  await click(775, 547); await page.waitForTimeout(17600);
  await click(340, 551); await page.waitForTimeout(4600);
  st = await state();
  ok(!st.cluesFound.includes('clue_full_print') && st.freeReprintAvailable, 'P4 narrow crop fails, free reprint offered');
  await shot('p4_narrow_result');
  await drag(593, 222, 690, 222, 25); await page.waitForTimeout(300);
  await shot('p4_wide_set');
  await click(775, 547); await page.waitForTimeout(9000);
  await marker('p4dev');
  await page.waitForTimeout(8600);
  await click(340, 551); await page.waitForTimeout(4600);
  ok(await waitClue('clue_full_print'), 'P4 wide crop: full print found');
  await shot('p4_success');

  // --- ending
  ok(await waitEnd('watch', 12000), 'ending starts');
  await page.waitForFunction(() => window.__ENDING_PROMPT__ === 'flip', null, { timeout: 20000 });
  await shot('ending_crack');
  await marker('ending');
  await click(380, 590); await page.waitForTimeout(1800);
  await shot('ending_signature');
  await page.waitForFunction(() => window.__ENDING_PROMPT__ === 'door', null, { timeout: 20000 });
  await shot('ending_door_prompt');
  await click(1180, 690); await page.waitForTimeout(1200);
  await shot('ending_door_open');
  await page.waitForFunction(() => window.__ENDING_PHASE__ === 'credits', null, { timeout: 20000 });
  await page.waitForFunction(() => window.__ENDING_PROMPT__ === 'restart', null, { timeout: 20000 });
  await shot('credits');
  await marker('credits');
  const Lend = await lang();
  await click(640, 460);
  await page.waitForFunction(() => { const s = window.__DARKROOM_STATE__; return s && s.step === 'opening' && s.cluesFound.length === 0; }, null, { timeout: 15000 }).catch(() => null);
  await page.waitForTimeout(3500);
  st = await state();
  ok(st && st.step === 'opening' && st.cluesFound.length === 0 && st.boardPins.length === 0 && st.chemistry === 10, 'restart: fresh state');
  ok((await lang()) === Lend, `restart keeps the language (${Lend})`);
  await shot('restart');

  results.consoleErrors = errors;
  ok(errors.length === 0, `no console errors (${errors.length})`);
  writeFileSync(join(OUT, `results_${TAG}.json`), JSON.stringify(results, null, 1));
  log(`\n${results.passed.length} passed, ${results.failed.length} failed, ${results.textIssues.length} text issues`);
  await browser.close();
  process.exit(results.failed.length ? 1 : 0);
})().catch((e) => { console.error(e); writeFileSync(join(OUT, `results_${TAG}_crash.json`), JSON.stringify({ error: String(e), ...results }, null, 1)); process.exit(2); });
