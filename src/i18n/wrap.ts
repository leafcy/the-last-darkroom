/**
 * Line wrapping for text that may contain CJK. Phaser only breaks lines at spaces, so a Chinese sentence
 * would run off its card. This greedy wrapper measures real glyph widths with the same font and breaks
 * between any two CJK characters, never leaving closing punctuation at the start of a line.
 */
const NO_LINE_START = new Set('，。！？、：；）】》”’…—」』,.!?:;)]}');
const NO_LINE_END = new Set('（【《“‘「『([{');

let ctx: CanvasRenderingContext2D | null = null;
const measureCtx = (): CanvasRenderingContext2D | null => {
  if (ctx || typeof document === 'undefined') return ctx;
  ctx = document.createElement('canvas').getContext('2d');
  return ctx;
};

const isCjk = (ch: string): boolean => /[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(ch);

/** Split into breakable units: each CJK char alone, Latin words (with trailing spaces) whole. */
function units(s: string): string[] {
  const out: string[] = [];
  let word = '';
  for (const ch of s) {
    if (isCjk(ch)) {
      if (word) { out.push(word); word = ''; }
      out.push(ch);
    } else {
      word += ch;
      if (ch === ' ') { out.push(word); word = ''; }
    }
  }
  if (word) out.push(word);
  return out;
}

/** Wrap `text` to `maxW` px for `font` (a CSS font shorthand such as "14px ibm-plex-mono, monospace"). */
export function wrapText(text: string, maxW: number, font: string): string {
  const c = measureCtx();
  if (!c || maxW <= 0) return text;
  c.font = font;
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const u of units(para)) {
      const trial = line + u;
      if (line && c.measureText(trial.trimEnd()).width > maxW) {
        // Kinsoku: do not start a line with closing punctuation, do not end one with an opening bracket.
        if (NO_LINE_START.has(u[0]) && line.length > 1) {
          line = trial;
          continue;
        }
        let carry = '';
        const last = [...line].pop() ?? '';
        if (NO_LINE_END.has(last)) { carry = last; line = line.slice(0, -last.length); }
        lines.push(line.trimEnd());
        line = carry + u;
      } else {
        line = trial;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines.join('\n');
}
