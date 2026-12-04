/**
 * DarkroomScene — the single game screen.
 * The tray and detail view show the same sheet. After fixing, the detail view becomes the inspection surface.
 */
import Phaser from 'phaser';
import { gameState } from '../systems/GameState';
import {
  moveToDeveloper,
  moveToFixer,
  moveToStop,
  backOfPrint,
  tickDeveloping,
  tickFixer,
  type Sheet,
  developParamsFor,
  type DevelopParams,
} from '../systems/PaperStateMachine';
import { cropContains, overlayError } from '../systems/PrintEvaluator';
import { coveredFraction } from '../systems/dodgeGeometry';
import { GAME_DATA, puzzle } from '../data';
import { Events } from '../systems/events';
import {
  AGITATE_ROCK_PX,
  AGITATION_RATE_MULT,
  BOTTLE_MIN_FILL,
  BOTTLE_SCALE,
  RESERVE_BOTTLE_DX,
  SLOT_RECESS_ALPHA,
  TONGS_ANGLE_DEG,
  STATUS_MAX_W_PX,
  CHEM_START,
  DEPTH,
  DODGE_DISC_R_MULT,
  DODGE_TREMOR_PX,
  ROUTINE_DEVELOP_RATE,
  LIFTED_DEVELOP_RATE,
  STOP_DIP_S,
  FONT,
  LAMP_ANIM_S,
  BENCH_NOTE,
  LAYOUT,
  LABEL_PX,
  OVERLAY_CARRIER_H_PX,
  OVERLAY_CARRIER_W_PX,
  OVERLAY_TOP_ALPHA,
  COFFEE_RING,
  CUFF_LOUPE_BOX,
  LOUPE_VIEW_H_PX,
  LOUPE_VIEW_W_PX,
  OVERLAY_START_OFFSET_X_PX,
  SAFELIGHT_FADE_S,
  CONTACT_FRAME_GAP, STEP_ORDER, FRAME_REVEAL_STEP,
  DISC_ALPHA_SHADING,
  DODGE_READOUT_S,
  NOTCH_HEAT_RANGE,
} from '../config/tuning';
import { Highlights, type HighlightTarget } from '../ui/Highlights';
import { bindKeyPress } from '../ui/bindKeyPress';
import { bindObjectClick, keyboardObject, paperCorner } from '../ui/objectClick';
import { BenchNote } from '../ui/BenchNote';
import { Tips } from '../ui/Tips';
import { PrintView, type SheetLook } from '../ui/PrintView';
import { tongsJawTextures, WetPrint } from '../ui/WetPrint';
import { TutorialPulse, type TutorialTarget } from '../ui/TutorialPulse';
import { PropNames } from '../ui/PropNames';
import { DevelopmentReference } from '../ui/DevelopmentReference';
import { WatchTimer, type WatchDecision } from '../ui/WatchTimer';
import { Safelight } from '../ui/Safelight';
import { placeProp, propMeta, onCounter, anchorX, type PlacedProp } from '../stations/StationSprites';
import { getLang, onLangChange, t, td } from '../i18n';
import { bindText, setWrapped } from '../i18n/bind';
import { LangSwitch } from '../ui/LangSwitch';
import { FrameComposer } from '../photo/FrameComposer';
import { paintCoffeeStain } from '../photo/CoffeeStain';
import { LoupeView, makeCropTexture, type LoupeOptions } from '../ui/LoupeView';
import type { Rect } from '../data/types';

/** Seat-4 column and the text rows of frames 12 / 12A, read from their frame JSON (never literals). */
const layerAnchor = (frameId: string, layerId: string): { x: number; y: number } =>
  GAME_DATA.frames[frameId].layers.find((l) => l.id === layerId)!.anchor!;
const P3seat4X = layerAnchor('f12', 'seat4').x;
const P3seatNumY = layerAnchor('f12', 'seat4').y;
const P3nameY = layerAnchor('f12a', 'name4').y;

// --- Puzzle facts come from validated JSON (src/data), never literals. Req 16.1, 16.3 ---
const P1 = puzzle('p1_develop');
const P2 = puzzle('p2_dodge');
const P3 = puzzle('p3_overlay');
const P4 = puzzle('p4_reprint');
const P1_PARAMS: DevelopParams = developParamsFor(P1);
const P2_PARAMS: DevelopParams = developParamsFor(P2);
const REFLECTION_WRIST = layerAnchor(P2.frame, 'watch');
const P4_PARAMS: DevelopParams = developParamsFor(P4);
/** The clue layer a puzzle teaches (hand, reflection, mara). */
const clueLayerOf = (p: typeof P1) => p.layers.find((l) => l.clue)!;
const STORY = GAME_DATA.story;
const caption = (clueId: string): string => td(`clueBoard.${clueId}`, STORY.clueBoard[clueId]);
/** Quote marks follow the language (straight in English, curly in Chinese). */
const quoted = (s: string): string => (getLang() === 'zh' ? `“${s}”` : `"${s}"`);

/** Colours of UI text (luminance first; all ≥ 4.5:1 on their backing). Req 14.6 */
const TEXT = '#f2d9c4';
const TEXT_DIM = '#c9a690';
const INK = '#24140f';
const CROP_TAB_OFFSET_Y = -LAYOUT.printViewH / 2 - 26;
const EXPOSURE_SWITCH = { x: LAYOUT.exposeBtnX, y: LAYOUT.exposeBtnY };
const canPress = (p: Phaser.Input.Pointer): boolean => p.wasTouch || p.button === 0;

type Step = 'opening' | 'p1_develop' | 'p2_dodge' | 'p3_overlay' | 'p4_reprint' | 'ending';
type Station = 'dev' | 'stop' | 'fix';
const BATH_LABELS = { dev: 'label.developer', stop: 'label.stop', fix: 'label.fixer' } as const;
type PaperCarry = {
  x: number;
  y: number;
  press: { id: number; x: number; y: number; lifted: boolean } | null;
  dipTime: number;
};

// Inspector shape available to the acceptance test via window.__DARKROOM_STATE__
interface DarkroomStateExport {
  step: Step;
  cluesFound: string[];
  boardPins: string[];
  chemistry: number;
  reserveRevealed: boolean;
  hintTier: number;
  watchElapsed: number;
  sheetState: string | null;
  sheetDevTime: number | null;
  sheetLocation: Station | 'tongs' | 'display' | null;
  sheetDodgeCoverage: number | null;
  sheetCropW: number | null;
  overlayAligned: boolean;
  freeReprintAvailable: boolean;
  agitating: boolean;
  fixedOnDisplay: boolean;
  printBack: string | null;
  /** Contextual help is active briefly after the player asks. */
  beaconsOn: boolean;
  beaconCount: number;
  noteBody: string | null;
}

declare global {
  interface Window {
    __DARKROOM_STATE__?: DarkroomStateExport;
    __DARKROOM_READY__?: boolean;
    /** Test inspector: PNG data URL of a composited frame (e.g. 'f12a'). */
    __DARKROOM_FRAME_PNG__?: (frameId: string) => string;
  }
}

/** Board slot geometry: one slot for the opening print plus one per clue (Req 10.3). */
const BOARD_SLOTS = 6;
const BOARD_CARD_W = 224;
const BOARD_SLOT_H = 44;
const BOARD_SLOT_GAP = 6;
const boardSlotY = (i: number): number => LAYOUT.clueBoardY - 130 + i * (BOARD_SLOT_H + BOARD_SLOT_GAP);

const label = (color = TEXT, size = `${LABEL_PX}px`): Phaser.Types.GameObjects.Text.TextStyle => ({
  color, fontSize: size, fontFamily: FONT.ui,
});

export class DarkroomScene extends Phaser.Scene {
  // --- Game logic state ---
  private step: Step = 'opening';
  private sheet: Sheet | null = null;
  private carry: PaperCarry | null = null;
  private taughtDevelopment = false;
  private showP1Reference = true;
  private developmentReference: DevelopmentReference | null = null;
  private devParams: DevelopParams = P1_PARAMS;

  private dodgeCoverage = 0;
  private isDodging = false;
  private shadeIntroduced = false;
  private dodgePrepared = false;
  private dodgePointer: number | null = null;
  private dodgeKeyboard = false;
  private overlaySnapping = false;
  private cropIntroduced = false;
  private dodgeRequiredTime = P2.requiredExposureS!;
  private exposureTimer = 0;
  private isExposing = false;
  private lampBusy = false;
  private agitating = false;
  private overlayOffset = { x: OVERLAY_START_OFFSET_X_PX / OVERLAY_CARRIER_W_PX, y: 0 };
  private overlayAligned = false;
  private currentCrop: Rect = { ...P4.presetCrop! };
  private freeReprintAvailable = false;
  private lastLook: SheetLook | null = null;
  private lastLookWithClue = true;
  /** A fixed sheet is on display and can be turned over (Req 1.10). */
  private fixedOnDisplay = false;
  private pendingInspection: Sheet | null = null;
  private inspectionLit = false;
  private finalPrintInspected = false;
  private showingBack = false;
  private printCorner!: Phaser.GameObjects.Triangle;
  private printGrip!: Phaser.GameObjects.Zone;
  private turnKey!: HTMLButtonElement;
  private inspectSurface!: Phaser.GameObjects.Zone;
  private inspectKey!: HTMLButtonElement;
  private overlayPin: Phaser.GameObjects.Image | null = null;
  private pinKey!: HTMLButtonElement;
  private upperNegative!: Phaser.GameObjects.Image;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Visual objects ---
  private highlights!: Highlights;
  private note!: BenchNote;
  private tips!: Tips;
  private names!: PropNames;
  private beacons = new Map<string, HighlightTarget[]>();
  private beaconsOn = false;
  private beaconExpiry: Phaser.Time.TimerEvent | null = null;
  private knocks = 0;
  private hintSlip: { view: Phaser.GameObjects.Container; expiry: Phaser.Time.TimerEvent } | null = null;
  private readoutT = 0;
  private dragArrow: Phaser.GameObjects.Text | null = null;
  private cropArrow!: Phaser.GameObjects.Text;
  private view!: PrintView;
  private watch!: WatchTimer;
  private darkness!: Phaser.GameObjects.Rectangle;
  private safelight!: Safelight;
  private safelightTween = { v: 0 };
  private glow!: Phaser.GameObjects.Image;
  private lampCone!: Phaser.GameObjects.Graphics;
  private exposeConnector!: Phaser.GameObjects.Graphics;
  private dodgeSurface!: Phaser.GameObjects.Zone;
  private dodgeCue!: Phaser.GameObjects.Text;
  private dodgeKey!: HTMLButtonElement;
  private reflectionLoupe!: Phaser.GameObjects.Text;
  private reflectionSpot!: Phaser.GameObjects.Arc;
  private reflectionKey!: HTMLButtonElement;
  private enlarger!: Phaser.GameObjects.Image;
  private exposeBtn!: Phaser.GameObjects.Text;
  private exposeKey!: HTMLButtonElement;
  private trays: Record<Station, Phaser.GameObjects.Image> = {} as Record<Station, Phaser.GameObjects.Image>;
  private trayPrint!: WetPrint;
  private sheetGrip!: Phaser.GameObjects.Zone;
  private tongs!: Phaser.GameObjects.Image;
  private lowerJaw!: Phaser.GameObjects.Image;
  private gripKey!: HTMLButtonElement;
  private readonly bathKeys = new Map<Station, HTMLButtonElement>();
  private printCue!: Phaser.GameObjects.Text;
  private cueAnnouncement!: HTMLDivElement;
  private statusFn: (() => string) | null = null;
  private captionKey = '';
  private noteFn: (() => string) | null = null;
  private board!: Phaser.GameObjects.Image;
  private boardCount = 0;
  private boardSlots: PlacedProp[] = [];
  private slotRecesses: Phaser.GameObjects.Rectangle[] = [];
  private contactSheet!: Phaser.GameObjects.Image;
  private contactImages!: Phaser.GameObjects.Image[];
  private loupeStation!: Phaser.GameObjects.Image;
  private chemFill!: Phaser.GameObjects.Image;
  private chemMeniscus!: Phaser.GameObjects.Rectangle;
  private chemBottle!: Phaser.GameObjects.Image;
  private reserveBottle: Phaser.GameObjects.Image | null = null;
  private langSwitch!: LangSwitch;
  private viewCaption!: Phaser.GameObjects.Text;
  private viewNote!: Phaser.GameObjects.Text;
  private edgeNote: Phaser.GameObjects.Text | null = null;
  private tapes: Phaser.GameObjects.Image[] = [];
  private cropHandle!: Phaser.GameObjects.Rectangle;
  private dodgeDisc!: Phaser.GameObjects.Arc;
  private discShadow: Phaser.GameObjects.Arc | null = null;
  private cropGuide: Phaser.GameObjects.Graphics | null = null;
  private statusLabel!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private doorZone!: Phaser.GameObjects.Zone;
  private overlayCarrierArea!: Phaser.GameObjects.Container;
  private onReset = (): void => {
    this.step = 'opening';
    this.overlayAligned = false;
    this.freeReprintAvailable = false;
  };

  constructor() {
    super('Darkroom');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x000000);
    this.step = 'opening';
    this.sheet = null;
    this.carry = null;
    this.lampBusy = false;
    this.isExposing = false;
    this.isDodging = false;
    this.shadeIntroduced = false;
    this.overlaySnapping = false;
    this.cropIntroduced = false;
    this.agitating = false;
    this.taughtDevelopment = false;
    this.boardCount = 0;
    this.boardSlots = [];
    this.slotRecesses = [];
    this.dodgePrepared = false;
    this.dodgePointer = null;
    this.dodgeKeyboard = false;
    this.tapes = [];
    this.reserveBottle = null;
    this.loupeView = null;
    this.edgeNote = null;
    this.discShadow = null;
    this.cropGuide = null;
    this.overlayPin = null;
    this.beaconExpiry = null;
    this.overlayAligned = false;
    this.freeReprintAvailable = false;
    this.lastLook = null;
    this.fixedOnDisplay = false;
    this.pendingInspection = null;
    this.inspectionLit = false;
    this.showP1Reference = true;
    this.developmentReference = null;
    this.finalPrintInspected = false;
    this.showingBack = false;
    this.currentCrop = { ...P4.presetCrop! };
    gameState.advanceStep('opening');

