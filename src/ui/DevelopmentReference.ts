import Phaser from 'phaser';
import { DEPTH, FONT, P1_CHAIR_DETAIL, P1_PLATE_CONTRAST_RAMP } from '../config/tuning';
import { DevelopPipeline, DEFAULT_UNIFORMS } from '../fx/DevelopPipeline';
import { t } from '../i18n';
import { bindText } from '../i18n/bind';
import { PrintView } from './PrintView';
import { Safelight } from './Safelight';

/** Two pieces of the same chair photograph, set out on the cabinet beside the work area. */
export class DevelopmentReference {
  private readonly objects: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text | Phaser.GameObjects.Graphics | Phaser.GameObjects.Image)[];
  private readonly samples: DevelopPipeline[];
  private readonly detail: Phaser.Geom.Rectangle;

  constructor(scene: Phaser.Scene, print: PrintView, peakStart: number, private readonly light: Safelight) {
    const box = P1_CHAIR_DETAIL;
    const b = print.bounds;
    this.detail = new Phaser.Geom.Rectangle(b.x + box.x * b.width, b.y + box.y * b.height, box.w * b.width, box.h * b.height);
    const depth = DEPTH.status - 1;
    const card = scene.add.rectangle(530, 558, 447, 80, 0xe6d6bf).setOrigin(0).setStrokeStyle(2, 0x7d6a58).setDepth(depth);
    this.objects = [card];
    this.samples = [
      { x: 589, time: peakStart - P1_PLATE_CONTRAST_RAMP.before, key: 'developRef.faint' },
      { x: 805, time: peakStart + P1_PLATE_CONTRAST_RAMP.after, key: 'developRef.separated' },
    ].map(({ x, time, key }) => {
      const image = print.addBaseSample(box, { cx: x, cy: 598, w: 94, h: 60 }, time, depth + 1);
      const caption = scene.add.text(x + 51, 598, '', {
        fontFamily: FONT.ui, fontSize: '18px', lineSpacing: 2, color: '#24140f',
      }).setOrigin(0, 0.5).setDepth(depth + 1).setName(key);
      bindText(caption, () => t(key));
      this.objects.push(image, caption);
      return image.getPostPipeline(DevelopPipeline.KEY) as DevelopPipeline;
    });

    const focus = scene.add.graphics().setDepth(depth + 1);
    focus.lineStyle(2, 0x1e100b, 0.8);
    focus.strokeRect(this.detail.x - 3, this.detail.y - 3, this.detail.width + 6, this.detail.height + 6);
    focus.lineStyle(1, 0xf2d9c4, 0.9);
    focus.strokeRect(this.detail.x - 2, this.detail.y - 2, this.detail.width + 4, this.detail.height + 4);
    this.objects.push(focus);
  }

  show(visible: boolean, whiteLight: boolean): void {
    for (const item of this.objects) item.setVisible(visible);
    if (!visible) return;
    const { centerX, centerY } = this.detail;
    const tint = whiteLight ? DEFAULT_UNIFORMS.paperTint : this.light.tintAt(centerX, centerY);
    for (const sample of this.samples) sample.params.paperTint = tint;
  }
}
