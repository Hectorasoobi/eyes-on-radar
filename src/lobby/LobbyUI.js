// War Thunder-style Tactical 1940s Airfield Lobby HUD (#ui-root).
// Keeps 65%+ of center viewport completely unobstructed while offering:
// - Slim Top Bar: Brand badge, HANGAR | CUSTOMIZE | RADAR OPS tabs, Weather Switcher,
//   Daily Briefing Orders popover, GFX preset, Audio Mute.
// - Contextual Side Panel: Left Spec Card (HANGAR), Livery Swatches & Markings (CUSTOMIZE),
//   or Right Radar Ops Briefing linked to active RadarSystem sorties (RADAR OPS).
// - Bottom Strip: Scrollable Crew Lineup (5 Luftwaffe aircraft + 2 Tier V "IN RESEARCH" silhouettes)
//   and prominent SCRAMBLE / TAKEOFF launch CTA.

import { AIRCRAFT_CATALOG, AIRCRAFT_ORDER, MISSION_TYPES, NATIONS, NATION_ORDER, ROLE_SHORT_LABELS } from '../config.js';
import { isFreeAircraftMode, resolveAssignedAircraft } from '../missions/MissionCatalog.js';
import { progression } from '../core/progression.js';
import {
  bindRpModalEvents,
  renderResearchModal,
  renderModePill,
  renderAssignedAircraftLine,
} from '../hud/screens.js';
import { THEATERS } from '../world/MapGenerator.js';
import { PAINT_SCHEMES } from './LobbyAssets.js';

