// 1940s Tactical Sea Chart + Airfield Radar Sweep Renderer (War Thunder Single Mission Map aesthetic).
// Draws directly onto an offscreen HTML5 canvas mapped as a CanvasTexture onto the 3D wooden table inside the Command Tent.
// Supports 2 focused historical operations and direct 3D Raycaster UV click selection on enemy blips.

import { COLORS, MISSION_TYPES } from '../config.js';
import { progression } from '../core/progression.js';

const CHART_W = 1024;
const CHART_H = 736;
const WORLD_HALF_X = 640;
const WORLD_HALF_Z = 460;

// Simplified island footprints matching src/world/islands.js for accurate chart alignment
const CHART_ISLANDS = [
  { x: 0, z: 0, r: 54, home: true },
  { x: -240, z: -195, r: 74 },
  { x: 255, z: -220, r: 82 },
  { x: -310, z: 165, r: 68 },
  { x: 285, z: 190, r: 78 },
  { x: -45, z: -385, r: 92 },
  { x: 35, z: 360, r: 70 },
];

// Focused 2-mission operational roster (War Thunder Single Missions inspired)
const CONTACT_TEMPLATES = [
  {
    id: 'naval_convoy',
    missionType: MISSION_TYPES.NAVAL_STRIKE,
    codename: "Operation Ten-Go — Battleship Convoy",
    unknownLabel: 'Unidentified Naval Surface Group',
    date: 'April 7, 1945, Dusk',
    conditions: 'Wind SE 6 kt, scattered sunset clouds, light sea swell',
    detail: '1x Heavy WWII Battleship + 1x Escort Aircraft Carrier · Moderate AA Flak',
    objective: 'Lead your three-plane wing in a dive-bombing strike against the enemy battleship task force.',
    unitCount: 2,
    hasCruiser: true,
    baseRp: 190,
    angle: 0.72,
    dist: 310,
    orbitSpeed: 0.036,
  },
  {
    id: 'air_bombers',
    missionType: MISSION_TYPES.AIR_INTERCEPT,
    codename: 'Channel Intercept — Heavy Bomber Wing',
    unknownLabel: 'Unidentified High-Altitude Air Formation',
    date: 'August 15, 1944, Dusk',
    conditions: 'Clear dusk sky, visibility 18 km, coastal crosswind',
    detail: '3x Four-Engine Heavy Bombers in V-Formation · Defensive Tail Gunners',
    objective: 'Scramble with your two wingmen and intercept the enemy bomber formation before they reach the airfield.',
    unitCount: 3,
    hasCruiser: false,
    baseRp: 180,
    angle: -2.45,
    dist: 300,
    orbitSpeed: -0.07,
  },
];

export class RadarSystem {
  constructor() {
    this.poweredOn = true;
    this.sweepAngle = 0;
    this.warmup = 1;
    this.selectedContactId = 'naval_convoy';

    this.canvas = document.createElement('canvas');
    this.canvas.width = CHART_W;
    this.canvas.height = CHART_H;
    this.ctx = this.canvas.getContext('2d');

    this.contacts = CONTACT_TEMPLATES.map((tpl) => ({
      ...tpl,
      worldX: Math.cos(tpl.angle) * tpl.dist,
      worldZ: Math.sin(tpl.angle) * tpl.dist,
      glow: 0.9,
      px: CHART_W / 2,
      py: CHART_H / 2,
    }));

    this.renderChart();
  }

  togglePower() {
    this.poweredOn = !this.poweredOn;
    if (this.poweredOn) {
      this.warmup = 0.08;
    } else {
      this.selectedContactId = null;
    }
    this.renderChart();
    return this.poweredOn;
  }

  getActiveRange() {
    const bonuses = progression.getRadarBonuses();
    return Math.min(580, 390 * bonuses.rangeMult);
  }

  getVisibleContacts() {
    if (!this.poweredOn) return [];
    const activeRange = this.getActiveRange();
    return this.contacts.filter((c) => c.dist <= activeRange);
  }

  selectContact(id) {
    const visible = this.getVisibleContacts();
    const found = visible.find((c) => c.id === id) || null;
    this.selectedContactId = found ? found.id : null;
    this.renderChart();
    return found;
  }

  getSelectedContact() {
    if (!this.poweredOn || !this.selectedContactId) return null;
    return this.getVisibleContacts().find((c) => c.id === this.selectedContactId) || null;
  }

