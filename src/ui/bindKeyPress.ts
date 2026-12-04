import type Phaser from 'phaser';

// Phaser can process the same queued event again before the end of a frame.
const handledKeyDowns = new WeakSet<KeyboardEvent>();

export function bindKeyPress(
  keyboard: Phaser.Input.Keyboard.KeyboardPlugin | null,
  key: string,
  action: () => void,
): void {
  keyboard?.on(`keydown-${key}`, (event: KeyboardEvent) => {
    if (event.repeat || handledKeyDowns.has(event)) return;
    handledKeyDowns.add(event);
    action();
  });
}
