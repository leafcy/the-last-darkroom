// Req 6.2: analytic circle–circle overlap, used by the dodging disc. Pure maths, no Phaser.

export interface Disc { x: number; y: number; r: number; }

/** Area of the intersection of two circles. */
export function circleOverlapArea(a: Disc, b: Disc): number {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d >= a.r + b.r) return 0;
  if (d <= Math.abs(a.r - b.r)) return Math.PI * Math.min(a.r, b.r) ** 2;
  const a2 = a.r * a.r, b2 = b.r * b.r;
  const alpha = Math.acos((d * d + a2 - b2) / (2 * d * a.r));
  const beta = Math.acos((d * d + b2 - a2) / (2 * d * b.r));
  return a2 * (alpha - Math.sin(2 * alpha) / 2) + b2 * (beta - Math.sin(2 * beta) / 2);
}

/** Fraction (0–1) of the target region covered by the disc. */
export function coveredFraction(disc: Disc, region: Disc): number {
  return circleOverlapArea(disc, region) / (Math.PI * region.r * region.r);
}
