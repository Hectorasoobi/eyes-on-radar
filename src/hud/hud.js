// Combat HUD: English avionics (IAS, ALT, HDG, HP, BOMB/GUN), 3D-projected target diamonds,
// off-screen edge arrows, 1940s Optical Lead Indicators, Hitmarker X, Turkish Kule/GCI Radio Box,
// GTA V transition flash vignette, and responsive Mobile Touch Controls.

import * as THREE from 'three';
import { MISSION_TYPES } from '../config.js';

export class CombatHud {
  constructor(rootEl, { onPause, onToggleMute }) {
    this.root = rootEl;
    this.onPause = onPause;
    this.onToggleMute = onToggleMute;

    this.el = null;
    this.markersLayer = null;
    this.hitmarkerTimer = 0;
    this.radioTimer = 0;
    this.forceMobileControls = false;

    this._projVec = new THREE.Vector3();
    this._leadVec = new THREE.Vector3();
  }

  mount(missionType, isMuted) {
    const isTouch =
      this.forceMobileControls ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth < 860;

    const controlHint =
      missionType === MISSION_TYPES.NAVAL_STRIKE
        ? 'WASD/Ok: Uçuş · SPACE/Sol Tık: BOMBA · F/Sağ Tık: TÜFEK · SHIFT: TAM GAZ · Q/E: TAKLA'
        : 'WASD/Ok: Uçuş · SPACE/Sol Tık: KANAT TOPU · SHIFT: TAM GAZ · CTRL: FREN · Q/E: TAKLA';

    this.root.innerHTML = `
      <div class="combat-hud">
        <!-- Dynamic 3D-Projected Target Markers & Lead Indicators -->
        <div class="markers-layer" id="markers-layer"></div>

        <!-- Center Optical Gunsight & Hitmarker -->
        <div class="center-sight">
          <div class="gunsight-ring"></div>
          <div class="gunsight-dot"></div>
          <div class="hitmarker" id="hud-hitmarker"></div>
        </div>

        <!-- Top Bar: Mission Objective & Quick Buttons -->
        <div class="hud-top">
          <div class="hud-card hud-mission-pill">
            <span class="hud-kicker">${missionType === MISSION_TYPES.NAVAL_STRIKE ? 'NAVAL STRIKE' : 'AIR INTERCEPT'}</span>
            <div class="hud-obj-row">
              <span>TGT: <strong id="hud-tgt-count">0/0</strong></span>
              <span>TIME: <strong id="hud-timer">00:00</strong></span>
            </div>
          </div>

          <div class="hud-card hud-compass">
            <span>HDG</span>
            <strong id="hud-hdg">000°</strong>
          </div>

          <div class="hud-actions">
            <button class="btn btn--sm" id="hud-btn-mute" type="button">${isMuted ? 'SES: KAPALI' : 'SES: AÇIK'}</button>
            <button class="btn btn--sm" id="hud-btn-pause" type="button">DURAKLAT</button>
          </div>
        </div>

        <!-- Center Warning Stack -->
        <div class="hud-warnings" id="hud-warnings"></div>

        <!-- 1940s Turkish GCI / Kule Radio Comms Box -->
        <div class="hud-radio" id="hud-radio">
          <img class="hud-radio-avatar" src="./images/radar-operator.jpg" alt="Kartal Kule Operatörü" />
          <div class="hud-radio-body">
            <div class="hud-radio-header">
              <span class="radio-dot"></span>
              <span>KARTAL KULE · AM TELSİZ</span>
            </div>
            <div class="hud-radio-text" id="hud-radio-text">Telsiz hattı hazır.</div>
          </div>
        </div>

        <!-- Bottom-Left English Avionics Readout -->
        <div class="hud-avionics hud-card">
          <div class="avionics-grid">
            <div><span>IAS</span><strong id="hud-ias">000</strong><small>KTS</small></div>
            <div><span>ALT</span><strong id="hud-alt">000</strong><small>M</small></div>
            <div><span>WPN</span><strong id="hud-wpn">RDY</strong><small>${missionType === MISSION_TYPES.NAVAL_STRIKE ? 'BOMB' : 'GUNS'}</small></div>
          </div>
          <div class="hp-row">
            <span>HULL</span>
            <div class="hp-track"><div class="hp-fill" id="hud-hp-fill" style="width:100%"></div></div>
            <strong id="hud-hp-val">100</strong>
          </div>
          <div class="hud-hint">${controlHint}</div>
        </div>

        <!-- Mobile Multi-Touch Flight Controls -->
        <div class="mobile-controls ${isTouch ? 'is-visible' : ''}" id="mobile-controls">
          <div class="touch-joystick" id="touch-joystick">
            <div class="touch-knob" id="touch-knob"></div>
          </div>
          <div class="touch-buttons">
            <button class="touch-btn touch-btn--sub" id="btn-touch-boost" type="button">BOOST</button>
            <button class="touch-btn touch-btn--sub" id="btn-touch-brake" type="button">BRAKE</button>
            <button class="touch-btn touch-btn--gun" id="btn-touch-gun" type="button">GUN</button>
            <button class="touch-btn touch-btn--bomb" id="btn-touch-bomb" type="button">BOMB</button>
          </div>
        </div>
      </div>
    `;

    this.el = this.root.querySelector('.combat-hud');
    this.markersLayer = this.root.querySelector('#markers-layer');

    this.root.querySelector('#hud-btn-pause')?.addEventListener('click', () => this.onPause?.());
    this.root.querySelector('#hud-btn-mute')?.addEventListener('click', (e) => {
      const muted = this.onToggleMute?.();
      e.currentTarget.textContent = muted ? 'SES: KAPALI' : 'SES: AÇIK';
    });

    return this.root.querySelector('#mobile-controls');
  }

