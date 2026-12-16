// 1940s "Strike From The Skies" Weathered Parchment 16km Theater Cartography Renderer.
// Renders aged yellowed sepia parchment paper, hand-inked coastlines & topographic contours,
// sharp black A–J / 0–9 coordinate grid, serif military stamps, and glowing soft red pulsing blips
// synced seamlessly with clickable UV contact hit-testing and radar sweep arcs.

import { COLORS, MISSION_TYPES, WORLD } from '../config.js';
import { progression } from '../core/progression.js';
import { MISSION_CATALOG } from '../missions/MissionCatalog.js';
import { THEATERS, sampleTheaterHeight } from '../world/MapGenerator.js';

const CHART_W = 1024;
const CHART_H = 736;
const PAD_L = 46;
const PAD_T = 46;
const PAD_R = 26;
const PAD_B = 26;
const INNER_W = CHART_W - PAD_L - PAD_R;
const INNER_H = CHART_H - PAD_T - PAD_B;
const WORLD_HALF_X = 7800;
const WORLD_HALF_Z = 6800;

const bakedTheaterCache = new Map();

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildStaticTheaterMap(theaterId) {
  if (bakedTheaterCache.has(theaterId)) return bakedTheaterCache.get(theaterId);

  const off = document.createElement('canvas');
  off.width = CHART_W;
  off.height = CHART_H;
  const octx = off.getContext('2d');
  const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
  const rng = seededRand(theaterId.length * 9173 + 1944);

  // Outer Aged Parchment Border
  octx.fillStyle = '#c8b68e';
  octx.fillRect(0, 0, CHART_W, CHART_H);

  // Sample 16km heightfield into inner cartography rectangle at 4px steps
  const colsPx = Math.ceil(INNER_W / 4);
  const rowsPx = Math.ceil(INNER_H / 4);
  const hGrid = new Float32Array(colsPx * rowsPx);

  for (let ry = 0; ry < rowsPx; ry += 1) {
    const v = (ry * 4) / INNER_H;
    const wz = (v * 2 - 1) * WORLD_HALF_Z;
    for (let rx = 0; rx < colsPx; rx += 1) {
      const u = (rx * 4) / INNER_W;
      const wx = (u * 2 - 1) * WORLD_HALF_X;
      hGrid[ry * colsPx + rx] = sampleTheaterHeight(theaterId, wx, wz);
    }
  }

  const img = octx.createImageData(INNER_W, INNER_H);
  const data = img.data;

  for (let py = 0; py < INNER_H; py += 1) {
    const gy = Math.min(rowsPx - 1, Math.floor(py / 4));
    for (let px = 0; px < INNER_W; px += 1) {
      const gx = Math.min(colsPx - 1, Math.floor(px / 4));
      const idxGrid = gy * colsPx + gx;
      const h = hGrid[idxGrid];
      const hRight = gx + 1 < colsPx ? hGrid[idxGrid + 1] : h;
      const hDown = gy + 1 < rowsPx ? hGrid[idxGrid + colsPx] : h;

      // Subtle paper fiber grain
      const grain = (((px * 37 + py * 91) ^ (px * py)) & 7) - 3.5;

      let r = 216;
      let g = 200;
      let b = 160;

      if (spec.hasOcean && h <= 0) {
        // Muted weathered parchment wash for ocean & straits
        const depth = Math.min(1, Math.abs(h) / 28);
        r = Math.round(176 - depth * 22 + grain * 0.6);
        g = Math.round(180 - depth * 20 + grain * 0.6);
        b = Math.round(164 - depth * 14 + grain * 0.6);
      } else {
        // Warm sepia parchment land elevation washes
        const elev = Math.min(1, Math.max(0, h) / (spec.elevMax || 620));
        r = Math.round(220 - elev * 46 + grain);
        g = Math.round(202 - elev * 50 + grain);
        b = Math.round(162 - elev * 54 + grain);
      }

      // Crisp hand-inked shoreline & topographic contour lines every 55m
      const isCoast = spec.hasOcean && ((h > 0 && (hRight <= 0 || hDown <= 0)) || (h <= 0 && (hRight > 0 || hDown > 0)));
      const bandA = Math.floor(Math.max(0, h) / 55);
      const bandB = Math.floor(Math.max(0, hRight) / 55);
      const bandC = Math.floor(Math.max(0, hDown) / 55);
      const isContour = h > 2 && (bandA !== bandB || bandA !== bandC);

      if (isCoast) {
        r = 46;
        g = 36;
        b = 24;
      } else if (isContour) {
        r = Math.round(r * 0.64);
        g = Math.round(g * 0.6);
        b = Math.round(b * 0.56);
      }

      const idx = (py * INNER_W + px) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  octx.putImageData(img, PAD_L, PAD_T);

  // Authentic coffee/tea stain rings & parchment wear splotches
  for (let s = 0; s < 7; s += 1) {
    const sx = PAD_L + 80 + rng() * (INNER_W - 160);
    const sy = PAD_T + 70 + rng() * (INNER_H - 140);
    const sr = 28 + rng() * 68;
    const stain = octx.createRadialGradient(sx, sy, sr * 0.25, sx, sy, sr);
    stain.addColorStop(0, 'rgba(138, 102, 58, 0.04)');
    stain.addColorStop(0.75, 'rgba(122, 86, 44, 0.12)');
    stain.addColorStop(1, 'rgba(122, 86, 44, 0)');
    octx.fillStyle = stain;
    octx.beginPath();
    octx.arc(sx, sy, sr, 0, Math.PI * 2);
    octx.fill();
  }

  // Subtle folded parchment crease lines
  octx.strokeStyle = 'rgba(72, 52, 32, 0.18)';
  octx.lineWidth = 2;
  octx.beginPath();
  octx.moveTo(PAD_L + INNER_W * 0.5, PAD_T);
  octx.lineTo(PAD_L + INNER_W * 0.5, PAD_T + INNER_H);
  octx.moveTo(PAD_L, PAD_T + INNER_H * 0.5);
  octx.lineTo(PAD_L + INNER_W, PAD_T + INNER_H * 0.5);
  octx.stroke();

  // Supply Highway marker on El Alamein chart
  if (theaterId === 'EL_ALAMEIN') {
    const ry = PAD_T + ((-600 + WORLD_HALF_Z) / (WORLD_HALF_Z * 2)) * INNER_H;
    octx.strokeStyle = 'rgba(74, 48, 28, 0.65)';
    octx.lineWidth = 2.5;
    octx.setLineDash([10, 6]);
    octx.beginPath();
    octx.moveTo(PAD_L + 24, ry);
    octx.lineTo(PAD_L + INNER_W - 24, ry);
    octx.stroke();
    octx.setLineDash([]);
    octx.font = 'italic 600 12px Georgia, serif';
    octx.fillStyle = 'rgba(64, 42, 24, 0.72)';
    octx.fillText('SUPPLY HIGHWAY', PAD_L + 42, ry - 8);
  }

  // Sharp Black Coordinate Grid: A through J top border, 0 through 9 left border
  const cols = 10;
  const rows = 10;
  const colW = INNER_W / cols;
  const rowH = INNER_H / rows;

  octx.strokeStyle = 'rgba(26, 20, 14, 0.42)';
  octx.lineWidth = 1.2;
  octx.font = '700 16px Georgia, "Times New Roman", serif';
  octx.fillStyle = '#241b12';
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';

  for (let c = 0; c <= cols; c += 1) {
    const x = PAD_L + c * colW;
    octx.beginPath();
    octx.moveTo(x, PAD_T);
    octx.lineTo(x, PAD_T + INNER_H);
    octx.stroke();
    if (c < cols) {
      octx.fillText(String.fromCharCode(65 + c), x + colW * 0.5, PAD_T * 0.54);
    }
  }
  for (let r = 0; r <= rows; r += 1) {
    const y = PAD_T + r * rowH;
    octx.beginPath();
    octx.moveTo(PAD_L, y);
    octx.lineTo(PAD_L + INNER_W, y);
    octx.stroke();
    if (r < rows) {
      octx.fillText(String(r), PAD_L * 0.5, y + rowH * 0.5);
    }
  }

  // Crisp double-ink inner frame & aged border vignette
  const edgeVig = octx.createRadialGradient(
    CHART_W * 0.5,
    CHART_H * 0.5,
    INNER_W * 0.34,
    CHART_W * 0.5,
    CHART_H * 0.5,
    INNER_W * 0.68
  );
  edgeVig.addColorStop(0, 'rgba(0,0,0,0)');
  edgeVig.addColorStop(1, 'rgba(42, 28, 16, 0.28)');
  octx.fillStyle = edgeVig;
  octx.fillRect(0, 0, CHART_W, CHART_H);

  octx.strokeStyle = '#2b2015';
  octx.lineWidth = 3;
  octx.strokeRect(PAD_L, PAD_T, INNER_W, INNER_H);
  octx.lineWidth = 1.5;
  octx.strokeRect(6, 6, CHART_W - 12, CHART_H - 12);

  // Vintage serif military stamp & penciled sector notes
  octx.save();
  octx.fillStyle = 'rgba(222, 206, 170, 0.86)';
  octx.strokeStyle = '#332417';
  octx.lineWidth = 1.6;
  octx.fillRect(PAD_L + 16, PAD_T + 14, 290, 52);
  octx.strokeRect(PAD_L + 16, PAD_T + 14, 290, 52);
  octx.textAlign = 'left';
  octx.fillStyle = '#2b1c12';
  octx.font = '700 12px Georgia, "Times New Roman", serif';
  octx.fillText('COMMAND HEADQUARTERS · 16KM SECTOR', PAD_L + 28, PAD_T + 31);
  octx.font = '700 16px Georgia, "Times New Roman", serif';
  octx.fillStyle = '#5c1e16';
  octx.fillText(spec.name.toUpperCase(), PAD_L + 28, PAD_T + 51);
  octx.restore();

  // Hand-inked Compass Rose bottom-left
  const compX = PAD_L + 58;
  const compY = PAD_T + INNER_H - 54;
  octx.save();
  octx.strokeStyle = 'rgba(42, 30, 18, 0.72)';
  octx.fillStyle = 'rgba(42, 30, 18, 0.78)';
  octx.lineWidth = 1.5;
  octx.beginPath();
  octx.arc(compX, compY, 22, 0, Math.PI * 2);
  octx.stroke();
  octx.beginPath();
  octx.moveTo(compX, compY - 27);
  octx.lineTo(compX + 5, compY);
  octx.lineTo(compX, compY + 27);
  octx.lineTo(compX - 5, compY);
  octx.closePath();
  octx.fill();
  octx.font = '700 11px Georgia, serif';
  octx.textAlign = 'center';
  octx.fillText('N', compX, compY - 34);
  octx.restore();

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
    let bestDist = 66;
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
    const px = PAD_L + ((wx + WORLD_HALF_X) / (WORLD_HALF_X * 2)) * INNER_W;
    const py = PAD_T + ((wz + WORLD_HALF_Z) / (WORLD_HALF_Z * 2)) * INNER_H;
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
    const activeRangePx = (this.getActiveRange() / (WORLD_HALF_X * 2)) * INNER_W;

    if (this.poweredOn && this.warmup > 0.05) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD_L, PAD_T, INNER_W, INNER_H);
      ctx.clip();

      ctx.strokeStyle = `rgba(38, 92, 48, ${0.32 * this.warmup})`;
      ctx.lineWidth = 1.4;
      for (const frac of [0.33, 0.66, 1.0]) {
        ctx.beginPath();
        ctx.arc(home.x, home.y, activeRangePx * frac, 0, Math.PI * 2);
        ctx.stroke();
      }

      const arc = 0.56;
      for (let s = 0; s < 14; s += 1) {
        const a0 = this.sweepAngle - (arc * (s + 1)) / 14;
        const a1 = this.sweepAngle - (arc * s) / 14;
        ctx.fillStyle = `rgba(54, 152, 74, ${(1 - s / 14) * 0.16 * this.warmup})`;
        ctx.beginPath();
        ctx.moveTo(home.x, home.y);
        ctx.arc(home.x, home.y, activeRangePx, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = `rgba(42, 138, 66, ${0.72 * this.warmup})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(
        home.x + Math.cos(this.sweepAngle) * activeRangePx,
        home.y + Math.sin(this.sweepAngle) * activeRangePx
      );
      ctx.stroke();
      ctx.restore();
    }

    // Friendly Runway Strip & Stamped AIRFIELD HQ Marker
    ctx.fillStyle = '#1f4d2c';
    ctx.fillRect(home.x - 4, home.y - 16, 8, 32);
    ctx.strokeStyle = '#efe5cb';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(home.x - 4, home.y - 16, 8, 32);
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#1b3d24';
    ctx.textAlign = 'left';
    ctx.fillText('AIRFIELD HQ', home.x + 12, home.y + 4);

    const visible = this.getVisibleContacts().filter((c) => c.theaterId === theaterId);
    const bonuses = progression.getRadarBonuses();

    if (selected) {
      const sp = this.worldToChart(selected.worldX, selected.worldZ);
      const angle = Math.atan2(sp.y - home.y, sp.x - home.x);
      const startX = home.x + Math.cos(angle) * 20;
      const startY = home.y + Math.sin(angle) * 20;
      const endX = sp.x - Math.cos(angle) * 28;
      const endY = sp.y - Math.sin(angle) * 28;

      ctx.save();
      ctx.strokeStyle = '#8b1a14';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#8b1a14';
      ctx.beginPath();
      ctx.moveTo(endX + Math.cos(angle) * 11, endY + Math.sin(angle) * 11);
      ctx.lineTo(endX + Math.cos(angle + 2.5) * 12, endY + Math.sin(angle + 2.5) * 12);
      ctx.lineTo(endX + Math.cos(angle - 2.5) * 12, endY + Math.sin(angle - 2.5) * 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let idx = 0; idx < visible.length; idx += 1) {
      const c = visible[idx];
      const p = this.worldToChart(c.worldX, c.worldZ);
      c.px = p.x;
      c.py = p.y;

      const isSelected = selected && selected.id === c.id;
      const isAir =
        c.missionType === MISSION_TYPES.AIR_INTERCEPT ||
        c.missionType === MISSION_TYPES.AIRFIELD_DEFENSE;

      const pulse = 0.78 + 0.22 * Math.sin(this.sweepAngle * 2.5 + idx * 1.4);
      const haloR = (isSelected ? 34 : 26) * pulse;

      // Ominous soft glowing red pulsing aura directly on parchment grid
      const aura = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, haloR);
      aura.addColorStop(0, 'rgba(255, 58, 36, 0.96)');
      aura.addColorStop(0.38, 'rgba(218, 28, 18, 0.56)');
      aura.addColorStop(1, 'rgba(180, 14, 10, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      if (isSelected) {
        ctx.strokeStyle = `rgba(185, 24, 16, ${0.85 * pulse})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 24, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#d91c14';
      ctx.strokeStyle = '#2d0c09';
      ctx.lineWidth = 1.4;

      if (isAir) {
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(3.5, -3);
        ctx.lineTo(16, 2);
        ctx.lineTo(16, 5.5);
        ctx.lineTo(3.5, 3.5);
        ctx.lineTo(2.5, 11);
        ctx.lineTo(8, 14.5);
        ctx.lineTo(-8, 14.5);
        ctx.lineTo(-2.5, 11);
        ctx.lineTo(-3.5, 3.5);
        ctx.lineTo(-16, 5.5);
        ctx.lineTo(-16, 2);
        ctx.lineTo(-3.5, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (c.missionType === MISSION_TYPES.NAVAL_STRIKE) {
        ctx.beginPath();
        ctx.moveTo(-19, 3);
        ctx.lineTo(-14, -3);
        ctx.lineTo(-5, -3);
        ctx.lineTo(-3, -9);
        ctx.lineTo(3, -9);
        ctx.lineTo(5, -3);
        ctx.lineTo(15, -3);
        ctx.lineTo(21, 3);
        ctx.lineTo(14, 8);
        ctx.lineTo(-14, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(14, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // High-contrast dark ink callout badge below glowing red blip
      const distKm = (c.dist / 1000).toFixed(1);
      const labelText = bonuses.iffIntel
        ? `${c.tag} · ${distKm} KM`
        : `${c.tag} CONTACT · ${distKm} KM`;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      const tw = ctx.measureText(labelText).width + 12;
      ctx.fillStyle = 'rgba(28, 22, 16, 0.82)';
      ctx.fillRect(p.x - tw * 0.5, p.y + 20, tw, 18);
      ctx.fillStyle = isSelected ? '#ffcf7d' : '#f4e7d2';
      ctx.textAlign = 'center';
      ctx.fillText(labelText, p.x, p.y + 33);
    }

    if (!this.poweredOn) {
      ctx.fillStyle = 'rgba(28, 22, 15, 0.56)';
      ctx.fillRect(PAD_L, PAD_T, INNER_W, INNER_H);
      ctx.font = '700 28px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#e8d7b8';
      ctx.textAlign = 'center';
      ctx.fillText('RECEIVER STANDBY', PAD_L + INNER_W / 2, PAD_T + INNER_H / 2 - 12);
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffb86c';
      ctx.fillText('FLIP POWER SWITCH ON CONSOLE TO SCAN', PAD_L + INNER_W / 2, PAD_T + INNER_H / 2 + 18);
    }
  }
}
