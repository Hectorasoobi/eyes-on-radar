// Authentic War Thunder-inspired English UI Screens:
// 1. Hangar (Top 'To Battle!' bar + Research/Modifications strip right above the 4-plane Crew Lineup)
// 2. War Thunder Tier I-IV Modifications & Research Table Modal
// 3. Inside-Tent Single Missions Briefing Panel alongside the 3D Wooden Map Table
// 4. GTA V 3-beat transition flash, Pause Menu, and Post-Mission Debrief with animated RP bar

import {
  AIRCRAFT_CATALOG,
  AIRCRAFT_ORDER,
  MISSION_TYPES,
  NATIONS,
  NATION_ORDER,
  ROLE_SHORT_LABELS,
  TECH_TREE_LAYOUT,
  TREE_BRANCHES,
} from '../config.js';
import { progression } from '../core/progression.js';
import { isFreeAircraftMode, resolveAssignedAircraft } from '../missions/MissionCatalog.js';

let treeNation = null;
const RANK_LABELS = ['', 'Rank I', 'Rank II', 'Rank III', 'Rank IV'];
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const PLANE_ICON = `<svg viewBox="0 0 64 26" class="wt-tree-plane" aria-hidden="true"><path d="M32 2l3 8 24 5v3l-24-2-1 6 7 2v2H23v-2l7-2-1-6L5 18v-3l24-5 3-8Z" fill="currentColor"/></svg>`;

export function renderModePill() {
  const free = isFreeAircraftMode();
  return `
    <div class="wt-mode-pill" role="group" aria-label="Aircraft Mode">
      <button class="wt-mode-opt ${free ? 'is-active' : ''}" data-sortie-mode="free" type="button" title="Fly any unlocked hangar aircraft on any sortie">FREE AIRCRAFT</button>
      <button class="wt-mode-opt ${!free ? 'is-active' : ''}" data-sortie-mode="historical" type="button" title="Restrict sorties to their 1940s historical squadron aircraft">HISTORICAL LOCK</button>
    </div>`;
}

// Sortie aircraft line: inline aircraft selector in Free Aircraft mode, or Historical Lock badge.
export function renderAssignedAircraftLine(contact, hangarId) {
  if (isFreeAircraftMode()) {
    const unlockedIds = AIRCRAFT_ORDER.filter((id) => progression.isAircraftUnlocked(id));
    return `<select class="wt-craft-select" data-mission-craft-select aria-label="Select Sortie Aircraft">
      ${unlockedIds
        .map((id) => {
          const c = AIRCRAFT_CATALOG[id];
          return `<option value="${id}" ${id === hangarId ? 'selected' : ''}>[${c.flag}] ${c.name} (BR ${c.br})</option>`;
        })
        .join('')}
    </select>`;
  }
  const id = resolveAssignedAircraft(contact, hangarId);
  const c = AIRCRAFT_CATALOG[id] || AIRCRAFT_CATALOG[hangarId];
  return `<span class="wt-assigned-line"><span class="wt-flag">${c.flag}</span> <strong>${c.name}</strong> · HISTORICAL LOCK</span>`;
}


function nodeStatus(node, freeRp) {
  return node.unlocked
    ? '✓ Researched'
    : node.isActive
      ? 'Researching'
      : node.canResearch
        ? freeRp > 0
          ? 'Invest RP'
          : 'Research'
        : 'Locked';
}

function renderNodeCard(node, freeRp) {
  const pct = Math.round((node.currentRp / node.rpCost) * 100);
  const cls = node.unlocked
    ? 'wt-mod-card is-done'
    : node.isActive
      ? 'wt-mod-card is-active'
      : node.canResearch
        ? 'wt-mod-card'
        : 'wt-mod-card is-locked';

  return `
    <button class="${cls}" data-rp-node="${node.id}" type="button" title="${node.summary}">
      <div class="wt-mod-top">
        <span class="wt-mod-code">${node.shortCode}</span>
        <span class="wt-mod-status">${nodeStatus(node, freeRp)}</span>
      </div>
      <div class="wt-mod-name">${node.name}</div>
      <div class="wt-mod-desc">${node.summary}</div>
      <div class="wt-rp-track">
        <div class="wt-rp-fill" style="width:${pct}%"></div>
      </div>
      <div class="wt-mod-foot">
        <span>${node.currentRp} / ${node.rpCost} RP</span>
        <span>${pct}%</span>
      </div>
    </button>
  `;
}

