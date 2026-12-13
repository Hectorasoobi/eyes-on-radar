// Independent Mission-Specific Allied AI Squadron (NO planes glued beside the player!).
// Flies autonomous wide tactical patrol & strike loops over the combat theater,
// firing support tracers and appearing as blue friendly markers on HUD & Minimap.

import * as THREE from 'three';
import { COLORS, MISSION_TYPES } from '../config.js';
import { createHistoricalModel } from '../core/assets.js';
import { getPsxTextures } from '../vfx/psxTextures.js';

export class AlliedSquadronManager {
  constructor(scene) {
    this.scene = scene;
    this.allies = [];
    this.tracers = [];
    this.tracerGeo = new THREE.BoxGeometry(0.26, 0.26, 5.2);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xaaffcb });
    this.tracerTex = getPsxTextures().spriteTracer;
  }

  async spawnForMission(missionType, contact) {
    this.clear();

    const isNaval = missionType === MISSION_TYPES.NAVAL_STRIKE;
    const specs = isNaval
      ? [
          { key: 'fw190_a8', name: 'Staffel Eins 1', cx: contact.centerX + 45, cz: contact.centerZ - 40, rx: 165, rz: 145, alt: 78, speed: 0.24, phase: 0.4 },
          { key: 'bf109_g14', name: 'Staffel Eins 2', cx: contact.centerX - 35, cz: contact.centerZ + 55, rx: 185, rz: 155, alt: 92, speed: -0.21, phase: 2.3 },
        ]
      : [
          { key: 'bf109_g14', name: 'Jagdgeschwader 1', cx: contact.centerX + 60, cz: contact.centerZ + 40, rx: 220, rz: 165, alt: 146, speed: 0.26, phase: 1.1 },
          { key: 'fw190_a8', name: 'Jagdgeschwader 2', cx: contact.centerX - 70, cz: contact.centerZ - 35, rx: 210, rz: 175, alt: 128, speed: -0.23, phase: 3.6 },
        ];

    for (let i = 0; i < specs.length; i += 1) {
      const sp = specs[i];
      const mesh = await createHistoricalModel(sp.key, { inFlight: true });
      const x = sp.cx + Math.cos(sp.phase) * sp.rx;
      const z = sp.cz + Math.sin(sp.phase) * sp.rz;
      mesh.position.set(x, sp.alt, z);
      this.scene.add(mesh);

      this.allies.push({
        id: `ally_${i}`,
        name: sp.name,
        mesh,
        position: mesh.position,
        velocity: new THREE.Vector3(),
        alive: true,
        cx: sp.cx,
        cz: sp.cz,
        rx: sp.rx,
        rz: sp.rz,
        baseAlt: sp.alt,
        angle: sp.phase,
        angularSpeed: sp.speed,
        fireCooldown: 1.2 + i * 0.7,
      });
    }
  }

  clear() {
    for (const a of this.allies) {
      this.scene.remove(a.mesh);
    }
    for (const tr of this.tracers) {
      tr.mesh.children[0]?.material?.dispose();
      this.scene.remove(tr.mesh);
    }
    this.allies = [];
    this.tracers = [];
  }

  update(dt, elapsed, activeTargets) {
    for (let i = 0; i < this.allies.length; i += 1) {
      const a = this.allies[i];
      const prev = a.mesh.position.clone();

      a.angle += a.angularSpeed * dt;
      const nx = a.cx + Math.cos(a.angle) * a.rx;
      const nz = a.cz + Math.sin(a.angle) * a.rz;
      const ny = a.baseAlt + Math.sin(elapsed * 0.8 + i * 1.9) * 9.0;

      a.mesh.position.set(nx, ny, nz);
      if (dt > 0.0001) {
        a.velocity.copy(a.mesh.position).sub(prev).divideScalar(dt);
      }

      const heading = Math.atan2(-a.velocity.x, -a.velocity.z);
      a.mesh.rotation.order = 'YXZ';
      a.mesh.rotation.y = heading;
      a.mesh.rotation.z = Math.sign(a.angularSpeed) * -0.45; // Realistic banking into turn
      a.mesh.rotation.x = THREE.MathUtils.clamp(a.velocity.y * 0.015, -0.25, 0.25);

      if (a.mesh.userData.propeller) {
        a.mesh.userData.propeller.rotation.z += dt * 32;
      }
      if (a.mesh.userData.propellerRear) {
        a.mesh.userData.propellerRear.rotation.z -= dt * 32;
      }

      a.fireCooldown -= dt;
      if (a.fireCooldown <= 0 && activeTargets && activeTargets.length > 0) {
        const nearest = activeTargets.find(
          (t) => t.alive && t.position.distanceTo(a.mesh.position) < 280
        );
        if (nearest) {
          a.fireCooldown = 0.85 + Math.random() * 0.75;
          const dir = nearest.position.clone().sub(a.mesh.position).normalize();
          const trMesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
          trMesh.position.copy(a.mesh.position);
          trMesh.lookAt(nearest.position);
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.tracerTex,
              color: 0xaaffcb,
              transparent: true,
              opacity: 0.9,
              depthWrite: false,
            })
          );
          sp.scale.set(1.4, 1.4, 1);
          trMesh.add(sp);
          this.scene.add(trMesh);
          this.tracers.push({
            mesh: trMesh,
            vel: dir.multiplyScalar(230),
            life: 1.15,
          });
        }
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i -= 1) {
      const tr = this.tracers[i];
      tr.life -= dt;
      tr.mesh.position.addScaledVector(tr.vel, dt);
      if (tr.life <= 0) {
        tr.mesh.children[0]?.material?.dispose();
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }
  }
}
