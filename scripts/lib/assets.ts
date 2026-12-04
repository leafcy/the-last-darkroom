/**
 * Asset rules, Req 17.2, 17.6 and tech.md "Assets". Pure over a directory so tests can point it
 * at a fixture. Limits come from src/config/tuning.ts; the base path from vite.config.ts.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import {
  AMBIENT_MAX_KB, MAX_BUNDLE_MB, PHOTO_LAYER_H, PHOTO_LAYER_MAX_KB, PHOTO_LAYER_W,
  ROOM_BG_H, ROOM_BG_MAX_KB, ROOM_BG_W, SFX_MAX_KB,
} from '../../src/config/tuning';

const SNAKE = /^[a-z0-9]+(_[a-z0-9]+)*$/;
const FONT_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LICENCE_EXT = new Set(['.md', '.txt']);

export interface AssetRule {
  dir: string;
  prefixes: string[];
  /** Exact base names allowed without a prefix (e.g. crack.svg). */
  names?: string[];
  exts: string[];
}

export const RULES: AssetRule[] = [
  { dir: 'plates', prefixes: ['plate_'], exts: ['.webp'] },
  { dir: 'figures', prefixes: ['fig_', 'refl_'], exts: ['.webp'] },
  { dir: 'props', prefixes: ['prop_'], names: ['crack'], exts: ['.webp', '.svg'] },
  { dir: 'room', prefixes: ['room_', 'st_'], exts: ['.webp'] },
  { dir: 'fonts', prefixes: [], exts: ['.woff2'] },
  { dir: 'audio', prefixes: ['amb_', 'sfx_'], exts: ['.ogg', '.mp3'] },
];

export interface WebpInfo { width: number; height: number; alpha: boolean; }

/** Read dimensions and alpha flag from a WebP header (VP8X, VP8L or VP8). null if not WebP. */
export function webpInfo(b: Buffer): WebpInfo | null {
  if (b.length < 30 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const fourcc = b.toString('ascii', 12, 16);
  if (fourcc === 'VP8X') {
    return { alpha: (b[20] & 0x10) !== 0, width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  }
  if (fourcc === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff), alpha: ((bits >> 28) & 1) === 1 };
  }
  if (fourcc === 'VP8 ') {
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, alpha: false };
  }
  return null;
}

export interface ManifestEntry { key: string; kind: 'image' | 'audio' | 'font' | 'svg'; urls: string[]; }

export interface AssetReport {
  errors: string[];
  /** Referenced by frame JSON but not on disk yet (manual art handoff). */
  pending: string[];
  manifest: ManifestEntry[];
  totalBytes: number;
}

export interface CheckOptions {
  root: string;
  /** Vite base path, e.g. "/the-last-darkroom/". */
  base: string;
  /** Image keys the frame JSON needs; missing ones are reported as pending. */
  referencedKeys?: string[];
}

const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;

