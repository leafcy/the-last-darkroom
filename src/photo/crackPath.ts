// Req 13.4: the watch crack is ONE vector path (public/assets/props/crack.svg) shared by the UI watch
// (Phaser graphics), the photo watch (canvas) and the ending comparison. This module parses that one
// file; nobody else may hard-code crack coordinates.

export interface CrackPoint { x: number; y: number; }
/** Polylines in the SVG's own coordinate space (viewBox -24..24, centred on the watch face). */
export type CrackPolylines = CrackPoint[][];

/** Radius of the SVG viewBox half-extent: scales crack coordinates to a watch face of any size. */
export const CRACK_VIEW_HALF = 24;

/** Parse the `d` attribute of the first <path> in the SVG text. Supports M and L (absolute) only. */
export function parseCrackSvg(svg: string): CrackPolylines {
  const m = /<path[^>]*\sd="([^"]+)"/.exec(svg);
  if (!m) throw new Error('crack.svg has no <path d="…">');
  const tokens = m[1].trim().split(/[\s,]+/);
  const lines: CrackPolylines = [];
  let cur: CrackPoint[] | null = null;
  for (let i = 0; i < tokens.length; ) {
    const cmd = tokens[i++];
    if (cmd !== 'M' && cmd !== 'L') throw new Error(`crack.svg: unsupported path command "${cmd}"`);
    const x = Number(tokens[i++]);
    const y = Number(tokens[i++]);
    if (Number.isNaN(x) || Number.isNaN(y)) throw new Error('crack.svg: malformed coordinate');
    if (cmd === 'M') { cur = [{ x, y }]; lines.push(cur); } else cur?.push({ x, y });
  }
  return lines;
}
