import Phaser from 'phaser';
import { onLangChange } from '../i18n';

/** Activate only on a fresh press and release on the same object. */
export function bindObjectClick(target: Phaser.GameObjects.GameObject, run: () => void): void {
  let pressed: { id: number; time: number; x: number; y: number } | null = null;
  let lastClick = -Infinity;
  const moved = (p: Phaser.Input.Pointer) => pressed !== null && Math.hypot(p.x - pressed.x, p.y - pressed.y) > 8;
  target.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
    if (p.button === 0) pressed = { id: p.id, time: p.downTime, x: p.x, y: p.y };
  });
  target.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (pressed?.id === p.id && moved(p)) pressed = null;
  });
  target.on('pointerout', (p: Phaser.Input.Pointer) => {
    if (pressed?.id === p.id) pressed = null;
  });
  target.on('pointerup', (p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
    if (pressed?.id !== p.id) return;
    const activate = !p.wasCanceled && pressed.time === p.downTime && !moved(p) && p.upTime - lastClick >= 300;
    pressed = null;
    if (!activate) return;
    lastClick = p.upTime;
    run();
  });
}

/** A folded paper corner with a larger hit area than its visible crease. */
export function paperCorner(scene: Phaser.Scene, right: number, bottom: number, depth: number): Phaser.GameObjects.Triangle {
  const size = 29;
  return scene.add.triangle(right - size / 2 - 2, bottom - size / 2 - 2, 0, size, size, 0, size, size, 0xe9cfaf)
    .setStrokeStyle(2, 0x443125)
    .setDepth(depth)
    .setInteractive(new Phaser.Geom.Rectangle(-7, -7, size + 14, size + 14), Phaser.Geom.Rectangle.Contains)
    .setVisible(false);
}

/** The same item is reachable by Tab and native button activation. */
export function keyboardObject(
  scene: Phaser.Scene,
  label: () => string,
  run: () => void,
  showFocus: (focused: boolean) => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'object-key';
  button.hidden = true;
  button.textContent = label();
  const off = onLangChange(() => { button.textContent = label(); });
  button.addEventListener('focus', () => showFocus(true));
  button.addEventListener('blur', () => showFocus(false));
  button.addEventListener('click', run);
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });
  scene.game.canvas.parentElement!.append(button);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    off();
    showFocus(false);
    button.remove();
  });
  return button;
}