export function checkAssets(opts: CheckOptions): AssetReport {
  const assets = join(opts.root, 'public/assets');
  const errors: string[] = [];
  const entries = new Map<string, ManifestEntry>();
  let totalBytes = 0;

  const provenance = ['docs/ASSETS.md', 'public/assets/CREDITS.md']
    .map((f) => (existsSync(join(opts.root, f)) ? readFileSync(join(opts.root, f), 'utf8') : ''))
    .join('\n');

  if (existsSync(assets)) {
    for (const name of readdirSync(assets)) {
      const full = join(assets, name);
      if (statSync(full).isDirectory() && !RULES.some((r) => r.dir === name)) {
        errors.push(`public/assets/${name}/: unknown asset folder (expected ${RULES.map((r) => r.dir).join(', ')})`);
      }
    }
  }

  for (const rule of RULES) {
    const dir = join(assets, rule.dir);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).sort()) {
      const rel = `public/assets/${rule.dir}/${file}`;
      const ext = extname(file).toLowerCase();
      if (LICENCE_EXT.has(ext)) continue; // licence files sit next to fonts/audio
      const key = file.slice(0, file.length - ext.length);
      const bytes = statSync(join(dir, file)).size;
      totalBytes += bytes;

      if (!rule.exts.includes(ext)) { errors.push(`${rel}: extension "${ext}" not allowed here (expected ${rule.exts.join(', ')})`); continue; }
      if (rule.dir === 'fonts') {
        if (!FONT_NAME.test(key)) errors.push(`${rel}: font file names must be lowercase kebab-case`);
      } else {
        const okPrefix = rule.prefixes.some((p) => key.startsWith(p)) || (rule.names ?? []).includes(key);
        if (!SNAKE.test(key)) errors.push(`${rel}: name must be lowercase snake_case`);
        if (!okPrefix) errors.push(`${rel}: expected a prefix of [${rule.prefixes.join(', ')}]${rule.names ? ` or name [${rule.names.join(', ')}]` : ''}`);
      }

      // Size and format limits (tech.md "Assets").
      const photoLayer = (rule.dir === 'plates' || rule.dir === 'figures' || (rule.dir === 'props' && ext === '.webp'));
      if (photoLayer) {
        if (bytes > PHOTO_LAYER_MAX_KB * 1024) errors.push(`${rel}: ${kb(bytes)} exceeds the ${PHOTO_LAYER_MAX_KB} KB photo layer limit`);
        const info = webpInfo(readFileSync(join(dir, file)));
        if (!info) errors.push(`${rel}: not a readable WebP`);
        else {
          if (info.width !== PHOTO_LAYER_W || info.height !== PHOTO_LAYER_H) errors.push(`${rel}: ${info.width}×${info.height}, photo layers must be ${PHOTO_LAYER_W}×${PHOTO_LAYER_H}`);
          if (rule.dir !== 'plates' && !info.alpha) errors.push(`${rel}: figure/prop layers need an alpha channel`);
        }
      }
      if (rule.dir === 'room' && key.startsWith('room_')) {
        if (bytes > ROOM_BG_MAX_KB * 1024) errors.push(`${rel}: ${kb(bytes)} exceeds the ${ROOM_BG_MAX_KB} KB room background limit`);
        const info = webpInfo(readFileSync(join(dir, file)));
        if (!info) errors.push(`${rel}: not a readable WebP`);
        else if (info.width !== ROOM_BG_W || info.height !== ROOM_BG_H) errors.push(`${rel}: ${info.width}×${info.height}, room background must be ${ROOM_BG_W}×${ROOM_BG_H}`);
      }
      if (rule.dir === 'audio') {
        const cap = key.startsWith('amb_') ? AMBIENT_MAX_KB : SFX_MAX_KB;
        if (bytes > cap * 1024) errors.push(`${rel}: ${kb(bytes)} exceeds the ${cap} KB ${key.startsWith('amb_') ? 'ambient' : 'SFX'} limit`);
      }

      if (!provenance.includes(file) && !provenance.includes(key)) {
        errors.push(`${rel}: no entry in docs/ASSETS.md or public/assets/CREDITS.md (source and licence are required)`);
      }

      const kind: ManifestEntry['kind'] = rule.dir === 'audio' ? 'audio' : rule.dir === 'fonts' ? 'font' : ext === '.svg' ? 'svg' : 'image';
      const id = `${rule.dir}/${key}`;
      const e = entries.get(id) ?? { key, kind, urls: [] };
      e.urls.push(`${opts.base}assets/${rule.dir}/${file}`);
      entries.set(id, e);
    }
  }

  // Audio ships as OGG + MP3 (tech.md): both must exist for every key.
  for (const [id, e] of entries) {
    if (e.kind !== 'audio') continue;
    for (const ext of ['.ogg', '.mp3']) {
      if (!e.urls.some((u) => u.endsWith(ext))) errors.push(`public/assets/${id}${ext}: missing (audio ships as OGG + MP3)`);
    }
  }
  if (totalBytes > MAX_BUNDLE_MB * 1024 * 1024) errors.push(`assets total ${kb(totalBytes)} exceeds MAX_BUNDLE_MB (${MAX_BUNDLE_MB} MB)`);

  const have = new Set([...entries.values()].map((e) => e.key));
  const pending = [...new Set(opts.referencedKeys ?? [])].filter((k) => !have.has(k)).sort();

  const manifest = [...entries.values()].sort((a, b) => a.key.localeCompare(b.key));
  return { errors, pending, manifest, totalBytes };
}
