// Phase 0 entry point: verifies Sunset Vintage 3D sky & faceted ocean,
// both procedural 1940s/1950s aircraft silhouettes, War Thunder RP research system,
// Turkish typography, and responsive mobile layout before Faz 1 gameplay modules attach.

import * as THREE from 'three';
import './hud/styles.css';
import { AIRCRAFT_CATALOG, COLORS } from './config.js';
import { createSkyAndOcean } from './world/skyAndOcean.js';
import { createProceduralEarlyJet, createProceduralPropFighter } from './core/assets.js';
import { progression } from './core/progression.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 860;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Renderer setup capped for solid 60 FPS across laptops & phones
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isMobile,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.0 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x7c4347, 0.00075);

const camera = new THREE.PerspectiveCamera(
  54,
  window.innerWidth / window.innerHeight,
  0.5,
  2400
);
camera.position.set(11, 8.5, 14);

const skyAndOcean = createSkyAndOcean(scene);

// Showcase aircraft holder
const showcaseGroup = new THREE.Group();
showcaseGroup.position.set(0, 7.2, 0);
scene.add(showcaseGroup);

const aircraftModels = {
  sahin_mk4: createProceduralPropFighter(),
  yildirim_f52: createProceduralEarlyJet(),
};
let previewAircraftId = progression.getSelectedAircraft().id;
let activeMesh = aircraftModels[previewAircraftId];
showcaseGroup.add(activeMesh);

function setPreviewAircraft(id) {
  if (!aircraftModels[id] || id === previewAircraftId) return;
  showcaseGroup.remove(activeMesh);
  previewAircraftId = id;
  activeMesh = aircraftModels[id];
  showcaseGroup.add(activeMesh);
  renderOverlay();
}

// Drag-to-orbit camera around the aircraft (War Thunder Hangar preview feel)
let orbitYaw = 0.65;
let orbitPitch = 0.24;
let isDragging = false;
let lastX = 0;
let lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  isDragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!isDragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  orbitYaw -= dx * 0.007;
  orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.005, 0.05, 0.68);
});

window.addEventListener('pointerup', () => {
  isDragging = false;
});

