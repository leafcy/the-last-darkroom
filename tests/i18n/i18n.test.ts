import { afterEach, describe, expect, it, vi } from 'vitest';
import { EN } from '../../src/i18n/en';
import { ZH } from '../../src/i18n/zh';
import { GAME_DATA } from '../../src/data';
import { LANG_STORAGE_KEY, getLang, onLangChange, reloadLangFromStorage, setLang, t, td } from '../../src/i18n';

const placeholders = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();

function stubStorage(impl: Partial<Storage> | null): Record<string, string> {
  const store: Record<string, string> = {};
  const ls = impl ?? {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v; },
  };
  vi.stubGlobal('localStorage', ls);
  return store;
}

afterEach(() => { vi.unstubAllGlobals(); setLang('en'); });

describe('dictionaries', () => {
  it('every English key has a Chinese string with the same placeholders (and vice versa for UI keys)', () => {
    for (const [k, v] of Object.entries(EN)) {
      expect(ZH[k], `zh missing ${k}`).toBeTruthy();
      expect(placeholders(ZH[k]), `placeholders of ${k}`).toEqual(placeholders(v));
    }
    for (const k of Object.keys(ZH)) if (!k.startsWith('data.')) expect(EN[k], `en missing ${k}`).toBeTruthy();
  });

  it('every player-facing string in story.json and hints.json has a Chinese translation', () => {
    const story = GAME_DATA.story;
    for (const k of ['openingQuestion', 'reserveLabel', 'easelTapeNote', 'creditsLine', 'restartLabel', 'printedByLabel']) expect(ZH[`data.${k}`], k).toBeTruthy();
    for (const id of Object.keys(story.clueBoard)) expect(ZH[`data.clueBoard.${id}`], id).toBeTruthy();
    for (const [step, h] of Object.entries(GAME_DATA.hints)) {
      if (typeof h === 'string') continue;
      expect(ZH[`data.hints.${step}.t2`], `${step}.t2`).toBeTruthy();
      expect(ZH[`data.hints.${step}.t4`], `${step}.t4`).toBeTruthy();
    }
  });

  it('keeps names and frame IDs in the localized clues the player reads', () => {
    for (const dictionary of [EN, ZH]) {
      expect(dictionary['guide.contact']).toContain('14A');
    }
    expect(GAME_DATA.story.clueBoard.clue_name_mara).toContain('Mara');
    expect(GAME_DATA.story.clueBoard.clue_full_print).toContain('14A');
    expect(ZH['data.clueBoard.clue_name_mara']).toContain('Mara');
    expect(ZH['data.clueBoard.clue_full_print']).toContain('14A');
    expect(ZH['data.clueBoard.clue_frame_wider']).toContain('14A');
  });

  it('uses the standard darkroom terms', () => {
    expect(ZH['label.developer']).toContain('显影');
    expect(ZH['label.stop']).toContain('停显');
    expect(ZH['label.fixer']).toContain('定影');
    expect(ZH['label.enlarger']).toContain('放大机');
  });
});

describe('language state', () => {
  it('defaults to English, switches, interpolates and notifies', () => {
    setLang('en');
    expect(t('label.fixer')).toBe('Fixer');
    const seen: string[] = [];
    const off = onLangChange((l) => seen.push(l));
    setLang('zh');
    expect(getLang()).toBe('zh');
    expect(t('label.fixer')).toBe('定影盘');
    expect(t('status.p2.live', { pct: 62 })).toContain('62%');
    expect(td('clueBoard.clue_name_mara', 'Seat 4: Mara.')).toBe(ZH['data.clueBoard.clue_name_mara']);
    off();
    setLang('en');
    expect(seen).toEqual(['zh']); // unsubscribed before the switch back
    expect(td('clueBoard.clue_name_mara', 'Seat 4: Mara.')).toBe('Seat 4: Mara.');
  });

  it('falls back to English, then the key, for unknown entries', () => {
    setLang('zh');
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('remembers the last choice in localStorage', () => {
    const store = stubStorage(null);
    setLang('zh');
    expect(store[LANG_STORAGE_KEY]).toBe('zh');
    expect(reloadLangFromStorage()).toBe('zh');
    setLang('en');
    expect(store[LANG_STORAGE_KEY]).toBe('en');
  });

  it('ignores a corrupt stored value and defaults to English', () => {
    stubStorage({ getItem: () => 'klingon', setItem: () => undefined });
    expect(reloadLangFromStorage()).toBe('en');
  });

  it('survives unavailable storage: reads and writes that throw never break the switch', () => {
    stubStorage({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } });
    expect(reloadLangFromStorage()).toBe('en');
    expect(() => setLang('zh')).not.toThrow();
    expect(getLang()).toBe('zh');
    expect(t('label.loupe')).toBe('放大镜');
  });
});
