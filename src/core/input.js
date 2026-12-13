// Unified WASD + Mouse + Mobile Touch Input Layer.
// Primary flight controls use WASD (W/S elevator pitch, A/D aileron roll), with Arrow keys mirrored.

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.invertY = false;
    this.mouseFireLeft = false;
    this.mouseFireRight = false;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;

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
      this.mouseFireLeft = false;
      this.mouseFireRight = false;
      this.touchBomb = false;
      this.touchGun = false;
      this.touchBoost = false;
      this.touchBrake = false;
      this.touchPitch = 0;
      this.touchRoll = 0;
    });
  }

  bindCanvasPointer(canvas) {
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
    }
  }

  getState(missionType) {
    if (!this.enabled) {
      return {
        pitch: 0,
        roll: 0,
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

    const rawPitch = Math.max(-1, Math.min(1, kbPitch + this.touchPitch));
    const pitch = this.invertY ? -rawPitch : rawPitch;
    const roll = Math.max(-1, Math.min(1, kbRoll + this.touchRoll));

    const boost =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost;
    const brake =
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyC') ||
      this.touchBrake;

    const primaryTap = this.primaryTapQueued;
    const secondaryTap = this.secondaryTapQueued;
    this.primaryTapQueued = false;
    this.secondaryTapQueued = false;

    const primaryFire = this.keys.has('Space') || this.mouseFireLeft || primaryTap;
    const secondaryFire =
      this.keys.has('KeyF') || this.keys.has('KeyJ') || this.mouseFireRight || secondaryTap;

    const isAirMission = missionType === 'AIR_INTERCEPT';
    const fireBomb = isAirMission ? this.touchBomb : primaryFire || this.touchBomb;
    const fireGun = isAirMission
      ? primaryFire || secondaryFire || this.touchGun
      : secondaryFire || this.touchGun;

    return {
      pitch,
      roll,
      boost,
      brake,
      fireBomb,
      fireGun,
    };
  }
}
