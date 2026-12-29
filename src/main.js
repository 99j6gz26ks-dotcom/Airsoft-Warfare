// Entry point: the renderer, the camera and the frame loop, and nothing else.
// Gameplay lives in scenes under src/scenes/.

import * as THREE from 'three';
import { SceneManager } from './scene.js';
import { BootScene } from './scenes/BootScene.js';
import { themeColor } from './theme.js';
import { registerIcons } from './icons.js';

// Every symbol the interface uses, published once as CSS variables.
registerIcons([
  'pause', 'play', 'rotate-ccw', 'crosshair', 'focus', 'home', 'x',
  'target', 'skull', 'trophy', 'zap', 'move', 'eye', 'volume-2', 'volume-x',
  'arrow-left-right'
]);

const stage = document.getElementById('stage');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

// Phones report a device pixel ratio of 3, which means rendering nine times the
// pixels for a difference nobody can see and a frame rate everybody can.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(themeColor('--bg'));
stage.appendChild(renderer.domElement);

// Near plane close enough that a first-person weapon held in front of the lens
// does not clip; far plane just past the fog so the horizon never pops.
const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 220);
camera.position.set(0, 6, 16);
camera.lookAt(0, 1.2, 0);

// On window so the running game can be inspected from outside the module graph.
window.game = new SceneManager(renderer, camera, stage);
window.game.start(BootScene);
window.game.run();
