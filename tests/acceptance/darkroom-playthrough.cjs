/**
 * Darkroom pointer acceptance
 *
 * Uses canvas-relative pointer coordinates, scaled to the live canvas
 * bounding box, to drive every required player action.
 *
 * World interactions use logical 1280×720 coordinates. Named canvas buttons
 * use their current rendered bounds, so guide copy and layout can move.
 *
 * Run from project root: node tests/acceptance/darkroom-playthrough.cjs
 */

'use strict';
const { chromium } = require('@playwright/test');
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync, mkdirSync } = require('fs');
const { join } = require('path');
const { region: dodgeTarget } = require('../../src/data/puzzles/p2_dodge.json').layers.find(layer => layer.dodge).dodge;

// DARKROOM_URL: preview URL (default is the owner's preview port; Task 1 runs use another).
// DARKROOM_DRAIN=1: exhaust chemistry with real wasted prints first, then play to the credits
//   on the reserve bottle (exhausted-chemistry recovery, Req 2.4, 2.5, 3.1).
const BASE = process.env.DARKROOM_URL || 'http://localhost:4176/the-last-darkroom/';
const DRAIN = process.env.DARKROOM_DRAIN === '1';
// DARKROOM_HINTS=1: request all four hint levels by knocking on the door.
const HINTS = process.env.DARKROOM_HINTS === '1';
// DARKROOM_LANG=en|zh picks the starting language by pointer. DARKROOM_VIEW=900x560 uses a smaller window.
const LANG = process.env.DARKROOM_LANG || 'en';
const [width, height] = (process.env.DARKROOM_VIEW || '1280x720').split('x').map(Number);
const KEY_SHOTS = process.env.DARKROOM_KEY_SHOTS === '1';
const otherLanguage = LANG === 'zh' ? 'en' : 'zh';
const chinese = {
  '[ Enter the darkroom ]': '[ 走进暗房 ]',
  'Start developing': '开始显影',
  'Switch on lamp': '开灯曝光',
  'Next negative': '下一张底片',
  'Develop a readable print first.': '先显影，直到照片清晰。',
};
const label = text => LANG === 'zh' ? chinese[text] : text;
const openingQuestion = { en: 'Who was cut out?', zh: '谁被剪掉了？' };
const practicePickup = { en: 'Drag this photo to the Stop bath.', zh: '把大图拖进停显盘。' };
const practiceHeld = { en: 'Release or click over the Stop bath.', zh: '在停显盘上松手，或点一下停显盘。' };
const cropWidth = {
  en: pct => `Drag right to widen · ${pct}%`,
  zh: pct => `向右拖可加宽 · ${pct}%`,
};
const SHOT_DIR = process.env.DARKROOM_SHOT_DIR || '/tmp/darkroom-acceptance';
const RESULTS_FILE = process.env.DARKROOM_RESULTS || '/tmp/darkroom-acceptance-results.json';
mkdirSync(SHOT_DIR, { recursive: true });

