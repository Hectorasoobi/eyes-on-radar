// Ground Combat Targets for 16km Theaters:
// - CAS_GROUND (El Alamein): Moving column of 4 Enemy Tanks + 2 Mobile AA Vehicles along desert highway (z = -600)
// - DEPOT_RAID (Norwegian Fjord): Fortified valley complex with 2 Radar Stations + 3 Fuel Depots + 2 Flak 88 AA guns.

import * as THREE from 'three';
import { eventBus } from '../core/eventBus.js';
import { loadLobbyAsset } from '../lobby/LobbyAssets.js';
import { getTerrainHeight } from '../world/terrain.js';

export class GroundTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.flakTimer = 1.6;
  }

  async spawnArmoredColumn(mission) {
    this.clear();

    const startX = (mission?.targetPos?.x ?? -450) - 420;
    const roadZ = mission?.targetPos?.z ?? -600;
    const [tankTpl, truckTpl, flakTpl] = await Promise.all([
      loadLobbyAsset('tank_tiger', { targetHeight: 7.5 }),
      loadLobbyAsset('cargo_truck', { targetHeight: 7.2 }),
      loadLobbyAsset('flak88', { targetHeight: 8.5 }),
    ]);

    const convoySpecs = [
      { kind: 'tank', name: 'Lead Panzer IV', ox: 0, oz: -4, hp: 125, isBoss: true },
      { kind: 'flak', name: 'Mobile Flak #1', ox: 145, oz: 5, hp: 95, isBoss: false },
      { kind: 'tank', name: 'Medium Tank #2', ox: 290, oz: -3, hp: 120, isBoss: false },
      { kind: 'tank', name: 'Medium Tank #3', ox: 435, oz: 4, hp: 120, isBoss: false },
      { kind: 'flak', name: 'Mobile Flak #2', ox: 580, oz: -5, hp: 95, isBoss: false },
      { kind: 'truck', name: 'Supply Halftrack', ox: 725, oz: 2, hp: 85, isBoss: false },
    ];

    for (let i = 0; i < convoySpecs.length; i += 1) {
      const sp = convoySpecs[i];
      const tpl = sp.kind === 'tank' ? tankTpl : sp.kind === 'flak' ? flakTpl : truckTpl;
      const mesh = tpl.clone(true);
      const x = startX + sp.ox;
      const z = roadZ + sp.oz;
      const y = Math.max(0, getTerrainHeight(x, z));
      mesh.position.set(x, y, z);
      mesh.rotation.y = -Math.PI / 2; // Facing East (+X) down highway
      this.scene.add(mesh);

      this.targets.push({
        id: `cas_${i}`,
        name: sp.name,
        isAir: false,
        isWater: false,
        isGround: true,
        isAa: sp.kind === 'flak',
        isBoss: sp.isBoss,
        mesh,
        position: mesh.position,
        velocity: new THREE.Vector3(10.5, 0, 0),
        radius: 14,
        hp: sp.hp,
        maxHp: sp.hp,
        alive: true,
        moveSpeed: 10.5,
      });
    }

    this.flakTimer = 1.5;
    return this.targets;
  }

  async spawnDepotComplex(mission) {
    this.clear();

    const isDockyard = mission?.layout === 'dockyard';
    const cx = mission?.targetPos?.x ?? -4500;
    const cz = mission?.targetPos?.z ?? -2200;
    const [radarTpl, drumTpl, tentTpl, flakTpl] = await Promise.all([
      loadLobbyAsset('radar_dish', { targetHeight: 16 }),
      loadLobbyAsset('fuel_drum', { targetHeight: 9.5 }),
      loadLobbyAsset('command_tent', { targetHeight: 14 }),
      loadLobbyAsset('flak88', { targetHeight: 10 }),
    ]);

    const complexSpecs = isDockyard
      ? [
          { kind: 'radar', name: 'Dockyard Depot Alpha', ox: -85, oz: -55, hp: 145, isBoss: true },
          { kind: 'radar', name: 'Dockyard Depot Bravo', ox: 100, oz: 50, hp: 145, isBoss: true },
          { kind: 'fuel', name: 'Harbor Fuel Silo #1', ox: 0, oz: -105, hp: 110, isBoss: false },
          { kind: 'fuel', name: 'Harbor Fuel Silo #2', ox: 42, oz: 18, hp: 110, isBoss: false },
          { kind: 'fuel', name: 'Harbor Fuel Silo #3', ox: -68, oz: 82, hp: 110, isBoss: false },
          { kind: 'flak', name: 'Harbor Flak 88 #1', ox: -155, oz: 32, hp: 95, isBoss: false },
          { kind: 'flak', name: 'Harbor Flak 88 #2', ox: 155, oz: -65, hp: 95, isBoss: false },
        ]
      : [
          { kind: 'radar', name: 'Valley Radar Alpha', ox: -85, oz: -55, hp: 145, isBoss: true },
          { kind: 'radar', name: 'Valley Radar Bravo', ox: 100, oz: 50, hp: 145, isBoss: true },
          { kind: 'fuel', name: 'Fuel Depot North', ox: 0, oz: -105, hp: 110, isBoss: false },
          { kind: 'fuel', name: 'Fuel Depot Center', ox: 42, oz: 18, hp: 110, isBoss: false },
          { kind: 'fuel', name: 'Fuel Depot South', ox: -68, oz: 82, hp: 110, isBoss: false },
          { kind: 'flak', name: 'Flak 88 Battery #1', ox: -155, oz: 32, hp: 95, isBoss: false },
          { kind: 'flak', name: 'Flak 88 Battery #2', ox: 155, oz: -65, hp: 95, isBoss: false },
        ];

    for (let i = 0; i < complexSpecs.length; i += 1) {
      const sp = complexSpecs[i];
      let mesh;
      if (sp.kind === 'radar') {
        mesh = radarTpl.clone(true);
      } else if (sp.kind === 'flak') {
        mesh = flakTpl.clone(true);
      } else {
        mesh = new THREE.Group();
        const tent = tentTpl.clone(true);
        mesh.add(tent);
        for (const dx of [-5, 5]) {
          const d = drumTpl.clone(true);
          d.position.set(dx, 0, 7);
          mesh.add(d);
        }
      }

      const x = cx + sp.ox;
      const z = cz + sp.oz;
      const y = Math.max(0, getTerrainHeight(x, z));
      mesh.position.set(x, y, z);
      mesh.rotation.y = i * 0.7;
      this.scene.add(mesh);

      this.targets.push({
        id: `depot_${i}`,
        name: sp.name,
        isAir: false,
        isWater: false,
        isGround: true,
        isAa: sp.kind === 'flak',
        isRadar: sp.kind === 'radar',
        isBoss: sp.isBoss,
        mesh,
        position: mesh.position,
        velocity: new THREE.Vector3(),
        radius: 18,
        hp: sp.hp,
        maxHp: sp.hp,
        alive: true,
        moveSpeed: 0,
      });
    }

    this.flakTimer = 1.4;
    return this.targets;
  }

  damageTarget(target, amount) {
    if (!target.alive) return false;
    target.hp -= amount;
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      this.explosions.spawnExplosion(
        target.position.clone().add(new THREE.Vector3(0, 6, 0)),
        { scale: target.isBoss ? 2.6 : 1.9, isWater: false }
      );
      target.mesh.visible = false;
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

  update(dt, playerAircraft) {
    for (const t of this.targets) {
      if (!t.alive) continue;
      const hpFrac = t.hp / t.maxHp;
      if (t.moveSpeed > 0) {
        const spd = hpFrac <= 0.35 ? t.moveSpeed * 0.55 : t.moveSpeed;
        t.mesh.position.x += spd * dt;
        if (t.mesh.position.x > 4600) t.mesh.position.x = -2400;
        t.mesh.position.y = Math.max(0, getTerrainHeight(t.mesh.position.x, t.mesh.position.z));
        t.velocity.set(spd, 0, 0);
      } else if (t.isRadar) {
        t.mesh.rotation.y += dt * 1.1;
      }

      if (hpFrac <= 0.7) {
        t.smokeTimer = (t.smokeTimer || 0) - dt;
        if (t.smokeTimer <= 0) {
          const crit = hpFrac <= 0.35;
          t.smokeTimer = crit ? 0.14 : 0.28;
          this.explosions.spawnSmokePuff(
            t.mesh.position.clone().add(new THREE.Vector3(0, 6, 0)),
            {
              onFire: crit && Math.random() < 0.3,
              color: crit ? 0x2b2f36 : 0xdce6f0,
              scale: crit ? 1.2 : 0.78,
            }
          );
        }
      }
    }

    // Ambient anti-aircraft flak bursts near enemy AA / armor
    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 1.05 + Math.random() * 0.9;
        const shooter = this.targets.find(
          (t) => t.alive && t.isAa && t.position.distanceTo(playerAircraft.root.position) < 2100
        );
        if (shooter) {
          const pFwd = playerAircraft.getForward(new THREE.Vector3());
          const flakPos = playerAircraft.root.position
            .clone()
            .addScaledVector(pFwd, 70 + Math.random() * 90)
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 90,
                (Math.random() - 0.5) * 45,
                (Math.random() - 0.5) * 90
              )
            );
          flakPos.y = Math.max(getTerrainHeight(flakPos.x, flakPos.z) + 25, flakPos.y);
          this.explosions.spawnFlakBurst(flakPos);
          if (flakPos.distanceTo(playerAircraft.root.position) < 22) {
            playerAircraft.takeDamage(7, 'FLAK');
          }
        }
      }
    }
  }
}
