// Renders Hangar UI, 1940s CRT Radar Room UI, War Thunder RP Research Drawer,
// GTA V transition flash overlay, Pause Menu, and Post-Mission Debrief with animated RP bar.

import { AIRCRAFT_CATALOG, MISSION_TYPES } from '../config.js';
import { progression } from '../core/progression.js';

function renderRpTreeModal(filterCategory = 'all') {
  const snap = progression.getSnapshot();
  const categories = [
    { key: 'radar', title: 'RADAR ÇADIRI ARAŞTIRMALARI (1940\'lar CRT)' },
    { key: 'aircraft_mod', title: 'UÇAK MODİFİKASYONLARI' },
    { key: 'aircraft', title: 'YENİ UÇAK ARAŞTIRMASI (1950\'ler)' },
  ].filter((c) => filterCategory === 'all' || c.key === filterCategory);

  return `
    <div class="modal-backdrop" id="rp-modal">
      <div class="panel modal-card modal-card--wide">
        <div class="modal-head">
          <div>
            <div class="section-label">WAR THUNDER TARZI ARAŞTIRMA AĞACI (RP)</div>
            <h2 class="modal-title">ARAŞTIRMA &amp; MODİFİKASYONLAR</h2>
          </div>
          <div class="modal-head-right">
            <div class="pill">SERBEST RP: <strong>${snap.freeRp} RP</strong></div>
            <button class="btn btn--sm" id="btn-close-rp" type="button">KAPAT</button>
          </div>
        </div>

        <p class="modal-note">
          Araştırmak istediğin karta tıkla — görev sonu RP'leri <strong>ARAŞTIRILIYOR</strong> seçili karta akar.
          Serbest RP'n varsa uygun bir karta tıklayarak doğrudan aktarabilirsin.
        </p>

        <div class="rp-sections">
          ${categories
            .map((cat) => {
              const items = snap.nodes.filter((n) => n.category === cat.key);
              return `
                <div class="rp-section">
                  <div class="section-label">${cat.title}</div>
                  <div class="rp-grid">
                    ${items
                      .map((node) => {
                        const pct = Math.round((node.currentRp / node.rpCost) * 100);
                        const cls = node.unlocked
                          ? 'rp-card rp-card--done'
                          : node.isActive
                            ? 'rp-card rp-card--active'
                            : node.canResearch
                              ? 'rp-card'
                              : 'rp-card rp-card--locked';
                        const badge = node.unlocked
                          ? 'AÇILDI'
                          : node.isActive
                            ? 'ARAŞTIRILIYOR'
                            : node.canResearch
                              ? snap.freeRp > 0
                                ? 'RP AKTAR / SEÇ'
                                : 'ARAŞTIR'
                              : 'ÖN KOŞUL GEREKLİ';
                        return `
                          <button class="${cls}" data-rp-node="${node.id}" type="button">
                            <div class="rp-card-top">
                              <span>${node.shortCode}</span>
                              <span>${badge}</span>
                            </div>
                            <div class="rp-card-title">${node.name}</div>
                            <p class="rp-card-summary">${node.summary}</p>
                            <div class="rp-bar-track">
                              <div class="rp-bar-fill" style="width:${pct}%"></div>
                            </div>
                            <div class="rp-bar-meta">
                              <span>${node.currentRp} / ${node.rpCost} RP</span>
                              <span>${pct}%</span>
                            </div>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="modal-foot">
          <button class="btn btn--sm" id="btn-reset-progress" type="button">İlerlemeyi Sıfırla</button>
          <span class="modal-foot-hint">Tüm RP ilerlemesi tarayıcıda (localStorage) saklanır.</span>
        </div>
      </div>
    </div>
  `;
}

export function renderHangarScreen(uiRoot, handlers, { rpModalOpen = false } = {}) {
  const snap = progression.getSnapshot();
  const craft = snap.selectedAircraft;
  const activeNode = snap.nodes.find((n) => n.isActive);
  const jetUnlocked = progression.isAircraftUnlocked('yildirim_f52');
  const jetNode = snap.nodes.find((n) => n.id === 'yildirim_f52');

  uiRoot.innerHTML = `
    <div class="hangar-ui">
      <!-- 3D-Projected Floating Badge above the Clickable Command Tent -->
      <button class="tent-3d-tag" id="tent-3d-tag" type="button">
        <span class="radio-dot"></span>
        <span>RADAR ÇADIRI · TIKLA</span>
      </button>

      <header class="top-bar">
        <div class="panel brand-card">
          <img class="brand-emblem" src="./images/squadron-emblem.jpg" alt="Eyes On Radar Filo Arması" />
          <div>
            <div class="brand-title">EYES ON RADAR</div>
            <div class="brand-sub">1940'LAR KIYI HAVA ÜSSÜ · HANGAR</div>
          </div>
        </div>

        <div class="status-pills">
          <div class="pill">SERBEST RP: <strong>${snap.freeRp}</strong></div>
          <div class="pill pill--green">
            ${
              activeNode
                ? `ARAŞTIRMA: <strong>${activeNode.shortCode} (${activeNode.currentRp}/${activeNode.rpCost})</strong>`
                : 'TÜM ARAŞTIRMALAR TAMAM!'
            }
          </div>
          <button class="btn btn--sm" id="btn-mute-hangar" type="button">
            ${handlers.isMuted() ? 'SES: KAPALI' : 'SES: AÇIK'}
          </button>
        </div>
      </header>

      <footer class="hangar-footer">
        <div class="panel hangar-craft-card">
          <div class="section-label">SEÇİLİ UÇAK · SÜRÜKLEYEREK 360° İNCELE</div>
          <div class="craft-head">
            <div>
              <div class="aircraft-name">${craft.name}</div>
              <div class="aircraft-era">${craft.era}</div>
            </div>
            <button class="btn btn--sm" id="btn-open-rp" type="button">ARAŞTIRMA (RP)</button>
          </div>

          <div class="mini-stats">
            <span>HIZ <strong>${Math.round(snap.effectiveStats.cruiseSpeed * 5.2)} KTS</strong></span>
            <span>ZIRH <strong>${snap.effectiveStats.maxHp} HP</strong></span>
            <span>TOP <strong>${Math.round(snap.effectiveStats.gunDamage)}</strong></span>
          </div>

          <div class="btn-row">
            <button class="btn btn--sm ${craft.id === 'sahin_mk4' ? 'btn--active' : ''}" data-select-craft="sahin_mk4" type="button">
              1940 · Şahin Mk.IV
            </button>
            <button class="btn btn--sm ${craft.id === 'yildirim_f52' ? 'btn--active' : ''}" data-select-craft="yildirim_f52" type="button">
              ${
                jetUnlocked
                  ? '1950 · Yıldırım F-52'
                  : `🔒 F-52 Jet (${jetNode.currentRp}/${jetNode.rpCost} RP)`
              }
            </button>
          </div>
        </div>

        <div class="hangar-cta-col">
          <div class="hangar-tip">Sağdaki ışıklı 3D çadıra veya aşağıdaki butona tıklayarak Radar Komuta Masasına gir.</div>
          <button class="btn btn--primary btn--lg" id="btn-enter-radar" type="button">
            RADAR ÇADIRINA GİR ▸
          </button>
        </div>
      </footer>

      ${rpModalOpen ? renderRpTreeModal('all') : ''}
    </div>
  `;

  uiRoot.querySelector('#tent-3d-tag')?.addEventListener('click', () => handlers.onEnterRadar());
  uiRoot.querySelector('#btn-enter-radar')?.addEventListener('click', () => handlers.onEnterRadar());
  uiRoot.querySelector('#btn-open-rp')?.addEventListener('click', () => handlers.onToggleRpModal(true));
  uiRoot.querySelector('#btn-mute-hangar')?.addEventListener('click', () => handlers.onToggleMute());

  uiRoot.querySelectorAll('[data-select-craft]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectCraft;
      if (progression.isAircraftUnlocked(id)) {
        handlers.onSelectAircraft(id);
      } else {
        // Clicking locked F-52 opens RP drawer & highlights F-52 for immediate research selection!
        progression.setActiveResearch('yildirim_f52');
        handlers.onToggleRpModal(true);
      }
    });
  });

  bindRpModalEvents(uiRoot, handlers);
}

