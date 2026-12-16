// 16km Pacific Shipping Lane Naval Convoy:
// 2 Cargo Transports + 1 Heavy Battleship + 1 Escort Carrier with wakes & ambient AA flak bursts.

import * as THREE from 'three';
import { createHistoricalModel } from '../core/assets.js';
import { getTerrainHeight } from '../world/terrain.js';
import { eventBus } from '../core/eventBus.js';

export class NavalTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.flakTimer = 1.5;
  }

  async spawnFleet(mission) {
    this.clear();

    const cx = mission.targetPos?.x ?? 650;
    const cz = mission.targetPos?.z ?? -200;

    const specs = [
      { key: 'ww2_battleship', name: 'Lead Battleship', hp: 280, radius: 28, isBoss: true, ox: 0, oz: 0, phase: 0 },
      { key: 'ww2_carrier', name: 'Escort Carrier', hp: 210, radius: 26, isBoss: false, ox: 340, oz: -260, phase: 0.25 },
      { key: 'ww2_carrier', name: 'Cargo Ship #1', hp: 145, radius: 22, isBoss: false, ox: -340, oz: 220, phase: 0.55, cargoScale: 0.72 },
      { key: 'ww2_battleship', name: 'Cargo Ship #2', hp: 145, radius: 22, isBoss: false, ox: -150, oz: -380, phase: 0.8, cargoScale: 0.68 },
    ];

    for (let i = 0; i < specs.length; i += 1) {
      const sp = specs[i];
      const model = await createHistoricalModel(sp.key, { inFlight: false });
      if (sp.cargoScale) {
        model.scale.multiplyScalar(sp.cargoScale);
      }

      const wake = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 65),
        new THREE.MeshBasicMaterial({
          color: 0xdbeeff,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      wake.rotation.x = -Math.PI / 2;
      wake.position.set(0, 0.35, 55);
      model.add(wake);

      const startX = cx + sp.ox;
      const startZ = cz + sp.oz;
      model.position.set(startX, 0, startZ);
      this.scene.add(model);

      this.targets.push({
        id: `ship_${i}`,
        name: sp.name,
        isAir: false,
        isWater: true,
        isBoss: sp.isBoss,
        mesh: model,
        position: model.position,
        velocity: new THREE.Vector3(),
        radius: sp.radius,
        hp: sp.hp,
        maxHp: sp.hp,
        alive: true,
        sinkingAge: 0,
        patrolCenterX: cx + sp.ox,
        patrolCenterZ: cz + sp.oz,
        patrolAngle: sp.phase,
      });
    }

    this.flakTimer = 1.5;
    return this.targets;
  }

  damageTarget(target, amount) {
    if (!target.alive) return false;
    target.hp -= amount;
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      this.explosions.spawnExplosion(target.position.clone().add(new THREE.Vector3(0, 6, 0)), {
        scale: target.isBoss ? 2.8 : 2.1,
        isWater: true,
      });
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
        const prevX = t.mesh.position.x;
        const prevZ = t.mesh.position.z;

        t.patrolAngle += 0.018 * dt;
        let nx = t.patrolCenterX + Math.cos(t.patrolAngle) * 320;
        const nz = t.patrolCenterZ + Math.sin(t.patrolAngle) * 440;

        if (getTerrainHeight(nx, nz) > -2) {
          nx = t.patrolCenterX;
        }

        t.mesh.position.set(nx, Math.sin(elapsed * 1.1 + t.patrolAngle * 3) * 0.35, nz);

        if (dt > 0.0001) {
          t.velocity.set((nx - prevX) / dt, 0, (nz - prevZ) / dt);
        }

        const heading = Math.atan2(-t.velocity.x, -t.velocity.z);
        t.mesh.rotation.y = heading;

        const hpFrac = t.hp / t.maxHp;
        if (hpFrac <= 0.7) {
          t.smokeTimer = (t.smokeTimer || 0) - dt;
          if (t.smokeTimer <= 0) {
            const crit = hpFrac <= 0.35;
            t.smokeTimer = crit ? 0.14 : 0.28;
            this.explosions.spawnSmokePuff(
              t.mesh.position.clone().add(new THREE.Vector3(0, 10, 0)),
              {
                onFire: crit && Math.random() < 0.35,
                color: crit ? 0x2b2f36 : 0xdce6f0,
                scale: crit ? 1.5 : 0.95,
              }
            );
          }
        }
      } else if (t.sinkingAge < 5.0) {
        t.sinkingAge += dt;
        t.mesh.position.y -= dt * 2.2;
        t.mesh.rotation.z += dt * 0.22;
        if (t.sinkingAge >= 5.0) t.mesh.visible = false;
      }
    }

    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 1.0 + Math.random() * 0.9;
        const shooter = this.targets.find(
          (t) => t.alive && t.position.distanceTo(playerAircraft.root.position) < 2200
        );
        if (shooter) {
          const pFwd = playerAircraft.getForward(new THREE.Vector3());
          const flakPos = playerAircraft.root.position
            .clone()
            .addScaledVector(pFwd, 70 + Math.random() * 100)
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 95,
                (Math.random() - 0.5) * 48,
                (Math.random() - 0.5) * 95
              )
            );
          flakPos.y = Math.max(24, flakPos.y);
          this.explosions.spawnFlakBurst(flakPos);

          if (flakPos.distanceTo(playerAircraft.root.position) < 20) {
            playerAircraft.takeDamage(7, 'FLAK');
          }
        }
      }
    }
  }
}
