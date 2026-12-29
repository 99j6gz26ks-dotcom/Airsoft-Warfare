// Procedural rival airsoft players. Every part is a primitive grouped into a
// jointed rig, with two team palettes, so the field can be full of them while
// sharing one cache of geometries and materials.

import * as THREE from 'three';
import { addBox, addCylinder } from './arena.js';

const PALETTES = {
  tan: {
    shirt: 0x4f5b39, vest: 0xb2956b, pouch: 0x8a7450, pants: 0x353b44,
    boot: 0x15171a, skin: 0xc79a78, mask: 0x15181c, lens: 0x8fe0ff,
    lensGlow: 0x1f6e8c, cap: 0xa88a5f, pad: 0x24272c
  },
  blue: {
    shirt: 0x15a3b5, vest: 0x1e2227, pouch: 0x2b3037, pants: 0x25282e,
    boot: 0xf07a1e, skin: 0xd3a082, mask: 0x16181c, lens: 0xffb866,
    lensGlow: 0xb34a00, cap: 0x1b1d21, pad: 0x1b1e22
  }
};

function meshOf(cache, parent, geoKey, factory, material, x, y, z, rotation) {
  const mesh = new THREE.Mesh(cache.geometry(geoKey, factory), material);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
  parent.add(mesh);
  return mesh;
}

function buildArm(cache, body, materials, side) {
  const arm = new THREE.Group();
  arm.position.set(side * 0.33, 1.45, 0);
  body.add(arm);

  meshOf(cache, arm, 'rival-upperArm', () => new THREE.BoxGeometry(0.145, 0.36, 0.165), materials.shirt, 0, -0.18, 0);

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.36, 0);
  arm.add(elbow);

  meshOf(cache, elbow, 'rival-forearm', () => new THREE.BoxGeometry(0.135, 0.34, 0.15), materials.shirt, 0, -0.17, 0);
  meshOf(cache, elbow, 'rival-glove', () => new THREE.BoxGeometry(0.14, 0.12, 0.16), materials.pouch, 0, -0.36, 0.01);
  // Knuckle guard.
  meshOf(cache, elbow, 'rival-knuckle', () => new THREE.BoxGeometry(0.15, 0.05, 0.17), materials.dark, 0, -0.33, 0.01);

  // Rifle-ready pose: both arms forward, the +X arm on the grip and the -X arm
  // supporting the fore-end.
  const baseX = side > 0 ? -0.62 : -0.95;
  const baseZ = side > 0 ? -0.18 : 0.3;
  const baseElbow = side > 0 ? -1.08 : -0.8;
  arm.rotation.set(baseX, 0, baseZ);
  elbow.rotation.x = baseElbow;

  return { arm, elbow, baseX, baseZ, baseElbow };
}

function buildLeg(cache, body, materials, x) {
  const leg = new THREE.Group();
  leg.position.set(x, 0.94, 0);
  body.add(leg);

  meshOf(cache, leg, 'rival-upperLeg', () => new THREE.BoxGeometry(0.17, 0.42, 0.2), materials.pants, 0, -0.21, 0);

  const knee = new THREE.Group();
  knee.position.set(0, -0.42, 0);
  leg.add(knee);

  meshOf(cache, knee, 'rival-lowerLeg', () => new THREE.BoxGeometry(0.15, 0.4, 0.17), materials.pants, 0, -0.2, 0);
  meshOf(cache, knee, 'rival-kneePad', () => new THREE.BoxGeometry(0.17, 0.14, 0.07), materials.pad, 0, -0.06, 0.1);
  meshOf(cache, knee, 'rival-boot', () => new THREE.BoxGeometry(0.18, 0.11, 0.28), materials.boot, 0, -0.455, 0.045);

  return { leg, knee };
}

