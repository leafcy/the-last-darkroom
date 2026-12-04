import Phaser from 'phaser';

type Shape = 'corners' | 'button' | 'switch' | 'tray' | 'round' | 'rail' | 'crease';
type Bounds = { x: number; y: number; width: number; height: number };
export interface TutorialTarget {
  id: string;
  bounds: Bounds;
  shape?: Shape;
  lightBackground?: boolean;
  /** Text can begin appearing before it is ready to prompt. */
  visibility?: number;
}

declare global {
  interface Window {
    __TLD_TUTORIAL__?: { target: string; strength: number } | null;
  }
}

/** One light at a time, drawn outside the subject so the light cannot change photographic density. */
export class TutorialPulse {
  private readonly ink: Phaser.GameObjects.Graphics;
  private readonly motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private target: TutorialTarget | null = null;
  private since = 0;

  constructor(private readonly scene: Phaser.Scene, depth: number, private readonly choose: () => TutorialTarget | null) {
    this.ink = scene.add.graphics().setDepth(depth);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.paint, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.paint, this);
      window.__TLD_TUTORIAL__ = null;
    });
  }

  private paint(): void {
    const target = this.choose();
    const now = this.scene.time.now;
    if (target?.id !== this.target?.id) this.since = now;
    this.target = target;
    this.ink.clear();
    if (!target) {
      window.__TLD_TUTORIAL__ = null;
      return;
    }

    const wave = this.motion.matches ? 0.76 : 0.26 + 0.74 * (0.5 + 0.5 * Math.cos((now - this.since) * Math.PI * 2 / 2400));
    const strength = wave * (target.visibility ?? 1);
    window.__TLD_TUTORIAL__ = { target: target.id, strength };
    this.ink.lineStyle(8, target.lightBackground ? 0xffdfd4 : 0x5e231a, 0.55 * strength);
    this.trace(target);
    this.ink.lineStyle(3, target.lightBackground ? 0x952b21 : 0xffe7de, strength);
    this.trace(target);
  }

  private trace({ bounds: b, shape = 'corners' }: TutorialTarget): void {
    const g = this.ink;
    const line = (x0: number, y0: number, x1: number, y1: number) => g.lineBetween(x0, y0, x1, y1);
    const right = b.x + b.width, bottom = b.y + b.height;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    if (shape === 'switch') {
      g.strokeRoundedRect(b.x - 3, b.y - 3, b.width + 6, b.height + 6, 4);
    } else if (shape === 'tray') {
      // The tap zone follows the rendered enamel and its shallow, receding sides.
      const inset = 7;
      const top = b.y + 5, fore = b.y + b.height * 0.53;
      g.beginPath().moveTo(b.x + inset, fore).lineTo(b.x + 30, top + 4).lineTo(cx - 9, top).strokePath();
      g.beginPath().moveTo(cx + 12, top).lineTo(right - 5, top + 2).lineTo(right - 16, fore - 4).strokePath();
      line(b.x + 19, fore + 2, right - 24, fore + 2);
    } else if (shape === 'round') {
      const radius = Math.max(b.width, b.height) / 2 + 6;
      for (const side of [-1, 1]) {
        const angle = side * Math.PI / 2;
        g.beginPath().arc(cx, cy, radius, angle - 0.66, angle + 0.66).strokePath();
      }
    } else if (shape === 'button') {
      for (const side of [-1, 1]) {
        const x = cx + side * (b.width / 2 + 8);
        g.beginPath().moveTo(x + side * 7, cy - 7).lineTo(x, cy).lineTo(x + side * 7, cy + 7).strokePath();
      }
    } else if (shape === 'rail') {
      line(b.x - 4, cy - 22, b.x - 4, cy + 22);
      line(right + 4, cy - 22, right + 4, cy + 22);
      line(cx - 9, b.y - 4, cx + 9, b.y - 4);
    } else if (shape === 'crease') {
      line(b.x - 4, bottom + 1, right + 1, b.y - 4);
    } else {
      const arm = Math.min(16, b.width / 6, b.height / 4);
      for (const x of [b.x - 4, right + 4]) {
        for (const y of [b.y - 4, bottom + 4]) {
          const dx = Math.sign(cx - x), dy = Math.sign(cy - y);
          g.beginPath().moveTo(x, y + dy * arm).lineTo(x, y).lineTo(x + dx * arm, y).strokePath();
        }
      }
    }
  }
}
