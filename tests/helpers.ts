import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root, for tests that read files from disk. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
