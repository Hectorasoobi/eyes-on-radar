// War Thunder Realistic Battles (RB) 1940s Piston/Early-Jet Flight Physics Engine.
// Units: speed in m/s (IAS km/h = speed * 3.6), world distances in real meters.

import * as THREE from 'three';
import { FLIGHT } from '../config.js';

export const REALISTIC_PHYSICS_CONFIG = {
  // Engine Spool-Up & WEP
  throttleRampPerSec: 0.30, // 0% -> 100% takes ~3.3s hold of Shift / Ctrl
  wepMaxThrottle: 1.10, // WEP 110%
  spoolTauSec: 1.15, // airborne spool inertia
  groundSpoolTauSec: 1.45, // heavier static ground spool-up
  wepHeatRate: 0.085,
  wepCoolRate: 0.065,

  // Takeoff & Stall speeds (km/h)
  rotateSpeedKmh: 160,
  minLiftOffKmh: 146,
  stallSpeedKmh: 144,
  flapsStallSpeedKmh: 124,
  maxDiveSpeedKmh: 625,

  // Mass & Aerodynamic constants
  gravity: 9.81,
  baseThrustAccel: 7.2, // full airborne thrust; scaled on ground for realistic ~13-17s takeoff roll
  inducedTurnDragFactor: 1.38,
  groundRollFriction: 0.045,
  idleAutoBrakeDecel: 3.2,
  wheelBrakeDecel: 8.5,
  autoGearRetractAgl: 26,
};

const CFG = REALISTIC_PHYSICS_CONFIG;
const _qBank = new THREE.Quaternion();
const _qFull = new THREE.Quaternion();
const _ptWorld = new THREE.Vector3();
const _fwdAxis = new THREE.Vector3(0, 0, 1);

