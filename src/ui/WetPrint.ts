import Phaser from 'phaser';
import { grainTime, withEmulsion, type DevelopUniforms } from '../fx/DevelopPipeline';
import fragment from '../fx/shaders/wet-print.frag?raw';
import {
  CLUE_GHOST_ALPHA, CLUE_RAMP_S, DEPTH, DODGE_BAND_SOFT, DODGE_GLASS, DODGE_LIGHTEN, FOG_RAMP_S, GRAIN_STRENGTH, LAYOUT,
  LATENT_SPREAD_S, OVERDEVELOP_DARKEN, PAPER_COLOR,
} from '../config/tuning';
import type { PrintEmulsion } from './PrintView';

type Vec3 = readonly [number, number, number];
type Vec4 = readonly [number, number, number, number];
type Position = { x: number; y: number };

const scalar = (value: number) => ({ type: '1f', value });
const vec3 = ([x, y, z]: Vec3) => ({ x, y, z });
const vec4 = ([x, y, z, w]: Vec4) => ({ x, y, z, w });
const timing = (p: DevelopUniforms) => vec4([p.revealStart, p.peakStart, p.peakEnd, p.fogStart]);
const held = { pose: [87, 46, 4, -8], surface: [0.14, 6.5, 0, 1], tint: [1, 1, 1] } as const;
const baths = {
  dev: { pose: [89, 22, -15, -1], surface: [0.10, 0.9, 10, 0], tint: [0.71, 0.63, 0.57] },
  stop: { pose: [85, 23, -9, 1], surface: [0.07, 0.7, 10.2, 0], tint: [0.93, 0.85, 0.69] },
  fix: { pose: [83, 23, -5, 0.5], surface: [0.05, 0.55, 9.9, 0], tint: [0.91, 0.89, 0.85] },
} as const;

// Grip below the right corner, with the upper jaw overlapping the emulsion by a few pixels.
const GRIP_U = 0.956;
const GRIP_V = 0.42;
const paper = Phaser.Display.Color.IntegerToColor(PAPER_COLOR);

/** Small physical sheet, sampled from the same live emulsion as the reading surface. */
export class WetPrint {
  private readonly sheet: Phaser.GameObjects.Shader;
  private readonly benchShadow: Phaser.GameObjects.Ellipse;
  private baseTexture = '';
  private clueTexture = '';

  constructor(private readonly scene: Phaser.Scene) {
    const shader = new Phaser.Display.BaseShader('WetPrint', withEmulsion(fragment), undefined, {
      uPlateTiming: { type: '4f', value: vec4([0, 0, 0, 0]) },
      uClueTiming: { type: '4f', value: vec4([0, 0, 0, 0]) },
      uClueEnabled: scalar(0),
      uCrop: { type: '4f', value: vec4([0, 0, 1, 1]) },
      uPaper: { type: '3f', value: vec3([paper.red / 255, paper.green / 255, paper.blue / 255]) },
      uBathTint: { type: '3f', value: vec3(held.tint) },
      uPose: { type: '4f', value: vec4(held.pose) },
      uSurface: { type: '4f', value: vec4(held.surface) },
      uDevTime: scalar(0), uFogRamp: scalar(FOG_RAMP_S), uExposureGain: scalar(0), uPlateDensity: scalar(1),
      uClueToneLift: scalar(0), uLatentSpread: scalar(LATENT_SPREAD_S), uOverDarken: scalar(OVERDEVELOP_DARKEN),
      uClueRamp: scalar(CLUE_RAMP_S), uClueGhost: scalar(CLUE_GHOST_ALPHA),
      uDodgeGlass: { type: '4f', value: vec4(DODGE_GLASS) },
      uDodgeCoverage: scalar(0),
      uDodgeBand: { type: '3f', value: vec3([-1, -1, DODGE_BAND_SOFT]) },
      uDodgeLighten: scalar(DODGE_LIGHTEN), uTime: scalar(0), uGrain: scalar(GRAIN_STRENGTH),
    });
    this.sheet = scene.add.shader(shader, 0, 0, 116, 72).setVisible(false);
    this.benchShadow = scene.add.ellipse(0, 0, 88, 15, 0x100705).setVisible(false);
  }

