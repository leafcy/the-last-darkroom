const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);

function grain(x: number, y: number): number {
  const n = Math.imul(x + 71, 374761393) + Math.imul(y + 113, 668265263);
  return (Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) / 0x100000000;
}

/** Interpolate a fixed noise lattice so the wash and the paper fibers stay stable on every render. */
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(x - i), v = smooth(y - j);
  return mix(mix(grain(i, j), grain(i + 1, j), u), mix(grain(i, j + 1), grain(i + 1, j + 1), u), v);
}

/** Stain an already-safe reference: the pigment darkens the image underneath like a dried wash. */
export function paintCoffeeStain(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  const reach = radius * 1.2;
  const x0 = Math.max(0, Math.floor(cx - reach)), y0 = Math.max(0, Math.floor(cy - reach));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(cx + reach)), y1 = Math.min(ctx.canvas.height, Math.ceil(cy + reach));
  const stain = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);

  for (let y = 0; y < stain.height; y++) {
    for (let x = 0; x < stain.width; x++) {
      const px = x0 + x, py = y0 + y;
      const nx = (px - cx) / radius, ny = (py - cy) / radius * 1.06;
      const distance = Math.hypot(nx, ny);
      const angle = Math.atan2(ny, nx);
      const edge = 1 + 0.043 * Math.sin(3 * angle + 0.6) + 0.025 * Math.sin(7 * angle)
        + 0.013 * Math.sin(17 * angle - 0.9) + 0.084 * (noise(nx * 8, ny * 8) - 0.5);
      const inside = edge - distance;
      if (inside < -0.056) continue;

      // Feathers past the tide line, a darker deposit at the rim, and uneven pools in the interior.
      const feather = smooth(Math.min(1, (inside + 0.056) / 0.13));
      const pool = noise(nx * 3.1 + 3, ny * 4.2 - 2);
      const mottling = noise(nx * 14 + 8, ny * 13) - 0.5;
      const fibers = noise(px * 0.29, py * 0.63) - 0.5;
      const rim = Math.exp(-(((inside - 0.025) / 0.064) ** 2));
      const deposit = noise(nx * 5 - 2, ny * 5 + 4);
      const pigment = feather * (0.23 + 0.34 * pool + 0.09 * mottling + 0.09 * fibers
        + rim * (0.14 + 0.41 * deposit));
      // The thickest dried residue obscures the center, while the thinner edges retain the photograph's grain.
      const residue = smooth(Math.min(1, Math.max(0, inside / 0.60))) * (0.65 + 0.23 * pool);
      const sediment = 53 + 19 * (pool - 0.5) + 11 * mottling + 8 * fibers;

      const i = (y * stain.width + x) * 4;
      stain.data[i] = mix(stain.data[i] * (1 - 0.63 * pigment), sediment, residue);
      stain.data[i + 1] = mix(stain.data[i + 1] * (1 - 0.90 * pigment), sediment * 0.71, residue);
      stain.data[i + 2] = mix(stain.data[i + 2] * (1 - 1.07 * pigment), sediment * 0.55, residue);
    }
  }

  ctx.putImageData(stain, x0, y0);
}