export function renderRadarRoomScreen(
  uiRoot,
  radarSystem,
  handlers,
  { rpModalOpen = false } = {}
) {
  const snap = progression.getSnapshot();
  const bonuses = snap.radarBonuses;
  const contacts = radarSystem.getVisibleContacts();
  const selected = radarSystem.getSelectedContact();

  uiRoot.innerHTML = `
    <div class="radar-room-ui">
      <header class="top-bar">
        <div class="btn-row">
          <button class="btn btn--sm" id="btn-back-hangar" type="button">◂ HANGARA DÖN</button>
          <div class="pill pill--green">RADAR ÇADIRI · CRT KOMUTA</div>
        </div>

        <div class="status-pills">
          <div class="pill">SERBEST RP: <strong>${snap.freeRp}</strong></div>
          <button class="btn btn--sm" id="btn-open-radar-rp" type="button">RADAR ARAŞTIRMA (RP)</button>
          <button class="btn btn--sm" id="btn-mute-radar" type="button">
            ${handlers.isMuted() ? 'SES: KAPALI' : 'SES: AÇIK'}
          </button>
        </div>
      </header>

      <main class="radar-workspace">
        <!-- Left Panel: Power Switch & Detected Contacts Quick List -->
        <aside class="panel radar-controls-panel">
          <div class="section-label">1940'LAR RADAR KONTROL</div>
          <button class="power-switch ${radarSystem.poweredOn ? 'is-on' : ''}" id="btn-radar-power" type="button">
            <span class="power-led"></span>
            <span>${radarSystem.poweredOn ? 'RADAR GÜCÜ: AÇIK (ON)' : 'RADAR GÜCÜ: KAPALI (OFF)'}</span>
          </button>

          <div class="radar-specs">
            <div><span>MENZİL</span><strong>${Math.round(radarSystem.getActiveRange())} KM</strong></div>
            <div><span>TARAMA</span><strong>${bonuses.sweepMult.toFixed(1)}x</strong></div>
            <div><span>IFF</span><strong>${bonuses.iffIntel ? 'AKTİF' : 'TEMEL'}</strong></div>
          </div>

          <div class="section-label" style="margin-top:10px;">TESPİT EDİLEN FİLOLAR (${contacts.length})</div>
          <div class="contact-list">
            ${
              !radarSystem.poweredOn
                ? '<div class="empty-note">Radar kapalı. Temas görmek için güç şalterini aç.</div>'
                : contacts.length === 0
                  ? '<div class="empty-note">Tarama yapılıyor...</div>'
                  : contacts
                      .map((c) => {
                        const isSel = selected && selected.id === c.id;
                        const isAir = c.missionType === MISSION_TYPES.AIR_INTERCEPT;
                        const label = bonuses.iffIntel ? c.codename : c.unknownLabel;
                        return `
                          <button class="contact-item ${isSel ? 'is-selected' : ''}" data-contact-id="${c.id}" type="button">
                            <span class="contact-badge ${isAir ? 'badge-air' : 'badge-sea'}">${isAir ? 'HAVA' : 'DENİZ'}</span>
                            <div class="contact-item-body">
                              <div class="contact-name">${label}</div>
                              <div class="contact-sub">${Math.round(c.dist)} km · +${Math.round(c.baseRp * bonuses.rpBonusMult)} RP</div>
                            </div>
                          </button>
                        `;
                      })
                      .join('')
            }
          </div>
        </aside>

        <!-- Center: Live Semi-Transparent 1940s Green CRT Phosphor Scope over 3D Archipelago -->
        <div class="radar-scope-wrap">
          <canvas id="crt-radar-canvas" class="crt-radar-canvas" width="340" height="340"></canvas>
          <div class="radar-scope-caption">
            Haritadaki <strong>Üçgen (Hava)</strong> veya <strong>Elmas (Deniz)</strong> temasına tıkla
          </div>
        </div>

        <!-- Right Panel: Vintage Target Dossier & Scramble Launch -->
        <aside class="panel dossier-panel">
          ${
            selected
              ? `
                <div class="section-label">HEDEF İSTİHBARAT DOSYASI</div>
                <img class="dossier-img" src="./images/hangar-poster.jpg" alt="Görev Bölgesi İstihbaratı" />
                <div class="dossier-type ${selected.missionType === MISSION_TYPES.AIR_INTERCEPT ? 'is-air' : 'is-sea'}">
                  ${selected.missionType === MISSION_TYPES.AIR_INTERCEPT ? 'HAVA FİLOSU ÖNLEME' : 'DENİZ FİLOSU BOMBARDIMANI'}
                </div>
                <h3 class="dossier-title">${bonuses.iffIntel ? selected.codename : selected.unknownLabel}</h3>
                <p class="dossier-desc">
                  ${
                    bonuses.iffIntel
                      ? selected.detail
                      : 'Tam filo detayı için Araştırma Ağacından "IFF Dost/Düşman Çözücü" modülünü açabilirsin.'
                  }
                </p>
                <div class="dossier-meta">
                  <span>MESAFE: <strong>${Math.round(selected.dist)} km</strong></span>
                  <span>ÖDÜL: <strong>+${Math.round(selected.baseRp * bonuses.rpBonusMult)} RP</strong></span>
                </div>
                <button class="btn btn--primary btn--lg btn--full" id="btn-scramble" type="button">
                  FİLOYU KALDIR (SCRAMBLE!) ▸
                </button>
              `
              : `
                <div class="section-label">KARTAL KULE · OPERASYON MASASI</div>
                <div class="dossier-idle">
                  <img class="dossier-avatar" src="./images/radar-operator.jpg" alt="Radar Operatörü" />
                  <p>
                    Radardaki yeşil veya kırmızı bir düşman filosuna tıkla.
                    <strong>Deniz temasları</strong> bombardıman, <strong>Hava temasları</strong> filo önleme görevini başlatır.
                  </p>
                </div>
              `
          }
        </aside>
      </main>

      ${rpModalOpen ? renderRpTreeModal('all') : ''}
    </div>
  `;

  // Attach live CRT canvas to RadarSystem
  const radarCanvas = uiRoot.querySelector('#crt-radar-canvas');
  radarSystem.attachCanvas(radarCanvas, (contact) => handlers.onSelectContact(contact));
  radarSystem.renderScope();

  uiRoot.querySelector('#btn-back-hangar')?.addEventListener('click', () => handlers.onBackToHangar());
  uiRoot.querySelector('#btn-radar-power')?.addEventListener('click', () => handlers.onToggleRadarPower());
  uiRoot.querySelector('#btn-open-radar-rp')?.addEventListener('click', () => handlers.onToggleRpModal(true));
  uiRoot.querySelector('#btn-mute-radar')?.addEventListener('click', () => handlers.onToggleMute());
  uiRoot.querySelector('#btn-scramble')?.addEventListener('click', () => {
    if (selected) handlers.onLaunchMission(selected);
  });

  uiRoot.querySelectorAll('[data-contact-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      radarSystem.selectContact(btn.dataset.contactId);
    });
  });

  bindRpModalEvents(uiRoot, handlers);
}

