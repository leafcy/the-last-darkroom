/**
 * Tips: a short hover caption that says what an object does ("Stop bath: halts developing"). It is the
 * discoverable alternative to a permanent glow: nothing blinks, but every station answers when the pointer
 * rests on it.
 */
import Phaser from 'phaser';
import { DEPTH, FONT, TIP } from '../config/tuning';
import { setWrapped } from '../i18n/bind';
import { onLangChange } from '../i18n';

export class Tips {
  private readonly label: Phaser.GameObjects.Text;
  private current: (() => string) | null = null;
  private enabled = true;

  constructor(private readonly scene: Phaser.Scene) {
    this.label = scene.add.text(0, 0, '', {
      color: '#ffe9d6', fontSize: `${TIP.fontPx}px`, fontFamily: FONT.ui, backgroundColor: '#140a07f2',
      padding: { x: 8, y: 4 }, align: 'center',
    }).setOrigin(0.5, 1).setDepth(DEPTH.hud).setVisible(false);
    scene.input.on('gameout', () => this.hide());
    const off = onLangChange(() => this.refresh());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  /** Hide tips while a full-screen view (the loupe) owns the screen. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.hide();
  }

  attach(obj: Phaser.GameObjects.GameObject, text: () => string, available: () => boolean = () => true): void {
    obj.on('pointerover', (p: Phaser.Input.Pointer) => {
      if (!this.enabled || !available()) return;
      this.current = text;
      this.refresh();
      this.place(p);
    });
    obj.on('pointermove', (p: Phaser.Input.Pointer) => { if (this.current === text) this.place(p); });
    obj.on('pointerout', () => { if (this.current === text) this.hide(); });
    obj.on('destroy', () => { if (this.current === text) this.hide(); });
  }

  hide(): void {
    this.current = null;
    this.label.setVisible(false);
  }

  private refresh(): void {
    if (!this.current || !this.enabled) return;
    setWrapped(this.label, this.current(), TIP.maxW);
    this.label.setVisible(true);
  }

  private place(p: Phaser.Input.Pointer): void {
    if (!this.current || !this.enabled) return;
    const w = this.label.width / 2, h = this.label.height;
    const x = Phaser.Math.Clamp(p.x, w + 4, this.scene.scale.width - w - 4);
    const below = p.y - TIP.gapPx - h < 4;
    this.label.setOrigin(0.5, below ? 0 : 1).setPosition(x, below ? p.y + TIP.gapPx : p.y - TIP.gapPx);
  }
}
