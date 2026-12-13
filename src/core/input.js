// Unified War Thunder Mouse Aim + WASD Override + Mouse-Wheel Throttle + Mobile Touch Input Layer.
// Moving the mouse steers the white Mouse Aim circle smoothly; pressing WASD overrides directly.

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.invertY = false;
    this.mouseFireLeft = false;
    this.mouseFireRight = false;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;

    // War Thunder Mouse Aim state
    this.mouseAimX = 0; // Normalized [-1, 1] left..right
    this.mouseAimY = 0; // Normalized [-1, 1] top..bottom
    this.mouseScreenX = window.innerWidth / 2;
    this.mouseScreenY = window.innerHeight / 2;
    this.mouseAimActive = false;
    this.throttleTarget = 0.85; // 0.3 (Brake) .. 1.1 (WEP)

    this.touchPitch = 0;
    this.touchRoll = 0;
    this.touchBomb = false;
    this.touchGun = false;
    this.touchBoost = false;
    this.touchBrake = false;
    this.joystickPointerId = null;
    this.joystickOrigin = { x: 0, y: 0 };

    this.pausePressed = false;
    this.enabled = false;

    this._bindKeyboard();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.enabled) e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        if (e.code === 'Escape' || e.code === 'KeyP') this.pausePressed = true;
        if (e.code === 'Space' && this.enabled) this.primaryTapQueued = true;
        if ((e.code === 'KeyF' || e.code === 'KeyJ') && this.enabled) this.secondaryTapQueued = true;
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
    this.touchBomb = false;
    this.touchGun = false;
    this.touchBoost = false;
    this.touchBrake = false;
    this.touchPitch = 0;
    this.touchRoll = 0;
    this.mouseAimX = 0;
    this.mouseAimY = 0;
    this.mouseAimActive = false;
  }

  bindCanvasPointer(canvas) {
    window.addEventListener('pointermove', (e) => {
      if (!this.enabled || e.pointerType === 'touch') return;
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
        this.throttleTarget = Math.max(0.3, Math.min(1.1, this.throttleTarget - Math.sign(e.deltaY) * 0.08));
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
      this.throttleTarget = 0.85;
    }
  }

  getState(missionType) {
    if (!this.enabled) {
      return {
        pitch: 0,
        roll: 0,
        hasManualControl: false,
        mouseAimX: 0,
        mouseAimY: 0,
        mouseAimActive: false,
        throttle: 0.82,
        boost: false,
        brake: false,
        fireBomb: false,
        fireGun: false,
      };
    }

    let kbPitch = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbPitch += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbPitch -= 1;

    let kbRoll = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbRoll += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbRoll -= 1;

    const hasManualControl =
      Math.abs(kbPitch) > 0.01 ||
      Math.abs(kbRoll) > 0.01 ||
      Math.abs(this.touchPitch) > 0.01 ||
      Math.abs(this.touchRoll) > 0.01;

    const rawPitch = Math.max(-1, Math.min(1, kbPitch + this.touchPitch));
    const pitch = this.invertY ? -rawPitch : rawPitch;
    const roll = Math.max(-1, Math.min(1, kbRoll + this.touchRoll));

    const boost =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost || this.throttleTarget > 1.02;
    const brake =
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyC') ||
      this.touchBrake ||
      this.throttleTarget < 0.45;

    const primaryTap = this.primaryTapQueued;
    const secondaryTap = this.secondaryTapQueued;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;

    const spaceHeld = this.keys.has('Space');
    const lmbHeld = this.mouseFireLeft;
    const rmbHeld = this.mouseFireRight;
    const fHeld = this.keys.has('KeyF') || this.keys.has('KeyJ');

    // Left Mouse Button always fires cannons; Space/Right Click drops bombs in Naval Strike!
    const isAirMission = missionType === 'AIR_INTERCEPT';
    const fireGun = lmbHeld || fHeld || this.touchGun || (isAirMission && (spaceHeld || primaryTap)) || (!isAirMission && secondaryTap);
    const fireBomb = !isAirMission && (spaceHeld || rmbHeld || this.touchBomb || primaryTap);

    // Note: if Left Click was tapped in Naval Strike, fire cannons cleanly; only Space/RMB drops bomb
    const cleanBomb = !isAirMission && (spaceHeld || rmbHeld || this.touchBomb || (primaryTap && !lmbHeld));

    return {
      pitch,
      roll,
      hasManualControl,
      mouseAimX: this.mouseAimX,
      mouseAimY: this.invertY ? -this.mouseAimY : this.mouseAimY,
      mouseAimActive: this.mouseAimActive,
      throttle: boost ? 1.1 : brake ? 0.35 : this.throttleTarget,
      boost,
      brake,
      fireBomb: cleanBomb,
      fireGun,
    };
  }
}
