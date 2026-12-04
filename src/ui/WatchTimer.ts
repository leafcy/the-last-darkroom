import Phaser from 'phaser';
import { DEPTH, FONT, LAYOUT, WATCH_LIT_SECONDS } from '../config/tuning';
import { t } from '../i18n';
import { CRACK_VIEW_HALF, parseCrackSvg } from '../photo/crackPath';
import { CRACK_SVG_CACHE_KEY } from '../photo/FrameComposer';
import { propMeta } from '../stations/StationSprites';

const BENCH_SCALE = 0.83;
const LIFTED = { x: 1046, y: 287, radius: 54, angle: -79 };
type WatchKey = 'st_watch' | 'st_watch_detail';
type WatchPoint = { x: number; y: number };
type ProjectDial = (x: number, y: number) => WatchPoint;
export type WatchDecision = 'timing' | 'transfer' | 'late' | 'release' | 'over';

/** Transform the dial into the baked sprite's projected plane, including the strap's angle on the bench. */
function dialProjection(key: WatchKey, scale: number): ProjectDial {
  const { dial, dialRight, dialDown } = propMeta(key).anchors;
  return (x, y) => ({
    x: ((dialRight[0] - dial[0]) * x + (dialDown[0] - dial[0]) * y) * scale,
    y: ((dialRight[1] - dial[1]) * x + (dialDown[1] - dial[1]) * y) * scale,
  });
}

function watchImage(scene: Phaser.Scene, key: WatchKey | 'st_watch_glare', scale: number): Phaser.GameObjects.Image {
  const { w, h, anchors: { dial } } = propMeta(key);
  return scene.add.image(0, 0, key).setOrigin(dial[0] / w, dial[1] / h).setDisplaySize(w * scale, h * scale);
}

function paintCrack(scene: Phaser.Scene, project: ProjectDial, lineWidth: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().lineStyle(lineWidth, 0x251816, 0.92);
  for (const line of parseCrackSvg(scene.cache.text.get(CRACK_SVG_CACHE_KEY) as string)) {
    g.beginPath();
    line.forEach((p, i) => {
      const q = project(p.x / CRACK_VIEW_HALF, p.y / CRACK_VIEW_HALF);
      if (i) g.lineTo(q.x, q.y);
      else g.moveTo(q.x, q.y);
    });
    g.strokePath();
  }
  return g;
}

function angleOf(seconds: number, period: number): number {
  return (seconds / period - 0.25) * Math.PI * 2;
}

function paintHand(g: Phaser.GameObjects.Graphics, project: ProjectDial, angle: number, radius: number, width: number, color: number): void {
  const end = project(Math.cos(angle) * radius, Math.sin(angle) * radius);
  const heel = project(-Math.cos(angle) * 0.12, -Math.sin(angle) * 0.12);
  g.lineStyle(width, color).lineBetween(heel.x, heel.y, end.x, end.y);
}

function dialArc(project: ProjectDial, radius: number, from: number, to: number): WatchPoint[] {
  return Array.from({ length: 33 }, (_, i) => {
    const a = Phaser.Math.Linear(from, to, i / 32);
    return project(Math.cos(a) * radius, Math.sin(a) * radius);
  });
}

/** The same case and crack, viewed face-on for the ending comparison. */
export function addWatchComparison(scene: Phaser.Scene, x: number, y: number, radius: number): Phaser.GameObjects.Container {
  const m = propMeta('st_watch_detail');
  const scale = radius / (m.anchors.dialRight[0] - m.anchors.dial[0]);
  const project = dialProjection('st_watch_detail', scale);
  const hands = scene.add.graphics();
  paintHand(hands, project, angleOf(36, 60), 0.52, 3, 0x5a4c41);
  paintHand(hands, project, angleOf(48, 60), 0.77, 2.3, 0x5a4c41);
  hands.fillStyle(0x6d5944).fillCircle(0, 0, 2.7);
  return scene.add.container(x, y, [watchImage(scene, 'st_watch_detail', scale), hands, paintCrack(scene, project, 2.4)])
    .setDepth(DEPTH.print + 5).setAngle(83);
}

export class WatchTimer {
  readonly target: Phaser.GameObjects.Image;
  private readonly bench: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly hands: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly project = dialProjection('st_watch', BENCH_SCALE);
  private readonly raisedWatch: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Container;
  private readonly faceHands: Phaser.GameObjects.Graphics;
  private readonly faceProject: ProjectDial;
  private readonly cue: Phaser.GameObjects.Text;
  private readonly pose = { lift: 0 };
  private raised = false;
  private lastWholeSecond = -1;

