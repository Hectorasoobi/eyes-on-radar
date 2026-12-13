// Gimbal-lock-free arcade flight controller.
// Uses explicit Quaternion composition (world-Y yaw * local-X clamped pitch) on flightRoot,
// while visualModel handles smooth banking roll & Q/E barrel rolls independently.

import * as THREE from 'three';
import { FLIGHT } from '../config.js';
import { createProceduralEarlyJet, createProceduralPropFighter } from '../core/assets.js';
import { getTerrainHeight } from '../world/islands.js';
import { eventBus } from '../core/eventBus.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const RIGHT_AXIS = new THREE.Vector3(1, 0, 0);

export class PlayerAircraft {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.visualPivot = new THREE.Group();
    this.root.add(this.visualPivot);
    this.root.visible = false;
    scene.add(this.root);

    this.meshes = {
      sahin_mk4: createProceduralPropFighter(),
      yildirim_f52: createProceduralEarlyJet(),
    };
    this.aircraftId = 'sahin_mk4';
    this.activeMesh = this.meshes.sahin_mk4;
    this.visualPivot.add(this.activeMesh);

    this.stats = {
      cruiseSpeed: 46,
      minSpeed: 28,
      boostSpeed: 68,
      turnRate: 1.55,
      pitchRate: 1.35,
      maxHp: 100,
      bombCooldown: 1.7,
      gunDamage: 18,
      gunFireRate: 0.11,
    };

    // Flight state
    this.yaw = 0;
    this.pitch = 0;
    this.bank = 0;
    this.barrelRollAngle = 0;
    this.barrelRollSpeed = 0;
    this.speed = 46;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.lowestAltitude = 999;

    this.isBoosting = false;
    this.isBraking = false;
    this.pullUpWarning = false;
    this.outOfBoundsWarning = false;
    this.bounceCooldown = 0;

