/**
 * EndingScene — Req 9: the full print surfaces, the loupe finds the cracked watch on Mara's wrist and sets it
 * beside the player's own watch (same crack path, Req 13.4), the back of the print signs itself "Mara",
 * the door opens, whiteout, credits, and a restart prompt.
 * Everything on screen is built from the real composed frame 14A and the shared crack path.
 */
import Phaser from 'phaser';
import { gameState } from '../systems/GameState';
import { GAME_DATA } from '../data';
import {
  BACK_PAPER_COLOR, DEPTH, DOOR_OPEN_S, ENDING_LENS_HALF_FRAC, ENDING_LENS_R_PX, ENDING_PRINT_H_PX, ENDING_PRINT_W_PX,
  ENDING_WHITEOUT_S, ENDING_LAYOUT, FONT, LAYOUT, SIGNATURE_REVEAL_S,
} from '../config/tuning';
import { FrameComposer } from '../photo/FrameComposer';
import { addWatchComparison } from '../ui/WatchTimer';
import { Safelight } from '../ui/Safelight';
import { getLang, onLangChange, t, td } from '../i18n';
import { bindText } from '../i18n/bind';
import { LangSwitch, LIGHT_THEME } from '../ui/LangSwitch';
import { Highlights } from '../ui/Highlights';
import { bindKeyPress } from '../ui/bindKeyPress';
import { bindObjectClick, keyboardObject, paperCorner } from '../ui/objectClick';
import { Tips } from '../ui/Tips';
import { TutorialPulse } from '../ui/TutorialPulse';

declare global {
  interface Window {
    __ENDING_PHASE__?: string;
    /** Which prompt is currently clickable in the ending: 'flip' | 'door' | 'restart' | null. */
    __ENDING_PROMPT__?: string | null;
  }
}

type Phase = 'watch' | 'flip' | 'door' | 'credits';

const FRAME_ID = 'f14a';
const { print: PRINT, lens: LENS, dial: DIAL, door: DOOR } = ENDING_LAYOUT;
const INK = '#24140f';
const TEXT = '#f2d9c4';
/** Above the whiteout (200) and the credits page (201–203). */
const ENDING_HUD_DEPTH = 300;
/** Centre of the "Open the door" prompt; keeps the whole label (≈204 px) inside the 1280 px canvas. */
const ENDING_DOOR_PROMPT_X = 1160;

export class EndingScene extends Phaser.Scene {
  private muteBtn!: Phaser.GameObjects.Text;
  private _phase: Phase = 'watch';
  private set phase(v: Phase) { this._phase = v; window.__ENDING_PHASE__ = v; }
  private safelight!: Safelight;
  private printImg!: Phaser.GameObjects.Image;
  private paper!: Phaser.GameObjects.Rectangle;
  private corner!: Phaser.GameObjects.Triangle;
  private turnKey!: HTMLButtonElement;
  private wristRing: Phaser.GameObjects.Arc | null = null;
  private langSwitch!: LangSwitch;
  private reducedMotion = false;
  private promptButton: Phaser.GameObjects.Text | null = null;

  constructor() { super('Ending'); }

  create(): void {
    this.cameras.main.setBackgroundColor(0x000000);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.phase = 'watch';
    window.__ENDING_PROMPT__ = null;
    this.promptButton = null;
    const W = this.cameras.main.width;
    const H = this.cameras.main.height;
    this.add.image(0, 0, 'room_bg').setOrigin(0, 0).setDisplaySize(W, H).setDepth(DEPTH.room);
    this.safelight = new Safelight(this, { x: LAYOUT.safelightX, y: LAYOUT.safelightY });
    this.safelight.setLevel(1);

    this.muteBtn = this.add.text(W - 20, 20, gameState.muted ? '✕' : '♪', {
      color: '#ff8a6a', fontSize: '22px', fontFamily: FONT.ui, backgroundColor: '#140a07cc', padding: { x: 6, y: 2 },
    }).setOrigin(1, 0).setDepth(DEPTH.hud).setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', () => this.toggleMute());
    bindKeyPress(this.input.keyboard, 'M', () => this.toggleMute());

    // The language selector stays reachable above the whiteout and the credits.
    const highlights = new Highlights(this);
    this.langSwitch = new LangSwitch(this, ENDING_HUD_DEPTH);
    this.corner = paperCorner(this, PRINT.x + ENDING_PRINT_W_PX / 2, PRINT.y + ENDING_PRINT_H_PX / 2, DEPTH.print + 7);
    this.corner.input!.cursor = 'pointer';
    bindObjectClick(this.corner, () => this.flipPrint());
    highlights.attachHover(this.corner, [this.corner]);
    this.turnKey = keyboardObject(this, () => t('tip.turn'), () => this.flipPrint(),
      (focused) => highlights.set('focusTurn', focused ? [this.corner] : []));
    new Tips(this).attach(this.corner, () => t('tip.turn'));
    bindKeyPress(this.input.keyboard, 'F', () => this.flipPrint());
    new TutorialPulse(this, ENDING_HUD_DEPTH - 1, () => {
      const id = window.__ENDING_PROMPT__;
      if (id === 'flip') return { id, bounds: this.corner.getBounds(), shape: 'crease' };
      return id && this.promptButton ? {
        id, bounds: this.promptButton.getBounds(), shape: 'button', lightBackground: id === 'restart' && !this.reducedMotion,
      } : null;
    });

    this.showPrint();
  }