  hide(): void {
    this.sheet.setVisible(false);
    this.benchShadow.setVisible(false);
  }

  show(emulsion: PrintEmulsion, point: Position, depth: number, bath: keyof typeof baths | null, benchY: number): Position {
    const model = bath ? baths[bath] : held;
    const u = GRIP_U - 0.5, v = GRIP_V - 0.5;
    const [width, height, skew, slope] = model.pose;
    const [perspective, curl] = model.surface;
    const dx = u * width * (1 + perspective * v) + skew * v;
    const dy = v * height + slope * u + curl * (1 - GRIP_U) ** 2 * (0.4 + 0.6 * GRIP_V);
    const x = bath ? point.x : point.x - dx;
    const y = bath ? point.y : point.y - dy;
    this.sheet.setPosition(x, y).setDepth(depth).setVisible(true);

    const lightDistance = Phaser.Math.Clamp((benchY - y + 28) / 86, 0, 1);
    this.benchShadow.setVisible(!bath && lightDistance < 1).setDepth(DEPTH.stations - 1)
      .setPosition(x - 6 - lightDistance * 10, Phaser.Math.Clamp(y + 28, benchY + 7, LAYOUT.counterSurfaceY - 7))
      .setScale(0.91 + lightDistance * 0.23, 0.95 + lightDistance * 0.65).setAlpha(0.31 * (1 - lightDistance));

    const { baseTexture, plate, clue, crop } = emulsion;
    const clueTexture = emulsion.clueTexture ?? baseTexture;
    const sampling = { wrapS: 'clamp_to_edge', wrapT: 'clamp_to_edge' };
    if (this.baseTexture !== baseTexture) {
      this.sheet.setSampler2D('iChannel0', baseTexture, 0, sampling);
      this.baseTexture = baseTexture;
    }
    if (this.clueTexture !== clueTexture) {
      this.sheet.setSampler2D('iChannel1', clueTexture, 1, sampling);
      this.clueTexture = clueTexture;
    }
    const band = plate.dodgeBand ?? [-1, -1];
    const values = {
      uPlateTiming: timing(plate), uClueTiming: timing(clue ?? plate), uClueEnabled: Number(!!clue),
      uCrop: vec4([crop.x, crop.y, crop.w, crop.h]), uBathTint: vec3(model.tint),
      uPose: vec4(model.pose), uSurface: vec4(model.surface), uDevTime: plate.devTime,
      uExposureGain: plate.exposureGain, uPlateDensity: plate.plateDensity, uClueToneLift: clue?.clueToneLift ?? 0,
      uDodgeCoverage: plate.dodgeCoverage, uDodgeBand: vec3([band[0], band[1], DODGE_BAND_SOFT]),
      uTime: grainTime(this.scene.game.loop.time, plate.reducedMotion),
    };
    for (const [key, value] of Object.entries(values)) this.sheet.setUniform(`${key}.value`, value);
    return { x: x + dx, y: y + dy };
  }
}

/** Separate the lower jaw at its tip so the paper can pass between the two jaws. */
export function tongsJawTextures(scene: Phaser.Scene): { upper: string; lower: string } {
  const upper = 'tongs-above-paper', lower = 'tongs-below-paper';
  if (scene.textures.exists(upper)) return { upper, lower };
  const source = scene.textures.get('st_tongs').getSourceImage() as HTMLImageElement;
  const below = scene.textures.createCanvas(lower, source.width, source.height)!;
  const ctx = below.getContext();
  ctx.beginPath();
  ctx.moveTo(0, 12); ctx.lineTo(12, 13); ctx.lineTo(45, 19); ctx.lineTo(45, 40); ctx.lineTo(0, 40);
  ctx.closePath(); ctx.clip();
  ctx.drawImage(source, 0, 0);
  below.refresh();
  const above = scene.textures.createCanvas(upper, source.width, source.height)!;
  const front = above.getContext();
  front.drawImage(source, 0, 0);
  front.globalCompositeOperation = 'destination-out';
  front.drawImage(below.getSourceImage() as HTMLCanvasElement, 0, 0);
  above.refresh();
  return { upper, lower };
}