    this._qYaw = new THREE.Quaternion();
    this._qPitch = new THREE.Quaternion();
    this._forward = new THREE.Vector3();
    this._velocity = new THREE.Vector3();
  }

  configure(aircraftId, stats) {
    if (this.meshes[aircraftId] && aircraftId !== this.aircraftId) {
      this.visualPivot.remove(this.activeMesh);
      this.aircraftId = aircraftId;
      this.activeMesh = this.meshes[aircraftId];
      this.visualPivot.add(this.activeMesh);
    }
    this.stats = { ...stats };
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
  }

  spawn(position, headingYaw, altitude = 58) {
    this.root.position.set(position.x, altitude, position.z);
    this.yaw = headingYaw;
    this.pitch = -0.04;
    this.bank = 0;
    this.barrelRollAngle = 0;
    this.barrelRollSpeed = 0;
    this.speed = this.stats.cruiseSpeed;
    this.hp = this.maxHp;
    this.alive = true;
    this.lowestAltitude = altitude;
    this.bounceCooldown = 0;
    this._syncQuaternion();
    this.root.visible = true;
  }

  hide() {
    this.root.visible = false;
  }

  takeDamage(amount, reason = 'FLAK') {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    eventBus.emit('player:damaged', { hp: this.hp, maxHp: this.maxHp, amount, reason });
    if (this.hp <= 0) {
      this.alive = false;
      eventBus.emit('player:destroyed', { position: this.root.position.clone() });
    }
  }

  _syncQuaternion() {
    this._qYaw.setFromAxisAngle(UP_AXIS, this.yaw);
    this._qPitch.setFromAxisAngle(RIGHT_AXIS, this.pitch);
    this.root.quaternion.copy(this._qYaw).multiply(this._qPitch);
  }

  getForward(target = new THREE.Vector3()) {
    return target.set(0, 0, -1).applyQuaternion(this.root.quaternion).normalize();
  }

  getVelocity(target = new THREE.Vector3()) {
    return this.getForward(target).multiplyScalar(this.speed);
  }

  getHeadingDegrees() {
    // 0° = North (-Z), 90° = East (+X), 180° = South (+Z), 270° = West (-X)
    const deg = ((-this.yaw * 180) / Math.PI) % 360;
    return (deg + 360) % 360;
  }

  update(dt, elapsed, input) {
    if (!this.root.visible || !this.alive) return;

    if (this.bounceCooldown > 0) this.bounceCooldown -= dt;

    // 1. Speed & Throttle
    this.isBoosting = Boolean(input.boost);
    this.isBraking = Boolean(input.brake && !input.boost);
    const targetSpeed = this.isBoosting
      ? this.stats.boostSpeed
      : this.isBraking
        ? this.stats.minSpeed
        : this.stats.cruiseSpeed;
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * 3.4));

    // 2. Bank-to-Turn Yaw + Auto-Leveling Pitch/Roll
    const turnInput = input.turn || 0;
    const pitchInput = input.pitch || 0;

    this.yaw -= turnInput * this.stats.turnRate * dt;

    if (Math.abs(pitchInput) > 0.02) {
      this.pitch += pitchInput * this.stats.pitchRate * dt;
    } else {
      // Gentle auto-leveling towards horizon so non-gamer players fly effortlessly
      this.pitch = THREE.MathUtils.lerp(this.pitch, 0, Math.min(1, dt * 1.15));
    }
    this.pitch = THREE.MathUtils.clamp(this.pitch, FLIGHT.minPitchRad, FLIGHT.maxPitchRad);

    // Visual banking angle decoupled from Quaternion heading
    const targetBank = -turnInput * FLIGHT.maxBankRad;
    this.bank = THREE.MathUtils.lerp(this.bank, targetBank, Math.min(1, dt * 6.5));

    // Optional Q/E Barrel Roll show-off
    if (input.rollImpulse !== 0 && Math.abs(this.barrelRollSpeed) < 0.1) {
      this.barrelRollSpeed = input.rollImpulse * Math.PI * 3.4;
      this.barrelRollAngle = 0;
    }
    if (Math.abs(this.barrelRollSpeed) > 0.1) {
      this.barrelRollAngle += this.barrelRollSpeed * dt;
      if (Math.abs(this.barrelRollAngle) >= Math.PI * 2) {
        this.barrelRollAngle = 0;
        this.barrelRollSpeed = 0;
      }
    }

    // 3. Soft Combat Zone Return (never get lost in empty ocean)
    const distFromCenter = Math.hypot(this.root.position.x, this.root.position.z);
    this.outOfBoundsWarning = distFromCenter > FLIGHT.combatZoneWarnRadius;
    if (distFromCenter > FLIGHT.combatZoneMaxRadius) {
      const toCenterYaw = Math.atan2(-this.root.position.x, -this.root.position.z);
      let diff = toCenterYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 2.2);
    }

    // 4. Apply Quaternion & Local Forward Translation (-Z)
    this._syncQuaternion();
    this.root.translateZ(-this.speed * dt);

    // Ceiling clamp
    if (this.root.position.y > FLIGHT.maxAltitude) {
      this.root.position.y = FLIGHT.maxAltitude;
      if (this.pitch > 0) this.pitch *= 0.6;
    }

    // 5. Sea-Skim & Terrain Guard (arcade bounce instead of frustrating instant crash)
    const groundY = getTerrainHeight(this.root.position.x, this.root.position.z);
    const altitudeAGL = this.root.position.y - groundY;
    this.pullUpWarning = altitudeAGL < FLIGHT.seaSkimWarnAltitude;

    if (altitudeAGL > 0 && altitudeAGL < this.lowestAltitude) {
      this.lowestAltitude = altitudeAGL;
    }

    if (altitudeAGL <= FLIGHT.seaSkimBounceAltitude) {
      this.root.position.y = groundY + FLIGHT.seaSkimBounceAltitude + 1.2;
      this.pitch = Math.max(this.pitch, 0.32);
      if (this.bounceCooldown <= 0) {
        this.bounceCooldown = 1.2;
        this.takeDamage(14, groundY > 0.5 ? 'TERRAIN' : 'SEA_SKIM');
        eventBus.emit('vfx:waterSplash', { position: this.root.position.clone() });
      }
    }

    // 6. Visual Pivot Animation (Bank, Barrel Roll, Propeller / Jet Afterburner)
    this.visualPivot.rotation.z = this.bank + this.barrelRollAngle;
    this.visualPivot.position.y = this.isBoosting ? Math.sin(elapsed * 45) * 0.04 : 0;

    if (this.activeMesh.userData.propeller) {
      const rpm = this.isBoosting ? 42 : this.isBraking ? 18 : 28;
      this.activeMesh.userData.propeller.rotation.z += dt * rpm;
    }
    if (this.activeMesh.userData.afterburner) {
      const targetScale = this.isBoosting ? 1.65 : this.isBraking ? 0.45 : 0.95;
      const flicker = targetScale + Math.sin(elapsed * 38) * 0.18;
      this.activeMesh.userData.afterburner.scale.set(1, flicker, 1);
    }
  }
}