  // --- Phase 1: the full print, then the loupe on the wrist (Req 9.1) ---
  private showPrint(): void {
    const key = new FrameComposer(this).compose(FRAME_ID);
    this.add.rectangle(PRINT.x, PRINT.y, ENDING_PRINT_W_PX + 16, ENDING_PRINT_H_PX + 16, 0x140a08)
      .setStrokeStyle(2, 0x6a4030).setDepth(DEPTH.print - 1);
    this.paper = this.add.rectangle(PRINT.x, PRINT.y, ENDING_PRINT_W_PX, ENDING_PRINT_H_PX, 0xe9dfcf).setDepth(DEPTH.print);
    this.printImg = this.add.image(PRINT.x, PRINT.y, key).setDisplaySize(ENDING_PRINT_W_PX, ENDING_PRINT_H_PX)
      .setDepth(DEPTH.print + 1);
    if (this.reducedMotion) {
      this.loupeToWrist();
      return;
    }
    // The full print surfaces out of the paper (a tint ramp from black to full tone).
    this.printImg.setTint(0x000000);
    const ramp = { v: 0 };
    this.tweens.add({
      targets: ramp, v: 255, duration: 2200, ease: 'Sine.easeOut',
      onUpdate: () => { const c = Math.round(ramp.v); this.printImg.setTint(Phaser.Display.Color.GetColor(c, c, c)); },
      onComplete: () => this.time.delayedCall(500, () => this.loupeToWrist()),
    });
  }

  /** Wrist position inside the on-screen print, from the frame's own watch layer (no literal coordinates). */
  private wristPoint(): { fx: number; fy: number; x: number; y: number } {
    const w = GAME_DATA.frames[FRAME_ID].layers.find((l) => l.type === 'watch')!.anchor!;
    return { fx: w.x, fy: w.y, x: PRINT.x - ENDING_PRINT_W_PX / 2 + w.x * ENDING_PRINT_W_PX, y: PRINT.y - ENDING_PRINT_H_PX / 2 + w.y * ENDING_PRINT_H_PX };
  }

  private loupeToWrist(): void {
    const wr = this.wristPoint();
    const ring = this.wristRing = this.add.circle(PRINT.x, PRINT.y + 60, 26, 0x000000, 0).setStrokeStyle(3, 0xffe9d6).setDepth(DEPTH.print + 5);
    if (this.reducedMotion) {
      ring.setPosition(wr.x, wr.y);
      this.showCrackComparison(wr.fx, wr.fy);
      return;
    }
    this.tweens.add({
      targets: ring, x: wr.x, y: wr.y, duration: 1400, ease: 'Sine.easeInOut',
      onComplete: () => this.showCrackComparison(wr.fx, wr.fy),
    });
  }

  private showCrackComparison(fx: number, fy: number): void {
    // Lens: the real photo, magnified around the wrist (Req 9.1).
    const half = ENDING_LENS_HALF_FRAC;
    const { w, h } = GAME_DATA.frames[FRAME_ID].size;
    const halfY = half * w / h;
    const box = { x: fx - half, y: fy - halfY, w: half * 2, h: halfY * 2 };
    const d = ENDING_LENS_R_PX * 2;
    const key = new FrameComposer(this).composeWatchDetail(FRAME_ID, box, d);
    this.add.circle(LENS.x, LENS.y, ENDING_LENS_R_PX + 6, 0x140a08).setStrokeStyle(4, 0xffe9d6).setDepth(DEPTH.print + 4);
    const lens = this.add.image(LENS.x, LENS.y, key).setDepth(DEPTH.print + 5);

    const watch = addWatchComparison(this, DIAL.x, DIAL.y, DIAL.r);
    const offerFlip = () => {
      this.corner.setVisible(true);
      this.turnKey.hidden = false;
      window.__ENDING_PROMPT__ = 'flip';
    };
    if (this.reducedMotion) {
      offerFlip();
      return;
    }
    this.tweens.add({ targets: lens.setAlpha(0), alpha: 1, duration: 800 });
    this.tweens.add({ targets: watch.setAlpha(0), alpha: 1, duration: 800, delay: 400 });
    this.time.delayedCall(2600, offerFlip);
  }

