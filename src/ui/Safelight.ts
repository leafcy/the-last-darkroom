/**
 * Safelight multiply layer (Task 2.3). Primary path: a full-screen Phaser Shader object running
 * fx/shaders/safelight.frag with MULTIPLY blending. Fallback path (no shader, or `?safelight=canvas`):
 * a canvas radial gradient image with the same colour stops and MULTIPLY blending.
 */
import Phaser from 'phaser';
import { SafelightPipeline } from '../fx/SafelightPipeline';
import { DEPTH, SAFELIGHT_FLICKER_BOOST, SAFELIGHT_MID_STOP, SAFELIGHT_RADIUS_PX, SAFELIGHT_TINT } from '../config/tuning';

export type SafelightMode = 'shader' | 'canvas';

declare global {
  interface Window { __SAFELIGHT_MODE__?: SafelightMode; }
}

const WHITE_KEY = 'safelight_white';
/** Phaser reads vec3 uniform values as {x, y, z}. */
const norm = (c: readonly [number, number, number]): { x: number; y: number; z: number } => ({ x: c[0] / 255, y: c[1] / 255, z: c[2] / 255 });

export class Safelight {
  readonly mode: SafelightMode;
  private shader: Phaser.GameObjects.Image | null = null;
  private pipeline: SafelightPipeline | null = null;
  private image: Phaser.GameObjects.Image | null = null;
  private level = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly lamp: { x: number; y: number }) {
    const { width: W, height: H } = scene.scale.gameSize;
    const forceCanvas = new URLSearchParams(window.location.search).get('safelight') === 'canvas';
    let mode: SafelightMode = 'canvas';
    if (!forceCanvas) {
      try { this.buildShader(W, H); mode = 'shader'; } catch (e) {
        console.warn('Safelight shader unavailable, using the canvas fallback', e);
        this.image?.destroy(); this.image = null; this.shader = null; this.pipeline = null;
      }
    }
    if (mode === 'canvas') this.buildCanvas(W, H);
    this.mode = mode;
    window.__SAFELIGHT_MODE__ = mode;
    this.setLevel(0);
  }

  private buildShader(W: number, H: number): void {
    const renderer = this.scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (renderer.type !== Phaser.WEBGL) throw new Error('WebGL required');
    if (!renderer.pipelines.getPostPipeline(SafelightPipeline.KEY)) renderer.pipelines.addPostPipeline(SafelightPipeline.KEY, SafelightPipeline);
    if (!this.scene.textures.exists(WHITE_KEY)) {
      const t = this.scene.textures.createCanvas(WHITE_KEY, 4, 4)!;
      t.getContext().fillStyle = '#fff'; t.getContext().fillRect(0, 0, 4, 4); t.refresh();
    }
    this.image = this.scene.add.image(W / 2, H / 2, WHITE_KEY).setDisplaySize(W, H)
      .setDepth(DEPTH.safelight).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.image.setPostPipeline(SafelightPipeline.KEY);
    this.pipeline = this.image.getPostPipeline(SafelightPipeline.KEY) as SafelightPipeline;
    this.pipeline.lamp = this.lamp;
    this.shader = this.image as never;
  }

  private buildCanvas(W: number, H: number): void {
    const key = 'safelight_mask';
    if (!this.scene.textures.exists(key)) {
      const t = this.scene.textures.createCanvas(key, W, H)!;
      const c = t.getContext();
      const g = c.createRadialGradient(this.lamp.x, this.lamp.y, 0, this.lamp.x, this.lamp.y, SAFELIGHT_RADIUS_PX);
      const rgb = (v: readonly number[]): string => `rgb(${v[0]},${v[1]},${v[2]})`;
      g.addColorStop(0, rgb(SAFELIGHT_TINT.centre));
      g.addColorStop(SAFELIGHT_MID_STOP, rgb(SAFELIGHT_TINT.mid));
      g.addColorStop(1, rgb(SAFELIGHT_TINT.edge));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      t.refresh();
    }
    this.image = this.scene.add.image(W / 2, H / 2, key).setDepth(DEPTH.safelight).setBlendMode(Phaser.BlendModes.MULTIPLY);
  }

  /** 0 = no tint (dark room before the lamp), 1 = full safelight. */
  setLevel(v: number): void {
    this.level = v;
    if (this.pipeline) this.pipeline.intensity = v; else this.image?.setAlpha(v);
  }

  getLevel(): number { return this.level; }

  /** Light at a point on the bench, for comparing separate samples under the same illumination. */
  tintAt(x: number, y: number): [number, number, number] {
    const f = Math.min(1, Math.hypot(x - this.lamp.x, y - this.lamp.y) / SAFELIGHT_RADIUS_PX);
    const { centre, mid, edge } = SAFELIGHT_TINT;
    const blend = (channel: 0 | 1 | 2): number => {
      const tint = f < SAFELIGHT_MID_STOP
        ? Phaser.Math.Linear(centre[channel], mid[channel], f / SAFELIGHT_MID_STOP)
        : Phaser.Math.Linear(mid[channel], edge[channel], (f - SAFELIGHT_MID_STOP) / (1 - SAFELIGHT_MID_STOP));
      return Phaser.Math.Linear(1, tint / 255, this.level);
    };
    return [blend(0), blend(1), blend(2)];
  }

  /** Tier-4 flicker amount; the canvas fallback approximates it with a slightly stronger tint. */
  setFlicker(v: number): void {
    if (this.pipeline) this.pipeline.flicker = v; else this.image?.setAlpha(Math.min(1, this.level * (1 - 0.15 * v)));
  }
}
