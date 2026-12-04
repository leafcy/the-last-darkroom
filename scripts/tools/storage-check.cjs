/**
 * Language persistence checks (real browser):
 *  1. fresh profile -> English; pick 简体中文; close the whole browser; relaunch the same profile -> still 简体中文.
 *  2. storage blocked (localStorage access throws): game boots, selector still switches for the session, no errors,
 *     and a reload falls back to English without crashing.
 *   URL=... OUT=... node scripts/tools/storage-check.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const { mkdtempSync, mkdirSync, writeFileSync } = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');

const URL = process.env.URL || 'http://127.0.0.1:4190/the-last-darkroom/';
const OUT = process.env.OUT || '/tmp/tld-storage';
mkdirSync(OUT, { recursive: true });
const res = { passed: [], failed: [] };
const ok = (c, l) => { (c ? res.passed : res.failed).push(l); console.log(`${c ? '✓' : '✗ FAIL'} ${l}`); };

async function boot(page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DARKROOM_READY__ === true, null, { timeout: 20000 });
  await page.waitForTimeout(3300);
}
async function pick(page, name) {
  const t = (await page.evaluate(() => window.__TLD_TEXTS__())).find((x) => x.name === name);
  const b = await page.locator('canvas').boundingBox();
  await page.mouse.click(b.x + (t.x + t.w / 2) * b.width / 1280, b.y + (t.y + t.h / 2) * b.height / 720);
  await page.waitForTimeout(400);
}

(async () => {
  // 1. persistence across a full browser restart
  const dir = mkdtempSync(join(tmpdir(), 'tld-profile-'));
  let ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 720 } });
  let page = ctx.pages()[0] || await ctx.newPage();
  await boot(page);
  ok((await page.evaluate(() => window.__TLD_LANG__())) === 'en', 'fresh profile: English by default');
  await pick(page, 'langZh');
  ok((await page.evaluate(() => window.__TLD_LANG__())) === 'zh', 'picked 简体中文');
  await ctx.close();
  ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 720 } });
  page = ctx.pages()[0] || await ctx.newPage();
  await boot(page);
  ok((await page.evaluate(() => window.__TLD_LANG__())) === 'zh', 'after a full browser restart: still 简体中文');
  await page.screenshot({ path: join(OUT, 'restart_still_zh.png') });
  await pick(page, 'langEn');
  await ctx.close();
  ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 720 } });
  page = ctx.pages()[0] || await ctx.newPage();
  await boot(page);
  ok((await page.evaluate(() => window.__TLD_LANG__())) === 'en', 'switching back to English is remembered too');
  await ctx.close();

  // 2. storage unavailable
  const browser = await chromium.launch();
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx2.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
  });
  const p2 = await ctx2.newPage();
  const errors = [];
  p2.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p2.on('pageerror', (e) => errors.push(e.message));
  await boot(p2);
  ok((await p2.evaluate(() => window.__TLD_LANG__())) === 'en', 'storage blocked: boots in English');
  await pick(p2, 'langZh');
  ok((await p2.evaluate(() => window.__TLD_LANG__())) === 'zh', 'storage blocked: selector still switches for the session');
  await p2.screenshot({ path: join(OUT, 'storage_blocked_zh.png') });
  await p2.reload({ waitUntil: 'networkidle' });
  await p2.waitForFunction(() => window.__DARKROOM_READY__ === true, null, { timeout: 20000 });
  ok((await p2.evaluate(() => window.__TLD_LANG__())) === 'en', 'storage blocked: reload falls back to English without crashing');
  ok(errors.length === 0, `storage blocked: no console errors (${errors.length}) ${errors.join(' | ')}`);
  await browser.close();

  writeFileSync(join(OUT, 'storage_results.json'), JSON.stringify(res, null, 1));
  process.exit(res.failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