// ---------- VISUAL AIRCRAFT TECH TREE (rank bands × branch columns, multi-card stacked cells, vertical arrows) ----------
function renderTechTree(snap) {
  const craft = snap.inspectedAircraft || snap.selectedAircraft;
  if (!treeNation || !TECH_TREE_LAYOUT[treeNation]) treeNation = craft.nation;
  const layout = TECH_TREE_LAYOUT[treeNation] || [];

  const nationTabs = NATION_ORDER.map((n) => {
    const cnt = (TECH_TREE_LAYOUT[n] || []).length;
    return `<button class="wt-nation-tab ${n === treeNation ? 'is-active' : ''}" data-tree-nation="${n}" type="button">
      <span class="wt-flag">${NATIONS[n].flag}</span> ${NATIONS[n].label} <span class="lobby-nation-count">${cnt}</span></button>`;
  }).join('');

  const ranks = [1, 2, 3, 4];
  const rows = ranks
    .map((rank) => {
      const cells = TREE_BRANCHES.map((_, col) => {
        const entries = layout.filter((e) => e.rank === rank && e.col === col);
        if (!entries.length) return '<div class="wt-tree-cell is-empty"></div>';
        const cardsHtml = entries
          .map((entry) => {
            const c = AIRCRAFT_CATALOG[entry.id];
            if (!c) return '';
            const owned = progression.isAircraftUnlocked(entry.id);
            const node = c.researchId ? snap.nodes.find((n) => n.id === c.researchId) : null;
            const prevOwned = entry.prev ? progression.isAircraftUnlocked(entry.prev) : true;
            const selected = craft.id === entry.id;
            const pct = node ? Math.round((node.currentRp / node.rpCost) * 100) : 100;
            const roleTag = ROLE_SHORT_LABELS[c.roleClass] || (c.type === 'jet' ? 'JET' : 'FTR');
            let state = 'is-owned';
            let foot = 'OWNED';
            if (!owned) {
              if (!prevOwned && entry.prev && AIRCRAFT_CATALOG[entry.prev]) {
                state = 'is-locked';
                foot = '🔒 ' + AIRCRAFT_CATALOG[entry.prev].name;
              } else if (node && node.isActive) {
                state = 'is-researching';
                foot = `${node.currentRp}/${node.rpCost} RP`;
              } else {
                state = 'is-available';
                foot = `${node ? node.rpCost : 0} RP`;
              }
            }
            const arrow = entry.prev
              ? `<div class="wt-tree-arrow ${prevOwned ? 'is-lit' : ''}" aria-hidden="true">↓</div>`
              : '';
            return `
              ${arrow}
              <div class="wt-tree-card-wrap">
                <button class="wt-tree-card ${state} ${selected ? 'is-selected' : ''}" data-tree-craft="${entry.id}" type="button"
                  title="${c.designation} · ${c.armament}">
                  <div class="wt-tree-top">
                    <span class="lobby-role-badge is-${c.roleClass || 'fighter'}">${roleTag}</span>
                    <span class="wt-tree-br">BR ${c.br}</span>
                  </div>
                  <div class="wt-tree-name">${c.name}</div>
                  <div class="wt-tree-year">${c.year} · ${c.role}${c.hasAuthenticCockpit ? ' · 3D CK' : ''}</div>
                  ${!owned && node ? `<div class="wt-rp-track wt-rp-track--sm"><div class="wt-rp-fill" style="width:${pct}%"></div></div>` : ''}
                  <div class="wt-tree-foot">${foot}</div>
                </button>
                <div class="wt-tree-quick">
                  <button class="wt-tree-qbtn" data-tree-inspect="${entry.id}" type="button" title="Free 3D Hangar Inspect">Inspect</button>
                  <button class="wt-tree-qbtn is-fly" data-tree-fly="${entry.id}" type="button" title="Test Flight / Fly Now">Test Fly</button>
                </div>
              </div>`;
          })
          .join('');
        return `<div class="wt-tree-cell wt-tree-cell--stack">${cardsHtml}</div>`;
      }).join('');
      return `
        <div class="wt-tree-band">
          <div class="wt-tree-rank">${RANK_LABELS[rank]}</div>
          <div class="wt-tree-row">${cells}</div>
        </div>`;
    })
    .join('');

  return `
    <div class="wt-nation-tabs">${nationTabs}</div>
    <div class="wt-tree-head">
      <div class="wt-tree-rank-spacer"></div>
      <div class="wt-tree-row">${TREE_BRANCHES.map((b) => `<div class="wt-tree-colhead">${b}</div>`).join('')}</div>
    </div>
    <div class="wt-tree-grid">${rows}</div>
  `;
}

