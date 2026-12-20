// Authentic War Thunder Realistic Battles Combat HUD (16km Multi-Theater + Runway Takeoff):
// - Top-left crisp JetBrains Mono telemetry: THR (0%-100%/WEP + Heat bar), IAS (km/h), ALT (m), HDG,
//   plus GEAR / FLAPS / STALL / WEP HEAT status badges.
// - Runway takeoff prompt: HOLD [SHIFT] TO INCREASE THROTTLE — ROTATE AT 160 KM/H.
// - Live 16km circular minimap showing friendly runway heading, objective markers, allies & hostiles.
// - Dual Mouse Aim Circle + Bore Crosshair + CCIP / Optical Lead indicators + Mobile Throttle Slider.

import * as THREE from 'three';
import { MISSION_TYPES, WORLD } from '../config.js';
import { sampleTheaterHeight, THEATERS } from '../world/MapGenerator.js';

const INST_BASE = `${import.meta.env.BASE_URL}textures/instruments/`;

function bakeMinimapBase(theaterId = 'PACIFIC_ATOLL') {
  const size = 136;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
  ctx.clip();

  const img = ctx.createImageData(size, size);
  const halfWorld = WORLD.halfTheater;
  const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;

  for (let py = 0; py < size; py += 1) {
    const wz = ((py / size) * 2 - 1) * halfWorld;
    for (let px = 0; px < size; px += 1) {
      const wx = ((px / size) * 2 - 1) * halfWorld;
      const h = sampleTheaterHeight(theaterId, wx, wz);
      const idx = (py * size + px) * 4;
      if (spec.hasOcean && h <= 0) {
        img.data[idx] = 20;
        img.data[idx + 1] = 52;
        img.data[idx + 2] = 88;
      } else if (theaterId === 'EL_ALAMEIN') {
        img.data[idx] = h > 90 ? 132 : 178;
        img.data[idx + 1] = h > 90 ? 102 : 142;
        img.data[idx + 2] = h > 90 ? 68 : 92;
      } else if (theaterId === 'BOSPHORUS_CITY') {
        if (h < 4) {
          img.data[idx] = 160;
          img.data[idx + 1] = 146;
          img.data[idx + 2] = 122;
        } else if (h < 125) {
          img.data[idx] = 146;
          img.data[idx + 1] = 126;
          img.data[idx + 2] = 106;
        } else {
          img.data[idx] = 74;
          img.data[idx + 1] = 100;
          img.data[idx + 2] = 62;
        }
      } else if (h > 220) {
        img.data[idx] = 175;
        img.data[idx + 1] = 186;
        img.data[idx + 2] = 196;
      } else {
        img.data[idx] = 64;
        img.data[idx + 1] = 92;
        img.data[idx + 2] = 58;
      }
      img.data[idx + 3] = 225;
    }
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, cx * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  return off;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function bearingToCardinal(dx, dz) {
  const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  return CARDINALS[Math.round(deg / 45) % 8];
}

function objectiveLabelForMission(missionType) {
  switch (missionType) {
    case MISSION_TYPES.AIRFIELD_DEFENSE:
      return 'INTERCEPT RAIDERS';
    case MISSION_TYPES.NAVAL_STRIKE:
      return 'NAVAL CONVOY';
    case MISSION_TYPES.CAS_GROUND:
      return 'ARMORED COLUMN';
    case MISSION_TYPES.AIR_INTERCEPT:
      return 'BOMBER WING';
    case MISSION_TYPES.DEPOT_RAID:
      return 'RADAR COMPLEX';
    default:
      return 'HOSTILE SECTOR';
  }
}

export class CombatHud {
  constructor(rootEl, { onPause, onToggleMute, onCycleCamera }) {
    this.root = rootEl;
    this.onPause = onPause;
    this.onToggleMute = onToggleMute;
    this.onCycleCamera = onCycleCamera;

    this.el = null;
    this.markersLayer = null;
    this.minimapCanvas = null;
    this.minimapCtx = null;
    this.theaterId = 'PACIFIC_ATOLL';
    this.minimapBase = bakeMinimapBase('PACIFIC_ATOLL');

    this.hitmarkerTimer = 0;
    this.hitCamTimer = 0;
    this.eventBannerTimer = 0;
    this.damageSmudge = 0;
    this.instrumentsVisible = true;
    this.forceMobileControls = false;

    this._projVec = new THREE.Vector3();
    this._leadVec = new THREE.Vector3();
    this._boreWorld = new THREE.Vector3();
  }

  setTheater(theaterId, forceRebake = false) {
    if (!forceRebake && this.theaterId === theaterId && this.minimapBase) return;
    this.theaterId = theaterId || 'PACIFIC_ATOLL';
    this.minimapBase = bakeMinimapBase(this.theaterId);
  }

  invalidateTheaterCache(theaterId) {
    if (!theaterId || theaterId === this.theaterId) {
      this.minimapBase = bakeMinimapBase(this.theaterId);
    }
  }

  mount(missionType, isMuted) {
    const isTouch =
      this.forceMobileControls ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth < 860;

    const isStrike =
      missionType === MISSION_TYPES.NAVAL_STRIKE ||
      missionType === MISSION_TYPES.CAS_GROUND ||
      missionType === MISSION_TYPES.DEPOT_RAID;

    const controlHint = isStrike
      ? 'SHIFT/CTRL: Throttle · WASD: Flight · SPACE/RMB: Bomb · [V] Cam · [C] Look · [F] Flaps · [I] Dials · [H] Help'
      : 'SHIFT/CTRL: Throttle · WASD: Flight · LMB/SPACE: Guns · [V] Cam · [C] Look · [F] Flaps · [I] Dials · [H] Help';

    this.damageSmudge = 0;

    this.root.innerHTML = `
      <div class="combat-hud">
        <div class="wep-speedlines" id="wep-speedlines" aria-hidden="true"></div>
        <div class="hud-cloud-veil" id="hud-cloud-veil" aria-hidden="true"></div>
        <div class="hud-gloc-vignette" id="hud-gloc-vignette" aria-hidden="true"></div>
        <div class="hud-damage-smudge" id="hud-damage-smudge" aria-hidden="true"></div>
        <div class="markers-layer" id="markers-layer"></div>

        <!-- War Thunder Dual Mouse Aim Circle + Bore Crosshair Connector -->
        <svg class="aim-overlay" id="aim-overlay" aria-hidden="true">
          <line id="aim-connector" x1="50%" y1="50%" x2="50%" y2="50%" stroke="rgba(255,255,255,0.28)" stroke-width="1.2" stroke-dasharray="4 4" />
        </svg>

        <div class="mouse-aim-circle ${isTouch ? 'is-hidden' : ''}" id="mouse-aim-circle"></div>

        <div class="bore-sight" id="bore-sight">
          <div class="bore-plus" id="bore-plus"></div>
          <div class="hitmarker" id="hud-hitmarker"></div>
        </div>

        <!-- 1940s WW2 Revi Reflector Gunsight ([V] 3D Cockpit View) -->
        <div class="hud-reflector-sight" id="hud-reflector-sight" aria-hidden="true">
          <svg viewBox="0 0 120 120" width="120" height="120">
            <circle cx="60" cy="60" r="44" fill="none" stroke="#ffbe55" stroke-width="1.5" stroke-opacity="0.85" />
            <circle cx="60" cy="60" r="18" fill="none" stroke="#ffbe55" stroke-width="1.2" stroke-opacity="0.72" />
            <line x1="60" y1="8" x2="60" y2="22" stroke="#ffbe55" stroke-width="1.6" />
            <line x1="60" y1="98" x2="60" y2="112" stroke="#ffbe55" stroke-width="1.6" />
            <line x1="8" y1="60" x2="22" y2="60" stroke="#ffbe55" stroke-width="1.6" />
            <line x1="98" y1="60" x2="112" y2="60" stroke="#ffbe55" stroke-width="1.6" />
            <line x1="28" y1="60" x2="40" y2="60" stroke="#ffbe55" stroke-width="1.1" stroke-opacity="0.75" />
            <line x1="80" y1="60" x2="92" y2="60" stroke="#ffbe55" stroke-width="1.1" stroke-opacity="0.75" />
            <circle cx="60" cy="60" r="2.2" fill="#ffd98a" />
          </svg>
        </div>

        <!-- Optical Norden / Lotfe Bomb Sight Overlay ([V] Bomber/Patrol View) -->
        <div class="hud-bombsight" id="hud-bombsight" aria-hidden="true" style="display:none">
          <div class="hud-bombsight-ring"></div>
          <div class="hud-bombsight-v"></div>
          <div class="hud-bombsight-h"></div>
          <div class="hud-bombsight-meta" id="hud-bombsight-meta">OPTICAL BOMBSIGHT · ALT 0M</div>
        </div>

        <!-- Top-Left War Thunder RB Crisp Telemetry + Minimal Objective Tracker -->
        <div class="wt-topleft-stack">
          <div class="wt-telemetry">
            <div class="wt-tel-row"><span>THR</span><strong id="hud-thr">0%</strong></div>
            <div class="wt-wep-heat-track" id="hud-wep-wrap"><div class="wt-wep-heat-fill" id="hud-wep-heat" style="width:0%"></div></div>
            <div class="wt-tel-row"><span>IAS</span><strong id="hud-ias">0 km/h</strong></div>
            <div class="wt-tel-row"><span>ALT</span><strong id="hud-alt">0 m</strong></div>
            <div class="wt-tel-row"><span>HDG</span><strong id="hud-hdg">000°</strong></div>
            <div class="wt-tel-row"><span>GUNS</span><strong id="hud-guns">LIVE</strong></div>
            <div class="wt-wep-heat-track" id="hud-gun-wrap" title="Gun Barrel Heat"><div class="wt-wep-heat-fill" id="hud-gun-heat" style="width:0%"></div></div>
            ${isStrike ? '<div class="wt-tel-row"><span>BOMB</span><strong id="hud-bomb">RDY</strong></div>' : ''}
            <div class="wt-status-badges" id="hud-status-badges">
              <span class="wt-badge is-gear" id="badge-gear">GEAR</span>
              <span class="wt-badge" id="badge-flaps">FLAPS</span>
              <span class="wt-badge is-amber" id="badge-freelook" style="display:none">FREE LOOK</span>
              <span class="wt-badge is-danger" id="badge-highg" style="display:none">G</span>
              <span class="wt-badge is-danger" id="badge-stall" style="display:none">STALL</span>
            </div>
          </div>

          <div class="wt-objective" id="hud-objective">
            <span class="wt-obj-label" id="hud-obj-label">OBJECTIVE</span>
            <span class="wt-obj-detail" id="hud-obj-detail">—</span>
          </div>
        </div>

        <!-- Runway Takeoff Prompt / RTB Prompt & Approach Checklist -->
        <div class="runway-takeoff-prompt" id="runway-prompt">
          HOLD [SHIFT] TO INCREASE THROTTLE — ROTATE AT 160 KM/H
        </div>
        <div class="rtb-checklist" id="rtb-checklist" style="display:none"></div>

        <!-- Top-Center War Thunder Blue vs Red Ticket Bar -->
        <div class="wt-tickets-wrap">
          <div class="wt-tickets-row">
            <span class="wt-tickets-tag is-blue">ALLIES</span>
            <div class="wt-ticket-bar">
              <div class="wt-ticket-blue" id="ticket-blue" style="width:100%"></div>
            </div>
            <span class="wt-timer-badge" id="hud-timer">00:00</span>
            <div class="wt-ticket-bar is-right">
              <div class="wt-ticket-red" id="ticket-red" style="width:100%"></div>
            </div>
            <span class="wt-tickets-tag is-red">HOSTILES <em id="hud-tgt-count">0/0</em></span>
          </div>
          <div class="hud-warnings" id="hud-warnings"></div>
        </div>

        <!-- Top-Right Live 16km Tactical Minimap + Quick Controls -->
        <div class="wt-topright-hud">
          <div class="hud-actions">
            <button class="wt-btn wt-btn--sm" id="hud-btn-cam" type="button" title="Toggle Camera ([V])">Cam: 3P</button>
            <button class="wt-btn wt-btn--sm" id="hud-btn-mute" type="button">${isMuted ? 'Sound: OFF' : 'Sound: ON'}</button>
            <button class="wt-btn wt-btn--sm" id="hud-btn-pause" type="button">Menu</button>
          </div>
          <canvas class="wt-minimap" id="wt-minimap" width="136" height="136"></canvas>
        </div>

        <!-- 1999 PS1 War Thunder Hit-Cam Damage Report PiP Box -->
        <div class="psx-hitcam" id="psx-hitcam" aria-hidden="true">
          <div class="psx-hitcam-head" id="psx-hitcam-head">HIT</div>
          <svg class="psx-hitcam-svg" id="psx-hitcam-svg" viewBox="0 0 96 54"></svg>
          <div class="psx-hitcam-part" id="psx-hitcam-part">WING SPAR</div>
          <div class="psx-hitcam-tgt" id="psx-hitcam-tgt">Target</div>
        </div>

        <!-- Borderless Center-Top Military Event Banner -->
        <div class="wt-event-banner" id="hud-event-banner" aria-live="polite">
          <div class="wt-event-title" id="event-banner-title"></div>
          <div class="wt-event-sub" id="event-banner-sub"></div>
        </div>

        <!-- Bottom-Left Aircraft Damage Silhouette -->
        <div class="wt-hull-diagram">
          <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
            <path id="hull-svg-path" d="M32 6 L36 22 L58 32 L58 36 L36 34 L35 49 L44 55 L44 58 L32 55 L20 58 L20 55 L29 49 L28 34 L6 36 L6 32 L28 22 Z" fill="#45e68b" fill-opacity="0.32" stroke="#45e68b" stroke-width="2" />
          </svg>
          <div class="wt-hull-num"><span>HULL</span><strong id="hud-hp-val">100</strong></div>
        </div>

        <!-- 1940s Analog Cockpit Instrument Cluster ([I] Toggle) -->
        <div class="wt-instruments ${this.instrumentsVisible ? '' : 'is-hidden'}" id="hud-instruments" aria-hidden="true">
          <div class="wt-dial" title="Airspeed Indicator (km/h)">
            <img class="wt-dial-face" src="${INST_BASE}asi.png" alt="ASI" />
            <div class="wt-dial-needle" id="dial-asi-needle"></div>
            <div class="wt-dial-cap"></div>
            <span class="wt-dial-tag">IAS</span>
          </div>
          <div class="wt-dial" title="Altimeter (m)">
            <img class="wt-dial-face" src="${INST_BASE}alt.png" alt="ALT" />
            <div class="wt-dial-needle is-short" id="dial-alt-1000"></div>
            <div class="wt-dial-needle" id="dial-alt-100"></div>
            <div class="wt-dial-cap"></div>
            <span class="wt-dial-tag">ALT</span>
          </div>
          <div class="wt-dial" title="Magnetic Heading Compass">
            <img class="wt-dial-face" id="dial-hdg-card" src="${INST_BASE}compass.png" alt="HDG" />
            <div class="wt-dial-lubber"></div>
            <div class="wt-dial-cap"></div>
            <span class="wt-dial-tag">HDG</span>
          </div>
          <div class="wt-dial" title="Artificial Horizon">
            <div class="wt-dial-horizon-clip">
              <img class="wt-dial-face is-horizon" id="dial-att-horizon" src="${INST_BASE}attitude.png" alt="ATT" />
            </div>
            <div class="wt-dial-att-bar"></div>
            <span class="wt-dial-tag">ATT</span>
          </div>
        </div>

        <div class="hud-bottom-hint">${controlHint}</div>

        <!-- Compact Controls Quick Reference ([H] Toggle) -->
        <div class="hud-controls-help" id="hud-controls-help" style="display:none">
          <div class="hud-help-head">FLIGHT &amp; COMBAT CONTROLS</div>
          <div class="hud-help-row"><span>SHIFT / CTRL</span><strong>Throttle / WEP</strong></div>
          <div class="hud-help-row"><span>W / S / A / D</span><strong>Pitch &amp; Roll</strong></div>
          <div class="hud-help-row"><span>MOUSE</span><strong>Instructor Aim</strong></div>
          <div class="hud-help-row"><span>V / C (HOLD)</span><strong>Gunsight Cam / Free Look</strong></div>
          <div class="hud-help-row"><span>U</span><strong>Cycle Weather Live</strong></div>
          <div class="hud-help-row"><span>Q / E</span><strong>Rudder / Steer</strong></div>
          <div class="hud-help-row"><span>G / F / B</span><strong>Gear / Flaps / Brakes</strong></div>
          <div class="hud-help-row"><span>SPACE / LMB / RMB</span><strong>Fire / Bomb</strong></div>
          <div class="hud-help-row"><span>I / H / ESC</span><strong>Dials / Help / Pause</strong></div>
        </div>

        <!-- Mobile Multi-Touch Flight + Throttle Controls -->
        <div class="mobile-controls ${isTouch ? 'is-visible' : ''}" id="mobile-controls">
          <div class="touch-joystick" id="touch-joystick">
            <div class="touch-knob" id="touch-knob"></div>
          </div>

          <div class="touch-throttle-box">
            <label for="touch-throttle-slider" class="touch-thr-label">THR</label>
            <input type="range" id="touch-throttle-slider" class="touch-thr-slider" min="0" max="110" value="0" />
          </div>

          <div class="touch-buttons">
            <button class="touch-btn touch-btn--sub" id="btn-touch-boost" type="button">THR+</button>
            <button class="touch-btn touch-btn--sub" id="btn-touch-brake" type="button">THR-</button>
            <button class="touch-btn touch-btn--gun" id="btn-touch-gun" type="button">GUNS</button>
            <button class="touch-btn touch-btn--bomb" id="btn-touch-bomb" type="button">BOMB</button>
            <button class="touch-btn touch-btn--gear" id="btn-touch-gear" type="button">GEAR</button>
          </div>
        </div>
      </div>
    `;

    this.el = this.root.querySelector('.combat-hud');
    this.markersLayer = this.root.querySelector('#markers-layer');
    this.minimapCanvas = this.root.querySelector('#wt-minimap');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

    this.root.querySelector('#hud-btn-pause')?.addEventListener('click', () => this.onPause?.());
    this.root.querySelector('#hud-btn-cam')?.addEventListener('click', () => {
      this.onCycleCamera?.();
    });
    this.root.querySelector('#hud-btn-mute')?.addEventListener('click', (e) => {
      const muted = this.onToggleMute?.();
      e.currentTarget.textContent = muted ? 'Sound: OFF' : 'Sound: ON';
    });

    return this.root.querySelector('#mobile-controls');
  }

  triggerDamageSmudge(amount = 15) {
    this.damageSmudge = Math.min(1, this.damageSmudge + 0.52 + amount / 55);
  }

  toggleControlsHelp() {
    const el = this.root.querySelector('#hud-controls-help');
    if (!el) return;
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
  }

  toggleInstruments() {
    this.instrumentsVisible = !this.instrumentsVisible;
    const el = this.root.querySelector('#hud-instruments');
    if (!el) return;
    el.classList.toggle('is-hidden', !this.instrumentsVisible);
  }

  triggerHitmarker(isKill = false) {
    this.hitmarkerTimer = isKill ? 0.34 : 0.2;
    const hm = this.root.querySelector('#hud-hitmarker');
    if (!hm) return;
    hm.classList.add('is-active');
    hm.classList.toggle('is-kill', Boolean(isKill));
  }

  showHitCam({ target, isBomb = false } = {}) {
    const box = this.root.querySelector('#psx-hitcam');
    const head = this.root.querySelector('#psx-hitcam-head');
    const svg = this.root.querySelector('#psx-hitcam-svg');
    const partEl = this.root.querySelector('#psx-hitcam-part');
    const tgtEl = this.root.querySelector('#psx-hitcam-tgt');
    if (!box || !head || !svg || !partEl || !tgtEl || !target) return;

    const isCrit = isBomb || !target.alive || target.hp <= target.maxHp * 0.45;
    head.textContent = !target.alive ? 'TARGET DESTROYED' : isCrit ? 'CRITICAL HIT' : 'HIT';

    if (target.isAir) {
      const airModules = [
        { label: 'LEFT ENGINE', cx: 32, cy: 23, r: 5 },
        { label: 'WING SPAR', cx: 64, cy: 23, r: 6 },
        { label: 'TAIL GUNNER', cx: 48, cy: 46, r: 5 },
        { label: 'FUEL TANK', cx: 48, cy: 26, r: 5 },
      ];
      const mod = airModules[Math.floor(Math.random() * airModules.length)];
      partEl.textContent = mod.label;
      svg.innerHTML = `
        <path d="M48 6 L53 19 L84 26 L84 31 L53 29 L52 43 L62 49 L62 52 L48 49 L34 52 L34 49 L44 43 L43 29 L12 31 L12 26 L43 19 Z" fill="rgba(230,226,214,0.16)" stroke="#e6e2d6" stroke-width="1.6" />
        <circle cx="${mod.cx}" cy="${mod.cy}" r="${mod.r}" fill="#ff3b3b" fill-opacity="0.72" stroke="#ffd38c" stroke-width="1.4" />
      `;
    } else if (target.isGround) {
      partEl.textContent = target.isRadar ? 'RADAR ARRAY' : 'AMMUNITION / FUEL';
      svg.innerHTML = `
        <rect x="18" y="20" width="60" height="20" fill="rgba(230,226,214,0.16)" stroke="#e6e2d6" stroke-width="1.6" />
        <rect x="36" y="12" width="24" height="10" fill="none" stroke="#9aa7b4" stroke-width="1.4" />
        <circle cx="48" cy="28" r="6" fill="#ff3b3b" fill-opacity="0.75" stroke="#ffd38c" stroke-width="1.4" />
      `;
    } else {
      const shipModules = [
        { label: 'MAIN TURRET', cx: 28, cy: 27, r: 5 },
        { label: 'SUPERSTRUCTURE', cx: 48, cy: 27, r: 6 },
        { label: 'BOILER ROOM', cx: 64, cy: 27, r: 5 },
        { label: 'AMMO RACK', cx: 38, cy: 27, r: 5 },
      ];
      const mod = shipModules[Math.floor(Math.random() * shipModules.length)];
      partEl.textContent = mod.label;
      svg.innerHTML = `
        <polygon points="10,27 24,18 76,18 88,27 76,36 24,36" fill="rgba(230,226,214,0.16)" stroke="#e6e2d6" stroke-width="1.6" />
        <rect x="40" y="21" width="18" height="12" fill="none" stroke="#9aa7b4" stroke-width="1.2" />
        <circle cx="${mod.cx}" cy="${mod.cy}" r="${mod.r}" fill="#ff3b3b" fill-opacity="0.72" stroke="#ffd38c" stroke-width="1.4" />
      `;
    }

    tgtEl.textContent = target.name || 'Target';
    box.classList.add('is-visible');
    this.hitCamTimer = 2.6;
  }

  showEventBanner({ title, subtitle = '' }) {
    const box = this.root.querySelector('#hud-event-banner');
    const tEl = this.root.querySelector('#event-banner-title');
    const sEl = this.root.querySelector('#event-banner-sub');
    if (!box || !tEl || !sEl) return;
    tEl.textContent = title || '';
    sEl.textContent = subtitle || '';
    box.classList.add('is-visible');
    this.eventBannerTimer = 2.5;
  }

  _drawMinimap(aircraft, allies, targets) {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    const size = 136;
    const cx = size / 2;
    const cy = size / 2;
    const halfWorld = WORLD.halfTheater;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.drawImage(this.minimapBase, 0, 0);

    const toMini = (wx, wz) => ({
      x: ((wx + halfWorld) / (halfWorld * 2)) * size,
      y: ((wz + halfWorld) / (halfWorld * 2)) * size,
    });

    // Friendly 1,200m Runway Strip & North Heading Line
    const rw = toMini(WORLD.runwayPos.x, WORLD.runwayPos.z);
    ctx.fillStyle = '#45e68b';
    ctx.fillRect(rw.x - 2, rw.y - 6, 4, 12);
    ctx.strokeStyle = 'rgba(69, 230, 139, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rw.x, rw.y - 6);
    ctx.lineTo(rw.x, rw.y - 18);
    ctx.stroke();

    // Blue Allied Squadron Dots
    ctx.fillStyle = '#5ab4ff';
    for (const a of allies) {
      if (!a.alive) continue;
      const p = toMini(a.position.x, a.position.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Red Hostile Target Dots / Blips
    ctx.fillStyle = '#ff4242';
    for (const t of targets) {
      if (!t.alive) continue;
      const p = toMini(t.position.x, t.position.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.isBoss ? 4.0 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // White Player Heading Arrow
    const pp = toMini(aircraft.root.position.x, aircraft.root.position.z);
    const hdgRad = (aircraft.getHeadingDegrees() * Math.PI) / 180;
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(hdgRad);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    ctx.strokeStyle = 'rgba(200, 214, 229, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  update(
    dt,
    { aircraft, camera, missionManager, weapons, inputManager, allies = [], cameraView = 'CHASE', freeLookActive = false }
  ) {
    if (!this.el) return;

    const w = window.innerWidth;
    const h = window.innerHeight;

    // 1. Telemetry & Ticket Bars (Real Metric Units)
    const thrEl = this.root.querySelector('#hud-thr');
    const wepHeatEl = this.root.querySelector('#hud-wep-heat');
    const iasEl = this.root.querySelector('#hud-ias');
    const altEl = this.root.querySelector('#hud-alt');
    const hdgEl = this.root.querySelector('#hud-hdg');
    const gunsEl = this.root.querySelector('#hud-guns');
    const bombEl = this.root.querySelector('#hud-bomb');
    const hpVal = this.root.querySelector('#hud-hp-val');
    const hullSvg = this.root.querySelector('#hull-svg-path');
    const tgtEl = this.root.querySelector('#hud-tgt-count');
    const timerEl = this.root.querySelector('#hud-timer');
    const ticketBlue = this.root.querySelector('#ticket-blue');
    const ticketRed = this.root.querySelector('#ticket-red');

    if (thrEl) {
      const thr = aircraft.getThrottlePercent();
      thrEl.textContent = thr > 100 ? (aircraft.wepOverheated ? 'OVERHEAT' : 'WEP') : `${thr}%`;
      thrEl.style.color = thr > 100 ? '#ff6b4a' : thr === 0 ? '#ffb86c' : '#8cff9e';
    }
    if (wepHeatEl) {
      wepHeatEl.style.width = `${Math.round(aircraft.wepHeat * 100)}%`;
      wepHeatEl.style.background = aircraft.wepOverheated ? '#ff3b3b' : '#ffb86c';
    }
    if (iasEl) iasEl.textContent = `${Math.round(aircraft.iasKmh)} km/h`;
    if (altEl) altEl.textContent = `${Math.max(0, Math.round(aircraft.root.position.y))} m`;
    if (hdgEl) hdgEl.textContent = `${String(Math.round(aircraft.getHeadingDegrees())).padStart(3, '0')}°`;

    // Sync mobile slider visually if keyboard/touch changed throttle
    const slider = this.root.querySelector('#touch-throttle-slider');
    if (slider && document.activeElement !== slider) {
      slider.value = String(aircraft.getThrottlePercent());
    }

    // Status Badges (GEAR, FLAPS, FREE LOOK, HIGH G, STALL)
    const gearBadge = this.root.querySelector('#badge-gear');
    const flapsBadge = this.root.querySelector('#badge-flaps');
    const freeLookBadge = this.root.querySelector('#badge-freelook');
    const highGBadge = this.root.querySelector('#badge-highg');
    const stallBadge = this.root.querySelector('#badge-stall');
    const camBtn = this.root.querySelector('#hud-btn-cam');
    if (gearBadge) gearBadge.style.display = aircraft.gearDown ? 'inline-block' : 'none';
    if (flapsBadge) flapsBadge.style.display = aircraft.flapsDown ? 'inline-block' : 'none';
    if (freeLookBadge) freeLookBadge.style.display = freeLookActive ? 'inline-block' : 'none';
    if (highGBadge) {
      const showG = Math.abs(aircraft.loadG || 1) >= 3.8 && !aircraft.onGround;
      highGBadge.style.display = showG ? 'inline-block' : 'none';
      if (showG) highGBadge.textContent = `${(aircraft.loadG || 1).toFixed(1)}G`;
    }
    if (stallBadge) stallBadge.style.display = aircraft.stallWarning ? 'inline-block' : 'none';
    if (camBtn) {
      camBtn.textContent =
        cameraView === 'COCKPIT' || cameraView === 'GUNSIGHT'
          ? 'Cam: COCKPIT'
          : cameraView === 'BOMB_SIGHT'
            ? 'Cam: BOMB'
            : 'Cam: 3P';
    }

    // Runway Takeoff Prompt, Gear Retract Hint, or RTB Approach Checklist
    const runwayPrompt = this.root.querySelector('#runway-prompt');
    const rtbChecklist = this.root.querySelector('#rtb-checklist');
    const rwDistNow = Math.hypot(
      aircraft.root.position.x - WORLD.runwayPos.x,
      aircraft.root.position.z - WORLD.runwayPos.z
    );

    if (runwayPrompt) {
      if (missionManager.rtbAvailable) {
        runwayPrompt.style.display = 'block';
        if (aircraft.onGround) {
          runwayPrompt.textContent = 'TOUCHDOWN — HOLD [CTRL] OR [B] FOR WHEEL BRAKES TO STOP';
        } else if (missionManager.rtbMandatory) {
          runwayPrompt.textContent = `RTB — RETURN TO AIRFIELD (${(rwDistNow / 1000).toFixed(1)} KM) · FOLLOW APPROACH GATES`;
        } else {
          runwayPrompt.textContent =
            'OBJECTIVE CLEARED — LAND ON RUNWAY (+RTB BONUS) OR PRESS [ENTER] TO FINISH';
        }
        runwayPrompt.classList.add('is-ready');
      } else if (aircraft.onGround) {
        runwayPrompt.style.display = 'block';
        if (aircraft.iasKmh >= 150) {
          runwayPrompt.textContent = 'ROTATION SPEED REACHED — PULL UP [S / MOUSE UP] TO LIFT OFF';
          runwayPrompt.classList.add('is-ready');
        } else {
          runwayPrompt.textContent = 'HOLD [SHIFT] TO INCREASE THROTTLE — ROTATE AT 160 KM/H';
          runwayPrompt.classList.remove('is-ready');
        }
      } else if (aircraft.gearPromptTimer > 0 && aircraft.gearDown && !aircraft.fixedGear) {
        runwayPrompt.style.display = 'block';
        runwayPrompt.textContent = 'AIRBORNE — PRESS [G] TO RETRACT LANDING GEAR';
        runwayPrompt.classList.add('is-ready');
      } else {
        runwayPrompt.style.display = 'none';
      }
    }

    if (rtbChecklist) {
      if (missionManager.rtbAvailable && rwDistNow <= 2600) {
        const gearOk = aircraft.gearDown || aircraft.fixedGear;
        const spdOk = aircraft.iasKmh < 180;
        const alignOk = Math.abs(aircraft.root.position.x - WORLD.runwayPos.x) < 140;
        rtbChecklist.style.display = 'flex';
        rtbChecklist.innerHTML = `
          <span class="${gearOk ? 'is-ok' : ''}">${gearOk ? '✓' : '○'} GEAR [G]</span>
          <span class="${spdOk ? 'is-ok' : ''}">${spdOk ? '✓' : '○'} SPD &lt; 180</span>
          <span class="${alignOk ? 'is-ok' : ''}">${alignOk ? '✓' : '○'} ALIGN RWY</span>
        `;
      } else {
        rtbChecklist.style.display = 'none';
      }
    }

    const gunHeatEl = this.root.querySelector('#hud-gun-heat');
    if (gunHeatEl) {
      gunHeatEl.style.width = `${Math.round((weapons.gunHeat || 0) * 100)}%`;
      gunHeatEl.style.background = weapons.gunOverheated
        ? '#ff3b3b'
        : weapons.gunHeat > 0.7
          ? '#ff7a45'
          : '#ffd38c';
    }

    if (gunsEl) {
      if (weapons.gunOverheated) {
        gunsEl.textContent = 'OVERHEAT';
        gunsEl.style.color = '#ff4d4d';
      } else if (weapons.gunHeat > 0.72) {
        gunsEl.textContent = 'HOT';
        gunsEl.style.color = '#ffb86c';
      } else {
        gunsEl.textContent = 'LIVE';
        gunsEl.style.color = '#8cff9e';
      }
    }

    if (bombEl) {
      bombEl.textContent = weapons.bombCooldown <= 0.05 ? 'RDY' : `${weapons.bombCooldown.toFixed(1)}s`;
      bombEl.style.color = weapons.ccipLocked
        ? '#ff4d4d'
        : weapons.bombCooldown <= 0.05
          ? '#8cff9e'
          : '#ffb86c';
    }

    // Minimal War Thunder Objective Tracker
    const objWrap = this.root.querySelector('#hud-objective');
    const objLabel = this.root.querySelector('#hud-obj-label');
    const objDetail = this.root.querySelector('#hud-obj-detail');
    if (objWrap && objLabel && objDetail) {
      if (missionManager.rtbAvailable) {
        const dx = WORLD.runwayPos.x - aircraft.root.position.x;
        const dz = WORLD.runwayPos.z - aircraft.root.position.z;
        const distTxt =
          rwDistNow >= 1000 ? `${(rwDistNow / 1000).toFixed(1)} KM` : `${Math.round(rwDistNow)} M`;
        objLabel.textContent = 'RTB';
        objDetail.textContent = `RETURN TO RUNWAY — ${distTxt} ${bearingToCardinal(dx, dz)}`;
        objWrap.classList.add('is-rtb');
      } else {
        let refPos = null;
        let bestD = Infinity;
        for (const t of missionManager.getActiveTargets()) {
          if (!t.alive) continue;
          const d = aircraft.root.position.distanceTo(t.position);
          if (d < bestD) {
            bestD = d;
            refPos = t.position;
          }
        }
        if (!refPos && missionManager.contact?.targetPos) {
          refPos = missionManager.contact.targetPos;
          bestD = Math.hypot(
            refPos.x - aircraft.root.position.x,
            refPos.z - aircraft.root.position.z
          );
        }
        const dx = refPos ? refPos.x - aircraft.root.position.x : 0;
        const dz = refPos ? refPos.z - aircraft.root.position.z : -1;
        const distTxt = !Number.isFinite(bestD)
          ? '0 M'
          : bestD >= 1000
            ? `${(bestD / 1000).toFixed(1)} KM`
            : `${Math.round(bestD)} M`;
        const goalTargets = missionManager.killQuota || missionManager.totalTargets;
        const hitsDone = Math.min(missionManager.destroyedCount, goalTargets);
        objLabel.textContent = 'OBJECTIVE';
        objDetail.textContent = `${objectiveLabelForMission(missionManager.missionType)} — ${distTxt} ${bearingToCardinal(dx, dz)} [${hitsDone}/${goalTargets}]`;
        objWrap.classList.remove('is-rtb');
      }
    }

    const hpPct = Math.max(0, Math.round((aircraft.hp / aircraft.maxHp) * 100));
    if (hpVal) hpVal.textContent = String(Math.round(aircraft.hp));
    if (hullSvg) {
      const col = hpPct < 35 ? '#d94336' : hpPct < 70 ? '#ffb86c' : '#45e68b';
      hullSvg.setAttribute('fill', col);
      hullSvg.setAttribute('stroke', col);
    }

    if (ticketBlue) ticketBlue.style.width = `${hpPct}%`;
    const goalTargets = missionManager.killQuota || missionManager.totalTargets;
    const remTargets = Math.max(0, goalTargets - missionManager.destroyedCount);
    const remainingFrac = goalTargets > 0 ? remTargets / goalTargets : 1;
    if (ticketRed) ticketRed.style.width = `${Math.max(0, Math.round(remainingFrac * 100))}%`;

    if (tgtEl) {
      tgtEl.textContent = `${remTargets}/${goalTargets}`;
    }

    if (timerEl) {
      const sec = Math.floor(missionManager.elapsedTime);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      timerEl.textContent = `${mm}:${ss}`;
    }

    // Drive 1940s Analog Cockpit Dials (ASI, ALT, HDG, ATT)
    const asiNeedle = this.root.querySelector('#dial-asi-needle');
    const alt100 = this.root.querySelector('#dial-alt-100');
    const alt1000 = this.root.querySelector('#dial-alt-1000');
    const hdgCard = this.root.querySelector('#dial-hdg-card');
    const attHorizon = this.root.querySelector('#dial-att-horizon');
    if (asiNeedle) {
      const iasDeg = -150 + THREE.MathUtils.clamp((aircraft.iasKmh || 0) / 750, 0, 1) * 300;
      asiNeedle.style.transform = `translate(-50%, -100%) rotate(${iasDeg.toFixed(1)}deg)`;
    }
    if (alt100 && alt1000) {
      const altM = Math.max(0, aircraft.root.position.y);
      alt100.style.transform = `translate(-50%, -100%) rotate(${(((altM % 1000) / 1000) * 360).toFixed(1)}deg)`;
      alt1000.style.transform = `translate(-50%, -100%) rotate(${(((altM % 10000) / 10000) * 360).toFixed(1)}deg)`;
    }
    if (hdgCard) {
      const hdgDeg = aircraft.getHeadingDegrees();
      hdgCard.style.transform = `rotate(${(-hdgDeg).toFixed(1)}deg)`;
    }
    if (attHorizon) {
      const bankDeg = (-aircraft.bank * 180) / Math.PI;
      const pitchPx = THREE.MathUtils.clamp(aircraft.pitch * 18, -12, 12);
      attHorizon.style.transform = `rotate(${bankDeg.toFixed(1)}deg) translateY(${pitchPx.toFixed(1)}px)`;
    }

    // 2. Dual Mouse Aim Circle + Bore Crosshair / 1940s Reflector Sight Projection
    const boreEl = this.root.querySelector('#bore-sight');
    const borePlusEl = this.root.querySelector('#bore-plus');
    const reflEl = this.root.querySelector('#hud-reflector-sight');
    const bombSightEl = this.root.querySelector('#hud-bombsight');
    const bombSightMeta = this.root.querySelector('#hud-bombsight-meta');
    const mouseCircleEl = this.root.querySelector('#mouse-aim-circle');
    const connLine = this.root.querySelector('#aim-connector');
    const isGunsight = cameraView === 'COCKPIT' || cameraView === 'GUNSIGHT';
    const isBombSight = cameraView === 'BOMB_SIGHT';
    if (bombSightEl) {
      bombSightEl.style.display = isBombSight ? 'block' : 'none';
      if (isBombSight && bombSightMeta) {
        bombSightMeta.textContent = `OPTICAL BOMBSIGHT · ALT ${Math.max(0, Math.round(aircraft.root.position.y))}M · IAS ${Math.round(aircraft.iasKmh)} KM/H`;
      }
    }

    const fwd = aircraft.getForward(new THREE.Vector3());
    this._boreWorld.copy(aircraft.root.position).addScaledVector(fwd, 320).project(camera);
    let bx = w / 2;
    let by = h / 2;
    const inFrontView = this._boreWorld.z < 1;
    if (inFrontView) {
      bx = (this._boreWorld.x * 0.5 + 0.5) * w;
      by = (-this._boreWorld.y * 0.5 + 0.5) * h;
    }
    if (boreEl) {
      boreEl.style.left = `${bx.toFixed(1)}px`;
      boreEl.style.top = `${by.toFixed(1)}px`;
      boreEl.style.opacity = inFrontView ? '1' : '0';
    }
    if (borePlusEl) {
      borePlusEl.style.display = isGunsight ? 'none' : 'block';
    }
    if (reflEl) {
      const showRefl = isGunsight && inFrontView && aircraft.roleClass !== 'bomber' && aircraft.roleClass !== 'patrol';
      reflEl.style.display = showRefl ? 'block' : 'none';
      if (showRefl) {
        reflEl.style.left = `${bx.toFixed(1)}px`;
        reflEl.style.top = `${by.toFixed(1)}px`;
      }
    }

    if (mouseCircleEl && inputManager) {
      const mx = inputManager.mouseAimActive ? inputManager.mouseScreenX : w / 2;
      const my = inputManager.mouseAimActive ? inputManager.mouseScreenY : h / 2;
      mouseCircleEl.style.left = `${mx.toFixed(1)}px`;
      mouseCircleEl.style.top = `${my.toFixed(1)}px`;
      mouseCircleEl.style.opacity = freeLookActive || !inFrontView ? '0' : '1';
      if (connLine) {
        connLine.setAttribute('x1', bx.toFixed(1));
        connLine.setAttribute('y1', by.toFixed(1));
        connLine.setAttribute('x2', mx.toFixed(1));
        connLine.setAttribute('y2', my.toFixed(1));
        connLine.style.opacity = freeLookActive || !inFrontView ? '0' : '1';
      }
    }

    // Immersion Overlays: Cloud Mist Veil, G-LOC Blackout/Redout, Damage Oil Smudge
    const cloudVeil = this.root.querySelector('#hud-cloud-veil');
    if (cloudVeil) {
      cloudVeil.style.opacity = String(THREE.MathUtils.clamp((aircraft.cloudDensity || 0) * 0.48, 0, 0.48));
    }

    const glocEl = this.root.querySelector('#hud-gloc-vignette');
    if (glocEl) {
      const bo = aircraft.gLocBlackout || 0;
      const ro = aircraft.gLocRedout || 0;
      if (bo > 0.02) {
        const innerPct = Math.round(52 - bo * 36);
        glocEl.style.background = `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) ${innerPct}%, rgba(0,0,0,${Math.min(0.92, bo * 0.96).toFixed(2)}) 100%)`;
        glocEl.style.opacity = '1';
      } else if (ro > 0.02) {
        glocEl.style.background = `radial-gradient(circle at 50% 50%, rgba(160,18,14,0) 35%, rgba(175,20,16,${Math.min(0.62, ro * 0.65).toFixed(2)}) 100%)`;
        glocEl.style.opacity = '1';
      } else {
        glocEl.style.opacity = '0';
      }
    }

    if (this.damageSmudge > 0) {
      this.damageSmudge = Math.max(0, this.damageSmudge - dt * 0.22);
    }
    const smudgeEl = this.root.querySelector('#hud-damage-smudge');
    if (smudgeEl) {
      smudgeEl.style.opacity = String(this.damageSmudge.toFixed(2));
    }

    // 3. Warnings, Hitmarker, Event Banner Timers
    const warnBox = this.root.querySelector('#hud-warnings');
    if (warnBox) {
      const warns = [];
      if (aircraft.stallWarning) warns.push('<div class="warn-chip warn-chip--red">STALL WARNING — LOWER NOSE &amp; ADD THROTTLE</div>');
      if (aircraft.pullUpWarning) warns.push('<div class="warn-chip warn-chip--red">PULL UP — LOW ALTITUDE</div>');
      if (aircraft.outOfBoundsWarning) warns.push('<div class="warn-chip warn-chip--amber">RETURN TO BATTLEFIELD</div>');
      if (weapons.ccipLocked) warns.push('<div class="warn-chip warn-chip--green">CCIP LOCK — DROP BOMB (SPACE / RMB)</div>');
      warnBox.innerHTML = warns.join('');
    }

    const speedLines = this.root.querySelector('#wep-speedlines');
    if (speedLines) {
      speedLines.classList.toggle('is-active', Boolean(aircraft.isBoosting));
    }

    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) {
        const hm = this.root.querySelector('#hud-hitmarker');
        if (hm) {
          hm.classList.remove('is-active', 'is-kill');
        }
      }
    }
    if (this.hitCamTimer > 0) {
      this.hitCamTimer -= dt;
      if (this.hitCamTimer <= 0) {
        this.root.querySelector('#psx-hitcam')?.classList.remove('is-visible');
      }
    }
    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer -= dt;
      if (this.eventBannerTimer <= 0) {
        this.root.querySelector('#hud-event-banner')?.classList.remove('is-visible');
      }
    }

    // 4. Live 16km Minimap & Projected Markers
    const targets = missionManager.getActiveTargets();
    this._drawMinimap(aircraft, allies, targets);

    const fmtDist = (meters) =>
      meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;

    if (this.markersLayer) {
      let html = '';

      // Independent Blue Allied Squadron Markers
      for (const a of allies) {
        if (!a.alive) continue;
        const dist = Math.round(aircraft.root.position.distanceTo(a.position));
        this._projVec.copy(a.position).add(new THREE.Vector3(0, 6, 0)).project(camera);
        if (this._projVec.z < 1) {
          const sx = (this._projVec.x * 0.5 + 0.5) * w;
          const sy = (-this._projVec.y * 0.5 + 0.5) * h;
          if (sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24) {
            html += `
              <div class="ally-box" style="left:${sx.toFixed(1)}px; top:${sy.toFixed(1)}px;">
                <div class="ally-chevron"></div>
                <div class="ally-label">${a.name} · ${fmtDist(dist)}</div>
              </div>
            `;
          }
        }
      }

      // Friendly Runway Return Marker (always helpful, highlighted during RTB!)
      if (missionManager.rtbAvailable || !aircraft.onGround) {
        const rwPos = new THREE.Vector3(WORLD.runwayPos.x, 30, WORLD.runwayPos.z);
        const rwDist = Math.round(aircraft.root.position.distanceTo(rwPos));
        this._projVec.copy(rwPos).project(camera);
        if (this._projVec.z < 1 && rwDist > 450) {
          const rx = (this._projVec.x * 0.5 + 0.5) * w;
          const ry = (-this._projVec.y * 0.5 + 0.5) * h;
          if (rx > 28 && rx < w - 28 && ry > 28 && ry < h - 28) {
            html += `
              <div class="ally-box" style="left:${rx.toFixed(1)}px; top:${ry.toFixed(1)}px;">
                <div class="ally-chevron" style="border-color:#45e68b"></div>
                <div class="ally-label" style="color:#45e68b">BASE RUNWAY · ${fmtDist(rwDist)}</div>
              </div>
            `;
          }
        }
      }

      // Red Hostile Target Markers + Lead Rings + Offscreen Arrows
      for (const t of targets) {
        if (!t.alive) continue;
        const dist = Math.round(aircraft.root.position.distanceTo(t.position));
        this._projVec.copy(t.position).add(new THREE.Vector3(0, t.isAir ? 6 : 12, 0)).project(camera);

        const inFront = this._projVec.z < 1;
        let sx = (this._projVec.x * 0.5 + 0.5) * w;
        let sy = (-this._projVec.y * 0.5 + 0.5) * h;

        const onScreen = inFront && sx > 28 && sx < w - 28 && sy > 28 && sy < h - 28;
        if (onScreen) {
          const hpFrac = Math.max(0, Math.round((t.hp / t.maxHp) * 100));
          html += `
            <div class="tgt-box ${t.isBoss ? 'tgt-box--boss' : ''}" style="left:${sx.toFixed(1)}px; top:${sy.toFixed(1)}px;">
              <div class="tgt-diamond"></div>
              <div class="tgt-label">${t.name} · ${fmtDist(dist)}</div>
              <div class="tgt-hp"><span style="width:${hpFrac}%"></span></div>
            </div>
          `;

          if (t.isAir && dist < 700) {
            const toTarget = t.position.clone().sub(aircraft.root.position).normalize();
            if (toTarget.dot(fwd) > 0.88) {
              const leadWorld = weapons.computeLeadPoint(aircraft.root.position, t);
              this._leadVec.copy(leadWorld).project(camera);
              if (this._leadVec.z < 1) {
                const lx = (this._leadVec.x * 0.5 + 0.5) * w;
                const ly = (-this._leadVec.y * 0.5 + 0.5) * h;
                html += `
                  <div class="lead-ring" style="left:${lx.toFixed(1)}px; top:${ly.toFixed(1)}px;" title="Lead Indicator">
                    <span></span>
                  </div>
                `;
              }
            }
          }
        } else {
          if (!inFront) {
            sx = w - sx;
            sy = h - sy;
          }
          const dx = sx - w / 2;
          const dy = sy - h / 2;
          const angle = Math.atan2(dy, dx);
          const margin = 34;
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