export function stepRealisticFlight(
  state,
  dt,
  elapsed,
  input,
  { getTerrainHeight, checkObstacleCollision = null, runwayInfo, cloudDensity = 0, windState = null }
) {
  const real = state.realistic;
  state.cloudDensity = cloudDensity;
  const maxLevelMs = (real.maxLevelKmh || 475) / 3.6;
  const maxDiveMs = (real.maxDiveKmh || CFG.maxDiveSpeedKmh) / 3.6;
  const thrustScale = real.thrustScale || 1.0;
  const effectiveStallKmh = state.flapsDown
    ? Math.max(96, (real.stallKmh || CFG.stallSpeedKmh) - 20)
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

  // Smooth engine spool-up lag (~2.7s airborne, ~3.4s ground response)
  const activeTau = state.onGround ? CFG.groundSpoolTauSec : CFG.spoolTauSec;
  const spoolAlpha = 1 - Math.exp(-dt / activeTau);
  state.actualThrottle += (effectiveTarget - state.actualThrottle) * spoolAlpha;

  state.isBoosting = state.actualThrottle > 1.01;
  state.isBraking = Boolean((input.wheelBrake || input.throttleDown) && (state.onGround || state.targetThrottle <= 0.08));
  state.throttlePercent = Math.round(state.targetThrottle * 100);

  // Toggles for Gear (G) and Flaps (F)
  if (input.toggleGear && !state.fixedGear && !state.onGround) {
    state.gearDown = !state.gearDown;
    state.manualGearOverride = true;
  }
  if (input.toggleFlaps) {
    state.flapsDown = !state.flapsDown;
  }

  // 2. Longitudinal Forces: a = (Thrust - AeroDrag(v^2) - InducedTurnDrag - Gravity*sin(pitch)) / Mass
  const thrustRatio = Math.pow(Math.max(0, state.actualThrottle), 1.32);
  const groundThrustFactor = state.onGround
    ? 0.44 + 0.24 * THREE.MathUtils.clamp((state.iasKmh || 0) / 160, 0, 1)
    : 1.0;
  const thrustAccel = CFG.baseThrustAccel * thrustScale * thrustRatio * groundThrustFactor;
  const kDrag = (CFG.baseThrustAccel * thrustScale) / (maxLevelMs * maxLevelMs);
  const flapsDragMult = state.flapsDown ? 1.24 : 1.0;
  const gearDragMult = state.gearDown && !state.onGround ? 1.15 : 1.0;
  const aeroDragAccel = kDrag * flapsDragMult * gearDragMult * state.speed * state.speed;

  // Signed G-force calculation & G-LOC Blackout / Redout accumulation
  if (state.onGround) {
    state.loadG = 1.0;
    state.gLocBlackout = 0;
    state.gLocRedout = 0;
  } else {
    const bankCos = Math.max(0.26, Math.cos(state.bank));
    const turnG = Math.min(3.8, 1.0 / bankCos);
    const pitchG = state.pitchVel * (state.speed / 28) * 1.45;
    const targetG = THREE.MathUtils.clamp(turnG + pitchG, -3.5, 8.5);
    state.loadG = THREE.MathUtils.lerp(state.loadG || 1.0, targetG, Math.min(1, dt * 6.5));

    if (state.loadG > 4.5) {
      state.gLocBlackout = Math.min(1, (state.gLocBlackout || 0) + (state.loadG - 4.5) * 0.24 * dt);
    } else {
      state.gLocBlackout = Math.max(0, (state.gLocBlackout || 0) - 0.55 * dt);
    }

    if (state.loadG < -1.2) {
      state.gLocRedout = Math.min(1, (state.gLocRedout || 0) + (-1.2 - state.loadG) * 0.32 * dt);
    } else {
      state.gLocRedout = Math.max(0, (state.gLocRedout || 0) - 0.65 * dt);
    }
  }

  const inducedDragAccel = state.onGround
    ? 0
    : CFG.inducedTurnDragFactor * Math.max(0, Math.abs(state.loadG) - 1.05) * (state.speed / 120);

  const gravAccel = state.onGround ? 0 : CFG.gravity * Math.sin(state.pitch);
  let netAccel = thrustAccel - aeroDragAccel - inducedDragAccel - gravAccel;

  // Ground rolling friction, idle auto-braking & [B]/[Ctrl] wheel brakes
  if (state.onGround) {
    const rolling = state.speed > 0.2 ? CFG.groundRollFriction * CFG.gravity : 0;
    const braking = input.wheelBrake
      ? CFG.wheelBrakeDecel
      : state.targetThrottle <= 0.03
        ? CFG.idleAutoBrakeDecel
        : 0;
    netAccel -= rolling + braking;
  }

  state.speed = THREE.MathUtils.clamp(state.speed + netAccel * dt, 0, maxDiveMs);
  if (state.onGround && state.targetThrottle <= 0.02 && state.speed < 0.8) {
    state.speed = 0;
  }

  state.iasKmh = state.speed * 3.6;

  // 3. Control Authority & Continuous Aerodynamic Takeoff vs Airborne Flight
  const compFactor =
    state.iasKmh > 460 ? THREE.MathUtils.clamp(1 - (state.iasKmh - 460) / 360, 0.52, 1) : 1.0;
  const speedAuth = THREE.MathUtils.clamp(state.iasKmh / 260, 0.2, 1.15) * compFactor;

  if (state.onGround) {
    // Keep wings level on wheels until airborne
    state.bank *= Math.exp(-dt * 9);
    state.rollVel = 0;

    // Rudder / ground steering (A/D or Q/E or gentle mouse X)
    const steerCmd =
      (input.rudder || 0) !== 0
        ? input.rudder
        : Math.abs(input.roll || 0) > 0.02
          ? input.roll * 0.65
          : input.mouseAimActive
            ? input.mouseAimX * 0.42
            : 0;
    const steerAuth = THREE.MathUtils.clamp(state.speed / 28, 0, 1);
    state.yaw -= steerCmd * 0.44 * steerAuth * dt;

    // Progressive elevator authority (100-175 km/h) & continuous aerodynamic lift
    const elevAuth = THREE.MathUtils.clamp((state.iasKmh - 95) / 65, 0, 1);
    const manualPull = input.hasManualControl ? Math.max(0, input.pitch) : 0;
    const mousePull =
      !input.hasManualControl && input.mouseAimActive && input.mouseAimY < -0.1
        ? THREE.MathUtils.clamp((-input.mouseAimY - 0.1) / 0.6, 0, 1)
        : 0;
    const pullAmt = Math.max(manualPull, mousePull);

    // Smoothly rotate nose toward +8..+12 deg (0.14..0.21 rad) once elevator has authority
    const targetGroundPitch =
      elevAuth > 0.15 && pullAmt > 0.05
        ? pullAmt * elevAuth * 0.19
        : state.iasKmh > effectiveRotateKmh * 1.12
          ? 0.075
          : 0;
    state.pitch = THREE.MathUtils.lerp(state.pitch, targetGroundPitch, Math.min(1, dt * 2.6));
    state.pitchVel = 0;

    // Continuous progressive lift: lift = liftCoeff * v^2 * effectiveAoA
    const effectiveAoA = Math.max(0, state.pitch) + (state.flapsDown ? 0.045 : 0);
    const liftFactor =
      Math.pow(state.iasKmh / effectiveRotateKmh, 2) * (0.86 + effectiveAoA * 3.8);
    state.liftProgress = THREE.MathUtils.clamp((liftFactor - 0.72) / 0.35, 0, 1);

    // Smooth liftoff only when lift cleanly exceeds weight (zero vertical jump!)
    if (liftFactor >= 1.0 && state.pitch >= 0.055 && state.iasKmh >= CFG.minLiftOffKmh) {
      state.onGround = false;
      state.stallWarning = false;
      state.gearPromptTimer = 4.5;
    }
  } else {
    state.liftProgress = 1;
    // Weighty War Thunder RB flight control + Instructor Mouse Aim + soft G-limiter
    const baseRollRate = (real.rollRate || 1.75) * 0.86;
    const basePitchRate = (real.pitchRate || 0.85) * 0.86;
    const gLimiter =
      state.loadG > 4.6 ? THREE.MathUtils.clamp(1 - (state.loadG - 4.6) * 0.3, 0.34, 1) : 1.0;

    if (input.hasManualControl) {
      const rollIn = input.roll || 0;
      const pitchIn = input.pitch || 0;

      if (Math.abs(rollIn) > 0.02) {
        state.rollVel += (-rollIn * baseRollRate * 2.35 * speedAuth - state.rollVel * 3.4) * dt;
      } else {
        state.rollVel += (-state.bank * 0.42 - state.rollVel * 4.2) * dt;
      }

      if (Math.abs(pitchIn) > 0.02) {
        const pitchScale = pitchIn > 0 ? gLimiter : 1.0;
        state.pitchVel +=
          (pitchIn * basePitchRate * 2.05 * speedAuth * pitchScale - state.pitchVel * 3.9) * dt;
      } else {
        state.pitchVel += -state.pitchVel * 4.6 * dt;
      }
    } else if (input.mouseAimActive) {
      const mx = Math.abs(input.mouseAimX) > 0.03 ? input.mouseAimX : 0;
      const my = Math.abs(input.mouseAimY) > 0.03 ? input.mouseAimY : 0;

      const targetBank = THREE.MathUtils.clamp(
        -mx * FLIGHT.maxBankRad * 1.05,
        -FLIGHT.maxBankRad,
        FLIGHT.maxBankRad
      );
      state.rollVel += ((targetBank - state.bank) * 3.9 * speedAuth - state.rollVel * 4.2) * dt;

      const desiredPitchRate = -my * basePitchRate * 1.18 * speedAuth * (my < 0 ? gLimiter : 1.0);
      state.pitchVel += (desiredPitchRate - state.pitchVel) * Math.min(1, dt * 4.0);
    } else {
      state.rollVel += (-state.bank * 0.42 - state.rollVel * 4.6) * dt;
      state.pitchVel += -state.pitchVel * 4.6 * dt;
    }

    // Stall behavior below effectiveStallKmh
    state.stallWarning = state.iasKmh < effectiveStallKmh;
    if (state.stallWarning) {
      const deficit = THREE.MathUtils.clamp((effectiveStallKmh - state.iasKmh) / 45, 0.15, 1.2);
      state.pitchVel -= deficit * 0.95 * dt;
      state.rollVel += Math.sin(elapsed * 19) * deficit * 0.55 * dt;
    }

    // Dynamic Wind & Cloud / Ridge Air Turbulence (noticeable & alive, never fights manual aim unfairly)
    if (state.iasKmh > 120) {
      const windStr = windState ? windState.strength || 1.0 : 1.0;
      const ridgeH = getTerrainHeight(state.root.position.x, state.root.position.z);
      const aglNow = Math.max(0, state.root.position.y - Math.max(0, ridgeH));
      const ridgeProx = aglNow < 180 && ridgeH > 55 ? 1 - aglNow / 180 : 0;
      const turb = (0.08 + cloudDensity * 0.55 + ridgeProx * 0.35) * windStr;
      state.rollVel +=
        Math.sin(elapsed * 2.7 + 0.4) * Math.cos(elapsed * 4.3) * 0.14 * turb * dt;
      state.pitchVel +=
        Math.sin(elapsed * 3.1 + 1.1) * Math.cos(elapsed * 2.1) * 0.07 * turb * dt;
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
    const liftTurn = Math.sin(state.bank) * 0.64 * speedAuth;
    const rudderTurn = -(input.rudder || 0) * 0.2;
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

  // 6. Runway Ground Lock, Auto-Gear Retract, Multi-Point Impact & Non-Bouncy Touchdown
  const rawCenterH = getTerrainHeight(state.root.position.x, state.root.position.z);
  const groundY = Math.max(0, rawCenterH);
  const runwaySurfaceY = runwayInfo
    ? runwayInfo.y + (runwayInfo.surfaceOffset || 0.14)
    : groundY;
  const gearY = state.gearOffset || 1.4;
  const onRunwayPad =
    runwayInfo &&
    Math.abs(state.root.position.x - runwayInfo.x) <= runwayInfo.width * 0.72 &&
    Math.abs(state.root.position.z - runwayInfo.z) <= runwayInfo.length * 0.54;

  if (state.onGround) {
    state.runwayRollDist = (state.runwayRollDist || 0) + state.speed * dt;
    const padFloorY = onRunwayPad ? runwaySurfaceY : groundY;
    state.root.position.y = padFloorY + gearY;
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
    const refSurfaceY = onRunwayPad ? runwaySurfaceY : groundY;
    state.agl = Math.max(0, state.root.position.y - refSurfaceY);

    if (state.agl > 0 && state.agl < state.lowestAltitude) {
      state.lowestAltitude = state.agl;
    }

    // Auto-retract landing gear above 26m AGL (unless fixed-gear or manual toggle)
    if (!state.fixedGear && !state.manualGearOverride && state.gearDown && state.agl > CFG.autoGearRetractAgl) {
      state.gearDown = false;
    }
    // Auto-deploy gear when lining up slow & low over friendly runway
    if (!state.fixedGear && !state.gearDown && onRunwayPad && state.agl < 32 && state.iasKmh < 245) {
      state.gearDown = true;
    }

    state.pullUpWarning = state.agl < FLIGHT.seaSkimWarnAltitude && !onRunwayPad;

    // Multi-Point Impact Detection (belly/wheels, nose, left & right wingtips)
    const verticalSpeed = Math.sin(state.pitch) * state.speed;
    const climbingOffRunway =
      onRunwayPad && state.pitch >= 0.03 && verticalSpeed > 0.2 && Math.abs(state.bank) < 0.28;

    const activeBelly = state.gearDown || state.fixedGear ? gearY : state.bellyOffset || 0.8;
    const wingHalf = state.wingSpanHalf || 5.2;
    const noseLen = state.noseLength || 4.2;

    _qBank.setFromAxisAngle(_fwdAxis, state.bank);
    _qFull.copy(state.root.quaternion).multiply(_qBank);

    const contacts = [
      { name: 'belly', lx: 0, ly: -activeBelly, lz: 0 },
      { name: 'nose', lx: 0, ly: -0.25, lz: -noseLen },
      { name: 'wingL', lx: -wingHalf, ly: 0, lz: 0 },
      { name: 'wingR', lx: wingHalf, ly: 0, lz: 0 },
    ];

    let struck = null;
    for (const c of contacts) {
      if (c.name === 'belly' && climbingOffRunway) continue;
      _ptWorld.set(c.lx, c.ly, c.lz).applyQuaternion(_qFull).add(state.root.position);
      const ptOnPad =
        runwayInfo &&
        Math.abs(_ptWorld.x - runwayInfo.x) <= runwayInfo.width * 0.72 &&
        Math.abs(_ptWorld.z - runwayInfo.z) <= runwayInfo.length * 0.54;
      const rawH = getTerrainHeight(_ptWorld.x, _ptWorld.z);
      const surfY = ptOnPad ? runwaySurfaceY : Math.max(0, rawH);

      if (_ptWorld.y <= surfY + 0.18) {
        struck = { name: c.name, rawH, surfY, ptOnPad, obsReason: null };
        if (c.name !== 'belly') break; // wingtip/nose strike takes precedence
      } else if (checkObstacleCollision) {
        const obs = checkObstacleCollision(_ptWorld.x, _ptWorld.y, _ptWorld.z);
        if (obs?.hit) {
          struck = { name: c.name, rawH, surfY: obs.topY, ptOnPad: false, obsReason: obs.reason };
          break;
        }
      }
    }

    if (struck) {
      if (struck.obsReason) {
        state.crash(struck.obsReason, false);
      } else {
        const safeGear = state.gearDown || state.fixedGear;
        const isWaterStrike = !struck.ptOnPad && struck.rawH <= 0.15;
        const safeSeaplaneWater =
          state.gearType === 'seaplane' &&
          struck.name === 'belly' &&
          isWaterStrike &&
          verticalSpeed > -9.0 &&
          verticalSpeed <= 1.6 &&
          Math.abs(state.bank) <= 0.35 &&
          state.pitch >= -0.1 &&
          state.pitch <= 0.35 &&
          state.iasKmh < 210;
        const safeTouchdown =
          struck.name === 'belly' &&
          onRunwayPad &&
          safeGear &&
          verticalSpeed > -8.0 &&
          verticalSpeed <= 1.2 &&
          Math.abs(state.bank) <= 0.314 &&
          state.pitch >= -0.087 &&
          state.pitch <= 0.35 &&
          state.iasKmh < 240;

        if (safeSeaplaneWater) {
          state.root.position.y = Math.max(1.2, gearY);
          state.pitch = 0.04;
          state.pitchVel = 0;
          state.bank *= 0.4;
          state.speed *= 0.92;
          if (state.emitWaterSplash) state.emitWaterSplash(state.root.position.clone());
        } else if (safeTouchdown) {
          // Non-bouncy damped wheel touchdown
          state.onGround = true;
          state.gearDown = true;
          state.manualGearOverride = false;
          state.root.position.y = runwaySurfaceY + gearY;
          state.pitch = 0;
          state.pitchVel = 0;
          state.bank = 0;
          state.rollVel = 0;
          state.agl = 0;
          if (state.emitTouchdown) state.emitTouchdown(state.root.position.clone());
        } else {
          const isWater = !struck.ptOnPad && struck.rawH <= 0.15;
          const reason = struck.ptOnPad
            ? !safeGear
              ? 'GEAR-UP IMPACT'
              : 'HARD LANDING'
            : isWater
              ? 'WATER IMPACT'
              : 'TERRAIN IMPACT';
          state.root.position.y = Math.max(struck.surfY + 0.5, 0.5);
          state.crash(reason, isWater);
        }
      }
    }
  }
}
