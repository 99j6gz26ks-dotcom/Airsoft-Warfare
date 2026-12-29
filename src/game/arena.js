// The airsoft field: an enclosed CQB arena at dusk, built entirely from
// geometry and canvas-painted textures. Also the collision helpers every
// moving thing in the match shares.

import * as THREE from 'three';

/// Half-width of the playable square. Walls stand just outside it.
export const HALF_BOUNDS = 17.2;

/// Where the player steps in, facing the centre of the field.
export const PLAYER_START = { x: 0, z: 12.8, yaw: 0 };

/// Places rivals walk in from, spread around the edge of the field.
export const SPAWN_POINTS = [
  { x: -15, z: -13.5 },
  { x: 0, z: -14.8 },
  { x: 15, z: -13.5 },
  { x: -15.2, z: 0 },
  { x: 15.2, z: 0 },
  { x: -15, z: 13.8 },
  { x: 15, z: 13.8 }
];

/// Cover on the field. Every entry is an axis-aligned footprint, which is what
/// keeps collision cheap and predictable on a phone.
const COVER = [
  { type: 'crates', style: 'wood', x: 0, z: 0, w: 2.6, d: 2.6, h: 2.05 },
  { type: 'barrier', x: 0, z: -6.2, w: 4.2, d: 0.55, h: 1.35 },
  { type: 'barrier', x: 0, z: 6.2, w: 4.2, d: 0.55, h: 1.35 },
  { type: 'barrier', x: -6.2, z: 0, w: 0.55, d: 4.2, h: 1.35 },
  { type: 'barrier', x: 6.2, z: 0, w: 0.55, d: 4.2, h: 1.35 },
  { type: 'bunker', x: -9.8, z: -8.8, w: 3.0, d: 1.4, h: 1.55, color: 'teal' },
  { type: 'bunker', x: 9.8, z: 8.8, w: 3.0, d: 1.4, h: 1.55, color: 'orange' },
  { type: 'bunker', x: -10.0, z: 8.6, w: 1.4, d: 3.0, h: 1.55, color: 'orange' },
  { type: 'bunker', x: 10.0, z: -8.6, w: 1.4, d: 3.0, h: 1.55, color: 'teal' },
  { type: 'crates', style: 'military', x: -12.3, z: -2.0, w: 1.8, d: 1.8, h: 1.85 },
  { type: 'crates', style: 'wood', x: 12.3, z: 2.0, w: 1.8, d: 1.8, h: 1.85 },
  { type: 'barrels', x: -2.8, z: -12.5, w: 1.6, d: 1.6, h: 1.05 },
  { type: 'barrels', x: 2.8, z: 12.5, w: 1.6, d: 1.6, h: 1.05 },
  { type: 'barrier', x: -12.5, z: 10.8, w: 3.0, d: 0.55, h: 1.25 },
  { type: 'barrier', x: 12.5, z: -10.8, w: 3.0, d: 0.55, h: 1.25 }
];

/// Per-scene pool of geometries and materials, so every crate and every rival
/// shares them and the manager can dispose the lot in one sweep.
export function createAssetCache() {
  const geometries = new Map();
  const materials = new Map();
  return {
    geometry(key, factory) {
      if (!geometries.has(key)) geometries.set(key, factory());
      return geometries.get(key);
    },
    material(key, factory) {
      if (!materials.has(key)) materials.set(key, factory());
      return materials.get(key);
    }
  };
}

/// A box mesh sharing the cached unit cube, sized by scale.
export function addBox(cache, parent, material, w, h, d, x, y, z, rotation) {
  const mesh = new THREE.Mesh(
    cache.geometry('box', () => new THREE.BoxGeometry(1, 1, 1)),
    material
  );
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
  parent.add(mesh);
  return mesh;
}

/// A cylinder sharing the cached unit cylinder (radius 0.5, height 1).
export function addCylinder(cache, parent, material, radius, height, x, y, z, rotation) {
  const mesh = new THREE.Mesh(
    cache.geometry('cylinder', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14)),
    material
  );
  mesh.scale.set(radius * 2, height, radius * 2);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
  parent.add(mesh);
  return mesh;
}

function makeFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext('2d');

  g.fillStyle = '#39434f';
  g.fillRect(0, 0, 512, 512);

  // Concrete mottling, deterministic so every restart looks the same.
  let seed = 20240711;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 1 + rnd() * 11;
    g.fillStyle = rnd() > 0.5
      ? `rgba(255,255,255,${0.012 + rnd() * 0.04})`
      : `rgba(0,0,0,${0.03 + rnd() * 0.07})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Expansion joints.
  g.strokeStyle = 'rgba(9,13,19,0.38)';
  g.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke();
  }

  // Painted boundary and safety line.
  g.strokeStyle = 'rgba(255,122,26,0.8)';
  g.lineWidth = 4;
  g.strokeRect(30, 30, 452, 452);
  g.strokeStyle = 'rgba(230,238,245,0.22)';
  g.lineWidth = 1.5;
  g.setLineDash([12, 8]);
  g.strokeRect(43, 43, 426, 426);
  g.setLineDash([]);

  // Centre ring under the crate stack.
  g.strokeStyle = 'rgba(255,122,26,0.5)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(256, 256, 66, 0, Math.PI * 2);
  g.stroke();

  // Stencilled field markings.
  g.textAlign = 'center';
  g.fillStyle = 'rgba(236,242,250,0.34)';
  g.font = 'bold 21px Arial, sans-serif';
  g.fillText('AIRSOFT FIELD  //  SECTOR 07', 256, 78);
  g.fillStyle = 'rgba(255,122,26,0.6)';
  g.font = 'bold 15px Arial, sans-serif';
  g.fillText('NO LIVE AMMO', 256, 446);

  // Corner chevrons.
  g.strokeStyle = 'rgba(255,122,26,0.35)';
  g.lineWidth = 4;
  for (const [cx, cy, sx, sy] of [[70, 70, 1, 1], [442, 70, -1, 1], [70, 442, 1, -1], [442, 442, -1, -1]]) {
    g.beginPath();
    g.moveTo(cx, cy + 18 * sy);
    g.lineTo(cx + 18 * sx, cy);
    g.lineTo(cx + 36 * sx, cy + 18 * sy);
    g.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makePlankTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#9a6a3e';
  g.fillRect(0, 0, 128, 128);

  let seed = 77;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    g.fillStyle = row % 2 === 0 ? 'rgba(255,220,170,0.08)' : 'rgba(40,20,5,0.10)';
    g.fillRect(0, y, 128, 32);
    // Grain.
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = `rgba(60,30,10,${0.08 + rnd() * 0.1})`;
      g.lineWidth = 1;
      const gy = y + 4 + rnd() * 24;
      g.beginPath();
      g.moveTo(rnd() * 30, gy);
      g.bezierCurveTo(50, gy + rnd() * 6 - 3, 90, gy + rnd() * 6 - 3, 128, gy);
      g.stroke();
    }
    g.fillStyle = 'rgba(35,18,6,0.55)';
    g.fillRect(0, y + 30, 128, 2);
  }
  // Corner bolts.
  g.fillStyle = 'rgba(40,40,44,0.85)';
  for (const [x, y] of [[8, 8], [120, 8], [8, 120], [120, 120]]) {
    g.beginPath();
    g.arc(x, y, 2.5, 0, Math.PI * 2);
    g.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeMaterials(cache) {
  const std = (key, options) => cache.material(key, () => new THREE.MeshStandardMaterial(options));

  return {
    floor: cache.material('floor', () => new THREE.MeshStandardMaterial({
      map: makeFloorTexture(), roughness: 0.95, metalness: 0.04
    })),
    outerGround: std('outerGround', { color: 0x111a24, roughness: 1 }),
    wall: std('wall', { color: 0x243140, roughness: 0.82, metalness: 0.25 }),
    wallTrim: std('wallTrim', { color: 0x4a5a6b, roughness: 0.55, metalness: 0.5 }),
    strip: cache.material('strip', () => new THREE.MeshBasicMaterial({ color: 0xff7a1a })),
    steel: std('steel', { color: 0x55606c, roughness: 0.5, metalness: 0.55 }),
    darkMetal: std('darkMetal', { color: 0x232a33, roughness: 0.62, metalness: 0.45 }),
    wood: cache.material('wood', () => new THREE.MeshStandardMaterial({
      map: makePlankTexture(), color: 0xffffff, roughness: 0.86, metalness: 0.02
    })),
    military: std('military', { color: 0x4f5a3a, roughness: 0.72, metalness: 0.18 }),
    militaryTrim: std('militaryTrim', { color: 0x2d3422, roughness: 0.7, metalness: 0.2 }),
    orange: std('orange', {
      color: 0xf27a1a, roughness: 0.52, metalness: 0.05, emissive: 0x3a1400, emissiveIntensity: 0.6
    }),
    teal: std('teal', {
      color: 0x17a8ba, roughness: 0.46, metalness: 0.05, emissive: 0x04262b, emissiveIntensity: 0.6
    }),
    white: std('white', { color: 0xdfe7ee, roughness: 0.6, metalness: 0.05 }),
    barrelBlue: std('barrelBlue', { color: 0x2c5d7c, roughness: 0.55, metalness: 0.35 }),
    barrelDark: std('barrelDark', { color: 0x3b4149, roughness: 0.6, metalness: 0.4 }),
    building: std('building', { color: 0x0d1723, roughness: 0.95, metalness: 0.0 }),
    lamp: cache.material('lamp', () => new THREE.MeshBasicMaterial({ color: 0xfff0c8 }))
  };
}

function addCrates(group, cache, m, def) {
  const { x, z, w, d, h, style } = def;
  const bodyMat = style === 'military' ? m.military : m.wood;
  const trimMat = style === 'military' ? m.militaryTrim : m.darkMetal;

  // Lower crate fills most of the footprint; a smaller one sits on top.
  addBox(cache, group, bodyMat, w, h * 0.58, d, x, h * 0.29, z);
  addBox(cache, group, trimMat, w + 0.05, 0.07, d + 0.05, x, h * 0.5, z);
  addBox(cache, group, trimMat, w + 0.05, 0.07, d + 0.05, x, h * 0.1, z);

  const topW = w * 0.62;
  const topD = d * 0.62;
  const topH = h * 0.36;
  const topX = x + w * 0.12;
  const topZ = z - d * 0.08;
  addBox(cache, group, style === 'military' ? m.militaryTrim : m.military, topW, topH, topD, topX, h * 0.58 + topH / 2, topZ);
  addBox(cache, group, trimMat, topW + 0.04, 0.06, topD + 0.04, topX, h * 0.58 + topH * 0.72, topZ);
  addBox(cache, group, m.orange, 0.28, 0.12, 0.03, topX, h * 0.58 + topH * 0.45, topZ + topD / 2 + 0.02);
}

function addBarrier(group, cache, m, def) {
  const { x, z, w, d, h } = def;
  const alongX = w >= d;
  addBox(cache, group, m.wood, w, h, d, x, h / 2, z);
  // Hazard band along the top.
  addBox(cache, group, m.orange, alongX ? w + 0.04 : w + 0.04, 0.16, alongX ? d + 0.04 : d + 0.04, x, h - 0.08, z);
  // Dark posts give the plywood some structure.
  const postW = alongX ? 0.09 : w + 0.06;
  const postD = alongX ? d + 0.06 : 0.09;
  if (alongX) {
    for (const sign of [-1, 1]) {
      addBox(cache, group, m.darkMetal, postW, h - 0.16, postD, x + sign * (w / 2 - 0.2), (h - 0.16) / 2, z);
    }
  } else {
    for (const sign of [-1, 1]) {
      addBox(cache, group, m.darkMetal, postW, h - 0.16, postD, x, (h - 0.16) / 2, z + sign * (d / 2 - 0.2));
    }
  }
}

function addBunker(group, cache, m, def) {
  const { x, z, w, d, h, color } = def;
  const mat = color === 'teal' ? m.teal : m.orange;
  const alongX = w >= d;
  const length = alongX ? w : d;
  const thickness = alongX ? d : w;

  // Inflatable body, slightly inset from its collision footprint.
  addBox(cache, group, mat, w - 0.34, h - 0.3, d - 0.34, x, (h - 0.3) / 2, z);
  // Rounded air tube across the top.
  addCylinder(
    cache, group, mat,
    thickness * 0.17, length - 0.18,
    x, h - 0.32, z,
    alongX ? { z: Math.PI / 2 } : { x: Math.PI / 2 }
  );
  // White vinyl band.
  addBox(
    cache, group, m.white,
    alongX ? length * 0.5 : w - 0.28, h * 0.2, alongX ? d - 0.28 : length * 0.5,
    x, h * 0.48, z
  );
  // Dark feet so it sits on the floor rather than hovering.
  addBox(cache, group, m.darkMetal, w - 0.1, 0.12, d - 0.1, x, 0.06, z);
}

function addBarrels(group, cache, m, def) {
  const { x, z } = def;
  const spots = [
    { x: x - 0.36, z: z - 0.32, mat: m.barrelBlue },
    { x: x + 0.34, z: z - 0.36, mat: m.barrelDark },
    { x: x - 0.02, z: z + 0.36, mat: m.barrelBlue }
  ];
  for (const spot of spots) {
    addCylinder(cache, group, spot.mat, 0.36, 1.0, spot.x, 0.5, spot.z);
    addCylinder(cache, group, m.orange, 0.375, 0.08, spot.x, 0.82, spot.z);
    addCylinder(cache, group, m.darkMetal, 0.3, 0.04, spot.x, 1.02, spot.z);
  }
}

function buildBoundary(group, cache, m) {
  const wallDistance = 18.35;
  const span = 37.6;

  for (const sign of [-1, 1]) {
    // Walls parallel to Z (east and west).
    addBox(cache, group, m.wall, 0.5, 3.0, span, sign * wallDistance, 1.5, 0);
    addBox(cache, group, m.wallTrim, 0.64, 0.16, span + 0.1, sign * wallDistance, 3.05, 0);
    addBox(cache, group, m.strip, 0.05, 0.07, span - 1.4, sign * (wallDistance - 0.28), 2.82, 0);

    // Walls parallel to X (north and south).
    addBox(cache, group, m.wall, span, 3.0, 0.5, 0, 1.5, sign * wallDistance);
    addBox(cache, group, m.wallTrim, span + 0.1, 0.16, 0.64, 0, 3.05, sign * wallDistance);
    addBox(cache, group, m.strip, span - 1.4, 0.07, 0.05, 0, 2.82, sign * (wallDistance - 0.28));
  }

  // Wall ribs break up the long panels.
  for (let i = -3; i <= 3; i++) {
    const offset = i * 5.2;
    for (const sign of [-1, 1]) {
      addBox(cache, group, m.darkMetal, 0.22, 2.8, 0.3, sign * (wallDistance - 0.3), 1.4, offset);
      addBox(cache, group, m.darkMetal, 0.3, 2.8, 0.22, offset, 1.4, sign * (wallDistance - 0.3));
    }
  }

  // Corner floodlight towers, glowing above the wall line.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * 17.55;
      const pz = sz * 17.55;
      addCylinder(cache, group, m.steel, 0.11, 6.6, px, 3.3, pz);
      addBox(cache, group, m.darkMetal, 1.3, 0.32, 0.5, px - sx * 0.35, 6.45, pz - sz * 0.35);
      addBox(cache, group, m.lamp, 1.05, 0.2, 0.34, px - sx * 0.35, 6.3, pz - sz * 0.35);
    }
  }
}

function buildSurroundings(group, cache, m) {
  // Dark ground running out past the walls.
  const ground = new THREE.Mesh(
    cache.geometry('outerGround', () => new THREE.PlaneGeometry(160, 160)),
    m.outerGround
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  group.add(ground);

  // Warehouse silhouettes out in the fog.
  let seed = 90210;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + 0.2;
    const radius = 30 + rnd() * 9;
    const width = 8 + rnd() * 8;
    const depth = 8 + rnd() * 8;
    const height = 7 + rnd() * 11;
    addBox(
      cache, group, m.building,
      width, height, depth,
      Math.sin(angle) * radius, height / 2, Math.cos(angle) * radius
    );
  }

  // Sparse stars, unaffected by fog.
  const starCount = 160;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const angle = rnd() * Math.PI * 2;
    const radius = 45 + rnd() * 55;
    positions[i * 3] = Math.sin(angle) * radius;
    positions[i * 3 + 1] = 14 + rnd() * 55;
    positions[i * 3 + 2] = Math.cos(angle) * radius;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const stars = new THREE.Points(starGeometry, cache.material('stars', () => new THREE.PointsMaterial({
    color: 0xb9d0ff, size: 0.85, sizeAttenuation: true, transparent: true, opacity: 0.8, fog: false, depthWrite: false
  })));
  group.add(stars);
}

/// Build the whole field into `root` and return what gameplay needs.
export function buildArena(root, cache) {
  root.background = new THREE.Color(0x0a1420);
  root.fog = new THREE.Fog(0x0a1420, 28, 86);

  root.add(new THREE.HemisphereLight(0xa9c6ff, 0x4a3a2a, 1.5));
  const key = new THREE.DirectionalLight(0xffe6c4, 2.3);
  key.position.set(14, 22, 10);
  root.add(key);

  const m = makeMaterials(cache);
  const field = new THREE.Group();
  field.name = 'arena';
  root.add(field);

  // Playing surface.
  const floor = new THREE.Mesh(
    cache.geometry('floor', () => new THREE.PlaneGeometry(40, 40)),
    m.floor
  );
  floor.rotation.x = -Math.PI / 2;
  field.add(floor);

  buildSurroundings(field, cache, m);
  buildBoundary(field, cache, m);

  const obstacles = [];
  for (const def of COVER) {
    if (def.type === 'crates') addCrates(field, cache, m, def);
    else if (def.type === 'barrier') addBarrier(field, cache, m, def);
    else if (def.type === 'bunker') addBunker(field, cache, m, def);
    else if (def.type === 'barrels') addBarrels(field, cache, m, def);

    obstacles.push({
      x: def.x,
      z: def.z,
      w: def.w,
      d: def.d,
      h: def.h,
      box: new THREE.Box3(
        new THREE.Vector3(def.x - def.w / 2, 0, def.z - def.d / 2),
        new THREE.Vector3(def.x + def.w / 2, def.h, def.z + def.d / 2)
      )
    });
  }

  return {
    obstacles,
    spawnPoints: SPAWN_POINTS.map((p) => ({ ...p })),
    bounds: HALF_BOUNDS
  };
}

/// Push a circle out of the walls and every piece of cover. Modifies
/// `position.x` / `position.z` in place so callers allocate nothing per frame.
export function resolveCircle(position, radius, obstacles, bounds = HALF_BOUNDS) {
  const limit = bounds - radius;
  position.x = Math.min(limit, Math.max(-limit, position.x));
  position.z = Math.min(limit, Math.max(-limit, position.z));

  for (const o of obstacles) {
    const minX = o.x - o.w / 2;
    const maxX = o.x + o.w / 2;
    const minZ = o.z - o.d / 2;
    const maxZ = o.z + o.d / 2;

    const closestX = Math.min(maxX, Math.max(minX, position.x));
    const closestZ = Math.min(maxZ, Math.max(minZ, position.z));
    const dx = position.x - closestX;
    const dz = position.z - closestZ;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;

    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const push = radius - d;
      position.x += (dx / d) * push;
      position.z += (dz / d) * push;
    } else {
      // Centre is inside the footprint: leave through the nearest face.
      const toMinX = position.x - minX;
      const toMaxX = maxX - position.x;
      const toMinZ = position.z - minZ;
      const toMaxZ = maxZ - position.z;
      const least = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
      if (least === toMinX) position.x = minX - radius;
      else if (least === toMaxX) position.x = maxX + radius;
      else if (least === toMinZ) position.z = minZ - radius;
      else position.z = maxZ + radius;
    }
  }

  position.x = Math.min(limit, Math.max(-limit, position.x));
  position.z = Math.min(limit, Math.max(-limit, position.z));
}

const _ray = new THREE.Ray();
const _hitPoint = new THREE.Vector3();
const _direction = new THREE.Vector3();

/// Nearest cover hit along a normalised ray, or -1 when the ray is clear.
export function castRayAgainstObstacles(origin, direction, maxDistance, obstacles) {
  _ray.origin.copy(origin);
  _ray.direction.copy(direction);

  let best = maxDistance;
  let found = false;
  for (const o of obstacles) {
    if (_ray.intersectBox(o.box, _hitPoint)) {
      const distance = _hitPoint.distanceTo(origin);
      if (distance <= best) {
        best = distance;
        found = true;
      }
    }
  }
  return found ? best : -1;
}

/// Whether nothing on the field blocks the straight line from `from` to `to`.
export function hasLineOfSight(from, to, obstacles) {
  _direction.subVectors(to, from);
  const distance = _direction.length();
  if (distance < 1e-4) return true;
  _direction.divideScalar(distance);
  const hit = castRayAgainstObstacles(from, _direction, Math.max(0, distance - 0.25), obstacles);
  return hit < 0;
}
