// Analytic CCIP Ballistic Bombing Reticle (Naval Strike) + 1940s Optical Lead Indicator (Air Intercept)
// + Object-friendly Bombs & Twin Wing Machine Gun Tracers with clean Vector3.distanceTo collisions.

import * as THREE from 'three';
import { COLORS, FLIGHT, MISSION_TYPES } from '../config.js';
import { getTerrainHeight } from '../world/terrain.js';
import { eventBus } from '../core/eventBus.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

const BULLET_SPEED = 680;
const _prevPos = new THREE.Vector3();
const _segAB = new THREE.Vector3();
const _closestPt = new THREE.Vector3();

function closestPointOnSegment(a, b, p, out) {
  _segAB.subVectors(b, a);
  const lenSq = _segAB.lengthSq();
  if (lenSq < 1e-6) return out.copy(a);
  const t = THREE.MathUtils.clamp(
    ((p.x - a.x) * _segAB.x + (p.y - a.y) * _segAB.y + (p.z - a.z) * _segAB.z) / lenSq,
    0,
    1
  );
  return out.copy(a).addScaledVector(_segAB, t);
}

export class WeaponsSystem {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;

    this.bombs = [];
    this.bullets = [];
    this.bombCooldown = 0;
    this.gunCooldown = 0;
    this.gunHeat = 0;
    this.gunOverheated = false;
    this.gunBarrelToggle = 1;

    this.shotsFired = 0;
    this.shotsHit = 0;

    // --- 3D Glowing CCIP Bombing Reticle on Water / Terrain Surface ---
    this.ccipGroup = new THREE.Group();
    this.ccipGroup.visible = false;