function renderOverlay() {
  const snap = progression.getSnapshot();
  const craft = AIRCRAFT_CATALOG[previewAircraftId];
  const radarNodes = snap.nodes.filter((n) => n.category === 'radar' || n.category === 'aircraft');

  uiRoot.innerHTML = `
    <header class="top-bar">
      <div class="panel brand-card">
        <img class="brand-emblem" src="./images/squadron-emblem.jpg" alt="Eyes On Radar Filo Arması" />
        <div>
          <div class="brand-title">EYES ON RADAR</div>
          <div class="brand-sub">FAZ 0 · SUNSET VINTAGE &amp; RP İSKELETİ · v0.1</div>
        </div>
      </div>

      <div class="status-pills">
        <div class="pill">SERBEST RP: <strong>${snap.freeRp} RP</strong></div>
        <div class="pill pill--green">TOPLAM RP: <strong>${snap.totalRpEarned} RP</strong></div>
        <button class="btn" id="btn-test-rp" type="button">+120 RP Test Görevi</button>
      </div>
    </header>

    <section class="bottom-dock">
      <div class="panel aircraft-card">
        <div class="section-label">UÇAK VİTRİNİ (SÜRÜKLEYEREK 360° İNCELE)</div>
        <div class="aircraft-name">${craft.name}</div>
        <div class="aircraft-era">${craft.era}</div>
        <p class="aircraft-desc">${craft.description}</p>
        <div class="btn-row">
          <button class="btn ${previewAircraftId === 'sahin_mk4' ? 'btn--active' : ''}" data-craft="sahin_mk4" type="button">
            1940'lar · Şahin Mk.IV
          </button>
          <button class="btn ${previewAircraftId === 'yildirim_f52' ? 'btn--active' : ''}" data-craft="yildirim_f52" type="button">
            1950'ler · Yıldırım F-52
          </button>
        </div>
        <div class="asset-thumb-row" title="AI Görsel Ailesi (public/images)">
          <img class="asset-thumb" src="./images/share-card.jpg" alt="Share Card" />
          <img class="asset-thumb" src="./images/hangar-poster.jpg" alt="Hangar Poster" />
          <img class="asset-thumb" src="./images/radar-operator.jpg" alt="Radar Operatörü" />
          <img class="asset-thumb" src="./images/squadron-emblem.jpg" alt="Filo Arması" />
          <img class="asset-thumb" src="./images/victory-medal.jpg" alt="Zafer Madalyası" />
        </div>
      </div>

      <div class="panel rp-strip">
        <div class="rp-header">
          <div>
            <div class="section-label">WAR THUNDER TARZI ARAŞTIRMA AĞACI (RP)</div>
            <div style="font-size:0.8rem; color:rgba(236,231,213,0.8)">
              Araştırmak istediğin modüle tıkla — görev RP'leri seçili karta akar.
            </div>
          </div>
          <button class="btn" id="btn-reset-rp" type="button">Sıfırla</button>
        </div>

        <div class="rp-grid">
          ${radarNodes
            .map((node) => {
              const pct = Math.round((node.currentRp / node.rpCost) * 100);
              const cls = node.unlocked
                ? 'rp-card rp-card--done'
                : node.isActive
                  ? 'rp-card rp-card--active'
                  : node.canResearch
                    ? 'rp-card'
                    : 'rp-card rp-card--locked';
              const tag = node.unlocked
                ? 'AÇILDI'
                : node.isActive
                  ? 'ARAŞTIRILIYOR'
                  : node.canResearch
                    ? 'SEÇ'
                    : 'KİLİTLİ';
              return `
                <button class="${cls}" data-research="${node.id}" type="button">
                  <div class="rp-card-top">
                    <span>${node.shortCode}</span>
                    <span>${tag}</span>
                  </div>
                  <div class="rp-card-title">${node.name}</div>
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
    </section>
  `;

  uiRoot.querySelectorAll('[data-craft]').forEach((btn) => {
    btn.addEventListener('click', () => setPreviewAircraft(btn.dataset.craft));
  });

  uiRoot.querySelectorAll('[data-research]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.research;
      if (progression.state.freeRp > 0 && progression.canResearch(id)) {
        progression.investFreeRp(id);
      } else {
        progression.setActiveResearch(id);
      }
      renderOverlay();
    });
  });

  uiRoot.querySelector('#btn-test-rp')?.addEventListener('click', () => {
    progression.applyMissionRp(120, true);
    renderOverlay();
  });

  uiRoot.querySelector('#btn-reset-rp')?.addEventListener('click', () => {
    progression.reset();
    renderOverlay();
  });
}

renderOverlay();

// Resize handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main loop (clamped dt protects against tab-switch jumps)
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (!isDragging && !prefersReducedMotion) {
    orbitYaw += dt * 0.22;
  }

  // Gentle banking & flight hover motion
  if (!prefersReducedMotion) {
    showcaseGroup.position.y = 7.2 + Math.sin(elapsed * 1.6) * 0.45;
    showcaseGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.14;
    showcaseGroup.rotation.x = Math.cos(elapsed * 1.1) * 0.05;
  }

  // Spin propeller or pulse jet afterburner
  if (activeMesh.userData.propeller) {
    activeMesh.userData.propeller.rotation.z += dt * 26;
  }
  if (activeMesh.userData.afterburner) {
    const pulse = 0.85 + Math.sin(elapsed * 32) * 0.18;
    activeMesh.userData.afterburner.scale.set(1, pulse, 1);
  }

  // Orbit camera position
  const dist = 14.5;
  camera.position.set(
    Math.sin(orbitYaw) * Math.cos(orbitPitch) * dist,
    showcaseGroup.position.y + Math.sin(orbitPitch) * dist,
    Math.cos(orbitYaw) * Math.cos(orbitPitch) * dist
  );
  camera.lookAt(showcaseGroup.position);

  skyAndOcean.update(dt, elapsed, camera.position);
  renderer.render(scene, camera);
}

animate();
