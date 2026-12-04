/**
 * Hint tiers in both languages: idle 47 s on puzzle 1 (tier 2 note), 92 s (tier 3 watch ticks), then fail four
 * prints (tier 4 note + safelight flicker). LANG=zh|en. Saves screenshots to OUT.
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdirSync } = require('fs');
const { join } = require('path');
const URL = process.env.URL || 'http://127.0.0.1:4190/the-last-darkroom/';
const OUT = process.env.OUT || '/tmp/tld-hints';
const LANG = process.env.LANG_PICK || 'zh';
mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((l) => { try { localStorage.setItem('tld.lang', l); } catch (e) { /* ignore */ } }, LANG);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const click = async (x, y) => { const b = await page.locator('canvas').boundingBox(); await page.mouse.click(b.x + x * b.width / 1280, b.y + y * b.height / 720); };
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true);
  await page.waitForTimeout(3300);
  await click(640, 450);
  await page.waitForFunction(() => window.__DARKROOM_STATE__?.watchElapsed > 0.1, null, { timeout: 25000 });
  await page.waitForTimeout(1500);
  await click(340, 551);
  await page.waitForFunction(() => window.__DARKROOM_STATE__?.step === 'p1_develop');
  await page.waitForTimeout(47000);
  console.log('tier', (await page.evaluate(() => window.__DARKROOM_STATE__.hintTier)));
  await page.screenshot({ path: join(OUT, `hint_tier2_${LANG}.png`) });
  await page.waitForTimeout(45000);
  console.log('tier', (await page.evaluate(() => window.__DARKROOM_STATE__.hintTier)));
  await page.screenshot({ path: join(OUT, `hint_tier3_${LANG}.png`) });
  for (let i = 0; i < 4; i++) {
    await click(775, 547); await page.waitForTimeout(2300); await click(340, 551); await page.waitForTimeout(5300);
  }
  console.log('tier', (await page.evaluate(() => window.__DARKROOM_STATE__.hintTier)));
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(OUT, `hint_tier4_${LANG}.png`) });
  console.log('errors', errs.length);
  await browser.close();
})();
