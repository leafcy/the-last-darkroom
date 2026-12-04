import Phaser from 'phaser';
import { DEPTH, FONT, LANG_SWITCH } from '../config/tuning';
import { getLang, onLangChange, setLang, t } from '../i18n';
import { keyboardObject } from './objectClick';

export interface LangSwitchTheme { on: string; off: string; back: number; alpha: number; }
export const DARK_THEME: LangSwitchTheme = { on: '#ffe9d6', off: '#a98a7a', back: 0x140a07, alpha: 0.8 };
export const LIGHT_THEME: LangSwitchTheme = { on: '#1a0e08', off: '#8a7a68', back: 0xffffff, alpha: 0.93 };

/** One control shared by the title, bench and ending. The underline marks the current language. */
export class LangSwitch {
  private readonly plate: Phaser.GameObjects.Rectangle;
  private readonly english: Phaser.GameObjects.Text;
  private readonly chinese: Phaser.GameObjects.Text;
  private readonly slash: Phaser.GameObjects.Text;
  private readonly underline: Phaser.GameObjects.Rectangle;
  private theme = DARK_THEME;
  private focused = false;

  constructor(scene: Phaser.Scene, depth: number = DEPTH.hud) {
    const { x, y, width, height, hitHeight, fontPx } = LANG_SWITCH;
    const cx = x - width / 2;
    const cy = y + height / 2;
    this.plate = scene.add.rectangle(cx, cy, width, height, this.theme.back).setDepth(depth)
      .setInteractive(new Phaser.Geom.Rectangle(0, (height - hitHeight) / 2, width, hitHeight),
        Phaser.Geom.Rectangle.Contains);
    this.plate.input!.cursor = 'pointer';

    const glyph = (offset: number, label: string) => scene.add.text(cx + offset, cy - 2, label, {
      fontFamily: FONT.ui, fontSize: `${fontPx}px`,
    }).setOrigin(0.5).setDepth(depth + 1);
    this.english = glyph(-20, 'A').setName('langEn');
    this.slash = glyph(0, '/');
    this.chinese = glyph(20, '中').setName('langZh');
    this.underline = scene.add.rectangle(cx, y + height - 5, 18, 2).setDepth(depth + 1);

    const other = () => getLang() === 'en' ? 'zh' : 'en';
    const toggle = () => setLang(other());
    this.plate.on('pointerdown', (pointer: Phaser.Input.Pointer, _x: number, _y: number,
      event: Phaser.Types.Input.EventData) => {
      if (!pointer.wasTouch && pointer.button !== 0) return;
      event.stopPropagation();
      toggle();
    });
    keyboardObject(scene, () => t('lang.toggle', {
      current: t(`lang.${getLang()}`),
      next: t(`lang.${other()}`),
    }), toggle, focused => {
      this.focused = focused;
      if (this.plate.active) this.refresh();
    }).hidden = false;

    this.refresh();
    const off = onLangChange(() => this.refresh());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  private refresh(): void {
    const en = getLang() === 'en';
    const on = Phaser.Display.Color.HexStringToColor(this.theme.on).color;
    const off = Phaser.Display.Color.HexStringToColor(this.theme.off).color;
    this.plate.setFillStyle(this.theme.back, this.theme.alpha)
      .setStrokeStyle(this.focused ? 2 : 1, this.focused ? on : off, this.focused ? 1 : 0.6);
    this.english.setColor(en ? this.theme.on : this.theme.off);
    this.chinese.setColor(en ? this.theme.off : this.theme.on);
    this.slash.setColor(this.theme.off);
    this.underline.setX(en ? this.english.x : this.chinese.x).setFillStyle(on);
  }

  setTheme(theme: LangSwitchTheme): void { this.theme = theme; this.refresh(); }
}
