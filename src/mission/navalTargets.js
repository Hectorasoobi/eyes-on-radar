// Historical WWII Naval Convoy using real CC0 .glb Battleship + Escort Aircraft Carrier
// with trailing ocean wakes and atmospheric anti-aircraft flak bursts.

import * as THREE from 'three';
import { createHistoricalModel } from '../core/assets.js';
import { eventBus } from '../core/eventBus.js';

export class NavalTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.flakTimer = 1.5;
  }

  async spawnFleet(contact) {
    this.clear();

    const specs = [
      { key: 'ww2_battleship', name: 'Battleship Yamato-Class', hp: 220, radius: 24, isBoss: true, speed: 0.022, dr: 0, da: 0 },
      { key: 'ww2_carrier', name: 'Escort Carrier', hp: 150, radius: 22, isBoss: false, speed: 0.022, dr: 42, da: -0.22 },
    ];

    const centerAngle = Math.atan2(contact.worldZ, contact.worldX);
    const baseRadius = Math.max(220, Math.min(400, contact.dist));

    for (let i = 0; i < specs.length; i += 1) {
      const sp = specs[i];
      const model = await createHistoricalModel(sp.key, { inFlight: false });

      // Add subtle trailing ocean wake ribbon behind the ship
      const wake = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 44),
        new THREE.MeshBasicMaterial({
          color: 0xdbeeff,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      wake.rotation.x = -Math.PI / 2;
      wake.position.set(0, 0.35, 48);
      model.add(wake);

      const angle = centerAngle + sp.da;
      const r = baseRadius + sp.dr;
      model.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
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
        orbitAngle: angle,
        orbitRadius: r,
        orbitSpeed: sp.speed,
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
      this.explosions.spawnExplosion(target.position.clone().add(new THREE.Vector3(0, 4, 0)), {
        scale: target.isBoss ? 2.5 : 1.9,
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

        t.orbitAngle += t.orbitSpeed * dt;
        const nx = Math.cos(t.orbitAngle) * t.orbitRadius;
        const nz = Math.sin(t.orbitAngle) * t.orbitRadius;
        t.mesh.position.set(nx, Math.sin(elapsed * 1.2 + t.orbitAngle * 3) * 0.3, nz);

        if (dt > 0.0001) {
          t.velocity.set((nx - prevX) / dt, 0, (nz - prevZ) / dt);
        }

        const heading = Math.atan2(-t.velocity.x, -t.velocity.z);
        t.mesh.rotation.y = heading;
      } else if (t.sinkingAge < 5.0) {
        t.sinkingAge += dt;
        t.mesh.position.y -= dt * 2.1;
        t.mesh.rotation.z += dt * 0.22;
        if (t.sinkingAge >= 5.0) t.mesh.visible = false;
      }
    }

    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 0.9 + Math.random() * 0.9;
        const shooter = this.targets.find(
          (t) => t.alive && t.position.distanceTo(playerAircraft.root.position) < 350
        );
        if (shooter) {
          const pFwd = playerAircraft.getForward(new THREE.Vector3());
          const flakPos = playerAircraft.root.position
            .clone()
            .addScaledVector(pFwd, 28 + Math.random() * 34)
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 44,
                (Math.random() - 0.5) * 24,
                (Math.random() - 0.5) * 44
              )
            );
          flakPos.y = Math.max(12, flakPos.y);
          this.explosions.spawnFlakBurst(flakPos);

          if (flakPos.distanceTo(playerAircraft.root.position) < 15) {
            playerAircraft.takeDamage(8, 'FLAK');
          }
        }
      }
    }
  }
}
