// Unified War Thunder Mouse Aim + WASD Override + Persistent Shift/Ctrl Throttle + Mobile Touch Controls.

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.invertY = false;
    this.mouseFireLeft = false;
    this.mouseFireRight = false;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;

    this.toggleGearQueued = false;
    this.toggleFlapsQueued = false;
    this.cameraCycleQueued = false;
    this.helpToggleQueued = false;
    this.instrumentsToggleQueued = false;
    this.weatherCycleQueued = false;
    this.rtbConfirmQueued = false;
    this.wheelThrottleDelta = 0;

    // War Thunder Mouse Aim & Free-Look state
    this.mouseAimX = 0;
    this.mouseAimY = 0;
    this.mouseScreenX = window.innerWidth / 2;
    this.mouseScreenY = window.innerHeight / 2;
    this.mouseAimActive = false;
    this.freeLookDeltaX = 0;
    this.freeLookDeltaY = 0;
    this._lastPointerX = null;
    this._lastPointerY = null;

    this.touchPitch = 0;
    this.touchRoll = 0;
    this.touchBomb = false;
    this.touchGun = false;
    this.touchBoost = false; // THR+
    this.touchBrake = false; // THR-
    this.touchSliderThrottle = null;
    this.joystickPointerId = null;
    this.joystickOrigin = { x: 0, y: 0 };

    this.pausePressed = false;
    this.enabled = false;

    this._bindKeyboard();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.enabled) {
        // Prevent browser shortcuts / scroll interference when Shift or Ctrl is held during flight
        if (
          [
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
            'Space',
            'ShiftLeft',
            'ShiftRight',
            'ControlLeft',
            'ControlRight',
          ].includes(e.code) ||
          (e.ctrlKey &&
            ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyG', 'KeyV', 'KeyC', 'KeyU'].includes(e.code))
        ) {
          e.preventDefault();
        }
      }

      if (!this.keys.has(e.code)) {
        if (e.code === 'Escape' || e.code === 'KeyP') this.pausePressed = true;
        if (e.code === 'Space' && this.enabled) this.primaryTapQueued = true;
        if (e.code === 'KeyJ' && this.enabled) this.secondaryTapQueued = true;
        if (e.code === 'KeyG' && this.enabled) this.toggleGearQueued = true;
        if (e.code === 'KeyF' && this.enabled) this.toggleFlapsQueued = true;
        if (e.code === 'KeyV' && this.enabled) this.cameraCycleQueued = true;
        if (e.code === 'KeyH' && this.enabled) this.helpToggleQueued = true;
        if (e.code === 'KeyI' && this.enabled) this.instrumentsToggleQueued = true;
        if (e.code === 'KeyU' && this.enabled) this.weatherCycleQueued = true;
        if (e.code === 'Enter' && this.enabled) this.rtbConfirmQueued = true;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetTransient();
    });
  }

  resetTransient() {
    this.mouseFireLeft = false;
    this.mouseFireRight = false;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;
    this.toggleGearQueued = false;
    this.toggleFlapsQueued = false;
    this.cameraCycleQueued = false;
    this.helpToggleQueued = false;
    this.instrumentsToggleQueued = false;
    this.weatherCycleQueued = false;
    this.rtbConfirmQueued = false;
    this.wheelThrottleDelta = 0;
    this.freeLookDeltaX = 0;
    this.freeLookDeltaY = 0;
    this._lastPointerX = null;
    this._lastPointerY = null;
    this.touchBomb = false;
    this.touchGun = false;
    this.touchBoost = false;
    this.touchBrake = false;
    this.touchSliderThrottle = null;
    this.touchPitch = 0;
    this.touchRoll = 0;
    this.mouseAimX = 0;
    this.mouseAimY = 0;
    this.mouseAimActive = false;
  }

  bindCanvasPointer(canvas) {
    window.addEventListener('pointermove', (e) => {
      if (!this.enabled || e.pointerType === 'touch') return;
      const dx =
        typeof e.movementX === 'number' && Math.abs(e.movementX) > 0
          ? e.movementX
          : this._lastPointerX !== null
            ? e.clientX - this._lastPointerX
            : 0;
      const dy =
        typeof e.movementY === 'number' && Math.abs(e.movementY) > 0
          ? e.movementY
          : this._lastPointerY !== null
            ? e.clientY - this._lastPointerY
            : 0;
      this._lastPointerX = e.clientX;
      this._lastPointerY = e.clientY;

      if (this.keys.has('KeyC')) {
        this.freeLookDeltaX += dx;
        this.freeLookDeltaY += dy;
        return;
      }

      const hw = window.innerWidth / 2 || 1;
      const hh = window.innerHeight / 2 || 1;
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
      this.mouseAimX = Math.max(-1, Math.min(1, (e.clientX - hw) / (hw * 0.72)));
      this.mouseAimY = Math.max(-1, Math.min(1, (e.clientY - hh) / (hh * 0.72)));
      this.mouseAimActive = true;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.pointerType === 'touch') return;
      if (e.button === 0) {
        this.mouseFireLeft = true;
        this.primaryTapQueued = true;
      }
      if (e.button === 2) {
        this.mouseFireRight = true;
        this.secondaryTapQueued = true;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) this.mouseFireLeft = false;
      if (e.button === 2) this.mouseFireRight = false;
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        this.wheelThrottleDelta += -Math.sign(e.deltaY) * 0.06;
      },
      { passive: true }
    );

    canvas.addEventListener('contextmenu', (e) => {
      if (this.enabled) e.preventDefault();
    });
  }

  bindMobileControls(container) {
    if (!container) return;
    const stickZone = container.querySelector('#touch-joystick');
    const stickKnob = container.querySelector('#touch-knob');

    if (stickZone && stickKnob) {
      const maxRadius = 46;

      stickZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        stickZone.setPointerCapture(e.pointerId);
        this.joystickPointerId = e.pointerId;
        const rect = stickZone.getBoundingClientRect();
        this.joystickOrigin = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
        this._updateStick(e.clientX, e.clientY, maxRadius, stickKnob);
      });

      stickZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joystickPointerId) return;
        e.preventDefault();
        this._updateStick(e.clientX, e.clientY, maxRadius, stickKnob);
      });

      const releaseStick = (e) => {
        if (e.pointerId !== this.joystickPointerId) return;
        this.joystickPointerId = null;
        this.touchRoll = 0;
        this.touchPitch = 0;
        stickKnob.style.transform = 'translate(-50%, -50%)';
      };

      stickZone.addEventListener('pointerup', releaseStick);
      stickZone.addEventListener('pointercancel', releaseStick);
    }

    const bindHoldBtn = (selector, prop) => {
      const btn = container.querySelector(selector);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this[prop] = true;
        btn.classList.add('is-pressed');
      });
      const release = () => {
        this[prop] = false;
        btn.classList.remove('is-pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    };

    bindHoldBtn('#btn-touch-bomb', 'touchBomb');
    bindHoldBtn('#btn-touch-gun', 'touchGun');
    bindHoldBtn('#btn-touch-boost', 'touchBoost');
    bindHoldBtn('#btn-touch-brake', 'touchBrake');

    container.querySelector('#btn-touch-gear')?.addEventListener('click', () => {
      this.toggleGearQueued = true;
    });

    const slider = container.querySelector('#touch-throttle-slider');
    if (slider) {
      slider.addEventListener('input', () => {
        this.touchSliderThrottle = Number(slider.value) / 100;
      });
    }
  }

  _updateStick(clientX, clientY, maxRadius, knob) {
    const dx = clientX - this.joystickOrigin.x;
    const dy = clientY - this.joystickOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const nx = dist > 4 ? (Math.cos(angle) * clamped) / maxRadius : 0;
    const ny = dist > 4 ? (Math.sin(angle) * clamped) / maxRadius : 0;

    this.touchRoll = nx;
    this.touchPitch = -ny;
    knob.style.transform = `translate(calc(-50% + ${nx * maxRadius}px), calc(-50% + ${ny * maxRadius}px))`;
  }

  consumePause() {
    const was = this.pausePressed;
    this.pausePressed = false;
    return was;
  }

  consumeHelpToggle() {
    const was = this.helpToggleQueued;
    this.helpToggleQueued = false;
    return was;
  }

  consumeInstrumentsToggle() {
    const was = this.instrumentsToggleQueued;
    this.instrumentsToggleQueued = false;
    return was;
  }

  consumeCameraCycle() {
    const was = this.cameraCycleQueued;
    this.cameraCycleQueued = false;
    return was;
  }

  consumeWeatherCycle() {
    const was = this.weatherCycleQueued;
    this.weatherCycleQueued = false;
    return was;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (enabled && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (!enabled) {
      this.resetTransient();
    } else {
      this.mouseScreenX = window.innerWidth / 2;
      this.mouseScreenY = window.innerHeight / 2;
      this.mouseAimX = 0;
      this.mouseAimY = 0;
      this.mouseAimActive = false;
    }
  }

  getState(missionType) {
    if (!this.enabled) {
      return {
        pitch: 0,
        roll: 0,
        rudder: 0,
        hasManualControl: false,
        mouseAimX: 0,
        mouseAimY: 0,
        mouseAimActive: false,
        freeLookActive: false,
        freeLookDeltaX: 0,
        freeLookDeltaY: 0,
        throttleUp: false,
        throttleDown: false,
        wheelBrake: false,
        wheelThrottleDelta: 0,
        sliderThrottle: null,
        toggleGear: false,
        toggleFlaps: false,
        confirmRtb: false,
        fireBomb: false,
        fireGun: false,
      };
    }

    let kbPitch = 0;
    if (this.keys.has('KeyW')) kbPitch -= 1;
    if (this.keys.has('KeyS')) kbPitch += 1;
    if (this.keys.has('ArrowUp')) kbPitch += 1;
    if (this.keys.has('ArrowDown')) kbPitch -= 1;

    let kbRoll = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbRoll += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbRoll -= 1;

    let rudder = 0;
    if (this.keys.has('KeyE')) rudder += 1;
    if (this.keys.has('KeyQ')) rudder -= 1;

    const hasManualControl =
      Math.abs(kbPitch) > 0.01 ||
      Math.abs(kbRoll) > 0.01 ||
      Math.abs(this.touchPitch) > 0.01 ||
      Math.abs(this.touchRoll) > 0.01;

    const rawPitch = Math.max(-1, Math.min(1, kbPitch + this.touchPitch));
    const pitch = this.invertY ? -rawPitch : rawPitch;
    const roll = Math.max(-1, Math.min(1, kbRoll + this.touchRoll));

    const throttleUp =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost;
    const throttleDown =
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.touchBrake;
    const wheelBrake = this.keys.has('KeyB') || throttleDown;

    const freeLookActive = this.keys.has('KeyC');
    const freeLookDeltaX = this.freeLookDeltaX;
    const freeLookDeltaY = this.freeLookDeltaY;
    this.freeLookDeltaX = 0;
    this.freeLookDeltaY = 0;

    const wheelDelta = this.wheelThrottleDelta;
    this.wheelThrottleDelta = 0;

    const sliderVal = this.touchSliderThrottle;
    this.touchSliderThrottle = null;

    const toggleGear = this.toggleGearQueued;
    const toggleFlaps = this.toggleFlapsQueued;
    const confirmRtb = this.rtbConfirmQueued;
    this.toggleGearQueued = false;
    this.toggleFlapsQueued = false;
    this.cameraCycleQueued = false;
    this.helpToggleQueued = false;
    this.instrumentsToggleQueued = false;
    this.weatherCycleQueued = false;
    this.rtbConfirmQueued = false;

    const primaryTap = this.primaryTapQueued;
    const secondaryTap = this.secondaryTapQueued;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;

    const spaceHeld = this.keys.has('Space');
    const lmbHeld = this.mouseFireLeft;
    const rmbHeld = this.mouseFireRight;
    const jHeld = this.keys.has('KeyJ');

    const isAirMission =
      missionType === 'AIR_INTERCEPT' || missionType === 'AIRFIELD_DEFENSE';
    const fireGun =
      lmbHeld ||
      jHeld ||
      this.touchGun ||
      (isAirMission && (spaceHeld || primaryTap)) ||
      (!isAirMission && secondaryTap);
    const cleanBomb =
      !isAirMission && (spaceHeld || rmbHeld || this.touchBomb || (primaryTap && !lmbHeld));

    return {
      pitch,
      roll,
      rudder,
      hasManualControl,
      mouseAimX: this.mouseAimX,
      mouseAimY: this.invertY ? -this.mouseAimY : this.mouseAimY,
      mouseAimActive: freeLookActive ? false : this.mouseAimActive,
      freeLookActive,
      freeLookDeltaX,
      freeLookDeltaY,
      throttleUp,
      throttleDown,
      wheelBrake,
      wheelThrottleDelta: wheelDelta,
      sliderThrottle: sliderVal,
      toggleGear,
      toggleFlaps,
      confirmRtb,
      fireBomb: cleanBomb,
      fireGun,
    };
  }
}