// ---------- VISUAL PER-AIRCRAFT MODIFICATIONS MATRIX ----------
function renderModMatrix(snap) {
  const craft = snap.selectedAircraft;
  const mods = snap.nodes.filter((n) => ['flight', 'survivability', 'weaponry'].includes(n.category));
  const groups = [
    { label: 'Flight performance', cols: [0, 1] },
    { label: 'Survivability', cols: [2, 3] },
    { label: 'Weaponry', cols: [4, 5] },
  ];

  const strip = `
    <div class="wt-mx-strip">
      <div class="wt-mx-craft">
        <span class="wt-flag">${craft.flag}</span>
        ${PLANE_ICON}
        <div>
          <div class="wt-mx-craft-name">${craft.name}</div>
          <div class="wt-mx-craft-br">BR ${craft.br} · ${craft.year}</div>
        </div>
      </div>
      <div class="wt-mx-arm"><span>Offensive Armament</span><strong>${craft.offensive || craft.armament}</strong></div>
      <div class="wt-mx-arm"><span>Secondary Weapons</span><strong>${craft.secondary || 'None'}</strong></div>
      <div class="wt-mx-arm"><span>Ammo belt</span><strong>${craft.belt || 'Default'}</strong></div>
    </div>`;

  const heads = groups
    .map((g) => `<div class="wt-mx-grouphead" style="grid-column: span ${g.cols.length}">${g.label}</div>`)
    .join('');

  const rows = [1, 2, 3, 4]
    .map((tier) => {
      const tierNodes = mods.filter((n) => n.tier === tier);
      const done = tierNodes.filter((n) => n.unlocked).length;
      const cells = [0, 1, 2, 3, 4, 5]
        .map((col) => {
          const n = mods.find((m) => m.tier === tier && m.col === col);
          if (!n) return '<div class="wt-mx-cell is-empty"></div>';
          const parent = n.requires ? mods.find((m) => m.id === n.requires) : null;
          const arrow = parent
            ? `<div class="wt-tree-arrow ${parent.unlocked ? 'is-lit' : ''}" aria-hidden="true">↓</div>`
            : '';
          const pct = Math.round((n.currentRp / n.rpCost) * 100);
          const state = n.unlocked
            ? 'is-done'
            : n.isActive
              ? 'is-active'
              : n.canResearch
                ? 'is-available'
                : 'is-locked';
          return `
            <div class="wt-mx-cell">
              ${arrow}
              <button class="wt-mx-node ${state}" data-rp-node="${n.id}" type="button" title="${n.summary}">
                <div class="wt-mx-name">${n.name}</div>
                <div class="wt-mx-code">${n.shortCode}</div>
                <div class="wt-rp-track wt-rp-track--sm"><div class="wt-rp-fill" style="width:${pct}%"></div></div>
                <div class="wt-mx-foot">${n.unlocked ? '✓ INSTALLED' : `${n.currentRp}/${n.rpCost} RP`}</div>
              </button>
            </div>`;
        })
        .join('');
      return `
        <div class="wt-mx-tier">
          <div class="wt-mx-tierlabel"><strong>${ROMAN[tier]}</strong><span>${done}/${tierNodes.length}</span></div>
          ${cells}
        </div>`;
    })
    .join('');

  return `
    ${strip}
    <div class="wt-mx-grid">
      <div class="wt-mx-tier wt-mx-heads"><div class="wt-mx-tierlabel"></div>${heads}</div>
      ${rows}
    </div>
  `;
}

export function renderResearchModal(activeTab = 'mods') {
  const snap = progression.getSnapshot();
  const craft = snap.selectedAircraft;
  const radarNodes = snap.nodes.filter((n) => n.category === 'radar');

  const isRadar = activeTab === 'radar';
  const title = isRadar
    ? 'Radar Station Research'
    : activeTab === 'tree'
      ? 'Aircraft Tech Tree'
      : `${craft.name} — Modifications`;
  const sub = isRadar ? 'Command Tent radar array upgrades' : activeTab === 'tree' ? 'Research aircraft by nation & rank' : craft.designation;

  return `
    <div class="wt-backdrop" id="rp-modal">
      <div class="wt-window wt-window--wide wt-window--schematic">
        <div class="wt-window-head">
          <div class="wt-window-title-group">
            <span class="wt-flag">${craft.flag}</span>
            <div>
              <h2 class="wt-window-title">${title}</h2>
              <div class="wt-window-sub">${sub}</div>
            </div>
          </div>
          <div class="wt-window-actions">
            <div class="wt-pill">Free RP: <strong>${snap.freeRp}</strong></div>
            ${
              isRadar
                ? ''
                : `<div class="wt-tab-group">
              <button class="wt-btn wt-btn--sm ${activeTab === 'tree' ? 'is-selected' : ''}" data-rp-tab="tree" type="button">Tech Tree</button>
              <button class="wt-btn wt-btn--sm ${activeTab === 'mods' ? 'is-selected' : ''}" data-rp-tab="mods" type="button">Modifications</button>
            </div>`
            }
            <button class="wt-btn wt-btn--sm" id="btn-close-rp" type="button">✕</button>
          </div>
        </div>

        <div class="wt-window-body">
          ${
            isRadar
              ? `<div class="wt-mods-columns"><div class="wt-mods-col">
                  <div class="wt-col-head">Command Tent Radar Station</div>
                  <div class="wt-mods-list">${radarNodes.map((n) => renderNodeCard(n, snap.freeRp)).join('')}</div>
                </div></div>`
              : activeTab === 'tree'
                ? renderTechTree(snap)
                : renderModMatrix(snap)
          }
        </div>

        <div class="wt-window-foot">
          <span class="wt-foot-note">${
            activeTab === 'tree'
              ? 'Click a researched aircraft to park it in the Hangar · click an unresearched one to invest Free RP / set active research.'
              : 'Click a module to set Active Research (mission RP flows automatically; Free RP invests immediately).'
          }</span>
          <button class="wt-btn wt-btn--sm" id="btn-reset-progress" type="button">Reset Progress</button>
        </div>
      </div>
    </div>
  `;
}