let stepNum = 0;
const passed = [];
const failed = [];
let firstFail = null;
let bundle = null;
const startedAt = Date.now();
const DEVELOPER = [355, 461];
const STOP = [490, 461];
const FIXER = [630, 461];
const CONTACT_SHEET = [104, 473];
const ENLARGER = [800, 240];
const PRINT_FACE = [475, 222];
const PRINT_CORNER = [670, 348];
const ENDING_CORNER = [665, 515];
const EVIDENCE_PIN = [126, 318];
const DOOR = [1180, 362];

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height } });

  const errors = [];
  const bundleResponses = new Map();
  page.on('response', response => {
    if (/\/assets\/index-[^/]+\.js$/.test(new URL(response.url()).pathname)) {
      bundleResponses.set(response.url(), response);
    }
  });
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
      log(`  Browser console: ${msg.text()}`);
    }
  });
  page.on('pageerror', err => {
    errors.push(err.message);
    log(`  Browser error: ${err.stack}`);
  });

  // ----------------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------------

  /** Logical 1280×720 to viewport coordinates via canvas bounding box. */
  async function pt(lx, ly) {
    const box = await page.locator('canvas').boundingBox();
    if (!box) throw new Error('Canvas not found');
    return {
      x: box.x + lx * (box.width / 1280),
      y: box.y + ly * (box.height / 720),
    };
  }

  async function click(lx, ly, label) {
    const p = await pt(lx, ly);
    await page.mouse.move(p.x, p.y);
    await page.mouse.click(p.x, p.y, { delay: 50 });
    log(`  click(${lx},${ly}) — ${label}`);
  }

  async function drag(fromLx, fromLy, toLx, toLy, stepsN, label) {
    const from = await pt(fromLx, fromLy);
    const to   = await pt(toLx, toLy);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= stepsN; i++) {
      await page.mouse.move(
        from.x + (to.x - from.x) * (i / stepsN),
        from.y + (to.y - from.y) * (i / stepsN),
      );
      await page.waitForTimeout(15);
    }
    await page.mouse.up();
    log(`  drag(${fromLx},${fromLy}→${toLx},${toLy}) — ${label}`);
  }

  async function hold(lx, ly, durationMs, label) {
    const p = await pt(lx, ly);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.waitForTimeout(durationMs);
    await page.mouse.up();
    log(`  hold(${lx},${ly}) for ${durationMs}ms — ${label}`);
  }

  async function sc(name) {
    if (KEY_SHOTS && !/^(opening_|04a?_p1_|05_p1_bad|p1_|07_p1_success|p2_unshaded|13_p2_success|15_p3_aligned|19_p4_narrow|22_p4_wide|24_ending|28_ending|29_restart|05[bc]_chemistry|05c_reserve|failed)/.test(name)) return null;
    const p = join(SHOT_DIR, `${String(stepNum).padStart(2,'0')}_${name}.png`);
    await page.screenshot({ path: p });
    stepNum++;
    log(`  📸 ${name} → ${p}`);
    return p;
  }

  async function getState() {
    return page.evaluate(() => window.__DARKROOM_STATE__);
  }

  async function getEndingPhase() {
    return page.evaluate(() => window.__ENDING_PHASE__ ?? null);
  }

  function assert(cond, label) {
    if (cond) {
      passed.push(label);
      log(`  ✓ ${label}`);
    } else {
      failed.push(label);
      if (!firstFail) firstFail = label;
      log(`  ✗ FAIL: ${label}`);
    }
  }

  /** Use the rendered canvas text inspector only to locate controls. Every action is a mouse event. */
  async function canvasText(name, text) {
    const handle = await page.waitForFunction(
      ({ name, text }) => window.__TLD_TEXTS__?.().find(entry =>
        (!name || entry.name === name) && (!text || entry.text === text)),
      { name, text }, { timeout: 10000 },
    );
    try {
      return await handle.jsonValue();
    } finally {
      await handle.dispose();
    }
  }

  async function clickCanvasText(name, text) {
    const target = await canvasText(name, text);
    await click(target.x + target.w / 2, target.y + target.h / 2, target.text);
  }

  async function switchLanguage(lang) {
    if (await page.evaluate(() => window.__TLD_LANG__()) === lang) return;
    await clickCanvasText(lang === 'zh' ? 'langZh' : 'langEn');
    await waitForState(lang => window.__TLD_LANG__() === lang, lang);
  }

  async function acknowledge(action) {
    const target = await canvasText('guideAction', label(action));
    const { noteBody } = await getState();
    if (noteBody) log(`  Read the bench cue: ${noteBody}`);
    await click(target.x + target.w / 2, target.y + target.h / 2, target.text);
    await page.waitForFunction(
      text => !window.__TLD_TEXTS__().some(entry => entry.name === 'guideAction' && entry.text === text),
      target.text, { timeout: 3000 },
    );
  }

  async function waitForState(predicate, value, timeout = 10000) {
    const handle = await page.waitForFunction(predicate, value, { timeout });
    await handle.dispose();
  }

  async function waitForStep(step) {
    await waitForState(step => window.__DARKROOM_STATE__?.step === step, step);
    return true;
  }

  async function waitForClue(clue) {
    await waitForState(clue => window.__DARKROOM_STATE__?.cluesFound.includes(clue), clue);
    return true;
  }

  async function waitForPracticeCue(copy) {
    await waitForState(text => window.__TLD_TEXTS__?.().some(entry =>
      entry.name === 'printCue' && entry.text.startsWith(text)), copy);
  }

  async function where(location) {
    await waitForState(location => window.__DARKROOM_STATE__?.sheetLocation === location, location);
  }

  async function tabTo(label) {
    for (let i = 0; i < 10; i++) {
      if (await page.evaluate(label => document.activeElement?.textContent === label, label)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`Tab could not reach ${label}`);
  }

  async function expose(label) {
    const button = await canvasText('exposeBtn');
    await click(button.x + button.w / 2, button.y + button.h / 2, label);
  }

  async function waitForDevelopment(seconds) {
    await waitForState(
      seconds => window.__DARKROOM_STATE__?.sheetState === 'developing'
        && window.__DARKROOM_STATE__.sheetDevTime >= seconds,
      seconds, 30000,
    );
  }

  async function waitForFixed() {
    await where('display');
  }

  async function inspectAfterFixing() {
    await waitForFixed();
    await click(...PRINT_FACE, 'Inspect the fixed print in white light');
    await page.mouse.move(0, 0);
    await canvasText(null, LANG === 'zh' ? '已定影 · 白光下验片' : 'Fixed print · white light');
  }

  async function liftAndFix(description, continuous = false) {
    if (continuous) {
      const from = await pt(...DEVELOPER);
      const dip = await pt(...STOP);
      const to = await pt(...FIXER);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(dip.x, dip.y, { steps: 8 });
      await waitForState(() => window.__DARKROOM_STATE__?.sheetState === 'stopped');
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.mouse.up();
      log(`  continuous dip to fixer — ${description}`);
    } else {
      await drag(...DEVELOPER, ...STOP, 6, description);
      await where('stop');
      await drag(...STOP, ...FIXER, 6, 'Transfer the stopped paper to fixer');
    }
    await inspectAfterFixing();
  }

  async function unchangedPhoto(before, after) {
    const screenshots = [before, after].map(path => readFileSync(path).toString('base64'));
    const detail = await pt(270, 106);
    const detailEnd = await pt(585, 351);
    // Use the paper interior so the tray's hover highlight does not enter the comparison.
    const tray = await pt(469, 460);
    const trayEnd = await pt(505, 470);
    const regions = [[detail, detailEnd], [tray, trayEnd]].map(([a, b]) => {
      const x = Math.ceil(a.x), y = Math.ceil(a.y);
      return [x, y, Math.floor(b.x) - x, Math.floor(b.y) - y];
    });
    return page.evaluate(async ({ screenshots, regions }) => {
      const buffers = await Promise.all(screenshots.map(async base64 => {
        const source = await fetch(`data:image/png;base64,${base64}`);
        const bitmap = await createImageBitmap(await source.blob());
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return regions.map(([x, y, w, h]) => ctx.getImageData(x, y, w, h).data);
      }));
      return buffers[0].every((region, i) => region.every((value, p) => value === buffers[1][i][p]));
    }, { screenshots, regions });
  }

  async function waitForEndingPhase(phase) {
    await waitForState(phase => window.__ENDING_PHASE__ === phase, phase, 15000);
    return true;
  }

  async function waitForEndingPrompt(prompt) {
    await waitForState(prompt => window.__ENDING_PROMPT__ === prompt, prompt, 15000);
    if (prompt !== 'flip') await canvasText(prompt);
  }

  async function visibleText() {
    return page.evaluate(() => window.__TLD_TEXTS__().map(entry => entry.text.replace(/\s+/g, ' ')));
  }

  async function developmentReferenceVisible() {
    return page.evaluate(() => window.__TLD_TEXTS__().some(entry => entry.name === 'developRef.separated'));
  }

  async function requestHints(name, tier2, assist, tier4) {
    if (!HINTS) return;
    for (const [index, expected] of [null, tier2, assist, tier4].entries()) {
      await click(...DOOR, `Knock for ${name} hint ${index + 1}`);
      await page.mouse.move(0, 0);
      if (expected) await canvasText(null, expected);
      await page.waitForTimeout(150);
      assert((await getState()).beaconsOn, `${name}: knock ${index + 1} briefly highlights the active target`);
      await sc(`${name}_hint_${index + 1}`);
    }
    await waitForState(() => window.__DARKROOM_STATE__?.beaconsOn === false);
  }

  function log(msg) { process.stdout.write(msg + '\n'); }

  // ----------------------------------------------------------------
  // 0. Load title
  // ----------------------------------------------------------------
  log('\n=== Darkroom Acceptance Test ===\n');
  try {
    await page.goto(BASE, { waitUntil: 'load', timeout: 20000 });
    const asset = [...bundleResponses.values()].find(response => response.ok());
    if (asset) {
      bundle = {
        url: asset.url(),
        sha256: createHash('sha256').update(await asset.body()).digest('hex'),
      };
      log(`  Bundle ${bundle.url} SHA-256 ${bundle.sha256}`);
    }
    const ready = await page.waitForFunction(
      () => window.__DARKROOM_READY__ === true,
      { timeout: 15000 }
    ).then(() => true).catch(() => false);
    assert(ready, '__DARKROOM_READY__ is true (title scene loaded)');
    await switchLanguage(LANG);
    await sc('00_title');

    // ----------------------------------------------------------------
    // 1. Enter the darkroom
    // ----------------------------------------------------------------
    log('\n--- 1. Enter darkroom ---');
    await clickCanvasText(null, label('[ Enter the darkroom ]'));
    assert(await waitForStep('opening'), 'Step is opening immediately after enter');
    await sc('01_darkroom_entered');

    log('\n--- 2. Opening print develops ---');
    await waitForPracticeCue(practicePickup[LANG]);
    await where('dev');
    await sc('opening_ready');
    assert(!(await visibleText()).some(text => /^(Reveals image|Halts change|Safe in light|让影像浮现|停止显影|定影后可见白光)$/.test(text)),
      'No permanent bath-function labels above the trays');
    await click(...STOP, 'Click the stop bath before picking up the photo');
    await canvasText('roomStatus', LANG === 'zh' ? '先点大图夹起相纸，再点药盘。' : 'Pick up the photo first, then choose the tray.');
    await where('dev');
    await sc('opening_destination_first');
    await page.waitForTimeout(8000);
    assert((await getState()).sheetLocation === 'dev' && (await getState()).sheetDevTime <= 16,
      'Reading and idling leave a legible practice print in the developer');
    await waitForPracticeCue(practicePickup[LANG]);
    await drag(...PRINT_FACE, ...FIXER, 6, 'Drag the large photo straight to the fixer');
    await where('dev');
    let wet = await getState();
    assert(wet.chemistry === 10 && !wet.beaconsOn && !wet.fixedOnDisplay, 'Direct drop into fixer returns this sheet without a cost or a beacon');
    await canvasText(null, LANG === 'zh' ? '相纸还在显影，已放回显影盘。' : 'Still developing. Returned to the developer.');
    await sc('opening_wrong_fixer');
    await click(...PRINT_FACE, 'Click the large photo to pick it up');
    await where('tongs');
    await waitForPracticeCue(practiceHeld[LANG]);
    await sc('opening_click_pickup');
    await switchLanguage(otherLanguage);
    await waitForPracticeCue(practiceHeld[otherLanguage]);
    assert((await getState()).sheetLocation === 'tongs', 'Language switch updates the instruction without dropping the print');
    await sc('opening_pickup_switched');
    await switchLanguage(LANG);
    const dropTarget = await pt(...STOP);
    await page.mouse.move(dropTarget.x, dropTarget.y);
    await sc('opening_legal_drop_hover');
    await click(...STOP, 'Click the stop bath to place the photo');
    await where('stop');
    await canvasText(null, LANG === 'zh' ? '已停显 · 画面不再变化' : 'Stopped · image held');
    await sc('opening_stop_immersion');
    await page.mouse.move(0, 0);
    const firstStopped = await sc('opening_stopped');
    const stopTime = (await getState()).sheetDevTime;
    await page.waitForTimeout(3400);
    wet = await getState();
    assert(wet.sheetLocation === 'stop' && wet.sheetDevTime === stopTime && !wet.fixedOnDisplay && wet.boardPins.length === 0,
      'Stopped paper waits in its tray without automatically fixing or awarding evidence');
    const secondStopped = await sc('opening_stopped_wait');
    assert(await unchangedPhoto(firstStopped, secondStopped), 'Stopped image pixels are identical in the tray and detail view after waiting');
    await drag(...STOP, 500, 566, 6, 'Accidentally drop stopped paper off the trays');
    await where('stop');
    await canvasText(null, LANG === 'zh' ? '相纸已放回停显盘。' : 'Sheet returned to the stop bath.');
    assert((await getState()).sheetDevTime === stopTime && (await getState()).chemistry === 10, 'Accidental release returns the unchanged sheet');
    await drag(...PRINT_FACE, ...FIXER, 6, 'Drag the large stopped photo to the fixer');
    await where('fix');
    await page.mouse.move(0, 0);
    await sc('opening_fixing');
    await waitForFixed();
    assert((await getState()).boardPins.length === 0, 'A fixed print can be inspected before it becomes evidence');
    await canvasText('printCue', LANG === 'zh' ? '点击大图，在白光下验片。' : 'Click the photo to view in white light.');
    await sc('opening_fixed_before_inspection');
    await click(...PRINT_FACE, 'Inspect the fixed print in white light');
    await page.mouse.move(0, 0);
    await waitForStep('p1_develop');
    assert(await page.evaluate(() => !window.__TLD_TEXTS__().some(entry => entry.name === 'printCue')),
      'Rehearsal instructions clear after inspection');
    const caption = await canvasText('openingQuestion', openingQuestion[LANG]);
    assert(caption.y >= 362 && caption.x >= 265 && caption.x + caption.w <= 685 && caption.w > caption.h,
      'The question appears beneath the inspected print');
    await click(...PRINT_FACE, 'Inspect the same print again');
    assert((await getState()).boardPins.filter(pin => pin === 'opening').length === 1
      && (await getState()).chemistry === 10, 'Inspection pins the opening print once without charging for processing');
    await sc('opening_white_light');
    await switchLanguage(otherLanguage);
    const switchedCaption = await canvasText('openingQuestion', openingQuestion[otherLanguage]);
    assert(switchedCaption.y === caption.y && switchedCaption.x + switchedCaption.w === caption.x + caption.w
      && switchedCaption.w > switchedCaption.h, 'Switching language keeps the caption horizontal at the paper edge');
    await sc('opening_white_light_switched');
    await switchLanguage(LANG);

    await sc('03_p1_start');
    const enlarger = await pt(...ENLARGER);
    await page.mouse.move(enlarger.x, enlarger.y);
    await sc('03a_p1_hover_enlarger');
    await page.mouse.move(0, 0);
    await waitForState(() => !window.__TLD_TEXTS__().some(({ text }) => /^(Enlarger:|放大机：)/.test(text)));
    await sc('03b_p1_hover_cleared');
    if (HINTS && LANG === 'en') {
      await page.waitForTimeout(32000);
      assert(!(await getState()).beaconsOn, 'Idling never triggers contextual help');
    }
    await drag(630, 330, ...PRINT_CORNER, 5, 'Release a drag over the fixed print corner');
    assert((await getState()).printBack === null, 'Releasing a drag over the paper corner does not flip it');
    await click(...PRINT_CORNER, 'Flip the fixed opening print by its folded corner');
    await waitForState(() => !!window.__DARKROOM_STATE__?.printBack);
    assert(true, 'The fixed print corner flips the print');
    await sc('03c_opening_print_back');
    await page.keyboard.press('f');
    await waitForState(() => window.__DARKROOM_STATE__?.printBack === null);
    assert(true, 'F flips back to the front');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.classList.contains('object-key'));
    const scroll = await page.evaluate(() => [window.scrollX, window.scrollY]);
    assert(focused && scroll.every(offset => offset === 0), 'Tab reaches the corner without shifting the canvas');
    await sc('03d_opening_corner_focus');
    await page.keyboard.press('Enter');
    await waitForState(() => !!window.__DARKROOM_STATE__?.printBack);
    await page.keyboard.press('Enter');
    await waitForState(() => window.__DARKROOM_STATE__?.printBack === null);
    assert(true, 'The focused corner supports native keyboard activation');

    let state = await getState();
    if (state) {
      assert(state.boardPins.includes('opening'), 'Opening print pinned to board');
    }

    // ----------------------------------------------------------------
    // 4. P1 bad attempt: lift before the hand can appear.
    // ----------------------------------------------------------------
    log('\n--- 4. P1 bad timing (too early lift) ---');
    await expose('Expose P1 (bad attempt)');
    await canvasText('guideAction', label('Start developing'));
    await waitForPracticeCue(LANG === 'zh' ? '看最右边那把椅子的椅背。' : 'Watch the rightmost chair back.');
    await canvasText('developRef.faint', LANG === 'zh' ? '竖条融进\n墙里' : 'Slats blend\ninto wall');
    await canvasText('developRef.separated', LANG === 'zh' ? '竖条根根\n分开' : 'Separate\nslats');
    assert(await developmentReferenceVisible(), 'Both localized photo samples are visible before the first timed attempt');
    await click(...PRINT_CORNER, 'Click the corner while the development cue is up');
    assert((await getState()).sheetDevTime === 0 && (await getState()).printBack === null,
      'The timed sheet and paper corner stay inactive while reading');
    await sc('04a_p1_first_cue');
    await acknowledge('Start developing');
    await waitForDevelopment(1);
    assert(await page.evaluate(() => !window.__TLD_TEXTS__().some(entry => entry.name === 'printCue')),
      'P1 study instruction clears when live development starts');
    assert(await developmentReferenceVisible(), 'The samples stay available while the first paper is in developer');
    await sc('04_p1_early_develop');
    await liftAndFix('Lift P1 (too early)');
    await sc('05_p1_bad_result');
    assert(await developmentReferenceVisible(), 'An early result can be compared against the samples in white light');

    state = await getState();
    if (state) {
      assert(!state.cluesFound.includes('clue_extra_hand'), 'P1 bad attempt: clue_extra_hand NOT found (too faint)');
      assert(state.step === 'p1_develop', 'Step still p1_develop after P1 fail');
      assert(state.noteBody?.includes(LANG === 'zh' ? '最右边椅背的竖条' : 'Right-chair slats')
        && state.noteBody.includes(`${state.chemistry}/10`), 'P1 retry names the failure and shows remaining chemistry');
    }

    // Req 5.6: the contact sheet must NOT award clue_frame_wider before the hand is found.
    log('\n--- 4b. Contact sheet before the hand is found ---');
    await click(...CONTACT_SHEET, 'Contact sheet (too early)');
    await canvasText(null, label('Develop a readable print first.'));
    state = await getState();
    if (state) {
      assert(!state.cluesFound.includes('clue_frame_wider'), 'Contact sheet before the hand: clue_frame_wider NOT awarded');
      assert(state.step === 'p1_develop', 'Contact sheet before the hand: step unchanged');
    }

    if (DRAIN) {
      log('\n--- 4c. Exhaust chemistry with real wasted prints ---');
      state = await getState();
      let guard = 0;
      let capturedTier4 = false;
      while (state && state.chemistry > 0 && guard++ < 14) {
        const previousChemistry = state.chemistry;
        await expose(`Waste a print (chemistry ${previousChemistry})`);
        await waitForDevelopment(0.1);
        await liftAndFix('Lift immediately');
        state = await getState();
        if (state.chemistry >= previousChemistry) throw new Error('Wasted print did not consume chemistry');
        if (HINTS && state.hintTier >= 4 && !capturedTier4) {
          capturedTier4 = true;
          await sc('05a_p1_tier4_after_fails');
          assert(true, 'P1: tier 4 reached after repeated fails');
        }
      }
      if (HINTS) assert(capturedTier4, 'P1: tier 4 was captured during reserve drain');
      assert(state && state.chemistry === 0, `Chemistry exhausted by play (got ${state && state.chemistry})`);
      assert(state && state.reserveRevealed === false, 'Reserve not revealed while the budget still covered prints');
      assert(state && !state.cluesFound.includes('clue_extra_hand'), 'Still no clue after wasting every print');
      await sc('05b_chemistry_exhausted');
      // The next print must still start, funded by the reserve bottle.
      await expose('Expose with empty chemistry (reserve)');
      await waitForDevelopment(0.1);
      state = await getState();
      assert(state && state.sheetState === 'developing', 'Empty chemistry: critical print still starts (reserve)');
      assert(state && state.chemistry === 0, 'Empty chemistry: level stays at 0 (never negative)');
      assert(state && state.reserveRevealed === true, 'Empty chemistry: reserve bottle label revealed');
      await sc('05c_reserve_label');
      await liftAndFix('Lift the reserve-funded print');
    }

    if (!DRAIN) {
      log('\n--- 4d. P1 late timing after agitation ---');
      const chemistry = (await getState()).chemistry;
      await expose('Expose P1 (late attempt)');
      await waitForDevelopment(1);
      assert(await developmentReferenceVisible(), 'An early retry has the samples available before lifting');
      await sc('p1_early_retry_reference');
      const trayLip = await pt(317, 482);
      await page.mouse.move(trayLip.x, trayLip.y);
      await page.mouse.down();
      await waitForState(() => window.__DARKROOM_STATE__?.agitating);
      await waitForDevelopment(25);
      await page.mouse.up();
      await liftAndFix('Stop after the fine detail has gone');
      await sc('p1_late_fixed');
      assert(!await developmentReferenceVisible(), 'A late result clears the early-development comparison');
      state = await getState();
      assert(!state.cluesFound.includes('clue_extra_hand') && state.chemistry === chemistry - 1
        && state.noteBody?.includes(LANG === 'zh' ? '照片太暗' : 'Too dark') && !state.beaconsOn,
      'Late print is dark, costs one exposure and leaves a retry without a beacon');
    }

    // ----------------------------------------------------------------
    // 5. P1 good attempt: lift within the hand's 13–19s reveal window.
    // ----------------------------------------------------------------
    log('\n--- 5. P1 correct timing ---');
    await expose('Expose P1 (correct attempt)');
    await waitForDevelopment(14);
    await sc('p1_at_choice');
    const from = await pt(...DEVELOPER);
    const mid = await pt(402, 441);
    const to = await pt(...STOP);
    await page.mouse.move(from.x, from.y);
    const grabbedAt = (await getState()).sheetDevTime;
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y, { steps: 2 });
    await where('tongs');
    await sc('p1_tongs_in_transit');
    await page.mouse.move(to.x, to.y, { steps: 2 });
    await page.mouse.up();
    await where('stop');
    log(`  P1 development at grab ${grabbedAt.toFixed(2)}s, at stop ${(await getState()).sheetDevTime.toFixed(2)}s`);
    await page.mouse.move(0, 0);
    await sc('p1_stopped_for_inspection');
    await drag(...STOP, ...FIXER, 6, 'Transfer P1 to fixer');
    await inspectAfterFixing();
    await sc('07_p1_success');
    assert(!await developmentReferenceVisible(), 'The development comparison clears after a successful print');

    const handFound = await waitForClue('clue_extra_hand', 2000);
    assert(handFound, 'P1: clue_extra_hand found');
    state = await getState();
    if (state) {
      assert(state.boardPins.includes('clue_extra_hand'), 'P1: hand clue pinned to board');
    }

    // ----------------------------------------------------------------
    // 6. Contact sheet: click to get clue_frame_wider
    // ----------------------------------------------------------------
    log('\n--- 6. Contact sheet (clue_frame_wider) ---');
    // Optional loupe over the fixed print (Req 5.5).
    await click(212, 492, 'Loupe station over the fixed P1 print');
    await waitForState(() => window.__LOUPE_OPEN__ === true);
    assert(await page.evaluate(() => window.__LOUPE_OPEN__ === true), 'Loupe: magnified cuff view opens');
    await sc('08a_loupe_cuff');
    await clickCanvasText('loupeClose');
    await waitForState(() => window.__LOUPE_OPEN__ === false);
    assert(await page.evaluate(() => window.__LOUPE_OPEN__ === false), 'Loupe: cuff view closes');
    await page.mouse.move(0, 0);
    await sc('07a_contact_sheet_idle');
    const contact = await pt(...CONTACT_SHEET);
    await page.mouse.move(contact.x, contact.y);
    await sc('07b_contact_sheet_hover');
    await click(...CONTACT_SHEET, 'Contact sheet');
    await waitForState(() => window.__LOUPE_OPEN__ === true);
    assert(await page.evaluate(() => window.__LOUPE_OPEN__ === true), 'Contact sheet: loupe view of frame 14A opens');
    await sc('08_contact_sheet_loupe');
    await clickCanvasText('loupeClose', label('Next negative'));

    const widerFound = await waitForClue('clue_frame_wider', 2000);
    assert(widerFound, 'Contact sheet: clue_frame_wider found');
    state = await getState();
    if (state) {
      assert(state.boardPins.includes('clue_frame_wider'), 'Contact sheet: frame_wider pinned to board');
    }

    // ----------------------------------------------------------------
    // 7. P2: wait for step, expose with dodge
    // ----------------------------------------------------------------
    log('\n--- 7. P2 dodge puzzle ---');
    const p2Started = await waitForStep('p2_dodge', 8000);
    assert(p2Started, 'Step advanced to p2_dodge after contact sheet clue');
    assert(!(await getState()).beaconsOn && (await getState()).noteBody === null,
      'P2 begins with the exposable negative and no unsolicited guide or highlight');
    await sc('09_p2_start');
    await requestHints('p2',
      LANG === 'zh' ? '只遮窗户。' : 'Shade just the window.',
      LANG === 'zh' ? '压纸框上的圆环标出遮光位置。' : 'The ring on the easel marks where to shade.',
      LANG === 'zh' ? '灯灭前松开圆片。' : 'Release before lights out.');

    if (!DRAIN) {
      await expose('Expose P2 with no shade');
      await acknowledge('Switch on lamp');
      await waitForDevelopment(18);
      await liftAndFix('Fully develop the unshaded exposure', true);
      await sc('p2_unshaded_fixed');
      state = await getState();
      assert(!state.cluesFound.includes('clue_cracked_watch')
        && state.noteBody?.includes(LANG === 'zh' ? '窗户印黑了' : 'Black window'),
      'Fully developing the unshaded paper leaves a dark window and no evidence');
    }
    await expose('Expose P2');
    await canvasText('guideAction', label('Switch on lamp'));
    await sc('10_p2_exposing');
    await acknowledge('Switch on lamp');
    // Shade the target for about 62.5% of the 12-second exposure.
    await hold(265 + 420 * dodgeTarget.x, 82 + 280 * dodgeTarget.y, 7500, 'Dodge disc on window');
    await sc('10a_p2_live_shade');
    await waitForDevelopment(2);
    await sc('11_p2_developing');

    const cov = (await getState()).sheetDodgeCoverage;
    assert(cov !== null && cov >= 0.35 && cov <= 0.80,
      `P2: dodge coverage ${cov !== null ? (cov * 100).toFixed(0) + '%' : 'null'} in [35%, 80%]`);
    await waitForDevelopment(16);
    await sc('12_p2_in_peak');
    await liftAndFix('Transfer P2', true);
    await sc('13_p2_success');

    const watchFound = await waitForClue('clue_cracked_watch', 3000);
    assert(watchFound, 'P2: clue_cracked_watch found (reflection visible)');
    state = await getState();
    if (state) {
      assert(state.boardPins.includes('clue_cracked_watch'), 'P2: watch clue pinned');
    }

    // ----------------------------------------------------------------
    // 8. P3: overlay alignment
    // ----------------------------------------------------------------
    log('\n--- 8. P3 overlay alignment ---');
    await acknowledge('Next negative');
    const p3Started = await waitForStep('p3_overlay', 8000);
    assert(p3Started, 'Step advanced to p3_overlay');
    await sc('14_p3_carrier');
    await requestHints('p3',
      LANG === 'zh' ? '对齐四角的缺口。' : 'Line up all four notches.',
      LANG === 'zh' ? '拖动底片，让发亮的缺口重合。' : 'Drag until the glowing notches meet.',
      LANG === 'zh' ? '找4号座位的名牌。' : 'Find the name at seat 4.');
    await click(...EVIDENCE_PIN, 'Try the board before the negatives align');
    assert(!(await getState()).boardPins.includes('clue_name_mara'), 'The evidence cannot be pinned before alignment');

    state = await getState();
    if (state) {
      assert(!state.overlayAligned, 'P3: overlay starts misaligned (offset by 64px)');
    }

    // The upper negative starts 64px right of the carrier center (475, 227).
    await drag(539, 227, 515, 227, 8, 'Overlay partial drag (still misaligned)');
    await sc('14b_p3_misaligned_doubling');
    assert((await getState()).overlayAligned === false, 'P3: a half-way drag does not snap');
    await drag(515, 227, 475, 227, 12, 'Overlay alignment drag');
    await waitForState(() => window.__DARKROOM_STATE__?.overlayAligned === true);

    await sc('15_p3_aligned');

    state = await getState();
    assert(state?.overlayAligned === true, 'P3: overlay aligned after drag');
    assert(state?.noteBody === null && !(await visibleText()).some(text => text.includes('Mara')),
      'The player reads the aligned negatives before Mara appears on the board');
    await drag(155, 320, ...EVIDENCE_PIN, 8, 'Drag and release over the evidence pin');
    assert(!(await getState()).boardPins.includes('clue_name_mara'), 'Releasing a drag over the pin does not submit it');
    await click(...EVIDENCE_PIN, 'Press the physical pushpin on the board');
    const maraFound = await waitForClue('clue_name_mara');
    await canvasText('guideAction', label('Next negative'));
    await sc('16_p3_pinned');
    assert(maraFound, 'P3: clue_name_mara found (Seat 4 = Mara)');
    state = await getState();
    if (state) {
      assert(state.boardPins.includes('clue_name_mara'), 'P3: Mara clue pinned to board');
    }

    // ----------------------------------------------------------------
    // 9. P4: wrong crop → free reprint, then drag wide
    // ----------------------------------------------------------------
    log('\n--- 9. P4 climax (wrong crop → free reprint → wide crop) ---');
    await acknowledge('Next negative');
    const p4Started = await waitForStep('p4_reprint', 8000);
    assert(p4Started, 'Step advanced to p4_reprint');
    await sc('17_p4_tape_dropped');
    await canvasText(null, cropWidth[LANG](78));
    await switchLanguage(otherLanguage);
    const switchedCropNote = await canvasText(null, cropWidth[otherLanguage](78));
    const switchedTab = await canvasText(null, '◀ ▶');
    assert(switchedCropNote.w > switchedCropNote.h && Math.abs(switchedTab.x + switchedTab.w / 2 - 593) < 1,
      'Crop switch keeps the note horizontal and the right tab at 78%');
    await sc('17b_p4_crop_switched');
    await switchLanguage(LANG);
    await requestHints('p4',
      LANG === 'zh' ? '把右边框也印进去。' : 'Print the right border too.',
      LANG === 'zh' ? '参考线标出底片边缘。' : 'The guide line marks the film edge.',
      LANG === 'zh' ? '右拖，露出她和14A。' : 'Widen to show her and 14A.');

    state = await getState();
    if (state) {
      assert(!state.freeReprintAvailable, 'P4 start: no free reprint yet');
    }

    const chemistryBeforeP4 = (await getState()).chemistry;
    await expose('Expose P4 (narrow crop, wrong)');
    await waitForDevelopment(16);
    assert((await getState()).sheetCropW === 0.78, 'P4: first sheet uses the narrow crop');
    await sc('18_p4_narrow_in_peak');
    await liftAndFix('Transfer P4 (narrow crop)', true);
    await sc('19_p4_narrow_result');

    state = await getState();
    assert(!state.cluesFound.includes('clue_full_print'), 'P4 narrow: clue_full_print NOT found (crop excludes Mara)');
    assert(state.freeReprintAvailable, 'P4 narrow: free reprint now available');
    await click(...PRINT_FACE, 'Try to inspect the incomplete print');
    assert(await getEndingPhase() === null, 'An incomplete print cannot trigger the ending');

    assert(state.noteBody?.includes(LANG === 'zh' ? '重印不消耗药液' : 'Reprinting costs no chemistry'),
      'P4 retry shows that reprinting uses no chemistry');

    const tab = await canvasText(null, '◀ ▶');
    const tabY = tab.y + tab.h / 2;
    await drag(tab.x + tab.w / 2, tabY, 690, tabY, 25, 'Visible crop tab → full width');
    await canvasText(null, cropWidth[LANG](100));
    await sc('20_p4_wide_crop_set');
    await expose('Expose P4 (wide crop, correct)');
    await waitForDevelopment(16);
    state = await getState();
    assert(state.sheetCropW === 1, 'P4: reprint uses full width');
    assert(state.chemistry === chemistryBeforeP4, 'P4: failed print and reprint did not consume chemistry');
    await sc('21_p4_wide_in_peak');
    await liftAndFix('Transfer P4 (wide crop)', true);
    await sc('22_p4_wide_result');

    const fullFound = await waitForClue('clue_full_print', 3000);
    assert(fullFound, 'P4 wide: clue_full_print found (Mara included, 14A edge code)');
    state = await getState();
    if (state) {
      assert(state.boardPins.length >= 5, `P4: at least 5 clues pinned (got ${state.boardPins.length})`);
    }

    // ----------------------------------------------------------------
    // 10. Ending scene
    // ----------------------------------------------------------------
    log('\n--- 10. Ending scene ---');
    await page.setViewportSize({ width: width + 160, height: height + 90 });
    await page.waitForTimeout(200);
    await click(...PRINT_CORNER, 'Flip the final fixed print after resizing');
    await waitForState(() => !!window.__DARKROOM_STATE__?.printBack);
    await click(...PRINT_FACE, 'Try to inspect the back of the final print');
    assert(await getEndingPhase() === null, 'Inspect is inactive while the print is face down');
    await page.keyboard.press('f');
    await waitForState(() => window.__DARKROOM_STATE__?.printBack === null);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    const front = await pt(...PRINT_FACE);
    await page.mouse.move(front.x, front.y);
    await sc('22a_full_print_hover');
    await click(...PRINT_FACE, 'Look closer at the full print');
    assert(await waitForEndingPhase('watch'), 'Ending: phase is "watch" (loupe moves to Mara’s wrist)');
    await click(...ENDING_CORNER, 'Try the ending corner before the comparison completes');
    assert(await getEndingPhase() === 'watch', 'Ending cannot be skipped by an early corner click');
    await sc('23_ending_watch');

    await waitForEndingPrompt('flip');
    assert(!(await visibleText()).some(text => /The cracks match|裂纹一模一样/.test(text)),
      'The two watches are compared visually');
    await sc('24_ending_crack_comparison');
    await click(...ENDING_CORNER, 'Flip the ending print by its folded corner');
    assert(await waitForEndingPhase('flip'), 'Ending: phase changed to flip');
    await canvasText('signature', 'Mara');
    await sc('25_ending_signature_revealing');
    await waitForEndingPrompt('door');
    await sc('26_ending_signature_complete');
    await clickCanvasText('door');
    await waitForState(() => window.__ENDING_PROMPT__ === null);
    assert(await getEndingPhase() === 'door', 'Ending: door opens after the prompt is clicked');
    await sc('27_ending_door');

    if (DRAIN) {
      const fin = await getState();
      assert(fin && fin.chemistry === 0 && fin.reserveRevealed, 'Drain run: finished the whole game on the reserve with chemistry at 0');
    }

    assert(await waitForEndingPhase('credits'), 'Ending: phase is credits');
    await waitForEndingPrompt('restart');
    await sc('28_ending_credits');

    log('\n--- 11. Restart ---');
    await clickCanvasText('restart', LANG === 'zh' ? '重新冲印' : 'PRINT AGAIN');
    await waitForStep('opening');
    await waitForPracticeCue(practicePickup[LANG]);
    await sc('29_restart_darkroom');
    const freshState = await getState();
    if (freshState) {
      assert(freshState.step === 'opening', 'After restart: step is opening (fresh state)');
      assert(freshState.cluesFound.length === 0, 'After restart: no clues found (state reset)');
      assert(freshState.boardPins.length === 0, 'After restart: board is empty');
      assert(freshState.chemistry === 10, `After restart: chemistry reset to 10 (got ${freshState.chemistry})`);
      assert(!freshState.overlayAligned, 'After restart: overlay not aligned (fresh)');
      assert(freshState.sheetState === 'developing' && freshState.sheetLocation === 'dev', 'After restart: a fresh practice sheet waits in developer');
    }
    // Repeat the actual opening interactions to verify the fresh scene can progress.
    assert(freshState.watchElapsed < 5, 'After restart: the watch started fresh');
    await tabTo(LANG === 'zh' ? '用夹子夹起相纸。' : 'Lift the sheet with tongs.');
    await page.keyboard.press('Enter');
    await where('tongs');
    await sc('opening_keyboard_pickup');
    await tabTo(LANG === 'zh' ? '放入停显盘' : 'Place in stop bath');
    await page.keyboard.press('Space');
    await where('stop');
    await page.keyboard.press('Enter');
    await where('tongs');
    await tabTo(LANG === 'zh' ? '放入定影盘' : 'Place in fixer');
    await page.keyboard.press('Enter');
    await waitForFixed();
    await page.keyboard.press('Enter');
    await waitForStep('p1_develop');
    assert(true, 'After restart: Tab, Enter, and Space can pick up, place, and inspect the practice sheet');
    assert((await getState()).step === 'p1_develop', 'After restart: second run reaches p1_develop');

    // ----------------------------------------------------------------
    // 12. Console error check
    // ----------------------------------------------------------------
    log('\n--- 12. Error check ---');
    assert(errors.length === 0, `No console errors (found ${errors.length})`);
    if (errors.length > 0) errors.forEach(e => log(`    error: ${e}`));

  } catch (error) {
    assert(false, error.message);
    await sc('failed').catch(() => {});
  } finally {
    await browser.close();
  }

  // ----------------------------------------------------------------
  // Summary
  // ----------------------------------------------------------------
  log('\n========================================');
  log(`PASSED: ${passed.length}  FAILED: ${failed.length}`);
  if (firstFail) log(`First failure: ${firstFail}`);
  log('========================================\n');
  passed.forEach(p => log(`  ✓ ${p}`));
  if (failed.length > 0) {
    log('\nFailed:');
    failed.forEach(f => log(`  ✗ ${f}`));
  }

  const results = {
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    bundle,
    drain: DRAIN,
    hints: HINTS,
    language: LANG,
    viewport: { width, height },
    passed: passed.length,
    failed: failed.length,
    passedList: passed,
    failedList: failed,
    firstFail,
    screenshotDir: SHOT_DIR,
  };
  writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
  log(`\nElapsed: ${(results.durationMs / 1000).toFixed(1)}s`);
  log(`Results: ${RESULTS_FILE}`);
  log(`Screenshots: ${SHOT_DIR}/`);

  if (failed.length > 0) process.exitCode = 1;
}

main().catch(err => {
  console.error('ACCEPTANCE TEST FATAL:', err.message);
  if (err.stack) console.error(err.stack.split('\n').slice(0,5).join('\n'));
  process.exitCode = 1;
});
