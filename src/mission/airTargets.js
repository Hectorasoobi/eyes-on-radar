// Historical WWII Four-Engine Heavy Bomber Wing using real CC0 .glb bomber model
// flying in clean V-formation sweeps with defensive fire and smoking spiral crashes.

import * as THREE from 'three';
import { createHistoricalModel } from '../core/assets.js';
import { eventBus } from '../core/eventBus.js';

export class AirTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.flakTimer = 1.7;
  }

  async spawnSquadron(contact) {
    this.clear();

    const count = contact.unitCount || 3;
    const centerAngle = Math.atan2(contact.worldZ, contact.worldX);
    const orbitRadius = Math.max(210, Math.min(380, contact.dist));

    const slots = [
      [0, 0, 0],
      [-32, 3.5, 24],
      [32, -2.5, 24],
    ];

    for (let i = 0; i < count; i += 1) {
      const mesh = await createHistoricalModel('ww2_bomber', { inFlight: true });
      const slot = slots[i % slots.length];
      const angle = centerAngle - slot[2] * 0.003;
      const radius = orbitRadius + slot[0];
      const alt = 68 + slot[1];

      mesh.position.set(Math.cos(angle) * radius, alt, Math.sin(angle) * radius);
      this.scene.add(mesh);

      this.targets.push({
        id: `bomber_${i}`,
        name: `Heavy Bomber #${i + 1}`,
        isAir: true,
        isWater: false,
        isBoss: i === 0,
        mesh,
        position: mesh.position,
        velocity: new THREE.Vector3(),
        radius: 13.5,
        hp: 85,
        maxHp: 85,
        alive: true,
        crashing: false,
        crashTimer: 0,
        orbitAngle: angle,
        orbitRadius: radius,
        baseAlt: alt,
        orbitSpeed: -0.088,
        altPhase: i * 1.2,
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
      this.explosions.spawnExplosion(target.position.clone(), { scale: 1.35, isWater: false });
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
        const ny = t.baseAlt + Math.sin(elapsed * 0.65 + t.altPhase) * 5.0;

        t.mesh.position.set(nx, ny, nz);
        if (dt > 0.0001) {
          t.velocity.copy(t.mesh.position).sub(prev).divideScalar(dt);
        }

        const heading = Math.atan2(-t.velocity.x, -t.velocity.z);
        t.mesh.rotation.order = 'YXZ';
        t.mesh.rotation.y = heading;
        t.mesh.rotation.z = 0.22;
        t.mesh.rotation.x = THREE.MathUtils.clamp(t.velocity.y * 0.02, -0.18, 0.18);
      } else if (t.crashing) {
        t.crashTimer += dt;
        t.velocity.y -= 22 * dt;
        t.mesh.position.addScaledVector(t.velocity, dt);
        t.mesh.rotation.z += dt * 4.5;
        t.mesh.rotation.x -= dt * 0.7;

        if (Math.random() < dt * 7) {
          this.explosions.spawnFlakBurst(t.mesh.position.clone());
        }

        if (t.mesh.position.y <= 1.5 || t.crashTimer > 3.5) {
          t.crashing = false;
          t.mesh.visible = false;
          this.explosions.spawnExplosion(
            new THREE.Vector3(t.mesh.position.x, 1, t.mesh.position.z),
            { scale: 1.6, isWater: true }
          );
        }
      }
    }

    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 1.15 + Math.random() * 0.9;
        const nearby = this.targets.find(
          (t) => t.alive && t.position.distanceTo(playerAircraft.root.position) < 230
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
