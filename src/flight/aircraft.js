// War Thunder Mouse Aim Instructor + Realistic WASD Aerodynamic Flight Controller.
// - Moving cursor steers smoothly toward the Mouse Aim circle (PD bank & pitch instructor).
// - Pressing W/S/A/D immediately overrides Mouse Aim with direct realistic roll & elevator inertia.
// - Energy-airspeed physics + mainland terrain collision bounce guard.

import * as THREE from 'three';
import { AIRCRAFT_CATALOG, FLIGHT } from '../config.js';
import { createHistoricalModel } from '../core/assets.js';
import { progression } from '../core/progression.js';
import { applyAircraftLivery } from '../lobby/LobbyAssets.js';
import { getTerrainHeight } from '../world/terrain.js';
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

    this.aircraftId = null;
    this.activeMesh = null;
    this.loadSeq = 0;

    this.stats = { ...AIRCRAFT_CATALOG.bf109_g14.stats };

    this.yaw = 0;
    this.pitch = 0;
    this.pitchVel = 0;
    this.bank = 0;
    this.rollVel = 0;
    this.speed = 52;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.lowestAltitude = 999;
    this.throttlePercent = 85;

    this.isBoosting = false;
    this.isBraking = false;
    this.pullUpWarning = false;
    this.outOfBoundsWarning = false;
    this.bounceCooldown = 0;

    this._qYaw = new THREE.Quaternion();
    this._qPitch = new THREE.Quaternion();
  }

  async configure(aircraftId, stats) {
    this.stats = { ...stats };
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;

    const spec = AIRCRAFT_CATALOG[aircraftId] || AIRCRAFT_CATALOG.bf109_g14;
    if (this.aircraftId === spec.id && this.activeMesh) {
      applyAircraftLivery(this.activeMesh, progression.getCustomization());
      return;
    }

    this.aircraftId = spec.id;
    const seq = ++this.loadSeq;
    const model = await createHistoricalModel(spec.modelKey, { inFlight: true });
    if (seq !== this.loadSeq) return;

    if (this.activeMesh) {
      this.visualPivot.remove(this.activeMesh);
    }
    this.activeMesh = model;
    applyAircraftLivery(this.activeMesh, progression.getCustomization());
    this.visualPivot.add(this.activeMesh);
  }

  spawn(position, headingYaw, altitude = 115) {
    this.root.position.set(position.x, altitude, position.z);
    this.yaw = headingYaw;
    this.pitch = -0.02;
    this.pitchVel = 0;
    this.bank = 0;
    this.rollVel = 0;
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
    const deg = ((-this.yaw * 180) / Math.PI) % 360;
    return (deg + 360) % 360;
  }

  getThrottlePercent() {
    return this.throttlePercent;
  }

  update(dt, elapsed, input) {
    if (!this.root.visible || !this.alive) return;

    if (this.bounceCooldown > 0) this.bounceCooldown -= dt;

    // 1. Engine Throttle + Energy-Airspeed Exchange
    this.isBoosting = Boolean(input.boost);
    this.isBraking = Boolean(input.brake && !input.boost);
    const thr = input.throttle ?? 0.85;
    this.throttlePercent = this.isBoosting ? 110 : Math.round(thr * 100);

    const engineTarget = this.isBoosting
      ? this.stats.boostSpeed
      : this.isBraking
        ? this.stats.minSpeed
        : THREE.MathUtils.lerp(this.stats.minSpeed, this.stats.boostSpeed, THREE.MathUtils.clamp((thr - 0.3) / 0.8, 0, 1));

    this.speed += (engineTarget - this.speed) * Math.min(1, dt * 1.5);
    this.speed += -Math.sin(this.pitch) * 24.0 * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, this.stats.minSpeed * 0.88, this.stats.maxSpeed);

    // 2. Hybrid War Thunder Flight: WASD Direct Override vs Mouse Aim Instructor
    if (input.hasManualControl) {
      const rollInput = input.roll || 0;
      const pitchInput = input.pitch || 0;

      if (Math.abs(rollInput) > 0.02) {
        this.rollVel += (-rollInput * this.stats.rollRate * 4.2 - this.rollVel * 3.2) * dt;
      } else {
        this.rollVel += (-this.bank * 0.85 - this.rollVel * 4.8) * dt;
      }

      if (Math.abs(pitchInput) > 0.02) {
        this.pitchVel += (pitchInput * this.stats.pitchRate * 3.8 - this.pitchVel * 3.8) * dt;
      } else {
        this.pitchVel += (-this.pitch * 0.25 - this.pitchVel * 5.2) * dt;
      }
    } else if (input.mouseAimActive) {
      // Smooth War Thunder Mouse Aim PD controller!
      const mx = Math.abs(input.mouseAimX) > 0.03 ? input.mouseAimX : 0;
      const my = Math.abs(input.mouseAimY) > 0.03 ? input.mouseAimY : 0;

      const targetBank = THREE.MathUtils.clamp(
        -mx * FLIGHT.maxBankRad * 1.15,
        -FLIGHT.maxBankRad,
        FLIGHT.maxBankRad
      );
      this.rollVel += ((targetBank - this.bank) * 7.5 - this.rollVel * 4.2) * dt;

      // Cursor above center (negative mouseAimY) -> Climb (+pitchVel)
      const desiredPitchRate = -my * this.stats.pitchRate * 1.55;
      this.pitchVel += (desiredPitchRate - this.pitchVel) * Math.min(1, dt * 6.5);
    } else {
      // Level flight trim when idle
      this.rollVel += (-this.bank * 0.9 - this.rollVel * 5.0) * dt;
      this.pitchVel += (-this.pitch * 0.3 - this.pitchVel * 5.0) * dt;
    }

    this.bank = THREE.MathUtils.clamp(this.bank + this.rollVel * dt, -FLIGHT.maxBankRad, FLIGHT.maxBankRad);
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.pitchVel * dt, FLIGHT.minPitchRad, FLIGHT.maxPitchRad);

    // Aerodynamic lift-vector turning from current bank angle
    const speedAuthority = THREE.MathUtils.clamp(this.speed / this.stats.cruiseSpeed, 0.65, 1.35);
    this.yaw += Math.sin(this.bank) * 1.28 * speedAuthority * dt;

    // Gentle stall recovery if climbing steeply below stall margin
    if (this.speed < this.stats.minSpeed * 0.96 && this.pitch > 0.15) {
      this.pitch -= dt * 0.45;
    }

    // 3. Soft Combat Zone Return for Mainland Theater
    const distFromCenter = Math.hypot(this.root.position.x, this.root.position.z);
    this.outOfBoundsWarning = distFromCenter > FLIGHT.combatZoneWarnRadius;
    if (distFromCenter > FLIGHT.combatZoneMaxRadius) {
      const toCenterYaw = Math.atan2(-this.root.position.x, -this.root.position.z);
      let diff = toCenterYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 2.0);
    }

    // 4. Apply Quaternion & Forward Translation (-Z)
    this._syncQuaternion();
    this.root.translateZ(-this.speed * dt);

    if (this.root.position.y > FLIGHT.maxAltitude) {
      this.root.position.y = FLIGHT.maxAltitude;
      if (this.pitch > 0) this.pitch *= 0.65;
    }

    // 5. Mainland Terrain & Ocean Bounce Guard
    const groundY = Math.max(0, getTerrainHeight(this.root.position.x, this.root.position.z));
    const altitudeAGL = this.root.position.y - groundY;
    this.pullUpWarning = altitudeAGL < FLIGHT.seaSkimWarnAltitude;

    if (altitudeAGL > 0 && altitudeAGL < this.lowestAltitude) {
      this.lowestAltitude = altitudeAGL;
    }

    if (altitudeAGL <= FLIGHT.seaSkimBounceAltitude) {
      this.root.position.y = groundY + FLIGHT.seaSkimBounceAltitude + 2.2;
      this.pitch = Math.max(this.pitch, 0.34);
      if (this.bounceCooldown <= 0) {
        this.bounceCooldown = 1.25;
        this.takeDamage(14, groundY > 0.5 ? 'TERRAIN' : 'SEA_SKIM');
        if (groundY <= 0.5) {
          eventBus.emit('vfx:waterSplash', { position: this.root.position.clone() });
        }
      }
    }

    // 6. Visual Bank & Propeller/Afterburner Animation
    this.visualPivot.rotation.z = this.bank;
    this.visualPivot.position.y = this.isBoosting ? Math.sin(elapsed * 45) * 0.04 : 0;

    if (this.activeMesh) {
      if (this.activeMesh.userData.propeller) {
        const rpm = this.isBoosting ? 42 : this.isBraking ? 18 : 29;
        this.activeMesh.userData.propeller.rotation.z += dt * rpm;
      }
      if (this.activeMesh.userData.propellerRear) {
        const rpm = this.isBoosting ? 42 : this.isBraking ? 18 : 29;
        this.activeMesh.userData.propellerRear.rotation.z -= dt * rpm;
      }
      if (this.activeMesh.userData.afterburner) {
        const targetScale = this.isBoosting ? 1.65 : this.isBraking ? 0.45 : 0.95;
        const flicker = targetScale + Math.sin(elapsed * 38) * 0.18;
        this.activeMesh.userData.afterburner.scale.set(1, flicker, 1);
      }
    }
  }
}