    this.statusFn = null; this.noteFn = null; this.captionKey = '';
    this.beacons = new Map(); this.beaconsOn = false; this.knocks = 0; this.dragArrow = null;
    this.highlights = new Highlights(this);
    this.tips = new Tips(this);
    this.note = new BenchNote(this);
    this.names = new PropNames(this, () => (this.darkness?.alpha ?? 1) < 0.65 && !this.note.waiting && !this.loupeView);
    this.buildLayout();
    this.names.placeAfterControls();
    new TutorialPulse(this, DEPTH.hud - 1, () => this.tutorialTarget());
    this.startOpeningHook();
    this.setupMute();
    // Language selector: reachable at any time; switching re-renders text only (no scene restart, no state change).
    this.langSwitch = new LangSwitch(this);
    const offLang = onLangChange(() => this.onLanguageChanged());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offLang();
      this.hintSlip = null;
    });
    bindKeyPress(this.input.keyboard, 'M', () => this.toggleMute());
    bindKeyPress(this.input.keyboard, 'H', () => this.requestHint());
    bindKeyPress(this.input.keyboard, 'F', () => this.toggleBack());
    bindKeyPress(this.input.keyboard, 'ESC', () => this.returnSheet());
    bindKeyPress(this.input.keyboard, 'ENTER', () => {
      if (this.step === 'p3_overlay') this.onPinOverlay();
      else this.inspectPrint();
    });
    const releaseHeldActions = () => {
      this.agitating = false;
      this.isDodging = false;
      this.dodgePointer = null;
    };
    const cancelHeldActions = () => { releaseHeldActions(); this.dodgeKeyboard = false; this.returnSheet(); };
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dodgePointer === null || this.dodgePointer === p.id) releaseHeldActions();
      this.releaseSheet(p);
    });
    this.input.on('pointerupoutside', cancelHeldActions);
    this.game.events.on(Phaser.Core.Events.BLUR, cancelHeldActions);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, cancelHeldActions);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onPointerMove(p));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.carry && !this.carry.press && (p.wasTouch || p.button === 0)
        && (this.stationAt(p.x, p.y) || this.view.bounds.contains(p.x, p.y))) {
        this.carry.press = { id: p.id, x: p.x, y: p.y, lifted: true };
        this.carry.x = p.x; this.carry.y = p.y;
      }
    });

    // On game reset (from EndingScene) clear local scene state; remove the listener with the scene.
    gameState.emitter.on(Events.GAME_RESET, this.onReset);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => gameState.emitter.off(Events.GAME_RESET, this.onReset));

    const composer = new FrameComposer(this);
    window.__DARKROOM_FRAME_PNG__ = (id: string): string =>
      (this.textures.get(composer.compose(id)).getSourceImage() as HTMLCanvasElement).toDataURL('image/png');

    this.publishState();
  }

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    // Keep rendering and language input live while the player reads a required card or examines the loupe.
    const playing = !this.note.waiting && !this.loupeView;
    if (playing) this.tickPlay(dt);

    this.cropArrow.setVisible(this.cropHandle.visible);
    this.exposeConnector.setVisible(this.canExpose() || this.dodgePrepared && !this.loupeView);
    this.updateSheetVisuals();
    this.names.update();
    this.updateWatch(playing);
    this.publishState();
  }

  private updateWatch(playing: boolean): void {
    const developing = this.sheet?.state === 'developing';
    let elapsed = this.sheet?.devTime ?? gameState.watchElapsed;
    let decision: WatchDecision | null = null;
    if (playing && this.step === 'p1_develop' && developing) {
      const { peakStart, peakEnd } = clueLayerOf(P1);
      decision = 'timing';
      if (!this.carry) {
        if (elapsed > peakEnd) decision = 'late';
        else if (elapsed >= peakStart) decision = 'transfer';
      }
    } else if (playing && this.step === 'p2_dodge' && this.isExposing) {
      const { min, max } = clueLayerOf(P2).dodge!;
      elapsed = this.exposureTimer;
      this.dodgeCue.setVisible(this.dodgeCoverage < min);
      decision = 'timing';
      if (this.dodgeCoverage > max) decision = 'over';
      else if (this.isDodging && this.dodgeCoverage >= min) decision = 'release';
    }
    this.watch.update(elapsed, playing && developing, decision);
  }

  private tutorialTarget(): TutorialTarget | null {
    const button = (id: string, text: Phaser.GameObjects.Text): TutorialTarget => ({ id, bounds: text.getBounds(), shape: 'button' });
    if (this.loupeView) return button('loupe-close', this.loupeView.closeTarget);
    const action = this.note.actionTarget;
    if (action) {
      if (this.dodgePrepared) return { id: 'p2-lamp', bounds: action.getBounds(), shape: 'switch' };
      return button(`${this.step}-action`, action);
    }
    if (this.lampBusy) return null;
    if (this.isExposing) {
      return this.shadeIntroduced ? null : { id: 'shade', bounds: this.view.bounds };
    }
    if (this.carry) {
      const bath = this.nextBath();
      return bath ? { id: `bath-${bath}`, bounds: this.trays[bath].getBounds(), shape: 'tray' } : null;
    }
    if (this.printGrip.visible) return { id: `lift-${this.sheetStation}`, bounds: this.view.bounds };
    if ((this.pendingInspection || this.finalPrintInspected) && this.showingBack && this.printCorner.visible) {
      return { id: 'turn-front', bounds: this.printCorner.getBounds(), shape: 'crease' };
    }
    if ((this.pendingInspection || this.finalPrintInspected) && this.inspectSurface.visible) {
      return { id: this.finalPrintInspected ? 'deliver' : 'inspect', bounds: this.view.bounds };
    }
    if (this.step === 'p1_develop' && this.canOpenLoupe() && !this.canExpose()) {
      return { id: 'contact-sheet', bounds: this.contactSheet.getBounds() };
    }
    if (this.step === 'p3_overlay' && this.overlayCarrierArea.visible) {
      if (this.overlaySnapping || this.upperNegative.input?.dragState) return null;
      if (this.overlayPin) return { id: 'pin', bounds: this.overlayPin.getBounds(), shape: 'round' };
      if (!this.overlayAligned) return { id: 'negative', bounds: this.upperNegative.getBounds() };
    }
    if (this.canDragCrop()) {
      if (this.cropHandle.input?.dragState) return null;
      if (!this.cropIntroduced) return { id: 'crop', bounds: this.cropHandle.getBounds(), shape: 'rail' };
    }
    return this.canExpose() ? { id: `${this.step}-expose`, bounds: this.exposeBtn.getBounds(), shape: 'switch' } : null;
  }

  private tickPlay(dt: number): void {
    gameState.hintDirector.tick(dt);
    gameState.tickWatch(dt);

    if (this.sheet && this.sheet.state === 'developing') {
      const routine = this.step === 'opening' || this.routinePrint;
      const complete = this.routineDevTime;
      const rate = (routine ? ROUTINE_DEVELOP_RATE : 1) * (this.carry ? LIFTED_DEVELOP_RATE : 1)
        * (this.agitating ? AGITATION_RATE_MULT : 1);
      // The rehearsal and routine prints can wait at full development. P1 still depends on timing.
      const seconds = routine ? Math.min(dt * rate, Math.max(0, complete - this.sheet.devTime)) : dt * rate;
      if (seconds > 0) this.sheet = tickDeveloping(this.sheet, seconds, false, this.devParams);
      if (this.sheet.state === 'ruined') this.onSheetRuined();
      else if (this.carry?.press?.lifted && this.stationAt(this.carry.x, this.carry.y) === 'stop') {
        this.carry.dipTime += dt;
        if (this.carry.dipTime >= STOP_DIP_S) this.stopSheet();
      } else if (this.carry) this.carry.dipTime = 0;
    } else if (this.sheet && this.sheet.state === 'fixing') {
      this.sheet = tickFixer(this.sheet, dt);
      if (this.sheet.state === 'fixed') this.onSheetFixed();
    }

    // Dodge exposure timer (Req 6.2)
    if (this.isExposing && this.step === 'p2_dodge') {
      const exposedS = Math.min(dt, this.dodgeRequiredTime - this.exposureTimer);
      this.exposureTimer += exposedS;
      const shaded = this.isDodging ? coveredFraction(this.discGeom(), this.regionGeom()) : 0;
      this.dodgeCoverage = Math.min(1, this.dodgeCoverage + (shaded * exposedS) / this.dodgeRequiredTime);
      if (this.exposureTimer >= this.dodgeRequiredTime) {
        this.endExposure();
        return;
      }

      // The aiming ring fills only when this frame contributes shade to the readout.
      this.dodgeDisc.setFillStyle(shaded > 0 ? 0x000000 : undefined, DISC_ALPHA_SHADING);
      this.readoutT += dt;
      if (this.readoutT >= DODGE_READOUT_S) {
        this.readoutT = 0;
        this.say('status.p2.live', { pct: Math.round(this.dodgeCoverage * 100) });
      }
    }
  }

  // ----------------------------------------------------------------
  // State inspector — updated every frame for the acceptance test
  // ----------------------------------------------------------------
  private publishState(): void {
    window.__DARKROOM_STATE__ = {
      step: this.step,
      cluesFound: gameState.clueGraph.foundClues(),
      boardPins: [...gameState.boardPins],
      chemistry: gameState.chemistry.amount,
      reserveRevealed: gameState.chemistry.reserveRevealed,
      hintTier: gameState.hintDirector.currentTier(),
      watchElapsed: gameState.watchElapsed,
      sheetState: this.sheet?.state ?? null,
      sheetDevTime: this.sheet?.devTime ?? null,
      sheetLocation: this.carry ? 'tongs' : this.sheetStation ?? (this.fixedOnDisplay ? 'display' : null),
      sheetDodgeCoverage: this.sheet?.dodgeCoverage ?? null,
      sheetCropW: this.sheet?.crop.w ?? null,
      overlayAligned: this.overlayAligned,
      freeReprintAvailable: this.freeReprintAvailable,
      agitating: this.agitating,
      fixedOnDisplay: this.fixedOnDisplay,
      printBack: this.view?.backLine ?? null,
      beaconsOn: this.beaconsOn,
      beaconCount: this.beacons.size,
      noteBody: this.note?.text() ?? null,
    };
  }

  // ----------------------------------------------------------------
  // Layout: everything stands on the room_bg counter top (y≈425–535)
  // ----------------------------------------------------------------
  private buildLayout(): void {
    const W = this.cameras.main.width;
    const H = this.cameras.main.height;

    this.add.image(0, 0, 'room_bg').setOrigin(0, 0).setDisplaySize(W, H).setDepth(DEPTH.room);

    this.buildSafelight(W, H);
    this.buildBoard();
    this.buildContactSheet();
    this.buildLoupe();
    this.buildTrays();
    this.buildEnlarger();
    this.buildChemBottle();
    this.buildDoor();
    this.overlayCarrierArea = this.buildOverlayCarrier();
    this.watch = new WatchTimer(this, this.reducedMotion);
    this.names.focus(this.names.attach(this.watch.target, () => t('label.time')));

    // The print / easel window on the wall.
    this.view = new PrintView(this, {
      cx: LAYOUT.printViewX, cy: LAYOUT.printViewY, w: LAYOUT.printViewW, h: LAYOUT.printViewH,
    });
    const vTop = LAYOUT.printViewY - LAYOUT.printViewH / 2;
    const vBottom = LAYOUT.printViewY + LAYOUT.printViewH / 2;
    this.viewCaption = this.add.text(LAYOUT.printViewX, vTop - 20, '', label(TEXT))
      .setOrigin(0.5).setDepth(DEPTH.print + 6);
    this.viewNote = this.add.text(LAYOUT.printViewX, vBottom + 20, '', { ...label(TEXT_DIM), fontFamily: FONT.note, fontSize: '22px', align: 'center' })
      .setOrigin(0.5).setDepth(DEPTH.print + 6);
    this.printCue = this.add.text(LAYOUT.printViewX, vBottom + 12, '', { ...label(TEXT, '20px'), align: 'center', lineSpacing: 3 })
      .setOrigin(0.5, 0).setDepth(DEPTH.safelight + 5).setName('printCue').setVisible(false);
    this.cueAnnouncement = document.createElement('div');
    this.cueAnnouncement.className = 'object-key';
    this.cueAnnouncement.setAttribute('role', 'status');
    this.game.canvas.parentElement!.append(this.cueAnnouncement);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cueAnnouncement.remove());

    const print = this.view.bounds;
    this.printGrip = this.add.zone(print.centerX, print.centerY, print.width, print.height)
      .setDepth(DEPTH.print + 6).setInteractive({ cursor: 'grab' }).setVisible(false);
    this.inspectSurface = this.add.zone(print.centerX, print.centerY, print.width, print.height)
      .setDepth(DEPTH.print + 6).setInteractive({ useHandCursor: true }).setVisible(false);
    bindObjectClick(this.inspectSurface, () => this.inspectPrint());
    this.highlights.attachHover(this.inspectSurface, this.view.photoLayers, () => this.fixedOnDisplay && this.canInspectPrint());
    this.tips.attach(this.inspectSurface, () => this.inspectLabel());
    this.inspectKey = keyboardObject(this, () => this.inspectLabel(), () => this.inspectPrint(),
      (focused) => this.highlights.set('focusInspect', focused ? this.view.photoLayers : []));
    this.printCorner = paperCorner(this, print.right, print.bottom, DEPTH.print + 7);
    this.printCorner.input!.cursor = 'pointer';
    bindObjectClick(this.printCorner, () => this.toggleBack());
    this.highlights.attachHover(this.printCorner, [this.printCorner], () => this.canTurnPrint());
    this.tips.attach(this.printCorner, () => t(this.showingBack ? 'tip.turnBack' : 'tip.turn'));
    this.turnKey = keyboardObject(this, () => t(this.showingBack ? 'tip.turnBack' : 'tip.turn'), () => this.toggleBack(),
      (focused) => this.highlights.set('focusTurn', focused ? [this.printCorner] : []));
    this.exposeKey = keyboardObject(this, () => this.canExpose() ? this.exposeActionLabel() : t('label.enlarger'), () => this.onExpose(),
      (focused) => this.highlights.set('focusExpose', focused && this.canExpose() ? [this.enlarger, this.exposeBtn] : []));
    this.names.focus(this.names.attach(this.enlarger, () => t('label.enlarger')), this.exposeKey, true);
    this.pinKey = keyboardObject(this, () => t('tip.pin'), () => this.onPinOverlay(),
      (focused) => this.highlights.set('focusPin', focused && this.overlayPin ? [this.overlayPin] : []));

    this.trayPrint = new WetPrint(this);
    this.sheetGrip = this.add.zone(0, 0, 94, 29).setDepth(DEPTH.stations + 6)
      .setInteractive({ cursor: 'grab' }).setVisible(false);
    const tm = propMeta('st_tongs');
    const jaws = tongsJawTextures(this);
    const jaw = (key: string) => this.add.image(0, 0, key).setDisplaySize(tm.w, tm.h)
      .setOrigin((tm.anchors.tip[0] + 6) / tm.w, (tm.anchors.tip[1] + 2.5) / tm.h).setVisible(false);
    this.lowerJaw = jaw(jaws.lower);
    this.tongs = jaw(jaws.upper).setInteractive({ pixelPerfect: true, alphaTolerance: 32, cursor: 'grab' });
    for (const grip of [this.printGrip, this.sheetGrip, this.tongs]) {
      grip.on('pointerdown', (p: Phaser.Input.Pointer) => this.pickUpSheet(p));
      this.highlights.attachHover(grip, grip === this.printGrip ? this.view.photoLayers : [this.tongs],
        () => this.canCarrySheet() && !this.carry);
      if (grip !== this.tongs) {
        this.tips.attach(grip, () => t('tip.lift'), () => this.step !== 'opening' && this.canCarrySheet() && !this.carry);
      }
    }
    this.gripKey = keyboardObject(this, () => t('tip.lift'), () => {
      if (this.carry) this.returnSheet();
      else this.pickUpSheet();
    }, (focused) => this.highlights.set('focusTongs', focused ? [this.tongs, ...this.view.photoLayers] : []));
    this.names.focus(this.names.attach(this.tongs, () => t('label.tongs'), true), this.gripKey, true);
    this.gripKey.parentElement!.append(...this.bathKeys.values());

    this.buildLamp();
    this.buildDodgeControls(print);
    this.buildReflectionLoupe(print);

    // Crop handle (puzzle 4)
    this.cropHandle = this.add.rectangle(0, LAYOUT.printViewY, 14, LAYOUT.printViewH + 24, 0xf0c9a8)
      .setStrokeStyle(2, 0x24140f).setDepth(DEPTH.print + 11)
      .setVisible(false);
    // The handle shows its gesture: a double arrow above it, visible only while it can be dragged.
    this.cropArrow = this.add.text(0, 0, '◀ ▶', { ...label('#ffe9d6', '18px'), backgroundColor: '#5a2214', padding: { x: 6, y: 2 } })
      .setOrigin(0.5).setDepth(DEPTH.print + 11).setVisible(false);
    // Both grips use the rail's drag state and grab offset. The gap between them stays non-interactive.
    const railHit = new Phaser.Geom.Rectangle(0, 0, this.cropHandle.width, this.cropHandle.height);
    const tabHit = new Phaser.Geom.Rectangle(
      this.cropHandle.displayOriginX - this.cropArrow.displayOriginX,
      this.cropHandle.displayOriginY + CROP_TAB_OFFSET_Y - this.cropArrow.displayOriginY,
      this.cropArrow.width,
      this.cropArrow.height,
    );
    this.cropHandle.setInteractive({
      hitArea: railHit,
      hitAreaCallback: (rail: Phaser.Geom.Rectangle, x: number, y: number) => rail.contains(x, y) || tabHit.contains(x, y),
      cursor: 'ew-resize',
      draggable: true,
    });
    this.tips.attach(this.cropHandle, () => t('tip.crop'));
    this.cropHandle.on('dragstart', () => this.tips.hide());
    this.cropHandle.on('drag', (_: Phaser.Input.Pointer, dragX: number) => this.onCropDrag(dragX));
    this.highlights.attachHover(this.cropHandle, [this.cropHandle, this.cropArrow], () => this.canDragCrop());

    // HUD
    this.statusLabel = this.add.text(W / 2, H - 4, '', {
      ...label(TEXT), backgroundColor: '#140a07e6', padding: { x: 8, y: 3 }, align: 'center',
    }).setOrigin(0.5, 1).setDepth(DEPTH.status).setName('roomStatus');

    // Darkness over everything but the HUD until the safelight comes up. Req 4.3
    this.darkness = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 1).setDepth(DEPTH.darkness);
  }

  /** Safelight: a final multiply layer (ambience only, shader with canvas fallback) plus an additive bloom at the lamp. tech.md */
  private buildSafelight(_W: number, _H: number): void {
    this.safelight = new Safelight(this, { x: LAYOUT.safelightX, y: LAYOUT.safelightY });
    const gk = 'safelight_glow';
    if (!this.textures.exists(gk)) {
      const t = this.textures.createCanvas(gk, 400, 400)!;
      const c = t.getContext();
      const grd = c.createRadialGradient(200, 200, 4, 200, 200, 200);
      grd.addColorStop(0, 'rgba(255,90,70,0.9)');
      grd.addColorStop(0.35, 'rgba(255,50,40,0.35)');
      grd.addColorStop(1, 'rgba(255,0,0,0)');
      c.fillStyle = grd; c.fillRect(0, 0, 400, 400);
      t.refresh();
    }
    this.glow = this.add.image(LAYOUT.safelightX, LAYOUT.safelightY + 12, gk).setDepth(DEPTH.glow)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  }

  // ----------------------------------------------------------------
  // Station builders
  // ----------------------------------------------------------------
  private buildTrays(): void {
    const trayY = onCounter('st_tray_dev'); // all three trays share one footprint, so one base line
    const defs: Array<[Station, number]> = [
      ['dev', LAYOUT.trayDevX],
      ['stop', LAYOUT.trayStopX],
      ['fix', LAYOUT.trayFixX],
    ];
    for (const [id, x] of defs) {
      // Three rendered enamel trays with different liquids (dark developer, clear stop bath, pale milky fixer).
      const tray = placeProp(this, `st_tray_${id}`, x, trayY).img.setInteractive();
      this.trays[id] = tray;
      const nameKey = BATH_LABELS[id];
      const key = keyboardObject(this, () => t(this.carry ? `bath.keyboard.${id}` : nameKey), () => {
        if (this.carry) {
          this.dropSheet(id);
          if (this.canCarrySheet()) this.gripKey.focus();
          else key.blur();
        }
      }, (focused) => this.highlights.set(`focusBath-${id}`, focused ? [tray] : []));
      this.names.focus(this.names.attach(tray, () => t(nameKey), true), key, true);
      this.bathKeys.set(id, key);
      this.highlights.attachHover(tray, [tray], () => !this.carry && id === 'dev' && this.sheetStation === 'dev');
      tray.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if ((p.wasTouch || p.button === 0) && this.canCarrySheet() && !this.carry && this.sheetStation !== id) {
          this.sayBriefly('status.pickUpFirst');
        }
      });
    }
    this.trays.dev.on('pointerdown', () => {
      if (!this.carry && this.sheetStation === 'dev' && !this.note.waiting && !this.loupeView) {
        this.agitating = true;
        this.onPlayerInput();
      }
    });
  }

  private exposeActionLabel(): string {
    return t(this.step === 'p2_dodge' ? 'btn.prepareExposure' : 'btn.expose');
  }

  private buildEnlarger(): void {
    this.enlarger = placeProp(this, 'st_enlarger', LAYOUT.enlargerX, onCounter('st_enlarger')).img;
    this.enlarger.setInteractive({ pixelPerfect: true, alphaTolerance: 32 });
    bindObjectClick(this.enlarger, () => this.dodgePrepared ? this.note.runAction() : this.onExpose());

    const { x, y } = EXPOSURE_SWITCH;
    const lens = anchorX('st_enlarger', 'lens', LAYOUT.enlargerX);
    this.exposeConnector = this.add.graphics().setDepth(DEPTH.safelight + 2).setVisible(false);
    this.exposeConnector.lineStyle(2, 0xeabe88, 0.88).lineBetween(lens + 15, y, x, y);
    this.exposeConnector.fillStyle(0xf4d9a9).fillCircle(lens + 15, y, 3);
    this.exposeBtn = this.add.text(x, y, this.exposeActionLabel(), {
      ...label('#26130e', '23px'), backgroundColor: '#f8e2bb', padding: { x: 13, y: 10 },
    }).setOrigin(0, 0.5).setDepth(DEPTH.status).setInteractive({ useHandCursor: true }).setName('exposeBtn').setVisible(false);
    bindText(this.exposeBtn, () => this.exposeActionLabel());
    bindObjectClick(this.exposeBtn, () => this.onExpose());
    this.highlights.attachHover(this.enlarger, [this.enlarger, this.exposeBtn], () => this.canExpose());
    this.highlights.attachHover(this.exposeBtn, [this.enlarger, this.exposeBtn], () => this.canExpose());
  }

  private buildLamp(): void {
    const em = propMeta('st_enlarger');
    const spriteTop = this.enlarger.getTopLeft().y;
    const lensY = spriteTop + em.anchors.lens[1];
    const easelY = spriteTop + em.anchors.easel[1];
    const lensX = anchorX('st_enlarger', 'lens', LAYOUT.enlargerX);
    const easelX = anchorX('st_enlarger', 'easel', LAYOUT.enlargerX);
    // Positive, scene-space points connect the lens to the light on the baseboard.
    this.lampCone = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.safelight + 1).setAlpha(0);
    for (const [width, opacity] of [[62, 0.13], [46, 0.12], [30, 0.10]]) {
      this.lampCone.fillStyle(0xffd4ab, opacity).fillPoints([
        { x: lensX - 8, y: lensY }, { x: lensX + 8, y: lensY },
        { x: easelX + width, y: easelY }, { x: easelX - width, y: easelY },
      ], true);
    }
    this.lampCone.fillStyle(0xffc29c, 0.36).fillEllipse(easelX, easelY, 109, 17);
    this.lampCone.fillStyle(0xffe7ca, 0.88).fillEllipse(lensX, lensY, 20, 6);
  }

  private buildDodgeControls(print: Phaser.Geom.Rectangle): void {
    this.dodgeDisc = this.add.circle(0, 0, 10)
      .setStrokeStyle(3, 0xffe3c8, 1).setDepth(DEPTH.print + 10).setVisible(false);
    this.dodgeSurface = this.add.zone(print.centerX, print.centerY, print.width, print.height)
      .setDepth(DEPTH.print + 11).setInteractive({ cursor: 'crosshair' }).setVisible(false);
    this.dodgeSurface.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      if (!this.isExposing || !canPress(p) || this.isDodging) return;
      event.stopPropagation();
      this.dodgePointer = p.id;
      this.isDodging = true;
      this.shadeIntroduced = true;
      this.aimDodge(p.x, p.y, !this.reducedMotion);
      this.onPlayerInput();
    });
    this.dodgeCue = this.add.text(print.centerX, print.bottom + 15, '', {
      ...label('#fff0da', '22px'), backgroundColor: '#34170f', padding: { x: 10, y: 5 },
    }).setOrigin(0.5, 0).setDepth(DEPTH.status).setName('dodgeCue').setVisible(false);
    bindText(this.dodgeCue, () => t(this.dodgeKeyboard ? 'cue.dodgeKeys' : 'cue.dodge'));
    this.dodgeKey = keyboardObject(this, () => t('cue.dodgeKeys'), () => {}, (focused) => {
      if (!this.isExposing) return;
      this.dodgeKeyboard = focused;
      if (!focused && this.dodgePointer === null) this.isDodging = false;
      this.dodgeCue.setText(t(focused ? 'cue.dodgeKeys' : 'cue.dodge'));
    });
    this.dodgeKey.addEventListener('keydown', (e) => {
      if (!this.isExposing || this.dodgePointer !== null) return;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] };
      const move = moves[e.key];
      if (!move && e.code !== 'Space') return;
      e.preventDefault();
      if (move) this.aimDodge(this.dodgeDisc.x + move[0], this.dodgeDisc.y + move[1], false);
      else if (!e.repeat) {
        this.isDodging = true;
        this.shadeIntroduced = true;
        this.onPlayerInput();
      }
    });
    this.dodgeKey.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && this.dodgePointer === null) {
        e.preventDefault();
        this.isDodging = false;
      }
    });
  }

  private buildReflectionLoupe(print: Phaser.Geom.Rectangle): void {
    const x = print.x + print.width * REFLECTION_WRIST.x;
    const y = print.y + print.height * REFLECTION_WRIST.y;
    this.reflectionSpot = this.add.circle(x, y, 9, 0x14100d, 0)
      .setStrokeStyle(1.5, 0xe9ca9a, 0.66).setDepth(DEPTH.status + 2)
      .setInteractive(new Phaser.Geom.Circle(9, 9, 20), Phaser.Geom.Circle.Contains).setVisible(false);
    this.reflectionSpot.input!.cursor = 'zoom-in';
    this.reflectionLoupe = this.add.text(x + 26, y + 17, '', {
      ...label('#fff1dc', '18px'), backgroundColor: '#36241d', padding: { x: 8, y: 5 },
    }).setOrigin(0, 0.5).setDepth(DEPTH.status + 2).setInteractive({ useHandCursor: true })
      .setName('reflectionLoupe').setVisible(false);
    const open = () => this.magnifyReflection();
    bindText(this.reflectionLoupe, () => t('btn.magnifyReflection'));
    bindObjectClick(this.reflectionLoupe, open);
    bindObjectClick(this.reflectionSpot, open);
    this.reflectionKey = keyboardObject(this, () => t('btn.magnifyReflection'), open, focused => {
      if (this.reflectionLoupe.active) this.reflectionLoupe.setBackgroundColor(focused ? '#6f482c' : '#36241d');
    });
  }

  private canMagnifyReflection(): boolean {
    return this.step === 'p2_dodge' && this.inspectionLit && this.fixedOnDisplay && !this.showingBack
      && gameState.clueGraph.isFound('clue_cracked_watch') && !this.loupeView;
  }

  private magnifyReflection(): void {
    if (!this.canMagnifyReflection()) return;
    const { w, h } = GAME_DATA.frames[P2.frame].size;
    const radius = 59;
    const box = {
      x: REFLECTION_WRIST.x - radius / w, y: REFLECTION_WRIST.y - radius / h,
      w: 2 * radius / w, h: 2 * radius / h,
    };
    const size = LOUPE_VIEW_H_PX - 40;
    const key = new FrameComposer(this).composeWatchDetail(P2.frame, box, size);
    this.onPlayerInput();
    this.openLoupe({ textureKey: key, w: size, h: size, whiteLight: true, closeLabel: () => t('btn.loupeDown') });
  }

  private buildChemBottle(): void {
    const x = LAYOUT.chemBottleX, y = onCounter('st_bottle_empty', BOTTLE_SCALE);
    // Rendered amber bottle: an empty-glass image under, the full-glass image cropped to the liquid level over it.
    // The liquid level IS the chemistry readout. Req 2.1, 12.1
    const bm = propMeta('st_bottle_empty');
    const sc = BOTTLE_SCALE;
    const shadowAt = placeProp(this, 'st_bottle_empty', x, y, DEPTH.stations, sc);
    const bx = shadowAt.img.x;   // the sprite is lopsided (perspective), so the fill layers follow it, not the placement point
    this.chemBottle = shadowAt.img.setInteractive();
    this.names.focus(this.names.attach(this.chemBottle, () => t('label.chemistry'), true));
    this.chemFill = this.add.image(bx, y, 'st_bottle_full').setDisplaySize(bm.w * sc, bm.h * sc).setDepth(DEPTH.stations + 1);
    this.chemMeniscus = this.add.rectangle(bx, y, (bm.w * 0.5) * sc, 2, 0xffe9d6, 0.55).setDepth(DEPTH.stations + 2);
    this.updateChemDisplay();
  }

  private buildBoard(): void {
    const { clueBoardX: x, clueBoardY: y } = LAYOUT;
    // Rendered cork board in a wooden frame; each empty slot is four strips of masking tape marking where a card goes.
    this.board = placeProp(this, 'st_board', x, y).img.setInteractive();
    this.names.focus(this.names.attach(this.board, () => t('label.evidence')));
    for (let i = 0; i < BOARD_SLOTS; i++) {
      // A faint recess behind the tape corners so an empty slot reads as a place waiting for a card (luminance, not colour).
      this.slotRecesses[i] = this.add.rectangle(x, boardSlotY(i) + BOARD_SLOT_H / 2, BOARD_CARD_W - 4, BOARD_SLOT_H - 4, 0x000000, SLOT_RECESS_ALPHA).setDepth(DEPTH.stations + 1);
      this.boardSlots[i] = placeProp(this, 'st_slot', x, boardSlotY(i) + BOARD_SLOT_H / 2, DEPTH.stations + 1);
    }
  }

  private buildContactSheet(): void {
    const x = LAYOUT.contactSheetX, y = onCounter('st_contact_sheet');
    this.contactSheet = placeProp(this, 'st_contact_sheet', x, y).img;
    // Five real composited frames, shrunk. Req 13.3. The sheet lies flat on the bench, so the frames are drawn onto the
    // film strip's four corners as rendered in perspective (an affine map from the Blender anchors), not as upright
    // thumbnails. The stain on 14A follows the same perspective as the photograph.
    const sm = propMeta('st_contact_sheet');
    const sprite = this.contactSheet;
    const S = 2; // canvas pixels per logical pixel
    if (this.textures.exists('contact_strip')) this.textures.remove('contact_strip'); // the scene is rebuilt on "Develop again"
    const cv = this.textures.createCanvas('contact_strip', Math.round(sm.w * S), Math.round(sm.h * S))!;
    const ctx = cv.getContext();
    const [tl, tr, bl] = [sm.anchors.strip_tl, sm.anchors.strip_tr, sm.anchors.strip_bl];
    const FW = 1000, FH = 200; // strip space: 5 frames of 200 wide, 1 high
    ctx.setTransform((tr[0] - tl[0]) * S / FW, (tr[1] - tl[1]) * S / FW, (bl[0] - tl[0]) * S / FH, (bl[1] - tl[1]) * S / FH, tl[0] * S, tl[1] * S);
    this.paintContactStrip = () => {
      ctx.clearRect(0, 0, FW, FH); // (transform is in strip space)
      const composer = new FrameComposer(this);
      ['f11', 'f12', 'f12a', 'f13', 'f14a'].forEach((id, i) => {
        const key = this.referenceFrame(id, composer);
        const src = this.textures.get(key).getSourceImage() as CanvasImageSource;
        ctx.drawImage(src, i * (FW / 5) + CONTACT_FRAME_GAP, CONTACT_FRAME_GAP, FW / 5 - 2 * CONTACT_FRAME_GAP, FH - 2 * CONTACT_FRAME_GAP);
      });
      cv.refresh();
    };
    this.paintContactStrip();
    const strip = this.add.image(sprite.x, sprite.y, 'contact_strip').setDisplaySize(sm.w, sm.h).setDepth(DEPTH.stations + 1);
    this.contactImages = [sprite, strip];
    // Hit area for the loupe interaction (Req 5.6)
    this.contactSheet.setInteractive({ useHandCursor: true });
    this.contactSheet.on('pointerdown', () => this.onContactSheetClick());
    this.highlights.attachHover(this.contactSheet, this.contactImages, () => this.canOpenLoupe());
    const name = () => t('label.contact');
    const key = keyboardObject(this, name, () => this.onContactSheetClick(), (focused) => {
      this.highlights.set('focusContact', focused && this.canOpenLoupe() ? this.contactImages : []);
    });
    key.hidden = false;
    this.names.focus(this.names.attach(this.contactSheet, name, true), key);
  }

  private paintContactStrip: () => void = () => undefined;

  /** True once the player has reached the step where this frame may be seen (see FRAME_REVEAL_STEP). */
  private frameRevealed(id: string): boolean {
    const from = FRAME_REVEAL_STEP[id as keyof typeof FRAME_REVEAL_STEP];
    return STEP_ORDER.indexOf(this.step) >= STEP_ORDER.indexOf(from);
  }

  /** Use the contact-sheet copy of 14A for reference thumbnails. */
  private referenceFrame(id: string, composer: FrameComposer): string {
    if (!this.frameRevealed(id)) return composer.sealed(id);
    return id === P1.frame ? this.stainedContactFrame(composer) : composer.compose(id);
  }

  private stainedContactFrame(composer: FrameComposer): string {
    const key = 'contact_f14a';
    if (this.textures.exists(key)) return key;
    const w = LOUPE_VIEW_W_PX, h = LOUPE_VIEW_H_PX;
    // This reference never contains the cuff, Mara or her watch, even where the stain is translucent.
    const reference = composer.composeReference(P1.frame, [clueLayerOf(P1).layerId, clueLayerOf(P4).layerId]);
    makeCropTexture(this, key, [reference], { x: 0, y: 0, w: 1, h: 1 }, w, h);
    const tex = this.textures.get(key) as Phaser.Textures.CanvasTexture;
    paintCoffeeStain(tex.getContext(), COFFEE_RING.x * w, COFFEE_RING.y * h, COFFEE_RING.r * w);
    tex.refresh();
    return key;
  }

  private buildLoupe(): void {
    const loupeY = onCounter('st_loupe');
    const img = placeProp(this, 'st_loupe', LAYOUT.loupeX, loupeY).img
      .setInteractive({ useHandCursor: true });
    this.loupeStation = img;
    img.on('pointerdown', () => this.onLoupeStationClick());
    this.highlights.attachHover(img, [img], () => this.canOpenLoupe());
    const name = () => t('label.loupe');
    const key = keyboardObject(this, name, () => this.onLoupeStationClick(), focused => {
      this.highlights.set('focusLoupe', focused && this.canOpenLoupe() ? [img] : []);
    });
    key.hidden = false;
    this.names.focus(this.names.attach(img, name, true), key);
    img.setName('loupe');
  }

  /** The room art already contains the door; this zone is its hit area for outlines and hints. */
  private buildDoor(): void {
    this.doorZone = this.add.zone(LAYOUT.doorX, LAYOUT.doorY, 170, 575).setInteractive({ useHandCursor: true });
    // Knocking is the optional, escalating way to ask for help: outlines, then a note, then a tool assist.
    this.doorZone.on('pointerdown', () => this.requestHint());
    const name = () => t('label.door');
    const key = keyboardObject(this, name, () => this.requestHint(), () => undefined);
    key.hidden = false;
    this.names.focus(this.names.attach(this.doorZone, name), key);
  }

  private buildOverlayCarrier(): Phaser.GameObjects.Container {
    // Carrier occupies the print window while puzzle 3 is active. Both negatives are the REAL composed
    // frames 12 (seat numbers) and 12A (name cards), sandwiched and lit from behind (Req 7.1).
    const cx = LAYOUT.printViewX, cy = LAYOUT.printViewY + 5;
    const c = this.add.container(cx, cy).setDepth(DEPTH.print + 5).setVisible(false);
    const W = OVERLAY_CARRIER_W_PX, H = OVERLAY_CARRIER_H_PX;
    const o = P3.overlay!;
    const composer = new FrameComposer(this);
    c.add(this.add.rectangle(0, 0, W + 20, H + 20, 0x120a07).setStrokeStyle(2, 0xc2a595));
    c.add(this.add.image(0, 0, composer.compose(o.bottom)).setDisplaySize(W, H).setName('bottom'));

    // Top negative starts off-register; moving it carries its notches and name cards with it.
    const topC = this.add.container(OVERLAY_START_OFFSET_X_PX, 0).setName('top');
    const topImg = this.add.image(0, 0, composer.compose(o.top)).setDisplaySize(W, H).setAlpha(OVERLAY_TOP_ALPHA);
    this.upperNegative = topImg;
    topC.add(topImg);
    // Notches: squares on the film edge, bottom ones pale, top ones outlined, so they visibly meet (Req 7.2).
    o.notchesBottom.forEach((n, i) => {
      c.add(this.add.rectangle((n.x - 0.5) * W, (n.y - 0.5) * H, 14, 14, 0xe9dfcf).setStrokeStyle(2, 0x24140f).setName(`notch_bottom_${i}`));
    });
    o.notchesTop.forEach((n, i) => {
      topC.add(this.add.rectangle((n.x - 0.5) * W, (n.y - 0.5) * H, 14, 14, 0x000000, 0).setStrokeStyle(3, 0xffaa00).setName(`notch_top_${i}`));
    });
    c.add(topC);
    // Seat-4 emphasis, revealed only when aligned: a bracket round chair 4 and its name card.
    const seat4 = this.add.graphics().setName('seat4Mark').setVisible(false);
    c.add(seat4);

    topImg.setInteractive({ draggable: true, cursor: 'grab' });
    this.tips.attach(topImg, () => t('tip.negative'), () => !this.overlayAligned);
    // The gesture is drawn on the negative itself until the first drag.
    this.dragArrow = this.add.text(0, 0, '◀ ▶', { ...label('#ffe9d6', '22px'), backgroundColor: '#5a2214', padding: { x: 8, y: 3 } }).setOrigin(0.5);
    topC.add(this.dragArrow);
    this.input.setDraggable(topImg);
    this.highlights.attachHover(topImg, [topImg], () => this.step === 'p3_overlay' && !this.overlayAligned && !this.loupeView);
    // Pointer-relative dragging: the grab point stays under the cursor whatever the container nesting.
    const grab = { x: 0, y: 0 };
    topImg.on('dragstart', (p: Phaser.Input.Pointer) => { grab.x = p.x - (c.x + topC.x); grab.y = p.y - (c.y + topC.y); });
    topImg.on('drag', (p: Phaser.Input.Pointer) => {
      if (this.step !== 'p3_overlay' || this.overlayAligned) return;
      this.dragArrow?.destroy(); this.dragArrow = null;
      topC.x = Phaser.Math.Clamp(p.x - c.x - grab.x, -OVERLAY_START_OFFSET_X_PX - 10, OVERLAY_START_OFFSET_X_PX + 10);
      topC.y = Phaser.Math.Clamp(p.y - c.y - grab.y, -20, 20);
      this.overlayOffset = { x: topC.x / OVERLAY_CARRIER_W_PX, y: topC.y / OVERLAY_CARRIER_H_PX };
      this.checkOverlayAlignment();
      this.onPlayerInput();
    });
    return c;
  }

  // ----------------------------------------------------------------
  // Print window helpers
  // ----------------------------------------------------------------
  /** Captions are dictionary keys so they can be re-rendered when the language changes. */
  private setViewCaption(key: string): void {
    this.captionKey = key;
    this.viewCaption.setText(key ? t(key) : '');
  }

  private setViewNote(fn: (() => string) | null): void {
    this.noteFn = fn;
    setWrapped(this.viewNote, fn ? fn() : '', LAYOUT.printViewW + 120);
  }

  /** Re-render every text that is not bound individually, after a language switch (state is untouched). */
  private onLanguageChanged(): void {
    this.setViewCaption(this.captionKey);
    this.setViewNote(this.noteFn);
    this.renderStatus();
  }

  private get studyingP1(): boolean {
    return this.step === 'p1_develop' && !this.taughtDevelopment && this.note.waiting;
  }

  private updatePrintCue(): void {
    let key: string | null = null;
    if (this.step === 'opening') {
      if (this.sheetStation === 'dev') key = this.carry ? 'practice.placeStop' : 'practice.pickup';
      else if (this.sheetStation === 'stop') key = this.carry ? 'practice.placeFix' : 'practice.transferFix';
      else if (this.pendingInspection) key = this.showingBack ? 'practice.turnFront' : 'note.whiteLight';
    } else if (this.studyingP1) {
      key = 'guide.develop';
    }
    const copy = key ? t(key) : '';
    if (copy !== this.printCue.text) setWrapped(this.printCue, copy, 500);
    this.printCue.setVisible(!!copy);
    const announcement = this.statusLabel.text || copy;
    if (announcement !== this.cueAnnouncement.textContent) this.cueAnnouncement.textContent = announcement;
  }

  /** Show the easel for the current step (blank paper with old-crop blades and tape, or the projection). */
  private showEasel(): void {
    this.clearFixedDisplay();
    this.clearTapes();
    this.lastLook = null;
    this.view.setOffset(0, 0);
    this.setViewNote(null);
    if (this.step === 'p1_develop') {
      this.view.configure(P1, clueLayerOf(P1).layerId);
      this.view.showEasel({ x: 0, y: 0, w: P1.presetCrop!.w, h: 1 }, { blank: true });
      this.setViewCaption('cap.easel');
      this.placeTape();
      this.setViewNote(() => quoted(td('easelTapeNote', STORY.easelTapeNote)));
    } else if (this.step === 'p2_dodge') {
      this.view.configure(P2, clueLayerOf(P2).layerId);
      this.view.showEasel({ x: 0, y: 0, w: 1, h: 1 }, { blank: false });
      this.setViewCaption('cap.easel');
    } else if (this.step === 'p4_reprint') {
      this.view.configure(P4, clueLayerOf(P4).layerId, true);
      this.view.showEasel(this.currentCrop, { blank: false });
      this.setViewCaption('cap.easel');
      this.positionCropHandle();
    }
  }

  /** Two strips of masking tape over the old crop blade (Req 5.1). */
  private placeTape(): void {
    const b = this.view.bounds;
    const x = b.x + P1.presetCrop!.w * b.width;
    for (const [dy, rot] of [[-b.height / 2 + 26, -0.5], [b.height / 2 - 26, 0.5]] as const) {
      this.tapes.push(this.add.image(x, b.centerY + dy, 'st_easel_tape').setRotation(rot).setDepth(DEPTH.print + 9));
    }
  }

  private clearTapes(): void {
    for (const t of this.tapes) t.destroy();
    this.tapes = [];
  }

  private lookFor(sheet: Sheet): SheetLook {
    return { devTime: sheet.devTime, still: sheet.state !== 'developing', dodge: sheet.dodgeCoverage, crop: sheet.crop };
  }

  private get sheetStation(): Station | null {
    switch (this.sheet?.state) {
      case 'developing': return 'dev';
      case 'stopped': return 'stop';
      case 'fixing': return 'fix';
      default: return null;
    }
  }

  private get routinePrint(): boolean {
    return this.step === 'p2_dodge' || this.step === 'p4_reprint';
  }

  private get routineDevTime(): number {
    return (this.devParams.peakStart + this.devParams.peakEnd) / 2;
  }

  private updateSheetVisuals(): void {
    const rockX = this.agitating && this.sheetStation === 'dev' && !this.reducedMotion
      ? Math.sin(this.time.now / 55) * AGITATE_ROCK_PX : 0;
    const station = this.sheetStation;
    if (this.sheet && station) {
      const look = this.lookFor(this.sheet);
      const clue = this.step !== 'opening';
      if (this.studyingP1) this.view.showEasel(look.crop, { blank: false, opaqueBlades: true });
      else this.view.showSheet(look, clue);
      this.setViewCaption(this.sheetCaption(station));
      const position = this.carry ?? this.bathPosition(station);
      this.positionPaper(position.x + rockX, position.y, station, look, clue);
      this.trays.dev.setAngle(rockX * 0.4);
    } else {
      this.trayPrint.hide();
      this.tongs.setVisible(false);
      this.lowerJaw.setVisible(false);
      this.trays.dev.setAngle(0);
      if (this.lastLook && !this.isExposing && !this.lampBusy) {
        const back = this.fixedOnDisplay && this.showingBack
          ? backOfPrint({ state: 'fixed' }, td('printedByLabel', STORY.printedByLabel)) : null;
        if (back) this.view.showBack(back);
        else this.view.showSheet(this.lastLook, this.lastLookWithClue);
        this.setViewCaption(back ? 'cap.back' : this.inspectionLit ? 'cap.whiteLight' : this.fixedOnDisplay ? 'cap.fixed' : this.captionKey);
      }
    }

    const canCarry = this.canCarrySheet();
    this.tongs.input!.enabled = canCarry && !this.carry?.press;
    this.printGrip.setVisible(canCarry && !this.carry);
    this.sheetGrip.setVisible(this.printGrip.visible);
    this.gripKey.hidden = !canCarry;
    const gripLabel = t(this.carry ? 'tip.returnSheet' : 'tip.lift');
    if (this.gripKey.textContent !== gripLabel) this.gripKey.textContent = gripLabel;
    for (const [id, key] of this.bathKeys) {
      key.hidden = this.note.waiting || !!this.loupeView;
      const bathLabel = t(canCarry && this.carry ? `bath.keyboard.${id}` : BATH_LABELS[id]);
      if (key.textContent !== bathLabel) key.textContent = bathLabel;
      this.trays[id].input!.cursor = this.carry ? 'grabbing' : id === 'dev' && station === 'dev' ? 'pointer' : '';
    }

    this.printCorner.setVisible(this.canTurnPrint());
    this.printCorner.setDepth(this.note.waiting ? DEPTH.status + 2 : this.inspectionLit ? DEPTH.status - 1 : DEPTH.print + 7);
    this.inspectSurface.setVisible(!canCarry && this.canInspectPrint());
    this.turnKey.hidden = !this.printCorner.visible;
    this.inspectKey.hidden = !this.inspectSurface.visible;
    this.exposeKey.hidden = this.note.waiting || !!this.loupeView;
    const exposeLabel = this.canExpose() ? this.exposeActionLabel() : t('label.enlarger');
    if (this.exposeKey.textContent !== exposeLabel) this.exposeKey.textContent = exposeLabel;
    const inspectLabel = this.inspectLabel();
    if (this.inspectKey.textContent !== inspectLabel) this.inspectKey.textContent = inspectLabel;
    const reflection = this.canMagnifyReflection();
    this.reflectionSpot.setVisible(reflection);
    this.reflectionLoupe.setVisible(reflection);
    this.reflectionKey.hidden = !reflection;
    this.pinKey.hidden = !this.overlayPin || !!this.loupeView || this.note.waiting;
    const whiteLight = this.taughtDevelopment && this.inspectionLit && this.fixedOnDisplay && !this.showingBack;
    const compare = this.showP1Reference && this.step === 'p1_develop' && (station === 'dev' && !this.carry || whiteLight);
    if (compare) this.developmentReference ??= new DevelopmentReference(this, this.view, clueLayerOf(P1).peakStart, this.safelight);
    this.developmentReference?.show(compare, whiteLight);
    this.updatePrintCue();
  }

  private sheetCaption(station: Station): string {
    if (this.carry) return station === 'stop' ? 'cap.heldStopped' : 'cap.held';
    if (station === 'stop') return 'cap.stop';
    if (station === 'fix') return 'cap.fixer';
    if (this.studyingP1) return 'cap.studyP1';
    if (this.step === 'opening') return 'cap.practice';
    if (this.routinePrint && this.sheet!.devTime >= this.routineDevTime) return 'cap.developerDone';
    return this.agitating ? 'cap.developerRock' : 'cap.developer';
  }

  private toggleBack(): void {
    if (this.sheet && !this.note.waiting) {
      this.say('status.wetPrint');
      return;
    }
    if (!this.canTurnPrint()) return;
    this.showingBack = !this.showingBack;
    this.turnKey.textContent = t(this.showingBack ? 'tip.turnBack' : 'tip.turn');
    this.tips.hide();
    this.onPlayerInput();
  }

  private canTurnPrint(): boolean {
    return this.fixedOnDisplay && !this.loupeView && !this.isExposing && !this.lampBusy
      && (!this.note.waiting || !this.note.text());
  }

  private canInspectPrint(): boolean {
    return (!!this.sheet || !!this.pendingInspection || this.finalPrintInspected)
      && !this.carry && !this.showingBack && !this.loupeView && !this.note.waiting && !this.lampBusy && !this.isExposing;
  }

  private inspectLabel(): string {
    return t(this.finalPrintInspected ? 'tip.deliverPrint' : this.sheet ? 'tip.wetPrint' : 'tip.inspect');
  }

  private inspectPrint(): void {
    if (!this.canInspectPrint()) return;
    this.tips.hide();
    this.onPlayerInput();
    if (this.sheet) {
      this.say('status.wetPrint');
      return;
    }
    if (this.finalPrintInspected) {
      this.finalPrintInspected = false;
      this.startEnding();
      return;
    }
    this.setStatus(null);
    this.inspectionLit = true;
    this.view.setDepth(DEPTH.safelight + 1);
    this.setViewNote(null);
    const print = this.pendingInspection;
    this.pendingInspection = null;
    if (!print) return;
    if (this.step === 'opening') this.onOpeningInspected();
    else if (this.step === 'p1_develop') this.onP1Inspected(print);
    else if (this.step === 'p2_dodge') this.onP2Inspected(print);
    else if (this.step === 'p4_reprint') this.onP4Inspected(print);
  }

  /** A new print starts: nothing fixed is on display any more. */
  private clearFixedDisplay(): void {
    this.fixedOnDisplay = false;
    this.showingBack = false;
    this.pendingInspection = null;
    this.inspectionLit = false;
    this.finalPrintInspected = false;
    this.view.setDepth(DEPTH.print);
  }

  private bathPosition(where: Station): { x: number; y: number } {
    const tray = this.trays[where];
    const meta = propMeta(`st_tray_${where}`);
    return { x: tray.x + meta.anchors.centre[0] - meta.w / 2, y: tray.y - 10.5 };
  }

  private positionPaper(x: number, y: number, station: Station, look: SheetLook, clue: boolean): void {
    const depth = this.carry ? DEPTH.print + 12 : DEPTH.stations + 3;
    const grip = this.trayPrint.show(this.view.emulsionFor(look, clue), { x, y }, depth,
      this.carry ? null : station, this.trays.dev.y);
    this.sheetGrip.setPosition(x, y);
    const showTongs = station !== 'fix' || !!this.carry;
    const angle = this.carry ? TONGS_ANGLE_DEG : TONGS_ANGLE_DEG * 0.66;
    this.lowerJaw.setDepth(depth - 1).setPosition(grip.x, grip.y).setAngle(angle).setVisible(showTongs);
    this.tongs.setDepth(depth + 1).setPosition(grip.x, grip.y).setAngle(angle).setVisible(showTongs);
  }

  // ----------------------------------------------------------------
  // Opening hook (Req 4.3–4.6)
  // ----------------------------------------------------------------
  private startOpeningHook(): void {
    // Safelight up over SAFELIGHT_FADE_S (Req 4.3).
    this.time.delayedCall(500, () => {
      this.tweens.add({ targets: this.darkness, alpha: 0, duration: SAFELIGHT_FADE_S * 1000, ease: 'Sine.easeOut' });
      this.safelightTween.v = 0;
      this.tweens.add({
        targets: this.safelightTween, v: 1, duration: SAFELIGHT_FADE_S * 1000, ease: 'Sine.easeOut',
        onUpdate: () => this.safelight.setLevel(this.safelightTween.v),
      });
      this.tweens.add({ targets: this.glow, alpha: 0.55, duration: SAFELIGHT_FADE_S * 1000, ease: 'Sine.easeOut' });
      if (!this.reducedMotion) {
        this.tweens.add({ targets: this.glow, alpha: 0.42, duration: 2600, yoyo: true, repeat: -1, delay: SAFELIGHT_FADE_S * 1000 });
      }
    });
    // Spawn the scripted opening sheet
    this.time.delayedCall(1500 + SAFELIGHT_FADE_S * 400, () => this.spawnOpeningSheet());
  }

  private spawnOpeningSheet(): void {
    this.view.configure(P1, null);
    this.intoDeveloper(this.newSheet(P1, P1.presetCrop!), P1_PARAMS);
    // The practice sheet is already legible when the player takes over.
    if (this.sheet) this.sheet = tickDeveloping(this.sheet, P1_PARAMS.peakStart, false, P1_PARAMS);
    gameState.startWatch();
  }

  private onOpeningInspected(): void {
    const b = this.view.bounds;
    const question = this.add.text(b.right, b.bottom + 10, '', {
      color: INK, fontSize: '28px', fontFamily: FONT.note, align: 'right',
      backgroundColor: '#e9dfcf', padding: { x: 10, y: 2 },
    }).setOrigin(1, 0).setDepth(DEPTH.safelight + 7).setName('openingQuestion');
    bindText(question, () => td('openingQuestion', STORY.openingQuestion), b.width - 20);
    this.edgeNote = question;
    this.pinToBoard('opening', () => t('board.opening'));
    this.advanceTo('p1_develop');
    this.enableEnlarger();
  }

  // ----------------------------------------------------------------
  // Exposure (Req 1.1) and puzzle 1: development time
  // ----------------------------------------------------------------
  private enableEnlarger(retry?: { reason: () => string; adjustCrop?: boolean }): void {
    this.setExposeAvailable(true);
    if (this.step === 'p4_reprint') this.cropHandle.setVisible(true);
    if (retry?.adjustCrop) {
      this.cropIntroduced = false;
      this.beacon('cropRetry', this.cropHandle, this.cropArrow);
    }
    else this.beacon('enlargerCurrent', this.enlarger);
    if (retry) {
      this.setStatus(null);
      this.note.show({ body: () => `${retry.reason()}\n${this.retryChemistry()}` });
    } else this.note.show(null);
  }

  private setExposeAvailable(available: boolean): void {
    if (!available && this.exposeBtn.visible) this.input.resetCursor();
    this.exposeBtn.setVisible(available);
    if (available) this.exposeBtn.setText(this.exposeActionLabel());
    this.enlarger.input!.cursor = available || this.dodgePrepared ? 'pointer' : '';
  }

  private retryChemistry(): string {
    // P4 costs zero. The other retry cards are for critical prints with an unfound clue.
    if (this.step === 'p4_reprint') return t('guide.retry.free');
    const { amount, reserveRevealed } = gameState.chemistry;
    if (amount > 0) return t('guide.retry.chemistry', { amount, total: CHEM_START });
    return t(reserveRevealed ? 'guide.retry.reserve' : 'guide.retry.empty');
  }

  private onExpose(): void {
    if (!this.canExpose()) return;
    this.edgeNote?.destroy(); this.edgeNote = null;
    this.clearHighlights();
    this.clearFixedDisplay();
    this.note.show(null);
    this.setStatus(null);
    if (this.step === 'p1_develop') this.exposeP1();
    else if (this.step === 'p2_dodge') this.exposeP2();
    else if (this.step === 'p4_reprint') this.exposeP4();
    this.onPlayerInput();
  }

  private canExpose(): boolean {
    return this.exposeBtn.visible && !this.note.waiting && !this.loupeView && !this.lampBusy && !this.isExposing;
  }

  /** Lamp on: the time-lapsed exposure of puzzles 1 and 4 (the real exposure time is recorded in the sheet). */
  private runLamp(seconds: number, then: () => void): void {
    this.lampBusy = true;
    this.unbeacon('enlargerCurrent');
    this.setExposeAvailable(false);
    this.lampCone.setAlpha(1);
    this.time.delayedCall(seconds * 1000, () => {
      this.lampCone.setAlpha(0);
      this.lampBusy = false;
      then();
    });
  }

  private newSheet(p: typeof P1, crop: Rect): Sheet {
    return {
      id: `${p.id}-${this.time.now}`, frameId: p.frame, state: 'exposed',
      exposureS: p.requiredExposureS!, dodgeCoverage: 0, crop: { ...crop },
      devTime: 0, density: 0, fogStart: developParamsFor(p).fogStart, fogEnd: developParamsFor(p).fogEnd,
      fixTimeAccum: 0, cluesFound: [], critical: p.critical, puzzleId: p.id,
    };
  }

  private exposeP1(): void {
    // Req 2.4, 3.1: a critical print is funded by the reserve bottle when chemistry is short.
    const startResult = gameState.startPuzzlePrint(P1.id);
    this.updateChemDisplay();
    this.lastLook = null;
    this.view.configure(P1, clueLayerOf(P1).layerId);
    this.view.showEasel(P1.presetCrop!, { blank: false, opaqueBlades: true });
    this.setViewCaption('cap.easelLamp');
    if (startResult.source === 'reserve') this.say('status.reserveInUse');
    this.runLamp(LAMP_ANIM_S, () => {
      this.intoDeveloper(this.newSheet(P1, P1.presetCrop!), P1_PARAMS);
      if (!this.taughtDevelopment) this.offerAction('btn.startDeveloping', () => { this.taughtDevelopment = true; });
    });
  }

  private intoDeveloper(exposed: Sheet, params: DevelopParams): void {
    this.clearTapes();
    this.setViewNote(null);
    const result = moveToDeveloper(exposed);
    if (!result.ok) return;
    this.sheet = result.sheet;
    this.devParams = params;
    this.setStatus(null);
  }

  private onSheetRuined(): void {
    if (this.step === 'p1_develop') this.showP1Reference = false;
    this.clearHintSlip();
    this.agitating = false;
    this.carry = null;
    this.lastLook = this.lookFor(this.sheet!);
    this.lastLookWithClue = this.step !== 'opening';
    this.sheet = null;
    this.setViewCaption('cap.ruined');
    this.enableEnlarger({ reason: () => t('status.ruined') });
  }

  private onSheetFixed(): void {
    const print = this.sheet;
    if (!print) return;
    this.lastLook = this.lookFor(print);
    this.lastLookWithClue = this.step !== 'opening';
    this.fixedOnDisplay = true;
    this.pendingInspection = print;
    this.sheet = null;
    this.setViewCaption('cap.fixed');
    this.setStatus(null);
  }

  private onP1Inspected(print: Sheet): void {
    const result = gameState.submitPrint(P1.id, { devTime: print.devTime, dodgeCoverage: 0, crop: print.crop });
    const early = print.devTime < clueLayerOf(P1).peakStart;
    this.showP1Reference = !result.success && early;
    if (result.success) {
      this.pinToBoard('clue_extra_hand', () => caption('clue_extra_hand'));
      this.note.show({ body: () => t('guide.contact') });
      this.beacon('contactSheetLoupe', ...this.contactImages);
      this.beacon('loupe', this.loupeStation);
    } else {
      this.enableEnlarger({ reason: () => t(early ? 'status.p1.tooFaint' : 'status.p1.tooDark') });
    }
  }

  // ----------------------------------------------------------------
  // Puzzle 2: Dodging
  // ----------------------------------------------------------------
  private startP2(): void {
    this.advanceTo('p2_dodge');
    this.dodgeCoverage = 0;
    this.isDodging = false;
    this.unbeacon('contactSheetLoupe');
    this.showEasel();
    this.enableEnlarger();
  }

  /** Dodging disc and target region in print-window pixels. */
  private regionGeom(): { x: number; y: number; r: number } {
    // Work in units of frame width so circles stay circles: y is scaled by the frame aspect.
    const rule = clueLayerOf(P2).dodge!;
    const t = this.view.texture;
    return { x: rule.region.x, y: rule.region.y * (t.h / t.w), r: rule.region.r };
  }

  private discGeom(): { x: number; y: number; r: number } {
    const b = this.view.bounds;
    const t = this.view.texture;
    const rule = clueLayerOf(P2).dodge!;
    return {
      x: (this.dodgeDisc.x - b.x) / b.width,
      y: ((this.dodgeDisc.y - b.y) / b.height) * (t.h / t.w),
      r: rule.region.r * DODGE_DISC_R_MULT,
    };
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    const carry = this.carry;
    if (carry && (carry.press ? carry.press.id === p.id : !p.wasTouch)) {
      const press = carry.press;
      if (!press || press.lifted || Math.hypot(p.x - press.x, p.y - press.y) > 6) {
        if (press) press.lifted = true;
        carry.x = p.x; carry.y = p.y;
      }
    }
    if (!this.isExposing || this.dodgeKeyboard || p.wasTouch && this.dodgePointer !== p.id
      || this.dodgePointer !== null && this.dodgePointer !== p.id) return;
    if (this.dodgePointer === null && !this.view.bounds.contains(p.x, p.y)) return;
    this.aimDodge(p.x, p.y, !this.reducedMotion);
  }

  private aimDodge(x: number, y: number, tremor: boolean): void {
    const b = this.view.bounds;
    const dx = tremor ? Math.sin(this.time.now / 90) * DODGE_TREMOR_PX : 0;
    const dy = tremor ? Math.cos(this.time.now / 110) * DODGE_TREMOR_PX : 0;
    this.dodgeDisc.setPosition(Phaser.Math.Clamp(x + dx, b.x, b.right), Phaser.Math.Clamp(y + dy, b.y, b.bottom));
  }

  private exposeP2(): void {
    const focus = document.activeElement === this.exposeKey;
    const b = this.view.bounds;
    this.lastLook = null;
    this.sheet = null;
    this.dodgePrepared = true;
    this.setExposeAvailable(false);
    this.unbeacon('enlargerCurrent');
    this.view.configure(P2, clueLayerOf(P2).layerId);
    this.view.showEasel({ x: 0, y: 0, w: 1, h: 1 }, { blank: false });
    this.setViewCaption('cap.easelReady');
    this.note.show({
      body: () => t('guide.dodge', { s: this.dodgeRequiredTime }),
      bodyPosition: { x: b.x, bottom: b.bottom + 67, width: b.width },
      action: {
        label: () => t('btn.lampOn'),
        position: EXPOSURE_SWITCH,
        through: this.enlarger.getBounds(),
        run: keyboard => this.startDodge(keyboard),
      },
    });
    if (focus) this.note.focusAction();
  }

  private startDodge(keyboard: boolean): void {
    gameState.startPuzzlePrint(P2.id);
    this.updateChemDisplay();
    this.dodgePrepared = false;
    this.setExposeAvailable(false);
    this.note.show(null);
    this.dodgeCoverage = 0;
    this.shadeIntroduced = false;
    this.readoutT = 0;
    this.exposureTimer = 0;
    this.isExposing = true;
    this.lampCone.setAlpha(1);
    this.setViewCaption('cap.easelLamp');
    const b = this.view.bounds;
    const rule = clueLayerOf(P2).dodge!;
    this.dodgeDisc.setFillStyle().setRadius(rule.region.r * DODGE_DISC_R_MULT * b.width)
      .setPosition(b.centerX, b.centerY).setVisible(true);
    this.dodgeSurface.setVisible(true);
    this.dodgeKey.hidden = false;
    this.dodgeCue.setText(t('cue.dodge')).setVisible(true);
    if (keyboard) this.dodgeKey.focus({ preventScroll: true });
    this.onPlayerInput();
  }

  private endExposure(): void {
    this.isExposing = false;
    this.isDodging = false;
    this.dodgePointer = null;
    this.dodgeKeyboard = false;
    this.lampCone.setAlpha(0);
    this.dodgeDisc.setVisible(false);
    this.dodgeSurface.setVisible(false);
    this.dodgeKey.hidden = true;
    this.dodgeCue.setVisible(false);
    this.unbeacon('dodgeDisc');
    this.discShadow?.destroy(); this.discShadow = null;

    const exposed = { ...this.newSheet(P2, { x: 0, y: 0, w: 1, h: 1 }), dodgeCoverage: this.dodgeCoverage };
    this.intoDeveloper(exposed, P2_PARAMS);
  }

  private onP2Inspected(s: Sheet): void {
    const result = gameState.submitPrint(P2.id, { devTime: s.devTime, dodgeCoverage: s.dodgeCoverage, crop: s.crop });
    if (result.success) {
      this.pinToBoard('clue_cracked_watch', () => caption('clue_cracked_watch'));
      this.offerAction('btn.nextNegative', () => this.startP3());
    } else {
      const layer = clueLayerOf(P2);
      const band = layer.dodge!;
      const cov = Math.round(s.dodgeCoverage * 100);
      const key = s.devTime < layer.peakStart ? 'status.p2.fast'
        : s.devTime > layer.peakEnd ? 'status.p2.long'
        : s.dodgeCoverage < band.min ? 'status.p2.dark'
        : s.dodgeCoverage > band.max ? 'status.p2.washed'
        : 'status.p2.notEnough';
      this.dodgeCoverage = 0;
      this.enableEnlarger({ reason: () => t(key, { pct: cov }) });
    }
  }

  // ----------------------------------------------------------------
  // Puzzle 3: Overlay
  // ----------------------------------------------------------------
  private startP3(): void {
    this.advanceTo('p3_overlay');
    this.setExposeAvailable(false);
    this.unbeacon('enlargerCurrent');
    this.clearFixedDisplay();
    this.view.setVisible(false);
    this.setViewNote(null);
    this.setViewCaption('cap.carrier');
    this.lastLook = null;
    this.overlayCarrierArea.setVisible(true);
    this.heatNotches();
    this.beacon('overlayCarrier', this.upperNegative);
    this.setStatus(null);
    this.note.show({ body: () => t('guide.overlay') });
  }

  private checkOverlayAlignment(): void {
    if (this.step !== 'p3_overlay') return;
    this.heatNotches();
    // Req 7.3: same error measure and tolerance as GameState.pinOverlay, from puzzle data.
    const o = P3.overlay!;
    const snapped = overlayError(o.notchesTop, o.notchesBottom, this.overlayOffset) <= o.snapTolerance;
    if (snapped === this.overlayAligned) return;
    this.overlayAligned = snapped;
    if (!snapped) return;
    this.tips.hide();
    this.clearHintSlip();
    this.highlights.clearHover();
    const top = this.overlayCarrierArea.getByName('top') as Phaser.GameObjects.Container;
    const mark = this.overlayCarrierArea.getByName('seat4Mark') as Phaser.GameObjects.Graphics;
    // Snap tween: the negative settles into register (Req 7.4).
    this.overlaySnapping = !this.reducedMotion;
    if (this.overlaySnapping) {
      this.tweens.add({ targets: top, x: 0, y: 0, duration: 160, ease: 'Sine.easeOut',
        onComplete: () => { this.overlaySnapping = false; } });
    } else top.setPosition(0, 0);
    // Seat 4 and its name card line up: frame the pair so the clue reads without the status text.
    const W = OVERLAY_CARRIER_W_PX, H = OVERLAY_CARRIER_H_PX;
    const sx = (P3seat4X - 0.5) * W, y0 = (P3seatNumY - 0.5) * H - 18, y1 = (P3nameY - 0.5) * H + 18;
    mark.clear().lineStyle(3, 0xffe9d6, 1).strokeRect(sx - 34, y0, 68, y1 - y0).setVisible(true);
    const pinY = boardSlotY(this.boardCount) + BOARD_SLOT_H / 2;
    this.overlayPin = placeProp(this, 'st_pin', LAYOUT.clueBoardX, pinY, DEPTH.stations + 4, 3.2, null).img
      .setInteractive({ useHandCursor: true });
    bindObjectClick(this.overlayPin, () => this.onPinOverlay());
    this.highlights.attachHover(this.overlayPin, [this.overlayPin], () => !this.loupeView);
    this.tips.attach(this.overlayPin, () => t('tip.pin'));
    this.unbeacon('overlayCarrier');
    this.beacon('overlayPin', this.overlayPin);
    this.setStatus(null);
    this.note.show(null);
  }

  /** The nearer the negatives are to register, the thicker and brighter the notches: feedback while dragging. */
  private heatNotches(): void {
    const o = P3.overlay!;
    const err = overlayError(o.notchesTop, o.notchesBottom, this.overlayOffset);
    const k = Phaser.Math.Clamp(1 - err / (o.snapTolerance * NOTCH_HEAT_RANGE), 0, 1);
    const top = this.overlayCarrierArea.getByName('top') as Phaser.GameObjects.Container;
    const col = Phaser.Display.Color.GetColor(Math.round(120 + 135 * k), Math.round(70 + 170 * k), Math.round(40 + 160 * k));
    for (const n of top.list) {
      if (n.name.startsWith('notch_top_')) (n as Phaser.GameObjects.Rectangle).setStrokeStyle(3 + 4 * k, col, 0.6 + 0.4 * k);
    }
  }

  private onPinOverlay(): void {
    if (this.step !== 'p3_overlay' || !this.overlayAligned || !this.overlayPin || this.loupeView || this.note.waiting) return;
    if (!gameState.pinOverlay(P3.id, { x: 0, y: 0 }).ok) return; // snapped: registers exactly
    this.pinToBoard('clue_name_mara', () => caption('clue_name_mara'));
    this.unbeacon('overlayPin');
    this.overlayPin.destroy();
    this.overlayPin = null;
    this.offerAction('btn.nextNegative', () => {
      this.overlayCarrierArea.setVisible(false);
      this.startP4();
    });
  }

  // ----------------------------------------------------------------
  // Puzzle 4 (Climax): Reprint with correct crop
  // ----------------------------------------------------------------
  private startP4(): void {
    this.advanceTo('p4_reprint');
    this.currentCrop = { ...P4.presetCrop! };
    this.cropIntroduced = false;
    this.freeReprintAvailable = false;
    this.showEasel();
    this.cropHandle.setVisible(true);
    this.positionCropHandle();
    this.enableEnlarger();
    // The tape falls away (Req 8.1): a short drop tween on a note, then the handle is free to move.
    // The tape lets go and falls off the easel (Req 8.1).
    this.placeTape();
    for (const t of this.tapes) {
      this.tweens.add({ targets: t, y: t.y + 260, rotation: t.rotation + 1.2, alpha: 0, duration: 1100, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
    }
    this.tapes = [];
    this.setViewNote(() => t('note.cropNow', { pct: Math.round(this.currentCrop.w * 100) }));
    this.cropArrow.setVisible(true);
  }

  private positionCropHandle(): void {
    const b = this.view.bounds;
    this.cropHandle.setPosition(b.x + this.currentCrop.w * b.width, b.centerY);
    this.cropArrow?.setPosition(this.cropHandle.x, this.cropHandle.y + CROP_TAB_OFFSET_Y);
  }

  private onCropDrag(dragX: number): void {
    if (!this.canDragCrop()) return;
    const b = this.view.bounds;
    const w = Phaser.Math.Clamp((dragX - b.x) / b.width, 0.5, 1);
    if (Math.abs(w - this.currentCrop.w) > 0.001) this.cropIntroduced = true;
    this.currentCrop = { ...this.currentCrop, w };
    // The first adjustment moves from the failed print to the live easel.
    if (this.lastLook) {
      this.unbeacon('cropRetry');
      this.beacon('enlargerCurrent', this.enlarger);
      this.showEasel();
    } else {
      this.positionCropHandle();
      this.view.showEasel(this.currentCrop, { blank: false });
    }
    this.setViewNote(() => t('note.cropNow', { pct: Math.round(this.currentCrop.w * 100) }));
    this.onPlayerInput();
  }

  private canDragCrop(): boolean {
    return this.step === 'p4_reprint' && this.cropHandle.visible && !this.lampBusy && !this.sheet && !this.loupeView && !this.note.waiting;
  }

  private exposeP4(): void {
    if (this.step !== 'p4_reprint') return;
    // chemCost = 0: the climax reprint is always free (Req 8.2)
    gameState.startPuzzlePrint(P4.id);
    this.updateChemDisplay();
    this.unbeacon('cropRetry');
    this.cropGuide?.destroy();
    this.cropGuide = null;
    this.cropHandle.setVisible(false);
    this.view.showEasel(this.currentCrop, { blank: false });
    this.setViewCaption('cap.easelLamp');
    this.setViewNote(null);
    this.runLamp(LAMP_ANIM_S, () => {
      this.intoDeveloper(this.newSheet(P4, this.currentCrop), P4_PARAMS);
    });
  }

  private onP4Inspected(s: Sheet): void {
    const result = gameState.submitPrint(P4.id, { devTime: s.devTime, dodgeCoverage: 0, crop: s.crop });
    if (result.success) {
      this.pinToBoard('clue_full_print', () => caption('clue_full_print'));
      this.finalPrintInspected = true;
      this.setViewNote(() => t('note.deliverPrint'));
    } else {
      this.freeReprintAvailable = true; // Req 8.2
      const layer = clueLayerOf(P4);
      const adjustCrop = layer.mustContain?.some((r) => !cropContains(s.crop, r));
      const timing = s.devTime < layer.peakStart ? 'status.p4.faint'
        : s.devTime > layer.peakEnd ? 'status.p4.dark' : null;
      this.enableEnlarger({
        adjustCrop,
        reason: () => [timing, adjustCrop ? 'status.p4.narrow' : null]
          .filter((key) => key !== null)
          .map((key) => t(key))
          .join(' '),
      });
    }
  }

  // ----------------------------------------------------------------
  // Contact sheet clue (Req 5.6, 10.4)
  // ----------------------------------------------------------------
  private canReviewEvidence(): boolean {
    // Keep the lamp and required guide actions in charge of input until they finish.
    if (this.isExposing || this.lampBusy || this.note.waiting || this.sheet || this.pendingInspection || this.finalPrintInspected) return false;
    const betweenP4Prints = this.step === 'p4_reprint' && !this.sheet && this.cropHandle.input?.dragState === 0;
    const reviewStep = this.step === 'p2_dodge' || this.step === 'p3_overlay' || betweenP4Prints;
    return reviewStep && gameState.clueGraph.isFound('clue_frame_wider');
  }

  private canOpenLoupe(): boolean {
    return gameState.clueGraph.isFound('clue_extra_hand') && !this.loupeView && !this.note.waiting &&
      (this.step === 'p1_develop' || this.canReviewEvidence());
  }

  private onContactSheetClick(): void {
    const firstInspection = this.step === 'p1_develop';
    if (this.loupeView || (!firstInspection && !this.canReviewEvidence())) return;
    if (firstInspection) {
      // Req 5.6: the loupe awards the clue only after clue_extra_hand (GameState enforces it).
      const r = gameState.inspectContactSheet(P1.frame);
      if (!r.ok) {
        this.say(r.reason === 'already' ? 'status.contact.known' : 'status.contact.early');
        return;
      }
      this.unbeacon('contactSheet');
      this.unbeacon('contactSheetLoupe');
      this.unbeacon('loupe');
      this.onPlayerInput();
    }
    const key = this.stainedContactFrame(new FrameComposer(this));
    const { x, w } = P1.presetCrop!;
    const edgeX = x + w;
    this.openLoupe({
      textureKey: key, w: LOUPE_VIEW_W_PX, h: LOUPE_VIEW_H_PX, strip: true,
      closeLabel: () => t(firstInspection ? 'btn.nextNegative' : 'btn.loupeDown'),
      closeOnBackdrop: false,
      decorate: (c, w, h) => {
        const g = this.add.graphics();
        // The old print's edge: a dashed line, bright enough to read by luminance alone.
        g.lineStyle(3, 0xffe9d6, 1);
        for (let y = 0; y < h; y += 18) g.lineBetween(edgeX * w, y, edgeX * w, Math.min(h, y + 10));
        c.add(g);
        const edgeLabel = this.add.text(edgeX * w - 8, 8, '', { color: '#ffe9d6', fontSize: '22px', fontFamily: FONT.note }).setOrigin(1, 0);
        bindText(edgeLabel, () => t('note.printEdge'));
        c.add(edgeLabel);
      },
    }, firstInspection ? () => {
      this.pinToBoard('clue_frame_wider', () => caption('clue_frame_wider'));
      this.startP2();
    } : undefined);
  }
  private loupeView: LoupeView | null = null;

  private openLoupe(options: Omit<LoupeOptions, 'onClose'>, afterClose?: () => void): void {
    this.clearHintSlip();
    this.clearHighlights();
    this.names.clear();
    this.tips.setEnabled(false);
    this.note.setHidden(true);
    this.loupeView = new LoupeView(this, {
      ...options,
      onClose: () => {
        this.loupeView = null;
        afterClose?.();
        this.note.setHidden(false);
        this.renderStatus();
        this.tips.setEnabled(true);
      },
    });
    this.renderStatus();
  }

  /** Optional: magnify the cuff on the fixed P1 print (only the part the print actually holds). Req 5.5 */
  private onLoupeStationClick(): void {
    if (this.loupeView || (this.step !== 'p1_develop' && !this.canReviewEvidence())) return;
    if (!gameState.clueGraph.isFound('clue_extra_hand')) return;
    this.unbeacon('loupe');
    const comp = new FrameComposer(this).composeForPuzzle(P1.frame, clueLayerOf(P1).layerId);
    const box = CUFF_LOUPE_BOX;
    const size = LOUPE_VIEW_H_PX - 40;
    const key = makeCropTexture(this, 'loupe_crop', [comp.base, comp.clue!], box, size, size);
    this.openLoupe({
      textureKey: key, w: size, h: size, caption: () => t('loupe.cuff'),
      closeLabel: () => t('btn.loupeDown'),
    });
  }

  // ----------------------------------------------------------------
  // Ending
  // ----------------------------------------------------------------
  private startEnding(): void {
    this.advanceTo('ending');
    this.setStatus(null);
    this.scene.start('Ending');
  }

  // ----------------------------------------------------------------
  // Hint system (Req 11)
  // ----------------------------------------------------------------
  private showHintHighlights(): void {
    if (this.isExposing && !this.beacons.has('dodgeDisc')) this.beacon('dodgeDisc', this.dodgeDisc);
    this.setBeacons(true);
    this.beaconExpiry = this.time.delayedCall(2600, () => this.setBeacons(false));
  }

  private showRequestedHint(tier: number, stepId: string): void {
    this.showHintHighlights();
    if (tier === 1 || this.sheet?.state === 'stopped') return;
    // Once a clue is earned, the room can point to the next action without repeating the solved puzzle's hints.
    const puzzle = GAME_DATA.puzzles[stepId];
    if (puzzle?.yields.every((clue) => gameState.clueGraph.isFound(clue))) return;
    // Req 11, 16.1: hint copy and assist type come from hints.json.
    const entry = GAME_DATA.hints[stepId];
    if (!entry || typeof entry === 'string') return;
    if (tier === 3) { this.applyAssist(entry.t3.assist); return; }
    const tierKey = tier === 2 ? 't2' : tier === 4 ? 't4' : null;
    if (!tierKey) return;
    this.slideNote(() => td(`hints.${stepId}.${tierKey}`, entry[tierKey]));
  }

  // ----------------------------------------------------------------
  // Beacons briefly brighten the tools that can advance the current step.
  // ----------------------------------------------------------------
  private beacon(name: string, ...targets: HighlightTarget[]): void {
    this.beacons.set(name, targets);
  }

  private unbeacon(name: string): void {
    this.beacons.delete(name);
    this.highlights.set(name, []);
  }

  private setBeacons(on: boolean): void {
    this.beaconsOn = on;
    this.beaconExpiry?.remove();
    this.beaconExpiry = null;
    for (const [name, targets] of this.beacons) this.highlights.set(name, on ? targets : []);
  }

  private clearHighlights(): void {
    this.setBeacons(false);
    this.highlights.clearTransient();
  }

  private briefHighlight(name: string, targets: readonly HighlightTarget[]): void {
    this.highlights.set(name, targets);
    this.time.delayedCall(1600, () => this.highlights.set(name, []));
  }

  /** Knock on the door (or press H): each knock helps a little more. Req 11.1-11.4 */
  private requestHint(): void {
    if (this.step === 'ending' || this.loupeView || this.note.waiting || this.finalPrintInspected) return;
    if (this.carry) {
      this.sayBriefly(this.nextBath() === 'stop' ? 'practice.placeStop' : 'practice.placeFix');
      return;
    }
    if (this.sheetStation === 'stop' || this.sheetStation === 'fix' || this.pendingInspection || this.step === 'opening' && this.sheet) {
      const key = this.sheetStation === 'stop' ? 'practice.transferFix' : this.sheetStation === 'fix' ? 'status.fixing'
        : this.pendingInspection ? (this.showingBack ? 'practice.turnFront' : 'note.whiteLight') : 'practice.pickup';
      this.sayBriefly(key);
      return;
    }
    this.knocks += 1;
    this.onPlayerInput();
    this.showRequestedHint(Math.min(this.knocks, 4), this.step);
  }

  /** A handwritten note slides out from under the door. Req 11.2 */
  private slideNote(text: () => string): void {
    this.clearHintSlip();
    const x = LAYOUT.doorX, y0 = 648;
    const margin = 10;
    const width = this.scale.width - BENCH_NOTE.right - 2 * margin;
    const card = this.add.rectangle(0, 0, width, 44, 0xe6d6bf).setStrokeStyle(1, 0x7d6a58);
    const noteText = this.add.text(0, 0, '', { color: INK, fontSize: '24px', fontFamily: FONT.note, align: 'center' }).setOrigin(0.5);
    bindText(noteText, text, width - 20);
    const note = this.add.container(x, y0, [card, noteText]).setDepth(DEPTH.status - 1).setAlpha(0);
    this.tweens.add({ targets: note, alpha: 1, y: y0 + 26, x: BENCH_NOTE.right + width / 2 + margin, duration: 700, ease: 'Sine.easeOut' });
    const expiry = this.time.delayedCall(9000, () => {
      this.tweens.add({
        targets: note, alpha: 0, duration: 500,
        onComplete: () => {
          if (this.hintSlip?.view === note) this.hintSlip = null;
          note.destroy();
        },
      });
    });
    this.hintSlip = { view: note, expiry };
  }

  private clearHintSlip(): void {
    if (!this.hintSlip) return;
    const { view, expiry } = this.hintSlip;
    this.hintSlip = null;
    expiry.remove();
    this.tweens.killTweensOf(view);
    view.destroy();
  }

  /** Tier 3: a tool-level assist (Req 11.3). Never solves the puzzle for the player. */
  private applyAssist(kind: 'watchTicks' | 'discShadow' | 'notchGlow' | 'cropGuide'): void {
    if (kind === 'watchTicks') {
      const l = clueLayerOf(P1);
      this.watch.showWindowTicks(l.peakStart, l.peakEnd);
      this.sayAssist('assist.watchTicks');
    } else if (kind === 'discShadow') {
      const b = this.view.bounds;
      const r = clueLayerOf(P2).dodge!.region;
      this.discShadow?.destroy();
      this.discShadow = this.add.circle(b.x + r.x * b.width, b.y + r.y * b.height, r.r * b.width, 0x000000, 0.18)
        .setStrokeStyle(2, 0xffe3c8, 0.7).setDepth(DEPTH.print + 8);
      this.sayAssist('assist.discShadow');
    } else if (kind === 'notchGlow') {
      const top = this.overlayCarrierArea.getByName('top') as Phaser.GameObjects.Container;
      for (const n of [...this.overlayCarrierArea.list, ...top.list]) {
        if (n.name.startsWith('notch_')) this.briefHighlight(n.name, [n as Phaser.GameObjects.Rectangle]);
      }
      this.sayAssist('assist.notchGlow');
    } else {
      const b = this.view.bounds;
      this.cropGuide?.destroy();
      this.cropGuide = this.add.graphics().setDepth(DEPTH.print + 8);
      this.cropGuide.lineStyle(2, 0xffe3c8, 0.9).lineBetween(b.right, b.y - 8, b.right, b.bottom + 8);
      this.sayAssist('assist.cropGuide');
    }
  }

  private sayAssist(key: string): void {
    // Keep the live instructions or readout while the player is timing a print.
    if (this.statusFn && (this.sheet || this.isExposing || this.lampBusy)) return;
    this.say(key);
  }

  // ----------------------------------------------------------------
  // Clue board pinning (Req 10.1): note cards stack down the board
  // ----------------------------------------------------------------
  private pinToBoard(clueId: string, text: () => string): void {
    gameState.addBoardPin(clueId);
    const idx = gameState.boardPins.length - 1;
    if (idx < this.boardCount || idx >= BOARD_SLOTS) return;
    // The card fills its own slot: progress reads as empty versus filled slots, no counters (Req 10.3).
    const x = LAYOUT.clueBoardX, y = boardSlotY(idx);
    const slot = this.boardSlots[idx];
    slot?.img.setVisible(false); slot?.shadow?.setVisible(false);
    this.slotRecesses[idx]?.setVisible(false);
    placeProp(this, 'st_card', x, y + BOARD_SLOT_H / 2, DEPTH.stations + 2);
    const cardText = this.add.text(x, y + BOARD_SLOT_H / 2, '', {
      color: INK, fontSize: '14px', fontFamily: FONT.ui, lineSpacing: 2, align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH.stations + 3);
    bindText(cardText, text, BOARD_CARD_W - 20);
    placeProp(this, 'st_pin', x - BOARD_CARD_W / 2 + 10, y + 8, DEPTH.stations + 4);
    this.boardCount = idx + 1;
  }


  // ----------------------------------------------------------------
  // Tongs: either drag the sheet or pick up and place it in two taps.
  // ----------------------------------------------------------------
  private canCarrySheet(): boolean {
    return (this.sheetStation === 'dev' || this.sheetStation === 'stop') && !this.note.waiting && !this.loupeView;
  }

  private nextBath(): Station | null {
    const station = this.sheetStation;
    return station === 'dev' ? 'stop' : station === 'stop' ? 'fix' : null;
  }

  private stationAt(x: number, y: number): Station | null {
    for (const station of ['dev', 'stop', 'fix'] as const) {
      const tray = this.trays[station];
      if (tray.getBounds().contains(x, y)) return station;
    }
    return null;
  }

  private pickUpSheet(p?: Phaser.Input.Pointer): void {
    if (!this.canCarrySheet() || this.carry || p && !p.wasTouch && p.button !== 0) return;
    const position = p ?? this.bathPosition(this.sheetStation!);
    this.agitating = false;
    this.carry = { x: position.x, y: position.y, press: p ? { id: p.id, x: p.x, y: p.y, lifted: false } : null, dipTime: 0 };
    this.setStatus(null);
    this.tips.hide();
    this.clearHintSlip();
    this.onPlayerInput();
    this.highlights.clearHover();
    // Keep the bath targets available on the same keyboard event as pickup.
    for (const key of this.bathKeys.values()) key.hidden = false;
  }

  private releaseSheet(p: Phaser.Input.Pointer): void {
    const carry = this.carry;
    if (!carry?.press || carry.press.id !== p.id) return;
    if (p.wasCanceled) {
      this.returnSheet();
      return;
    }
    const moved = carry.press.lifted || Math.hypot(p.x - carry.press.x, p.y - carry.press.y) > 6;
    carry.press = null;
    if (moved) this.dropSheet(this.stationAt(p.x, p.y));
  }

  private stopSheet(): void {
    if (!this.sheet) return;
    const result = moveToStop(this.sheet);
    if (!result.ok) return;
    this.sheet = result.sheet;
    this.setStatus(null);
    this.showImmersion('stop');
  }

  private dropSheet(destination: Station | null): void {
    if (!this.carry || !this.sheet) return;
    const station = this.sheetStation;
    if (station === 'dev' && destination === 'stop') {
      this.stopSheet();
    } else if (station === 'stop' && destination === 'fix') {
      const result = moveToFixer(this.sheet);
      if (result.ok) {
        this.sheet = result.sheet;
        this.showImmersion('fix');
      }
      this.setStatus(null);
    } else if (station === destination) {
      this.setStatus(null);
    } else {
      this.returnSheet(destination === 'fix' ? 'status.skipStop' : destination === 'dev' ? 'status.backToDeveloper' : undefined);
      return;
    }
    this.carry = null;
    this.onPlayerInput();
  }

  private returnSheet(message?: string): void {
    if (!this.carry) return;
    this.carry = null;
    this.sayBriefly(message ?? (this.sheetStation === 'stop' ? 'status.returnedStop' : 'status.returnedDeveloper'));
  }

  private showImmersion(station: Station): void {
    const p = this.bathPosition(station);
    const ripple = this.add.ellipse(p.x, p.y + 2, 76, 20)
      .setStrokeStyle(2, 0xffdab8, 0.9).setDepth(DEPTH.stations + 8);
    this.tweens.add({ targets: ripple, scale: this.reducedMotion ? 1 : 1.45, alpha: 0,
      duration: 540, onComplete: () => ripple.destroy() });
  }

  // ----------------------------------------------------------------
  // Chemistry display (Req 2.1) and the reserve bottle (Req 2.4)
  // ----------------------------------------------------------------
  private updateChemDisplay(): void {
    const level = Phaser.Math.Clamp(gameState.chemistry.amount / CHEM_START, 0, 1);
    this.applyBottleLevel(this.chemFill, this.chemMeniscus, this.chemBottle, level);
    if (gameState.chemistry.reserveRevealed && !this.reserveBottle) {
      const x = LAYOUT.chemBottleX + RESERVE_BOTTLE_DX, y = onCounter('st_bottle_empty', BOTTLE_SCALE);
      const bm = propMeta('st_bottle_empty');
      const placed = placeProp(this, 'st_bottle_empty', x, y, DEPTH.stations, BOTTLE_SCALE);
      this.reserveBottle = placed.img.setTint(0xd8c4a8).setInteractive();
      const fill = this.add.image(placed.img.x, y, 'st_bottle_full').setDisplaySize(bm.w * BOTTLE_SCALE, bm.h * BOTTLE_SCALE).setDepth(DEPTH.stations + 1).setTint(0xf0dcc0);
      const men = this.add.rectangle(placed.img.x, y, bm.w * 0.5 * BOTTLE_SCALE, 2, 0xffe9d6, 0.55).setDepth(DEPTH.stations + 2);
      this.applyBottleLevel(fill, men, placed.img, 1); // the reserve bottle is full
      this.names.focus(this.names.attach(this.reserveBottle, () => t('label.reserve'), true));
      bindText(this.add.text(x, y - 60, '', { color: TEXT, fontSize: '14px', fontFamily: FONT.note, align: 'center' })
        .setOrigin(0.5, 1).setDepth(DEPTH.stations + 1), () => td('reserveLabel', STORY.reserveLabel), 130);
    }
  }

  /** Show the full-glass render from the bottom up to `level` of the bottle's liquid range; a bright line marks the surface. */
  private applyBottleLevel(fill: Phaser.GameObjects.Image, meniscus: Phaser.GameObjects.Rectangle, bottle: Phaser.GameObjects.Image, level: number): void {
    const m = propMeta('st_bottle_empty');
    const range = { top: m.anchors.top[1], bottom: m.anchors.inner_bottom[1] };
    const surfaceY = range.bottom + (range.top - range.bottom) * Math.max(level, BOTTLE_MIN_FILL); // logical y inside the sprite (down is +)
    const texH = fill.height;
    const k = texH / m.h;
    fill.setCrop(0, Math.round(surfaceY * k), fill.width, Math.max(0, texH - Math.round(surfaceY * k)));
    fill.setVisible(level > 0);
    const top = bottle.y - bottle.displayHeight / 2;
    meniscus.setPosition(bottle.x, top + surfaceY * BOTTLE_SCALE).setVisible(level > 0);
  }

  // ----------------------------------------------------------------
  // Mute (Req 12.3, 14.4)
  // ----------------------------------------------------------------
  private setupMute(): void {
    const W = this.cameras.main.width;
    this.muteBtn = this.add.text(W - 20, 20, gameState.muted ? '✕' : '♪', {
      color: '#ff8a6a', fontSize: '22px', fontFamily: FONT.ui, backgroundColor: '#140a07cc', padding: { x: 6, y: 2 },
    }).setOrigin(1, 0).setDepth(DEPTH.hud).setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', () => this.toggleMute());
  }

  private toggleMute(): void {
    gameState.toggleMute();
    this.muteBtn.setText(gameState.muted ? '✕' : '♪');
    this.muteBtn.setColor(gameState.muted ? '#a98a7a' : '#ff8a6a');
  }

  // ----------------------------------------------------------------
  // Step management
  // ----------------------------------------------------------------
  private advanceTo(step: Step): void {
    this.clearHintSlip();
    this.names.clear();
    this.step = step;
    this.clearHighlights();
    this.beacons.clear();
    this.knocks = 0;
    gameState.advanceStep(step as Parameters<typeof gameState.advanceStep>[0]);
    this.paintContactStrip();
    gameState.hintDirector.onPlayerInput();
  }

  private offerAction(label: string, run?: () => void, body?: () => string): void {
    this.tips.hide();
    this.clearHintSlip();
    this.clearHighlights();
    this.setStatus(null);
    this.note.show({ body, action: { label: () => t(label), run: () => { this.onPlayerInput(); run?.(); } } });
  }

  /** Status line: a dictionary key plus parameters, so it re-renders in the other language on a switch. */
  private say(key: string, params?: Record<string, string | number>): void {
    this.setStatus(() => t(key, params));
  }

  private sayBriefly(key: string): void {
    const feedback = () => t(key);
    this.setStatus(feedback);
    this.time.delayedCall(2400, () => {
      if (this.statusFn === feedback) this.setStatus(null);
    });
  }

  private setStatus(fn: (() => string) | null): void {
    this.statusFn = fn;
    this.renderStatus();
  }

  private renderStatus(): void {
    const msg = this.statusFn ? this.statusFn() : '';
    setWrapped(this.statusLabel, msg, STATUS_MAX_W_PX);
    this.statusLabel.setVisible(msg.length > 0 && !this.loupeView);
  }

  private onPlayerInput(): void {
    gameState.hintDirector.onPlayerInput();
    this.setBeacons(false);
  }
}
