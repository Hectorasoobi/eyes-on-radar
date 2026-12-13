// 1940s Semi-Transparent CRT Phosphor Radar Scope + Dynamic Fleet Contact Generator.
// Connects directly to War Thunder RP radar unlocks (SCR-270 range, Dipole sweep speed,
// IFF target decoding, Coastal Early Warning elite fleets).

import { COLORS, MISSION_TYPES } from '../config.js';
import { progression } from '../core/progression.js';

const MAX_WORLD_RADAR_RADIUS = 580;

const CONTACT_TEMPLATES = [
  {
    id: 'naval_south_convoy',
    missionType: MISSION_TYPES.NAVAL_STRIKE,
    codename: 'GÜNEY DENİZ KONVOYU',
    unknownLabel: 'BİLİNMEYEN DENİZ TEMASI',
    detail: '3x Muhrip & İkmal Gemisi · Alçak Uçaksavar',
    threat: 'ORTA',
    unitCount: 3,
    isElite: false,
    baseRp: 155,
    angle: 0.9,
    dist: 295,
    orbitSpeed: 0.045,
  },
  {
    id: 'air_west_squadron',
    missionType: MISSION_TYPES.AIR_INTERCEPT,
    codename: 'BATI BOMBARDIMAN FİLOSU',
    unknownLabel: 'BİLİNMEYEN HAVA TEMASI',
    detail: '4x Çift Motorlu Bombardıman Uçağı · V-Formasyon',
    threat: 'ORTA',
    unitCount: 4,
    isElite: false,
    baseRp: 165,
    angle: 2.75,
    dist: 315,
    orbitSpeed: -0.085,
  },
  {
    id: 'naval_far_fleet',
    missionType: MISSION_TYPES.NAVAL_STRIKE,
    codename: 'KUZEY MUHRİP GRUBU',
    unknownLabel: 'UZAK DENİZ TEMASI',
    detail: '4x Hızlı Muhrip · Yoğun Flak Koruması',
    threat: 'YÜKSEK',
    unitCount: 4,
    isElite: false,
    requiresLongRange: true,
    baseRp: 210,
    angle: -1.15,
    dist: 455,
    orbitSpeed: 0.04,
  },
  {
    id: 'air_elite_wing',
    missionType: MISSION_TYPES.AIR_INTERCEPT,
    codename: 'ELİT TAARRUZ HAVA FİLOSU',
    unknownLabel: 'AĞIR HAVA TEMASI',
    detail: '5x Ağır Bombardıman & Eskort · Yüksek RP',
    threat: 'KRİTİK',
    unitCount: 5,
    isElite: true,
    baseRp: 265,
    angle: -2.35,
    dist: 370,
    orbitSpeed: -0.095,
  },
  {
    id: 'naval_cruiser_taskforce',
    missionType: MISSION_TYPES.NAVAL_STRIKE,
    codename: 'ZIRHLI KRUVAZÖR FİLOSU',
    unknownLabel: 'AĞIR DENİZ TEMASI',
    detail: '1x Zırhlı Kruvazör + 3x Muhrip · Yüksek RP',
    threat: 'KRİTİK',
    unitCount: 4,
    hasCruiser: true,
    isElite: true,
    baseRp: 280,
    angle: 0.15,
    dist: 485,
    orbitSpeed: 0.032,
  },
];

export class RadarSystem {
  constructor() {
    this.poweredOn = true;
    this.sweepAngle = 0;
    this.warmup = 1;
    this.selectedContactId = null;
    this.canvas = null;
    this.ctx = null;
    this.onSelect = null;

    this.contacts = CONTACT_TEMPLATES.map((tpl) => ({
      ...tpl,
      worldX: Math.cos(tpl.angle) * tpl.dist,
      worldZ: Math.sin(tpl.angle) * tpl.dist,
      glow: 0.85,
      detected: true,
      screenX: 0,
      screenY: 0,
    }));
  }

  attachCanvas(canvas, onSelect) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.onSelect = onSelect;