export function renderHangarScreen(
  uiRoot,
  handlers,
  { rpModalOpen = false, rpTab = 'mods' } = {}
) {
  const snap = progression.getSnapshot();
  const craft = snap.selectedAircraft;
  const activeNode = snap.nodes.find((n) => n.isActive);
  const activePct = activeNode ? Math.round((activeNode.currentRp / activeNode.rpCost) * 100) : 100;

  uiRoot.innerHTML = `
    <div class="wt-hangar-ui">
      <!-- Subtle Floating World Tag over the Clickable 3D Command Tent -->
      <button class="tent-3d-tag" id="tent-3d-tag" type="button">
        <span class="radio-dot"></span>
        <span>Radar Command Tent</span>
      </button>

      <!-- War Thunder Top Header Bar -->
      <header class="wt-topbar">
        <div class="wt-top-left">
          <img class="wt-brand-emblem" src="./images/squadron-emblem.jpg" alt="Squadron Emblem" />
          <div>
            <div class="wt-brand-title">EYES ON RADAR</div>
            <div class="wt-brand-sub">1940–1945 · Luftwaffe Airfield Hangar</div>
          </div>
        </div>

        <div class="wt-top-center">
          <button class="wt-battle-btn" id="btn-to-battle" type="button">To Battle!</button>
          <div class="wt-battle-mode">Radar Command Tent · Air &amp; Naval Ops</div>
        </div>

        <div class="wt-top-right">
          <div class="wt-pill">Free RP: <strong>${snap.freeRp}</strong></div>
          <div class="wt-pill">Total RP: <strong>${snap.totalRpEarned}</strong></div>
          <button class="wt-btn wt-btn--sm" id="btn-gfx-mode" type="button">
            GFX: ${handlers.getGraphicsLabel ? handlers.getGraphicsLabel() : '750p'}
          </button>
          <button class="wt-btn wt-btn--sm" id="btn-mute-hangar" type="button">
            ${handlers.isMuted() ? 'Sound: OFF' : 'Sound: ON'}
          </button>
        </div>
      </header>

      <!-- Right Side Compact Aircraft Spec Card (clean, unobstructed view of plane) -->
      <aside class="wt-spec-card">
        <div class="wt-spec-head">
          <span class="wt-flag">${craft.flag}</span>
          <div>
            <div class="wt-spec-name">${craft.name}</div>
            <div class="wt-spec-era">${craft.year} · ${craft.role} · BR ${craft.br}</div>
          </div>
        </div>
        <div class="wt-spec-stats">
          <div><span>Max Speed</span><strong>${Math.round(snap.effectiveStats.maxSpeed * 9.2)} km/h</strong></div>
          <div><span>Armor</span><strong>${snap.effectiveStats.maxHp} HP</strong></div>
          <div><span>Armament</span><strong>${craft.armament}</strong></div>
        </div>
        <div class="wt-spec-hint">Drag to orbit aircraft · Scroll to zoom · Click Command Tent for Radar Map</div>
      </aside>

      <!-- War Thunder Bottom Research Strip + Aircraft Crew Lineup -->
      <footer class="wt-bottom-dock">
        <!-- Research & Modifications Bar directly ABOVE the Aircraft Lineup -->
        <div class="wt-research-bar">
          <div class="wt-research-btns">
            <button class="wt-btn wt-btn--research" id="btn-open-research" type="button">Research</button>
            <button class="wt-btn" id="btn-open-mods" type="button">Modifications</button>
          </div>

          <div class="wt-active-rp">
            ${
              activeNode
                ? `
                  <div class="wt-active-rp-label">
                    <span>Researching: <strong>${activeNode.name}</strong></span>
                    <span>${activeNode.currentRp} / ${activeNode.rpCost} RP</span>
                  </div>
                  <div class="wt-rp-track">
                    <div class="wt-rp-fill" style="width:${activePct}%"></div>
                  </div>
                `
                : '<div class="wt-active-rp-label"><span>All Modifications &amp; Jets Researched</span></div>'
            }
          </div>
        </div>

        <!-- War Thunder Horizontal Crew Lineup Cards -->
        <div class="wt-lineup">
          ${AIRCRAFT_ORDER.map((id, idx) => {
            const c = AIRCRAFT_CATALOG[id];
            const unlocked = progression.isAircraftUnlocked(id);
            const selected = craft.id === id;
            const rpNode = c.researchId ? snap.nodes.find((n) => n.id === c.researchId) : null;
            const rpPct = rpNode ? Math.round((rpNode.currentRp / rpNode.rpCost) * 100) : 100;

            return `
              <button class="wt-slot ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-select-craft="${id}" type="button">
                <div class="wt-slot-top">
                  <span class="wt-flag">${c.flag}</span>
                  <span class="wt-slot-br">BR ${c.br}</span>
                </div>
                <div class="wt-slot-name">${c.name}</div>
                <div class="wt-slot-role">${c.year} · ${c.type === 'jet' ? 'Early Jet' : 'Prop'}</div>
                ${
                  !unlocked && rpNode
                    ? `
                      <div class="wt-rp-track wt-rp-track--sm">
                        <div class="wt-rp-fill" style="width:${rpPct}%"></div>
                      </div>
                      <div class="wt-slot-foot"><span>🔒 ${rpNode.currentRp}/${rpNode.rpCost} RP</span></div>
                    `
                    : `<div class="wt-slot-foot"><span>Slot ${idx + 1}</span><span>${selected ? 'ACTIVE' : 'READY'}</span></div>`
                }
              </button>
            `;
          }).join('')}
        </div>
      </footer>

      ${rpModalOpen ? renderResearchModal(rpTab) : ''}
    </div>
  `;

  uiRoot.querySelector('#tent-3d-tag')?.addEventListener('click', () => handlers.onEnterRadar());
  uiRoot.querySelector('#btn-to-battle')?.addEventListener('click', () => handlers.onEnterRadar());
  uiRoot.querySelector('#btn-open-research')?.addEventListener('click', () =>
    handlers.onToggleRpModal(true, 'radar')
  );
  uiRoot.querySelector('#btn-open-mods')?.addEventListener('click', () =>
    handlers.onToggleRpModal(true, 'mods')
  );
  uiRoot.querySelector('#btn-gfx-mode')?.addEventListener('click', () => handlers.onCycleGraphics?.());
  uiRoot.querySelector('#btn-mute-hangar')?.addEventListener('click', () => handlers.onToggleMute());

  uiRoot.querySelectorAll('[data-select-craft]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectCraft;
      if (progression.isAircraftUnlocked(id)) {
        handlers.onSelectAircraft(id);
      } else {
        const spec = AIRCRAFT_CATALOG[id];
        if (spec?.researchId) progression.setActiveResearch(spec.researchId);
        handlers.onToggleRpModal(true, 'radar');
      }
    });
  });

  bindRpModalEvents(uiRoot, handlers);
}

