// Unified 5-mode camera controller:
// 1. HANGAR_ORBIT (Strict aircraft-centered orbit — never clips into aircraft, ground, or tent!)
// 2. RADAR_VIEW (Inside the 1940s Command Tent looking down at the 3D wooden map table)
// 3. GTA_SWITCH (Iconic 3-beat GTA V stepped zoom from outdoor airfield sky straight behind formation)
// 4. CHASE_CAM (Spring-damped realistic combat chase cam with dynamic FOV & screen shake)
// 5. VICTORY_ORBIT (Slow-mo post-mission celebration orbit)

import * as THREE from 'three';
import { getTerrainHeight } from '../world/terrain.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const RIGHT_AXIS = new THREE.Vector3(1, 0, 0);
const FWD_AXIS = new THREE.Vector3(0, 0, 1);

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export const TENT_ORIGIN = new THREE.Vector3(0, -140, 0);

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'HANGAR_ORBIT';

    // Aircraft-only orbit parameters (strictly pivoted on the Hangar aircraft at y=0)
    this.lobbyTab = 'HANGAR';
    this.hangarYaw = 0.38;
    this.hangarPitch = 0.19;
    this.hangarDist = 14.2;
    this.hangarMinDist = 7.4;
    this.hangarMaxDist = 24.0;
    this.hangarBaseDist = 14.2;
    this.hangarBaseLookY = 1.5;
    this.hangarTarget = new THREE.Vector3(0, 1.5, -1.5);

    this.targetHangarYaw = 0.38;
    this.targetHangarPitch = 0.19;
    this.targetHangarDist = 14.2;
    this.targetHangarLook = new THREE.Vector3(0, 1.5, -1.5);
    this.targetLobbyFov = 46;
    this.lerpingPreset = false;
    this.idleSinceInput = 99;

    this.tentFocusPose = {
      camPos: new THREE.Vector3(10.8, 5.1, -4.4),
      lookAt: new THREE.Vector3(18.5, 2.0, -9.7),
    };
    this.scramble = {
      active: false,
      elapsed: 0,
      duration: 0.55,
      startPos: new THREE.Vector3(),
      startLook: new THREE.Vector3(),
      endPos: new THREE.Vector3(-4, 4.2, -26),
      endLook: new THREE.Vector3(0, 10, -140),
      onDone: null,
    };

    // Inside-Tent Tactical Console view (shifted right cleanly while keeping switches & dials clear of sidebar)
    this.tentCamPos = new THREE.Vector3(TENT_ORIGIN.x + 2.05, TENT_ORIGIN.y + 15.5, TENT_ORIGIN.z + 7.2);
    this.tentLookAt = new THREE.Vector3(TENT_ORIGIN.x + 2.05, TENT_ORIGIN.y + 0.25, TENT_ORIGIN.z - 0.15);
    this.tentMouseParallax = { x: 0, y: 0 };

    // GTA V 3-step transition state
    this.gta = {
      elapsed: 0,
      duration: 2.15,
      beatIndex: -1,
      startPos: new THREE.Vector3(),
      startLook: new THREE.Vector3(),
      midHighPos: new THREE.Vector3(),
      midOverPos: new THREE.Vector3(),
      midStepPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      endLook: new THREE.Vector3(),
      onBeat: null,
      onComplete: null,
    };

    this.shakeTrauma = 0;
    this.dirShakeX = 0;
    this.dirShakeY = 0;
    this.currentLook = new THREE.Vector3();
    this.camRollLag = 0;
    this.flightView = 'CHASE'; // 'CHASE' | 'COCKPIT' | 'BOMB_SIGHT'
    this.headSwayX = 0;
    this.headSwayY = 0;
    this.freeLookYaw = 0;
    this.freeLookPitch = 0;
    this.victoryAngle = 0;
    this.crashSite = new THREE.Vector3();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lowGraphics = false;

    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
    this._offset = new THREE.Vector3();
    this._sampleVec = new THREE.Vector3();
    this._qBank = new THREE.Quaternion();
    this._qTail = new THREE.Quaternion();
    this._qFull = new THREE.Quaternion();
    this._qFreeYaw = new THREE.Quaternion();
    this._qFreePitch = new THREE.Quaternion();
  }

  addShake(amount) {
    if (this.reducedMotion || this.lowGraphics) return;
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  addDirectionalShake(amount, dirX = 0, dirY = 0) {
    if (this.reducedMotion || this.lowGraphics) return;
    this.addShake(amount);
    this.dirShakeX = THREE.MathUtils.clamp(this.dirShakeX + dirX * amount * 1.4, -1.6, 1.6);
    this.dirShakeY = THREE.MathUtils.clamp(this.dirShakeY + dirY * amount * 1.4, -1.6, 1.6);
  }

  cycleFlightView(aircraft = null) {
    const hasBombSight =
      aircraft && (aircraft.roleClass === 'bomber' || aircraft.roleClass === 'patrol');
    if (this.flightView === 'CHASE') {
      this.flightView = 'COCKPIT';
    } else if (this.flightView === 'COCKPIT' && hasBombSight) {
      this.flightView = 'BOMB_SIGHT';
    } else {
      this.flightView = 'CHASE';
    }
    this.freeLookYaw = 0;
    this.freeLookPitch = 0;
    aircraft?.setViewMode?.(this.flightView);
    return this.flightView;
  }

  resetFlightView(aircraft = null) {
    this.flightView = 'CHASE';
    this.freeLookYaw = 0;
    this.freeLookPitch = 0;
    this.headSwayX = 0;
    this.headSwayY = 0;
    this.dirShakeX = 0;
    this.dirShakeY = 0;
    aircraft?.setViewMode?.('CHASE');
    if (Math.abs(this.camera.near - 0.8) > 0.01) {
      this.camera.near = 0.8;
      this.camera.updateProjectionMatrix();
    }
  }

  setHangarCraftMetrics(span = 12, length = 9.5, height = 3.5) {
    const maxDim = Math.max(span, length * 1.15);
    const sizeScale = Math.max(1.0, maxDim / 12.2);
    this.hangarBaseDist = THREE.MathUtils.clamp(14.2 * Math.pow(sizeScale, 0.86), 14.2, 34.0);
    this.hangarMinDist = Math.max(7.4, this.hangarBaseDist * 0.52);
    this.hangarMaxDist = Math.max(24.0, this.hangarBaseDist * 1.85);
    this.hangarBaseLookY = THREE.MathUtils.clamp(1.25 + height * 0.16, 1.5, 4.0);
    if (this.lobbyTab === 'HANGAR') {
      this.targetHangarDist = this.hangarBaseDist;
      this.targetHangarLook.set(0, this.hangarBaseLookY, -1.5);
      this.lerpingPreset = true;
    } else if (this.lobbyTab === 'CUSTOMIZE') {
      this.targetHangarDist = Math.max(9.6, this.hangarBaseDist * 0.72);
      this.targetHangarLook.set(0.2, this.hangarBaseLookY, -0.2);
      this.lerpingPreset = true;
    }
  }

  orbitHangar(dx, dy) {
    if (this.lobbyTab === 'RADAR_OPS' || this.lobbyTab === 'SCRAMBLE') return;
    this.lerpingPreset = false;
    this.idleSinceInput = 0;
    this.hangarYaw -= dx * 0.0065;
    this.hangarPitch = THREE.MathUtils.clamp(this.hangarPitch + dy * 0.0045, 0.11, 0.56);
  }

  startCrashOrbit(position) {
    this.mode = 'CRASH_ORBIT';
    this.crashSite.copy(position);
    this.victoryAngle = 0;
  }

  zoomHangar(deltaY) {
    if (this.lobbyTab === 'RADAR_OPS' || this.lobbyTab === 'SCRAMBLE') return;
    this.lerpingPreset = false;
    this.idleSinceInput = 0;
    this.hangarDist = THREE.MathUtils.clamp(
      this.hangarDist + deltaY * 0.012,
      this.hangarMinDist || 7.4,
      this.hangarMaxDist || 24.0
    );
  }

  setLobbyTab(tab, tentPose = null) {
    this.lobbyTab = tab;
    this.scramble.active = false;
    if (tentPose) {
      this.tentFocusPose.camPos.copy(tentPose.camPos);
      this.tentFocusPose.lookAt.copy(tentPose.lookAt);
    }

    if (tab === 'CUSTOMIZE') {
      this.targetHangarYaw = 0.68;
      this.targetHangarPitch = 0.17;
      this.targetHangarDist = Math.max(9.6, (this.hangarBaseDist || 14.2) * 0.72);
      this.targetHangarLook.set(0.2, this.hangarBaseLookY || 1.55, -0.2);
      this.targetLobbyFov = 42;
      this.lerpingPreset = true;
      this.idleSinceInput = 0;
    } else if (tab === 'RADAR_OPS') {
      this.targetLobbyFov = 44;
      this.lerpingPreset = true;
      this.idleSinceInput = 0;
    } else {
      this.lobbyTab = 'HANGAR';
      this.targetHangarYaw = 0.38;
      this.targetHangarPitch = 0.19;
      this.targetHangarDist = this.hangarBaseDist || 14.2;
      this.targetHangarLook.set(0, this.hangarBaseLookY || 1.5, -1.5);
      this.targetLobbyFov = 46;
      this.lerpingPreset = true;
      this.idleSinceInput = 1.5;
    }
  }

  startLobbyScramble(onDone) {
    this.mode = 'HANGAR_ORBIT';
    this.lobbyTab = 'SCRAMBLE';
    const sc = this.scramble;
    sc.active = true;
    sc.elapsed = 0;
    sc.startPos.copy(this.camera.position);
    sc.startLook.copy(this.currentLook);
    sc.endPos.set(-3.2, 4.4, -24);
    sc.endLook.set(2, 12, -145);
    sc.onDone = onDone;
  }

  setTentParallax(nx, ny) {
    this.tentMouseParallax.x = THREE.MathUtils.clamp(nx, -1, 1);
    this.tentMouseParallax.y = THREE.MathUtils.clamp(ny, -1, 1);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'CHASE_CAM') {
      if (Math.abs(this.camera.near - 0.8) > 0.01) {
        this.camera.near = 0.8;
        this.camera.updateProjectionMatrix();
      }
    }
    if (mode === 'HANGAR_ORBIT') {
      this.scramble.active = false;
      this.camera.fov = this.targetLobbyFov || 46;
      this.camera.updateProjectionMatrix();
    } else if (mode === 'RADAR_VIEW') {
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.tentCamPos);
      this.currentLook.copy(this.tentLookAt);
      this.camera.lookAt(this.currentLook);
    }
  }

  // Starts the 3-beat GTA V stepped sky-switch starting from above the active theater's friendly runway!
  startGtaTransition({ targetAircraft, runwayInfo, onBeat, onComplete }) {
    this.mode = 'GTA_SWITCH';
    const g = this.gta;
    g.elapsed = 0;
    g.beatIndex = -1;
    g.onBeat = onBeat;
    g.onComplete = onComplete;

    const pPos = targetAircraft.root.position;
    const pForward = targetAircraft.getForward(new THREE.Vector3());
    const rwX = runwayInfo ? runwayInfo.x : pPos.x;
    const rwZ = runwayInfo ? runwayInfo.z : pPos.z;
    const rwY = runwayInfo ? runwayInfo.y : pPos.y;

    g.startPos.set(rwX - 380, rwY + 950, rwZ + 1100);
    g.startLook.set(rwX, rwY + 20, rwZ - 200);
    this.camera.position.copy(g.startPos);
    this.currentLook.copy(g.startLook);

    g.endPos.copy(pPos).addScaledVector(pForward, -9.6).add(new THREE.Vector3(0, 2.55, 0));
    g.endLook.copy(pPos).addScaledVector(pForward, 34);

    g.midHighPos.set(pPos.x - 160, rwY + 520, pPos.z + 520);
    g.midOverPos.set(pPos.x - pForward.x * 95, rwY + 185, pPos.z - pForward.z * 95);
    g.midStepPos.set(pPos.x - pForward.x * 42, pPos.y + 38, pPos.z - pForward.z * 42);
  }

  update(
    dt,
    elapsed,
    { aircraft, isDraggingHangar, freeLookActive = false, freeLookDeltaX = 0, freeLookDeltaY = 0 }
  ) {
    if (this.mode === 'HANGAR_ORBIT') {
      if (this.lobbyTab === 'SCRAMBLE' && this.scramble.active) {
        const sc = this.scramble;
        sc.elapsed += dt;
        const t = Math.min(1, sc.elapsed / sc.duration);
        const k = t * t * (3 - 2 * t);
        this.camera.position.lerpVectors(sc.startPos, sc.endPos, k);
        this.currentLook.lerpVectors(sc.startLook, sc.endLook, k);
        this.camera.fov = THREE.MathUtils.lerp(46, 64, k);
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.currentLook);
        if (t >= 1) {
          sc.active = false;
          if (sc.onDone) sc.onDone();
        }
        return;
      }

      if (Math.abs(this.camera.fov - this.targetLobbyFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(
          this.camera.fov,
          this.targetLobbyFov,
          Math.min(1, dt * 5.5)
        );
        this.camera.updateProjectionMatrix();
      }

      if (this.lobbyTab === 'RADAR_OPS') {
        const swayX = this.reducedMotion ? 0 : this.tentMouseParallax.x * 0.4;
        const swayY = this.reducedMotion ? 0 : this.tentMouseParallax.y * 0.22;
        this._desiredPos.set(
          this.tentFocusPose.camPos.x + swayX,
          this.tentFocusPose.camPos.y - swayY,
          this.tentFocusPose.camPos.z
        );
        this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 5.2));
        this.currentLook.lerp(this.tentFocusPose.lookAt, Math.min(1, dt * 6.0));
        this.camera.lookAt(this.currentLook);
        return;
      }

      if (this.lerpingPreset) {
        const k = Math.min(1, dt * 5.0);
        let diff = this.targetHangarYaw - this.hangarYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.hangarYaw += diff * k;
        this.hangarPitch = THREE.MathUtils.lerp(this.hangarPitch, this.targetHangarPitch, k);
        this.hangarDist = THREE.MathUtils.lerp(this.hangarDist, this.targetHangarDist, k);
        this.hangarTarget.lerp(this.targetHangarLook, k);
        if (
          Math.abs(diff) < 0.008 &&
          Math.abs(this.hangarDist - this.targetHangarDist) < 0.05
        ) {
          this.lerpingPreset = false;
        }
      }

      if (isDraggingHangar) {
        this.idleSinceInput = 0;
      } else {
        this.idleSinceInput += dt;
        // Resume gentle orbital drift smoothly after 4 seconds of no user input
        if (this.idleSinceInput >= 4.0 && !this.reducedMotion) {
          const driftRamp = Math.min(1, (this.idleSinceInput - 4.0) / 1.5);
          const rate = this.lobbyTab === 'CUSTOMIZE' ? 0.055 : 0.11;
          this.hangarYaw += dt * rate * driftRamp;
        }
      }

      const x =
        this.hangarTarget.x +
        Math.sin(this.hangarYaw) * Math.cos(this.hangarPitch) * this.hangarDist;
      const y = this.hangarTarget.y + Math.sin(this.hangarPitch) * this.hangarDist;
      const z =
        this.hangarTarget.z +
        Math.cos(this.hangarYaw) * Math.cos(this.hangarPitch) * this.hangarDist;

      this._desiredPos.set(x, Math.max(2.5, y), z);
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 8));
      this.currentLook.lerp(this.hangarTarget, Math.min(1, dt * 8));
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'RADAR_VIEW') {
      // Subtle physical breathing parallax inside the Command Tent looking down at the wooden map table
      const swayX = this.reducedMotion ? 0 : this.tentMouseParallax.x * 0.45;
      const swayY = this.reducedMotion ? 0 : this.tentMouseParallax.y * 0.25;
      this._desiredPos.set(
        this.tentCamPos.x + swayX,
        this.tentCamPos.y - swayY,
        this.tentCamPos.z
      );
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 5));
      this.currentLook.lerp(this.tentLookAt, Math.min(1, dt * 6));
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'GTA_SWITCH') {
      const g = this.gta;
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.duration);

      if (aircraft) {
        const pPos = aircraft.root.position;
        const pFwd = aircraft.getForward(new THREE.Vector3());
        g.endPos.copy(pPos).addScaledVector(pFwd, -9.6).add(new THREE.Vector3(0, 2.55, 0));
        g.endLook.copy(pPos).addScaledVector(pFwd, 34);
      }

      let beat = 0;
      if (t < 0.32) {
        beat = 0;
        const k = easeOutExpo(t / 0.32);
        this.camera.position.lerpVectors(g.startPos, g.midHighPos, k);
        this.currentLook.lerpVectors(g.startLook, g.endLook, k * 0.35);
      } else if (t < 0.66) {
        beat = 1;
        const k = easeOutExpo((t - 0.32) / 0.34);
        this.camera.position.lerpVectors(g.midHighPos, g.midOverPos, k);
        this.currentLook.lerpVectors(g.startLook, g.endLook, 0.35 + k * 0.45);
      } else {
        beat = 2;
        const k = easeOutExpo((t - 0.66) / 0.34);
        const startHop = k < 0.45 ? g.midOverPos : g.midStepPos;
        const endHop = k < 0.45 ? g.midStepPos : g.endPos;
        const subK = k < 0.45 ? easeOutExpo(k / 0.45) : easeOutExpo((k - 0.45) / 0.55);
        this.camera.position.lerpVectors(startHop, endHop, subK);
        this.currentLook.lerpVectors(this.currentLook, g.endLook, Math.min(1, dt * 10));
      }

      if (beat !== g.beatIndex) {
        g.beatIndex = beat;
        if (g.onBeat) g.onBeat(beat);
      }

      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 50, Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);

      if (t >= 1) {
        this.mode = 'CHASE_CAM';
        if (g.onComplete) g.onComplete();
      }
      return;
    }

    if (this.mode === 'CHASE_CAM' && aircraft) {
      const pPos = aircraft.root.position;
      const pQuat = aircraft.root.quaternion;
      const speedFrac = THREE.MathUtils.clamp((aircraft.iasKmh - 140) / 380, 0, 1);

      // [C] Free Look around aircraft (without altering flight heading) & smooth snap-back on release
      if (freeLookActive) {
        const yawLimit = this.flightView === 'COCKPIT' ? 2.0 : 2.85;
        this.freeLookYaw = THREE.MathUtils.clamp(
          this.freeLookYaw - freeLookDeltaX * 0.0055,
          -yawLimit,
          yawLimit
        );
        this.freeLookPitch = THREE.MathUtils.clamp(
          this.freeLookPitch - freeLookDeltaY * 0.0045,
          this.flightView === 'COCKPIT' ? -0.6 : -0.55,
          this.flightView === 'COCKPIT' ? 0.96 : 0.95
        );
      } else {
        const snapK = Math.exp(-dt * 8.5);
        this.freeLookYaw *= snapK;
        this.freeLookPitch *= snapK;
      }

      // Decay directional flak shake
      this.dirShakeX *= Math.exp(-dt * 12);
      this.dirShakeY *= Math.exp(-dt * 12);

      // Subtle tarmac suspension vibration strictly while wheels bear weight (vanishes at liftoff!)
      const wheelWeight = aircraft.onGround ? Math.max(0, 1 - (aircraft.liftProgress || 0)) : 0;
      const rwyVib =
        aircraft.onGround && aircraft.iasKmh > 12 && !this.reducedMotion
          ? Math.sin(elapsed * 44) * 0.024 * Math.min(1, aircraft.iasKmh / 140) * wheelWeight
          : 0;

      // 1. 1st-Person 3D Cockpit View ([V] cycle)
      if (this.flightView === 'COCKPIT' || this.flightView === 'GUNSIGHT') {
        const targetFov = aircraft.isBoosting ? 60 : 56 + speedFrac * 2.5;
        if (Math.abs(this.camera.fov - targetFov) > 0.05 || Math.abs(this.camera.near - 0.08) > 0.005) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6.0));
          this.camera.near = 0.08;
          this.camera.updateProjectionMatrix();
        }

        // Subtle engine RPM vibration + G-force / roll head sway
        const thr = aircraft.actualThrottle || 0;
        const rpmVib = this.reducedMotion ? 0 : (0.003 + thr * 0.008) * Math.sin(elapsed * (32 + thr * 46));
        const targetSwayX = this.reducedMotion ? 0 : THREE.MathUtils.clamp(-aircraft.rollVel * 0.035, -0.06, 0.06);
        const targetSwayY = this.reducedMotion ? 0 : THREE.MathUtils.clamp(-((aircraft.loadG || 1) - 1) * 0.018, -0.08, 0.05);
        this.headSwayX = THREE.MathUtils.lerp(this.headSwayX, targetSwayX, Math.min(1, dt * 7.5));
        this.headSwayY = THREE.MathUtils.lerp(this.headSwayY, targetSwayY, Math.min(1, dt * 7.5));

        this._qBank.setFromAxisAngle(FWD_AXIS, aircraft.bank);
        this._qFull.copy(pQuat).multiply(this._qBank);
        if (aircraft.onGround && aircraft.runwayTailPitch) {
          this._qTail.setFromAxisAngle(RIGHT_AXIS, aircraft.runwayTailPitch);
          this._qFull.multiply(this._qTail);
        }

        this._offset
          .copy(aircraft.cockpitCamLocal)
          .add(this._sampleVec.set(this.headSwayX, this.headSwayY + rpmVib, 0))
          .applyQuaternion(this._qFull);
        this.camera.position.copy(pPos).add(this._offset);
        this.camera.position.y += rwyVib * 0.55;

        if (this.shakeTrauma > 0.001 || Math.abs(this.dirShakeX) > 0.002) {
          const shake = this.shakeTrauma * this.shakeTrauma * 0.22;
          this.camera.position.x += Math.sin(elapsed * 57) * shake + this.dirShakeX * 0.1;
          this.camera.position.y += Math.cos(elapsed * 63) * shake + this.dirShakeY * 0.1;
          this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
        }

        const camFloor = Math.max(0, getTerrainHeight(this.camera.position.x, this.camera.position.z)) + 1.2;
        if (this.camera.position.y < camFloor) {
          this.camera.position.y = camFloor;
        }

        this.camera.quaternion.copy(this._qFull);
        if (Math.abs(this.freeLookYaw) > 0.001 || Math.abs(this.freeLookPitch) > 0.001) {
          this._qFreeYaw.setFromAxisAngle(UP_AXIS, this.freeLookYaw);
          this._qFreePitch.setFromAxisAngle(RIGHT_AXIS, this.freeLookPitch);
          this.camera.quaternion.multiply(this._qFreeYaw).multiply(this._qFreePitch);
        }
        return;
      }

      // 1b. Optical Bomb Sight / Glazed Nose View (Bombers & Maritime Patrol)
      if (this.flightView === 'BOMB_SIGHT') {
        if (Math.abs(this.camera.fov - 42) > 0.05 || Math.abs(this.camera.near - 0.35) > 0.01) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 42, Math.min(1, dt * 6));
          this.camera.near = 0.35;
          this.camera.updateProjectionMatrix();
        }
        this._offset.copy(aircraft.bombCamLocal).applyQuaternion(pQuat);
        this.camera.position.copy(pPos).add(this._offset);
        const bombFloor = Math.max(0, getTerrainHeight(this.camera.position.x, this.camera.position.z)) + 1.5;
        if (this.camera.position.y < bombFloor) this.camera.position.y = bombFloor;
        this.camera.quaternion.copy(pQuat);
        this._qFreePitch.setFromAxisAngle(RIGHT_AXIS, -0.44); // ~-25 deg downward toward CCIP
        this.camera.quaternion.multiply(this._qFreePitch);
        return;
      }

      // 2. Default 3rd-Person Chase Camera (scales smoothly for colossal 25-35m bombers & flying boats!)
      if (Math.abs(this.camera.near - 0.8) > 0.01) {
        this.camera.near = 0.8;
        this.camera.updateProjectionMatrix();
      }
      const targetFov = aircraft.isBoosting ? 55 : aircraft.isBraking ? 46 : 49 + speedFrac * 3.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 3.5));
        this.camera.updateProjectionMatrix();
      }

      const sizeMult = THREE.MathUtils.clamp((aircraft.wingSpanHalf * 2) / 12.2, 1.0, 2.75);
      this.camRollLag = THREE.MathUtils.lerp(this.camRollLag, aircraft.bank * 0.18, Math.min(1, dt * 3.1));
      const backDist = (aircraft.onGround ? 9.4 : aircraft.isBoosting ? 10.4 : 9.3 + speedFrac * 0.7) * Math.pow(sizeMult, 0.85);
      const upHeight = (aircraft.onGround ? 2.45 : 2.85) * Math.pow(sizeMult, 0.65);
      this._offset.set(0, upHeight, backDist);
      if (Math.abs(this.freeLookYaw) > 0.001 || Math.abs(this.freeLookPitch) > 0.001) {
        this._qFreeYaw.setFromAxisAngle(UP_AXIS, this.freeLookYaw);
        this._qFreePitch.setFromAxisAngle(RIGHT_AXIS, -this.freeLookPitch);
        this._offset.applyQuaternion(this._qFreeYaw).applyQuaternion(this._qFreePitch);
      }
      this._offset.applyQuaternion(pQuat);
      this._desiredPos.copy(pPos).add(this._offset);

      // Sightline occlusion pull-in & terrain clearance across 3 samples
      for (const sFrac of [0.35, 0.68, 1.0]) {
        this._sampleVec.lerpVectors(pPos, this._desiredPos, sFrac);
        const hFloor = Math.max(0, getTerrainHeight(this._sampleVec.x, this._sampleVec.z)) + 2.5;
        if (this._sampleVec.y < hFloor) {
          if (sFrac < 0.99) {
            this._desiredPos.lerpVectors(pPos, this._desiredPos, Math.max(0.45, sFrac));
          }
          this._desiredPos.y = Math.max(this._desiredPos.y, hFloor + (1 - sFrac) * 2.0);
        }
      }

      const desiredTerrainY = Math.max(0, getTerrainHeight(this._desiredPos.x, this._desiredPos.z));
      const minCamY = aircraft.onGround
        ? Math.max(desiredTerrainY + 2.2, pPos.y - (aircraft.gearOffset || 1.4) + 1.8)
        : desiredTerrainY + 2.5;
      if (this._desiredPos.y < minCamY) {
        this._desiredPos.y = minCamY;
      }

      const posLerp = freeLookActive ? 14.0 : 5.2;
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * posLerp));
      this.camera.position.y += rwyVib;

      const forward = aircraft.getForward(new THREE.Vector3());
      const lookLen = freeLookActive ? 8.0 : 34.0;
      this._desiredLook.copy(pPos).addScaledVector(forward, lookLen).add(new THREE.Vector3(0, 0.85, 0));
      if (freeLookActive) {
        this._desiredLook.copy(pPos).add(new THREE.Vector3(0, 1.4, 0));
      }
      this.currentLook.lerp(this._desiredLook, Math.min(1, dt * (freeLookActive ? 14.0 : 7.2)));

      if (this.shakeTrauma > 0.001 || Math.abs(this.dirShakeX) > 0.002) {
        const shake = this.shakeTrauma * this.shakeTrauma * 1.4;
        this.camera.position.x += Math.sin(elapsed * 57) * shake + this.dirShakeX * 0.65;
        this.camera.position.y += Math.cos(elapsed * 63) * shake + this.dirShakeY * 0.65;
        this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
      }

      // Final strict anti-clipping floor clamp after lerp & trauma shake
      const actualTerrainY = Math.max(0, getTerrainHeight(this.camera.position.x, this.camera.position.z));
      if (this.camera.position.y < actualTerrainY + 2.5) {
        this.camera.position.y = actualTerrainY + 2.5;
      }

      this.camera.lookAt(this.currentLook);
      if (!aircraft.onGround && !freeLookActive) {
        this.camera.rotateZ(this.camRollLag);
      }
      return;
    }

    if (this.mode === 'CRASH_ORBIT') {
      this.victoryAngle += dt * 0.55;
      const siteGround = Math.max(0, getTerrainHeight(this.crashSite.x, this.crashSite.z));
      this._desiredPos.set(
        this.crashSite.x + Math.cos(this.victoryAngle) * 24,
        Math.max(siteGround + 9, this.crashSite.y + 8),
        this.crashSite.z + Math.sin(this.victoryAngle) * 24
      );
      const orbitFloor = Math.max(0, getTerrainHeight(this._desiredPos.x, this._desiredPos.z)) + 2.5;
      if (this._desiredPos.y < orbitFloor) this._desiredPos.y = orbitFloor;

      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 3.8));
      const finalFloor = Math.max(0, getTerrainHeight(this.camera.position.x, this.camera.position.z)) + 2.5;
      if (this.camera.position.y < finalFloor) this.camera.position.y = finalFloor;
      this.currentLook.lerp(this.crashSite, Math.min(1, dt * 6.0));
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'VICTORY_ORBIT' && aircraft) {
      this.victoryAngle += dt * 0.65;
      const pPos = aircraft.root.position;
      this._desiredPos.set(
        pPos.x + Math.cos(this.victoryAngle) * 19,
        Math.max(8, pPos.y + 6.5),
        pPos.z + Math.sin(this.victoryAngle) * 19
      );
      const orbitTerrainY = Math.max(0, getTerrainHeight(this._desiredPos.x, this._desiredPos.z));
      if (this._desiredPos.y < orbitTerrainY + 2.5) {
        this._desiredPos.y = orbitTerrainY + 2.5;
      }
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 3.5));
      const finalOrbitY = Math.max(0, getTerrainHeight(this.camera.position.x, this.camera.position.z));
      if (this.camera.position.y < finalOrbitY + 2.5) {
        this.camera.position.y = finalOrbitY + 2.5;
      }
      this.currentLook.lerp(pPos, Math.min(1, dt * 5));
      this.camera.lookAt(this.currentLook);
    }
  }
}