  constructor(private readonly scene: Phaser.Scene, private readonly reducedMotion: boolean) {
    const m = propMeta('st_watch');
    const { dial } = m.anchors;
    const x = LAYOUT.watchX, y = LAYOUT.watchY;
    const s = m.shadow!;
    this.shadow = scene.add.image(x + (s.dx - dial[0]) * BENCH_SCALE, y + (s.dy - dial[1]) * BENCH_SCALE, 'st_watch_shadow')
      .setOrigin(0).setDisplaySize(s.w * BENCH_SCALE, s.h * BENCH_SCALE).setDepth(DEPTH.stations - 1).setAlpha(0.78);

    this.target = watchImage(scene, 'st_watch', BENCH_SCALE).setInteractive({ pixelPerfect: true, alphaTolerance: 32 });
    this.hands = scene.add.graphics();
    const glare = watchImage(scene, 'st_watch_glare', BENCH_SCALE).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.29);
    this.glow = scene.add.graphics().setAlpha(0);
    this.glow.lineStyle(3, 0xffc299, 0.82).strokePoints(dialArc(this.project, 1.08, 0, Math.PI * 2), true);
    this.bench = scene.add.container(x, y, [this.target, this.hands, paintCrack(scene, this.project, 0.85), glare, this.glow])
      .setDepth(DEPTH.stations);

    const detail = propMeta('st_watch_detail');
    const scale = LIFTED.radius / (detail.anchors.dialRight[0] - detail.anchors.dial[0]);
    this.faceProject = dialProjection('st_watch_detail', scale);
    this.faceHands = scene.add.graphics();
    this.face = scene.add.container(0, 0, [
      watchImage(scene, 'st_watch_detail', scale), this.faceHands, paintCrack(scene, this.faceProject, 2.6),
    ]).setAngle(LIFTED.angle);
    this.cue = scene.add.text(0, 15, '', {
      fontFamily: FONT.ui, fontSize: '21px', fontStyle: 'bold', color: '#24140f',
      backgroundColor: '#f3dfbb', padding: { x: 3, y: 1 }, align: 'center',
    }).setOrigin(0.5).setName('watchCue');
    this.raisedWatch = scene.add.container(x, y, [this.face, this.cue]).setDepth(DEPTH.status - 1);
    this.renderPose();
  }

  /** The dark hand and seconds sweep stay on the dial as the timer ticks. */
  update(elapsedS: number, running: boolean, decision: WatchDecision | null): void {
    this.setRaised(decision !== null);
    const copy = decision && decision !== 'timing' ? t(`watch.${decision}`) : '';
    if (this.cue.text !== copy) this.cue.setText(copy);
    this.cue.setVisible(!!copy);

    if (this.bench.visible) this.paintTiming(this.hands, this.project, elapsedS, 1);
    if (this.raisedWatch.visible) this.paintTiming(this.faceHands, this.faceProject, elapsedS, 2);
    const whole = Math.floor(elapsedS);
    if (running && !decision && !this.reducedMotion && whole !== this.lastWholeSecond) {
      this.lastWholeSecond = whole;
      this.scene.tweens.killTweensOf(this.glow);
      this.scene.tweens.add({ targets: this.glow.setAlpha(1), alpha: 0, duration: 400 });
    }
  }

  private paintTiming(g: Phaser.GameObjects.Graphics, project: ProjectDial, elapsedS: number, scale: number): void {
    g.clear();
    paintHand(g, project, angleOf(elapsedS, 3600), 0.55, 1.9 * scale, 0x251a17);
    paintHand(g, project, angleOf(elapsedS, 60), 0.82, 1.6 * scale, 0x551711);
    g.fillStyle(0x62452f).fillCircle(0, 0, 1.2 * scale);
  }

  private setRaised(raised: boolean): void {
    if (raised === this.raised) return;
    this.raised = raised;
    const lift = raised ? 1 : 0;
    this.scene.tweens.killTweensOf(this.pose);
    if (this.reducedMotion) {
      this.pose.lift = lift;
      this.renderPose();
      return;
    }
    this.scene.tweens.add({
      targets: this.pose, lift, duration: raised ? 430 : 320, ease: 'Sine.easeInOut',
      onUpdate: () => this.renderPose(), onComplete: () => this.renderPose(),
    });
  }

  private renderPose(): void {
    const { lift } = this.pose;
    const lerp = Phaser.Math.Linear;
    const x = lerp(LAYOUT.watchX, LIFTED.x, lift);
    const y = lerp(LAYOUT.watchY, LIFTED.y, lift);
    // Match centres and crossfade the bench projection into the opening dial plane.
    const faceAlpha = Phaser.Math.SmoothStep(lift, 0.10, 0.58);
    this.bench.setPosition(x, y).setAlpha(1 - faceAlpha).setVisible(faceAlpha < 1);
    this.raisedWatch.setPosition(x, y).setScale(lerp(0.39, 1, lift), lerp(0.16, 1, lift))
      .setAlpha(faceAlpha).setVisible(faceAlpha > 0);
    this.shadow.setAlpha(lerp(0.78, 0.22, lift));
    this.target.input!.enabled = lift === 0 && !this.raised;
  }

  /** Tier-3 assist: mark the lift window around the watch rim. */
  showWindowTicks(fromS: number, toS: number): void {
    const marks = (container: Phaser.GameObjects.Container, project: ProjectDial) => {
      const g = this.scene.add.graphics();
      g.lineStyle(3, 0xffe0a0).strokePoints(dialArc(project, 1.24, angleOf(fromS, 60), angleOf(toS, 60)));
      container.add(g);
      return g;
    };
    const benchMarks = marks(this.bench, this.project);
    const faceMarks = marks(this.face, this.faceProject);
    this.scene.time.delayedCall(WATCH_LIT_SECONDS * 1000, () => { benchMarks.destroy(); faceMarks.destroy(); });
  }
}
