// The match: a first-person airsoft CQB battle in Sector 07. The player holds
// the field through three waves of rival airsoft teams, with their own BB
// carbine, regenerating health, hit markers and a score. Every gun on the field
// is an airsoft gun — orange safety tips, mid-cap reloads, slow visible BBs.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import {
  buildArena, createAssetCache, resolveCircle, castRayAgainstObstacles,
  hasLineOfSight, PLAYER_START
} from '../game/arena.js';
import { buildWeapon, buildPistol } from '../game/weapon.js';
import { buildRival, poseRival } from '../game/rival.js';
import { Effects } from '../game/effects.js';
import { Sfx } from '../game/sfx.js';
import { haptic } from '../haptics.js';
import { make, makeButton, isTouch, clamp, damp } from '../ui.js';
import { ResultScene } from './ResultScene.js';
import { BootScene } from './BootScene.js';

const WAVE_SIZES = [4, 5, 6];
const MAX_ACTIVE = [3, 4, 4];
const WAVE_COUNT = WAVE_SIZES.length;

const RIVAL_NAMES = [
  'Ghost_77', 'Mamba', 'Rook', 'Jester', 'Kilo', 'Vandal',
  'Nova', 'Bishop', 'Havoc', 'Pixel', 'Wraith', 'Dice'
];

const COMPASS_POINTS = [
  ['N', 0, 'cardinal north'], ['NE', 45, ''], ['E', 90, 'cardinal'], ['SE', 135, ''],
  ['S', 180, 'cardinal'], ['SW', 225, ''], ['W', 270, 'cardinal'], ['NW', 315, '']
];

const EYE_HEIGHT = 1.65;
const PLAYER_RADIUS = 0.42;
const WALK_SPEED = 4.4;
const SPRINT_SPEED = 6.2;
const ADS_SPEED = 2.9;
const HIP_FOV = 75;
const ENEMY_BB_DAMAGE = 8;

// The two airsoft guns. Each entry holds its own handling numbers and, once
// the match starts, its own magazine state.
const WEAPON_DEFS = [
  {
    id: 'carbine', name: 'VX-9 Airsoft Carbine', magSize: 30, automatic: true,
    fireInterval: 0.105, reloadTime: 1.75, drawTime: 0.55,
    bodyDamage: 34, headDamage: 100, hipSpread: 0.03, adsSpread: 0.0085,
    adsFov: 56, lowAmmo: 8
  },
  {
    id: 'pistol', name: 'P9-G Gas Pistol', magSize: 15, automatic: false,
    fireInterval: 0.16, reloadTime: 1.4, drawTime: 0.28,
    bodyDamage: 50, headDamage: 100, hipSpread: 0.014, adsSpread: 0.004,
    adsFov: 63, lowAmmo: 3
  }
];
const PLAYER_MAX_HEALTH = 100;
const REGEN_DELAY = 4.2;
const REGEN_RATE = 18;
const MAX_PITCH = 1.35;
const KILLFEED_LIFE = 3.6;

const setText = (element, value) => {
  if (element && element.textContent !== value) element.textContent = value;
};

const smoothAngle = (from, to) => {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
};

export class PlayScene extends Scene {
  create() {
    const camera = this.game.camera;
    this.camera = camera;
    this.cameraNear = 0.08;
    this.cameraFar = 220;

    // Clear anything a previous first-person scene left on the shared camera.
    camera.clear();
    camera.fov = HIP_FOV;
    camera.near = this.cameraNear;
    camera.far = this.cameraFar;
    camera.rotation.order = 'YXZ';
    camera.updateProjectionMatrix();

    this.cache = createAssetCache();
    this.arena = buildArena(this.root, this.cache);
    this.obstacles = this.arena.obstacles;
    this.bounds = this.arena.bounds;
    this.effects = new Effects(this.root);
    this.sfx = new Sfx();
    // create() runs from the tap or key press that started the match, so this
    // is still a user gesture and the audio context is allowed to start.
    this.sfx.start();
    this.touch = isTouch();
    this.canvas = this.game.renderer.domElement;
    this.canvas.style.touchAction = 'none';
    this.canRequestLock = typeof this.canvas.requestPointerLock === 'function';

    // Player state.
    this.playerPos = new THREE.Vector3(PLAYER_START.x, 0, PLAYER_START.z);
    this.playerVel = new THREE.Vector3();
    this.yaw = PLAYER_START.yaw;
    this.pitch = 0;
    this.health = PLAYER_MAX_HEALTH;
    this.regenDelay = 0;
    this.dead = false;
    this.deathAmount = 0;
    this.bobPhase = 0;
    this.bobAmount = 0;

    // Weapons: each gun keeps its own magazine and reload timer.
    this.guns = WEAPON_DEFS.map((def) => ({
      ...def, ammo: def.magSize, reloading: false, reloadTimer: 0
    }));
    this.weaponIndex = 0;
    this.gun = this.guns[0];
    this.switching = false;
    this.switchTimer = 0;
    this.switchDuration = 0;
    this.switchTarget = -1;
    this.switchSwapped = false;
    this.prevFiringInput = false;
    this.fireCooldown = 0;
    this.spreadBloom = 0;
    this.weaponKick = 0;
    this.slideKick = 0;
    this.flashTimer = 0;
    this.adsAmount = 0;
    this.sprintAmount = 0;
    this.adsActive = false;
    this.sprinting = false;

    // Match state.
    this.time = 0;
    this.matchTime = 0;
    this.paused = false;
    this.finished = false;
    this.matchEnding = false;
    this.wave = 0;
    this.waveTotal = 0;
    this.waveState = 'intro';
    this.waveTimer = 0;
    this.spawnTimer = 0;
    this.spawnedInWave = 0;
    this.eliminatedInWave = 0;
    this.totalSpawned = 0;
    this.nameCounter = 0;
    this.score = 0;
    this.eliminations = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.enemies = [];
    this.killfeedItems = [];
    this.bannerTimer = 0;
    this.bannerTotal = 0;
    this.hitMarkerTimer = 0;
    this.damageFlash = 0;
    this.minimapTimer = 0;
    this.compassWidth = 280;

    // Input state, merged from every device.
    this.keys = new Set();
    this.keyCodes = new Set([
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'Enter', 'Escape', 'KeyP', 'KeyR', 'KeyF', 'KeyQ', 'KeyE',
      'Digit1', 'Digit2', 'Numpad1', 'Numpad2', 'ShiftLeft', 'ShiftRight'
    ]);
    this.input = { joyX: 0, joyZ: 0 };
    this.firing = false;
    this.touchFire = false;
    this.mouseAds = false;
    this.touchAds = false;
    this.dragging = false;
    this.pointerLocked = false;
    this.lookPointerId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    // Scratch objects reused every frame.
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._origin = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._end = new THREE.Vector3();
    this._muzzle = new THREE.Vector3();
    this._hitPoint = new THREE.Vector3();
    this._shotRay = new THREE.Ray();
    this._sphere = new THREE.Sphere();
    this._box = new THREE.Box3();
    this._losFrom = new THREE.Vector3();
    this._losTo = new THREE.Vector3();
    this._enemyTarget = new THREE.Vector3();
    this._enemyRight = new THREE.Vector3();
    this._enemyUp = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    // First-person weapons: the carbine and its back-up pistol, both built in
    // the camera's space, with only the active one visible.
    this.weaponRigs = [buildWeapon(this.cache), buildPistol(this.cache)];
    this.weaponRigs.forEach((rig, index) => {
      rig.group.traverse((object) => { object.frustumCulled = false; });
      rig.group.visible = index === 0;
      camera.add(rig.group);
    });
    this.weapon = this.weaponRigs[0];
    this.root.add(camera);
    camera.position.set(this.playerPos.x, EYE_HEIGHT, this.playerPos.z);
    camera.rotation.set(0, this.yaw, 0);

    this.buildHUD();
    this.attachInput();

    this.updateScoreHUD();
    this.startWave(0);
    this.updateLockHint();
  }

