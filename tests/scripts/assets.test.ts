/**
 * Asset checker: naming, size limits, dimensions, provenance, audio pairs, manifest. Req 17.2, 17.6
 * Runs against throw-away fixture trees; the repo's own assets are never touched.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkAssets, webpInfo } from '../../scripts/lib/assets';
import { AMBIENT_MAX_KB, PHOTO_LAYER_H, PHOTO_LAYER_MAX_KB, PHOTO_LAYER_W, ROOM_BG_H, ROOM_BG_W, SFX_MAX_KB } from '../../src/config/tuning';

const BASE = '/the-last-darkroom/';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

/** Minimal VP8X WebP header: enough for the dimension and alpha checks; padded to `bytes`. */
function webp(w: number, h: number, alpha: boolean, bytes = 64): Buffer {
  const b = Buffer.alloc(Math.max(bytes, 30));
  b.write('RIFF', 0, 'ascii'); b.writeUInt32LE(b.length - 8, 4); b.write('WEBP', 8, 'ascii');
  b.write('VP8X', 12, 'ascii'); b.writeUInt32LE(10, 16);
  b[20] = alpha ? 0x10 : 0;
  b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3);
  return b;
}

function fixture(files: Record<string, Buffer | string>, docs = ''): string {
  const root = mkdtempSync(join(tmpdir(), 'darkroom-assets-'));
  dirs.push(root);
  mkdirSync(join(root, 'docs'), { recursive: true });
  mkdirSync(join(root, 'public/assets'), { recursive: true });
  writeFileSync(join(root, 'docs/ASSETS.md'), docs);
  writeFileSync(join(root, 'public/assets/CREDITS.md'), '');
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, 'public/assets', rel);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}
const run = (root: string, referencedKeys?: string[]) => checkAssets({ root, base: BASE, referencedKeys });
const GOOD_DOCS = 'plate_clubroom.webp fig_mara_body.webp room_bg.webp amb_darkroom sfx_snap crack.svg caveat.woff2';

describe('webpInfo', () => {
  it('reads VP8X size and alpha', () => {
    expect(webpInfo(webp(1800, 1200, true))).toEqual({ width: 1800, height: 1200, alpha: true });
    expect(webpInfo(Buffer.from('not a webp at all, definitely not......'))).toBeNull();
  });
});