    if (this.canvas) {
      this.canvas.onclick = (e) => {
        if (!this.poweredOn) return;
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const clicked = this.hitTest(px, py);
        if (clicked) {
          this.selectContact(clicked.id);
        }
      };
    }
  }

  togglePower() {
    this.poweredOn = !this.poweredOn;
    if (this.poweredOn) {
      this.warmup = 0.05;
    } else {
      this.selectedContactId = null;
    }
    return this.poweredOn;
  }

  getActiveRange() {
    const bonuses = progression.getRadarBonuses();
    return Math.min(MAX_WORLD_RADAR_RADIUS, 395 * bonuses.rangeMult);
  }

  getVisibleContacts() {
    if (!this.poweredOn) return [];
    const bonuses = progression.getRadarBonuses();
    const activeRange = this.getActiveRange();

    return this.contacts.filter((c) => {
      if (c.isElite && !bonuses.eliteContacts) return false;
      if (c.dist > activeRange) return false;
      return true;
    });
  }

  selectContact(id) {
    const visible = this.getVisibleContacts();
    const found = visible.find((c) => c.id === id) || null;
    this.selectedContactId = found ? found.id : null;
    if (this.onSelect) this.onSelect(found);
    return found;
  }

  getSelectedContact() {
    if (!this.poweredOn || !this.selectedContactId) return null;
    return this.getVisibleContacts().find((c) => c.id === this.selectedContactId) || null;
  }

  hitTest(px, py) {
    const visible = this.getVisibleContacts();
    let best = null;
    let bestDist = 26;
    for (const c of visible) {
      const d = Math.hypot(px - c.screenX, py - c.screenY);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  update(dt) {
    const bonuses = progression.getRadarBonuses();

    if (this.poweredOn) {
      this.warmup = Math.min(1, this.warmup + dt * 2.2);
      const prevAngle = this.sweepAngle;
      this.sweepAngle = (this.sweepAngle + dt * 1.15 * bonuses.sweepMult) % (Math.PI * 2);

      // Update orbiting fleet contacts & light up phosphor blips as sweep passes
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
          c.detected = true;
        } else {
          const decayRate = Math.max(0.12, 0.32 - bonuses.blipFadeBonus * 0.08);
          c.glow = Math.max(0.28, c.glow - dt * decayRate);
        }
      }
    } else {
      this.warmup = Math.max(0, this.warmup - dt * 3.5);
    }

    if (this.canvas && this.ctx) {
      this.renderScope();
    }
  }

  renderScope() {
    const canvas = this.canvas;
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.min(canvas.clientWidth || 320, canvas.clientHeight || 320);
    if (size < 40) return;

    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 12;

    // Circular CRT phosphor glass backdrop (semi-transparent so live 3D islands peek through!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, radius);
    if (this.poweredOn) {
      grad.addColorStop(0, `rgba(16, 48, 32, ${0.72 * this.warmup})`);
      grad.addColorStop(0.75, `rgba(8, 26, 20, ${0.78 * this.warmup})`);
      grad.addColorStop(1, 'rgba(6, 16, 14, 0.88)');
    } else {
      grad.addColorStop(0, 'rgba(10, 16, 18, 0.86)');
      grad.addColorStop(1, 'rgba(6, 10, 14, 0.94)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle vintage CRT scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1.5);
    }

    if (this.poweredOn && this.warmup > 0.1) {
      const activeRange = this.getActiveRange();
      const activeRadiusPx = (activeRange / MAX_WORLD_RADAR_RADIUS) * radius;

      // Range rings
      ctx.strokeStyle = `rgba(69, 230, 139, ${0.22 * this.warmup})`;
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.arc(cx, cy, (radius * i) / 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Crosshairs
      ctx.beginPath();
      ctx.moveTo(cx - radius, cy);
      ctx.lineTo(cx + radius, cy);
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx, cy + radius);
      ctx.stroke();

      // Active operational range perimeter (shows why SCR-270 expands radar reach!)
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = `rgba(212, 163, 89, ${0.65 * this.warmup})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, activeRadiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Rotating Phosphor Sweep Cone (conic fade approximation with 14 wedges)
      const trailArc = 0.65;
      for (let w = 0; w < 14; w += 1) {
        const a0 = this.sweepAngle - (trailArc * (w + 1)) / 14;
        const a1 = this.sweepAngle - (trailArc * w) / 14;
        const alpha = (1 - w / 14) * 0.24 * this.warmup;
        ctx.fillStyle = `rgba(69, 230, 139, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, activeRadiusPx, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      // Bright leading sweep line
      ctx.strokeStyle = `rgba(140, 255, 190, ${0.92 * this.warmup})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(this.sweepAngle) * activeRadiusPx,
        cy + Math.sin(this.sweepAngle) * activeRadiusPx
      );
      ctx.stroke();

      // Home Base center dot (Hangar island)
      ctx.fillStyle = COLORS.amberGold;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Draw Detected Contacts (Blips)
      const visible = this.getVisibleContacts();
      for (const c of visible) {
        const bx = cx + (c.worldX / MAX_WORLD_RADAR_RADIUS) * radius;
        const by = cy + (c.worldZ / MAX_WORLD_RADAR_RADIUS) * radius;
        c.screenX = bx;
        c.screenY = by;

        const isSelected = c.id === this.selectedContactId;
        const isAir = c.missionType === MISSION_TYPES.AIR_INTERCEPT;
        const baseColor = c.isElite
          ? '#FFB86C'
          : isAir
            ? '#FF3B4E'
            : '#45E68B';

        // Outer phosphor glow ring
        ctx.beginPath();
        ctx.arc(bx, by, isSelected ? 15 : 10, 0, Math.PI * 2);
        ctx.fillStyle = isSelected
          ? 'rgba(255, 184, 108, 0.24)'
          : `rgba(69, 230, 139, ${0.14 * c.glow})`;
        ctx.fill();

        // Selection bracket
        if (isSelected) {
          ctx.strokeStyle = COLORS.amberGold;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bx, by, 14, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Distinct geometric blip shape: Triangle = Air Squadron, Diamond = Naval Fleet
        ctx.save();
        ctx.translate(bx, by);
        ctx.fillStyle = baseColor;
        ctx.globalAlpha = Math.max(0.55, c.glow);
        ctx.beginPath();
        if (isAir) {
          ctx.moveTo(0, -6.5);
          ctx.lineTo(6, 5.5);
          ctx.lineTo(-6, 5.5);
        } else {
          ctx.moveTo(0, -6.5);
          ctx.lineTo(6.5, 0);
          ctx.lineTo(0, 6.5);
          ctx.lineTo(-6.5, 0);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Short phosphor tag next to blip
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillStyle = isSelected ? COLORS.amberGold : 'rgba(236, 231, 213, 0.88)';
        ctx.textAlign = 'center';
        ctx.fillText(isAir ? 'HAVA' : 'DENİZ', bx, by + 18);
      }
    } else {
      // Radar OFF message right inside the glass scope
      ctx.font = '700 13px "Chakra Petch", sans-serif';
      ctx.fillStyle = 'rgba(212, 163, 89, 0.72)';
      ctx.textAlign = 'center';
      ctx.fillText('RADAR KAPALI', cx, cy - 6);
      ctx.font = '400 10px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(236, 231, 213, 0.55)';
      ctx.fillText('GÜÇ ŞALTERİNİ AÇIN', cx, cy + 12);
    }

    ctx.restore();

    // Brushed brass circular bezel around the CRT scope
    ctx.strokeStyle = COLORS.brass;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 1.5, 0, Math.PI * 2);
    ctx.stroke();

    // Cardinal degree ticks (N / E / S / W)
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = COLORS.brass;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', cx, 6);
    ctx.fillText('G', cx, size - 6);
    ctx.fillText('D', size - 6, cy);
    ctx.fillText('B', 6, cy);

    ctx.restore();
  }
}