  /** A stamp-style button that appears and becomes the single prompt. */
  private offer(key: string, x: number, y: number, prompt: string, onClick: () => void): void {
    const b = this.add.text(x, y, '', {
      color: '#ffe9d6', fontSize: '18px', fontFamily: FONT.ui, backgroundColor: '#5a2214', padding: { x: 10, y: 4 },
    }).setOrigin(0.5).setDepth(DEPTH.hud - 1).setName(prompt);
    bindText(b, () => t(key));
    b.on('pointerover', () => b.setColor('#ffffff'));
    b.on('pointerout', () => b.setColor('#ffe9d6'));
    const activate = () => {
      if (window.__ENDING_PROMPT__ !== prompt) return;
      window.__ENDING_PROMPT__ = null;
      this.promptButton = null;
      actionKey.hidden = true;
      b.destroy();
      onClick();
    };
    b.on('pointerdown', activate);
    const actionKey = keyboardObject(this, () => t(key), activate, focused => {
      if (b.active) b.setColor(focused ? '#ffffff' : '#ffe9d6');
    });
    const enable = () => {
      b.setInteractive({ useHandCursor: true });
      actionKey.hidden = false;
      this.promptButton = b;
      window.__ENDING_PROMPT__ = prompt;
    };
    if (this.reducedMotion) enable();
    else this.tweens.add({ targets: b.setAlpha(0), alpha: 1, duration: 600, onComplete: enable });
  }

  // --- Phase 2: the back of the print; the signature develops (Req 9.2) ---
  private flipPrint(): void {
    if (window.__ENDING_PROMPT__ !== 'flip') return;
    window.__ENDING_PROMPT__ = null;
    this.turnKey.hidden = true;
    this.corner.destroy();
    this.phase = 'flip';
    this.wristRing?.destroy(); this.wristRing = null;
    if (this.reducedMotion) {
      this.developSignature(this.showPrintBack());
      return;
    }
    const objs = [this.paper, this.printImg];
    this.tweens.add({
      targets: objs, scaleX: 0, duration: 350, ease: 'Sine.easeIn',
      onComplete: () => {
        const labelTxt = this.showPrintBack().setAlpha(0);
        this.tweens.add({ targets: this.paper, scaleX: 1, duration: 350, ease: 'Sine.easeOut' });
        this.tweens.add({ targets: labelTxt, alpha: 1, duration: 350, onComplete: () => this.developSignature(labelTxt) });
      },
    });
  }

  private showPrintBack(): Phaser.GameObjects.Text {
    this.printImg.setVisible(false);
    this.paper.setFillStyle(BACK_PAPER_COLOR);
    const line = this.add.text(PRINT.x - 150, PRINT.y + 80, '', {
      color: INK, fontSize: '30px', fontFamily: FONT.stamp,
    }).setOrigin(0, 0.5).setDepth(DEPTH.print + 3);
    bindText(line, () => td('printedByLabel', GAME_DATA.story.printedByLabel));
    this.add.text(PRINT.x - ENDING_PRINT_W_PX / 2 + 22, PRINT.y - ENDING_PRINT_H_PX / 2 + 18, 'ORION 400', {
      color: '#8a7a68', fontSize: '16px', fontFamily: FONT.ui,
    }).setDepth(DEPTH.print + 3);
    return line;
  }

  private developSignature(line: Phaser.GameObjects.Text): void {
    // The blank after "Printed by:" develops into the name, like ink surfacing on paper.
    const sig = this.add.text(line.x + line.width - 40, line.y - 18, 'Mara', {
      color: '#1a0e08', fontSize: '64px', fontFamily: FONT.note,
    }).setOrigin(0, 0.5).setAlpha(0).setDepth(DEPTH.print + 4).setName('signature');
    // The signature sits at the end of the label; keep it there if the label changes width (language switch).
    const offLang = onLangChange(() => this.time.delayedCall(0, () => { if (sig.active) sig.setX(line.x + line.width - 40); }));
    sig.once('destroy', offLang);
    this.tweens.add({
      targets: sig, alpha: 1, duration: SIGNATURE_REVEAL_S * 1000, ease: 'Sine.easeIn',
      onComplete: () => this.time.delayedCall(900, () => this.unlockDoor()),
    });
  }

  // --- Phase 3: the door (Req 9.3) ---
  private unlockDoor(): void {
    this.phase = 'door';
    this.offer('ending.door', ENDING_DOOR_PROMPT_X, 690, 'door', () => this.openDoor());
  }

