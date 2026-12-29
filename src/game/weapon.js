// The first-person viewmodels: the VX-9 airsoft carbine and its back-up gas
// pistol, both built from primitives in the camera's own space so they always
// stay in view. Each has an orange safety tip, a magazine that animates out,
// and its own handling in the match.

import * as THREE from 'three';
import { addBox, addCylinder } from './arena.js';

function getMaterials(cache) {
  const std = (key, options) => cache.material(`weapon-${key}`, () => new THREE.MeshStandardMaterial(options));

  return {
    body: std('body', { color: 0x353c46, roughness: 0.55, metalness: 0.32 }),
    polymer: std('polymer', { color: 0x454e5a, roughness: 0.72, metalness: 0.12 }),
    stock: std('stock', { color: 0x282e36, roughness: 0.7, metalness: 0.15 }),
    grip: std('grip', { color: 0x1b1f25, roughness: 0.86, metalness: 0.05 }),
    barrel: std('barrel', { color: 0x5f6a76, roughness: 0.4, metalness: 0.65 }),
    slide: std('slide', { color: 0x4d5865, roughness: 0.42, metalness: 0.58 }),
    tip: std('tip', {
      color: 0xff7a1a, roughness: 0.45, metalness: 0.05, emissive: 0xb23a00, emissiveIntensity: 0.8
    }),
    bbs: std('bbs', { color: 0xd9c89a, roughness: 0.5, metalness: 0.0, emissive: 0x2a2415, emissiveIntensity: 0.6 }),
    glove: std('glove', { color: 0x8a8468, roughness: 0.92, metalness: 0.0 }),
    gloveDark: std('gloveDark', { color: 0x5d5946, roughness: 0.92, metalness: 0.0 }),
    sight: std('sight', { color: 0x161a1f, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    sightDot: cache.material('weapon-sight-dot', () => new THREE.MeshBasicMaterial({ color: 0xffb347 }))
  };
}

export function buildWeapon(cache) {
  const materials = getMaterials(cache);

  const model = new THREE.Group();

  // Receiver, handguard, top rail.
  addBox(cache, model, materials.body, 0.075, 0.105, 0.34, 0, 0, -0.02);
  addBox(cache, model, materials.polymer, 0.062, 0.072, 0.34, 0, 0.004, -0.34);
  addBox(cache, model, materials.stock, 0.028, 0.02, 0.64, 0, 0.072, -0.23);
  // Rail teeth.
  for (let i = 0; i < 7; i++) {
    addBox(cache, model, materials.grip, 0.034, 0.012, 0.025, 0, 0.086, -0.48 + i * 0.085);
  }

  // Barrel and the orange safety tip that makes it an airsoft gun.
  addCylinder(cache, model, materials.barrel, 0.011, 0.24, 0, 0.012, -0.58, { x: Math.PI / 2 });
  addCylinder(cache, model, materials.tip, 0.019, 0.078, 0, 0.012, -0.725, { x: Math.PI / 2 });

  // Stock and butt pad.
  addBox(cache, model, materials.stock, 0.058, 0.1, 0.24, 0, -0.008, 0.25);
  addBox(cache, model, materials.grip, 0.07, 0.125, 0.03, 0, -0.012, 0.385);
  // Cheek rest.
  addBox(cache, model, materials.polymer, 0.062, 0.04, 0.16, 0, 0.062, 0.26);

  // Pistol grip and trigger guard.
  addBox(cache, model, materials.grip, 0.05, 0.14, 0.06, 0, -0.105, 0.075, { x: 0.32 });
  addBox(cache, model, materials.stock, 0.028, 0.018, 0.09, 0, -0.075, -0.005);

  // Fore-end grip.
  addBox(cache, model, materials.grip, 0.042, 0.095, 0.05, 0, -0.075, -0.36, { x: -0.12 });

  // Magazine in its own group so a reload can pull it out and seat it again.
  const magazine = new THREE.Group();
  magazine.position.set(0, -0.135, -0.055);
  magazine.rotation.x = -0.12;
  model.add(magazine);
  addBox(cache, magazine, materials.polymer, 0.048, 0.19, 0.085, 0, 0, 0);
  addBox(cache, magazine, materials.grip, 0.052, 0.03, 0.09, 0, -0.1, 0);
  // BB window: a strip of tan BBs down the front of the mag.
  addBox(cache, magazine, materials.bbs, 0.03, 0.125, 0.014, 0, 0.005, 0.045);

  // Red-dot sight frame and glass.
  addBox(cache, model, materials.sight, 0.05, 0.026, 0.1, 0, 0.092, -0.06);
  const tube = new THREE.Mesh(
    cache.geometry('weapon-sight-tube', () => new THREE.CylinderGeometry(0.037, 0.037, 0.078, 14, 1, true)),
    materials.sight
  );
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.14, -0.06);
  model.add(tube);
  const glass = new THREE.Mesh(
    cache.geometry('weapon-sight-glass', () => new THREE.CircleGeometry(0.031, 16)),
    cache.material('weapon-sight-glass', () => new THREE.MeshBasicMaterial({
      color: 0x9fd8ff, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide
    }))
  );
  glass.position.set(0, 0.14, -0.06);
  model.add(glass);

  // Gloved hands.
  addBox(cache, model, materials.glove, 0.078, 0.082, 0.12, 0.008, -0.085, 0.075, { x: 0.25 });
  addBox(cache, model, materials.gloveDark, 0.08, 0.075, 0.13, 0.01, -0.055, -0.33, { x: -0.1 });

  // Muzzle marker and flash.
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.012, -0.78);
  model.add(muzzle);

  const flash = new THREE.Mesh(
    cache.geometry('weapon-flash', () => new THREE.ConeGeometry(0.05, 0.16, 6)),
    cache.material('weapon-flash', () => new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false
    }))
  );
  flash.rotation.x = -Math.PI / 2;
  flash.position.set(0, 0.012, -0.86);
  flash.visible = false;
  model.add(flash);

  const group = new THREE.Group();
  group.add(model);

  return {
    group, model, muzzle, flash, magazine,
    magazineBaseY: -0.135,
    magazineBaseZ: -0.055,
    magazineBaseRotX: -0.12,
    slide: null,
    slideBaseZ: 0,
    kickBack: 0.052,
    kickRot: 0.032,
    hipRot: { x: 0.012, y: 0.06, z: -0.035 },
    hip: new THREE.Vector3(0.235, -0.205, -0.42),
    ads: new THREE.Vector3(0.0, -0.152, -0.3)
  };
}