function makeMaterials(cache, variant) {
  const p = PALETTES[variant];
  const std = (key, options) => cache.material(`rival-${variant}-${key}`, () => new THREE.MeshStandardMaterial(options));

  return {
    shirt: std('shirt', { color: p.shirt, roughness: 0.86, metalness: 0.02 }),
    vest: std('vest', { color: p.vest, roughness: 0.8, metalness: 0.04 }),
    pouch: std('pouch', { color: p.pouch, roughness: 0.86, metalness: 0.02 }),
    dark: std('dark', { color: 0x1a1d22, roughness: 0.78, metalness: 0.1 }),
    pants: std('pants', { color: p.pants, roughness: 0.88, metalness: 0.02 }),
    boot: std('boot', { color: p.boot, roughness: 0.75, metalness: 0.04 }),
    skin: std('skin', { color: p.skin, roughness: 0.8, metalness: 0.0 }),
    mask: std('mask', { color: p.mask, roughness: 0.5, metalness: 0.2 }),
    lens: std('lens', {
      color: p.lens, roughness: 0.25, metalness: 0.15, emissive: p.lensGlow, emissiveIntensity: 0.9
    }),
    cap: std('cap', { color: p.cap, roughness: 0.86, metalness: 0.02 }),
    pad: std('pad', { color: p.pad, roughness: 0.8, metalness: 0.08 }),
    gun: std('gun', { color: 0x20242a, roughness: 0.55, metalness: 0.35 }),
    gunOrange: std('gunOrange', {
      color: 0xff7a1a, roughness: 0.45, metalness: 0.05, emissive: 0xb33a00, emissiveIntensity: 0.75
    })
  };
}

/// Build one rival and return the rig, facing +Z at the origin.
export function buildRival(cache, variant = 'tan') {
  const palette = PALETTES[variant] ? variant : 'tan';
  const m = makeMaterials(cache, palette);

  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  const body = new THREE.Group();
  tilt.add(body);

  // Torso and tactical vest.
  meshOf(cache, body, 'rival-torso', () => new THREE.BoxGeometry(0.5, 0.62, 0.28), m.shirt, 0, 1.22, 0);
  meshOf(cache, body, 'rival-vest', () => new THREE.BoxGeometry(0.56, 0.44, 0.34), m.vest, 0, 1.27, 0);
  meshOf(cache, body, 'rival-belt', () => new THREE.BoxGeometry(0.47, 0.07, 0.31), m.dark, 0, 1.0, 0);
  meshOf(cache, body, 'rival-hips', () => new THREE.BoxGeometry(0.42, 0.2, 0.27), m.pants, 0, 0.94, 0);
  meshOf(cache, body, 'rival-neck', () => new THREE.CylinderGeometry(0.065, 0.07, 0.1, 8), m.skin, 0, 1.56, 0);

  // Pouches across the chest.
  for (const px of [-0.17, 0, 0.17]) {
    meshOf(cache, body, 'rival-pouch', () => new THREE.BoxGeometry(0.13, 0.15, 0.07), m.pouch, px, 1.14, 0.19);
  }
  // Radio and antenna on the back.
  meshOf(cache, body, 'rival-radio', () => new THREE.BoxGeometry(0.11, 0.19, 0.08), m.dark, 0.13, 1.28, -0.2);
  meshOf(cache, body, 'rival-antenna', () => new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), m.dark, 0.16, 1.51, -0.22);

  // Head with protective mask, goggles and cap.
  const head = new THREE.Group();
  head.position.set(0, 1.71, 0);
  body.add(head);
  meshOf(cache, head, 'rival-head', () => new THREE.SphereGeometry(0.14, 12, 10), m.skin, 0, 0, 0);
  meshOf(cache, head, 'rival-mask', () => new THREE.BoxGeometry(0.25, 0.2, 0.18), m.mask, 0, -0.035, 0.07);
  meshOf(cache, head, 'rival-goggles', () => new THREE.BoxGeometry(0.21, 0.08, 0.04), m.lens, 0, 0.035, 0.158);
  meshOf(cache, head, 'rival-cap', () => new THREE.BoxGeometry(0.285, 0.065, 0.285), m.cap, 0, 0.108, -0.01);
  meshOf(cache, head, 'rival-brim', () => new THREE.BoxGeometry(0.24, 0.025, 0.13), m.cap, 0, 0.082, 0.17);
  // Headset cups.
  for (const side of [-1, 1]) {
    addCylinder(cache, head, m.dark, 0.05, 0.05, side * 0.148, 0.0, 0.01, { z: Math.PI / 2 });
  }

  // Legs.
  const leftLeg = buildLeg(cache, body, m, -0.135);
  const rightLeg = buildLeg(cache, body, m, 0.135);
  leftLeg.leg.name = 'legLeft';
  rightLeg.leg.name = 'legRight';

  // Arms.
  const leftArm = buildArm(cache, body, m, -1);
  const rightArm = buildArm(cache, body, m, 1);

  // Airsoft rifle held across the chest, orange safety tip and all.
  const gun = new THREE.Group();
  gun.position.set(0.1, 1.27, 0.27);
  body.add(gun);
  addBox(cache, gun, m.gun, 0.07, 0.11, 0.46, 0, 0, 0);
  addBox(cache, gun, m.gun, 0.055, 0.085, 0.2, 0, -0.005, -0.31);
  addBox(cache, gun, m.gun, 0.03, 0.03, 0.24, 0, 0.02, 0.34);
  addBox(cache, gun, m.gunOrange, 0.052, 0.052, 0.085, 0, 0.02, 0.5);
  addBox(cache, gun, m.gun, 0.045, 0.16, 0.075, 0, -0.12, 0.02, { x: -0.18 });
  addBox(cache, gun, m.gun, 0.04, 0.045, 0.08, 0, 0.085, 0.0);
  addBox(cache, gun, m.gun, 0.045, 0.09, 0.045, 0, -0.08, 0.2, { x: -0.12 });

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, 0.555);
  gun.add(muzzle);

  return {
    root, tilt, body, variant: palette, phaseOffset: Math.random() * Math.PI * 2,
    legLeft: leftLeg.leg, legRight: rightLeg.leg,
    kneeLeft: leftLeg.knee, kneeRight: rightLeg.knee,
    armLeft: leftArm.arm, armRight: rightArm.arm,
    elbowLeft: leftArm.elbow, elbowRight: rightArm.elbow,
    baseLeft: { x: leftArm.baseX, z: leftArm.baseZ, elbow: leftArm.baseElbow },
    baseRight: { x: rightArm.baseX, z: rightArm.baseZ, elbow: rightArm.baseElbow },
    head, gun, muzzle
  };
}

