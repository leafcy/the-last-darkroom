/**
 * check-assets.ts — Req 17.2, 17.6
 * Naming, size, format and provenance checks for public/assets, then regenerates
 * src/data/preload-manifest.json (generated: never edit by hand).
 * `--strict` also fails when frame JSON references art that is not on disk yet.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import viteConfig from '../vite.config';
import { GAME_DATA } from '../src/data';
import { checkAssets } from './lib/assets';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = join(ROOT, 'src/data/preload-manifest.json');
const strict = process.argv.includes('--strict');

/** Task 1.7 (manual) deliverables that no frame JSON references: the room background. */
const HANDOFF_KEYS = ['room_bg'];

const referencedKeys = HANDOFF_KEYS.concat(Object.values(GAME_DATA.frames)
  .flatMap((f) => f.layers)
  .flatMap((l) => (l.type === 'image' && l.key ? [l.key] : [])));

const report = checkAssets({ root: ROOT, base: viteConfig.base ?? '/', referencedKeys });

// Only rewrite when content changes, so the file is stable in git.
const next = JSON.stringify(report.manifest, null, 2) + '\n';
if (!existsSync(MANIFEST_PATH) || readFileSync(MANIFEST_PATH, 'utf8') !== next) writeFileSync(MANIFEST_PATH, next);
console.log(`[check-assets] Manifest: ${report.manifest.length} asset(s), ${(report.totalBytes / 1024).toFixed(1)} KB total.`);

if (report.pending.length > 0) {
  const msg = `${report.pending.length} art file(s) referenced by frame JSON are not delivered yet (manual handoff): ${report.pending.join(', ')}`;
  if (strict) report.errors.push(msg);
  else console.warn(`[check-assets] PENDING: ${msg}`);
}
if (report.errors.length > 0) {
  for (const e of report.errors) console.error(`[check-assets] ${e}`);
  console.error(`[check-assets] ${report.errors.length} error(s).`);
  process.exit(1);
}