export function renderRadarRoomScreen(
  uiRoot,
  radarSystem,
  handlers,
  { rpModalOpen = false, rpTab = 'radar' } = {}
) {
  const snap = progression.getSnapshot();
  const bonuses = snap.radarBonuses;
  const craft = snap.selectedAircraft;
  const contacts = radarSystem.getVisibleContacts();
  const selected = radarSystem.getSelectedContact();

  uiRoot.innerHTML = `
    <div class="wt-tent-ui">
      <!-- Top Bar inside Command Tent -->
      <header class="wt-topbar">
        <div class="btn-row">
          <button class="wt-btn wt-btn--sm" id="btn-back-hangar" type="button">◂ Back to Hangar</button>
          <button class="wt-power-btn ${radarSystem.poweredOn ? 'is-on' : ''}" id="btn-radar-power" type="button">
            <span class="power-led"></span>
            <span>Radar Power: ${radarSystem.poweredOn ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div class="wt-tent-banner">COMMAND TENT · TACTICAL MAP TABLE</div>
        ${renderModePill()}

        <div class="wt-top-right" style="flex-wrap:nowrap">
          <div class="wt-pill">Free RP: <strong>${snap.freeRp}</strong></div>
          <button class="wt-btn wt-btn--sm" id="btn-open-radar-rp" type="button">Radar RP</button>
          <button class="wt-btn wt-btn--sm" id="btn-gfx-radar" type="button" title="Visual Mode: 750p / 450p / CINEMATIC">
            ${handlers.getGraphicsLabel ? handlers.getGraphicsLabel() : '750p'}
          </button>
          <button class="wt-btn wt-btn--sm" id="btn-music-radar" type="button" title="Lobby Music Volume (Beethoven Sym. 7, II)">
            ${handlers.getMusicLevel ? (handlers.getMusicLevel() >= 0.9 ? '♫ 100%' : handlers.getMusicLevel() > 0 ? '♪ 50%' : '♪ OFF') : '♫ 100%'}
          </button>
          <button class="wt-btn wt-btn--sm" id="btn-mute-radar" type="button">
            ${handlers.isMuted() ? 'Audio: OFF' : 'Audio: ON'}
          </button>
        </div>
      </header>

      <!-- Right-Side War Thunder Single Missions Briefing Window (leaving 3D Wooden Map Table visible on Left/Center!) -->
      <div class="wt-tent-layout">
        <div class="wt-tent-hint">
          <span>Active Range: <strong>${Math.round(radarSystem.getActiveRange())} km</strong></span>
          <span>Sweep: <strong>${bonuses.sweepMult.toFixed(1)}x</strong></span>
          <span>IFF: <strong>${bonuses.iffIntel ? 'Decoded' : 'Basic'}</strong></span>
        </div>

        <aside class="wt-window wt-mission-card">
          <div class="wt-window-head">
            <h2 class="wt-window-title">Tactical Sorties</h2>
            <span class="wt-pill">${contacts.length} Active</span>
          </div>

          <div class="wt-mission-tabs">
            ${
              !radarSystem.poweredOn
                ? '<div class="wt-empty-note">Radar receiver powered down. Switch Radar Power ON to scan threats.</div>'
                : contacts
                    .map((c) => {
                      const isSel = selected && selected.id === c.id;
                      const isAir = c.missionType === MISSION_TYPES.AIR_INTERCEPT;
                      return `
                        <button class="wt-mission-tab ${isSel ? 'is-selected' : ''}" data-contact-id="${c.id}" type="button">
                          <span class="wt-type-tag ${isAir ? 'is-air' : 'is-sea'}">${isAir ? 'AIR' : 'NAVAL'}</span>
                          <span>${bonuses.iffIntel ? c.codename : c.unknownLabel}</span>
                        </button>
                      `;
                    })
                    .join('')
            }
          </div>

          ${
            selected
              ? `
                <div class="wt-mission-body">
                  <div class="wt-mission-title-row">
                    <span class="wt-flag">${AIRCRAFT_CATALOG[resolveAssignedAircraft(selected, craft.id)].flag}</span>
                    <div>
                      <div class="wt-mission-name">${bonuses.iffIntel ? selected.codename : selected.unknownLabel}</div>
                      <div class="wt-mission-date">${selected.date}</div>
                    </div>
                  </div>

                  <div class="wt-mission-field">
                    <strong>Conditions:</strong> ${selected.conditions}
                  </div>
                  <div class="wt-mission-field">
                    <strong>${isFreeAircraftMode() ? 'SORTIE AIRCRAFT:' : 'ASSIGNED AIRCRAFT:'}</strong> ${renderAssignedAircraftLine(selected, craft.id)}
                  </div>
                  <div class="wt-mission-field">
                    <strong>Targets:</strong> ${bonuses.iffIntel ? selected.detail : 'Research IFF Mk.II in Radar tree for full fleet intel.'}
                  </div>
                  <div class="wt-mission-field">
                    <strong>Reward:</strong> <span class="wt-rp-reward">+${Math.round(selected.baseRp * bonuses.rpBonusMult)} RP</span>
                  </div>
                  <div class="wt-mission-field">
                    <strong>Objective:</strong> ${selected.objective}
                  </div>

                  <button class="wt-battle-btn wt-battle-btn--full" id="btn-scramble" type="button">
                    Start
                  </button>
                </div>
              `
              : `
                <div class="wt-mission-body">
                  <div class="wt-empty-note">Select a red naval or aircraft silhouette on the wooden map table to brief the sortie.</div>
                </div>
              `
          }
        </aside>
      </div>

      ${rpModalOpen ? renderResearchModal(rpTab) : ''}
    </div>
  `;

  uiRoot.querySelector('#btn-back-hangar')?.addEventListener('click', () => handlers.onBackToHangar());
  uiRoot.querySelector('#btn-radar-power')?.addEventListener('click', () => handlers.onToggleRadarPower());
  uiRoot.querySelector('#btn-open-radar-rp')?.addEventListener('click', () =>
    handlers.onToggleRpModal(true, 'radar')
  );
  uiRoot.querySelector('#btn-gfx-radar')?.addEventListener('click', () => handlers.onCycleGraphics?.());
  uiRoot.querySelector('#btn-music-radar')?.addEventListener('click', () => handlers.onCycleMusic?.());
  uiRoot.querySelector('#btn-mute-radar')?.addEventListener('click', () => handlers.onToggleMute());
  uiRoot.querySelector('#btn-scramble')?.addEventListener('click', () => {
    if (selected) handlers.onLaunchMission(selected);
  });

  uiRoot.querySelectorAll('[data-contact-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      radarSystem.selectContact(btn.dataset.contactId);
      handlers.onSelectContact(radarSystem.getSelectedContact());
    });
  });

  uiRoot.querySelectorAll('[data-sortie-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onSetSortieMode?.(btn.dataset.sortieMode === 'free');
    });
  });

  uiRoot.querySelector('[data-mission-craft-select]')?.addEventListener('change', (e) => {
    handlers.onSelectAircraft?.(e.target.value);
  });

  bindRpModalEvents(uiRoot, handlers);
}

