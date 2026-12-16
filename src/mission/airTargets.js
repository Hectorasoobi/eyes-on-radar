// 16km Theater Air Targets:
// - AIR_INTERCEPT: High-altitude bomber formation + fighter escorts (1,500m-2,200m over Fjord)
// - AIRFIELD_DEFENSE: Incoming attacker wave approaching friendly runway (Pacific Atoll Scramble).

import * as THREE from 'three';
import { MISSION_TYPES, WORLD } from '../config.js';
import { createHistoricalModel } from '../core/assets.js';
import { getTerrainHeight } from '../world/terrain.js';
import { eventBus } from '../core/eventBus.js';

export class AirTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.flakTimer = 1.7;
    this.missionType = MISSION_TYPES.AIR_INTERCEPT;
    this.runwayBreached = false;
  }

  async spawnSquadron(mission) {
    this.clear();
    this.missionType = mission.missionType || MISSION_TYPES.AIR_INTERCEPT;
    this.runwayBreached = false;

    const isDefense = this.missionType === MISSION_TYPES.AIRFIELD_DEFENSE;
    const cx = mission.targetPos?.x ?? 180;
    const cy = mission.targetAltM ?? 1650;
    const cz = mission.targetPos?.z ?? -900;

    if (isDefense) {
      const attackerSlots = [
        [0, 0, 0],
        [-110, 22, -90],
        [110, -18, -90],
        [0, 35, -190],
      ];
      for (let i = 0; i < attackerSlots.length; i += 1) {
        const slot = attackerSlots[i];
        const mesh = await createHistoricalModel('ww2_bomber', { inFlight: true });
        const x = cx + slot[0];
        const y = cy + slot[1];
        const z = cz + slot[2];
        mesh.position.set(x, y, z);
        this.scene.add(mesh);

        this.targets.push({
          id: `attacker_${i}`,
          name: `Raid Bomber #${i + 1}`,
          isAir: true,
          isWater: false,
          isBoss: i === 0,
          mesh,
          position: mesh.position,
          velocity: new THREE.Vector3(0, 0, 38),
          radius: 16,
          hp: 75,
          maxHp: 75,
          alive: true,
          crashing: false,
          crashTimer: 0,
          mode: 'defense_inbound',
          cruiseSpeed: 38,
          phase: i * 1.1,
        });
      }
    } else {
      const bomberSlots = [
        { ox: 0, oy: 0, oz: 0, key: 'ww2_bomber', name: 'Heavy Bomber #1', hp: 105, radius: 17, boss: true },
        { ox: -120, oy: 24, oz: 110, key: 'ww2_bomber', name: 'Heavy Bomber #2', hp: 95, radius: 17, boss: false },
        { ox: 120, oy: -20, oz: 110, key: 'ww2_bomber', name: 'Heavy Bomber #3', hp: 95, radius: 17, boss: false },
        { ox: -210, oy: 65, oz: -60, key: 'bf109_g14', name: 'Escort Fighter #1', hp: 60, radius: 11, boss: false },
        { ox: 210, oy: 55, oz: -60, key: 'fw190_a8', name: 'Escort Fighter #2', hp: 65, radius: 11, boss: false },
      ];

      for (let i = 0; i < bomberSlots.length; i += 1) {
        const sp = bomberSlots[i];
        const mesh = await createHistoricalModel(sp.key, { inFlight: true });
        const angle = (mission.orbitAngle ?? 1.9) - i * 0.14;
        const rx = (mission.orbitRadiusX ?? 780) + sp.ox;
        const rz = (mission.orbitRadiusZ ?? 560) + sp.oz * 0.5;
        const x = cx + Math.cos(angle) * rx;
        const z = cz + Math.sin(angle) * rz;
        const y = cy + sp.oy;
        mesh.position.set(x, y, z);
        this.scene.add(mesh);

        this.targets.push({
          id: `air_${i}`,
          name: sp.name,
          isAir: true,
          isWater: false,
          isBoss: sp.boss,
          mesh,
          position: mesh.position,
          velocity: new THREE.Vector3(),
          radius: sp.radius,
          hp: sp.hp,
          maxHp: sp.hp,
          alive: true,
          crashing: false,
          crashTimer: 0,
          mode: 'orbit',
          cx,
          cz,
          rx,
          rz,
          orbitAngle: angle,
          baseAlt: y,
          orbitSpeed: -0.045,
          altPhase: i * 1.2,
        });
      }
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
      this.explosions.spawnExplosion(target.position.clone(), { scale: 1.8, isWater: false });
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
    this.runwayBreached = false;
  }

  getAliveCount() {
    return this.targets.filter((t) => t.alive).length;
  }

  update(dt, elapsed, playerAircraft) {
    const afTarget = new THREE.Vector3(WORLD.runwayPos.x, 260, WORLD.runwayPos.z);

    for (const t of this.targets) {
      if (t.alive) {
        const prev = t.mesh.position.clone();

        if (t.mode === 'defense_inbound') {
          // Fly steady inbound sweep toward friendly runway, then orbit wide over island
          const toAf = afTarget.clone().sub(t.mesh.position);
          const flatDist = Math.hypot(toAf.x, toAf.z);
          if (flatDist < 220) {
            this.runwayBreached = true;
            // Swing wide for another bombing pass
            t.mesh.position.z -= 2600;
            t.mesh.position.x = (Math.random() - 0.5) * 600;
          } else {
            toAf.normalize();
            t.mesh.position.addScaledVector(toAf, t.cruiseSpeed * dt);
            t.mesh.position.y += Math.sin(elapsed * 0.8 + t.phase) * 0.35;
          }
        } else {
          t.orbitAngle += t.orbitSpeed * dt;
          const nx = t.cx + Math.cos(t.orbitAngle) * t.rx;
          const nz = t.cz + Math.sin(t.orbitAngle) * t.rz;
          const ground = Math.max(0, getTerrainHeight(nx, nz));
          const ny = Math.max(ground + 180, t.baseAlt + Math.sin(elapsed * 0.5 + t.altPhase) * 14.0);
          t.mesh.position.set(nx, ny, nz);
        }

        if (dt > 0.0001) {
          t.velocity.copy(t.mesh.position).sub(prev).divideScalar(dt);
        }

        const heading = Math.atan2(-t.velocity.x, -t.velocity.z);
        t.mesh.rotation.order = 'YXZ';
        t.mesh.rotation.y = heading;
        t.mesh.rotation.z = t.mode === 'orbit' ? 0.16 : 0;
        t.mesh.rotation.x = THREE.MathUtils.clamp(t.velocity.y * 0.012, -0.15, 0.15);

        if (t.mesh.userData.propeller) {
          t.mesh.userData.propeller.rotation.z += dt * 30;
        }
      } else if (t.crashing) {
        t.crashTimer += dt;
        t.velocity.y -= 18 * dt;
        t.mesh.position.addScaledVector(t.velocity, dt);
        t.mesh.rotation.z += dt * 4.2;
        t.mesh.rotation.x -= dt * 0.65;

        if (Math.random() < dt * 7) {
          this.explosions.spawnFlakBurst(t.mesh.position.clone());
        }

        const ground = Math.max(0, getTerrainHeight(t.mesh.position.x, t.mesh.position.z));
        if (t.mesh.position.y <= ground + 2.0 || t.crashTimer > 4.2) {
          t.crashing = false;
          t.mesh.visible = false;
          this.explosions.spawnExplosion(
            new THREE.Vector3(t.mesh.position.x, ground + 2.0, t.mesh.position.z),
            { scale: 2.0, isWater: ground <= 0.2 }
          );
        }
      }
    }

    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 1.2 + Math.random() * 0.9;
        const nearby = this.targets.find(
          (t) => t.alive && t.position.distanceTo(playerAircraft.root.position) < 850
        );
        if (nearby) {
          const burstPos = playerAircraft.root.position
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 65,
                (Math.random() - 0.5) * 35,
                (Math.random() - 0.5) * 65
              )
            );
          this.explosions.spawnFlakBurst(burstPos);
          if (burstPos.distanceTo(playerAircraft.root.position) < 18) {
            playerAircraft.takeDamage(5, 'DEFENSIVE_FIRE');
          }
        }
      }
    }
  }
}
