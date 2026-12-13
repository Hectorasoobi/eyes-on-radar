// Unified 5-mode camera controller:
// 1. HANGAR_ORBIT (War Thunder 360° interactive hangar view)
// 2. RADAR_VIEW (High angled command overview behind semi-transparent CRT Radar)
// 3. GTA_SWITCH (Signature 3-beat stepped zoom-out -> pan -> snap dive into formation!)
// 4. CHASE_CAM (Spring-damped arcade flight cam with dynamic FOV & screen shake)
// 5. VICTORY_ORBIT (Slow-mo post-mission celebration orbit)

import * as THREE from 'three';

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'HANGAR_ORBIT';

    // Hangar orbit angles (frames both the parked fighter and the glowing Radar Tent cleanly!)
    this.hangarYaw = 0.24;
    this.hangarPitch = 0.22;
    this.hangarDist = 23.5;
    this.hangarTarget = new THREE.Vector3(4.2, 4.3, -1.6);

    // Radar room overview target
    this.radarPos = new THREE.Vector3(0, 340, 260);
    this.radarLookAt = new THREE.Vector3(0, 0, -20);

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

    // Chase cam + trauma shake
    this.shakeTrauma = 0;
    this.currentLook = new THREE.Vector3();
    this.victoryAngle = 0;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lowGraphics = false;

    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
    this._offset = new THREE.Vector3();
  }

  addShake(amount) {
    if (this.reducedMotion || this.lowGraphics) return;
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  orbitHangar(dx, dy) {
    this.hangarYaw -= dx * 0.0065;
    this.hangarPitch = THREE.MathUtils.clamp(this.hangarPitch + dy * 0.0045, 0.08, 0.62);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'HANGAR_ORBIT') {
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
    } else if (mode === 'RADAR_VIEW') {
      this.camera.fov = 54;
      this.camera.updateProjectionMatrix();
    }
  }

  // Starts the iconic 3-beat GTA V stepped sky-switch into the player's formation!
  startGtaTransition({ targetAircraft, onBeat, onComplete }) {
    this.mode = 'GTA_SWITCH';
    const g = this.gta;
    g.elapsed = 0;
    g.beatIndex = -1;
    g.onBeat = onBeat;
    g.onComplete = onComplete;

    g.startPos.copy(this.camera.position);
    g.startLook.copy(this.currentLook);

    const pPos = targetAircraft.root.position;
    const pForward = targetAircraft.getForward(new THREE.Vector3());

    // Final chase-camera lock right behind the jet
    g.endPos.copy(pPos).addScaledVector(pForward, -16).add(new THREE.Vector3(0, 5.2, 0));
    g.endLook.copy(pPos).addScaledVector(pForward, 30);

    // Beat 1: High snap pull-up above archipelago
    g.midHighPos.set(g.startPos.x * 0.5, 420, g.startPos.z * 0.5);
    // Beat 2: Horizontal sweep right above target combat zone
    g.midOverPos.set(pPos.x - pForward.x * 80, 255, pPos.z - pForward.z * 80);
    // Beat 3: Mid-altitude snap dive before tail lock
    g.midStepPos.set(pPos.x - pForward.x * 38, pPos.y + 52, pPos.z - pForward.z * 38);
  }

  update(dt, elapsed, { aircraft, isDraggingHangar }) {
    if (this.mode === 'HANGAR_ORBIT') {
      if (!isDraggingHangar && !this.reducedMotion) {
        this.hangarYaw += dt * 0.14;
      }
      const x = this.hangarTarget.x + Math.sin(this.hangarYaw) * Math.cos(this.hangarPitch) * this.hangarDist;
      const y = this.hangarTarget.y + Math.sin(this.hangarPitch) * this.hangarDist;
      const z = this.hangarTarget.z + Math.cos(this.hangarYaw) * Math.cos(this.hangarPitch) * this.hangarDist;

      this._desiredPos.set(x, y, z);
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 6));
      this.currentLook.lerp(this.hangarTarget, Math.min(1, dt * 6));
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'RADAR_VIEW') {
      const swayX = this.reducedMotion ? 0 : Math.sin(elapsed * 0.25) * 24;
      const swayZ = this.reducedMotion ? 0 : Math.cos(elapsed * 0.2) * 18;
      this._desiredPos.set(this.radarPos.x + swayX, this.radarPos.y, this.radarPos.z + swayZ);
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 3.5));
      this.currentLook.lerp(this.radarLookAt, Math.min(1, dt * 4));
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'GTA_SWITCH') {
      const g = this.gta;
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.duration);

      // Keep end lock synced if aircraft drifts forward slightly during intro
      if (aircraft) {
        const pPos = aircraft.root.position;
        const pFwd = aircraft.getForward(new THREE.Vector3());
        g.endPos.copy(pPos).addScaledVector(pFwd, -15.5).add(new THREE.Vector3(0, 5.0, 0));
        g.endLook.copy(pPos).addScaledVector(pFwd, 36);
      }

      // 3 distinct stepped GTA V camera hops (0.0-0.32, 0.32-0.66, 0.66-1.0)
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

      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 60, Math.min(1, dt * 5));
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

      // Dynamic FOV & chase offset for speed feel
      const targetFov = aircraft.isBoosting ? 74 : aircraft.isBraking ? 53 : 60;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4.5));
        this.camera.updateProjectionMatrix();
      }

      const backDist = aircraft.isBoosting ? 17.5 : aircraft.isBraking ? 13.5 : 15.2;
      this._offset.set(0, 4.9, backDist).applyQuaternion(pQuat);
      this._desiredPos.copy(pPos).add(this._offset);

      // Never dip camera under the ocean surface
      if (this._desiredPos.y < 2.2) this._desiredPos.y = 2.2;

      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 7.5));

      const forward = aircraft.getForward(new THREE.Vector3());
      this._desiredLook.copy(pPos).addScaledVector(forward, 34).add(new THREE.Vector3(0, 1.2, 0));
      this.currentLook.lerp(this._desiredLook, Math.min(1, dt * 10));

      // Apply trauma-based screen shake
      if (this.shakeTrauma > 0.001) {
        const shake = this.shakeTrauma * this.shakeTrauma * 1.45;
        this.camera.position.x += Math.sin(elapsed * 57) * shake;
        this.camera.position.y += Math.cos(elapsed * 63) * shake;
        this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
      }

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
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 3.5));
      this.currentLook.lerp(pPos, Math.min(1, dt * 5));
      this.camera.lookAt(this.currentLook);
    }
  }
}
