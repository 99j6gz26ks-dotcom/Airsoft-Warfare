// The start screen: the field itself turning slowly under floodlights, with
// the match briefing and controls laid over it.

import { Scene } from '../scene.js';
import { buildArena, createAssetCache } from '../game/arena.js';
import { make, makeButton, isTouch } from '../ui.js';
import { PlayScene } from './PlayScene.js';

export class BootScene extends Scene {
  create() {
    this.cache = createAssetCache();
    buildArena(this.root, this.cache);

    const camera = this.game.camera;
    camera.fov = 60;
    camera.near = 0.08;
    camera.far = 220;
    camera.rotation.order = 'YXZ';
    camera.updateProjectionMatrix();
    this.orbit = 0;
    this.portrait = false;

    this.onKeyDown = (event) => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        if (event.repeat) return;
        this.deploy();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);

    const touch = isTouch();
    this.overlay = make('div', 'overlay menu-overlay');
    document.getElementById('hud').appendChild(this.overlay);

    // Any tap on the briefing deploys, as well as the button itself.
    this.onOverlayDown = (event) => {
      if (event.target.closest('button')) return;
      event.preventDefault();
      this.deploy();
    };
    this.overlay.addEventListener('pointerdown', this.onOverlayDown);

    const content = make('div', 'menu-content', this.overlay);
    make('div', 'menu-eyebrow', content).textContent = 'Sector 07 // CQB Airsoft Field';
    const title = make('h1', 'menu-title', content);
    title.innerHTML = 'Airsoft<span>Warfare</span>';
    make('p', 'menu-tag', content).textContent =
      'Call of Duty energy, plastic BBs and a referee who counts every hit. Hold the field through three waves of rival airsoft teams.';

    this.cta = makeButton({
      text: 'Deploy to Sector 07',
      className: 'menu-cta',
      parent: content,
      onPress: () => this.deploy()
    });
    const ctaNote = make('small', '', this.cta);
    ctaNote.textContent = touch ? 'Tap to deploy' : 'Or press Space / Enter';

    const meta = make('div', 'menu-meta', content);
    meta.innerHTML = '<b>3 waves</b> &nbsp;·&nbsp; <b>15 rivals</b> &nbsp;·&nbsp; <b>no live ammo</b>';

    const card = make('div', 'controls-card', content);
    make('div', 'controls-title', card).textContent = 'Field Manual';

    const rows = touch
      ? [
          ['Left pad', 'Move — push fully to sprint'],
          ['Drag scene', 'Aim — drag anywhere on the field'],
          ['Fire button', 'Shoot BBs — hold for full auto'],
          ['Focus button', 'Aim down sights — tighter spread'],
          ['Reload button', 'Change the current magazine'],
          ['Swap button', 'Switch between carbine and pistol'],
          ['Pause button', 'Pause the match']
        ]
      : [
          ['W A S D', 'Move'],
          ['Mouse', 'Aim — click to lock, or drag'],
          ['Left click / Space', 'Shoot — hold for the carbine, tap for the pistol'],
          ['Right click / F', 'Aim down sights'],
          ['1 / 2', 'Switch between carbine and pistol'],
          ['Shift', 'Sprint'],
          ['R', 'Reload'],
          ['Esc / P', 'Pause']
        ];

    const grid = make('div', 'controls-grid', card);
    for (const [key, action] of rows) {
      const row = make('div', 'control-row', grid);
      make('span', 'key', row).textContent = key;
      make('span', '', row).textContent = action;
    }

    make('div', 'menu-footer', content).textContent = touch
      ? 'Tap anywhere to deploy'
      : 'Click anywhere or press Space / Enter to deploy';
  }

  deploy() {
    if (this.deploying) return;
    this.deploying = true;
    this.game.start(PlayScene);
  }

  update(dt) {
    this.orbit += dt * 0.1;
    const camera = this.game.camera;
    const radius = this.portrait ? 17.5 : 13.5;
    camera.position.set(
      Math.sin(this.orbit) * radius,
      5.4 + Math.sin(this.orbit * 1.7) * 0.5,
      Math.cos(this.orbit) * radius
    );
    camera.lookAt(0, 1.2, 0);
  }

  resize(width, height) {
    this.portrait = width < height;
    const camera = this.game.camera;
    camera.fov = this.portrait ? 68 : 60;
    camera.updateProjectionMatrix();
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    this.overlay?.remove();
    this.overlay = null;
  }
}
