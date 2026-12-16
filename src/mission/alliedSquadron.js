// Independent Mission-Specific Allied AI Squadron (NO planes glued beside the player!).
// Flies autonomous wide tactical patrol & strike loops over the combat theater,
// firing support tracers and appearing as blue friendly markers on HUD & Minimap.

import * as THREE from 'three';
import { COLORS, MISSION_TYPES } from '../config.js';
import { createHistoricalModel } from '../core/assets.js';
import { getTerrainHeight } from '../world/terrain.js';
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

    const cx = contact.targetPos?.x ?? contact.centerX ?? 0;
    const cz = contact.targetPos?.z ?? contact.centerZ ?? 0;
    const altBase = Math.max(240, (contact.targetAltM || 180) + 120);
    const isStrike =
      missionType === MISSION_TYPES.NAVAL_STRIKE ||
      missionType === MISSION_TYPES.CAS_GROUND ||
      missionType === MISSION_TYPES.DEPOT_RAID;

    const specs = isStrike
      ? [
          { key: 'fw190_a8', name: 'Staffel Eins 1', cx: cx + 180, cz: cz - 180, rx: 640, rz: 580, alt: altBase, speed: 0.14, phase: 0.4 },
          { key: 'bf109_g14', name: 'Staffel Eins 2', cx: cx - 180, cz: cz + 210, rx: 720, rz: 620, alt: altBase + 45, speed: -0.12, phase: 2.3 },
          { key: 'ju87_stuka', name: 'Stuka Zwei 1', cx: cx + 280, cz: cz + 140, rx: 560, rz: 520, alt: altBase - 40, speed: 0.15, phase: 1.4 },
          { key: 'bf109_g14', name: 'Staffel Eins 3', cx: cx - 260, cz: cz - 240, rx: 780, rz: 640, alt: altBase + 95, speed: -0.13, phase: 4.1 },
          { key: 'do335_pfeil', name: 'Zerstörer 1', cx: cx + 60, cz: cz - 280, rx: 840, rz: 690, alt: altBase + 130, speed: 0.16, phase: 5.2 },
        ]
      : [
          { key: 'bf109_g14', name: 'Jagdgeschwader 1', cx: cx + 220, cz: cz + 180, rx: 820, rz: 660, alt: altBase, speed: 0.14, phase: 1.1 },
          { key: 'fw190_a8', name: 'Jagdgeschwader 2', cx: cx - 260, cz: cz - 150, rx: 760, rz: 700, alt: altBase - 50, speed: -0.13, phase: 3.6 },
          { key: 'bf109_g14', name: 'Jagdgeschwader 3', cx: cx + 380, cz: cz - 260, rx: 890, rz: 740, alt: altBase + 85, speed: 0.15, phase: 2.2 },
          { key: 'fw190_a8', name: 'Jagdgeschwader 4', cx: cx - 340, cz: cz + 310, rx: 860, rz: 710, alt: altBase + 120, speed: -0.14, phase: 4.8 },
          { key: 'do335_pfeil', name: 'Jagdgeschwader 5', cx: cx + 110, cz: cz + 420, rx: 940, rz: 790, alt: altBase + 165, speed: 0.16, phase: 0.3 },
          { key: 'bf109_g14', name: 'Jagdgeschwader 6', cx: cx - 140, cz: cz - 380, rx: 790, rz: 650, alt: altBase - 90, speed: -0.15, phase: 5.5 },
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
      const terrainFloor = Math.max(0, getTerrainHeight(nx, nz)) + 130;
      const ny = Math.max(terrainFloor, a.baseAlt + Math.sin(elapsed * 0.8 + i * 1.9) * 9.0);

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
          (t) => t.alive && t.position.distanceTo(a.mesh.position) < 950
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