  // ------------------------------------------------------------------
  // Interface
  // ------------------------------------------------------------------

  buildHUD() {
    const hudRoot = document.getElementById('hud');
    this.layer = make('div', 'game-hud' + (this.touch ? ' is-touch' : ''));
    hudRoot.appendChild(this.layer);
    const layer = this.layer;

    this.vignette = make('div', 'damage-vignette', layer);

    // Top-left: score, wave, hostiles, vitals.
    const topLeft = make('div', 'top-left', layer);
    const scoreBox = make('div', 'score-box', topLeft);
    make('div', 'score-label', scoreBox).textContent = 'Score';
    this.scoreEl = make('div', 'score-value', scoreBox);
    this.scoreEl.textContent = '0';

    const waveBox = make('div', 'wave-box', topLeft);
    make('span', '', waveBox).textContent = 'Wave ';
    this.waveNumEl = make('b', '', waveBox);
    this.waveNumEl.textContent = '1';
    make('span', '', waveBox).textContent = `/${WAVE_COUNT}`;
    make('span', 'sep', waveBox).textContent = '|';
    const hostilesWrap = make('span', 'hostiles', waveBox);
    hostilesWrap.appendChild(document.createTextNode('Hostiles '));
    this.hostilesEl = make('b', '', hostilesWrap);
    this.hostilesEl.textContent = '0';

    this.vitalsEl = make('div', 'vitals', topLeft);
    const vitalsHead = make('div', 'vitals-head', this.vitalsEl);
    make('span', '', vitalsHead).textContent = 'Vitals';
    this.healthValueEl = make('span', '', vitalsHead);
    this.healthValueEl.textContent = '100';
    const vitalsBar = make('div', 'vitals-bar', this.vitalsEl);
    this.healthFill = make('div', 'vitals-fill', vitalsBar);

    // Compass.
    this.compassEl = make('div', 'compass', layer);
    this.compassMarks = [];
    for (const [label, bearing, cls] of COMPASS_POINTS) {
      const mark = make('div', `compass-mark ${cls}`, this.compassEl);
      const span = make('span', '', mark);
      span.textContent = label;
      this.compassMarks.push({ el: mark, bearing });
    }

    // Top-right: pause, minimap, kill feed.
    const topRight = make('div', 'top-right', layer);
    this.pauseBtn = makeButton({
      icon: 'pause', label: 'Pause match', className: 'g-btn pause-btn', parent: topRight,
      onPress: () => this.togglePause()
    });
    const mapFrame = make('div', 'minimap-frame', topRight);
    this.minimap = make('canvas', 'minimap', mapFrame);
    this.minimap.width = 240;
    this.minimap.height = 240;
    this.minimapCtx = this.minimap.getContext('2d');
    this.killfeedEl = make('div', 'killfeed', topRight);

    // Banner.
    this.bannerEl = make('div', 'banner', layer);
    this.bannerTitle = make('div', 'banner-title', this.bannerEl);
    this.bannerSub = make('div', 'banner-sub', this.bannerEl);

    // Crosshair and hit marker.
    this.crosshairEl = make('div', 'crosshair', layer);
    for (const cls of ['ch-line ch-top', 'ch-line ch-bottom', 'ch-line ch-left', 'ch-line ch-right', 'ch-dot']) {
      make('div', cls, this.crosshairEl);
    }
    this.hitmarkerEl = make('div', 'hitmarker', layer);
    for (let i = 1; i <= 4; i++) make('i', `hm hm${i}`, this.hitmarkerEl);

    // Ammo panel.
    this.ammoPanel = make('div', 'ammo-panel', layer);
    this.weaponNameEl = make('div', 'ammo-weapon', this.ammoPanel);
    this.weaponNameEl.textContent = this.gun.name;
    const ammoCount = make('div', 'ammo-count', this.ammoPanel);
    this.ammoMagEl = make('span', '', ammoCount);
    this.ammoMagEl.id = 'ammoMag';
    this.ammoMagEl.textContent = String(this.gun.magSize);
    make('span', 'ammo-sep', ammoCount).textContent = '/';
    make('span', 'ammo-reserve', ammoCount).textContent = '∞';
    this.ammoHintEl = make('div', 'ammo-hint', this.ammoPanel);
    const reloadTrack = make('div', 'reload-track', this.ammoPanel);
    this.reloadFill = make('div', 'reload-fill', reloadTrack);

    // Desktop lock hint.
    this.lockHint = make('div', 'lock-hint', layer);
    this.lockHint.textContent = this.canRequestLock
      ? 'Click to capture mouse — or drag to aim'
      : 'Drag to aim · click to fire';

    if (this.touch) this.buildTouchControls(layer);
    this.buildPauseOverlay(hudRoot);
  }

