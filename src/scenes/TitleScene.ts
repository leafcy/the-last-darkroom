import Phaser from 'phaser';
import { FONT, TITLE_FOOTER } from '../config/tuning';
import { t } from '../i18n';
import { bindText } from '../i18n/bind';
import { LangSwitch } from '../ui/LangSwitch';
import { bindKeyPress } from '../ui/bindKeyPress';
import { keyboardObject } from '../ui/objectClick';
import { gameState } from '../systems/GameState';
import { TutorialPulse } from '../ui/TutorialPulse';

declare global {
  interface Window {
    __DARKROOM_READY__?: boolean;
  }
}

export class TitleScene extends Phaser.Scene {
  private muteText!: Phaser.GameObjects.Text;

  constructor() {
    super('Title');
  }

  create(): void {
    const { width, height } = this.cameras.main;
    const cx = width / 2;
    const cy = height / 2;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Dark background, safelight tint
    this.cameras.main.setBackgroundColor(0x0a0000);

    // Tray silhouette (darkroom table)
    this.add.rectangle(cx, cy + 100, 600, 180, 0x180000).setStrokeStyle(1, 0x441100);

    // Title text appearing like a print in developer (fade-in). Req 4.2
    const title = this.add.text(cx, cy - 60, '', {
      color: '#ff2200',
      fontSize: '52px',
      fontFamily: FONT.title,
      fontStyle: 'italic',
    }).setOrigin(0.5);
    bindText(title, () => t('title.name'), width - 80);

    const subtitle = this.add.text(cx, cy - 10, '', {
      color: '#c0583a',
      fontSize: '20px',
      fontFamily: FONT.ui,
    }).setOrigin(0.5);
    bindText(subtitle, () => t('title.subtitle'), width - 80);

    // Enter button (develops as text in tray)
    const enterBtn = this.add.text(cx, cy + 90, '', {
      color: '#ff4400',
      fontSize: '22px',
      fontFamily: FONT.ui,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    bindText(enterBtn, () => t('title.enter'));
    new TutorialPulse(this, 1, () => enterBtn.alpha > 0.1
      ? { id: 'enter', bounds: enterBtn.getBounds(), shape: 'button', visibility: enterBtn.alpha } : null);

    if (!reducedMotion) {
      // Simulate the title and entry control developing into view.
      title.setAlpha(0);
      subtitle.setAlpha(0);
      enterBtn.setAlpha(0);
      this.tweens.add({
        targets: [title, subtitle],
        alpha: 1,
        duration: 2200,
        ease: 'Sine.easeOut',
      });
      this.tweens.add({
        targets: enterBtn,
        alpha: 1,
        duration: 1800,
        delay: 1500,
        ease: 'Sine.easeOut',
      });
    }

    enterBtn.on('pointerover', () => enterBtn.setColor('#ffaa00'));
    enterBtn.on('pointerout', () => enterBtn.setColor('#ff4400'));
    enterBtn.once('pointerdown', () => this.startGame());
    keyboardObject(this, () => t('title.enter'), () => this.startGame(), focused => {
      if (enterBtn.active) enterBtn.setColor(focused ? '#ffaa00' : '#ff4400');
    }).hidden = false;

    // Mute control — always visible. Req 12.3, 14.4
    this.muteText = this.add.text(width - 20, 20, gameState.muted ? '✕' : '♪', {
      color: gameState.muted ? '#440000' : '#ff4400',
      fontSize: '20px',
      fontFamily: FONT.ui,
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });

    this.muteText.on('pointerdown', () => this.toggleMute());
    bindKeyPress(this.input.keyboard, 'M', () => this.toggleMute());

    // Controls hint
    const hint = this.add.text(cx, height - 30, '', {
      color: TITLE_FOOTER.color,
      fontSize: `${TITLE_FOOTER.fontPx}px`,
      fontFamily: FONT.ui,
    }).setOrigin(0.5);
    bindText(hint, () => t('title.controls'), width - 40);

    // Language selector: English by default, 简体中文 on request (remembered locally).
    new LangSwitch(this);

    window.__DARKROOM_READY__ = true;
  }

  private toggleMute(): void {
    gameState.toggleMute();
    this.muteText.setText(gameState.muted ? '✕' : '♪');
    this.muteText.setColor(gameState.muted ? '#440000' : '#ff4400');
  }

  private startGame(): void {
    // Reset state for clean start. Req 9.5
    gameState.reset();
    this.scene.start('Darkroom');
  }
}