export function bindRpModalEvents(uiRoot, handlers) {
  uiRoot.querySelector('#btn-close-rp')?.addEventListener('click', () => handlers.onToggleRpModal(false));
  uiRoot.querySelector('#rp-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'rp-modal') handlers.onToggleRpModal(false);
  });

  uiRoot.querySelectorAll('[data-tree-nation]').forEach((btn) => {
    btn.addEventListener('click', () => {
      treeNation = btn.dataset.treeNation;
      handlers.onToggleRpModal(true, 'tree');
    });
  });

  uiRoot.querySelectorAll('[data-tree-inspect]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.treeInspect;
      handlers.onInspectAircraft?.(id);
      handlers.onToggleRpModal(false);
    });
  });

  uiRoot.querySelectorAll('[data-tree-fly]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.treeFly;
      handlers.onToggleRpModal(false);
      handlers.onTestFlight?.(id);
    });
  });

  uiRoot.querySelectorAll('[data-tree-craft]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.treeCraft;
      if (progression.isAircraftUnlocked(id)) {
        handlers.onSelectAircraft(id);
        return;
      }
      const spec = AIRCRAFT_CATALOG[id];
      if (!spec?.researchId || !progression.canResearch(spec.researchId)) return;
      if (progression.state.freeRp > 0) progression.investFreeRp(spec.researchId);
      else progression.setActiveResearch(spec.researchId);
      handlers.onProgressionChanged();
    });
  });

  uiRoot.querySelectorAll('[data-rp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onToggleRpModal(true, btn.dataset.rpTab));
  });

  uiRoot.querySelectorAll('[data-rp-node]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.rpNode;
      if (progression.state.freeRp > 0 && progression.canResearch(id)) {
        progression.investFreeRp(id);
      } else {
        progression.setActiveResearch(id);
      }
      handlers.onProgressionChanged();
    });
  });

  uiRoot.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
    progression.reset();
    handlers.onProgressionChanged();
  });
}