  buildTouchControls(layer) {
    this.joyBase = make('div', 'joystick', layer);
    this.joyKnob = make('div', 'joystick-knob', this.joyBase);
    this.joyPointerId = null;

    this.onJoyDown = (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.joyPointerId = event.pointerId;
      try { this.joyBase.setPointerCapture(event.pointerId); } catch { /* not fatal */ }
      this.updateJoystick(event);
    };
    this.onJoyMove = (event) => {
      if (event.pointerId !== this.joyPointerId) return;
      event.preventDefault();
      this.updateJoystick(event);
    };
    this.onJoyUp = (event) => {
      if (event.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.input.joyX = 0;
      this.input.joyZ = 0;
      this.joyKnob.style.transform = 'translate(0px, 0px)';
    };
    this.joyBase.addEventListener('pointerdown', this.onJoyDown);
    this.joyBase.addEventListener('pointermove', this.onJoyMove);
    this.joyBase.addEventListener('pointerup', this.onJoyUp);
    this.joyBase.addEventListener('pointercancel', this.onJoyUp);

    this.adsBtn = makeButton({
      icon: 'focus', label: 'Aim down sights', className: 'touch-btn ads-btn', parent: layer,
      onPress: () => {
        this.touchAds = true;
        this.adsBtn.classList.add('pressed');
      },
      onRelease: () => {
        this.touchAds = false;
        this.adsBtn.classList.remove('pressed');
      }
    });

    this.reloadBtn = makeButton({
      icon: 'rotate-ccw', label: 'Reload', className: 'touch-btn reload-btn', parent: layer,
      onPress: () => this.startReload()
    });

    this.swapBtn = makeButton({
      icon: 'arrow-left-right', label: 'Switch weapon', className: 'touch-btn swap-btn', parent: layer,
      onPress: () => this.switchWeapon(1 - this.weaponIndex)
    });
    this.updateSwapButton();

    this.fireBtn = makeButton({
      icon: 'crosshair', label: 'Fire', className: 'touch-btn fire-btn', parent: layer,
      onPress: () => {
        this.touchFire = true;
        this.fireBtn.classList.add('pressed');
      },
      onRelease: () => {
        this.touchFire = false;
        this.fireBtn.classList.remove('pressed');
      }
    });
  }

  buildPauseOverlay(hudRoot) {
    this.pauseOverlay = make('div', 'overlay pause-overlay hidden');
    hudRoot.appendChild(this.pauseOverlay);

    const card = make('div', 'overlay-card', this.pauseOverlay);
    make('div', 'overlay-eyebrow', card).textContent = 'Match paused';
    make('div', 'overlay-title', card).textContent = 'Hold fire';
    make('div', 'overlay-sub', card).textContent =
      'The rivals will wait. Catch your breath and pick your next piece of cover.';

    makeButton({
      text: 'Resume Match', className: 'menu-btn primary', parent: card,
      onPress: () => this.resume()
    });
    makeButton({
      text: 'Restart Match', className: 'menu-btn', parent: card,
      onPress: () => this.restartMatch()
    });
    makeButton({
      text: 'Quit to Field Menu', className: 'menu-btn', parent: card,
      onPress: () => this.quitToMenu()
    });

    make('div', 'pause-tip', card).textContent = this.touch
      ? 'Left pad moves and sprints. Drag the field to aim. Crosshair fires, focus aims down sights, reload changes the magazine and the arrows switch weapons.'
      : 'WASD move · Mouse aim · Click or Space fires (hold for the carbine, tap for the pistol) · Right click or F aims down sights · 1 / 2 swap weapons · R reloads · Esc or P pauses';
  }

  updateJoystick(event) {
    const rect = this.joyBase.getBoundingClientRect();
    const max = Math.max(24, rect.width * 0.34);
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    if (distance > max) {
      dx = (dx / distance) * max;
      dy = (dy / distance) * max;
    }
    this.joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    this.input.joyX = dx / max;
    this.input.joyZ = -dy / max;
  }

  // ------------------------------------------------------------------
  // Input
  // ------------------------------------------------------------------

  attachInput() {
    this.onKeyDown = (event) => {
      const code = event.code;
      if (!this.keyCodes.has(code)) return;
      event.preventDefault();

      if (code === 'Escape' || code === 'KeyP') {
        if (!event.repeat) this.togglePause();
        return;
      }
      if (this.paused || this.finished) return;
      if (code === 'Digit1' || code === 'Numpad1') {
        if (!event.repeat) this.switchWeapon(0);
        return;
      }
      if (code === 'Digit2' || code === 'Numpad2') {
        if (!event.repeat) this.switchWeapon(1);
        return;
      }
      if (code === 'KeyR') {
        if (!event.repeat) this.startReload();
        return;
      }
      this.keys.add(code);
    };
    this.onKeyUp = (event) => this.keys.delete(event.code);
    this.onBlur = () => this.resetInputs();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.onCanvasPointerDown = (event) => {
      if (this.paused || this.finished || this.dead) return;

      if (event.pointerType === 'mouse') {
        if (event.button === 0) {
          this.firing = true;
          if (!this.pointerLocked && this.canRequestLock) {
            try {
              const result = this.canvas.requestPointerLock();
              if (result && typeof result.catch === 'function') result.catch(() => {});
            } catch { /* drag-to-aim still works */ }
          }
        } else if (event.button === 2) {
          this.mouseAds = true;
        }
        this.dragging = true;
        this.lastPointerX = event.clientX;
        this.lastPointerY = event.clientY;
        event.preventDefault();
      } else {
        if (this.lookPointerId !== null) return;
        this.lookPointerId = event.pointerId;
        this.lastLookX = event.clientX;
        this.lastLookY = event.clientY;
        try { this.canvas.setPointerCapture(event.pointerId); } catch { /* not fatal */ }
        event.preventDefault();
      }
    };
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);

    this.onPointerMove = (event) => {
      if (this.paused || this.finished) return;

      if (event.pointerType === 'mouse') {
        if (this.pointerLocked) {
          this.applyLook(event.movementX || 0, event.movementY || 0, 0.0022);
        } else if (this.dragging) {
          const dx = event.clientX - this.lastPointerX;
          const dy = event.clientY - this.lastPointerY;
          this.lastPointerX = event.clientX;
          this.lastPointerY = event.clientY;
          this.applyLook(dx, dy, 0.0034);
        }
      } else if (this.lookPointerId !== null && event.pointerId === this.lookPointerId) {
        const dx = event.clientX - this.lastLookX;
        const dy = event.clientY - this.lastLookY;
        this.lastLookX = event.clientX;
        this.lastLookY = event.clientY;
        this.applyLook(dx, dy, 0.0042);
      }
    };
    this.onPointerUp = (event) => {
      if (event.pointerType === 'mouse') {
        if (event.button === 0) this.firing = false;
        if (event.button === 2) this.mouseAds = false;
        if (event.buttons === 0) this.dragging = false;
      } else if (this.lookPointerId !== null && event.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
      }
    };
    this.onPointerCancel = (event) => {
      if (event.pointerType === 'mouse') {
        this.firing = false;
        this.mouseAds = false;
        this.dragging = false;
      } else if (event.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
      }
    };

    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);

    this.onContextMenu = (event) => event.preventDefault();
    window.addEventListener('contextmenu', this.onContextMenu);

