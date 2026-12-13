// 1940s Tactical Mainland + Coastal Bay Chart Renderer (mapped onto the 3D wooden table).
// Pre-bakes a topographic & bathymetric base canvas from terrain.js getTerrainHeight(x, z),
// then overlays the live sweeping green Airfield Radar cone and clickable Naval / Air threats.

import { COLORS, MISSION_TYPES } from '../config.js';
import { progression } from '../core/progression.js';
import { AIRFIELD_POS, getTerrainHeight } from '../world/terrain.js';

const CHART_W = 1024;
const CHART_H = 736;
const WORLD_HALF_X = 820;
const WORLD_HALF_Z = 590;

const CONTACT_TEMPLATES = [
  {
    id: 'naval_convoy',
    missionType: MISSION_TYPES.NAVAL_STRIKE,
    codename: 'Operation Ten-Go — Coastal Battleship Raid',
    unknownLabel: 'Unidentified Naval Surface Group',
    date: 'April 7, 1945, Dusk',
    conditions: 'Wind SE 6 kt, scattered dusk clouds, coastal bay swell',
    detail: '1x Heavy WWII Battleship + 1x Escort Aircraft Carrier · AA Flak Screen',
    objective: 'Cross the mainland coastline and dive-bomb the enemy battleship group in the eastern bay.',
    unitCount: 2,
    baseRp: 195,
    // Strictly positioned in the open Eastern Coastal Bay (x > 360)
    centerX: 430,
    centerZ: 45,
    orbitRadiusX: 32,
    orbitRadiusZ: 85,
    orbitAngle: 0.4,
    orbitSpeed: 0.075,
  },
  {
    id: 'air_bombers',
    missionType: MISSION_TYPES.AIR_INTERCEPT,
    codename: 'Mainland Intercept — Heavy Bomber Wing',
    unknownLabel: 'Unidentified High-Altitude Air Formation',
    date: 'August 15, 1944, Dusk',
    conditions: 'Clear dusk sky, alpine valley visibility 18 km',
    detail: '3x Four-Engine Heavy Bombers in V-Formation · Defensive Tail Gunners',
    objective: 'Climb over the mainland valleys and shoot down the heavy bomber wing before it reaches the airfield.',
    unitCount: 3,
    baseRp: 185,
    // Positioned over the Northern Mainland Mountain Valleys
    centerX: -65,
    centerZ: -290,
    orbitRadiusX: 160,
    orbitRadiusZ: 95,
    orbitAngle: 1.9,
    orbitSpeed: -0.11,
  },
];

function buildStaticTerrainMap() {
  const off = document.createElement('canvas');
  off.width = CHART_W;
  off.height = CHART_H;
  const octx = off.getContext('2d');
  const img = octx.createImageData(CHART_W, CHART_H);
  const data = img.data;

  // Sample terrain height every 2px for fast startup baking
  for (let py = 0; py < CHART_H; py += 2) {
    const wz = ((py / CHART_H) * 2 - 1) * WORLD_HALF_Z;
    for (let px = 0; px < CHART_W; px += 2) {
      const wx = ((px / CHART_W) * 2 - 1) * WORLD_HALF_X;
      const h = getTerrainHeight(wx, wz);

      let r = 20;
      let g = 54;
      let b = 88;
      if (h <= 0) {
        // War Thunder bathymetric blue ocean shading
        const depth = Math.min(1, Math.abs(h) / 12);
        r = Math.round(28 - depth * 10);
        g = Math.round(74 - depth * 22);
        b = Math.round(118 - depth * 32);
      } else if (h < 5) {
        r = 166; g = 152; b = 114; // Sandy coast
      } else if (h < 34) {
        // Topographic contour lines every 8m
        const band = Math.floor(h / 8) % 2 === 0;
        r = band ? 74 : 84;
        g = band ? 104 : 114;
        b = band ? 64 : 72;
      } else if (h < 72) {
        const band = Math.floor(h / 10) % 2 === 0;
        r = band ? 108 : 118;
        g = band ? 96 : 106;
        b = band ? 64 : 70;
      } else if (h < 108) {
        r = 96; g = 98; b = 104; // Alpine rock
      } else {
        r = 212; g = 222; b = 232; // Snow ridges
      }

      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          const idx = ((py + dy) * CHART_W + (px + dx)) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    }
  }
  octx.putImageData(img, 0, 0);

  // Grid lines & sector labels
  octx.strokeStyle = 'rgba(10, 20, 32, 0.36)';
  octx.lineWidth = 1.5;
  const cols = 8;
  const rows = 6;
  const colW = CHART_W / cols;
  const rowH = CHART_H / rows;
  octx.font = '700 15px "JetBrains Mono", monospace';
  octx.fillStyle = 'rgba(230, 226, 214, 0.58)';

  for (let c = 1; c < cols; c += 1) {
    octx.beginPath();
    octx.moveTo(c * colW, 18);
    octx.lineTo(c * colW, CHART_H - 18);
    octx.stroke();
    octx.fillText(String.fromCharCode(64 + c), c * colW - colW * 0.5, 36);
  }
  for (let r = 1; r < rows; r += 1) {
    octx.beginPath();
    octx.moveTo(18, r * rowH);
    octx.lineTo(CHART_W - 18, r * rowH);
    octx.stroke();
    octx.fillText(String(r), 26, r * rowH - rowH * 0.45);
  }

  // Aged Parchment Chart Frame
  octx.strokeStyle = '#d8cbb0';
  octx.lineWidth = 16;
  octx.strokeRect(8, 8, CHART_W - 16, CHART_H - 16);
  octx.strokeStyle = '#3b2b1d';
  octx.lineWidth = 3;
  octx.strokeRect(18, 18, CHART_W - 36, CHART_H - 36);

  return off;
}

