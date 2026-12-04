// Reads every hand-written data file under src/data/ so the checker validates exactly what ships.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { RawData } from '../../src/data/types';

/** Files in src/data/ that are generated or are schemas, so carry no hand-written data. */
const NON_DATA = new Set(['src/data/preload-manifest.json']);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Load all data files; a parse error becomes an issue naming the file. */
export function loadRawData(root: string): { raw: RawData; parseErrors: string[] } {
  const raw: RawData = {};
  const parseErrors: string[] = [];
  for (const full of walk(join(root, 'src/data'))) {
    const rel = relative(root, full).split('\\').join('/');
    if (!rel.endsWith('.json') || rel.startsWith('src/data/schema/') || NON_DATA.has(rel)) continue;
    try { raw[rel] = JSON.parse(readFileSync(full, 'utf8')); }
    catch (e) { parseErrors.push(`  ${rel}: cannot parse JSON: ${(e as Error).message}`); }
  }
  return { raw, parseErrors };
}

