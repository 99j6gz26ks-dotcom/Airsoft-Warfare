// Pooled visual effects: player BB tracers, incoming rival BBs, impact flashes
// and spawn rings. Nothing here allocates during play; every effect is either
// reused from a pool or created once and later hidden.

import * as THREE from 'three';

const TRACER_SPEED = 85;
const BB_SPEED = 30;
const BB_GRAVITY = 1.6;
const PLAYER_RADIUS = 0.42;

export class Effects {
  constructor(root) {
    this.root = root;
    this.time = 0;

    this.tracerMaterial = new THREE.MeshBasicMaterial({ color: 0xffdd8a, transparent: true, opacity: 0.92, depthWrite: false });
    this.tracerGeometry = new THREE.CapsuleGeometry(0.013, 0.24, 2, 5);
    this.tracers = [];
    this.tracerPool = [];

    this.bbMaterial = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    this.bbGeometry = new THREE.SphereGeometry(0.042, 8, 6);
    this.bbs = [];
    this.bbPool = [];

    this.impactGeometry = new THREE.SphereGeometry(0.065, 8, 6);
    this.impacts = [];
    this.impactPool = [];

    this.ringGeometry = new THREE.RingGeometry(0.42, 0.58, 28);
    this.rings = [];
    this.ringPool = [];

    this._dir = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._point = new THREE.Vector3();
  }

  /// A bright BB streak from the muzzle to wherever the shot landed.
  spawnTracer(start, end) {
    this._dir.subVectors(end, start);
    const distance = this._dir.length();
    if (distance < 0.05) return;
    this._dir.divideScalar(distance);

    let mesh = this.tracerPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(this.tracerGeometry, this.tracerMaterial);
      this.root.add(mesh);
    }
    mesh.visible = true;
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(this._up, this._dir);

    this.tracers.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      direction: this._dir.clone(),
      distance,
      travelled: 0
    });
  }

  /// A little glow where a BB hit cover.
  spawnImpact(point) {
    let mesh = this.impactPool.pop();
    if (!mesh) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false
      });
      mesh = new THREE.Mesh(this.impactGeometry, material);
      this.root.add(mesh);
    }
    mesh.visible = true;
    mesh.position.copy(point);
    mesh.scale.setScalar(0.7);
    mesh.material.opacity = 0.9;
    this.impacts.push({ mesh, life: 0.14, total: 0.14 });
  }

  /// An incoming BB, slow enough to see and dodge.
  spawnEnemyBB(origin, direction, speed = BB_SPEED) {
    let mesh = this.bbPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(this.bbGeometry, this.bbMaterial);
      this.root.add(mesh);
    }
    mesh.visible = true;
    mesh.position.copy(origin);

    const velocity = direction.clone().normalize().multiplyScalar(speed);
    this.bbs.push({ mesh, velocity, life: 2.6 });
  }

  /// An orange ring on the floor as a rival walks in.
  spawnRing(x, z) {
    let mesh = this.ringPool.pop();
    if (!mesh) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xff7a1a, transparent: true, opacity: 0.85,
        side: THREE.DoubleSide, depthWrite: false
      });
      mesh = new THREE.Mesh(this.ringGeometry, material);
      mesh.rotation.x = -Math.PI / 2;
      this.root.add(mesh);
    }
    mesh.visible = true;
    mesh.position.set(x, 0.05, z);
    mesh.scale.setScalar(1);
    mesh.material.opacity = 0.85;
    this.rings.push({ mesh, life: 0.55, total: 0.55 });
  }

  /// Advance every effect. Incoming BBs test against cover and the player;
  /// `onPlayerHit` is called with no arguments when one connects.
  update(dt, obstacles, playerPosition, onPlayerHit) {
    this.time += dt;

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tracer = this.tracers[i];
      tracer.travelled += TRACER_SPEED * dt;
      if (tracer.travelled >= tracer.distance) {
        tracer.mesh.visible = false;
        this.tracerPool.push(tracer.mesh);
        this.tracers.splice(i, 1);
      } else {
        tracer.mesh.position.copy(tracer.start).addScaledVector(tracer.direction, tracer.travelled);
      }
    }

    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const impact = this.impacts[i];
      impact.life -= dt;
      if (impact.life <= 0) {
        impact.mesh.visible = false;
        this.impactPool.push(impact.mesh);
        this.impacts.splice(i, 1);
      } else {
        const k = 1 - impact.life / impact.total;
        impact.mesh.scale.setScalar(0.7 + k * 1.1);
        impact.mesh.material.opacity = 0.9 * (1 - k);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        ring.mesh.visible = false;
        this.ringPool.push(ring.mesh);
        this.rings.splice(i, 1);
      } else {
        const k = 1 - ring.life / ring.total;
        ring.mesh.scale.setScalar(1 + k * 2.2);
        ring.mesh.material.opacity = 0.85 * (1 - k);
      }
    }

    for (let i = this.bbs.length - 1; i >= 0; i--) {
      const bb = this.bbs[i];
      bb.life -= dt;
      bb.velocity.y -= BB_GRAVITY * dt;
      const pos = bb.mesh.position;
      pos.addScaledVector(bb.velocity, dt);

      let done = bb.life <= 0;

      if (!done) {
        if (pos.y <= 0.04) {
          pos.y = 0.04;
          this.spawnImpact(pos);
          done = true;
        } else if (Math.abs(pos.x) > 17.6 || Math.abs(pos.z) > 17.6) {
          done = true;
        }
      }

      // Cover.
      if (!done) {
        for (const o of obstacles) {
          if (
            Math.abs(pos.x - o.x) < o.w / 2 + 0.06 &&
            Math.abs(pos.z - o.z) < o.d / 2 + 0.06 &&
            pos.y < o.h + 0.06
          ) {
            this.spawnImpact(pos);
            done = true;
            break;
          }
        }
      }

      // Player, as a vertical cylinder around the feet position.
      if (!done) {
        const dx = pos.x - playerPosition.x;
        const dz = pos.z - playerPosition.z;
        if (
          dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS &&
          pos.y > 0.08 && pos.y < 1.82
        ) {
          onPlayerHit?.();
          done = true;
        }
      }

      if (done) {
        bb.mesh.visible = false;
        this.bbPool.push(bb.mesh);
        this.bbs.splice(i, 1);
      }
    }
  }
}
