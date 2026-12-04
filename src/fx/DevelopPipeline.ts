/**
 * DevelopPipeline — Req 1.3, 1.8, 6.1–6.4. Custom Phaser PostFXPipeline: maps development time to
 * per-pixel density from the latent image (inverted luminance), with over-development fog, dodge and grain.
 * One pipeline instance per print sprite; PrintView sets the uniforms every frame through `params`.
 */
import Phaser from 'phaser';
import fragment from './shaders/develop.frag?raw';
import emulsion from './shaders/emulsion.glsl?raw';
import {
  CLUE_GHOST_ALPHA, CLUE_RAMP_S, DODGE_BAND_SOFT, DODGE_GLASS, DODGE_LIGHTEN, EXPOSURE_GAIN, FOG_RAMP_S, GRAIN_FPS,
  GRAIN_STRENGTH, LATENT_SPREAD_S, OVERDEVELOP_DARKEN,
} from '../config/tuning';

export interface DevelopUniforms {
  /** On-screen rect of the print in 0..1 of the canvas, y from the top. */
  rect: [number, number, number, number];
  isClue: boolean;
  devTime: number;
  revealStart: number;
  peakStart: number;
  peakEnd: number;
  fogStart: number;
  exposureGain: number;
  plateDensity: number;
  clueToneLift: number;
  paperTint: readonly [number, number, number];
  dodgeCoverage: number;
  /** [min, max] coverage band of the clue layer, or null when the puzzle has no dodging. */
  dodgeBand: [number, number] | null;
  reducedMotion: boolean;
}

export const DEFAULT_UNIFORMS: DevelopUniforms = {
  rect: [0, 0, 1, 1], isClue: false, devTime: 0, revealStart: 0, peakStart: 1, peakEnd: 2, fogStart: 3,
  exposureGain: EXPOSURE_GAIN, plateDensity: 1, clueToneLift: 0, paperTint: [1, 1, 1],
  dodgeCoverage: 0, dodgeBand: null, reducedMotion: false,
};

export function withEmulsion(fragmentSource: string): string {
  return fragmentSource.replace('// EMULSION', emulsion);
}

export function grainTime(time: number, still: boolean): number {
  return still ? 0 : Math.floor((time / 1000) * GRAIN_FPS) % 97;
}

export class DevelopPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  static readonly KEY = 'DevelopPipeline';
  params: DevelopUniforms = { ...DEFAULT_UNIFORMS };

  constructor(game: Phaser.Game) {
    super({ game, name: DevelopPipeline.KEY, fragShader: withEmulsion(fragment) });
  }

  onPreRender(): void {
    const p = this.params;
    this.set4f('uRect', ...p.rect);
    this.set1f('uIsClue', p.isClue ? 1 : 0);
    this.set1f('uDevTime', p.devTime);
    this.set1f('uRevealStart', p.revealStart);
    this.set1f('uPeakStart', p.peakStart);
    this.set1f('uPeakEnd', p.peakEnd);
    this.set1f('uFogStart', p.fogStart);
    this.set1f('uFogRamp', FOG_RAMP_S);
    this.set1f('uExposureGain', p.exposureGain);
    this.set1f('uPlateDensity', p.plateDensity);
    this.set1f('uClueToneLift', p.clueToneLift);
    this.set3f('uPaperTint', ...p.paperTint);
    this.set1f('uLatentSpread', LATENT_SPREAD_S);
    this.set1f('uOverDarken', OVERDEVELOP_DARKEN);
    this.set1f('uClueRamp', CLUE_RAMP_S);
    this.set1f('uClueGhost', CLUE_GHOST_ALPHA);
    this.set4f('uDodgeGlass', ...DODGE_GLASS);
    this.set1f('uDodgeCoverage', p.dodgeCoverage);
    const band = p.dodgeBand;
    this.set3f('uDodgeBand', band ? band[0] : -1, band ? band[1] : 1, DODGE_BAND_SOFT);
    this.set1f('uDodgeLighten', DODGE_LIGHTEN);
    this.set1f('uGrain', GRAIN_STRENGTH);
    // Grain is frozen under prefers-reduced-motion (information is unaffected).
    this.set1f('uTime', grainTime(this.game.loop.time, p.reducedMotion));
  }
}
