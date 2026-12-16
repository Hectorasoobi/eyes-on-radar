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
        [-220, 35, -240],
        [220, -25, -260],
        [0, 65, -520],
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
          isFighter: false,
          mesh,
          position: mesh.position,
          velocity: new THREE.Vector3(0, 0, 44),
          radius: 16,
          hp: 210,
          maxHp: 210,
          alive: true,
          crashing: false,
          crashTimer: 0,
          smokeTimer: 0,
          mode: 'defense_inbound',
          cruiseSpeed: 46,
          yaw: Math.PI,
          pitch: 0,
          bank: 0,
          maxTurnRate: 0.22,
          phase: i * 1.3,
        });
      }
    } else {
      const bomberSlots = [
        { ox: 0, oy: 0, oz: 0, key: 'ww2_bomber', name: 'Heavy Bomber #1', hp: 320, radius: 17, boss: true, fighter: false },
        { ox: -240, oy: 40, oz: 220, key: 'ww2_bomber', name: 'Heavy Bomber #2', hp: 290, radius: 17, boss: false, fighter: false },
        { ox: 240, oy: -35, oz: 240, key: 'ww2_bomber', name: 'Heavy Bomber #3', hp: 290, radius: 17, boss: false, fighter: false },
        { ox: -420, oy: 110, oz: -180, key: 'bf109_g14', name: 'Escort Fighter #1', hp: 185, radius: 11, boss: false, fighter: true },
        { ox: 420, oy: 95, oz: -220, key: 'fw190_a8', name: 'Escort Fighter #2', hp: 195, radius: 11, boss: false, fighter: true },
      ];

      for (let i = 0; i < bomberSlots.length; i += 1) {
        const sp = bomberSlots[i];
        const mesh = await createHistoricalModel(sp.key, { inFlight: true });
        const angle = (mission.orbitAngle ?? 1.9) - i * 0.24;
        const rx = (mission.orbitRadiusX ?? 950) + Math.abs(sp.ox) * 0.6;
        const rz = (mission.orbitRadiusZ ?? 720) + Math.abs(sp.oz) * 0.5;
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
          isFighter: sp.fighter,
          mesh,
          position: mesh.position,
          velocity: new THREE.Vector3(0, 0, -52),
          radius: sp.radius,
          hp: sp.hp,
          maxHp: sp.hp,
          alive: true,
          crashing: false,
          crashTimer: 0,
          smokeTimer: 0,
          mode: sp.fighter ? 'fighter_sweep' : 'orbit',
          cruiseSpeed: sp.fighter ? 68 : 48,
          yaw: angle + Math.PI / 2,
          pitch: 0,
          bank: 0,
          maxTurnRate: sp.fighter ? 0.44 : 0.19,
          cx,
          cz,
          rx,
          rz,
          orbitAngle: angle,
          baseAlt: y,
          orbitSpeed: -0.042,
          altPhase: i * 1.2,
          phase: i * 1.4,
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
      target.spinDir = Math.random() < 0.5 ? 1 : -1;
      // Initial critical hit fireball; full impact explosion happens when spiral dive hits ground/water
      this.explosions.spawnSmokePuff(target.position.clone(), { onFire: true, scale: 1.9 });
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
    const afTarget = new THREE.Vector3(WORLD.runwayPos.x, 280, WORLD.runwayPos.z);

    for (const t of this.targets) {
      if (t.alive) {
        const prev = t.mesh.position.clone();
        const hpFrac = t.hp / t.maxHp;
        const critDamaged = hpFrac <= 0.35;
        const lightDamaged = hpFrac <= 0.7 && !critDamaged;
        const speedMult = critDamaged ? 0.72 : 1.0;
        const turnMult = critDamaged ? 0.62 : 1.0;

        // Multi-stage damage smoke trails (70% vapor/oil, 35% thick dark engine smoke)
        if (critDamaged || lightDamaged) {
          t.smokeTimer = (t.smokeTimer || 0) - dt;
          if (t.smokeTimer <= 0) {
            t.smokeTimer = critDamaged ? 0.08 : 0.16;
            this.explosions.spawnSmokePuff(t.mesh.position.clone(), {
              onFire: false,
              color: critDamaged ? 0x2b2f36 : 0xdce6f0,
              scale: critDamaged ? 1.25 : 0.72,
            });
          }
        }

        // Compute desired waypoint + capped turn rate steering (no UFO 180 flips)
        let goalX = t.mesh.position.x;
        let goalY = t.baseAlt || 420;
        let goalZ = t.mesh.position.z;

        if (t.mode === 'defense_inbound') {
          const distToAf = Math.hypot(afTarget.x - t.mesh.position.x, afTarget.z - t.mesh.position.z);
          if (distToAf < 260) {
            this.runwayBreached = true;
            // Wide banking turn away for another pass
            goalX = t.mesh.position.x + Math.sin(t.phase) * 1400;
            goalZ = t.mesh.position.z - 2200;
            goalY = 480;
          } else {
            goalX = afTarget.x + Math.sin(elapsed * 0.25 + t.phase) * 180;
            goalZ = afTarget.z;
            goalY = 300 + Math.sin(elapsed * 0.5 + t.phase) * 35;
          }
        } else if (t.mode === 'fighter_sweep' && playerAircraft && playerAircraft.alive) {
          // Escort fighters fly wide banking sweeps & attack passes toward player
          const pPos = playerAircraft.root.position;
          const distP = t.mesh.position.distanceTo(pPos);
          if (distP > 1100 || distP < 360) {
            // Swing wide around combat box before turning back in
            const sweepAngle = elapsed * 0.18 + t.phase;
            goalX = pPos.x + Math.cos(sweepAngle) * 850;
            goalZ = pPos.z + Math.sin(sweepAngle) * 850;
            goalY = Math.max(t.baseAlt, pPos.y + 160);
          } else {
            goalX = pPos.x;
            goalZ = pPos.z;
            goalY = pPos.y + 45;
          }
        } else {
          t.orbitAngle += t.orbitSpeed * speedMult * dt;
          goalX = t.cx + Math.cos(t.orbitAngle) * t.rx;
          goalZ = t.cz + Math.sin(t.orbitAngle) * t.rz;
          goalY = t.baseAlt + Math.sin(elapsed * 0.45 + t.altPhase) * 28.0;
        }

        // Terrain avoidance lookahead (never fly through mountains/islands)
        const fwdX = -Math.sin(t.yaw);
        const fwdZ = -Math.cos(t.yaw);
        const groundHere = Math.max(0, getTerrainHeight(t.mesh.position.x, t.mesh.position.z));
        const groundAhead = Math.max(
          0,
          getTerrainHeight(t.mesh.position.x + fwdX * 180, t.mesh.position.z + fwdZ * 180)
        );
        const minSafeAlt = Math.max(groundHere, groundAhead) + 175;
        goalY = Math.max(minSafeAlt, goalY);

        const desiredYaw = Math.atan2(-(goalX - t.mesh.position.x), -(goalZ - t.mesh.position.z));
        let yawDiff = desiredYaw - t.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        const maxYawStep = (t.maxTurnRate || 0.25) * turnMult * dt;
        const yawStep = THREE.MathUtils.clamp(yawDiff, -maxYawStep, maxYawStep);
        t.yaw += yawStep;

        const desiredBank = THREE.MathUtils.clamp(-yawDiff * 1.2, -0.78, 0.78);
        t.bank = THREE.MathUtils.lerp(t.bank || 0, desiredBank, Math.min(1, dt * 3.0));

        const dy = goalY - t.mesh.position.y;
        const flatD = Math.max(60, Math.hypot(goalX - t.mesh.position.x, goalZ - t.mesh.position.z));
        const desiredPitch = THREE.MathUtils.clamp(Math.atan2(dy, flatD), -0.32, 0.42);
        t.pitch = THREE.MathUtils.lerp(t.pitch || 0, desiredPitch, Math.min(1, dt * 2.4));

        const spd = (t.cruiseSpeed || 48) * speedMult;
        const cosP = Math.cos(t.pitch);
        t.mesh.position.x += -Math.sin(t.yaw) * cosP * spd * dt;
        t.mesh.position.y += Math.sin(t.pitch) * spd * dt;
        t.mesh.position.z += -Math.cos(t.yaw) * cosP * spd * dt;

        // Hard terrain floor clamp
        const floorY = Math.max(0, getTerrainHeight(t.mesh.position.x, t.mesh.position.z)) + 135;
        if (t.mesh.position.y < floorY) {
          t.mesh.position.y = THREE.MathUtils.lerp(t.mesh.position.y, floorY, Math.min(1, dt * 4));
        }

        if (dt > 0.0001) {
          t.velocity.copy(t.mesh.position).sub(prev).divideScalar(dt);
        }

        t.mesh.rotation.order = 'YXZ';
        t.mesh.rotation.y = t.yaw;
        t.mesh.rotation.z = t.bank;
        t.mesh.rotation.x = t.pitch;

        if (t.mesh.userData.propeller) {
          t.mesh.userData.propeller.rotation.z += dt * 30;
        }
      } else if (t.crashing) {
        t.crashTimer += dt;
        const spin = t.spinDir || 1;
        t.yaw += spin * 1.15 * dt;
        t.velocity.x = THREE.MathUtils.lerp(t.velocity.x, -Math.sin(t.yaw) * 44, dt * 1.5);
        t.velocity.z = THREE.MathUtils.lerp(t.velocity.z, -Math.cos(t.yaw) * 44, dt * 1.5);
        t.velocity.y -= 24 * dt;

        t.mesh.position.addScaledVector(t.velocity, dt);
        t.mesh.rotation.order = 'YXZ';
        t.mesh.rotation.y = t.yaw;
        t.mesh.rotation.z += spin * dt * 4.8;
        t.mesh.rotation.x = THREE.MathUtils.lerp(t.mesh.rotation.x, -0.85, dt * 1.8);

        t.smokeTimer = (t.smokeTimer || 0) - dt;
        if (t.smokeTimer <= 0) {
          t.smokeTimer = 0.065;
          this.explosions.spawnSmokePuff(t.mesh.position.clone(), { onFire: true, scale: 1.3 });
          this.explosions.spawnSmokePuff(t.mesh.position.clone(), {
            onFire: false,
            color: 0x22252a,
            scale: 1.45,
          });
        }

        const ground = Math.max(0, getTerrainHeight(t.mesh.position.x, t.mesh.position.z));
        if (t.mesh.position.y <= ground + 2.0 || t.crashTimer > 6.5) {
          t.crashing = false;
          t.mesh.visible = false;
          this.explosions.spawnExplosion(
            new THREE.Vector3(t.mesh.position.x, ground + 2.0, t.mesh.position.z),
            { scale: 2.3, isWater: ground <= 0.2 }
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
