/**
 * check-puzzles.ts — Req 3.3, 16.1, 16.2
 * Reads every JSON file under src/data/ from disk, validates it against its schema, applies
 * the cross-field rules and simulates worst-case solvability with the real game systems
 * (src/data/validate.ts). Tuning thresholds come from src/config/tuning.ts: nothing is
 * duplicated here. Exit 1 with `file at /json/pointer: message` lines on any failure.
 *
 * Each run is appended to test-results/check-puzzles-runs.log (gitignored) with the hook payload
 * Kiro passes on STDIN, so a hook-triggered run can be told apart from a manual one.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatIssues, validateRawData } from '../src/data/validate';
import { loadRawData } from './lib/loadRaw';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Hook payload on STDIN (if any), without blocking a manual run. */
async function readHookPayload(): Promise<string> {
  if (process.stdin.isTTY) return '';
  return new Promise((done) => {
    let buf = '';
    const timer = setTimeout(() => done(buf), 150);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { buf += c; });
    process.stdin.on('end', () => { clearTimeout(timer); done(buf); });
    process.stdin.on('error', () => { clearTimeout(timer); done(buf); });
  });
}

const payload = (await readHookPayload()).replace(/\s+/g, ' ').slice(0, 400);
const { raw, parseErrors } = loadRawData(ROOT);
const issues = validateRawData(raw);
const failed = parseErrors.length > 0 || issues.length > 0;

try {
  mkdirSync(join(ROOT, 'test-results'), { recursive: true });
  appendFileSync(join(ROOT, 'test-results/check-puzzles-runs.log'),
    `${new Date().toISOString()} ${failed ? 'FAIL' : 'PASS'} stdin=${payload ? JSON.stringify(payload) : '(none)'}\n`);
} catch { /* tracing must never break the check */ }

if (failed) {
  console.error('[check-puzzles] FAILED');
  if (parseErrors.length) console.error(parseErrors.join('\n'));
  if (issues.length) console.error(formatIssues(issues));
  console.error(`[check-puzzles] ${parseErrors.length + issues.length} error(s).`);
  process.exit(1);
}
console.log(`[check-puzzles] All checks passed (${Object.keys(raw).length} data files, schemas + cross-field rules + worst-case solvability).`);
