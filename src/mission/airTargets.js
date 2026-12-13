// 1940s Enemy Air Squadron (WWII Twin-Engine Bombers / Fighters flying readable formation sweeps).
// Uses smooth sweeping patrol curves (zero buggy dogfight AI!) + smoking spiral crash animation.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { createProceduralPropFighter } from '../core/assets.js';
import { eventBus } from '../core/eventBus.js';

function createEnemyPlaneMesh({ isHeavy = false } = {}) {
  const mesh = createProceduralPropFighter({ isEnemy: true });
  if (isHeavy) {
    mesh.scale.setScalar(1.38);
  } else {
    mesh.scale.setScalar(1.12);
  }
  // High-visibility red/amber marker diamond slightly above the tail for easy visual acquisition
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.9, 0),
    new THREE.MeshBasicMaterial({ color: COLORS.hex.dangerRed })
  );
  marker.position.set(0, 3.2, 0);
  mesh.add(marker);
  mesh.userData.marker = marker;
  return mesh;
}

export class AirTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.centerAngle = 0;
    this.orbitRadius = 290;
    this.flakTimer = 1.8;
  }

  spawnSquadron(contact) {
    this.clear();

    const count = contact.unitCount || 4;
    this.centerAngle = Math.atan2(contact.worldZ, contact.worldX);
    this.orbitRadius = Math.max(210, Math.min(390, contact.dist));

    // V-Formation lateral & longitudinal offsets
    const slots = [
      [0, 0, 0],
      [-24, 3, 20],
      [24, -2, 20],
      [-46, 6, 40],
      [46, 2, 40],
    ];

    for (let i = 0; i < count; i += 1) {
      const isHeavy = i === 0 || Boolean(contact.isElite);
      const mesh = createEnemyPlaneMesh({ isHeavy });
      const slot = slots[i % slots.length];

      const angle = this.centerAngle - slot[2] * 0.003;
      const radius = this.orbitRadius + slot[0];
      const alt = 64 + slot[1] + (i % 2) * 4;

      mesh.position.set(Math.cos(angle) * radius, alt, Math.sin(angle) * radius);
      this.scene.add(mesh);

      this.targets.push({
        id: `air_${i}`,
        name: isHeavy ? `Bombardıman #${i + 1}` : `Eskort Avcı #${i + 1}`,
        isAir: true,
        isWater: false,
        isBoss: Boolean(contact.isElite && i === 0),
        mesh,
        position: mesh.position,
        velocity: new THREE.Vector3(),
        radius: isHeavy ? 11.5 : 9.5, // Generous arcade hit sphere for classmates!
        hp: isHeavy ? 72 : 52,
        maxHp: isHeavy ? 72 : 52,
        alive: true,
        crashing: false,
        crashTimer: 0,
        orbitAngle: angle,
        orbitRadius: radius,
        baseAlt: alt,
        orbitSpeed: -0.095, // Steady sweeping flight (~30 units/sec)
        altPhase: i * 1.1,
      });
    }

    this.flakTimer = 1.6;
    return this.targets;
  }

  damageTarget(target, amount) {
    if (!target.alive) return false;
    target.hp -= amount;
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.crashing = true;
      target.crashTimer = 0;
      if (target.mesh.userData.marker) {
        target.mesh.userData.marker.visible = false;
      }
      // Initial mid-air hit fireball!
      this.explosions.spawnExplosion(target.position.clone(), { scale: 1.05, isWater: false });
      eventBus.emit('target:destroyed', { target });
      return true;
    }
    eventBus.emit('target:damaged', { target, amount });
    return false;
  }

  clear() {
    for (const t of this.targets) {
      this.scene.remove(t.mesh);
    }
    this.targets = [];
  }

  getAliveCount() {
    return this.targets.filter((t) => t.alive).length;
  }

  update(dt, elapsed, playerAircraft) {
    for (const t of this.targets) {
      if (t.alive) {
        const prev = t.mesh.position.clone();
        t.orbitAngle += t.orbitSpeed * dt;
        const nx = Math.cos(t.orbitAngle) * t.orbitRadius;
        const nz = Math.sin(t.orbitAngle) * t.orbitRadius;
        const ny = t.baseAlt + Math.sin(elapsed * 0.7 + t.altPhase) * 6.5;

        t.mesh.position.set(nx, ny, nz);
        if (dt > 0.0001) {
          t.velocity.copy(t.mesh.position).sub(prev).divideScalar(dt);
        }

        // Face travel direction with smooth WWII banking tilt
        const heading = Math.atan2(-t.velocity.x, -t.velocity.z);
        t.mesh.rotation.order = 'YXZ';
        t.mesh.rotation.y = heading;
        t.mesh.rotation.z = 0.24; // Gentle inside bank along sweep arc
        t.mesh.rotation.x = THREE.MathUtils.clamp(t.velocity.y * 0.02, -0.2, 0.2);

        if (t.mesh.userData.propeller) {
          t.mesh.userData.propeller.rotation.z += dt * 28;
        }
        if (t.mesh.userData.marker) {
          t.mesh.userData.marker.rotation.y += dt * 3;
        }
      } else if (t.crashing) {
        // Dramatic smoking spiral crash into the ocean!
        t.crashTimer += dt;
        t.velocity.y -= 24 * dt;
        t.mesh.position.addScaledVector(t.velocity, dt);
        t.mesh.rotation.z += dt * 5.2;
        t.mesh.rotation.x -= dt * 0.8;

        if (Math.random() < dt * 7) {
          this.explosions.spawnFlakBurst(t.mesh.position.clone());
        }

        if (t.mesh.position.y <= 1.2 || t.crashTimer > 3.5) {
          t.crashing = false;
          t.mesh.visible = false;
          this.explosions.spawnExplosion(
            new THREE.Vector3(t.mesh.position.x, 1, t.mesh.position.z),
            { scale: 1.5, isWater: true }
          );
        }
      }
    }

    // Defensive tail-gunner fire bursts near player if chasing close behind
    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 1.1 + Math.random() * 0.9;
        const nearby = this.targets.find(
          (t) => t.alive && t.position.distanceTo(playerAircraft.root.position) < 220
        );
        if (nearby) {
          const burstPos = playerAircraft.root.position
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 34,
                (Math.random() - 0.5) * 18,
                (Math.random() - 0.5) * 34
              )
            );
          this.explosions.spawnFlakBurst(burstPos);
          if (burstPos.distanceTo(playerAircraft.root.position) < 13) {
            playerAircraft.takeDamage(6, 'DEFENSIVE_FIRE');
          }
        }
      }
    }
  }
}