describe('checkAssets', () => {
  it('accepts a correct tree and builds a manifest with the vite base path', () => {
    const root = fixture({
      'plates/plate_clubroom.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false),
      'figures/fig_mara_body.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, true),
      'room/room_bg.webp': webp(ROOM_BG_W, ROOM_BG_H, false),
      'props/crack.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
      'audio/amb_darkroom.ogg': Buffer.alloc(1024), 'audio/amb_darkroom.mp3': Buffer.alloc(1024),
      'audio/sfx_snap.ogg': Buffer.alloc(1024), 'audio/sfx_snap.mp3': Buffer.alloc(1024),
      'fonts/caveat.woff2': Buffer.alloc(10),
    }, GOOD_DOCS);
    const r = run(root);
    expect(r.errors).toEqual([]);
    expect(r.manifest.map((m) => m.key)).toEqual(['amb_darkroom', 'caveat', 'crack', 'fig_mara_body', 'plate_clubroom', 'room_bg', 'sfx_snap']);
    const amb = r.manifest.find((m) => m.key === 'amb_darkroom')!;
    expect(amb.urls).toEqual([`${BASE}assets/audio/amb_darkroom.mp3`, `${BASE}assets/audio/amb_darkroom.ogg`].sort());
    expect(r.manifest.find((m) => m.key === 'plate_clubroom')!.urls).toEqual([`${BASE}assets/plates/plate_clubroom.webp`]);
  });

  it('flags bad prefixes, camelCase and wrong extensions', () => {
    const r = run(fixture({
      'plates/clubroom.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false),
      'figures/fig_MaraBody.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, true),
      'plates/plate_x.png': Buffer.alloc(8),
      'mystery/thing.webp': Buffer.alloc(8),
    }, 'clubroom.webp fig_MaraBody.webp'));
    const text = r.errors.join('\n');
    expect(text).toMatch(/plates\/clubroom\.webp: expected a prefix/);
    expect(text).toMatch(/fig_MaraBody\.webp: name must be lowercase snake_case/);
    expect(text).toMatch(/plate_x\.png: extension/);
    expect(text).toMatch(/mystery\/: unknown asset folder/);
  });

  it(`flags photo layers over ${PHOTO_LAYER_MAX_KB} KB, wrong dimensions and missing alpha`, () => {
    const r = run(fixture({
      'plates/plate_big.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false, PHOTO_LAYER_MAX_KB * 1024 + 1),
      'plates/plate_small.webp': webp(900, 600, false),
      'figures/fig_flat.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false),
    }, 'plate_big plate_small fig_flat'));
    const text = r.errors.join('\n');
    expect(text).toMatch(/plate_big\.webp: .* exceeds the 400 KB/);
    expect(text).toMatch(/plate_small\.webp: 900×600/);
    expect(text).toMatch(/fig_flat\.webp: figure\/prop layers need an alpha channel/);
  });

  it('enforces the room background size and byte limit', () => {
    const r = run(fixture({
      'room/room_bg.webp': webp(1920, 1080, false, 700 * 1024 + 1),
    }, 'room_bg'));
    expect(r.errors.join('\n')).toMatch(/room_bg\.webp: .* exceeds the 700 KB/);
    expect(r.errors.join('\n')).toMatch(/room_bg\.webp: 1920×1080/);
  });

  it('enforces audio caps and OGG + MP3 pairs', () => {
    const r = run(fixture({
      'audio/amb_big.ogg': Buffer.alloc(AMBIENT_MAX_KB * 1024 + 1), 'audio/amb_big.mp3': Buffer.alloc(10),
      'audio/sfx_big.ogg': Buffer.alloc(SFX_MAX_KB * 1024 + 1), 'audio/sfx_big.mp3': Buffer.alloc(10),
      'audio/sfx_lonely.ogg': Buffer.alloc(10),
    }, 'amb_big sfx_big sfx_lonely'));
    const text = r.errors.join('\n');
    expect(text).toMatch(/amb_big\.ogg: .* exceeds the 1536 KB ambient/);
    expect(text).toMatch(/sfx_big\.ogg: .* exceeds the 150 KB SFX/);
    expect(text).toMatch(/sfx_lonely\.mp3: missing/);
  });

  it('requires a provenance entry for every asset (no unlicensed files)', () => {
    const r = run(fixture({ 'plates/plate_clubroom.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false) }, ''));
    expect(r.errors.join('\n')).toMatch(/plate_clubroom\.webp: no entry in docs\/ASSETS\.md or public\/assets\/CREDITS\.md/);
  });

  it('reports referenced art that has not been delivered as pending, not as delivered', () => {
    const r = run(fixture({}), ['plate_clubroom', 'room_bg', 'plate_clubroom']);
    expect(r.errors).toEqual([]);
    expect(r.pending).toEqual(['plate_clubroom', 'room_bg']);
    expect(r.manifest).toEqual([]);
  });

  it('manifest output is deterministic', () => {
    const files = {
      'plates/plate_b.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false),
      'plates/plate_a.webp': webp(PHOTO_LAYER_W, PHOTO_LAYER_H, false),
    };
    const a = run(fixture(files, 'plate_a plate_b'));
    const b = run(fixture(files, 'plate_a plate_b'));
    expect(JSON.stringify(a.manifest)).toBe(JSON.stringify(b.manifest));
    expect(a.manifest.map((m) => m.key)).toEqual(['plate_a', 'plate_b']);
  });
});