  triggerHitmarker() {
    this.hitmarkerTimer = 0.22;
    const hm = this.root.querySelector('#hud-hitmarker');
    if (hm) hm.classList.add('is-active');
  }

  showRadioMessage(text) {
    const box = this.root.querySelector('#hud-radio');
    const txt = this.root.querySelector('#hud-radio-text');
    if (!box || !txt) return;
    txt.textContent = text;
    box.classList.add('is-visible');
    this.radioTimer = 5.5;
  }

  update(dt, { aircraft, camera, missionManager, weapons }) {
    if (!this.el) return;

    // 1. Basic Avionics
    const iasEl = this.root.querySelector('#hud-ias');
    const altEl = this.root.querySelector('#hud-alt');
    const hdgEl = this.root.querySelector('#hud-hdg');
    const wpnEl = this.root.querySelector('#hud-wpn');
    const hpFill = this.root.querySelector('#hud-hp-fill');
    const hpVal = this.root.querySelector('#hud-hp-val');
    const tgtEl = this.root.querySelector('#hud-tgt-count');
    const timerEl = this.root.querySelector('#hud-timer');

    if (iasEl) iasEl.textContent = String(Math.round(aircraft.speed * 5.2)).padStart(3, '0');
    if (altEl) altEl.textContent = String(Math.max(0, Math.round(aircraft.root.position.y * 4))).padStart(3, '0');
    if (hdgEl) hdgEl.textContent = `${String(Math.round(aircraft.getHeadingDegrees())).padStart(3, '0')}°`;

    if (wpnEl) {
      if (missionManager.missionType === MISSION_TYPES.NAVAL_STRIKE) {
        wpnEl.textContent = weapons.bombCooldown <= 0.05 ? 'RDY' : `${weapons.bombCooldown.toFixed(1)}s`;
        wpnEl.style.color = weapons.ccipLocked
          ? 'var(--danger-red)'
          : weapons.bombCooldown <= 0.05
            ? 'var(--phosphor-green)'
            : 'var(--amber-gold)';
      } else {
        wpnEl.textContent = 'LIVE';
        wpnEl.style.color = 'var(--phosphor-green)';
      }
    }

    const hpPct = Math.max(0, Math.round((aircraft.hp / aircraft.maxHp) * 100));
    if (hpFill) {
      hpFill.style.width = `${hpPct}%`;
      hpFill.style.background =
        hpPct < 30 ? 'var(--danger-red)' : hpPct < 60 ? 'var(--amber-gold)' : 'var(--phosphor-green)';
    }
    if (hpVal) hpVal.textContent = String(Math.round(aircraft.hp));

    if (tgtEl) {
      tgtEl.textContent = `${missionManager.destroyedCount}/${missionManager.totalTargets}`;
    }

    if (timerEl) {
      const sec = Math.floor(missionManager.elapsedTime);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      timerEl.textContent = `${mm}:${ss}`;
    }

    // 2. Warnings Stack
    const warnBox = this.root.querySelector('#hud-warnings');
    if (warnBox) {
      const warns = [];
      if (aircraft.pullUpWarning) warns.push('<div class="warn-chip warn-chip--red">PULL UP · İRTİFA DÜŞÜK!</div>');
      if (aircraft.outOfBoundsWarning) warns.push('<div class="warn-chip warn-chip--amber">RETURN TO COMBAT ZONE</div>');
      if (weapons.ccipLocked) warns.push('<div class="warn-chip warn-chip--green">CCIP LOCK · BOMBA BIRAK (SPACE)</div>');
      warnBox.innerHTML = warns.join('');
    }

    // 3. Hitmarker & Radio Timers
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) {
        this.root.querySelector('#hud-hitmarker')?.classList.remove('is-active');
      }
    }

    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) {
        this.root.querySelector('#hud-radio')?.classList.remove('is-visible');
      }
    }

    // 4. Project Live 3D Enemy Markers, Off-screen Edge Arrows & Air Lead Indicators
    if (this.markersLayer) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const targets = missionManager.getActiveTargets();
      let html = '';

      for (const t of targets) {
        if (!t.alive) continue;
        const dist = Math.round(aircraft.root.position.distanceTo(t.position));
        this._projVec.copy(t.position).add(new THREE.Vector3(0, t.isAir ? 4 : 9, 0));
        this._projVec.project(camera);

        const inFront = this._projVec.z < 1;
        let sx = (this._projVec.x * 0.5 + 0.5) * w;
        let sy = (-this._projVec.y * 0.5 + 0.5) * h;

        const onScreen = inFront && sx > 28 && sx < w - 28 && sy > 28 && sy < h - 28;
        if (onScreen) {
          const hpFrac = Math.max(0, Math.round((t.hp / t.maxHp) * 100));
          html += `
            <div class="tgt-box ${t.isBoss ? 'tgt-box--boss' : ''}" style="left:${sx.toFixed(1)}px; top:${sy.toFixed(1)}px;">
              <div class="tgt-diamond"></div>
              <div class="tgt-label">${t.name} · ${dist}m</div>
              <div class="tgt-hp"><span style="width:${hpFrac}%"></span></div>
            </div>
          `;

          // 1940s Optical Lead Indicator Ring for Air Intercept targets!
          if (t.isAir && dist < 380) {
            const leadWorld = weapons.computeLeadPoint(aircraft.root.position, t);
            this._leadVec.copy(leadWorld).project(camera);
            if (this._leadVec.z < 1) {
              const lx = (this._leadVec.x * 0.5 + 0.5) * w;
              const ly = (-this._leadVec.y * 0.5 + 0.5) * h;
              html += `
                <div class="lead-ring" style="left:${lx.toFixed(1)}px; top:${ly.toFixed(1)}px;" title="Öngörü Nişangahı">
                  <span></span>
                </div>
              `;
            }
          }
        } else {
          // Off-screen directional edge arrow pointing toward the enemy!
          if (!inFront) {
            sx = w - sx;
            sy = h - sy;
          }
          const dx = sx - w / 2;
          const dy = sy - h / 2;
          const angle = Math.atan2(dy, dx);
          const margin = 36;
          const ex = Math.max(margin, Math.min(w - margin, w / 2 + Math.cos(angle) * (w / 2 - margin)));
          const ey = Math.max(margin + 40, Math.min(h - margin, h / 2 + Math.sin(angle) * (h / 2 - margin)));
          const deg = (angle * 180) / Math.PI + 90;
          html += `
            <div class="offscreen-arrow" style="left:${ex.toFixed(1)}px; top:${ey.toFixed(1)}px; transform:translate(-50%,-50%) rotate(${deg.toFixed(1)}deg);"></div>
          `;
        }
      }

      this.markersLayer.innerHTML = html;
    }
  }
}