function bindRpModalEvents(uiRoot, handlers) {
  uiRoot.querySelector('#btn-close-rp')?.addEventListener('click', () => handlers.onToggleRpModal(false));
  uiRoot.querySelector('#rp-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'rp-modal') handlers.onToggleRpModal(false);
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
        <div class="section-label">${isAir ? 'HAVA ÖNLEME · SCRAMBLE' : 'DENİZ BOMBARDIMANI · SCRAMBLE'}</div>
        <div class="gta-title">${contact.codename}</div>
        <div class="gta-sub">FİLO KALKIŞA GEÇTİ · KANAT 2 &amp; KANAT 3 FORMASYONDA</div>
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
  let modal = uiRoot.querySelector('#pause-modal');
  if (modal) modal.remove();

  const wrapper = document.createElement('div');
  wrapper.className = 'modal-backdrop';
  wrapper.id = 'pause-modal';
  wrapper.innerHTML = `
    <div class="panel modal-card">
      <div class="section-label">SİSTEM MENÜSÜ</div>
      <h2 class="modal-title">GÖREV DURAKLATILDI</h2>
      <div class="pause-actions">
        <button class="btn btn--primary" id="p-resume" type="button">DEVAM ET</button>
        <button class="btn" id="p-invert" type="button">SIM Y (TERS KONTROL): ${state.invertY ? 'AÇIK' : 'KAPALI'}</button>
        <button class="btn" id="p-lowgfx" type="button">DÜŞÜK GRAFİK: ${state.lowGraphics ? 'AÇIK' : 'KAPALI'}</button>
        <button class="btn" id="p-touch" type="button">DOKUNMATİK KONTROL: ${state.forceTouch ? 'AÇIK' : 'OTO'}</button>
        <button class="btn" id="p-hangar" type="button">GÖREVİ BIRAK · HANGARA DÖN</button>
      </div>
    </div>
  `;
  uiRoot.appendChild(wrapper);

  wrapper.querySelector('#p-resume')?.addEventListener('click', () => handlers.onResume());
  wrapper.querySelector('#p-invert')?.addEventListener('click', () => handlers.onToggleInvertY());
  wrapper.querySelector('#p-lowgfx')?.addEventListener('click', () => handlers.onToggleLowGfx());
  wrapper.querySelector('#p-touch')?.addEventListener('click', () => handlers.onToggleForceTouch());
  wrapper.querySelector('#p-hangar')?.addEventListener('click', () => handlers.onAbortToHangar());
}

export function renderDebriefScreen(uiRoot, summary, handlers) {
  const rp = summary.rpResult;
  const node = rp.targetNode;
  const beforePct = node ? Math.round((rp.beforeRp / node.rpCost) * 100) : 100;
  const afterPct = node ? Math.round((rp.afterRp / node.rpCost) * 100) : 100;

  uiRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="panel modal-card debrief-card">
        <div class="debrief-head">
          <img class="debrief-medal" src="./images/victory-medal.jpg" alt="Görev Madalyası" />
          <div>
            <div class="section-label">${summary.codename}</div>
            <h2 class="modal-title ${summary.victory ? 'is-win' : 'is-loss'}">
              ${summary.victory ? 'GÖREV TAMAMLANDI' : 'UÇAK DÜŞÜRÜLDÜ'}
            </h2>
            <div class="debrief-rank">RÜTBE: <strong>${summary.rank}</strong> · KAZANILAN: <strong>+${rp.earnedRp} RP</strong></div>
          </div>
        </div>

        <div class="debrief-stats">
          <div><span>İMHA</span><strong>${summary.destroyedCount}/${summary.totalTargets}</strong></div>
          <div><span>SÜRE</span><strong>${summary.timeSec} sn</strong></div>
          <div><span>İSABET</span><strong>%${summary.accuracy}</strong></div>
          <div><span>EN ALÇAK</span><strong>${summary.lowestAlt * 4} m</strong></div>
        </div>

        <!-- Iconic War Thunder Animated RP Progress Bar -->
        <div class="debrief-rp-box">
          <div class="section-label">ARAŞTIRMA İLERLEMESİ (WAR THUNDER RP)</div>
          ${
            node
              ? `
                <div class="debrief-rp-title">
                  <span>${node.name}</span>
                  <strong>${rp.afterRp} / ${node.rpCost} RP</strong>
                </div>
                <div class="rp-bar-track rp-bar-track--lg">
                  <div class="rp-bar-fill" id="debrief-rp-bar" style="width:${beforePct}%"></div>
                </div>
                ${
                  rp.unlockedNode
                    ? `<div class="unlock-banner">★ ARAŞTIRMA TAMAMLANDI: ${rp.unlockedNode.name}! ${
                        rp.overflowRp > 0 ? `(+${rp.overflowRp} Serbest RP aktarıldı)` : ''
                      }</div>`
                    : `<div class="debrief-rp-sub">+${rp.earnedRp} RP aktif araştırmaya eklendi.</div>`
                }
              `
              : `<div class="debrief-rp-sub">Tüm araştırmalar açık! +${rp.earnedRp} RP Serbest RP havuzuna eklendi.</div>`
          }
        </div>

        <div class="btn-row debrief-actions">
          <button class="btn btn--primary" id="btn-debrief-radar" type="button">RADAR ÇADIRINA DÖN (RP)</button>
          <button class="btn" id="btn-debrief-hangar" type="button">HANGARA DÖN</button>
        </div>
      </div>
    </div>
  `;

  // Smooth War Thunder RP progress bar animation right after mount
  requestAnimationFrame(() => {
    setTimeout(() => {
      const bar = uiRoot.querySelector('#debrief-rp-bar');
      if (bar) bar.style.width = `${afterPct}%`;
    }, 180);
  });

  uiRoot.querySelector('#btn-debrief-radar')?.addEventListener('click', () => handlers.onGoRadar());
  uiRoot.querySelector('#btn-debrief-hangar')?.addEventListener('click', () => handlers.onGoHangar());
}