    this.onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) {
        this.firing = false;
        this.dragging = false;
        this.mouseAds = false;
      }
      this.updateLockHint();
    };
    this.onPointerLockError = () => this.updateLockHint();
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
  }

  applyLook(dx, dy, sensitivity) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    this.pitch = clamp(this.pitch, -MAX_PITCH, MAX_PITCH);
    if (this.yaw > Math.PI * 2) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI * 2) this.yaw += Math.PI * 2;
  }

  resetInputs() {
    this.keys.clear();
    this.firing = false;
    this.touchFire = false;
    this.mouseAds = false;
    this.touchAds = false;
    this.dragging = false;
    this.prevFiringInput = false;
    this.lookPointerId = null;
    this.joyPointerId = null;
    this.input.joyX = 0;
    this.input.joyZ = 0;
    if (this.joyKnob) this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.fireBtn?.classList.remove('pressed');
    this.adsBtn?.classList.remove('pressed');
  }

  updateLockHint() {
    if (!this.lockHint) return;
    const hide = this.touch || this.pointerLocked || this.paused || this.finished;
    this.lockHint.classList.toggle('hidden', hide);
  }

  // ------------------------------------------------------------------
  // Pause and navigation
  // ------------------------------------------------------------------

  togglePause() {
    if (this.finished || this.matchEnding) return;
    if (this.paused) this.resume();
    else this.pause();
  }

  pause() {
    if (this.paused || this.finished) return;
    this.paused = true;
    this.resetInputs();
    this.pauseOverlay.classList.remove('hidden');
    this.updateLockHint();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  resume() {
    if (!this.paused || this.finished) return;
    this.paused = false;
    this.resetInputs();
    this.pauseOverlay.classList.add('hidden');
    this.sfx.start();
    if (!this.touch && this.canRequestLock) {
      try {
        const result = this.canvas.requestPointerLock();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch { /* drag-to-aim still works */ }
    }
    this.updateLockHint();
  }

  restartMatch() {
    if (this.finished) return;
    this.finished = true;
    this.game.start(PlayScene);
  }

  quitToMenu() {
    if (this.finished) return;
    this.finished = true;
    this.game.start(BootScene);
  }

  // ------------------------------------------------------------------
  // Waves and rivals
  // ------------------------------------------------------------------

  startWave(index) {
    this.wave = index;
    this.waveTotal = WAVE_SIZES[index];
    this.spawnedInWave = 0;
    this.eliminatedInWave = 0;
    this.spawnTimer = 0;
    this.waveState = 'intro';
    this.waveTimer = index === 0 ? 1.9 : 2.7;

    const finalWave = index === WAVE_COUNT - 1;
    this.showBanner(
      `Wave ${index + 1} / ${WAVE_COUNT}`,
      finalWave ? 'Final push — clear the field' : 'Rivals inbound — clear the field',
      2.0
    );
    this.sfx.wave();
    haptic('wave-start');
    this.updateWaveHUD();
  }

  updateWaveHUD() {
    setText(this.waveNumEl, String(this.wave + 1));
    setText(this.hostilesEl, String(Math.max(0, this.waveTotal - this.eliminatedInWave)));
  }

  updateScoreHUD() {
    setText(this.scoreEl, String(this.score));
  }

  aliveEnemyCount() {
    let count = 0;
    for (const enemy of this.enemies) if (enemy.alive) count++;
    return count;
  }

  pickSpawnPoint() {
    let best = null;
    let bestScore = -Infinity;

    for (const point of this.arena.spawnPoints) {
      let free = true;
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const ex = enemy.root.position.x - point.x;
        const ez = enemy.root.position.z - point.z;
        if (ex * ex + ez * ez < 1.7 * 1.7) { free = false; break; }
      }
      if (!free) continue;

      const dx = point.x - this.playerPos.x;
      const dz = point.z - this.playerPos.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 7.5) continue;

      this._losFrom.set(this.playerPos.x, 1.6, this.playerPos.z);
      this._losTo.set(point.x, 1.5, point.z);
      const seen = hasLineOfSight(this._losFrom, this._losTo, this.obstacles);
      const score = distance * 0.35 + (seen ? 0 : 8) + Math.random() * 4;
      if (score > bestScore) {
        bestScore = score;
        best = point;
      }
    }
    return best;
  }

  spawnEnemy() {
    if (this.spawnedInWave >= this.waveTotal) return false;
    if (this.aliveEnemyCount() >= MAX_ACTIVE[this.wave]) return false;

    const point = this.pickSpawnPoint();
    if (!point) return false;

    const variant = this.totalSpawned % 2 === 0 ? 'tan' : 'blue';
    const baseName = RIVAL_NAMES[this.nameCounter % RIVAL_NAMES.length];
    const name = this.nameCounter >= RIVAL_NAMES.length
      ? `${baseName}_${Math.floor(this.nameCounter / RIVAL_NAMES.length) + 1}`
      : baseName;
    this.nameCounter++;
    this.totalSpawned++;

    const rig = buildRival(this.cache, variant);
    rig.root.position.set(point.x, 0, point.z);
    rig.root.rotation.y = Math.atan2(this.playerPos.x - point.x, this.playerPos.z - point.z);
    this.root.add(rig.root);

    this.enemies.push({
      rig,
      root: rig.root,
      name,
      variant,
      alive: true,
      health: 100,
      hitFlash: 0,
      vx: 0,
      vz: 0,
      speed: 2.55 + this.wave * 0.2 + Math.random() * 0.45,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1.2 + Math.random() * 1.6,
      fireCooldown: 1.1 + Math.random() * 1.4,
      burstLeft: 0,
      burstTimer: 0,
      losTimer: Math.random() * 0.15,
      hasLos: false,
      phase: Math.random() * Math.PI * 2,
      moveFactor: 0,
      deathT: 0
    });

    this.spawnedInWave++;
    this.effects.spawnRing(point.x, point.z);
    this.updateWaveHUD();
    return true;
  }

  updateWaveState(dt) {
    if (this.waveState === 'victory' || this.waveState === 'defeat') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.finishMatch(this.waveState === 'victory');
      return;
    }

    if (this.waveState === 'intro') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.waveState = 'active';
        this.spawnTimer = 0.1;
      }
      return;
    }

    if (this.waveState === 'active') {
      if (this.spawnedInWave < this.waveTotal) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const spawned = this.spawnEnemy();
          this.spawnTimer = spawned ? 0.9 + Math.random() * 0.5 : 0.4;
        }
      } else if (this.aliveEnemyCount() === 0) {
        if (this.wave >= WAVE_COUNT - 1) {
          this.triggerVictory();
        } else {
          this.waveState = 'intermission';
          this.waveTimer = 3.0;
          this.showBanner('Wave cleared', 'Regroup — next wave inbound', 2.4);
          this.updateWaveHUD();
        }
      }
      return;
    }

    if (this.waveState === 'intermission') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave(this.wave + 1);
    }
  }

  triggerVictory() {
    if (this.matchEnding) return;
    this.matchEnding = true;
    this.waveState = 'victory';
    this.waveTimer = 1.9;
    this.showBanner('Field secured', 'All rivals tagged — match won', 1.9);
    this.sfx.victory();
    haptic('bb-tag');
  }

  triggerDefeat() {
    if (this.matchEnding) return;
    this.matchEnding = true;
    this.dead = true;
    this.waveState = 'defeat';
    this.waveTimer = 2.0;
    this.firing = false;
    this.touchFire = false;
    this.mouseAds = false;
    this.touchAds = false;
    this.showBanner('You\'re hit', 'Tap out — rivals hold the field', 2.0);
    this.sfx.defeat();
    haptic('bb-hurt');
  }

  finishMatch(victory) {
    if (this.finished) return;
    this.finished = true;
    this.resetInputs();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    const stats = {
      score: this.score,
      eliminations: this.eliminations,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      accuracy: this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0,
      time: this.matchTime,
      wave: this.wave + 1,
      waves: WAVE_COUNT
    };
    this.game.start(ResultScene, { victory, stats });
  }

  // ------------------------------------------------------------------
  // Combat
  // ------------------------------------------------------------------

  getCurrentSpread() {
    const speedFraction = Math.min(1, Math.hypot(this.playerVel.x, this.playerVel.z) / WALK_SPEED);
    const gun = this.gun;
    const base = gun.hipSpread + (gun.adsSpread - gun.hipSpread) * this.adsAmount;
    return base + this.spreadBloom + speedFraction * 0.005 + (this.sprinting ? 0.012 : 0);
  }

  /// Holster the active airsoft gun and bring up the other one. The incoming
  /// gun's drawTime sets how long the swap takes, so the pistol comes up
  /// faster than the carbine.
  switchWeapon(index) {
    if (this.paused || this.finished || this.dead) return;
    if (this.switching) return;
    if (index === this.weaponIndex || !this.guns[index]) return;

    // Holstering interrupts an unfinished reload; the magazine keeps whatever
    // ammunition it had.
    const current = this.gun;
    current.reloading = false;
    current.reloadTimer = 0;

    this.switching = true;
    this.switchTarget = index;
    this.switchDuration = this.guns[index].drawTime;
    this.switchTimer = 0;
    this.switchSwapped = false;
    this.prevFiringInput = this.firing || this.keys.has('Space') || this.touchFire;
    this.adsActive = false;
    this.sfx.start();
    this.sfx.swap();
    haptic('tick');
  }

  /// Called at the bottom of a swap: the old gun goes away and the new one
  /// comes up with its own magazine, sight picture and handling.
  completeSwap() {
    if (this.weapon) this.weapon.flash.visible = false;
    this.flashTimer = 0;

    this.weaponIndex = this.switchTarget;
    this.gun = this.guns[this.weaponIndex];
    this.weapon = this.weaponRigs[this.weaponIndex];
    this.weaponRigs.forEach((rig, index) => { rig.group.visible = index === this.weaponIndex; });

    this.switchSwapped = true;
    this.weaponKick = 0;
    this.slideKick = 0;
    this.spreadBloom = 0;
    this.fireCooldown = 0;

    this.weapon.magazine.position.set(0, this.weapon.magazineBaseY, this.weapon.magazineBaseZ);
    this.weapon.magazine.rotation.x = this.weapon.magazineBaseRotX;
    if (this.weapon.slide) this.weapon.slide.position.z = this.weapon.slideBaseZ;
    this.updateSwapButton();
  }

  updateSwapButton() {
    if (!this.swapBtn) return;
    this.swapBtn.setAttribute(
      'aria-label',
      this.weaponIndex === 0 ? 'Switch to gas pistol' : 'Switch to airsoft carbine'
    );
  }

  startReload() {
    if (this.paused || this.finished || this.dead || this.switching) return;
    const gun = this.gun;
    if (gun.reloading || gun.ammo >= gun.magSize) return;
    gun.reloading = true;
    gun.reloadTimer = gun.reloadTime;
    this.sfx.start();
    this.sfx.reload(gun.id);
    haptic('bb-reload');
  }

  finishReload() {
    const gun = this.gun;
    gun.reloading = false;
    gun.reloadTimer = 0;
    gun.ammo = gun.magSize;
  }

  fireShot() {
    if (this.dead || this.switching || (this.matchEnding && this.waveState === 'defeat')) return;

    const gun = this.gun;
    if (gun.ammo <= 0) {
      this.sfx.empty();
      this.startReload();
      this.fireCooldown = 0.25;
      return;
    }

    gun.ammo--;
    this.shotsFired++;
    this.fireCooldown = gun.fireInterval;

    this.weaponKick = Math.min(1.8, this.weaponKick + (gun.id === 'pistol' ? 0.85 : 0.9));
    if (this.weapon.slide) this.slideKick = 1;
    this.weapon.flash.visible = true;
    this.weapon.flash.rotation.z = Math.random() * Math.PI * 2;
    this.weapon.flash.scale.setScalar((gun.id === 'pistol' ? 0.75 : 0.8) + Math.random() * 0.5);
    this.flashTimer = 0.05;
    this.sfx.start();
    this.sfx.fire(gun.id);
    haptic('bb-fire');

    // Aim basis straight from yaw and pitch, so the shot matches the reticle.
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    this._forward.set(-sy * cp, sp, -cy * cp);
    this._right.set(cy, 0, -sy);
    this._up.crossVectors(this._right, this._forward);

    const spread = this.getCurrentSpread();
    this.spreadBloom = Math.min(0.016, this.spreadBloom + 0.0035);

    // Random point in a disc, so shots never cluster on one axis.
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * spread;
    this._dir.copy(this._forward)
      .addScaledVector(this._right, Math.cos(angle) * radius)
      .addScaledVector(this._up, Math.sin(angle) * radius)
      .normalize();

    this._origin.set(this.playerPos.x, this.camera.position.y, this.playerPos.z);
    this._shotRay.origin.copy(this._origin);
    this._shotRay.direction.copy(this._dir);

    // Nearest piece of cover or the floor.
    let worldDist = castRayAgainstObstacles(this._origin, this._dir, 80, this.obstacles);
    if (this._dir.y < -1e-4) {
      const td = -this._origin.y / this._dir.y;
      if (td > 0 && td < 80 && (worldDist < 0 || td < worldDist)) worldDist = td;
    }
    const maxDist = worldDist >= 0 ? worldDist : 80;

    // Nearest rival in front of that.
    let hitEnemy = null;
    let hitHead = false;
    let bestDist = maxDist;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const ex = enemy.root.position.x;
      const ey = enemy.root.position.y;
      const ez = enemy.root.position.z;

      let enemyDist = Infinity;
      let enemyHead = false;

      this._sphere.center.set(ex, ey + 1.71, ez);
      this._sphere.radius = 0.23;
      if (this._shotRay.intersectSphere(this._sphere, this._hitPoint)) {
        const d = this._hitPoint.distanceTo(this._origin);
        if (d > 0.1) { enemyDist = d; enemyHead = true; }
      }

      this._box.min.set(ex - 0.36, ey + 0.1, ez - 0.36);
      this._box.max.set(ex + 0.36, ey + 1.58, ez + 0.36);
      if (this._shotRay.intersectBox(this._box, this._hitPoint)) {
        const d = this._hitPoint.distanceTo(this._origin);
        if (d > 0.1 && d < enemyDist) { enemyDist = d; enemyHead = false; }
      }

      if (enemyDist < bestDist) {
        bestDist = enemyDist;
        hitEnemy = enemy;
        hitHead = enemyHead;
      }
    }

    this._end.copy(this._origin).addScaledVector(this._dir, hitEnemy ? bestDist : (worldDist >= 0 ? worldDist : 55));
    this.weapon.muzzle.getWorldPosition(this._muzzle);
    this.effects.spawnTracer(this._muzzle, this._end);

    if (hitEnemy) {
      this._hitPoint.copy(this._end);
      this.onEnemyHit(hitEnemy, hitHead, this._hitPoint);
    } else {
      this.effects.spawnImpact(this._end);
    }

    // A little climb on the reticle, softer while aiming down sights. The
    // pistol kicks a touch harder per shot, but only fires on each pull.
    const climb = gun.id === 'pistol' ? 0.0062 : 0.0042;
    this.pitch = clamp(this.pitch + climb - this.adsAmount * 0.0018, -MAX_PITCH, MAX_PITCH);
    this.yaw += (Math.random() - 0.5) * 0.0022;

    if (gun.ammo === 0) this.updateHUD(0);
  }

  onEnemyHit(enemy, head, point) {
    this.shotsHit++;
    enemy.health -= head ? this.gun.headDamage : this.gun.bodyDamage;
    enemy.hitFlash = 0.24;

    if (enemy.health <= 0) {
      this.tagEnemy(enemy, head, point);
    } else {
      this.showHitMarker(false);
      this.sfx.hit();
      haptic('bb-hit');
      this.effects.spawnImpact(point);
    }
  }

  tagEnemy(enemy, head, point) {
    enemy.alive = false;
    enemy.health = 0;
    enemy.deathT = 0;
    this.eliminatedInWave++;
    this.eliminations++;
    if (head) this.headshots++;
    this.score += head ? 150 : 100;

    this.showHitMarker(true);
    this.sfx.tag();
    haptic('bb-tag');
    this.effects.spawnImpact(point);
    this.addKillFeed(`You — ${enemy.name}${head ? ' · HEADSHOT' : ''}`, head ? 'head' : '');
    this.updateScoreHUD();
    this.updateWaveHUD();
  }

  showHitMarker(kill) {
    this.hitMarkerTimer = 0.2;
    this.hitmarkerEl.classList.toggle('kill', kill);
  }

  addKillFeed(text, extraClass) {
    const item = make('div', `kill-item ${extraClass || ''}`, this.killfeedEl);
    item.textContent = text;
    this.killfeedItems.push({ el: item, life: KILLFEED_LIFE });

    while (this.killfeedItems.length > 4) {
      const old = this.killfeedItems.shift();
      old.el.remove();
    }
  }

  showBanner(title, sub, duration) {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.bannerTimer = duration;
    this.bannerTotal = duration;
    this.bannerEl.style.opacity = '0';
  }

  enemyFire(enemy, distance) {
    enemy.rig.muzzle.getWorldPosition(this._muzzle);
    this._enemyTarget.set(
      this.playerPos.x,
      1.2 + Math.random() * 0.35,
      this.playerPos.z
    );
    this._dir.subVectors(this._enemyTarget, this._muzzle).normalize();

    // Right and up around the shot line, for a circular spread.
    this._enemyRight.crossVectors(this._dir, this._upAxis);
    if (this._enemyRight.lengthSq() < 1e-6) this._enemyRight.set(1, 0, 0);
    this._enemyRight.normalize();
    this._enemyUp.crossVectors(this._enemyRight, this._dir).normalize();

    const spread = 0.045 + (this.sprinting ? 0.015 : 0) + Math.random() * 0.015;
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * spread;
    this._dir
      .addScaledVector(this._enemyRight, Math.cos(angle) * radius)
      .addScaledVector(this._enemyUp, Math.sin(angle) * radius)
      .normalize();

    this.effects.spawnEnemyBB(this._muzzle, this._dir, 28);
    this.sfx.enemyFire(clamp(1 - distance / 32, 0.25, 1));
  }

  takeDamage(amount) {
    if (this.matchEnding || this.finished || this.dead || this.paused) return;
    this.health = Math.max(0, this.health - amount);
    this.regenDelay = REGEN_DELAY;
    this.damageFlash = Math.min(1, this.damageFlash + 0.6);
    this.sfx.hurt();
    haptic('bb-hurt');

    if (this.health <= 0) this.triggerDefeat();
  }

  // ------------------------------------------------------------------
  // Per-frame updates
  // ------------------------------------------------------------------

  update(dt) {
    if (this.paused || this.finished) return;

    this.time += dt;
    this.matchTime += dt;

    this.updateLookKeys(dt);
    this.updatePlayer(dt);
    this.updateTimers(dt);

    this.updateWaveState(dt);
    if (this.finished) return;

    this.updateViewmodelAndCamera(dt);
    this.updateWeapon(dt);
    this.updateEnemies(dt);

    this.effects.update(dt, this.obstacles, this.playerPos, () => this.takeDamage(ENEMY_BB_DAMAGE));

    this.minimapTimer -= dt;
    if (this.minimapTimer <= 0) {
      this.drawMinimap();
      this.minimapTimer = 0.08;
    }

    this.updateHUD(dt);
  }

  updateLookKeys(dt) {
    if (this.dead) return;
    const turn = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);
    if (turn !== 0) this.yaw -= turn * 2.1 * dt;
  }

  updatePlayer(dt) {
    const keys = this.keys;
    let moveX = this.input.joyX;
    let moveZ = this.input.joyZ;

    const keyX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const keyZ = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    if (keyX !== 0 || keyZ !== 0) {
      moveX = keyX;
      moveZ = keyZ;
    }

    const magnitude = Math.hypot(moveX, moveZ);
    if (magnitude > 1) {
      moveX /= magnitude;
      moveZ /= magnitude;
    }

    if (this.dead) {
      moveX = 0;
      moveZ = 0;
    }

    const joyMagnitude = Math.hypot(this.input.joyX, this.input.joyZ);
    this.adsActive = !this.dead && !this.gun.reloading && !this.switching &&
      (this.mouseAds || keys.has('KeyF') || this.touchAds);

    const forwardInput = this.touch ? (this.input.joyZ > 0.3 || keyZ > 0.1) : keyZ > 0.1;
    const wantSprint = this.touch
      ? (joyMagnitude > 0.88 && this.input.joyZ > 0.3) || (keys.has('ShiftLeft') || keys.has('ShiftRight')) && keyZ > 0.1
      : (keys.has('ShiftLeft') || keys.has('ShiftRight')) && keyZ > 0.1;
    this.sprinting = !this.dead && !this.gun.reloading && !this.adsActive && wantSprint && forwardInput && magnitude > 0.2;

    const speed = this.adsActive ? ADS_SPEED : this.sprinting ? SPRINT_SPEED : WALK_SPEED;

    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    // Forward is -Z at yaw 0; right is +X.
    const fx = -sy;
    const fz = -cy;
    const rx = cy;
    const rz = -sy;

    const targetVx = (fx * moveZ + rx * moveX) * speed;
    const targetVz = (fz * moveZ + rz * moveX) * speed;

    this.playerVel.x = damp(this.playerVel.x, targetVx, 14, dt);
    this.playerVel.z = damp(this.playerVel.z, targetVz, 14, dt);

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    resolveCircle(this.playerPos, PLAYER_RADIUS, this.obstacles, this.bounds);

    const planarSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const moving = planarSpeed > WALK_SPEED * 0.15;
    if (moving) this.bobPhase += dt * (6.4 + 3.4 * Math.min(1.8, planarSpeed / WALK_SPEED));
    const bobTarget = moving ? (this.adsActive ? 0.25 : 1) : 0;
    this.bobAmount = damp(this.bobAmount, bobTarget, 8, dt);
    this.sprintAmount = damp(this.sprintAmount, this.sprinting ? 1 : 0, 10, dt);
  }

  updateTimers(dt) {
    // Health regenerates after a few seconds without being tagged.
    if (this.regenDelay > 0) this.regenDelay -= dt;
    else if (!this.dead && this.health < PLAYER_MAX_HEALTH) {
      this.health = Math.min(PLAYER_MAX_HEALTH, this.health + REGEN_RATE * dt);
    }

    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.25);
    this.spreadBloom = damp(this.spreadBloom, 0, 7, dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
  }

  updateViewmodelAndCamera(dt) {
    const camera = this.camera;

    // Weapon swap: lower the current gun, change guns at the bottom, then
    // raise the new one. The pistol's short drawTime makes it the faster draw.
    if (this.switching) {
      this.switchTimer += dt;
      const swapAt = this.switchDuration * 0.42;
      if (!this.switchSwapped && this.switchTimer >= swapAt) {
        this.completeSwap();
      } else if (this.switchSwapped && this.switchTimer >= this.switchDuration) {
        this.switching = false;
        this.switchTarget = -1;
      }
    }

    const gun = this.gun;
    this.adsAmount = damp(this.adsAmount, this.adsActive && !this.switching ? 1 : 0, 14, dt);
    if (this.dead) this.deathAmount = damp(this.deathAmount, 1, 3.2, dt);
    else this.deathAmount = damp(this.deathAmount, 0, 10, dt);

    const ads = this.adsAmount;
    const bob = this.bobAmount * (1 - ads * 0.75);
    const eyeY = EYE_HEIGHT - this.deathAmount * 1.14 + Math.sin(this.bobPhase) * 0.024 * this.bobAmount;
    const roll = Math.cos(this.bobPhase * 0.5) * 0.006 * this.bobAmount - this.deathAmount * 0.55;

    camera.position.set(this.playerPos.x, eyeY, this.playerPos.z);
    camera.rotation.set(this.pitch, this.yaw, roll);

    // Field of view: zoom in down the sights, open up a touch when sprinting.
    const targetFov = HIP_FOV + this.sprintAmount * 2.5 - ads * (HIP_FOV - gun.adsFov) - this.deathAmount * 4;
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = damp(camera.fov, targetFov, 12, dt);
      camera.updateProjectionMatrix();
    }

    // Weapon pose. On a narrow portrait panel the horizontal field of view is
    // small, so the gun is pulled toward the middle to keep it in frame.
    const weapon = this.weapon;
    const aspectScale = clamp(camera.aspect / 1.15, 0.52, 1);
    const hipX = weapon.hip.x * aspectScale;
    weapon.group.position.set(
      hipX + (weapon.ads.x - hipX) * ads,
      weapon.hip.y + (weapon.ads.y - weapon.hip.y) * ads,
      weapon.hip.z + (weapon.ads.z - weapon.hip.z) * ads
    );

    const swayX = Math.cos(this.bobPhase * 0.5) * 0.008 * bob;
    const swayY = Math.sin(this.bobPhase) * 0.006 * bob;
    const hipToAds = 1 - ads;

    weapon.group.position.x += swayX + this.sprintAmount * 0.04;
    weapon.group.position.y += swayY - this.sprintAmount * 0.035 - this.deathAmount * 0.24;
    weapon.group.position.z += this.weaponKick * weapon.kickBack;

    let rotX = weapon.hipRot.x * hipToAds + this.weaponKick * weapon.kickRot + this.sprintAmount * 0.07 + this.deathAmount * 0.35;
    let rotY = weapon.hipRot.y * hipToAds + this.sprintAmount * 0.3 - this.deathAmount * 0.2;
    let rotZ = weapon.hipRot.z * hipToAds + this.sprintAmount * 0.08 + this.deathAmount * 0.3;

    // Holster/raise pose while swapping weapons.
    if (this.switching) {
      const swapAt = this.switchDuration * 0.42;
      let lowered;
      if (!this.switchSwapped) {
        lowered = clamp(this.switchTimer / Math.max(0.01, swapAt), 0, 1);
      } else {
        const k = clamp((this.switchTimer - swapAt) / Math.max(0.01, this.switchDuration - swapAt), 0, 1);
        lowered = (1 - k) * (1 - k);
      }
      weapon.group.position.y -= lowered * 0.3;
      weapon.group.position.x += lowered * 0.05;
      weapon.group.position.z += lowered * 0.04;
      rotX += lowered * 0.5;
      rotY += lowered * 0.18;
      rotZ += lowered * 0.3;
    }

    // Reload animation: each gun runs its own sequence on its own magazine.
    let magOut = 0;
    if (gun.reloading) {
      const progress = clamp(1 - gun.reloadTimer / gun.reloadTime, 0, 1);
      if (gun.id === 'pistol') {
        // Pistol: the slide locks back, the magazine drops out of the grip
        // and slides home again, then the slide snaps forward.
        const dip = Math.sin(progress * Math.PI);
        rotZ += dip * 0.22;
        rotY -= dip * 0.16;
        rotX += dip * 0.06;
        weapon.group.position.y -= dip * 0.03;

        if (progress > 0.08 && progress < 0.26) magOut = (progress - 0.08) / 0.18;
        else if (progress >= 0.26 && progress < 0.56) magOut = 1;
        else if (progress >= 0.56 && progress < 0.74) magOut = 1 - (progress - 0.56) / 0.18;
        else magOut = 0;
      } else {
        // Carbine: cant the rifle and draw the 30-round mid-cap out and back.
        const dip = Math.sin(progress * Math.PI);
        rotZ += dip * 0.44;
        rotX += dip * 0.14;
        weapon.group.position.y -= dip * 0.055;

        if (progress > 0.1 && progress < 0.3) magOut = (progress - 0.1) / 0.2;
        else if (progress >= 0.3 && progress < 0.62) magOut = 1;
        else if (progress >= 0.62 && progress < 0.78) magOut = 1 - (progress - 0.62) / 0.16;
        else magOut = 0;
      }
    }

    const isPistol = gun.id === 'pistol';
    weapon.magazine.position.y = weapon.magazineBaseY - magOut * (isPistol ? 0.36 : 0.3);
    weapon.magazine.position.z = weapon.magazineBaseZ + (isPistol ? magOut * 0.1 : -magOut * 0.04);
    weapon.magazine.rotation.x = weapon.magazineBaseRotX - (isPistol ? magOut * 0.06 : magOut * 0.45);

    // Gas blowback: the pistol's slide cycles with every shot and sits open
    // while a fresh magazine goes in.
    if (weapon.slide) {
      let slideOffset = 0;
      if (gun.reloading) {
        const slideProgress = clamp(1 - gun.reloadTimer / gun.reloadTime, 0, 1);
        if (slideProgress > 0.12 && slideProgress < 0.84) slideOffset = 0.032;
      }
      this.slideKick = damp(this.slideKick, 0, 26, dt);
      weapon.slide.position.z = weapon.slideBaseZ + slideOffset + this.slideKick * 0.045;
    }

    weapon.group.rotation.set(rotX, rotY, rotZ);
    this.weaponKick = damp(this.weaponKick, 0, 12, dt);

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) weapon.flash.visible = false;
    }
  }

  updateWeapon(dt) {
    this.fireCooldown = Math.max(-0.05, this.fireCooldown - dt);

    const gun = this.gun;
    if (gun.reloading) {
      gun.reloadTimer -= dt;
      if (gun.reloadTimer <= 0) this.finishReload();
    }

    const rawFire = this.firing || this.keys.has('Space') || this.touchFire;
    const firingInput = rawFire && !this.dead && !this.switching;
    const justPressed = firingInput && !this.prevFiringInput;
    this.prevFiringInput = rawFire;

    if (this.dead || this.switching) return;

    // Carbine is full auto; the gas pistol fires once per trigger pull.
    const wantsShot = gun.automatic ? firingInput : justPressed;
    if (wantsShot && !gun.reloading && this.fireCooldown <= 0) {
      this.fireShot();
    } else if (!firingInput && this.fireCooldown < 0) {
      this.fireCooldown = 0;
    }
  }

  updateEnemies(dt) {
    const enemies = this.enemies;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];

      if (!enemy.alive) {
        enemy.deathT += dt;
        const fall = Math.min(1, enemy.deathT / 0.45);
        const eased = 1 - Math.pow(1 - fall, 3);
        enemy.rig.tilt.rotation.x = -eased * Math.PI * 0.5;
        enemy.root.position.y = eased * 0.12;
        if (enemy.deathT > 1.3) enemy.root.position.y -= dt * 0.5;
        if (enemy.deathT > 2.7) {
          this.root.remove(enemy.root);
          enemies.splice(i, 1);
        }
        continue;
      }

      const pos = enemy.root.position;
      const toPlayerX = this.playerPos.x - pos.x;
      const toPlayerZ = this.playerPos.z - pos.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      const nx = dist > 1e-4 ? toPlayerX / dist : 0;
      const nz = dist > 1e-4 ? toPlayerZ / dist : 1;

      // Line of sight, refreshed a few times a second rather than every frame.
      enemy.losTimer -= dt;
      if (enemy.losTimer <= 0) {
        enemy.losTimer = 0.22 + Math.random() * 0.14;
        this._losFrom.set(pos.x, 1.55, pos.z);
        this._losTo.set(this.playerPos.x, 1.45, this.playerPos.z);
        enemy.hasLos = hasLineOfSight(this._losFrom, this._losTo, this.obstacles);
      }

      enemy.strafeTimer -= dt;
      if (enemy.strafeTimer <= 0) {
        enemy.strafeTimer = 1.4 + Math.random() * 1.8;
        if (Math.random() < 0.35) enemy.strafeDir *= -1;
      }

      let desiredX = 0;
      let desiredZ = 0;
      const speed = enemy.speed;
      const engage = !this.matchEnding;

      if (engage) {
        if (dist > 10.5 || !enemy.hasLos) {
          // Close the distance, or move to get eyes on the player.
          desiredX = nx * speed;
          desiredZ = nz * speed;
          if (!enemy.hasLos) {
            desiredX += -nz * enemy.strafeDir * speed * 0.4;
            desiredZ += nx * enemy.strafeDir * speed * 0.4;
          }
        } else if (dist < 5.2) {
          // Too close — back off while keeping a bead on the player.
          desiredX = -nx * speed * 0.9 + -nz * enemy.strafeDir * speed * 0.5;
          desiredZ = -nz * speed * 0.9 + nx * enemy.strafeDir * speed * 0.5;
        } else {
          // Hold a comfortable range and strafe.
          const radial = (dist - 8.2) * 0.35;
          desiredX = nx * radial + -nz * enemy.strafeDir * speed * 0.72;
          desiredZ = nz * radial + nx * enemy.strafeDir * speed * 0.72;
        }

        // Keep rivals from stacking on one another.
        for (const other of enemies) {
          if (other === enemy || !other.alive) continue;
          const ox = pos.x - other.root.position.x;
          const oz = pos.z - other.root.position.z;
          const od2 = ox * ox + oz * oz;
          if (od2 < 1.7 * 1.7 && od2 > 1e-5) {
            const od = Math.sqrt(od2);
            const push = ((1.7 - od) / 1.7) * speed * 1.4;
            desiredX += (ox / od) * push;
            desiredZ += (oz / od) * push;
          }
        }
      }

      const desiredMag = Math.hypot(desiredX, desiredZ);
      if (desiredMag > speed) {
        desiredX = (desiredX / desiredMag) * speed;
        desiredZ = (desiredZ / desiredMag) * speed;
      }

      enemy.vx = damp(enemy.vx, desiredX, 8, dt);
      enemy.vz = damp(enemy.vz, desiredZ, 8, dt);

      const beforeX = pos.x;
      const beforeZ = pos.z;
      pos.x += enemy.vx * dt;
      pos.z += enemy.vz * dt;
      resolveCircle(pos, 0.42, this.obstacles, this.bounds);

      // If cover stopped nearly all movement, turn the strafe around.
      const moved = Math.hypot(pos.x - beforeX, pos.z - beforeZ);
      const wanted = Math.hypot(enemy.vx, enemy.vz) * dt;
      if (wanted > 0.004 && moved < wanted * 0.35) {
        enemy.strafeTimer -= dt * 3;
        if (enemy.strafeTimer <= 0) {
          enemy.strafeTimer = 0.8 + Math.random() * 0.8;
          enemy.strafeDir *= -1;
        }
      }

      // Face the player while moving.
      const targetYaw = Math.atan2(toPlayerX, toPlayerZ);
      enemy.root.rotation.y += smoothAngle(enemy.root.rotation.y, targetYaw) * (1 - Math.exp(-10 * dt));

      // Run cycle and stance.
      const actualSpeed = Math.hypot(enemy.vx, enemy.vz);
      const move = clamp(actualSpeed / Math.max(0.6, speed), 0, 1);
      enemy.moveFactor = damp(enemy.moveFactor, move, 10, dt);
      enemy.phase += dt * (4.2 + move * 8.2);
      enemy.health = Math.max(0, enemy.health);
      poseRival(enemy.rig, enemy.phase, enemy.moveFactor, this.time, enemy.health / 100);

      if (enemy.hitFlash > 0) {
        enemy.hitFlash -= dt;
        const stagger = clamp(enemy.hitFlash / 0.24, 0, 1);
        enemy.rig.body.rotation.x -= stagger * 0.2;
        enemy.rig.body.rotation.z += stagger * 0.08;
      }

      // Shooting: bursts of BBs whenever there is a clear line.
      const canShoot = engage && enemy.hasLos && dist < 24 && dist > 1.6;
      if (canShoot) {
        if (enemy.burstLeft > 0) {
          enemy.burstTimer -= dt;
          if (enemy.burstTimer <= 0) {
            enemy.burstLeft--;
            enemy.burstTimer = 0.14;
            this.enemyFire(enemy, dist);
          }
        } else {
          enemy.fireCooldown -= dt;
          if (enemy.fireCooldown <= 0) {
            enemy.burstLeft = 2 + (Math.random() < 0.25 + this.wave * 0.08 ? 1 : 0);
            enemy.burstTimer = 0;
            enemy.fireCooldown = Math.max(1.3, 2.5 - this.wave * 0.16 + Math.random() * 1.0);
          }
        }
      } else if (enemy.burstLeft === 0) {
        enemy.fireCooldown = Math.max(enemy.fireCooldown, 0.55);
      }
    }
  }

  // ------------------------------------------------------------------
  // HUD rendering
  // ------------------------------------------------------------------

  drawMinimap() {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const size = 240;
    const center = 120;
    const clipRadius = 111;
    const scale = 7.2;
    const px = this.playerPos.x;
    const pz = this.playerPos.z;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, clipRadius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(8, 14, 22, 0.94)';
    ctx.fillRect(0, 0, size, size);

    // Faint range rings.
    ctx.strokeStyle = 'rgba(140, 170, 200, 0.12)';
    ctx.lineWidth = 1.5;
    for (const r of [46, 88]) {
      ctx.beginPath();
      ctx.arc(center, center, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Field boundary.
    const b = this.bounds;
    ctx.strokeStyle = 'rgba(255, 122, 26, 0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      center + (-b - px) * scale,
      center + (-b - pz) * scale,
      b * 2 * scale,
      b * 2 * scale
    );

    // Cover blocks.
    ctx.fillStyle = 'rgba(160, 185, 210, 0.3)';
    for (const o of this.obstacles) {
      ctx.fillRect(
        center + (o.x - o.w / 2 - px) * scale,
        center + (o.z - o.d / 2 - pz) * scale,
        o.w * scale,
        o.d * scale
      );
    }

    // Rivals.
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      let ex = (enemy.root.position.x - px) * scale;
      let ez = (enemy.root.position.z - pz) * scale;
      const d = Math.hypot(ex, ez);
      if (d > 100) {
        ex = (ex / d) * 100;
        ez = (ez / d) * 100;
      }
      ctx.fillStyle = '#ff4b3a';
      ctx.beginPath();
      ctx.arc(center + ex, center + ez, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 75, 58, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(center + ex, center + ez, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player view cone and arrow, rotating with yaw.
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(-this.yaw);
    ctx.fillStyle = 'rgba(255, 122, 26, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 74, -Math.PI / 2 - 0.58, -Math.PI / 2 + 0.58);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffb347';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 12);
    ctx.lineTo(0, 7);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  updateHUD(dt) {
    // Vitals.
    const health = clamp(this.health, 0, PLAYER_MAX_HEALTH);
    this.healthFill.style.width = `${health}%`;
    setText(this.healthValueEl, String(Math.ceil(health)));
    this.vitalsEl.classList.toggle('low', health < 35);

    const lowPulse = health < 35
      ? (1 - health / 35) * (0.28 + 0.12 * Math.sin(this.time * 6))
      : 0;
    const vignetteOpacity = clamp(this.damageFlash * 0.8 + lowPulse, 0, 1);
    this.vignette.style.opacity = vignetteOpacity.toFixed(2);

    // Ammo.
    const gun = this.gun;
    setText(this.weaponNameEl, gun.name);
    setText(this.ammoMagEl, String(gun.ammo));
    this.ammoMagEl.classList.toggle('low', gun.ammo <= gun.lowAmmo);
    this.ammoPanel.classList.toggle('reloading', gun.reloading);

    let hint = '';
    if (gun.reloading) hint = 'Reloading…';
    else if (gun.ammo === 0) hint = this.touch ? 'Empty — tap reload' : 'Empty — press R';
    else if (gun.ammo <= gun.lowAmmo) hint = this.touch ? 'Low — tap reload' : 'Low — press R';
    setText(this.ammoHintEl, hint);

    if (gun.reloading) {
      const progress = clamp(1 - gun.reloadTimer / gun.reloadTime, 0, 1);
      this.reloadFill.style.width = `${(progress * 100).toFixed(0)}%`;
    } else if (this.reloadFill.style.width !== '0%') {
      this.reloadFill.style.width = '0%';
    }

    // Crosshair.
    const gap = 4 + this.getCurrentSpread() * 330 + this.sprintAmount * 4;
    this.crosshairEl.style.setProperty('--gap', `${gap.toFixed(1)}px`);
    this.crosshairEl.classList.toggle('ads', this.adsAmount > 0.6);
    this.crosshairEl.classList.toggle('reloading', gun.reloading);

    // Hit marker.
    if (this.hitMarkerTimer > 0) {
      const k = this.hitMarkerTimer / 0.2;
      this.hitmarkerEl.style.opacity = Math.min(1, k * 1.7).toFixed(2);
      const scale = 1 + (1 - Math.min(1, k)) * 0.35;
      this.hitmarkerEl.style.transform = `scale(${scale.toFixed(2)})`;
    } else if (this.hitmarkerEl.style.opacity !== '0') {
      this.hitmarkerEl.style.opacity = '0';
    }

    // Banner fade.
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      const remaining = Math.max(0, this.bannerTimer);
      const elapsed = this.bannerTotal - remaining;
      const alpha = Math.max(0, Math.min(1, Math.min(elapsed, remaining) / 0.22));
      this.bannerEl.style.opacity = alpha.toFixed(2);
    } else if (this.bannerEl.style.opacity !== '0') {
      this.bannerEl.style.opacity = '0';
    }

    // Kill feed lifetimes.
    for (let i = this.killfeedItems.length - 1; i >= 0; i--) {
      const item = this.killfeedItems[i];
      item.life -= dt;
      if (item.life <= 0) {
        item.el.remove();
        this.killfeedItems.splice(i, 1);
      } else if (item.life < 0.6) {
        item.el.style.opacity = Math.max(0, item.life / 0.6).toFixed(2);
      }
    }

    // Compass.
    const pxPerDegree = Math.max(1.6, this.compassWidth / 110);
    const bearing = ((-this.yaw * 180) / Math.PI % 360 + 360) % 360;
    for (const mark of this.compassMarks) {
      const delta = ((mark.bearing - bearing + 540) % 360) - 180;
      if (Math.abs(delta) > 55) {
        if (mark.el.style.display !== 'none') mark.el.style.display = 'none';
      } else {
        if (mark.el.style.display === 'none') mark.el.style.display = 'block';
        mark.el.style.transform = `translateX(${(delta * pxPerDegree).toFixed(1)}px)`;
      }
    }
  }

  resize(width, height) {
    this.compassWidth = this.compassEl?.clientWidth || 280;
  }

  // ------------------------------------------------------------------
  // Teardown
  // ------------------------------------------------------------------

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    this.canvas?.removeEventListener('pointerdown', this.onCanvasPointerDown);

    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();

    this.sfx.dispose();
    this.layer?.remove();
    this.pauseOverlay?.remove();
    this.layer = null;
    this.pauseOverlay = null;

    // The shared camera stays attached to the scene root on purpose: the
    // manager disposes everything in the graph after this, including the
    // viewmodel, and the next first-person scene clears the camera's children.
  }
}