  // Maps Three.js Plane UV (u: 0..1 left-to-right, v: 0..1 bottom-to-top) onto chart pixels
  hitTestUV(u, v) {
    if (!this.poweredOn) return null;
    const px = u * CHART_W;
    const py = (1 - v) * CHART_H;
    const visible = this.getVisibleContacts();
    let best = null;
    let bestDist = 56;
    for (const c of visible) {
      const d = Math.hypot(px - c.px, py - c.py);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  worldToChart(wx, wz) {
    const px = ((wx + WORLD_HALF_X) / (WORLD_HALF_X * 2)) * CHART_W;
    const py = ((wz + WORLD_HALF_Z) / (WORLD_HALF_Z * 2)) * CHART_H;
    return { x: px, y: py };
  }

  update(dt) {
    const bonuses = progression.getRadarBonuses();

    if (this.poweredOn) {
      this.warmup = Math.min(1, this.warmup + dt * 2.2);
      const prevAngle = this.sweepAngle;
      this.sweepAngle = (this.sweepAngle + dt * 1.15 * bonuses.sweepMult) % (Math.PI * 2);

      for (const c of this.contacts) {
        c.angle = (c.angle + c.orbitSpeed * dt) % (Math.PI * 2);
        c.worldX = Math.cos(c.angle) * c.dist;
        c.worldZ = Math.sin(c.angle) * c.dist;

        const blipAngle = (Math.atan2(c.worldZ, c.worldX) + Math.PI * 2) % (Math.PI * 2);
        const passed =
          prevAngle <= this.sweepAngle
            ? blipAngle >= prevAngle && blipAngle <= this.sweepAngle
            : blipAngle >= prevAngle || blipAngle <= this.sweepAngle;

        if (passed) {
          c.glow = 1.0;
        } else {
          const decay = Math.max(0.14, 0.3 - bonuses.blipFadeBonus * 0.08);
          c.glow = Math.max(0.45, c.glow - dt * decay);
        }
      }
    } else {
      this.warmup = Math.max(0, this.warmup - dt * 3.5);
    }

    this.renderChart();
  }

  renderChart() {
    const ctx = this.ctx;
    const w = CHART_W;
    const h = CHART_H;

    // 1. War Thunder Bathymetric Deep Ocean Paper Base (like Screenshot 3!)
    ctx.fillStyle = '#13314f';
    ctx.fillRect(0, 0, w, h);

    // Subtle bathymetric depth contour ovals
    const contours = [
      { rScale: 0.92, col: '#16395c' },
      { rScale: 0.72, col: '#1a4269' },
      { rScale: 0.5, col: '#1e4b77' },
    ];
    for (const ct of contours) {
      ctx.fillStyle = ct.col;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.5, w * 0.44 * ct.rScale, h * 0.42 * ct.rScale, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Topographic Island Contours matching islands.js
    for (const isl of CHART_ISLANDS) {
      const p = this.worldToChart(isl.x, isl.z);
      const pr = (isl.r / (WORLD_HALF_X * 2)) * w;

      // Shallow coastal reef halo
      ctx.fillStyle = 'rgba(72, 134, 166, 0.35)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr * 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Main island topographic mass
      ctx.fillStyle = isl.home ? '#4b5a42' : '#3a4a3a';
      ctx.strokeStyle = '#738564';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner elevation ring
      ctx.strokeStyle = 'rgba(230, 226, 214, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr * 0.52, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Tactical Navigation Grid Lines + Alphanumeric Sectors
    ctx.strokeStyle = 'rgba(10, 20, 32, 0.42)';
    ctx.lineWidth = 1.5;
    const cols = 8;
    const rows = 6;
    const colW = w / cols;
    const rowH = h / rows;

    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(230, 226, 214, 0.55)';

    for (let c = 1; c < cols; c += 1) {
      ctx.beginPath();
      ctx.moveTo(c * colW, 18);
      ctx.lineTo(c * colW, h - 18);
      ctx.stroke();
      ctx.fillText(String.fromCharCode(64 + c), c * colW - colW * 0.5, 36);
    }
    for (let r = 1; r < rows; r += 1) {
      ctx.beginPath();
      ctx.moveTo(18, r * rowH);
      ctx.lineTo(w - 18, r * rowH);
      ctx.stroke();
      ctx.fillText(String(r), 26, r * rowH - rowH * 0.45);
    }

    // 4. Live Rotating Airfield Radar Sweep Centered on Home Airfield (0, 0)
    const home = this.worldToChart(0, 0);
    const activeRangePx = (this.getActiveRange() / (WORLD_HALF_X * 2)) * w;

    if (this.poweredOn && this.warmup > 0.05) {
      // Radar operational range rings
      ctx.strokeStyle = `rgba(69, 230, 139, ${0.32 * this.warmup})`;
      ctx.lineWidth = 1.5;
      for (const frac of [0.33, 0.66, 1.0]) {
        ctx.beginPath();
        ctx.arc(home.x, home.y, activeRangePx * frac, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rotating emerald radar sweep cone
      const arc = 0.58;
      for (let s = 0; s < 14; s += 1) {
        const a0 = this.sweepAngle - (arc * (s + 1)) / 14;
        const a1 = this.sweepAngle - (arc * s) / 14;
        ctx.fillStyle = `rgba(69, 230, 139, ${(1 - s / 14) * 0.24 * this.warmup})`;
        ctx.beginPath();
        ctx.moveTo(home.x, home.y);
        ctx.arc(home.x, home.y, activeRangePx, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      // Bright leading sweep needle
      ctx.strokeStyle = `rgba(140, 255, 195, ${0.88 * this.warmup})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(
        home.x + Math.cos(this.sweepAngle) * activeRangePx,
        home.y + Math.sin(this.sweepAngle) * activeRangePx
      );
      ctx.stroke();
    }

    // 5. Home Airfield Runway Icon + Friendly Squadron Marker
    ctx.fillStyle = '#45e68b';
    ctx.beginPath();
    ctx.arc(home.x, home.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#e6e2d6';
    ctx.fillText('AIRFIELD RADAR', home.x + 12, home.y + 5);

    // 6. Detected Enemy Threats + Green War Thunder Attack Vector Arrow
    const visible = this.getVisibleContacts();
    const bonuses = progression.getRadarBonuses();
    const selected = this.getSelectedContact();

    if (selected) {
      const sp = this.worldToChart(selected.worldX, selected.worldZ);
      // Bright green War Thunder attack vector arrow from Airfield to Selected Enemy (Screenshot 3!)
      const angle = Math.atan2(sp.y - home.y, sp.x - home.x);
      const startX = home.x + Math.cos(angle) * 18;
      const startY = home.y + Math.sin(angle) * 18;
      const endX = sp.x - Math.cos(angle) * 28;
      const endY = sp.y - Math.sin(angle) * 28;

      ctx.strokeStyle = '#3ef048';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Arrowhead
      ctx.fillStyle = '#3ef048';
      ctx.beginPath();
      ctx.moveTo(endX + Math.cos(angle) * 12, endY + Math.sin(angle) * 12);
      ctx.lineTo(endX + Math.cos(angle + 2.5) * 14, endY + Math.sin(angle + 2.5) * 14);
      ctx.lineTo(endX + Math.cos(angle - 2.5) * 14, endY + Math.sin(angle - 2.5) * 14);
      ctx.closePath();
      ctx.fill();
    }

    for (const c of visible) {
      const p = this.worldToChart(c.worldX, c.worldZ);
      c.px = p.x;
      c.py = p.y;

      const isSelected = selected && selected.id === c.id;
      const isAir = c.missionType === MISSION_TYPES.AIR_INTERCEPT;

      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = COLORS.amberGold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw crisp red War Thunder warship or aircraft silhouette!
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#e02424';
      ctx.strokeStyle = '#ffd59a';
      ctx.lineWidth = 1.5;

      if (isAir) {
        // Aircraft silhouette
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(4, -4);
        ctx.lineTo(18, 2);
        ctx.lineTo(18, 6);
        ctx.lineTo(4, 4);
        ctx.lineTo(3, 13);
        ctx.lineTo(9, 17);
        ctx.lineTo(-9, 17);
        ctx.lineTo(-3, 13);
        ctx.lineTo(-4, 4);
        ctx.lineTo(-18, 6);
        ctx.lineTo(-18, 2);
        ctx.lineTo(-4, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Warship hull silhouette
        ctx.beginPath();
        ctx.moveTo(-22, 4);
        ctx.lineTo(-16, -3);
        ctx.lineTo(-6, -3);
        ctx.lineTo(-4, -10);
        ctx.lineTo(4, -10);
        ctx.lineTo(6, -3);
        ctx.lineTo(18, -3);
        ctx.lineTo(24, 4);
        ctx.lineTo(16, 9);
        ctx.lineTo(-16, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Label underneath contact
      const shortName = bonuses.iffIntel
        ? isAir
          ? 'BOMBER WING'
          : 'BATTLESHIP GROUP'
        : isAir
          ? 'AIR CONTACT'
          : 'NAVAL CONTACT';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillStyle = isSelected ? '#ffb86c' : '#ffe3dd';
      ctx.textAlign = 'center';
      ctx.fillText(shortName, p.x, p.y + 34);
    }

    // 7. Aged Parchment Border Frame around the Tactical Chart (Screenshot 3!)
    ctx.strokeStyle = '#d8cbb0';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#3b2b1d';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    if (!this.poweredOn) {
      ctx.fillStyle = 'rgba(13, 27, 42, 0.58)';
      ctx.fillRect(20, 20, w - 40, h - 40);
      ctx.font = '700 32px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#ffb86c';
      ctx.textAlign = 'center';
      ctx.fillText('RADAR RECEIVER OFFLINE', w / 2, h / 2 - 8);
      ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.fillStyle = '#e6e2d6';
      ctx.fillText('TURN RADAR POWER ON TO SCAN CONTACTS', w / 2, h / 2 + 24);
    }
  }
}