export function renderGtaTransitionOverlay(uiRoot, contact) {
  const isAir = contact.missionType === MISSION_TYPES.AIR_INTERCEPT;
  uiRoot.innerHTML = `
    <div class="gta-overlay" id="gta-overlay">
      <div class="gta-flash" id="gta-flash"></div>
      <div class="gta-stamp">
        <div class="gta-kicker">${isAir ? 'SCRAMBLE · AIR INTERCEPT' : 'SCRAMBLE · NAVAL STRIKE'}</div>
        <div class="gta-title">${contact.codename}</div>
        <div class="gta-sub">SQUADRON AIRBORNE · ALLIED SUPPORT IN SECTOR</div>
      </div>
    </div>
  `;
}

export function pulseGtaFlash(uiRoot) {
  const flash = uiRoot.querySelector('#gta-flash');
  if (!flash) return;
  flash.classList.remove('is-pulsing');
  void flash.offsetWidth;
  flash.classList.add('is-pulsing');
}

export function renderPauseOverlay(uiRoot, state, handlers) {
  const existing = uiRoot.querySelector('#pause-modal');
  if (existing) existing.remove();

  const wrapper = document.createElement('div');
  wrapper.className = 'wt-backdrop';
  wrapper.id = 'pause-modal';
  wrapper.innerHTML = `
    <div class="wt-window" style="width:min(400px,100%)">
      <div class="wt-window-head">
        <h2 class="wt-window-title">Sortie Paused</h2>
      </div>
      <div class="wt-window-body pause-actions">
        <button class="wt-battle-btn wt-battle-btn--full" id="p-resume" type="button">Resume</button>
        <button class="wt-btn" id="p-restart" type="button">Restart Mission</button>
        <button class="wt-btn" id="p-hangar" type="button">Return to Hangar</button>
        <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:4px 0" />
        <button class="wt-btn" id="p-invert" type="button">Invert Pitch (Sim Y): ${state.invertY ? 'ON' : 'OFF'}</button>
        <button class="wt-btn" id="p-lowgfx" type="button">Visual Mode: ${state.graphicsLabel || '750p'}</button>
        <button class="wt-btn" id="p-jitter" type="button">PS1 Vertex Jitter: ${state.jitterEnabled ? 'ON' : 'OFF'}</button>
        <button class="wt-btn" id="p-touch" type="button">Touch Controls: ${state.forceTouch ? 'ON' : 'AUTO'}</button>
      </div>
    </div>
  `;
  uiRoot.appendChild(wrapper);

  wrapper.querySelector('#p-resume')?.addEventListener('click', () => handlers.onResume());
  wrapper.querySelector('#p-restart')?.addEventListener('click', () => handlers.onRestartMission?.());
  wrapper.querySelector('#p-invert')?.addEventListener('click', () => handlers.onToggleInvertY());
  wrapper.querySelector('#p-lowgfx')?.addEventListener('click', () => handlers.onCycleGraphics());
  wrapper.querySelector('#p-jitter')?.addEventListener('click', () => handlers.onToggleJitter());
  wrapper.querySelector('#p-touch')?.addEventListener('click', () => handlers.onToggleForceTouch());
  wrapper.querySelector('#p-hangar')?.addEventListener('click', () => handlers.onAbortToHangar());
}

