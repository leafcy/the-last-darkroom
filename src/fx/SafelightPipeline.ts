/**
 * SafelightPipeline — the safelight multiply tint as a real shader (Task 2.3). A post-FX pass on a
 * full-screen white image that is drawn with MULTIPLY blending, so the scene beneath only gets dimmer
 * and redder. See fx/shaders/safelight.frag; colours and radius come from tuning.ts.
 */
import Phaser from 'phaser';
import fragShader from './shaders/safelight.frag?raw';
import { SAFELIGHT_FLICKER_BOOST, SAFELIGHT_MID_STOP, SAFELIGHT_RADIUS_PX, SAFELIGHT_TINT } from '../config/tuning';

export class SafelightPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  static readonly KEY = 'SafelightPipeline';
  intensity = 0;
  flicker = 0;
  lamp = { x: 0, y: 0 };

  constructor(game: Phaser.Game) {
    super({ game, name: SafelightPipeline.KEY, fragShader });
  }

  onPreRender(): void {
    const n = (v: number): number => v / 255;
    this.set2f('resolution', this.renderer.width, this.renderer.height);
    this.set1f('uIntensity', this.intensity);
    this.set1f('uFlicker', this.flicker);
    this.set2f('uLamp', this.lamp.x, this.lamp.y);
    this.set1f('uRadius', SAFELIGHT_RADIUS_PX);
    this.set1f('uMidStop', SAFELIGHT_MID_STOP);
    this.set1f('uBoost', SAFELIGHT_FLICKER_BOOST);
    this.set3f('uCentre', n(SAFELIGHT_TINT.centre[0]), n(SAFELIGHT_TINT.centre[1]), n(SAFELIGHT_TINT.centre[2]));
    this.set3f('uMid', n(SAFELIGHT_TINT.mid[0]), n(SAFELIGHT_TINT.mid[1]), n(SAFELIGHT_TINT.mid[2]));
    this.set3f('uEdge', n(SAFELIGHT_TINT.edge[0]), n(SAFELIGHT_TINT.edge[1]), n(SAFELIGHT_TINT.edge[2]));
  }
}