/// The back-up: a gas blowback airsoft pistol. Compact polymer frame, metal
/// slide that cycles with every shot, raked grip with a magazine that drops
/// out of it, and its own bright orange muzzle tip.
export function buildPistol(cache) {
  const materials = getMaterials(cache);
  const model = new THREE.Group();

  // Polymer frame, accessory rail, trigger and guard.
  addBox(cache, model, materials.polymer, 0.052, 0.052, 0.235, 0, 0, -0.015);
  addBox(cache, model, materials.grip, 0.032, 0.014, 0.085, 0, -0.031, -0.085);
  addBox(cache, model, materials.stock, 0.012, 0.008, 0.078, 0, -0.048, -0.004);
  addBox(cache, model, materials.grip, 0.012, 0.032, 0.012, 0, -0.03, -0.012, { x: 0.3 });

  // Raked grip.
  addBox(cache, model, materials.stock, 0.05, 0.17, 0.078, 0, -0.1, 0.07, { x: -0.28 });
  addBox(cache, model, materials.grip, 0.054, 0.085, 0.082, 0, -0.105, 0.07, { x: -0.28 });
  addBox(cache, model, materials.polymer, 0.058, 0.028, 0.086, 0, -0.024, 0.056);

  // Slide group: everything on it cycles backwards when the pistol fires.
  const slide = new THREE.Group();
  slide.position.set(0, 0, 0);
  model.add(slide);

  addBox(cache, slide, materials.slide, 0.052, 0.05, 0.26, 0, 0.047, -0.035);
  for (let i = 0; i < 4; i++) {
    addBox(cache, slide, materials.stock, 0.055, 0.036, 0.007, 0, 0.046, 0.03 + i * 0.016);
  }
  addBox(cache, slide, materials.grip, 0.014, 0.03, 0.052, 0.021, 0.052, -0.04);
  // Orange muzzle tip and dark bore.
  addBox(cache, slide, materials.tip, 0.054, 0.044, 0.048, 0, 0.045, -0.177);
  addBox(cache, slide, materials.grip, 0.022, 0.022, 0.006, 0, 0.045, -0.202);
  // Iron sights with a bright front dot.
  addBox(cache, slide, materials.sight, 0.009, 0.018, 0.022, 0, 0.082, -0.145);
  addBox(cache, slide, materials.sightDot, 0.006, 0.006, 0.004, 0, 0.089, -0.133);
  addBox(cache, slide, materials.sight, 0.014, 0.014, 0.012, -0.015, 0.08, 0.082);
  addBox(cache, slide, materials.sight, 0.014, 0.014, 0.012, 0.015, 0.08, 0.082);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.045, -0.215);
  slide.add(muzzle);

  // Magazine in its own group, seated in the grip and pulled straight out
  // along the grip's rake during a reload.
  const magazine = new THREE.Group();
  magazine.position.set(0, -0.1, 0.07);
  magazine.rotation.x = -0.28;
  model.add(magazine);
  addBox(cache, magazine, materials.slide, 0.034, 0.2, 0.052, 0, 0, 0);
  addBox(cache, magazine, materials.stock, 0.052, 0.02, 0.074, 0, -0.105, 0.002);
  addBox(cache, magazine, materials.bbs, 0.018, 0.065, 0.012, 0, 0.02, -0.028);

  // Two gloved hands wrapped around the grip.
  addBox(cache, model, materials.glove, 0.088, 0.115, 0.1, 0.004, -0.1, 0.062, { x: -0.28 });
  addBox(cache, model, materials.gloveDark, 0.08, 0.09, 0.1, -0.02, -0.095, 0.04, { x: -0.28, z: 0.25 });

  // Muzzle flash.
  const flash = new THREE.Mesh(
    cache.geometry('weapon-pistol-flash', () => new THREE.ConeGeometry(0.038, 0.12, 6)),
    cache.material('weapon-pistol-flash', () => new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false
    }))
  );
  flash.rotation.x = -Math.PI / 2;
  flash.position.set(0, 0.045, -0.258);
  flash.visible = false;
  model.add(flash);

  const group = new THREE.Group();
  group.add(model);

  return {
    group, model, muzzle, flash, magazine, slide,
    magazineBaseY: -0.1,
    magazineBaseZ: 0.07,
    magazineBaseRotX: -0.28,
    slideBaseZ: 0,
    kickBack: 0.03,
    kickRot: 0.052,
    hipRot: { x: 0.008, y: 0.035, z: -0.02 },
    hip: new THREE.Vector3(0.18, -0.2, -0.36),
    ads: new THREE.Vector3(0.0, -0.083, -0.34)
  };
}
