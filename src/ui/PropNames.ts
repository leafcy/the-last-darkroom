import Phaser from 'phaser';
import { DEPTH, FONT } from '../config/tuning';
import { onLangChange } from '../i18n';

type Prop = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.GetBounds;
type Name = { prop: Prop; text: () => string; below: boolean };
type Contact = { name: Name; mode: 'mouse' | 'touch' | 'keyboard'; pointer?: number };

/** One non-interactive tag shared by pointer, touch and keyboard contact. */
export class PropNames {
  private readonly tag: Phaser.GameObjects.Text;
  private readonly tabStops = new Set<HTMLElement>();
  private additionalStops: HTMLElement[] | null = [];
  private contact: Contact | null = null;
  private linger: Phaser.Time.TimerEvent | null = null;
  private enabled = true;

  constructor(private readonly scene: Phaser.Scene, private readonly available: () => boolean) {
    this.tag = scene.add.text(0, 0, '', {
      color: '#ffe9d6', fontSize: '17px', fontFamily: FONT.ui, backgroundColor: '#140a07f2',
      padding: { x: 8, y: 3 },
    }).setDepth(DEPTH.hud + 1).setVisible(false).setName('propName');
    scene.input.on('gameout', () => this.clearPointer());
    scene.input.on('pointerupoutside', () => this.clearPointer());
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.wasTouch && this.linger) this.clear(); });
    scene.input.on('pointerup', (p: Phaser.Input.Pointer) => this.release(p));
    const blur = () => this.clear();
    scene.game.events.on(Phaser.Core.Events.BLUR, blur);
    const off = onLangChange(() => this.refresh());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      scene.game.events.off(Phaser.Core.Events.BLUR, blur);
    });
  }

  attach(prop: Prop, text: () => string, below = false): Name {
    const name = { prop, text, below };
    prop.on('pointerover', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch || p.isDown) this.show(name, p.wasTouch ? 'touch' : 'mouse', p.id);
    });
    prop.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) this.show(name, 'touch', p.id);
    });
    prop.on('pointerout', (p: Phaser.Input.Pointer) => {
      if (this.contact?.name !== name || this.contact.pointer !== p.id) return;
      if (p.wasTouch && !p.isDown && !p.wasCanceled) this.release(p);
      else this.clear();
    });
    prop.once('destroy', () => { if (this.contact?.name === name) this.clear(); });
    return name;
  }

  focus(name: Name, element?: HTMLElement, existingControl = false): void {
    const key = element ?? document.createElement('span');
    key.addEventListener('focus', () => this.show(name, 'keyboard'));
    key.addEventListener('blur', () => {
      if (this.contact?.name === name && this.contact.mode === 'keyboard') this.clear();
    });
    this.tabStops.add(key);
    if (!existingControl) this.additionalStops?.push(key);
    key.tabIndex = this.enabled ? 0 : -1;
    if (element) return;
    key.className = 'object-key';
    key.setAttribute('role', 'img');
    const translate = () => key.setAttribute('aria-label', name.text());
    translate();
    const off = onLangChange(translate);
    this.scene.game.canvas.parentElement!.append(key);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { off(); key.remove(); });
  }

  /** Keep the existing gameplay controls first when the room is entered with Tab. */
  placeAfterControls(): void {
    if (!this.additionalStops) return;
    this.scene.game.canvas.parentElement!.append(...this.additionalStops);
    this.additionalStops = null;
  }

  update(): void {
    const enabled = this.available();
    if (enabled !== this.enabled) {
      this.enabled = enabled;
      for (const key of this.tabStops) key.tabIndex = enabled ? 0 : -1;
      if (!enabled) this.clear();
    }
    if (this.contact) this.place();
  }

  clear(): void {
    this.cancelLinger();
    this.contact = null;
    this.tag.setVisible(false);
  }

  private clearPointer(): void {
    if (this.contact?.mode !== 'keyboard') this.clear();
  }

  private cancelLinger(): void {
    this.linger?.remove();
    this.linger = null;
  }

  private show(name: Name, mode: Contact['mode'], pointer?: number): void {
    if (!this.available()) return;
    this.cancelLinger();
    this.contact = { name, mode, pointer };
    this.refresh();
  }

  private release(p: Phaser.Input.Pointer): void {
    if (this.contact?.mode !== 'touch' || this.contact.pointer !== p.id) return;
    if (p.wasCanceled) this.clear();
    else if (!this.linger) this.linger = this.scene.time.delayedCall(450, () => this.clear());
  }

  private refresh(): void {
    if (!this.contact) return;
    this.tag.setText(this.contact.name.text()).setVisible(true);
    this.place();
  }

  private place(): void {
    if (!this.contact) return;
    const { prop, below } = this.contact.name;
    const bounds = prop.getBounds();
    const half = this.tag.width / 2 + 4;
    const x = Phaser.Math.Clamp(bounds.centerX, half, this.scene.scale.width - half);
    this.tag.setOrigin(0.5, below ? 0 : 1).setPosition(x, below ? bounds.bottom + 6 : bounds.top - 6);
  }
}
