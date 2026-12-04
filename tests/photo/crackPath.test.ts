import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CRACK_VIEW_HALF, parseCrackSvg } from '../../src/photo/crackPath';

// Req 13.4: ONE crack path file feeds the UI watch, the photo watch and the ending.
describe('crack.svg', () => {
  const svg = readFileSync('public/assets/props/crack.svg', 'utf8');
  const lines = parseCrackSvg(svg);
  it('parses into polylines with at least two points each', () => {
    expect(lines.length).toBeGreaterThanOrEqual(1);
    for (const l of lines) expect(l.length).toBeGreaterThanOrEqual(2);
  });
  it('stays inside the viewBox so it fits any watch face', () => {
    for (const l of lines) for (const p of l) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(CRACK_VIEW_HALF);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(CRACK_VIEW_HALF);
    }
  });
  it('rejects unsupported path commands', () => {
    expect(() => parseCrackSvg('<svg><path d="M 0 0 C 1 1 2 2 3 3"/></svg>')).toThrow();
  });
});
