import Phaser from 'phaser';
import { FALLBACK_TEXT_COLOR, FONT, LAYOUT } from '../config/tuning';
import { validateAtLoad } from '../data';
import { DevelopPipeline } from '../fx/DevelopPipeline';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    if (this.game.renderer.type !== Phaser.WEBGL) {
      const template = document.querySelector<HTMLTemplateElement>('#webgl-error-template')!;
      const help = document.importNode(template.content, true);
      const panel = help.querySelector<HTMLElement>('#webgl-error')!;
      panel.style.fontFamily = FONT.ui;
      panel.style.color = FALLBACK_TEXT_COLOR;

      this.game.canvas.hidden = true;
      this.game.canvas.after(help);
      panel.querySelector<HTMLElement>(`section[lang="${document.documentElement.lang}"] h1`)?.focus();
      return;
    }

    // Register the develop shader once; PrintView attaches it to print sprites. Req 1.3
    (this.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).pipelines.addPostPipeline(DevelopPipeline.KEY, DevelopPipeline);

    // Req 16.1, 16.2: in development, invalid data stops here with file path + JSON pointer.
    validateAtLoad().then(
      () => this.scene.start('Preload'),
      (e: Error) => {
        this.add.text(32, 32, e.message, { color: FALLBACK_TEXT_COLOR, fontSize: LAYOUT.fallbackFontSize / 2 });
        console.error(e.message);
      },
    );
  }
}
