import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { circleOverlapArea, coveredFraction } from '../../src/systems/dodgeGeometry';

describe('dodgeGeometry (Req 6.2)', () => {
  it('disjoint circles do not overlap', () => {
    expect(circleOverlapArea({ x: 0, y: 0, r: 1 }, { x: 5, y: 0, r: 1 })).toBe(0);
  });
  it('a disc that contains the region covers all of it', () => {
    expect(coveredFraction({ x: 0.1, y: 0.1, r: 0.2 }, { x: 0.1, y: 0.1, r: 0.12 })).toBeCloseTo(1, 10);
  });
  it('two equal circles offset by one radius overlap by ≈ 39 %', () => {
    expect(coveredFraction({ x: 1, y: 0, r: 1 }, { x: 0, y: 0, r: 1 })).toBeCloseTo(0.3910, 3);
  });
  it('coverage stays in [0, 1] and is symmetric in position', () => {
    fc.assert(fc.property(
      fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }),
      fc.double({ min: 0.05, max: 0.5, noNaN: true }), fc.double({ min: 0.05, max: 0.5, noNaN: true }),
      (x, y, r1, r2) => {
        const f = coveredFraction({ x, y, r: r1 }, { x: 0, y: 0, r: r2 });
        const g = coveredFraction({ x: -x, y: -y, r: r1 }, { x: 0, y: 0, r: r2 });
        return f >= -1e-9 && f <= 1 + 1e-9 && Math.abs(f - g) < 1e-9;
      }));
  });
});
