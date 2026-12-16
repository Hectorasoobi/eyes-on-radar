// War Thunder Realistic Battles (RB) 1940s Piston/Early-Jet Flight Physics Engine.
// Units: speed in m/s (IAS km/h = speed * 3.6), world distances in real meters.

import * as THREE from 'three';
import { FLIGHT } from '../config.js';

export const REALISTIC_PHYSICS_CONFIG = {
  // Persistent throttle lever control
  throttleRampPerSec: 0.30, // 0% -> 100% takes ~3.3s hold of Shift / Ctrl
  wepMaxThrottle: 1.10, // WEP 110%
  spoolTauSec: 1.15, // ~2.7s exponential engine thrust spool-up inertia (no instant snap)
  wepHeatRate: 0.085,
  wepCoolRate: 0.065,

  // Takeoff & Stall speeds (km/h)
  rotateSpeedKmh: 160,
  minLiftOffKmh: 150,
  autoLiftOffKmh: 190,
  stallSpeedKmh: 144,
  flapsStallSpeedKmh: 124,
  maxDiveSpeedKmh: 625,

  // Mass & Aerodynamic constants
  gravity: 9.81,
  baseThrustAccel: 7.6, // m/s^2 at 100% spooled thrust (clean ~6s takeoff roll + spool)
  inducedTurnDragFactor: 0.95,
  groundRollFriction: 0.032,
  wheelBrakeDecel: 6.0,
  autoGearRetractAgl: 22,
};

const CFG = REALISTIC_PHYSICS_CONFIG;