export function renderDebriefScreen(uiRoot, summary, handlers) {
  const rp = summary.rpResult;
  const node = rp.targetNode;
  const beforePct = node ? Math.round((rp.beforeRp / node.rpCost) * 100) : 100;
  const afterPct = node ? Math.round((rp.afterRp / node.rpCost) * 100) : 100;

  uiRoot.innerHTML = `
    <div class="wt-backdrop">
      <div class="wt-window" style="width:min(520px,100%)">
        <div class="wt-window-head">
          <div>
            <div class="wt-brand-sub">${summary.codename}</div>
            <h2 class="wt-window-title ${summary.victory ? 'is-win' : 'is-loss'}">
              ${summary.victory ? 'MISSION ACCOMPLISHED' : 'AIRCRAFT DESTROYED'}
            </h2>
            ${
              !summary.victory && summary.crashReason
                ? `<div class="wt-crash-reason">${summary.crashReason}</div>`
                : ''
            }
          </div>
          <div class="wt-pill">Rank: <strong>${summary.rank}</strong></div>
        </div>

        <div class="wt-window-body">
          <div class="debrief-head">
            <img class="debrief-medal" src="./images/victory-medal.jpg" alt="Honor Medal" />
            <div class="debrief-stats">
              <div><span>Targets</span><strong>${summary.destroyedCount}/${summary.killQuota || summary.totalTargets}</strong></div>
              <div><span>Time</span><strong>${summary.timeSec}s</strong></div>
              <div><span>Accuracy</span><strong>${summary.accuracy}%</strong></div>
              <div><span>Earned</span><strong class="wt-rp-reward">+${rp.earnedRp} RP</strong></div>
            </div>
          </div>

          <div class="debrief-rp-box">
            <div class="wt-col-head">Research Progress</div>
            ${
              node
                ? `
                  <div class="debrief-rp-title">
                    <span>${node.name}</span>
                    <strong>${rp.afterRp} / ${node.rpCost} RP</strong>
                  </div>
                  <div class="wt-rp-track wt-rp-track--lg">
                    <div class="wt-rp-fill" id="debrief-rp-bar" style="width:${beforePct}%"></div>
                  </div>
                  ${
                    rp.unlockedNode
                      ? `<div class="unlock-banner">★ Researched: ${rp.unlockedNode.name}! ${
                          rp.overflowRp > 0 ? `(+${rp.overflowRp} Free RP stored)` : ''
                        }</div>`
                      : `<div class="wt-foot-note">+${rp.earnedRp} RP added toward active research.</div>`
                  }
                `
                : `<div class="wt-foot-note">All modules unlocked! +${rp.earnedRp} RP added to Free RP pool.</div>`
            }
          </div>

          <div class="btn-row debrief-actions">
            ${
              summary.victory
                ? '<button class="wt-btn" id="btn-debrief-radar" type="button">Radar Command Tent</button>'
                : '<button class="wt-battle-btn" id="btn-debrief-retry" type="button">Retry Mission</button>'
            }
            <button class="${summary.victory ? 'wt-battle-btn' : 'wt-btn'}" id="btn-debrief-hangar" type="button">Return to Hangar</button>
          </div>
        </div>
      </div>
    </div>
  `;

  requestAnimationFrame(() => {
    setTimeout(() => {
      const bar = uiRoot.querySelector('#debrief-rp-bar');
      if (bar) bar.style.width = `${afterPct}%`;
    }, 180);
  });

  uiRoot.querySelector('#btn-debrief-retry')?.addEventListener('click', () => handlers.onRetryMission?.());
  uiRoot.querySelector('#btn-debrief-radar')?.addEventListener('click', () => handlers.onGoRadar());
  uiRoot.querySelector('#btn-debrief-hangar')?.addEventListener('click', () => handlers.onGoHangar());
}
