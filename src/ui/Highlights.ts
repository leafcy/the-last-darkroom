import type Phaser from 'phaser';

export type HighlightTarget = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.PostPipeline;

/** Brighten the target's rendered pixels, including its original transparency. */
export class Highlights {
  private readonly sources = new Map<string, readonly HighlightTarget[]>();
  private readonly effects = new Map<HighlightTarget, Phaser.FX.ColorMatrix>();
  private hovered: Phaser.GameObjects.GameObject | null = null;

  constructor(scene: Phaser.Scene) {
    scene.input.on('gameout', () => this.clearHover());
  }

  set(name: string, targets: readonly HighlightTarget[]): void {
    if (targets.length) this.sources.set(name, targets);
    else this.sources.delete(name);
    const lit = new Map<HighlightTarget, number>();
    for (const [source, objects] of this.sources) {
      const brightness = source.startsWith('focus') ? 1.28 : 1.16;
      for (const object of objects) lit.set(object, Math.max(lit.get(object) ?? 1, brightness));
    }
    for (const [target, fx] of this.effects) {
      if (lit.has(target) && target.active) continue;
      // Phaser's remove method accepts ColorMatrix at runtime, though its types only list Controller.
      if (target.active) target.postFX.remove(fx as unknown as Phaser.FX.Controller);
      this.effects.delete(target);
    }
    for (const [target, brightness] of lit) {
      if (!target.active || !target.postFX) continue;
      const fx = this.effects.get(target) ?? target.postFX.addColorMatrix();
      this.effects.set(target, fx.brightness(brightness));
    }
  }

  clearHover(): void {
    this.hovered = null;
    this.set('hover', []);
  }

  clearTransient(): void {
    this.hovered = null;
    for (const name of this.sources.keys()) {
      if (!name.startsWith('focus')) this.set(name, []);
    }
  }

  attachHover(
    hit: Phaser.GameObjects.GameObject,
    targets: readonly HighlightTarget[],
    available: () => boolean = () => true,
  ): void {
    hit.on('pointerover', () => {
      if (!available()) return;
      this.hovered = hit;
      this.set('hover', targets);
    });
    const clear = (): void => { if (this.hovered === hit) this.clearHover(); };
    hit.on('pointerout', clear);
    hit.on('dragstart', clear);
    hit.on('destroy', clear);
  }
}