/// Pose the rig for moving or standing. `moveFactor` is 0 when planted, 1 when
/// running at full pace.
export function poseRival(rig, phase, moveFactor, time, healthFraction = 1) {
  const stride = Math.sin(phase) * 0.78 * moveFactor;

  rig.legRight.rotation.x = stride;
  rig.legLeft.rotation.x = -stride;
  rig.kneeRight.rotation.x = Math.max(0, -stride) * 1.15;
  rig.kneeLeft.rotation.x = Math.max(0, stride) * 1.15;

  // A tired sway when badly tagged, so an opponent who has taken two BBs reads
  // as vulnerable.
  const weary = healthFraction < 0.7 ? 1 : 0;
  rig.body.position.y = Math.abs(Math.cos(phase)) * 0.032 * moveFactor;
  rig.body.rotation.x = 0.055 * moveFactor + (weary ? 0.05 : 0);
  rig.body.rotation.z = Math.sin(time * 1.4 + rig.phaseOffset) * 0.012 + (weary ? 0.045 : 0);

  const idle = Math.sin(time * 1.7 + rig.phaseOffset) * 0.018;
  rig.armLeft.rotation.x = rig.baseLeft.x + idle + Math.sin(phase) * 0.035 * moveFactor;
  rig.armLeft.rotation.z = rig.baseLeft.z;
  rig.elbowLeft.rotation.x = rig.baseLeft.elbow;

  rig.armRight.rotation.x = rig.baseRight.x - idle - Math.sin(phase) * 0.03 * moveFactor;
  rig.armRight.rotation.z = rig.baseRight.z;
  rig.elbowRight.rotation.x = rig.baseRight.elbow;

  rig.head.rotation.x = 0;
  rig.head.rotation.y = 0;
}
