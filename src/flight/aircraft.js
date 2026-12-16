// Realistic 1940s Piston & Early-Jet Aircraft Controller powered by RealisticFlightPhysics.
// Starts stationary on landing gear at runway threshold, animates gear & taildragger ground roll,
// and carries customized paint & geometric markings into combat.

import * as THREE from 'three';
import { AIRCRAFT_CATALOG } from '../config.js';
import { createHistoricalModel } from '../core/assets.js';
import { progression } from '../core/progression.js';
import { eventBus } from '../core/eventBus.js';
import { applyAircraftLivery, computeLocalBounds } from '../lobby/LobbyAssets.js';
import { checkObstacleCollision, getRunwayBounds, getTerrainHeight } from '../world/terrain.js';
import { stepRealisticFlight } from './RealisticFlightPhysics.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const RIGHT_AXIS = new THREE.Vector3(1, 0, 0);

let propBlurTexture = null;
function getPropBlurTexture() {
  if (propBlurTexture) return propBlurTexture;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx - 2);
  grad.addColorStop(0, 'rgba(30, 34, 40, 0.0)');
  grad.addColorStop(0.22, 'rgba(40, 44, 50, 0.52)');
  grad.addColorStop(0.68, 'rgba(210, 214, 220, 0.34)');
  grad.addColorStop(0.92, 'rgba(255, 224, 150, 0.24)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(25, 28, 32, 0.28)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
    ctx.lineTo(cx + Math.cos(a + 0.14) * 58, cy + Math.sin(a + 0.14) * 58);
    ctx.stroke();
  }

  propBlurTexture = new THREE.CanvasTexture(c);
  propBlurTexture.minFilter = THREE.LinearFilter;
  propBlurTexture.magFilter = THREE.LinearFilter;
  return propBlurTexture;
}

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
    this.realistic = { ...AIRCRAFT_CATALOG.bf109_g14.realistic };

    this.yaw = 0;
    this.pitch = 0;
    this.pitchVel = 0;
    this.bank = 0;
    this.rollVel = 0;
    this.speed = 0; // m/s
    this.iasKmh = 0;
    this.agl = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.lowestAltitude = 9999;

    // Throttle, Engine Spool & Realistic State
    this.targetThrottle = 0;
    this.actualThrottle = 0;
    this.throttlePercent = 0;
    this.wepHeat = 0;
    this.wepOverheated = false;
    this.loadG = 1.0;
    this.gLocBlackout = 0;
    this.gLocRedout = 0;
    this.cloudDensity = 0;
    this.runwayRollDist = 0;
    this.cockpitCamLocal = new THREE.Vector3(0, 1.25, -0.55);
    this.propBlurDisk = null;

    this.onGround = true;
    this.gearDown = true;
    this.fixedGear = false;
    this.manualGearOverride = false;
    this.flapsDown = false;
    this.stallWarning = false;
    this.isStoppedOnRunway = true;
    this.liftProgress = 0;
    this.gearPromptTimer = 0;

    this.gearOffset = 1.65;
    this.bellyOffset = 0.85;
    this.wingSpanHalf = 5.2;
    this.noseLength = 4.2;
    this.taildraggerPitch = 0;
    this.runwayTailPitch = 0;
    this.crashReason = null;
    this.crashedInWater = false;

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
    this.realistic = { ...(spec.realistic || AIRCRAFT_CATALOG.bf109_g14.realistic) };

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
    this.fixedGear = Boolean(model.userData.fixedGear);
    this.taildraggerPitch = model.userData.taildraggerPitch || 0;

    // Measure exact wheel-to-ground clearance & multi-point airframe extents
    const gear = model.userData.gear;
    const prevVis = gear ? gear.visible : true;
    if (gear) gear.visible = true;
    model.updateMatrixWorld(true);
    const box = computeLocalBounds(model);
    this.gearOffset = Math.max(0.85, -box.min.y + 0.02);
    this.bellyOffset = Math.max(0.7, this.gearOffset * 0.55);
    this.wingSpanHalf = Math.max(4.5, (box.max.x - box.min.x) * 0.48);
    this.noseLength = Math.max(3.5, Math.abs(box.min.z) * 0.92);
    this.cockpitCamLocal.set(
      0,
      Math.max(1.05, box.max.y * 0.68 + 0.22),
      Math.min(-0.75, box.min.z * 0.28)
    );
    if (gear) gear.visible = prevVis;

    this.propBlurDisk = null;
    if (!spec.type || spec.type !== 'jet') {
      const prop = model.userData.propeller;
      if (prop) {
        const diskGeo = new THREE.CircleGeometry(1.42, 24);
        const diskMat = new THREE.MeshBasicMaterial({
          map: getPropBlurTexture(),
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const disk = new THREE.Mesh(diskGeo, diskMat);
        disk.position.set(0, 0, -0.05);
        prop.add(disk);
        this.propBlurDisk = disk;
      }
    }

    applyAircraftLivery(this.activeMesh, progression.getCustomization());
    this.visualPivot.add(this.activeMesh);
  }

  spawnOnRunway(runwayInfo, headingYaw = 0) {
    const startX = runwayInfo.x;
    const startZ = runwayInfo.thresholdSouthZ;
    const startY = runwayInfo.y + (runwayInfo.surfaceOffset || 0.14) + this.gearOffset;

    this.root.position.set(startX, startY, startZ);
    this.yaw = headingYaw;
    this.pitch = 0;
    this.pitchVel = 0;
    this.bank = 0;
    this.rollVel = 0;
    this.speed = 0;
    this.iasKmh = 0;
    this.agl = 0;

    this.targetThrottle = 0;
    this.actualThrottle = 0;
    this.throttlePercent = 0;
    this.wepHeat = 0;
    this.wepOverheated = false;
    this.loadG = 1.0;
    this.gLocBlackout = 0;
    this.gLocRedout = 0;
    this.cloudDensity = 0;
    this.runwayRollDist = 0;

    this.onGround = true;
    this.gearDown = true;
    this.manualGearOverride = false;
    this.flapsDown = false;
    this.stallWarning = false;
    this.isStoppedOnRunway = true;
    this.liftProgress = 0;
    this.gearPromptTimer = 0;
    this.pullUpWarning = false;
    this.outOfBoundsWarning = false;
    this.runwayTailPitch = this.taildraggerPitch;

    this.hp = this.maxHp;
    this.alive = true;
    this.crashReason = null;
    this.crashedInWater = false;
    this.lowestAltitude = 9999;
    this.bounceCooldown = 0;

    this._syncGearVisuals();
    this._syncQuaternion();
    this.root.visible = true;
  }

  // Kept for compatibility if airborne spawn is ever needed
  spawn(position, headingYaw, altitude = 450) {
    this.root.position.set(position.x, altitude, position.z);
    this.yaw = headingYaw;
    this.pitch = 0;
    this.pitchVel = 0;
    this.bank = 0;
    this.rollVel = 0;
    this.speed = (this.realistic.cruiseKmh || 330) / 3.6;
    this.iasKmh = this.speed * 3.6;
    this.targetThrottle = 0.72;
    this.actualThrottle = 0.72;
    this.throttlePercent = 72;
    this.onGround = false;
    this.gLocBlackout = 0;
    this.gLocRedout = 0;
    this.cloudDensity = 0;
    this.runwayRollDist = 0;
    this.gearDown = this.fixedGear;
    this.hp = this.maxHp;
    this.alive = true;
    this.crashReason = null;
    this.crashedInWater = false;
    this.lowestAltitude = altitude;
    this.bounceCooldown = 0;
    this._syncGearVisuals();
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
      const label =
        reason === 'FLAK' || reason === 'DEFENSIVE_FIRE' ? 'SHOT DOWN' : reason;
      this.crash(label, false);
    }
  }

  crash(reason = 'TERRAIN IMPACT', isWater = false) {
    if (!this.alive) return;
    this.hp = 0;
    this.alive = false;
    this.crashReason = reason;
    this.crashedInWater = isWater;
    eventBus.emit('player:crashed', {
      position: this.root.position.clone(),
      reason,
      isWater,
    });
    eventBus.emit('player:destroyed', {
      position: this.root.position.clone(),
      reason,
      isWater,
    });
  }

  emitWaterSplash(pos) {
    eventBus.emit('vfx:waterSplash', { position: pos });
  }

  emitTouchdown(pos) {
    eventBus.emit('vfx:touchdown', { position: pos });
  }

  _syncGearVisuals() {
    if (!this.activeMesh) return;
    const gear = this.activeMesh.userData.gear;
    if (gear) {
      gear.visible = this.fixedGear || this.gearDown;
    }
    this.activeMesh.rotation.x = this.onGround ? this.runwayTailPitch : 0;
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

  update(dt, elapsed, input = {}, envState = {}) {
    if (!this.root.visible || !this.alive) return;
    if (this.bounceCooldown > 0) this.bounceCooldown -= dt;
    if (this.gearPromptTimer > 0) this.gearPromptTimer = Math.max(0, this.gearPromptTimer - dt);

    stepRealisticFlight(this, dt, elapsed, input, {
      getTerrainHeight,
      checkObstacleCollision,
      runwayInfo: getRunwayBounds(),
      cloudDensity: envState.cloudDensity || 0,
      windState: envState.windState || null,
    });

    // Visual bank + runway suspension/slab-seam rumble (stops instantly at liftoff!) + stall buffet
    this.visualPivot.rotation.z = this.bank;
    const wheelWeight = this.onGround ? Math.max(0, 1 - (this.liftProgress || 0)) : 0;
    const speedFactor = this.onGround ? Math.min(1, (this.iasKmh || 0) / 140) : 0;
    const seamPhase = (this.runwayRollDist || 0) % 18.0;
    const seamBump =
      this.onGround && seamPhase < 1.2 && (this.iasKmh || 0) > 15
        ? Math.sin((seamPhase / 1.2) * Math.PI) * 0.045 * speedFactor
        : 0;
    const groundRollVib =
      (Math.sin(elapsed * 42) * 0.028 * speedFactor + seamBump) * wheelWeight;
    const buffet = this.stallWarning ? Math.sin(elapsed * 32) * 0.14 : 0;
    this.visualPivot.position.y =
      (this.isBoosting ? Math.sin(elapsed * 45) * 0.04 : 0) + buffet + groundRollVib;

    this._syncGearVisuals();

    if (this.propBlurDisk?.material) {
      this.propBlurDisk.material.opacity = THREE.MathUtils.clamp(
        0.04 + this.actualThrottle * 0.22,
        0.04,
        0.28
      );
      this.propBlurDisk.rotation.z += dt * 11.0;
    }

    if (this.activeMesh) {
      const propRpm = 7.5 + this.actualThrottle * 34;
      if (this.activeMesh.userData.propeller) {
        this.activeMesh.userData.propeller.rotation.z += dt * propRpm;
      }
      if (this.activeMesh.userData.propellerRear) {
        this.activeMesh.userData.propellerRear.rotation.z -= dt * propRpm;
      }
      if (this.activeMesh.userData.afterburner) {
        const targetScale = 0.25 + this.actualThrottle * 1.25;
        const flicker = targetScale + Math.sin(elapsed * 38) * 0.14;
        this.activeMesh.userData.afterburner.scale.set(1, flicker, 1);
      }
    }
  }
}
