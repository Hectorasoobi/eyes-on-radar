// Unified PC (Keyboard + Mouse) and Mobile (Multi-touch Virtual Joystick + Action Buttons) input layer.
// Flight and Weapons modules read only normalized axes and flags — zero platform branching.

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.invertY = false;
    this.mouseFireLeft = false;
    this.mouseFireRight = false;

    // Virtual mobile joystick state
    this.touchPitch = 0;
    this.touchTurn = 0;
    this.touchBomb = false;
    this.touchGun = false;
    this.touchBoost = false;
    this.touchBrake = false;
    this.joystickPointerId = null;
    this.joystickOrigin = { x: 0, y: 0 };

    this.rollImpulse = 0;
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
        if (e.code === 'KeyQ') this.rollImpulse = 1;
        if (e.code === 'KeyE') this.rollImpulse = -1;
        if (e.code === 'Escape' || e.code === 'KeyP') this.pausePressed = true;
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
      this.touchTurn = 0;
    });
  }

  bindCanvasPointer(canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.pointerType === 'touch') return;
      if (e.button === 0) this.mouseFireLeft = true;
      if (e.button === 2) this.mouseFireRight = true;
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) this.mouseFireLeft = false;
      if (e.button === 2) this.mouseFireRight = false;
    });

    canvas.addEventListener('contextmenu', (e) => {
      if (this.enabled) e.preventDefault();
    });
  }

  // Binds the responsive mobile touch overlay elements rendered inside the Combat HUD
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
        this.touchTurn = 0;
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

    this.touchTurn = nx;
    // Pushing joystick up -> negative dy -> climb (+pitch) unless invertY is active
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
    if (!enabled) {
      this.mouseFireLeft = false;
      this.mouseFireRight = false;
      this.touchBomb = false;
      this.touchGun = false;
      this.touchBoost = false;
      this.touchBrake = false;
      this.touchPitch = 0;
      this.touchTurn = 0;
    }
  }

  getState(missionType) {
    if (!this.enabled) {
      return {
        pitch: 0,
        turn: 0,
        boost: false,
        brake: false,
        fireBomb: false,
        fireGun: false,
        rollImpulse: 0,
      };
    }

    let kbPitch = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbPitch += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbPitch -= 1;

    let kbTurn = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbTurn += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbTurn -= 1;

    const rawPitch = Math.max(-1, Math.min(1, kbPitch + this.touchPitch));
    const pitch = this.invertY ? -rawPitch : rawPitch;
    const turn = Math.max(-1, Math.min(1, kbTurn + this.touchTurn));

    const boost =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost;
    const brake =
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyC') ||
      this.touchBrake;

    const primaryFire = this.keys.has('Space') || this.mouseFireLeft;
    const secondaryFire = this.keys.has('KeyF') || this.keys.has('KeyJ') || this.mouseFireRight;

    // In Air Intercept, Space/Left-Click conveniently fires guns so non-gamer players never get confused!
    const isAirMission = missionType === 'AIR_INTERCEPT';
    const fireBomb = isAirMission ? this.touchBomb : primaryFire || this.touchBomb;
    const fireGun = isAirMission
      ? primaryFire || secondaryFire || this.touchGun
      : secondaryFire || this.touchGun;

    const rollImpulse = this.rollImpulse;
    this.rollImpulse = 0;

    return {
      pitch,
      turn,
      boost,
      brake,
      fireBomb,
      fireGun,
      rollImpulse,
    };
  }
}