export function stepRealisticFlight(state, dt, elapsed, input, { getTerrainHeight, runwayInfo }) {
  const real = state.realistic;
  const maxLevelMs = (real.maxLevelKmh || 475) / 3.6;
  const maxDiveMs = CFG.maxDiveSpeedKmh / 3.6;
  const effectiveStallKmh = state.flapsDown
    ? Math.max(108, (real.stallKmh || CFG.stallSpeedKmh) - 20)
    : real.stallKmh || CFG.stallSpeedKmh;
  const effectiveRotateKmh = real.rotateKmh || CFG.rotateSpeedKmh;

  // 1. Persistent Throttle Lever (Shift increases, Ctrl decreases, release HOLDS position!)
  if (typeof input.sliderThrottle === 'number') {
    state.targetThrottle = THREE.MathUtils.clamp(input.sliderThrottle, 0, CFG.wepMaxThrottle);
  }
  if (input.wheelThrottleDelta) {
    state.targetThrottle = THREE.MathUtils.clamp(
      state.targetThrottle + input.wheelThrottleDelta,
      0,
      CFG.wepMaxThrottle
    );
  }
  if (input.throttleUp) {
    state.targetThrottle = Math.min(
      CFG.wepMaxThrottle,
      state.targetThrottle + CFG.throttleRampPerSec * dt
    );
  }
  if (input.throttleDown) {
    state.targetThrottle = Math.max(
      0,
      state.targetThrottle - CFG.throttleRampPerSec * dt
    );
  }

  // WEP Engine Heat Management
  const wantsWep = state.targetThrottle > 1.005 && !state.wepOverheated;
  if (wantsWep) {
    state.wepHeat = Math.min(1, state.wepHeat + CFG.wepHeatRate * dt);
    if (state.wepHeat >= 1) {
      state.wepOverheated = true;
      state.targetThrottle = 1.0;
    }
  } else {
    state.wepHeat = Math.max(0, state.wepHeat - CFG.wepCoolRate * dt);
    if (state.wepOverheated && state.wepHeat < 0.72) {
      state.wepOverheated = false;
    }
  }

  const effectiveTarget = state.wepOverheated
    ? Math.min(1.0, state.targetThrottle)
    : state.targetThrottle;

  // Smooth engine spool-up lag (~2.7s response)
  const spoolAlpha = 1 - Math.exp(-dt / CFG.spoolTauSec);
  state.actualThrottle += (effectiveTarget - state.actualThrottle) * spoolAlpha;

  state.isBoosting = state.actualThrottle > 1.01;
  state.isBraking = Boolean(input.throttleDown && state.targetThrottle <= 0.05);
  state.throttlePercent = Math.round(state.targetThrottle * 100);

  // Toggles for Gear (G) and Flaps (V)
  if (input.toggleGear && !state.fixedGear && !state.onGround) {
    state.gearDown = !state.gearDown;
    state.manualGearOverride = true;
  }
  if (input.toggleFlaps) {
    state.flapsDown = !state.flapsDown;
  }

  // 2. Longitudinal Forces: a = (Thrust - AeroDrag(v^2) - InducedTurnDrag - Gravity*sin(pitch)) / Mass
  const thrustRatio = Math.pow(Math.max(0, state.actualThrottle), 1.32);
  const thrustAccel = CFG.baseThrustAccel * thrustRatio;
  const kDrag = CFG.baseThrustAccel / (maxLevelMs * maxLevelMs);
  const flapsDragMult = state.flapsDown ? 1.24 : 1.0;
  const gearDragMult = state.gearDown && !state.onGround ? 1.15 : 1.0;
  const aeroDragAccel = kDrag * flapsDragMult * gearDragMult * state.speed * state.speed;

  // Induced turn drag & load factor G
  const bankCos = Math.max(0.32, Math.cos(state.bank));
  const rawLoadG = state.onGround ? 1.0 : 1.0 / bankCos + Math.abs(state.pitchVel) * 1.1;
  state.loadG = THREE.MathUtils.clamp(rawLoadG, 0.5, 6.5);
  const inducedDragAccel = state.onGround
    ? 0
    : CFG.inducedTurnDragFactor * Math.max(0, state.loadG - 1.05) * (state.speed / 120);

  const gravAccel = state.onGround ? 0 : CFG.gravity * Math.sin(state.pitch);
  let netAccel = thrustAccel - aeroDragAccel - inducedDragAccel - gravAccel;

  // Ground rolling friction & wheel brakes
  if (state.onGround) {
    const rolling = state.speed > 0.2 ? CFG.groundRollFriction * CFG.gravity : 0;
    const braking =
      state.targetThrottle <= 0.04 && (input.throttleDown || state.speed < 8)
        ? CFG.wheelBrakeDecel
        : 0;
    netAccel -= rolling + braking;
  }

  state.speed = THREE.MathUtils.clamp(state.speed + netAccel * dt, 0, maxDiveMs);
  if (state.onGround && state.targetThrottle <= 0.02 && state.speed < 0.8) {
    state.speed = 0;
  }

  state.iasKmh = state.speed * 3.6;

  // 3. Control Authority & Ground Roll vs Airborne Flight
  const speedAuth = THREE.MathUtils.clamp(state.iasKmh / 240, 0.28, 1.25);

  if (state.onGround) {
    // Keep wings level and nose gently on ground until rotation speed
    state.bank *= Math.exp(-dt * 8);
    state.rollVel = 0;

    // Rudder / ground steering (A/D or Q/E or gentle mouse X)
    const steerCmd =
      (input.rudder || 0) !== 0
        ? input.rudder
        : Math.abs(input.roll || 0) > 0.02
          ? input.roll * 0.7
          : input.mouseAimActive
            ? input.mouseAimX * 0.45
            : 0;
    const steerAuth = THREE.MathUtils.clamp(state.speed / 28, 0, 1);
    state.yaw -= steerCmd * 0.48 * steerAuth * dt;

    // Pull up command for rotation once above minimum lift-off speed
    const wantsRotate =
      input.hasManualControl
        ? input.pitch > 0.1
        : input.mouseAimActive && input.mouseAimY < -0.14;

    if (
      (state.iasKmh >= CFG.minLiftOffKmh && wantsRotate) ||
      state.iasKmh >= CFG.autoLiftOffKmh
    ) {
      state.onGround = false;
      state.pitch = Math.max(state.pitch, 0.14);
      state.pitchVel = 0.22;
      state.stallWarning = false;
    } else if (state.iasKmh >= effectiveRotateKmh * 0.65 && wantsRotate) {
      state.pitch = THREE.MathUtils.lerp(state.pitch, 0.08, dt * 3);
    } else {
      state.pitch = THREE.MathUtils.lerp(state.pitch, 0, dt * 6);
      state.pitchVel = 0;
    }
  } else {
    // Weighty War Thunder RB flight control + Instructor Mouse Aim
    const baseRollRate = real.rollRate || 1.75;
    const basePitchRate = real.pitchRate || 0.85;

    if (input.hasManualControl) {
      const rollIn = input.roll || 0;
      const pitchIn = input.pitch || 0;

      if (Math.abs(rollIn) > 0.02) {
        state.rollVel += (-rollIn * baseRollRate * 2.8 * speedAuth - state.rollVel * 3.0) * dt;
      } else {
        state.rollVel += (-state.bank * 0.45 - state.rollVel * 3.6) * dt;
      }

      if (Math.abs(pitchIn) > 0.02) {
        state.pitchVel += (pitchIn * basePitchRate * 2.5 * speedAuth - state.pitchVel * 3.4) * dt;
      } else {
        state.pitchVel += (-state.pitchVel * 4.2) * dt;
      }
    } else if (input.mouseAimActive) {
      const mx = Math.abs(input.mouseAimX) > 0.03 ? input.mouseAimX : 0;
      const my = Math.abs(input.mouseAimY) > 0.03 ? input.mouseAimY : 0;

      const targetBank = THREE.MathUtils.clamp(
        -mx * FLIGHT.maxBankRad * 1.1,
        -FLIGHT.maxBankRad,
        FLIGHT.maxBankRad
      );
      state.rollVel += ((targetBank - state.bank) * 4.8 * speedAuth - state.rollVel * 3.8) * dt;

      const desiredPitchRate = -my * basePitchRate * 1.35 * speedAuth;
      state.pitchVel += (desiredPitchRate - state.pitchVel) * Math.min(1, dt * 4.8);
    } else {
      state.rollVel += (-state.bank * 0.45 - state.rollVel * 4.2) * dt;
      state.pitchVel += (-state.pitchVel * 4.2) * dt;
    }

    // Stall behavior below effectiveStallKmh
    state.stallWarning = state.iasKmh < effectiveStallKmh;
    if (state.stallWarning) {
      const deficit = THREE.MathUtils.clamp((effectiveStallKmh - state.iasKmh) / 45, 0.15, 1.2);
      state.pitchVel -= deficit * 0.95 * dt;
      state.rollVel += Math.sin(elapsed * 19) * deficit * 0.55 * dt;
    }

    state.bank = THREE.MathUtils.clamp(
      state.bank + state.rollVel * dt,
      -FLIGHT.maxBankRad,
      FLIGHT.maxBankRad
    );
    state.pitch = THREE.MathUtils.clamp(
      state.pitch + state.pitchVel * dt,
      FLIGHT.minPitchRad,
      FLIGHT.maxPitchRad
    );

    // Aerodynamic lift-vector turn + gentle rudder yaw
    const liftTurn = Math.sin(state.bank) * 0.72 * speedAuth;
    const rudderTurn = -(input.rudder || 0) * 0.22;
    state.yaw += (liftTurn + rudderTurn) * dt;
  }

  // 4. Theater Boundary Return
  const distFromCenter = Math.hypot(state.root.position.x, state.root.position.z);
  state.outOfBoundsWarning = distFromCenter > FLIGHT.combatZoneWarnRadius;
  if (distFromCenter > FLIGHT.combatZoneMaxRadius) {
    const toCenterYaw = Math.atan2(-state.root.position.x, -state.root.position.z);
    let diff = toCenterYaw - state.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    state.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.5);
  }

  // 5. Apply Quaternion & Advance World Position (-Z forward)
  state._syncQuaternion();
  state.root.translateZ(-state.speed * dt);

  if (state.root.position.y > FLIGHT.maxAltitude) {
    state.root.position.y = FLIGHT.maxAltitude;
    if (state.pitch > 0) state.pitch *= 0.65;
  }

  // 6. Runway Ground Lock, Auto-Gear Retract, Landing Touchdown & Terrain Safety
  const groundY = Math.max(0, getTerrainHeight(state.root.position.x, state.root.position.z));
  const gearY = state.gearOffset || 1.6;
  const onRunwayPad =
    runwayInfo &&
    Math.abs(state.root.position.x - runwayInfo.x) <= runwayInfo.width * 0.72 &&
    Math.abs(state.root.position.z - runwayInfo.z) <= runwayInfo.length * 0.54;

  if (state.onGround) {
    state.root.position.y = groundY + gearY;
    state.agl = 0;
    state.pullUpWarning = false;
    state.stallWarning = false;
    state.gearDown = true;

    // Gentle speed-dependent taildragger pitch easing down to level on takeoff roll
    const tailEase = THREE.MathUtils.clamp(state.iasKmh / 100, 0, 1);
    state.runwayTailPitch = (state.taildraggerPitch || 0) * (1 - tailEase);

    // Prevent running off far end into steep cliffs blindly
    if (!onRunwayPad && distFromCenter > 7800) {
      state.speed *= 0.94;
    }
    state.isStoppedOnRunway = onRunwayPad && state.iasKmh < 24;
  } else {
    state.runwayTailPitch = 0;
    state.isStoppedOnRunway = false;
    state.agl = Math.max(0, state.root.position.y - groundY);

    if (state.agl > 0 && state.agl < state.lowestAltitude) {
      state.lowestAltitude = state.agl;
    }

    // Auto-retract landing gear above 22m AGL (unless fixed-gear or manual toggle)
    if (!state.fixedGear && !state.manualGearOverride && state.gearDown && state.agl > CFG.autoGearRetractAgl) {
      state.gearDown = false;
    }
    // Auto-deploy gear when lining up slow & low over friendly runway
    if (!state.fixedGear && !state.gearDown && onRunwayPad && state.agl < 32 && state.iasKmh < 245) {
      state.gearDown = true;
    }

    state.pullUpWarning = state.agl < FLIGHT.seaSkimWarnAltitude && !onRunwayPad;

    // Check smooth landing touchdown on the 1,200m runway (only when descending onto runway)
    const descendingToRunway = state.pitch <= 0.03 && state.pitchVel <= 0.05;
    if (
      onRunwayPad &&
      descendingToRunway &&
      state.root.position.y <= groundY + gearY + 0.55 &&
      state.pitch > -0.28 &&
      Math.abs(state.bank) < 0.42 &&
      state.iasKmh < 255
    ) {
      state.onGround = true;
      state.gearDown = true;
      state.manualGearOverride = false;
      state.root.position.y = groundY + gearY;
      state.pitch = 0;
      state.pitchVel = 0;
      state.bank = 0;
      state.agl = 0;
    } else if (!onRunwayPad && state.agl <= FLIGHT.seaSkimBounceAltitude) {
      state.root.position.y = groundY + FLIGHT.seaSkimBounceAltitude + 2.4;
      state.pitch = Math.max(state.pitch, 0.34);
      if (state.bounceCooldown <= 0) {
        state.bounceCooldown = 1.25;
        state.takeDamage(14, groundY > 0.5 ? 'TERRAIN' : 'SEA_SKIM');
        if (groundY <= 0.5) {
          state.emitWaterSplash(state.root.position.clone());
        }
      }
    }
  }
}
