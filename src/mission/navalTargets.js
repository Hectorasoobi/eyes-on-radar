// 1940s Naval Fleet Targets (Destroyers & Elite Heavy Cruiser) moving on coastal arcs
// with white wake ribbons, rotating turrets, and cinematic anti-aircraft flak bursts.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { eventBus } from '../core/eventBus.js';

function createShipMesh({ isCruiser = false } = {}) {
  const group = new THREE.Group();
  const s = isCruiser ? 1.55 : 1.0;

  const hullMat = new THREE.MeshStandardMaterial({
    color: isCruiser ? 0x3b444e : 0x4c5864,
    roughness: 0.72,
    metalness: 0.28,
    flatShading: true,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x6f614d,
    roughness: 0.88,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isCruiser ? COLORS.hex.amberGold : COLORS.hex.dangerRed,
    emissive: isCruiser ? COLORS.hex.sunsetCoral : COLORS.hex.dangerRed,
    emissiveIntensity: 0.35,
    flatShading: true,
  });

  // Tapered warship hull facing -Z
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6 * s, 3.0 * s, 26 * s), hullMat);
  hull.position.y = 1.2 * s;
  group.add(hull);

  // Pointed bow
  const bow = new THREE.Mesh(new THREE.ConeGeometry(3.6 * s, 8.5 * s, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.position.set(0, 1.3 * s, -16.5 * s);
  group.add(bow);

  // Wooden deck strip
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8 * s, 0.25 * s, 23 * s), deckMat);
  deck.position.y = 2.75 * s;
  group.add(deck);

  // Stepped bridge & smokestacks
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.6 * s, 4.0 * s, 6.2 * s), hullMat);
  bridge.position.set(0, 4.6 * s, -2.5 * s);
  group.add(bridge);

  const funnel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95 * s, 1.15 * s, 4.8 * s, 6), hullMat);
  funnel1.position.set(0, 4.9 * s, 3.8 * s);
  group.add(funnel1);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 6.5 * s, 5), accentMat);
  mast.position.set(0, 7.6 * s, -2.5 * s);
  group.add(mast);

  // Fore & Aft gun turrets
  const turretFore = new THREE.Mesh(new THREE.BoxGeometry(2.2 * s, 1.4 * s, 2.8 * s), hullMat);
  turretFore.position.set(0, 3.4 * s, -9.8 * s);
  group.add(turretFore);

  const turretAft = turretFore.clone();
  turretAft.position.z = 9.4 * s;
  group.add(turretAft);

  // Glowing target identification beacon on bridge (high visibility at sunset!)
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.1 * s, 0), accentMat);
  beacon.position.set(0, 11.2 * s, -2.5 * s);
  group.add(beacon);

  // Trailing white wake ribbon on ocean surface
  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5 * s, 24 * s),
    new THREE.MeshBasicMaterial({
      color: 0xdbeeff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.35, 22 * s);
  group.add(wake);

  group.userData.beacon = beacon;
  return group;
}

export class NavalTargetManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.targets = [];
    this.flakTimer = 1.6;
  }

  spawnFleet(contact) {
    this.clear();

    const count = contact.unitCount || 3;
    const centerAngle = Math.atan2(contact.worldZ, contact.worldX);
    const orbitRadius = Math.max(210, Math.min(430, contact.dist));

    for (let i = 0; i < count; i += 1) {
      const isCruiser = Boolean(contact.hasCruiser && i === 0);
      const mesh = createShipMesh({ isCruiser });

      // Arrange ships in staggered naval convoy column
      const angleOffset = (i - (count - 1) / 2) * 0.16;
      const radialOffset = (i % 2 === 0 ? -1 : 1) * (i === 0 ? 0 : 28);
      const r = orbitRadius + radialOffset;
      const angle = centerAngle + angleOffset;

      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);

      this.targets.push({
        id: `ship_${i}`,
        name: isCruiser ? 'Zırhlı Kruvazör' : `Muhrip #${i + 1}`,
        isAir: false,
        isWater: true,
        isBoss: isCruiser,
        mesh,
        position: mesh.position,
        velocity: new THREE.Vector3(),
        radius: isCruiser ? 22 : 16,
        hp: isCruiser ? 220 : 90,
        maxHp: isCruiser ? 220 : 90,
        alive: true,
        sinkingAge: 0,
        orbitAngle: angle,
        orbitRadius: r,
        orbitSpeed: isCruiser ? 0.022 : 0.028,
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
      this.explosions.spawnExplosion(target.position.clone().add(new THREE.Vector3(0, 3, 0)), {
        scale: target.isBoss ? 2.4 : 1.55,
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
        t.mesh.position.set(nx, Math.sin(elapsed * 1.4 + t.orbitAngle * 3) * 0.35, nz);

        if (dt > 0.0001) {
          t.velocity.set((nx - prevX) / dt, 0, (nz - prevZ) / dt);
        }

        // Face forward along velocity (-Z is bow)
        const heading = Math.atan2(-t.velocity.x, -t.velocity.z);
        t.mesh.rotation.y = heading;

        if (t.mesh.userData.beacon) {
          t.mesh.userData.beacon.rotation.y += dt * 2.6;
        }
      } else if (t.sinkingAge < 4.5) {
        // Dramatic sinking roll into the sea
        t.sinkingAge += dt;
        t.mesh.position.y -= dt * 2.4;
        t.mesh.rotation.z += dt * 0.25;
        t.mesh.rotation.x += dt * 0.1;
        if (t.sinkingAge >= 4.5) {
          t.mesh.visible = false;
        }
      }
    }

    // Visual 1940s Anti-Aircraft Flak Bursts around the player
    if (playerAircraft && playerAircraft.alive && this.getAliveCount() > 0) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 0.85 + Math.random() * 0.85;
        // Find a live ship within 340m
        const shooter = this.targets.find(
          (t) => t.alive && t.position.distanceTo(playerAircraft.root.position) < 340
        );
        if (shooter) {
          const pFwd = playerAircraft.getForward(new THREE.Vector3());
          const flakPos = playerAircraft.root.position
            .clone()
            .addScaledVector(pFwd, 26 + Math.random() * 34)
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 44,
                (Math.random() - 0.5) * 24,
                (Math.random() - 0.5) * 44
              )
            );
          flakPos.y = Math.max(12, flakPos.y);
          this.explosions.spawnFlakBurst(flakPos);

          if (flakPos.distanceTo(playerAircraft.root.position) < 16) {
            playerAircraft.takeDamage(8, 'FLAK');
          }
        }
      }
    }
  }
}
