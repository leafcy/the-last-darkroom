import { describe, expect, it } from 'vitest';
import { EN } from '../../src/i18n/en';
import { ZH } from '../../src/i18n/zh';

const cues = ['develop', 'contact', 'dodge', 'overlay'];

describe('bench cues', () => {
  it('keeps short bilingual cues for the actions that need instructions', () => {
    for (const id of cues) {
      const key = `guide.${id}`;
      expect(EN[key], key).toBeTruthy();
      expect(ZH[key], key).toBeTruthy();
      expect(EN[key].length, key).toBeLessThanOrEqual(110);
      expect(ZH[key].length, key).toBeLessThanOrEqual(50);
    }
  });

  it('leaves the opening chairs, aligned name, and matching watch for the player to see', () => {
    for (const dictionary of [EN, ZH]) {
      for (const key of Object.keys(dictionary).filter((key) => key.startsWith('guide.'))) {
        expect(dictionary[key], key).not.toMatch(/Mara|empty chair|crack|空椅|裂纹/);
      }
      expect(dictionary['guide.open.a.body']).toBeUndefined();
      expect(dictionary['ending.sameCrack']).toBeUndefined();
    }
  });
});