const WEATHER_BTNS = [
  {
    id: 'sunny',
    label: 'SUNNY',
    title: 'Weather: Golden Hour',
    svg: `<svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true"><circle cx="9" cy="9" r="3.6" fill="currentColor"/><path d="M9 1.5v2M9 14.5v2M1.5 9h2M14.5 9h2M3.7 3.7l1.4 1.4M12.9 12.9l1.4 1.4M14.3 3.7l-1.4 1.4M5.1 12.9l-1.4 1.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'rainy',
    label: 'RAINY',
    title: 'Weather: Rain Storm',
    svg: `<svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true"><path d="M4.5 11.2h9a2.8 2.8 0 0 0 .4-5.57A4.2 4.2 0 0 0 5.6 4.7a3.2 3.2 0 0 0-1.1 6.5Z" fill="currentColor"/><path d="M5.5 13.5l-1 2.5M9 13.5l-1 2.5M12.5 13.5l-1 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'snowy',
    label: 'SNOWY',
    title: 'Weather: Winter Blizzard',
    svg: `<svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true"><path d="M9 2v14M3 5.5l12 7M15 5.5l-12 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="9" cy="9" r="1.6" fill="currentColor"/></svg>`,
  },
  {
    id: 'foggy',
    label: 'FOG',
    title: 'Weather: Dense Fog / Dry Haze',
    svg: `<svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true"><path d="M2.5 6h13M4 9.5h10M2.5 13h11.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  },
];

const PLANE_SILHOUETTE_SVG = `<svg viewBox="0 0 64 26" class="lobby-silhouette-svg" aria-hidden="true"><path d="M32 2l3 8 24 5v3l-24-2-1 6 7 2v2H23v-2l7-2-1-6L5 18v-3l24-5 3-8Z" fill="currentColor"/></svg>`;

function computeBarScores(craft, effectiveStats) {
  const speedBonus = Math.round(((effectiveStats.maxSpeed / craft.stats.maxSpeed) - 1) * 14);
  const manBonus = Math.round(((effectiveStats.rollRate / craft.stats.rollRate) - 1) * 14);
  const fireBonus = Math.round(((effectiveStats.gunDamage / craft.stats.gunDamage) - 1) * 12);

  const histMaxKmh = (craft.histMaxKmh || 650) + speedBonus * 3;
  const histClimbMs = (craft.histClimbMs || 18) + speedBonus * 0.12;
  const speedPct = Math.min(100, Math.max(25, Math.round((histMaxKmh / 900) * 100)));
  const climbPct = Math.min(100, Math.max(25, Math.round((histClimbMs / 24) * 100)));
  const maneuverScore = Math.min(100, Math.max(25, (craft.histManeuver || 75) + manBonus));
  const firepowerScore = Math.min(100, Math.max(25, (craft.histFirepower || 75) + fireBonus));
  return {
    histMaxKmh,
    histClimbMs,
    speedPct,
    climbPct,
    maneuverScore,
    firepowerScore,
  };
}

function renderSpecCard(snap, mobilePanelOpen) {
  const craft = snap.inspectedAircraft || snap.selectedAircraft;
  const isLocked = Boolean(snap.isInspectingLocked);
  const roleTag = ROLE_SHORT_LABELS[craft.roleClass] || (craft.type === 'jet' ? 'JET' : 'FTR');
  const activeNode = snap.nodes.find((n) => n.isActive);
  const activePct = activeNode ? Math.round((activeNode.currentRp / activeNode.rpCost) * 100) : 100;
  const { histMaxKmh, histClimbMs, speedPct, climbPct, maneuverScore, firepowerScore } =
    computeBarScores(craft, snap.effectiveStats);

  return `
    <div class="lobby-panel-wrap is-left ${mobilePanelOpen ? '' : 'is-collapsed'}">
      <button class="lobby-mobile-pill" id="btn-toggle-sidepanel" type="button">
        <span>${craft.name} · Specs</span>
        <span>${mobilePanelOpen ? '▴' : '▾'}</span>
      </button>

      <aside class="lobby-card lobby-spec-card">
        <div class="lobby-card-head">
          <span class="wt-flag">${craft.flag} · ${NATIONS[craft.nation]?.air || 'AIR FORCE'}</span>
          <span class="lobby-br-tag">${roleTag} · BR ${craft.br}</span>
        </div>

        <div class="lobby-craft-title">${craft.name}</div>
        <div class="lobby-craft-sub">${craft.year} · ${craft.role.toUpperCase()}${isLocked ? ' · FREE INSPECT' : ''}</div>
        <div class="lobby-craft-sub" style="color:#d4a359;margin-top:2px;">ENGINE · ${craft.engine || 'Aviation Powerplant'}</div>
        <div class="lobby-craft-sub" style="color:#8cd0a8;margin-top:2px;">COCKPIT · ${craft.hasAuthenticCockpit ? 'FGADDON 3D INTERIOR' : 'WWII GENERIC 3D'} · SPAN ${(craft.realSpanM || 12).toFixed(1)}m</div>

        <div class="lobby-bars">
          <div class="lobby-bar-row">
            <div class="lobby-bar-label"><span>MAX SPEED</span><strong>${histMaxKmh} km/h</strong></div>
            <div class="lobby-bar-track"><div class="lobby-bar-fill" style="width:${speedPct}%"></div></div>
          </div>
          <div class="lobby-bar-row">
            <div class="lobby-bar-label"><span>CLIMB RATE</span><strong>${histClimbMs.toFixed(1)} m/s</strong></div>
            <div class="lobby-bar-track"><div class="lobby-bar-fill is-green" style="width:${climbPct}%"></div></div>
          </div>
          <div class="lobby-bar-row">
            <div class="lobby-bar-label"><span>MANEUVERABILITY</span><strong>${maneuverScore}/100</strong></div>
            <div class="lobby-bar-track"><div class="lobby-bar-fill" style="width:${maneuverScore}%"></div></div>
          </div>
          <div class="lobby-bar-row">
            <div class="lobby-bar-label"><span>FIREPOWER</span><strong>${firepowerScore}/100</strong></div>
            <div class="lobby-bar-track"><div class="lobby-bar-fill is-amber" style="width:${firepowerScore}%"></div></div>
          </div>
        </div>

        <div class="lobby-armament-line">${craft.armament}</div>

        <div class="lobby-rp-mini">
          <div class="lobby-rp-mini-head">
            <span>${activeNode ? `Research: ${activeNode.shortCode}` : 'All Research Done'}</span>
            <strong>${activeNode ? `${activeNode.currentRp}/${activeNode.rpCost} RP` : '100%'}</strong>
          </div>
          <div class="wt-rp-track wt-rp-track--sm">
            <div class="wt-rp-fill" style="width:${activePct}%"></div>
          </div>
          <div class="lobby-card-actions">
            <button class="lobby-btn is-amber" id="btn-test-flight" type="button">${isLocked ? 'Test Flight' : 'Quick Fly'}</button>
            <button class="lobby-btn" id="btn-open-mods" type="button">Mods</button>
            <button class="lobby-btn is-blue" id="btn-open-research" type="button">Tech Tree</button>
          </div>
        </div>
      </aside>
    </div>
  `;
}

function effectiveTurnLabel(stats) {
  return `${(stats.rollRate * 18 + stats.pitchRate * 22).toFixed(0)} m/s`;
}

function renderCustomizeCard(snap, mobilePanelOpen) {
  const craft = snap.selectedAircraft;
  const cust = progression.getCustomization();

  return `
    <div class="lobby-panel-wrap is-left ${mobilePanelOpen ? '' : 'is-collapsed'}">
      <button class="lobby-mobile-pill" id="btn-toggle-sidepanel" type="button">
        <span>Field Camo &amp; Markings</span>
        <span>${mobilePanelOpen ? '▴' : '▾'}</span>
      </button>

      <aside class="lobby-card lobby-custom-card">
        <div class="lobby-card-head">
          <span class="wt-flag">${craft.flag} · PAINT SHOP</span>
          <span class="lobby-br-tag">LIVE 3D</span>
        </div>
        <div class="lobby-craft-title">${craft.name} Livery</div>
        <div class="lobby-craft-sub">Camouflage updates on airfield &amp; combat sortie.</div>

        <div class="lobby-swatch-grid">
          ${PAINT_SCHEMES.map((s) => {
            const active = cust.schemeId === s.id;
            return `
              <button class="lobby-swatch-btn ${active ? 'is-active' : ''}" data-paint-scheme="${s.id}" type="button">
                <span class="lobby-swatch-chip" style="background:linear-gradient(135deg, ${s.swatches[0]} 50%, ${s.swatches[1]} 50%)"></span>
                <span>${s.label}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="lobby-markings-list">
          <button class="lobby-toggle-row ${cust.tailBand ? 'is-on' : ''}" id="btn-toggle-tailband" type="button">
            <span>Theater Amber Tail &amp; Nose Band</span>
            <strong>${cust.tailBand ? 'ON' : 'OFF'}</strong>
          </button>
          <button class="lobby-toggle-row ${cust.wingEmblem ? 'is-on' : ''}" id="btn-toggle-wingemblem" type="button">
            <span>Squadron Wing Recognition Stripes</span>
            <strong>${cust.wingEmblem ? 'ON' : 'OFF'}</strong>
          </button>
        </div>

        <div class="lobby-hint-line">Drag fuselage to inspect sheen · Applied live in combat</div>
      </aside>
    </div>
  `;
}

function renderRadarOpsCard(snap, radarSystem, mobilePanelOpen) {
  const bonuses = snap.radarBonuses;
  const craft = snap.selectedAircraft;
  const contacts = radarSystem.getVisibleContacts();
  const selected = radarSystem.getSelectedContact();
  const selTheater = selected ? THEATERS[selected.theaterId] : null;

  return `
    <div class="lobby-panel-wrap is-right ${mobilePanelOpen ? '' : 'is-collapsed'}">
      <button class="lobby-mobile-pill" id="btn-toggle-sidepanel" type="button">
        <span>Radar Ops Briefing</span>
        <span>${mobilePanelOpen ? '▴' : '▾'}</span>
      </button>

      <aside class="lobby-card lobby-radar-card">
        <div class="lobby-card-head">
          <span class="lobby-runway-badge">● RUNWAY LAUNCH READY (1,200m)</span>
          <button class="lobby-power-pill ${radarSystem.poweredOn ? 'is-on' : ''}" id="btn-radar-power" type="button">
            PWR ${radarSystem.poweredOn ? 'ON' : 'OFF'}
          </button>
        </div>

        ${renderModePill()}
        <div class="lobby-craft-title">16km RB Theater Ops</div>
        <div class="lobby-radar-meta">
          <span>Range: <strong>${(radarSystem.getActiveRange() / 1000).toFixed(1)} km</strong></span>
          <span>Sweep: <strong>${bonuses.sweepMult.toFixed(1)}x</strong></span>
          <span>IFF: <strong>${bonuses.iffIntel ? 'Decoded' : 'Basic'}</strong></span>
        </div>

        <div class="lobby-sortie-list">
          ${
            !radarSystem.poweredOn
              ? '<div class="wt-empty-note">Radar receiver offline. Toggle PWR ON to scan the 16km theaters.</div>'
              : contacts
                  .map((c) => {
                    const isSel = selected && selected.id === c.id;
                    const tName = (THEATERS[c.theaterId]?.shortName || 'THEATER');
                    const isAir =
                      c.missionType === MISSION_TYPES.AIR_INTERCEPT ||
                      c.missionType === MISSION_TYPES.AIRFIELD_DEFENSE;
                    return `
                      <button class="wt-mission-tab ${isSel ? 'is-selected' : ''}" data-contact-id="${c.id}" type="button">
                        <span class="wt-type-tag ${isAir ? 'is-air' : 'is-sea'}">${c.tag}</span>
                        <span class="lobby-mission-label">${c.codename.split(' — ')[0]}</span>
                        <span class="lobby-theater-pill">${tName}</span>
                      </button>
                    `;
                  })
                  .join('')
          }
        </div>

        ${
          selected
            ? `
              <div class="lobby-brief-box">
                <div class="lobby-brief-name">${selected.codename}</div>
                <div class="lobby-brief-meta">${selTheater?.name || ''} · ${(selected.dist / 1000).toFixed(1)} km · Target Alt ${selected.targetAltM} m</div>
                <div class="lobby-brief-row"><strong>${isFreeAircraftMode() ? 'SORTIE AIRCRAFT:' : 'ASSIGNED AIRCRAFT:'}</strong> ${renderAssignedAircraftLine(selected, craft.id)}</div>
                <div class="lobby-brief-row"><strong>Hostiles:</strong> ${selected.detail}</div>
                <div class="lobby-brief-row"><strong>Reward:</strong> <span class="wt-rp-reward">+${Math.round(selected.baseRp * bonuses.rpBonusMult)} RP</span>${selected.rtbOptional ? ' (+120 RTB)' : ''}</div>
                <div class="lobby-brief-row"><strong>Orders:</strong> ${selected.objective}</div>
              </div>
            `
            : `<div class="wt-empty-note">Power on radar and pick a sortie to arm SCRAMBLE.</div>`
        }

        <div class="lobby-card-actions">
          <button class="lobby-btn" id="btn-full-radar-table" type="button">Map Table Closeup</button>
          <button class="lobby-btn is-blue" id="btn-open-radar-rp" type="button">Radar Upgrades</button>
        </div>
      </aside>
    </div>
  `;
}

function renderQuestsPopover() {
  const objectives = progression.getDailyObjectives();
  return `
    <div class="lobby-quest-popover" id="lobby-quest-popover">
      <div class="lobby-quest-head">
        <span>DAILY BRIEFING ORDERS</span>
        <span class="lobby-quest-sub">AIRFIELD SORTIE LOG</span>
      </div>
      <div class="lobby-quest-list">
        ${objectives
          .map((obj) => {
            const pct = Math.round((obj.current / obj.target) * 100);
            return `
              <div class="lobby-quest-item ${obj.done ? 'is-done' : ''}">
                <div class="lobby-quest-row">
                  <span>${obj.done ? '✓ ' : ''}${obj.title}</span>
                  <strong>${obj.current}/${obj.target} · ${obj.rewardLabel}</strong>
                </div>
                <div class="wt-rp-track wt-rp-track--sm">
                  <div class="wt-rp-fill" style="width:${pct}%"></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderLobbyScreen(
  uiRoot,
  {
    lobbyTab = 'HANGAR',
    weather = 'sunny',
    questsOpen = false,
    mobilePanelOpen = true,
    rpModalOpen = false,
    rpTab = 'mods',
    radarSystem,
    handlers,
  }
) {
  const snap = progression.getSnapshot();
  const craft = snap.inspectedAircraft || snap.selectedAircraft;
  const objectives = progression.getDailyObjectives();
  const completedOrders = objectives.filter((o) => o.done).length;
  const selectedContact = radarSystem?.getSelectedContact();

  const sortieCraft = selectedContact
    ? AIRCRAFT_CATALOG[resolveAssignedAircraft(selectedContact, craft.id)] || craft
    : craft;
  const scrambleSub = selectedContact
    ? `${selectedContact.tag} · ${THEATERS[selectedContact.theaterId]?.shortName || 'THEATER'} · ${isFreeAircraftMode() ? sortieCraft.name : `HISTORICAL: ${sortieCraft.name}`}`
    : `RUNWAY LAUNCH · ${craft.name}`;
  const activeNation = craft.nation;
  const loadingLabel = handlers.getLoadingAircraftName ? handlers.getLoadingAircraftName() : null;

  uiRoot.innerHTML = `
    <div class="lobby-ui">
      ${
        lobbyTab === 'HANGAR'
          ? `
            <button class="tent-3d-tag" id="tent-3d-tag" type="button">
              <span class="tent-callout-diamond" aria-hidden="true"></span>
              <span class="tent-callout-text">RADAR OPS · COMMAND TENT</span>
            </button>
          `
          : ''
      }

      <!-- Slim War Thunder Tactical Top Bar -->
      <header class="lobby-topbar">
        <div class="lobby-brand-badge">
          <img class="wt-brand-emblem" src="./images/squadron-emblem.jpg" alt="Squadron Emblem" />
          <div>
            <div class="lobby-brand-title">EYES ON RADAR</div>
            <div class="lobby-brand-sub">1940s AIRFIELD · FREE RP <strong>${snap.freeRp}</strong></div>
          </div>
        </div>

        <nav class="lobby-tabs" aria-label="Lobby Views">
          <button class="lobby-tab-btn ${lobbyTab === 'HANGAR' ? 'is-active' : ''}" data-lobby-tab="HANGAR" type="button">HANGAR</button>
          <button class="lobby-tab-btn ${lobbyTab === 'CUSTOMIZE' ? 'is-active' : ''}" data-lobby-tab="CUSTOMIZE" type="button">CUSTOMIZE</button>
          <button class="lobby-tab-btn ${lobbyTab === 'RADAR_OPS' ? 'is-active' : ''}" data-lobby-tab="RADAR_OPS" type="button">RADAR OPS</button>
        </nav>

        <div class="lobby-top-right">
          <div class="lobby-weather-group" role="group" aria-label="Airfield Weather">
            ${WEATHER_BTNS.map(
              (w) => `
                <button
                  class="lobby-icon-btn ${weather === w.id ? 'is-active' : ''}"
                  data-weather="${w.id}"
                  type="button"
                  title="${w.title}"
                  aria-label="${w.title}"
                >${w.svg}</button>
              `
            ).join('')}
          </div>

          <button class="lobby-badge-btn ${questsOpen ? 'is-active' : ''}" id="btn-daily-orders" type="button" title="Daily Briefing Objectives">
            <span>ORDERS</span>
            <strong>${completedOrders}/${objectives.length}</strong>
          </button>

          <button class="lobby-badge-btn" id="btn-gfx-mode" type="button" title="Visual Mode: 750p / 450p / CINEMATIC">
            ${handlers.getGraphicsLabel ? handlers.getGraphicsLabel() : '750p'}
          </button>

          <button class="lobby-icon-btn ${handlers.getMusicLevel && handlers.getMusicLevel() > 0 ? 'is-active' : ''}" id="btn-music-vol" type="button" title="Lobby Music: Beethoven Sym. 7, II. Allegretto (Click to cycle 100% / 50% / OFF)" aria-label="Toggle Lobby Music">
            <span aria-hidden="true">${handlers.getMusicLevel ? (handlers.getMusicLevel() >= 0.9 ? '♫' : handlers.getMusicLevel() > 0 ? '♪' : '♪×') : '♫'}</span>
            ${handlers.getMusicLevel && handlers.getMusicLevel() > 0 && handlers.getMusicLevel() < 0.9 ? '<span style="font-size:0.56rem">50%</span>' : ''}
          </button>

          <button class="lobby-icon-btn" id="btn-mute-hangar" type="button" title="${handlers.isMuted() ? 'Unmute Audio' : 'Mute Audio'}" aria-label="Toggle Audio">
            ${
              handlers.isMuted()
                ? `<svg viewBox="0 0 18 18" width="14" height="14"><path d="M2 7h3.5L10 3v12l-4.5-4H2V7Z" fill="currentColor"/><path d="M12.5 6.5l4 5M16.5 6.5l-4 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`
                : `<svg viewBox="0 0 18 18" width="14" height="14"><path d="M2 7h3.5L10 3v12l-4.5-4H2V7Z" fill="currentColor"/><path d="M12.5 6a4 4 0 0 1 0 6M14.5 4a6.8 6.8 0 0 1 0 10" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`
            }
          </button>
        </div>

        ${questsOpen ? renderQuestsPopover() : ''}
      </header>

      <!-- Floating Contextual Panel (Center 65%+ Kept Open!) -->
      <div class="lobby-mid-stage">
        ${
          lobbyTab === 'CUSTOMIZE'
            ? renderCustomizeCard(snap, mobilePanelOpen)
            : lobbyTab === 'RADAR_OPS'
              ? renderRadarOpsCard(snap, radarSystem, mobilePanelOpen)
              : renderSpecCard(snap, mobilePanelOpen)
        }
      </div>

      <!-- Non-blocking Hangar Pad Lazy-Load Indicator -->
      <div class="lobby-loading-pill ${loadingLabel ? 'is-visible' : ''}" id="lobby-loading-pill" aria-live="polite">
        <span class="lobby-loading-dot"></span>
        <span id="lobby-loading-text">${loadingLabel ? `LOADING ${loadingLabel.toUpperCase()}...` : ''}</span>
      </div>

      <!-- Bottom Crew Aircraft Strip + Prominent SCRAMBLE / TAKEOFF CTA -->
      <footer class="lobby-bottom-bar">
        <div class="lobby-crew-col">
        <div class="lobby-nation-bar" role="group" aria-label="Nation">
          ${NATION_ORDER.map((n) => {
            const cnt = AIRCRAFT_ORDER.filter((id) => AIRCRAFT_CATALOG[id].nation === n).length;
            return `<button class="lobby-nation-btn ${n === activeNation ? 'is-active' : ''}" data-select-nation="${n}" type="button">
              <span class="wt-flag">${NATIONS[n].flag}</span><span>${NATIONS[n].label}</span><span class="lobby-nation-count">${cnt}</span></button>`;
          }).join('')}
        </div>
        <div class="lobby-crew-strip">
          ${AIRCRAFT_ORDER.filter((id) => AIRCRAFT_CATALOG[id].nation === activeNation).map((id) => {
            const c = AIRCRAFT_CATALOG[id];
            const unlocked = progression.isAircraftUnlocked(id);
            const selected = craft.id === id;
            const roleTag = ROLE_SHORT_LABELS[c.roleClass] || (c.type === 'jet' ? 'JET' : 'FTR');
            const rpNode = c.researchId ? snap.nodes.find((n) => n.id === c.researchId) : null;
            const rpPct = rpNode ? Math.round((rpNode.currentRp / rpNode.rpCost) * 100) : 100;

            return `
              <button class="lobby-slot ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-select-craft="${id}" type="button" title="${c.designation} · ${c.role}${unlocked ? '' : ' (Click to free-inspect or Test Flight)'}">
                <div class="lobby-slot-top">
                  <span class="lobby-role-badge is-${c.roleClass || 'fighter'}">${roleTag}</span>
                  <span class="wt-slot-br">BR ${c.br}</span>
                </div>
                <div class="lobby-slot-name">${c.name}</div>
                <div class="lobby-slot-role">${c.year}${c.hasAuthenticCockpit ? ' · 3D CK' : ''}</div>
                ${
                  !unlocked && rpNode
                    ? `
                      <div class="wt-rp-track wt-rp-track--sm"><div class="wt-rp-fill" style="width:${rpPct}%"></div></div>
                      <div class="lobby-slot-foot"><span>${rpNode.currentRp}/${rpNode.rpCost} RP</span><strong>INSPECT</strong></div>
                    `
                    : `<div class="lobby-slot-foot"><span>${c.roleClass === 'bomber' || c.roleClass === 'patrol' ? 'Heavy' : 'Ready'}</span><strong>${selected ? 'ACTIVE' : 'OWNED'}</strong></div>`
                }
              </button>
            `;
          }).join('')}
        </div>
        </div>

        <button class="lobby-scramble-btn" id="btn-scramble-launch" type="button">
          <span class="lobby-scramble-main">SCRAMBLE / TAKEOFF</span>
          <span class="lobby-scramble-sub">${scrambleSub}</span>
        </button>
      </footer>

      ${rpModalOpen ? renderResearchModal(rpTab) : ''}
    </div>
  `;

  // Bind Topbar Tabs & Controls
  uiRoot.querySelectorAll('[data-lobby-tab]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSetLobbyTab(btn.dataset.lobbyTab));
  });

  uiRoot.querySelectorAll('[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSetWeather(btn.dataset.weather));
  });

  uiRoot.querySelector('#btn-daily-orders')?.addEventListener('click', () => handlers.onToggleQuests());
  uiRoot.querySelector('#btn-gfx-mode')?.addEventListener('click', () => handlers.onCycleGraphics());
  uiRoot.querySelector('#btn-music-vol')?.addEventListener('click', () => handlers.onCycleMusic?.());
  uiRoot.querySelector('#btn-mute-hangar')?.addEventListener('click', () => handlers.onToggleMute());
  uiRoot.querySelector('#btn-toggle-sidepanel')?.addEventListener('click', () =>
    handlers.onToggleMobilePanel()
  );

  // Bind Floating 3D Command Tent tag
  uiRoot.querySelector('#tent-3d-tag')?.addEventListener('click', () =>
    handlers.onSetLobbyTab('RADAR_OPS')
  );

  // Bind Spec Card Actions
  uiRoot.querySelector('#btn-test-flight')?.addEventListener('click', () =>
    handlers.onTestFlight?.(craft.id)
  );
  uiRoot.querySelector('#btn-open-mods')?.addEventListener('click', () =>
    handlers.onToggleRpModal(true, 'mods')
  );
  uiRoot.querySelector('#btn-open-research')?.addEventListener('click', () =>
    handlers.onToggleRpModal(true, 'tree')
  );

  // Bind Customize Paint & Markings
  uiRoot.querySelectorAll('[data-paint-scheme]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handlers.onCustomize({ schemeId: btn.dataset.paintScheme })
    );
  });
  uiRoot.querySelector('#btn-toggle-tailband')?.addEventListener('click', () => {
    const cur = progression.getCustomization();
    handlers.onCustomize({ tailBand: !cur.tailBand });
  });
  uiRoot.querySelector('#btn-toggle-wingemblem')?.addEventListener('click', () => {
    const cur = progression.getCustomization();
    handlers.onCustomize({ wingEmblem: !cur.wingEmblem });
  });

  // Bind Radar Ops Actions
  uiRoot.querySelector('#btn-radar-power')?.addEventListener('click', () =>
    handlers.onToggleRadarPower()
  );
  uiRoot.querySelectorAll('[data-contact-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      radarSystem.selectContact(btn.dataset.contactId);
      handlers.onSelectContact();
    });
  });
  uiRoot.querySelector('#btn-full-radar-table')?.addEventListener('click', () =>
    handlers.onOpenFullRadarRoom()
  );
  uiRoot.querySelector('#btn-open-radar-rp')?.addEventListener('click', () =>
    handlers.onToggleRpModal(true, 'radar')
  );
  uiRoot.querySelectorAll('[data-sortie-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onSetSortieMode?.(btn.dataset.sortieMode === 'free');
    });
  });
  uiRoot.querySelector('[data-mission-craft-select]')?.addEventListener('change', (e) => {
    handlers.onSelectAircraft?.(e.target.value);
  });

  // Nation selector: switch to that nation's first unlocked aircraft (or first available for free inspect)
  uiRoot.querySelectorAll('[data-select-nation]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nation = btn.dataset.selectNation;
      if (nation === (progression.getInspectedAircraft().nation)) return;
      const firstUnlocked = AIRCRAFT_ORDER.find(
        (id) => AIRCRAFT_CATALOG[id].nation === nation && progression.isAircraftUnlocked(id)
      );
      const firstAny = firstUnlocked || AIRCRAFT_ORDER.find((id) => AIRCRAFT_CATALOG[id].nation === nation);
      if (firstAny) {
        if (firstUnlocked) handlers.onSelectAircraft(firstAny);
        else handlers.onInspectAircraft?.(firstAny);
      }
    });
  });

  // Bind Bottom Aircraft Slots (unlocked = select, locked = free 3D inspect on Hangar apron!)
  uiRoot.querySelectorAll('[data-select-craft]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectCraft;
      if (progression.isAircraftUnlocked(id)) {
        handlers.onSelectAircraft(id);
      } else {
        const spec = AIRCRAFT_CATALOG[id];
        if (spec?.researchId && progression.canResearch(spec.researchId)) {
          progression.setActiveResearch(spec.researchId);
        }
        handlers.onInspectAircraft?.(id);
      }
    });
  });

  uiRoot.querySelector('#btn-scramble-launch')?.addEventListener('click', () => handlers.onScramble());

  bindRpModalEvents(uiRoot, handlers);
}
