// The scoreboard after the match: a win means the field is held, a loss means
// the player was tagged out. Either way, the stats are read out and rematch is
// one tap away.

import { Scene } from '../scene.js';
import { buildArena, createAssetCache } from '../game/arena.js';
import { make, makeButton, isTouch, formatTime } from '../ui.js';
import { PlayScene } from './PlayScene.js';
import { BootScene } from './BootScene.js';

export class ResultScene extends Scene {
  constructor(game, result = {}) {
    super(game);
    this.victory = Boolean(result.victory);
    this.stats = result.stats || {};
  }

  create() {
    this.cache = createAssetCache();
    buildArena(this.root, this.cache);

    const camera = this.game.camera;
    camera.clear();
    camera.fov = 58;
    camera.near = 0.08;
    camera.far = 220;
    camera.rotation.order = 'YXZ';
    camera.updateProjectionMatrix();

    this.orbit = this.victory ? 0.6 : 2.2;
    this.portrait = false;
    this.leaving = false;

    this.onKeyDown = (event) => {
      if (event.code === 'Enter' || event.code === 'Space' || event.code === 'KeyR') {
        event.preventDefault();
        if (!event.repeat) this.retry();
      } else if (event.code === 'Escape' || event.code === 'KeyM') {
        event.preventDefault();
        if (!event.repeat) this.toMenu();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);

    const touch = isTouch();
    this.overlay = make('div', `overlay result-overlay${this.victory ? ' win' : ' loss'}`);
    document.getElementById('hud').appendChild(this.overlay);

    this.onOverlayDown = (event) => {
      if (event.target.closest('button')) return;
      event.preventDefault();
      this.retry();
    };
    this.overlay.addEventListener('pointerdown', this.onOverlayDown);

    const card = make('div', `overlay-card${this.victory ? '' : ' loss'}`, this.overlay);
    make('div', 'overlay-eyebrow', card).textContent = this.victory
      ? 'Match complete // Sector 07'
      : 'Tagged out // Sector 07';
    make('div', 'overlay-title', card).textContent = this.victory ? 'Field secured' : 'You\'re hit';
    make('div', 'overlay-sub', card).textContent = this.victory
      ? 'Every rival called their hit and the referee agrees. Sector 07 is yours — no live ammo was harmed.'
      : 'The rival team holds the field. Shake it off, load a fresh mid-cap and take it back.';

    const stats = this.stats;
    const rows = this.victory
      ? [
          ['Score', String(stats.score ?? 0)],
          ['Rivals tagged', String(stats.eliminations ?? 0)],
          ['Headshots', String(stats.headshots ?? 0)],
          ['Accuracy', `${stats.accuracy ?? 0}%`],
          ['Match time', formatTime(stats.time ?? 0)],
          ['Wave reached', `${stats.wave ?? 1} / ${stats.waves ?? 3}`]
        ]
      : [
          ['Score', String(stats.score ?? 0)],
          ['Rivals tagged', String(stats.eliminations ?? 0)],
          ['Headshots', String(stats.headshots ?? 0)],
          ['Accuracy', `${stats.accuracy ?? 0}%`],
          ['Time survived', formatTime(stats.time ?? 0)],
          ['Wave reached', `${stats.wave ?? 1} / ${stats.waves ?? 3}`]
        ];

    const grid = make('div', 'result-stats', card);
    for (const [label, value] of rows) {
      const stat = make('div', 'stat', grid);
      make('div', 'stat-label', stat).textContent = label;
      make('div', 'stat-value', stat).textContent = value;
    }

    const actions = make('div', 'overlay-actions', card);
    makeButton({
      text: this.victory ? 'Play Again' : 'Try Again',
      className: 'menu-btn primary',
      parent: actions,
      onPress: () => this.retry()
    });
    makeButton({
      text: 'Field Menu',
      className: 'menu-btn',
      parent: actions,
      onPress: () => this.toMenu()
    });

    make('div', 'pause-tip', card).textContent = touch
      ? 'Tap anywhere to play again, or open the field menu.'
      : 'Enter, Space or R plays again · Esc returns to the field menu';
  }

  retry() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(PlayScene);
  }

  toMenu() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(BootScene);
  }

  update(dt) {
    this.orbit += dt * 0.085;
    const camera = this.game.camera;
    const radius = this.portrait ? 17.5 : 14.5;
    camera.position.set(
      Math.sin(this.orbit) * radius,
      5.0 + Math.sin(this.orbit * 1.4) * 0.4,
      Math.cos(this.orbit) * radius
    );
    camera.lookAt(0, 1.1, 0);
  }

  resize(width, height) {
    this.portrait = width < height;
    const camera = this.game.camera;
    camera.fov = this.portrait ? 66 : 58;
    camera.updateProjectionMatrix();
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    this.overlay?.remove();
    this.overlay = null;
  }
}