export class RadarSystem {
  constructor() {
    this.poweredOn = true;
    this.sweepAngle = 0;
    this.warmup = 1;
    this.selectedContactId = 'air_bombers';

    this.baseChart = buildStaticTerrainMap();
    this.canvas = document.createElement('canvas');
    this.canvas.width = CHART_W;
    this.canvas.height = CHART_H;
    this.ctx = this.canvas.getContext('2d');

    this.contacts = CONTACT_TEMPLATES.map((tpl) => ({
      ...tpl,
      worldX: tpl.centerX + Math.cos(tpl.orbitAngle) * tpl.orbitRadiusX,
      worldZ: tpl.centerZ + Math.sin(tpl.orbitAngle) * tpl.orbitRadiusZ,
      dist: Math.hypot(tpl.centerX - AIRFIELD_POS.x, tpl.centerZ - AIRFIELD_POS.z),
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
    return Math.min(960, 780 * bonuses.rangeMult);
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

  hitTestUV(u, v) {
    if (!this.poweredOn) return null;
    const px = u * CHART_W;
    const py = (1 - v) * CHART_H;
    const visible = this.getVisibleContacts();
    let best = null;
    let bestDist = 58;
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
      this.sweepAngle = (this.sweepAngle + dt * 1.2 * bonuses.sweepMult) % (Math.PI * 2);

      for (const c of this.contacts) {
        c.orbitAngle = (c.orbitAngle + c.orbitSpeed * dt) % (Math.PI * 2);
        c.worldX = c.centerX + Math.cos(c.orbitAngle) * c.orbitRadiusX;
        c.worldZ = c.centerZ + Math.sin(c.orbitAngle) * c.orbitRadiusZ;
        c.dist = Math.hypot(c.worldX - AIRFIELD_POS.x, c.worldZ - AIRFIELD_POS.z);
      }
    } else {
      this.warmup = Math.max(0, this.warmup - dt * 3.5);
    }

    this.renderChart();
  }

  renderChart() {
    const ctx = this.ctx;
    ctx.drawImage(this.baseChart, 0, 0);

    // Home Airfield Radar Origin (-240, -80)
    const home = this.worldToChart(AIRFIELD_POS.x, AIRFIELD_POS.z);
    const activeRangePx = (this.getActiveRange() / (WORLD_HALF_X * 2)) * CHART_W;

    if (this.poweredOn && this.warmup > 0.05) {
      ctx.strokeStyle = `rgba(69, 230, 139, ${0.34 * this.warmup})`;
      ctx.lineWidth = 1.5;
      for (const frac of [0.33, 0.66, 1.0]) {
        ctx.beginPath();
        ctx.arc(home.x, home.y, activeRangePx * frac, 0, Math.PI * 2);
        ctx.stroke();
      }

      const arc = 0.58;
      for (let s = 0; s < 14; s += 1) {
        const a0 = this.sweepAngle - (arc * (s + 1)) / 14;
        const a1 = this.sweepAngle - (arc * s) / 14;
        ctx.fillStyle = `rgba(69, 230, 139, ${(1 - s / 14) * 0.25 * this.warmup})`;
        ctx.beginPath();
        ctx.moveTo(home.x, home.y);
        ctx.arc(home.x, home.y, activeRangePx, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = `rgba(140, 255, 195, ${0.9 * this.warmup})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(
        home.x + Math.cos(this.sweepAngle) * activeRangePx,
        home.y + Math.sin(this.sweepAngle) * activeRangePx
      );
      ctx.stroke();
    }

    // Airfield Runway Marker
    ctx.fillStyle = '#45e68b';
    ctx.fillRect(home.x - 4, home.y - 12, 8, 24);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#e6e2d6';
    ctx.textAlign = 'left';
    ctx.fillText('AIRFIELD RADAR', home.x + 12, home.y + 4);

    const visible = this.getVisibleContacts();
    const bonuses = progression.getRadarBonuses();
    const selected = this.getSelectedContact();

    if (selected) {
      const sp = this.worldToChart(selected.worldX, selected.worldZ);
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

      if (isSelected) {
        ctx.strokeStyle = COLORS.amberGold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#e02424';
      ctx.strokeStyle = '#ffd59a';
      ctx.lineWidth = 1.5;

      if (isAir) {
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

    if (!this.poweredOn) {
      ctx.fillStyle = 'rgba(13, 27, 42, 0.58)';
      ctx.fillRect(20, 20, CHART_W - 40, CHART_H - 40);
      ctx.font = '700 32px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#ffb86c';
      ctx.textAlign = 'center';
      ctx.fillText('RADAR RECEIVER OFFLINE', CHART_W / 2, CHART_H / 2 - 8);
      ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.fillStyle = '#e6e2d6';
      ctx.fillText('TURN RADAR POWER ON TO SCAN CONTACTS', CHART_W / 2, CHART_H / 2 + 24);
    }
  }
}
