import Phaser from 'phaser';
import { BACKGROUND_COLOR, LAYOUT } from './config/tuning';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { TitleScene } from './scenes/TitleScene';
import { DarkroomScene } from './scenes/DarkroomScene';
import { EndingScene } from './scenes/EndingScene';
import { getLang } from './i18n';
import { gameState } from './systems/GameState';
import { Events } from './systems/events';

declare global {
  interface Window {
    __TLD_LANG__?: () => string;
    /** Test inspector: every visible Text in the running scenes (string, bounds in logical px, name). */
    __TLD_TEXTS__?: () => Array<{ text: string; x: number; y: number; w: number; h: number; name: string; scene: string }>;
  }
}

// Req 17.3: target 1280×720, FIT scale, WebGL preferred.
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: BACKGROUND_COLOR,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: LAYOUT.width,
    height: LAYOUT.height,
  },
  scene: [BootScene, PreloadScene, TitleScene, DarkroomScene, EndingScene],
});

const syncSoundMute = () => game.sound.setMute(gameState.muted);
gameState.emitter.on(Events.MUTE_CHANGED, syncSoundMute);
game.events.once(Phaser.Core.Events.DESTROY, () => gameState.emitter.off(Events.MUTE_CHANGED, syncSoundMute));

// Test inspectors (like __DARKROOM_STATE__): current language and all visible texts, for the language acceptance runs.
window.__TLD_LANG__ = getLang;
window.__TLD_TEXTS__ = () => {
  const out: Array<{ text: string; x: number; y: number; w: number; h: number; name: string; scene: string }> = [];
  const walk = (o: Phaser.GameObjects.GameObject, scene: string): void => {
    if (o instanceof Phaser.GameObjects.Text) {
      if (!o.visible || o.alpha === 0 || !o.text) return;
      const b = o.getBounds();
      out.push({ text: o.text, x: b.x, y: b.y, w: b.width, h: b.height, name: o.name, scene });
    } else if (o instanceof Phaser.GameObjects.Container) {
      if (o.visible) o.list.forEach((c) => walk(c, scene));
    }
  };
  for (const sc of game.scene.getScenes(true)) sc.children.list.forEach((o) => walk(o, sc.scene.key));
  return out;
};
