/**
 * with-preview.ts — serve the production build (`dist/`, run `npm run build` first) on a free local port,
 * run a command with DARKROOM_URL set to it, then shut the server down.
 * Usage: tsx scripts/tools/with-preview.ts node tests/acceptance/darkroom-playthrough.cjs
 */
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) { console.error('usage: with-preview.ts <command> [args…]'); process.exit(2); }

const server = await preview({
  root: ROOT, base: '/the-last-darkroom/', logLevel: 'warn',
  preview: { host: '127.0.0.1', port: 4190, strictPort: false },
});
const url = server.resolvedUrls?.local?.[0];
if (!url) { await server.close(); console.error('no preview URL'); process.exit(1); }
const child = spawn(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, DARKROOM_URL: url } });
const code: number = await new Promise((r) => child.on('exit', (c) => r(c ?? 1)));
await server.close();
process.exit(code);
