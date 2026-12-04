/**
 * Phaser glue: keep a Text object in sync with the current language. `fn` returns the text for the current
 * language; it runs now and again after every language change. When `maxW` is given the result is wrapped
 * with CJK-aware measuring (and the Phaser word wrap is left to the already wrapped lines).
 */
import type Phaser from 'phaser';
import { onLangChange } from './index';
import { wrapText } from './wrap';

export function fontShorthand(t: Phaser.GameObjects.Text): string {
  const st = t.style;
  return `${st.fontStyle ? st.fontStyle + ' ' : ''}${st.fontSize} ${st.fontFamily}`;
}

export function setWrapped(t: Phaser.GameObjects.Text, s: string, maxW?: number): void {
  t.setText(maxW ? wrapText(s, maxW, fontShorthand(t)) : s);
}

export function bindText(t: Phaser.GameObjects.Text, fn: () => string, maxW?: number): () => void {
  const apply = (): void => { if (t.active) setWrapped(t, fn(), maxW); };
  apply();
  const off = onLangChange(apply);
  t.once('destroy', off);
  return off;
}