    this.ccipOuterMat = new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(11, 12.6, 32), this.ccipOuterMat);
    outerRing.rotation.x = -Math.PI / 2;
    this.ccipGroup.add(outerRing);

    const innerRing = new THREE.Mesh(new THREE.RingGeometry(2.5, 3.6, 20), this.ccipOuterMat);
    innerRing.rotation.x = -Math.PI / 2;
    this.ccipGroup.add(innerRing);

    const crossA = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.7), this.ccipOuterMat);
    crossA.rotation.x = -Math.PI / 2;
    this.ccipGroup.add(crossA);
    const crossB = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 16), this.ccipOuterMat);
    crossB.rotation.x = -Math.PI / 2;
    this.ccipGroup.add(crossB);

    scene.add(this.ccipGroup);

    // Dotted parabolic ballistic drop line from aircraft to CCIP impact point
    const linePts = Array.from({ length: 12 }, () => new THREE.Vector3());
    this.dropLineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    this.dropLineMat = new THREE.LineBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.45,
    });
    this.dropLine = new THREE.Line(this.dropLineGeo, this.dropLineMat);
    this.dropLine.visible = false;
    scene.add(this.dropLine);

    this.ccipImpactPos = new THREE.Vector3();
    this.ccipLocked = false;

    // Shared projectile geometries
    this.bombGeo = new THREE.CylinderGeometry(0.28, 0.18, 1.8, 6);
    this.bombGeo.rotateX(Math.PI / 2);
    this.bombMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x333942,
        emissive: COLORS.hex.amberGold,
        emissiveIntensity: 0.4,
        flatShading: false,
      })
    );

    const tex = getPsxTextures();
    this.tracerTex = tex.spriteTracer;
    this.bulletGeo = new THREE.BoxGeometry(0.32, 0.32, 5.6);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xfff0b2 });
  }

  resetStats() {
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.bombCooldown = 0;
    this.gunCooldown = 0;
    this.gunHeat = 0;
    this.gunOverheated = false;
    this.clearProjectiles();
  }

  clearProjectiles() {
    for (const b of this.bombs) this.scene.remove(b.mesh);
    for (const t of this.bullets) {
      t.mesh.children[0]?.material?.dispose();
      this.scene.remove(t.mesh);
    }
    this.bombs = [];
    this.bullets = [];
    this.ccipGroup.visible = false;
    this.dropLine.visible = false;
  }

  // Analytic quadratic solution for free-fall bomb impact time & coordinates:
  // y0 + vy*t - 0.5*g*t^2 = targetY
  _computeCcip(aircraft) {
    const pos = aircraft.root.position;
    const vel = aircraft.getVelocity(new THREE.Vector3());
    const g = FLIGHT.bombGravity || 24;

    const roughY = Math.max(0, getTerrainHeight(pos.x + vel.x * 2, pos.z + vel.z * 2));
    const h = Math.max(1.0, pos.y - roughY);
    const disc = vel.y * vel.y + 2 * g * h;
    const tImpact = (vel.y + Math.sqrt(Math.max(0, disc))) / g;

    const ix = pos.x + vel.x * tImpact;
    const iz = pos.z + vel.z * tImpact;
    const terrainY = Math.max(0, getTerrainHeight(ix, iz));

    this.ccipImpactPos.set(ix, terrainY + 0.85, iz);

    // Update 12-point parabolic trajectory preview line
    const attr = this.dropLineGeo.attributes.position;
    for (let i = 0; i < 12; i += 1) {
      const f = i / 11;
      const t = tImpact * f;
      const px = pos.x + vel.x * t;
      const py = Math.max(terrainY + 0.5, pos.y + vel.y * t - 0.5 * g * t * t);
      const pz = pos.z + vel.z * t;
      attr.setXYZ(i, px, py, pz);
    }
    attr.needsUpdate = true;

    return { tImpact, vel };
  }

  // Computes 3D lead point ahead of a moving enemy aircraft for the 1940s optical lead ring
  computeLeadPoint(playerPos, target) {
    const dist = playerPos.distanceTo(target.position);
    const timeToHit = dist / BULLET_SPEED;
    return target.position.clone().addScaledVector(target.velocity, timeToHit);
  }

  getAccuracy() {
    if (this.shotsFired === 0) return 100;
    return Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100));
  }

  update(dt, elapsed, { aircraft, input, missionType, targets, damageCallback, reticleAssistMult = 1 }) {
    if (this.bombCooldown > 0) this.bombCooldown = Math.max(0, this.bombCooldown - dt);
    if (this.gunCooldown > 0) this.gunCooldown = Math.max(0, this.gunCooldown - dt);

    // Weapon barrel cooling & overheat recovery (~6.7s continuous burst before overheat)
    const coolingRate = this.gunOverheated ? 0.30 : 0.34;
    if (!input.fireGun || this.gunOverheated) {
      this.gunHeat = Math.max(0, this.gunHeat - coolingRate * dt);
      if (this.gunOverheated && this.gunHeat <= 0.32) {
        this.gunOverheated = false;
      }
    }

    const ord = aircraft.ordnance || { bombSalvo: 1, bombDamage: 115, blastMult: 1.0 };
    const blastRadius = FLIGHT.bombBlastRadius * (ord.blastMult || 1.0) * reticleAssistMult;

    const isBomberRole = aircraft.roleClass === 'bomber' || aircraft.roleClass === 'patrol';
    const isGroundOrNaval =
      isBomberRole ||
      missionType === MISSION_TYPES.NAVAL_STRIKE ||
      missionType === MISSION_TYPES.CAS_GROUND ||
      missionType === MISSION_TYPES.DEPOT_RAID;

    // 1. Update 3D CCIP Reticle in Strike Missions
    if (isGroundOrNaval && !aircraft.onGround && aircraft.alive && aircraft.root.visible) {
      this._computeCcip(aircraft);
      this.ccipGroup.visible = true;
      this.dropLine.visible = true;
      this.ccipGroup.position.copy(this.ccipImpactPos);
      this.ccipGroup.rotation.y = elapsed * 1.1;

      this.ccipLocked = targets.some(
        (t) => t.alive && this.ccipImpactPos.distanceTo(t.position) <= blastRadius + t.radius * 0.7
      );

      const colorHex = this.ccipLocked ? COLORS.hex.dangerRed : COLORS.hex.phosphorGreen;
      this.ccipOuterMat.color.setHex(colorHex);
      this.dropLineMat.color.setHex(colorHex);
      const scale = this.ccipLocked ? 1.12 + Math.sin(elapsed * 16) * 0.08 : 1.0;
      this.ccipGroup.scale.setScalar(scale);
    } else {
      this.ccipGroup.visible = false;
      this.dropLine.visible = false;
      this.ccipLocked = false;
    }

    // 2. Fire Bomb Salvo (Space / RMB in Strike Missions or any Bomber/Patrol aircraft)
    if (input.fireBomb && !aircraft.onGround && this.bombCooldown <= 0 && aircraft.alive) {
      this.bombCooldown = aircraft.stats.bombCooldown;
      const salvo = Math.max(1, Math.min(4, ord.bombSalvo || 1));
      const basePos = aircraft.root.position.clone();
      const baseQuat = aircraft.root.quaternion.clone();
      const baseVel = aircraft.getVelocity(new THREE.Vector3());
      const bombDmg = ord.bombDamage || 115;

      for (let s = 0; s < salvo; s += 1) {
        const spawnSalvo = () => {
          if (!this.scene) return;
          this.shotsFired += 1;
          const mesh = new THREE.Mesh(this.bombGeo, this.bombMat);
          const sideX = salvo > 1 ? (s % 2 === 0 ? -1.1 : 1.1) : 0;
          const dropOrigin = (aircraft.root.visible ? aircraft.root.position : basePos)
            .clone()
            .add(new THREE.Vector3(sideX, -1.25, -s * 0.5).applyQuaternion(aircraft.root.visible ? aircraft.root.quaternion : baseQuat));
          mesh.position.copy(dropOrigin);
          this.scene.add(mesh);
          const vel = aircraft.root.visible ? aircraft.getVelocity(new THREE.Vector3()) : baseVel.clone();
          this.bombs.push({ mesh, vel, life: 9.0, damage: bombDmg, blastRadius });
          if (s === 0) eventBus.emit('weapon:bombDropped', { position: dropOrigin });
        };
        if (s === 0) spawnSalvo();
        else setTimeout(spawnSalvo, s * 160);
      }
    }

    // 3. Fire Wing Machine Guns (Space/Left-Click in Air Intercept, F/Right-Click in Naval Strike)
    if (input.fireGun && !this.gunOverheated && this.gunCooldown <= 0 && aircraft.alive) {
      this.gunCooldown = aircraft.stats.gunFireRate;
      this.gunHeat = Math.min(1, this.gunHeat + aircraft.stats.gunFireRate * 0.15);
      if (this.gunHeat >= 1) {
        this.gunOverheated = true;
      }
      this.shotsFired += 1;
      this.gunBarrelToggle *= -1;

      const wingOffset = new THREE.Vector3(this.gunBarrelToggle * 2.1, -0.15, -1.6).applyQuaternion(
        aircraft.root.quaternion
      );
      const origin = aircraft.root.position.clone().add(wingOffset);
      const forward = aircraft.getForward(new THREE.Vector3());

      // Subtle deflection assist only inside a tight cone (no instant laser lock)
      const assistCone = 0.975 - (reticleAssistMult - 1) * 0.025;
      let aimDir = forward.clone();
      for (const t of targets) {
        if (!t.alive) continue;
        const lead = t.isAir ? this.computeLeadPoint(origin, t) : t.position;
        const toLead = lead.clone().sub(origin);
        const dist = toLead.length();
        if (dist < 720) {
          toLead.normalize();
          if (toLead.dot(forward) > assistCone) {
            aimDir.lerp(toLead, 0.26).normalize();
            break;
          }
        }
      }

      // Realistic WW2 machine gun dispersion (widens as barrels heat up)
      const spread = 0.011 + this.gunHeat * 0.014;
      aimDir.x += (Math.random() - 0.5) * spread;
      aimDir.y += (Math.random() - 0.5) * spread;
      aimDir.z += (Math.random() - 0.5) * spread;
      aimDir.normalize();

      const mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat);
      mesh.position.copy(origin);
      mesh.lookAt(origin.clone().add(aimDir));

      const tracerColors = [0xfff0b2, 0xffc857, 0xff8a3d];
      const tracerTint = tracerColors[this.shotsFired % tracerColors.length];
      const sparkle = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.tracerTex,
          color: tracerTint,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        })
      );
      sparkle.scale.set(1.75, 1.75, 1);
      mesh.add(sparkle);
      this.scene.add(mesh);

      this.bullets.push({
        mesh,
        vel: aimDir.multiplyScalar(BULLET_SPEED),
        life: 1.9,
        damage: aircraft.stats.gunDamage,
      });
      eventBus.emit('weapon:gunFired');
    }

    // 4. Advance Bombs & Resolve Splash Impacts (Vector3.distanceTo)
    const gBomb = FLIGHT.bombGravity || 24;
    for (let i = this.bombs.length - 1; i >= 0; i -= 1) {
      const b = this.bombs[i];
      b.life -= dt;
      b.vel.y -= gBomb * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.lookAt(b.mesh.position.clone().add(b.vel));

      const terrainY = Math.max(0, getTerrainHeight(b.mesh.position.x, b.mesh.position.z));
      let directHit = false;
      for (const t of targets) {
        if (t.alive && b.mesh.position.distanceTo(t.position) <= t.radius * 1.1) {
          directHit = true;
          break;
        }
      }

      if (directHit || b.mesh.position.y <= terrainY + 0.5 || b.life <= 0) {
        const impactPos = b.mesh.position.clone();
        const isWater = terrainY < 0.25;
        let hitAny = false;
        let primaryHitTarget = null;

        for (const t of targets) {
          if (!t.alive) continue;
          const dist = impactPos.distanceTo(t.position);
          if (dist <= (b.blastRadius || blastRadius) + t.radius * 0.5) {
            hitAny = true;
            if (!primaryHitTarget) primaryHitTarget = t;
            this.shotsHit += 1;
            const killed = Boolean(damageCallback(t, b.damage || 115));
            if (killed) primaryHitTarget._lastKilled = true;
          }
        }

        if (!hitAny) {
          this.explosions.spawnExplosion(impactPos, { scale: 0.95, isWater });
        } else {
          const killed = Boolean(primaryHitTarget?._lastKilled);
          if (primaryHitTarget) delete primaryHitTarget._lastKilled;
          eventBus.emit('weapon:hit', { isBomb: true, target: primaryHitTarget, killed });
        }

        this.scene.remove(b.mesh);
        this.bombs.splice(i, 1);
      }
    }

    // 5. Advance Machine Gun Tracers with Swept Anti-Tunneling Hitboxes + Ground/Water Impacts
    for (let i = this.bullets.length - 1; i >= 0; i -= 1) {
      const tr = this.bullets[i];
      tr.life -= dt;
      _prevPos.copy(tr.mesh.position);
      tr.mesh.position.addScaledVector(tr.vel, dt);
      const currPos = tr.mesh.position;

      let removed = false;
      for (const t of targets) {
        if (!t.alive) continue;
        let isHit = false;
        if (t.isAir) {
          closestPointOnSegment(_prevPos, currPos, t.position, _closestPt);
          const hitRadius = t.radius * 1.18 * reticleAssistMult;
          isHit = _closestPt.distanceTo(t.position) <= hitRadius;
        } else {
          // Ground/Naval swept bounding volume check (elevated center for hull/superstructure)
          _closestPt.set(t.position.x, t.position.y + (t.isWater ? 7 : 4), t.position.z);
          const q = closestPointOnSegment(_prevPos, currPos, _closestPt, new THREE.Vector3());
          const flatDist = Math.hypot(q.x - t.position.x, q.z - t.position.z);
          const maxH = t.isWater ? 22 : 14;
          isHit =
            flatDist <= t.radius * 1.05 &&
            q.y >= t.position.y - 2.0 &&
            q.y <= t.position.y + maxH;
        }

        if (isHit) {
          this.shotsHit += 1;
          const killed = Boolean(damageCallback(t, tr.damage));
          eventBus.emit('weapon:hit', { isBomb: false, target: t, killed });
          tr.mesh.children[0]?.material?.dispose();
          this.scene.remove(tr.mesh);
          this.bullets.splice(i, 1);
          removed = true;
          break;
        }
      }

      if (!removed) {
        const groundY = Math.max(0, getTerrainHeight(currPos.x, currPos.z));
        if (currPos.y <= groundY + 0.3 || tr.life <= 0) {
          if (currPos.y <= groundY + 0.3) {
            const impactPos = new THREE.Vector3(currPos.x, groundY + 0.35, currPos.z);
            const isWater = groundY <= 0.25;
            this.explosions.spawnSmokePuff(impactPos, {
              onFire: false,
              color: isWater ? 0xe6f4ff : 0x9c876c,
              scale: isWater ? 0.55 : 0.42,
            });
          }
          tr.mesh.children[0]?.material?.dispose();
          this.scene.remove(tr.mesh);
          this.bullets.splice(i, 1);
        }
      }
    }
  }
}
