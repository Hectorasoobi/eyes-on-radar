// Historical WWII Four-Engine Heavy Bomber Wing cruising high over the Mainland Valleys
// & Alpine Ridges in clean V-formation sweeps with defensive fire and spiral crashes.

import * as THREE from 'three';
import { createHistoricalModel } from '../core/assets.js';
import { getTerrainHeight } from '../world/terrain.js';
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
    const cx = contact.centerX ?? -65;
    const cz = contact.centerZ ?? -290;

    const slots = [
      [0, 0, 0],
      [-34, 4, 24],
      [34, -3, 24],
    ];

    for (let i = 0; i < count; i += 1) {
      const mesh = await createHistoricalModel('ww2_bomber', { inFlight: true });
      const slot = slots[i % slots.length];
      const alt = 132 + slot[1];
      const angle = (contact.orbitAngle ?? 1.9) - slot[2] * 0.0025;

      const x = cx + Math.cos(angle) * (160 + slot[0]);
      const z = cz + Math.sin(angle) * (95 + slot[0] * 0.6);

      mesh.position.set(x, alt, z);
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
        radius: 14.0,
        hp: 85,
        maxHp: 85,
        alive: true,
        crashing: false,
        crashTimer: 0,
        cx,
        cz,
        rx: 165 + slot[0],
        rz: 105 + slot[0] * 0.5,
        orbitAngle: angle,
        baseAlt: alt,
        orbitSpeed: -0.14,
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
      this.explosions.spawnExplosion(target.position.clone(), { scale: 1.4, isWater: false });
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
        const nx = t.cx + Math.cos(t.orbitAngle) * t.rx;
        const nz = t.cz + Math.sin(t.orbitAngle) * t.rz;
        const ground = Math.max(0, getTerrainHeight(nx, nz));
        const ny = Math.max(ground + 45, t.baseAlt + Math.sin(elapsed * 0.65 + t.altPhase) * 5.0);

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

        const ground = Math.max(0, getTerrainHeight(t.mesh.position.x, t.mesh.position.z));
        if (t.mesh.position.y <= ground + 1.5 || t.crashTimer > 3.6) {
          t.crashing = false;
          t.mesh.visible = false;
          this.explosions.spawnExplosion(
            new THREE.Vector3(t.mesh.position.x, ground + 1.5, t.mesh.position.z),
            { scale: 1.65, isWater: ground <= 0.2 }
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