  private openDoor(): void {
    // Light behind the door; the door leaf swings away from its hinge edge.
    const light = this.add.rectangle(DOOR.x, DOOR.y, DOOR.w, DOOR.h, this.reducedMotion ? 0x9b725a : 0xffffff)
      .setOrigin(0, 0).setDepth(DEPTH.stations);
    const leaf = this.add.rectangle(DOOR.x + DOOR.w, DOOR.y, DOOR.w, DOOR.h, 0x24120d).setOrigin(1, 0)
      .setStrokeStyle(3, 0x5a3a2c).setDepth(DEPTH.stations + 1);
    const finish = () => { light.destroy(); this.showCredits(); };
    if (this.reducedMotion) {
      leaf.setScale(0.12, 1);
      this.time.delayedCall(900, finish);
      return;
    }
    this.tweens.add({ targets: leaf, scaleX: 0.12, duration: DOOR_OPEN_S * 1000, ease: 'Sine.easeInOut' });
    const white = this.add.rectangle(640, 360, 1280, 720, 0xffffff, 0).setDepth(200);
    this.tweens.add({
      targets: white, alpha: 1, duration: ENDING_WHITEOUT_S * 1000, delay: DOOR_OPEN_S * 700, ease: 'Sine.easeIn',
      onComplete: finish,
    });
  }

  // --- Phase 4: credits and restart (Req 9.4, 9.5) ---
  private showCredits(): void {
    this.phase = 'credits';
    this.safelight.setLevel(0);
    const W = this.cameras.main.width, H = this.cameras.main.height, cx = W / 2;
    const background = this.reducedMotion ? 0x21120d : 0xffffff;
    const ink = this.reducedMotion ? TEXT : '#1a0e08';
    const stampInk = this.reducedMotion ? '#f0a080' : '#b0231a';
    this.cameras.main.setBackgroundColor(background);
    this.add.rectangle(W / 2, H / 2, W, H, background).setDepth(201);
    const heading = this.add.text(cx, H / 2 - 120, '', { color: ink, fontSize: '56px', fontFamily: FONT.stamp }).setOrigin(0.5).setDepth(202);
    bindText(heading, () => t('title.name'), W - 120);
    const tag = this.add.text(cx, H / 2 - 20, '', { color: ink, fontSize: '40px', fontFamily: FONT.note, align: 'center' })
      .setOrigin(0.5).setDepth(202);
    bindText(tag, () => td('creditsLine', GAME_DATA.story.creditsLine), W - 160);
    const stamp = this.add.text(cx, H / 2 + 100, '', {
      color: stampInk, fontSize: '30px', fontFamily: FONT.stamp, padding: { x: 18, y: 8 },
    }).setOrigin(0.5).setAngle(-4).setDepth(203).setName('restart');
    // English stamps are upper case; Chinese has no case.
    bindText(stamp, () => { const s = td('restartLabel', GAME_DATA.story.restartLabel); return getLang() === 'en' ? s.toUpperCase() : s; });
    const box = this.add.rectangle(stamp.x, stamp.y, stamp.width, stamp.height).setAngle(-4)
      .setStrokeStyle(4, Phaser.Display.Color.HexStringToColor(stampInk).color).setDepth(203);
    const offBox = onLangChange(() => this.time.delayedCall(0, () => { if (box.active) box.setSize(stamp.width, stamp.height); }));
    box.once('destroy', offBox);
    stamp.on('pointerdown', () => { if (window.__ENDING_PROMPT__ === 'restart') this.restart(); });
    this.muteBtn.setDepth(ENDING_HUD_DEPTH);
    const restartKey = keyboardObject(this, () => td('restartLabel', GAME_DATA.story.restartLabel), () => {
      if (window.__ENDING_PROMPT__ === 'restart') this.restart();
    }, focused => { if (stamp.active) stamp.setColor(focused ? (this.reducedMotion ? '#ffe9d6' : '#68140e') : stampInk); });
    const enableRestart = () => {
      stamp.setInteractive({ useHandCursor: true });
      restartKey.hidden = false;
      this.promptButton = stamp;
      window.__ENDING_PROMPT__ = 'restart';
    };
    if (this.reducedMotion) {
      enableRestart();
      return;
    }
    this.tweens.add({ targets: tag.setAlpha(0), alpha: 1, duration: 2000, delay: 500 });
    this.tweens.add({
      targets: [stamp.setAlpha(0), box.setAlpha(0)], alpha: 1, duration: 1000, delay: 2400,
      onComplete: enableRestart,
    });
    this.muteBtn.setColor('#7a2a1a').setBackgroundColor('#ffffff');
    this.langSwitch.setTheme(LIGHT_THEME);
  }

  /** Req 9.5: a clean restart, straight back into a fresh darkroom with new state. */
  private restart(): void {
    window.__ENDING_PROMPT__ = null;
    gameState.reset();
    this.scene.start('Darkroom');
  }

  private toggleMute(): void {
    gameState.toggleMute();
    this.muteBtn.setText(gameState.muted ? '✕' : '♪');
  }
}

