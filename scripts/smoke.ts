/**
 * smoke.ts — Req 17.5
 * Production build → in-process Vite preview → headless Chromium boot check.
 *
 * Uses the Vite JavaScript API (vite.preview) instead of spawning a child
 * process, so:
 *   - The server is ready as soon as the promise resolves (no sleep).
 *   - Port allocation is dynamic: strictPort=false lets Vite pick any free
 *     port on 127.0.0.1, and we read the actual URL from resolvedUrls.
 *   - server.close() is called in a finally block, guaranteeing cleanup on
 *     both success and failure.
 *   - Port 4176 is never used, keeping it available for the owner's preview.
 *
 * Failure diagnostics printed:
 *   - Any console error or page-error text from Chromium.
 *   - Whether __DARKROOM_READY__ timed out (title scene did not load).
 *   - Whether any asset URL returned a non-2xx status.
 */
import { execSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium, type Browser } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

// ----------------------------------------------------------------
// 1. Production build
// ----------------------------------------------------------------
console.log('[smoke] Building production bundle…');
execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });

// ----------------------------------------------------------------
// 2. Start in-process Vite preview
//    strictPort=false → Vite finds the next free port automatically.
//    The await resolves only once the HTTP server is listening.
// ----------------------------------------------------------------
console.log('[smoke] Starting preview server…');
const previewServer = await preview({
  root: ROOT,
  base: '/the-last-darkroom/',
  preview: {
    host: '127.0.0.1',
    port: 4179,       // starting hint; Vite bumps it if taken
    strictPort: false,
  },
  logLevel: 'warn',  // suppress the URL banner; we print it ourselves
});

// resolvedUrls is populated once the server is bound.
const url = previewServer.resolvedUrls?.local?.[0];
if (!url) {
  await previewServer.close();
  console.error('[smoke] FAIL: Could not determine preview server URL');
  process.exit(1);
}

// Append the base path if it isn't already there.
const gameUrl = url.endsWith('/the-last-darkroom/')
  ? url
  : url.replace(/\/$/, '') + '/the-last-darkroom/';

console.log(`[smoke] Preview listening at ${gameUrl}`);

// ----------------------------------------------------------------
// 3. Headless Chromium boot check
// ----------------------------------------------------------------
const consoleErrors: string[] = [];
const failedRequests: string[] = [];
let browser: Browser | undefined;

try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('response', (resp) => {
    // Flag any non-2xx/3xx responses to game assets served under our base.
    if (!resp.ok() && resp.url().includes('/the-last-darkroom/')) {
      failedRequests.push(`${resp.status()} ${resp.url()}`);
    }
  });

  await page.goto(gameUrl, { waitUntil: 'networkidle', timeout: 30_000 });

  // Verify the production base path is correctly applied (Req 17.1)
  const finalUrl = page.url();
  if (!finalUrl.includes('/the-last-darkroom/')) {
    consoleErrors.push(`Base path check failed: final URL was ${finalUrl}`);
  }

  // Wait for readiness flag set by TitleScene (Req 17.5)
  const ready = await page
    .waitForFunction(
      () =>
        (window as typeof window & { __DARKROOM_READY__?: boolean })
          .__DARKROOM_READY__ === true,
      undefined,
      { timeout: 15_000 },
    )
    .then(() => true)
    .catch((error) => {
      console.error('[smoke] TitleScene readiness check failed:', error);
      return false;
    });

  // ----------------------------------------------------------------
  // 4. Report
  // ----------------------------------------------------------------
  let exitCode = 0;

  if (!ready) {
    console.error('[smoke] FAIL: __DARKROOM_READY__ never became true (title scene did not load within 15 s)');
    exitCode = 1;
  }
  if (consoleErrors.length > 0) {
    console.error('[smoke] FAIL: console / page errors detected:');
    consoleErrors.forEach((e) => console.error('  •', e));
    exitCode = 1;
  }
  if (failedRequests.length > 0) {
    console.error('[smoke] FAIL: asset requests returned non-2xx:');
    failedRequests.forEach((r) => console.error('  •', r));
    exitCode = 1;
  }

  if (exitCode === 0) {
    console.log('[smoke] PASS: game loaded with no console errors.');
  }

  process.exitCode = exitCode;
} finally {
  // Always close the preview server — both on success and failure.
  try {
    await browser?.close();
  } finally {
    await previewServer.close();
    console.log('[smoke] Preview server closed.');
  }
}
