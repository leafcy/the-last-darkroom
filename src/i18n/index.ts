/**
 * Language layer. English is the default on first launch; Simplified Chinese is optional. The last choice is
 * remembered in localStorage; when storage is unavailable (private mode, blocked cookies) the choice still
 * works for the session and nothing throws. No Phaser imports, so it can be unit-tested.
 */
import { EN } from './en';
import { ZH } from './zh';

export type Lang = 'en' | 'zh';
export const LANGS: readonly Lang[] = ['en', 'zh'] as const;
/** localStorage key for the remembered language. */
export const LANG_STORAGE_KEY = 'tld.lang';

type Params = Record<string, string | number>;
type Listener = (lang: Lang) => void;

const dicts: Record<Lang, Record<string, string>> = { en: EN, zh: ZH };
const listeners = new Set<Listener>();

function readStored(): Lang | null {
  try {
    const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(LANG_STORAGE_KEY);
    return v === 'zh' || v === 'en' ? v : null;
  } catch {
    return null; // storage blocked: fall back to the default
  }
}

let current: Lang = readStored() ?? 'en';

function applyDocument(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current === 'zh' ? 'zh-Hans' : 'en';
  document.title = t('title.name');
}

export const getLang = (): Lang => current;

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_STORAGE_KEY, next);
  } catch {
    /* storage unavailable: the choice lives for this session only */
  }
  applyDocument();
  for (const fn of [...listeners]) fn(next);
}

export function onLangChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Translate `key`, filling `{name}` placeholders. Falls back to English, then to the key itself. */
export function t(key: string, params?: Params): string {
  const raw = dicts[current][key] ?? dicts.en[key] ?? key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/**
 * Text that lives in the validated JSON data (story.json, hints.json) stays English there; Chinese comes from the
 * dictionary under `data.<path>`. `en` is the JSON value, so the data stays the single source for English.
 */
export function td(path: string, en: string): string {
  return current === 'zh' ? (ZH[`data.${path}`] ?? en) : en;
}

/** Test seam: re-read storage (used after a test stubs localStorage). */
export function reloadLangFromStorage(): Lang {
  current = readStored() ?? 'en';
  applyDocument();
  return current;
}

applyDocument();
