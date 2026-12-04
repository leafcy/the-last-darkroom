/** A short bench cue, a player-paced action, or both. */
import Phaser from 'phaser';
import { BENCH_NOTE, DEPTH, FONT } from '../config/tuning';
import { onLangChange } from '../i18n';
import { setWrapped } from '../i18n/bind';
import { keyboardObject } from './objectClick';

export interface NoteSpec {
  body?: () => string;
  action?: {
    label: () => string;
    run: (keyboard: boolean) => void;
    position?: { x: number; y: number };
    through?: Phaser.Geom.Rectangle;
  };
  bodyPosition?: { x: number; bottom: number; width: number };
}

const INK = '#24140f';
const PAPER = 0xe6d6bf;
const PAPER_EDGE = 0x7d6a58;

export class BenchNote {
  private readonly box: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly body: Phaser.GameObjects.Text;
  private readonly shield: Phaser.GameObjects.Rectangle;
  private readonly button: Phaser.GameObjects.Text;
  private readonly actionKey: HTMLButtonElement;
  private pressedBy: number | null = null;
  private spec: NoteSpec | null = null;
  private hidden = false;

  constructor(private readonly scene: Phaser.Scene) {
    const c = BENCH_NOTE;
    this.bg = scene.add.rectangle(0, 0, 10, 10, PAPER).setStrokeStyle(2, PAPER_EDGE).setOrigin(0, 1);
    this.body = scene.add.text(0, 0, '', { color: INK, fontSize: `${c.bodyPx}px`, fontFamily: FONT.ui, lineSpacing: 3 })
      .setName('benchCopy');
    this.box = scene.add.container(c.x, c.bottom, [this.bg, this.body]).setDepth(DEPTH.status - 1).setAlpha(0).setVisible(false);
    const { width, height } = scene.scale.gameSize;
    this.shield = scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0)
      .setDepth(DEPTH.status + 1).setInteractive().setVisible(false);
    this.shield.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height),
      (area: Phaser.Geom.Rectangle, x: number, y: number) => area.contains(x, y) && !this.spec?.action?.through?.contains(x, y));
    this.shield.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => event.stopPropagation());
    this.shield.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => event.stopPropagation());
    this.button = scene.add.text(c.right - c.pad, c.bottom - c.pad, '', {
      color: '#ffe9d6', backgroundColor: '#5a2214', fontSize: `${c.bodyPx}px`, fontFamily: FONT.ui,
      padding: { x: 10, y: 7 },
    }).setOrigin(1, 1).setDepth(DEPTH.status + 3).setInteractive({ useHandCursor: true })
      .setVisible(false).setName('guideAction');
    this.actionKey = keyboardObject(scene, () => this.spec?.action?.label() ?? '', () => this.runAction(),
      focused => {
        if (this.button.active) this.button.setColor(this.spec?.action?.position ? '#26130e' : focused ? '#ffffff' : '#ffe9d6');
      });
    this.button.on('pointerover', () => this.button.setBackgroundColor(this.spec?.action?.position ? '#fff3d6' : '#71341f'));
    this.button.on('pointerout', () => {
      this.pressedBy = null;
      this.button.setBackgroundColor(this.spec?.action?.position ? '#f8e2bb' : '#5a2214');
    });
    // Consume both ends of a fresh click, including Phaser's scene-level input events.
    this.button.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      if (p.wasTouch || p.button === 0) this.pressedBy = p.id;
    });
    this.button.on('pointerup', (p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      if (this.pressedBy !== p.id) return;
      this.pressedBy = null;
      if (!p.wasCanceled) this.runAction();
    });
    const off = onLangChange(() => this.render());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  show(spec: NoteSpec | null): void {
    this.spec = spec;
    this.pressedBy = null;
    this.scene.tweens.killTweensOf(this.box);
    this.render();
    this.box.setAlpha(this.waiting ? 1 : 0);
    if (spec?.body && !this.waiting) {
      this.scene.tweens.add({ targets: this.box, alpha: 1, duration: BENCH_NOTE.fadeMs });
    }
  }

  get waiting(): boolean { return this.spec?.action !== undefined; }

  get actionTarget(): Phaser.GameObjects.Text | null { return this.button.visible ? this.button : null; }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.render();
  }

  text(): string | null {
    return this.spec?.body?.() ?? null;
  }

  focusAction(): void { this.actionKey.focus({ preventScroll: true }); }

  runAction(): void {
    const spec = this.spec;
    if (!spec?.action || this.hidden) return;
    const keyboard = document.activeElement === this.actionKey;
    this.spec = spec.body ? { body: spec.body, bodyPosition: spec.bodyPosition } : null;
    this.render();
    spec.action.run(keyboard);
  }

  private render(): void {
    const c = BENCH_NOTE;
    const spec = this.spec;
    const copy = this.text();
    this.box.setVisible(!this.hidden && !!copy).setDepth(DEPTH.status + (this.waiting ? 2 : -1));
    this.shield.setVisible(!this.hidden && this.waiting);
    this.button.setVisible(!this.hidden && this.waiting);
    this.actionKey.hidden = !this.button.visible;
    this.actionKey.textContent = spec?.action?.label() ?? '';
    const site = spec?.action?.position;
    this.button.setOrigin(site ? 0 : 1, site ? 0.5 : 1)
      .setPosition(site?.x ?? c.right - c.pad, site?.y ?? c.bottom - c.pad)
      .setFontSize(site ? '23px' : `${c.bodyPx}px`)
      .setPadding(site ? 13 : 10, site ? 10 : 7)
      .setColor(site ? '#26130e' : '#ffe9d6')
      .setBackgroundColor(site ? '#f8e2bb' : '#5a2214');
    if (spec?.action) this.button.setText(spec.action.label());
    if (!copy) return;

    const bodyPosition = spec?.bodyPosition;
    const actionW = this.waiting && !site ? this.button.width + c.pad : 0;
    setWrapped(this.body, copy, (bodyPosition?.width ?? c.right - c.x) - c.pad * 2 - actionW);
    const width = this.body.width + actionW + c.pad * 2;
    const height = Math.max(this.body.height, this.waiting ? this.button.height : 0) + c.pad * 2;
    // Keep a waiting action in its usual position and place the cue alongside it.
    this.box.setPosition(bodyPosition?.x ?? (this.waiting ? c.right - width : c.x), bodyPosition?.bottom ?? c.bottom);
    this.bg.setSize(width, height);
    this.body.setPosition(c.pad, -(height + this.body.height) / 2);
  }
}
