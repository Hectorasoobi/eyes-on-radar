// 1940s Tactical 16km Theater Chart Renderer (mapped onto 3D wooden table & tent map).
// Dynamically bakes a topographic & bathymetric base canvas from MapGenerator.sampleTheaterHeight
// for the currently selected mission's theater (PACIFIC_ATOLL / NORWEGIAN_FJORD / EL_ALAMEIN).

import { COLORS, MISSION_TYPES, WORLD } from '../config.js';
import { progression } from '../core/progression.js';
import { MISSION_CATALOG } from '../missions/MissionCatalog.js';
import { THEATERS, sampleTheaterHeight } from '../world/MapGenerator.js';

const CHART_W = 1024;
const CHART_H = 736;
const WORLD_HALF_X = 7800;
const WORLD_HALF_Z = 6800;

const bakedTheaterCache = new Map();

function buildStaticTheaterMap(theaterId) {
  if (bakedTheaterCache.has(theaterId)) return bakedTheaterCache.get(theaterId);

  const off = document.createElement('canvas');
  off.width = CHART_W;
  off.height = CHART_H;
  const octx = off.getContext('2d');
  const img = octx.createImageData(CHART_W, CHART_H);
  const data = img.data;
  const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;

  // Sample 16km heightfield every 4px for crisp sub-20ms chart generation
  for (let py = 0; py < CHART_H; py += 4) {
    const wz = ((py / CHART_H) * 2 - 1) * WORLD_HALF_Z;
    for (let px = 0; px < CHART_W; px += 4) {
      const wx = ((px / CHART_W) * 2 - 1) * WORLD_HALF_X;
      const h = sampleTheaterHeight(theaterId, wx, wz);

      let r = 20;
      let g = 54;
      let b = 88;
      if (spec.hasOcean && h <= 0) {
        const depth = Math.min(1, Math.abs(h) / 22);
        r = Math.round(28 - depth * 12);
        g = Math.round(78 - depth * 28);
        b = Math.round(128 - depth * 36);
      } else if (theaterId === 'EL_ALAMEIN') {
        const band = Math.floor(h / 24) % 2 === 0;
        if (h < 42) {
          r = band ? 186 : 174;
          g = band ? 150 : 140;
          b = band ? 98 : 90;
        } else if (h < 130) {
          r = band ? 158 : 146;
          g = band ? 122 : 112;
          b = band ? 78 : 70;
        } else {
          r = 122;
          g = 94;
          b = 64;
        }
      } else if (theaterId === 'NORWEGIAN_FJORD') {
        if (h < 65) {
          r = 64;
          g = 86;
          b = 66;
        } else if (h < 220) {
          const band = Math.floor(h / 40) % 2 === 0;
          r = band ? 94 : 104;
          g = band ? 98 : 108;
          b = band ? 104 : 114;
        } else {
          r = 212;
          g = 222;
          b = 232;
        }
      } else if (theaterId === 'BOSPHORUS_CITY') {
        if (h < 4) {
          r = 166;
          g = 152;
          b = 128;
        } else if (h < 125) {
          const block = (Math.floor(px / 8) + Math.floor(py / 8)) % 2 === 0;
          r = block ? 148 : 134;
          g = block ? 128 : 116;
          b = block ? 108 : 98;
        } else {
          r = 76;
          g = 104;
          b = 64;
        }
      } else if (h < 5) {
        r = 186;
        g = 170;
        b = 128;
      } else if (h < 120) {
        const band = Math.floor(h / 30) % 2 === 0;
        r = band ? 68 : 78;
        g = band ? 104 : 114;
        b = band ? 58 : 66;
      } else {
        r = 104;
        g = 104;
        b = 100;
      }

      for (let dy = 0; dy < 4; dy += 1) {
        for (let dx = 0; dx < 4; dx += 1) {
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

  // Supply Highway marker on El Alamein chart
  if (theaterId === 'EL_ALAMEIN') {
    const ry = (( -600 + WORLD_HALF_Z) / (WORLD_HALF_Z * 2)) * CHART_H;
    octx.strokeStyle = 'rgba(235, 205, 145, 0.45)';
    octx.lineWidth = 3;
    octx.setLineDash([8, 6]);
    octx.beginPath();
    octx.moveTo(40, ry);
    octx.lineTo(CHART_W - 40, ry);
    octx.stroke();
    octx.setLineDash([]);
  }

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

  bakedTheaterCache.set(theaterId, off);
  return off;
}

export class RadarSystem {
  constructor() {
    this.poweredOn = true;
    this.sweepAngle = 0;
    this.warmup = 1;

    this.contacts = MISSION_CATALOG.map((m) => ({
      ...m,
      worldX: m.targetPos.x,
      worldZ: m.targetPos.z,
      dist: Math.hypot(m.targetPos.x - WORLD.runwayPos.x, m.targetPos.z - WORLD.runwayPos.z),
      px: CHART_W / 2,
      py: CHART_H / 2,
    }));

    this.selectedContactId = this.contacts[0]?.id || 'airfield_scramble';
    this.canvas = document.createElement('canvas');
    this.canvas.width = CHART_W;
    this.canvas.height = CHART_H;
    this.ctx = this.canvas.getContext('2d');

    this.renderChart();
  }

  invalidateTheaterCache(theaterId) {
    if (theaterId) bakedTheaterCache.delete(theaterId);
    else bakedTheaterCache.clear();
    this.renderChart();
  }

  togglePower() {
    this.poweredOn = !this.poweredOn;
    if (this.poweredOn) {
      this.warmup = 0.08;
      if (!this.selectedContactId && this.contacts[0]) {
        this.selectedContactId = this.contacts[0].id;
      }
    } else {
      this.selectedContactId = null;
    }
    this.renderChart();
    return this.poweredOn;
  }

  getActiveRange() {
    const bonuses = progression.getRadarBonuses();
    return Math.min(12500, 9500 * bonuses.rangeMult);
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
    const activeTheater = this.getSelectedContact()?.theaterId || 'PACIFIC_ATOLL';
    const visible = this.getVisibleContacts().filter((c) => c.theaterId === activeTheater);
    let best = null;
    let bestDist = 64;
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
    } else {
      this.warmup = Math.max(0, this.warmup - dt * 3.5);
    }
    this.renderChart();
  }

  renderChart() {
    const ctx = this.ctx;
    const selected = this.getSelectedContact();
    const theaterId = selected?.theaterId || 'PACIFIC_ATOLL';
    const baseChart = buildStaticTheaterMap(theaterId);
    ctx.drawImage(baseChart, 0, 0);

    // Friendly 1,200m Runway Origin (0, 5500)
    const home = this.worldToChart(WORLD.runwayPos.x, WORLD.runwayPos.z);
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

    // Friendly Runway Strip & North Heading Arrow
    ctx.fillStyle = '#45e68b';
    ctx.fillRect(home.x - 4, home.y - 18, 8, 36);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#e6e2d6';
    ctx.textAlign = 'left';
    ctx.fillText('FRIENDLY RUNWAY (1,200m)', home.x + 12, home.y + 4);

    // Draw Theater Label top-left
    const tSpec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
    ctx.fillStyle = 'rgba(12, 18, 26, 0.72)';
    ctx.fillRect(26, 26, 260, 28);
    ctx.fillStyle = '#ffb86c';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`THEATER: ${tSpec.name.toUpperCase()}`, 36, 45);

    const visible = this.getVisibleContacts().filter((c) => c.theaterId === theaterId);
    const bonuses = progression.getRadarBonuses();

    if (selected) {
      const sp = this.worldToChart(selected.worldX, selected.worldZ);
      const angle = Math.atan2(sp.y - home.y, sp.x - home.x);
      const startX = home.x + Math.cos(angle) * 22;
      const startY = home.y + Math.sin(angle) * 22;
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
      const isAir =
        c.missionType === MISSION_TYPES.AIR_INTERCEPT ||
        c.missionType === MISSION_TYPES.AIRFIELD_DEFENSE;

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
      } else if (c.missionType === MISSION_TYPES.NAVAL_STRIKE) {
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
      } else {
        // Armored / Radar diamond bunker marker
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(16, 0);
        ctx.lineTo(0, 14);
        ctx.lineTo(-16, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      const distKm = (c.dist / 1000).toFixed(1);
      const labelText = bonuses.iffIntel
        ? `${c.tag} · ${distKm} KM`
        : `${c.tag} CONTACT · ${distKm} KM`;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = isSelected ? '#ffb86c' : '#ffe3dd';
      ctx.textAlign = 'center';
      ctx.fillText(labelText, p.x, p.y + 34);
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
