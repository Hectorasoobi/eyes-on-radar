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
    this.enemyTracers = [];
    this.enemyTracerGeo = new THREE.BoxGeometry(0.28, 0.28, 5.8);
    this.enemyTracerMat = new THREE.MeshBasicMaterial({ color: 0xff6b3d });
    this.flakTimer = 1.7;
    this.missionType = MISSION_TYPES.AIR_INTERCEPT;
    this.runwayBreached = false;
  }

  getNearestBomberDistance(pos) {
    if (!pos) return 99999;
    let best = 99999;
    for (const t of this.targets) {
      if (!t.alive || t.isFighter) continue;
      const d = t.position.distanceTo(pos);
      if (d < best) best = d;
    }
    return best;
  }

  async spawnSquadron(mission) {
    this.clear();
    this.missionType = mission.missionType || MISSION_TYPES.AIR_INTERCEPT;
    this.runwayBreached = false;

    const isDefense = this.missionType === MISSION_TYPES.AIRFIELD_DEFENSE;
    const cx = mission.targetPos?.x ?? 180;
    const cy = mission.targetAltM ?? 1650;
    const cz = mission.targetPos?.z ?? -900;
    const b17Liveries = [
      `${import.meta.env.BASE_URL}textures/liveries/b17_memphis.png`,
      `${import.meta.env.BASE_URL}textures/liveries/b17_398bg.png`,
    ];

    if (isDefense) {
      // 12 Enemy Aircraft: Two staggered 3-ship B-17 V-flights + 6 weaving Spitfire Mk II escorts
      const slots = [
        // Vanguard V-Flight
        { ox: 0, oy: 0, oz: 0, key: 'b17_fortress', name: 'Raider Lead #1', hp: 215, radius: 18, boss: true, fighter: false, liveryIdx: 0 },
        { ox: -165, oy: 22, oz: -160, key: 'b17_fortress', name: 'Raider Flight #2', hp: 205, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        { ox: 165, oy: -18, oz: -165, key: 'b17_fortress', name: 'Raider Flight #3', hp: 205, radius: 18, boss: false, fighter: false, liveryIdx: 0 },
        // Second Trailing V-Flight
        { ox: 40, oy: 75, oz: -420, key: 'b17_fortress', name: 'Raider Lead #4', hp: 210, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        { ox: -150, oy: 95, oz: -580, key: 'b17_fortress', name: 'Raider Flight #5', hp: 200, radius: 18, boss: false, fighter: false, liveryIdx: 0 },
        { ox: 190, oy: 65, oz: -590, key: 'b17_fortress', name: 'Raider Flight #6', hp: 200, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        // 6 Escort Fighters
        { ox: -340, oy: 120, oz: 80, key: 'spitfire_mk2', name: 'Escort Spitfire #1', hp: 155, radius: 11, boss: false, fighter: true },
        { ox: 340, oy: 110, oz: 70, key: 'spitfire_mk2', name: 'Escort Spitfire #2', hp: 155, radius: 11, boss: false, fighter: true },
        { ox: -420, oy: 165, oz: -260, key: 'spitfire_mk2', name: 'Escort Spitfire #3', hp: 155, radius: 11, boss: false, fighter: true },
        { ox: 420, oy: 150, oz: -280, key: 'spitfire_mk2', name: 'Escort Spitfire #4', hp: 155, radius: 11, boss: false, fighter: true },
        { ox: -220, oy: 195, oz: -680, key: 'spitfire_mk2', name: 'Escort Spitfire #5', hp: 160, radius: 11, boss: false, fighter: true },
        { ox: 220, oy: 185, oz: -700, key: 'spitfire_mk2', name: 'Escort Spitfire #6', hp: 160, radius: 11, boss: false, fighter: true },
      ];

      const meshes = await Promise.all(
        slots.map((sp) =>
          createHistoricalModel(sp.key, {
            inFlight: true,
            liveryUrl: !sp.fighter ? b17Liveries[sp.liveryIdx % b17Liveries.length] : null,
          })
        )
      );

      for (let i = 0; i < slots.length; i += 1) {
        const sp = slots[i];
        const mesh = meshes[i];
        mesh.position.set(cx + sp.ox, cy + sp.oy, cz + sp.oz);
        this.scene.add(mesh);

        this.targets.push({
          id: `attacker_${i}`,
          name: sp.name,
          isAir: true,
          isWater: false,
          isBoss: sp.boss,
          isFighter: sp.fighter,
          mesh,
          position: mesh.position,
          velocity: new THREE.Vector3(0, 0, sp.fighter ? 58 : 44),
          radius: sp.radius,
          hp: sp.hp,
          maxHp: sp.hp,
          alive: true,
          crashing: false,
          crashTimer: 0,
          smokeTimer: 0,
          contrailTimer: (i % 4) * 0.08,
          fireCooldown: 1.0 + i * 0.35,
          mode: sp.fighter ? 'fighter_sweep' : 'defense_inbound',
          cruiseSpeed: sp.fighter ? 64 : 46,
          yaw: Math.PI,
          pitch: 0,
          bank: 0,
          maxTurnRate: sp.fighter ? 0.44 : 0.22,
          baseAlt: cy + sp.oy,
          phase: i * 1.15,
        });
      }
    } else {
      // 15 Enemy Aircraft: Authentic 3x3 WWII Staggered Combat Box (9 B-17 Bombers) + 6 Escort Fighters
      const combatBoxSlots = [
        // Box 1: Lead Squadron V
        { ox: 0, oy: 0, oz: 0, angleOff: 0, radOff: 0, key: 'b17_fortress', name: 'B-17 Lead #1', hp: 310, radius: 18, boss: true, fighter: false, liveryIdx: 0 },
        { ox: -155, oy: 18, oz: -140, angleOff: -0.11, radOff: -120, key: 'b17_fortress', name: 'B-17 Wing #2', hp: 285, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        { ox: 155, oy: 18, oz: -140, angleOff: -0.11, radOff: 120, key: 'b17_fortress', name: 'B-17 Wing #3', hp: 285, radius: 18, boss: false, fighter: false, liveryIdx: 0 },
        // Box 2: High-Right Squadron V
        { ox: 260, oy: 120, oz: -320, angleOff: -0.26, radOff: 190, key: 'b17_fortress', name: 'B-17 High #4', hp: 290, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        { ox: 120, oy: 135, oz: -460, angleOff: -0.37, radOff: 70, key: 'b17_fortress', name: 'B-17 High #5', hp: 280, radius: 18, boss: false, fighter: false, liveryIdx: 0 },
        { ox: 400, oy: 110, oz: -460, angleOff: -0.37, radOff: 310, key: 'b17_fortress', name: 'B-17 High #6', hp: 280, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        // Box 3: Low-Left Squadron V
        { ox: -260, oy: -95, oz: -340, angleOff: -0.28, radOff: -190, key: 'b17_fortress', name: 'B-17 Low #7', hp: 290, radius: 18, boss: false, fighter: false, liveryIdx: 0 },
        { ox: -400, oy: -110, oz: -480, angleOff: -0.39, radOff: -310, key: 'b17_fortress', name: 'B-17 Low #8', hp: 280, radius: 18, boss: false, fighter: false, liveryIdx: 1 },
        { ox: -120, oy: -85, oz: -480, angleOff: -0.39, radOff: -70, key: 'b17_fortress', name: 'B-17 Low #9', hp: 280, radius: 18, boss: false, fighter: false, liveryIdx: 0 },
        // 6 High-Cover Spitfire Mk II Escorts
        { ox: -480, oy: 190, oz: 120, angleOff: 0.08, radOff: -340, key: 'spitfire_mk2', name: 'Escort Spitfire #1', hp: 165, radius: 11, boss: false, fighter: true },
        { ox: 480, oy: 185, oz: 110, angleOff: 0.08, radOff: 340, key: 'spitfire_mk2', name: 'Escort Spitfire #2', hp: 165, radius: 11, boss: false, fighter: true },
        { ox: -520, oy: 220, oz: -220, angleOff: -0.18, radOff: -380, key: 'spitfire_mk2', name: 'Escort Spitfire #3', hp: 170, radius: 11, boss: false, fighter: true },
        { ox: 520, oy: 215, oz: -220, angleOff: -0.18, radOff: 380, key: 'spitfire_mk2', name: 'Escort Spitfire #4', hp: 170, radius: 11, boss: false, fighter: true },
        { ox: -220, oy: 260, oz: -560, angleOff: -0.45, radOff: -160, key: 'spitfire_mk2', name: 'Escort Spitfire #5', hp: 175, radius: 11, boss: false, fighter: true },
        { ox: 220, oy: 255, oz: -560, angleOff: -0.45, radOff: 160, key: 'spitfire_mk2', name: 'Escort Spitfire #6', hp: 175, radius: 11, boss: false, fighter: true },
      ];

      const meshes = await Promise.all(
        combatBoxSlots.map((sp) =>
          createHistoricalModel(sp.key, {
            inFlight: true,
            liveryUrl: !sp.fighter ? b17Liveries[sp.liveryIdx % b17Liveries.length] : null,
          })
        )
      );

      for (let i = 0; i < combatBoxSlots.length; i += 1) {
        const sp = combatBoxSlots[i];
        const mesh = meshes[i];
        const angle = (mission.orbitAngle ?? 1.9) + sp.angleOff;
        const rx = Math.max(240, (mission.orbitRadiusX ?? 950) + sp.radOff);
        const rz = Math.max(240, (mission.orbitRadiusZ ?? 720) + sp.radOff * 0.72);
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
          contrailTimer: (i % 5) * 0.06,
          fireCooldown: 0.9 + i * 0.25,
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
    for (const tr of this.enemyTracers) {
      this.scene.remove(tr.mesh);
    }
    this.targets = [];
    this.enemyTracers = [];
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

        // Staggered bomber contrails
        if (!t.isFighter) {
          t.contrailTimer = (t.contrailTimer || 0) - dt;
          if (t.contrailTimer <= 0) {
            t.contrailTimer = 0.28;
            this.explosions.spawnSmokePuff(
              t.mesh.position.clone().add(new THREE.Vector3(0, -0.4, 0)),
              { onFire: false, color: 0xeef5ff, scale: 0.78 }
            );
          }
        }

        // Red/amber defensive & escort tracer fire toward player within 950m
        if (playerAircraft && playerAircraft.alive && this.enemyTracers.length < 44) {
          t.fireCooldown = (t.fireCooldown ?? 1.2) - dt;
          if (t.fireCooldown <= 0) {
            const distP = t.mesh.position.distanceTo(playerAircraft.root.position);
            if (distP < 950) {
              t.fireCooldown = t.isFighter ? 0.55 + Math.random() * 0.45 : 0.75 + Math.random() * 0.65;
              const aimErr = (t.isFighter ? 22 : 34);
              const aimTarget = playerAircraft.root.position
                .clone()
                .add(
                  new THREE.Vector3(
                    (Math.random() - 0.5) * aimErr,
                    (Math.random() - 0.5) * aimErr * 0.6,
                    (Math.random() - 0.5) * aimErr
                  )
                );
              const dir = aimTarget.sub(t.mesh.position).normalize();
              const trMesh = new THREE.Mesh(this.enemyTracerGeo, this.enemyTracerMat);
              trMesh.position.copy(t.mesh.position);
              trMesh.lookAt(t.mesh.position.clone().add(dir));
              this.scene.add(trMesh);
              this.enemyTracers.push({
                mesh: trMesh,
                vel: dir.multiplyScalar(255),
                life: 1.4,
              });
              eventBus.emit('enemy:gunFired', { distance: distP, isBomber: !t.isFighter });
            } else {
              t.fireCooldown = 0.8;
            }
          }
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

    for (let i = this.enemyTracers.length - 1; i >= 0; i -= 1) {
      const tr = this.enemyTracers[i];
      tr.life -= dt;
      tr.mesh.position.addScaledVector(tr.vel, dt);
      if (playerAircraft && playerAircraft.alive && tr.mesh.position.distanceTo(playerAircraft.root.position) < 9.5) {
        playerAircraft.takeDamage(2.5, 'DEFENSIVE_FIRE');
        this.scene.remove(tr.mesh);
        this.enemyTracers.splice(i, 1);
        continue;
      }
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.enemyTracers.splice(i, 1);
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
