/**
 * LoupeView — the loupe as a magnified, modal view of part of a composited frame (Req 5.6, 9.1, 10.2).
 * A crop of the real composed texture is redrawn at a larger size onto its own canvas texture, so what the
 * player sees is the actual photograph magnified, never a stand-in. Clicking the backdrop or the close
 * label dismisses it.
 */
import Phaser from 'phaser';
import { DEPTH, FONT, LOUPE_BACKDROP_ALPHA, LOUPE_CAPTION_MAX_W_PX } from '../config/tuning';
import type { Rect } from '../data/types';
import { bindText } from '../i18n/bind';
import { keyboardObject } from './objectClick';

/** Draw `box` (frame units) of one or more same-sized source textures onto a new canvas texture. */
export function makeCropTexture(
  scene: Phaser.Scene, key: string, sources: readonly string[], box: Rect, outW: number, outH: number, circle = false,
): string {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, outW, outH);
  if (!tex) throw new Error(`Could not create crop texture ${key}`);
  const ctx = tex.getContext();
  if (circle) { ctx.beginPath(); ctx.arc(outW / 2, outH / 2, Math.min(outW, outH) / 2, 0, Math.PI * 2); ctx.clip(); }
  ctx.imageSmoothingQuality = 'high';
  for (const s of sources) {
    const img = scene.textures.get(s).getSourceImage() as HTMLCanvasElement;
    ctx.drawImage(img, box.x * img.width, box.y * img.height, box.w * img.width, box.h * img.height, 0, 0, outW, outH);
  }
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

export interface LoupeOptions {
  textureKey: string;
  /** On-screen size of the magnified picture. */
  w: number;
  h: number;
  /** Resolved on every language change. */
  caption?: () => string;
  closeLabel: () => string;
  /** Add marks (print edge, stain, …) on top of the picture; coordinates are relative to the picture's top-left. */
  decorate?: (c: Phaser.GameObjects.Container, w: number, h: number) => void;
  /** Draw sprocket holes above and below, like a film strip (contact sheet). */
  strip?: boolean;
  closeOnBackdrop?: boolean;
  whiteLight?: boolean;
  onClose: () => void;
}

export class LoupeView {
  readonly container: Phaser.GameObjects.Container;
  readonly closeTarget: Phaser.GameObjects.Text;
  private readonly closeKey: HTMLButtonElement;
  private closed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly o: LoupeOptions) {
    const W = scene.scale.gameSize.width, H = scene.scale.gameSize.height;
    const cx = W / 2, cy = H / 2 - 20;
    const c = scene.add.container(0, 0).setDepth(DEPTH.status + 3).setName('loupeView');
    const back = scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, LOUPE_BACKDROP_ALPHA).setInteractive();
    if (o.closeOnBackdrop !== false) back.on('pointerdown', () => this.close());
    c.add(back);
    const pad = o.strip ? 36 : 14;
    c.add(scene.add.rectangle(cx, cy, o.w + pad * 2, o.h + pad * 2, o.strip ? 0x120a07 : 0x2a1912).setStrokeStyle(2, 0x8a5a44));
    if (o.strip) {
      const holes = Math.floor(o.w / 40);
      for (let i = 0; i < holes; i++) {
        for (const dy of [-(o.h / 2 + 18), o.h / 2 + 18]) {
          c.add(scene.add.rectangle(cx - o.w / 2 + 20 + i * 40, cy + dy, 16, 12, 0xd8c4ae));
        }
      }
    }
    // Warm safelight tint keeps the room's all-red look; structure and luminance contrast are unchanged.
    const img = scene.add.image(cx, cy, o.textureKey).setDisplaySize(o.w, o.h);
    if (!o.whiteLight) img.setTint(0xff9f8c);
    c.add(img);
    const deco = scene.add.container(cx - o.w / 2, cy - o.h / 2);
    o.decorate?.(deco, o.w, o.h);
    c.add(deco);
    if (o.caption) {
      const cap = scene.add.text(cx, cy + o.h / 2 + pad + 22, '', {
        color: '#f2d9c4', fontSize: '26px', fontFamily: FONT.note, align: 'center',
      }).setOrigin(0.5, 0);
      bindText(cap, o.caption, LOUPE_CAPTION_MAX_W_PX);
      c.add(cap);
    }
    const btn = scene.add.text(cx, H - 36, '', {
      color: '#ffe9d6', fontSize: '16px', fontFamily: FONT.ui, backgroundColor: '#5a2214', padding: { x: 8, y: 3 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setName('loupeClose');
    bindText(btn, o.closeLabel);
    btn.on('pointerdown', () => this.close());
    c.add(btn);
    this.closeTarget = btn;
    this.closeKey = keyboardObject(scene, o.closeLabel, () => this.close(), focused => {
      if (btn.active) btn.setColor(focused ? '#ffffff' : '#ffe9d6');
    });
    this.closeKey.hidden = false;
    this.container = c;
    window.__LOUPE_OPEN__ = true;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.closeKey.hidden = true;
    window.__LOUPE_OPEN__ = false;
    this.container.destroy();
    this.scene.textures.exists('loupe_crop') && this.scene.textures.remove('loupe_crop');
    this.o.onClose();
  }
}

declare global {
  interface Window { __LOUPE_OPEN__?: boolean; }
}
