// Eyes On Radar — Main Entry Point & 5-Stage Game State Machine:
// HANGAR -> RADAR_ROOM -> GTA_TRANSITION -> PLAYING (NAVAL_STRIKE / AIR_INTERCEPT) -> DEBRIEF.

import * as THREE from 'three';
import './hud/styles.css';
import { GAME_STATES } from './config.js';
import { eventBus } from './core/eventBus.js';
import { progression } from './core/progression.js';
import { InputManager } from './core/input.js';
import { createSkyAndOcean } from './world/skyAndOcean.js';
import { createArchipelago } from './world/islands.js';
import { createHangarScene } from './hangar/hangarScene.js';
import { RadarSystem } from './radar/radarSystem.js';
import { PlayerAircraft } from './flight/aircraft.js';
import { CameraRig } from './flight/cameraRig.js';
import { ExplosionManager } from './vfx/explosions.js';
import { NavalTargetManager } from './mission/navalTargets.js';
import { AirTargetManager } from './mission/airTargets.js';
import { WingmenManager } from './mission/wingmen.js';
import { WeaponsSystem } from './mission/weapons.js';
import { MissionManager } from './mission/missionManager.js';
import { SoundEngine } from './audio/soundEngine.js';
import { CombatHud } from './hud/hud.js';
import {
  pulseGtaFlash,
  renderDebriefScreen,
  renderGtaTransitionOverlay,
  renderHangarScreen,
  renderPauseOverlay,
  renderRadarRoomScreen,
} from './hud/screens.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
const isMobileDevice =
  window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 860;

// --- WebGL Renderer & Scene ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isMobileDevice,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.0 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9a5d5b, 0.00052);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.5,
  2600
);

// --- Core Subsystems ---
const skyAndOcean = createSkyAndOcean(scene);
createArchipelago(scene);
const hangar = createHangarScene(scene);
const radarSystem = new RadarSystem();
const input = new InputManager();
input.bindCanvasPointer(canvas);

const sound = new SoundEngine();
const explosions = new ExplosionManager(scene);
const playerAircraft = new PlayerAircraft(scene);
const cameraRig = new CameraRig(camera);
const wingmen = new WingmenManager(scene);
const navalTargets = new NavalTargetManager(scene, explosions);
const airTargets = new AirTargetManager(scene, explosions);
const weapons = new WeaponsSystem(scene, explosions);

const missionManager = new MissionManager({
  aircraft: playerAircraft,
  wingmen,
  navalTargets,
  airTargets,
  weapons,
  explosions,
});

const hud = new CombatHud(uiRoot, {
  onPause: () => enterPause(),
  onToggleMute: () => {
    sound.unlock();
    return sound.toggleMute();
  },
});

// --- Application State ---
let gameState = GAME_STATES.HANGAR;
let rpModalOpen = false;
let lowGraphics = false;

// --- Event Bus Wiring (Audio + Shake + HUD Feedback) ---
eventBus.on('weapon:bombDropped', () => {
  sound.playBombDrop();
  cameraRig.addShake(0.18);
});
eventBus.on('weapon:gunFired', () => {
  sound.playGunShot();
});
eventBus.on('weapon:hit', ({ isBomb }) => {
  sound.playHitMarker();
  hud.triggerHitmarker();
  if (isBomb) {
    sound.playExplosion(true);
    cameraRig.addShake(0.5);
  }
});
eventBus.on('target:destroyed', () => {
  sound.playExplosion(true);
  cameraRig.addShake(0.65);
});
eventBus.on('player:damaged', () => {
  sound.playExplosion(false);
  cameraRig.addShake(0.55);
});
eventBus.on('vfx:waterSplash', ({ position }) => {
  explosions.spawnWaterSplash(position);
});
eventBus.on('radio:say', ({ text }) => {
  sound.playRadioSquelch();
  hud.showRadioMessage(text);
});

// --- Hangar Interactive Orbit & 3D Command Tent Raycaster ---
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let isDraggingHangar = false;
let dragMoved = false;
let dragStartX = 0;
let dragStartY = 0;

function updatePointerNdc(e) {
  pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (gameState !== GAME_STATES.HANGAR || rpModalOpen) return;
  isDraggingHangar = true;
  dragMoved = false;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (gameState !== GAME_STATES.HANGAR || rpModalOpen) {
    canvas.style.cursor = 'default';
    return;
  }

  if (isDraggingHangar) {
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (Math.hypot(dx, dy) > 4) dragMoved = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    cameraRig.orbitHangar(dx, dy);
    return;
  }

  // Hover highlight on 3D Radar Tent
  updatePointerNdc(e);
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(hangar.tentHitbox, false);
  const hoveringTent = hits.length > 0;
  hangar.setTentHover(hoveringTent);
  canvas.style.cursor = hoveringTent ? 'pointer' : 'grab';
});

window.addEventListener('pointerup', (e) => {
  if (!isDraggingHangar) return;
  isDraggingHangar = false;
  if (gameState !== GAME_STATES.HANGAR || rpModalOpen || dragMoved) return;

  // Click on 3D Radar Command Tent -> Enter Radar Room!
  updatePointerNdc(e);
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(hangar.tentHitbox, false);
  if (hits.length > 0) {
    sound.playRadarPing();
    enterRadarRoom();
  }
});

// --- State Transitions ---
const sharedUiHandlers = {
  isMuted: () => sound.muted,
  onToggleMute: () => {
    sound.unlock();
    sound.toggleMute();
    refreshCurrentScreen();
  },
  onToggleRpModal: (open) => {
    sound.unlock();
    rpModalOpen = open;
    refreshCurrentScreen();
  },
  onProgressionChanged: () => {
    hangar.setAircraft(progression.getSelectedAircraft().id);
    refreshCurrentScreen();
  },
  onSelectAircraft: (id) => {
    sound.unlock();
    progression.selectAircraft(id);
    hangar.setAircraft(id);
    refreshCurrentScreen();
  },
  onEnterRadar: () => {
    sound.unlock();
    sound.playRadarPing();
    enterRadarRoom();
  },
  onBackToHangar: () => {
    sound.unlock();
    enterHangar();
  },
  onToggleRadarPower: () => {
    sound.unlock();
    const isOn = radarSystem.togglePower();
    if (isOn) sound.playRadarPing();
    refreshCurrentScreen();
  },
  onSelectContact: () => {
    sound.unlock();
    sound.playRadarPing();
    refreshCurrentScreen();
  },
  onLaunchMission: (contact) => {
    sound.unlock();
    startGtaMissionLaunch(contact);
  },
};

function refreshCurrentScreen() {
  if (gameState === GAME_STATES.HANGAR) {
    renderHangarScreen(uiRoot, sharedUiHandlers, { rpModalOpen });
  } else if (gameState === GAME_STATES.RADAR_ROOM) {
    renderRadarRoomScreen(uiRoot, radarSystem, sharedUiHandlers, { rpModalOpen });
  }
}

function enterHangar() {
  gameState = GAME_STATES.HANGAR;
  rpModalOpen = false;
  input.setEnabled(false);
  sound.setEngineActive(false);
  missionManager.abort();
  hangar.setAircraft(progression.getSelectedAircraft().id);
  hangar.setVisible(true);
  cameraRig.setMode('HANGAR_ORBIT');
  renderHangarScreen(uiRoot, sharedUiHandlers, { rpModalOpen });
}

function enterRadarRoom() {
  gameState = GAME_STATES.RADAR_ROOM;
  rpModalOpen = false;
  input.setEnabled(false);
  sound.setEngineActive(false);
  hangar.setVisible(true);
  cameraRig.setMode('RADAR_VIEW');

  // Auto-select first detected contact if none selected so 1-click launch feels immediate
  if (radarSystem.poweredOn && !radarSystem.getSelectedContact()) {
    const first = radarSystem.getVisibleContacts()[0];
    if (first) radarSystem.selectedContactId = first.id;
  }

  renderRadarRoomScreen(uiRoot, radarSystem, sharedUiHandlers, { rpModalOpen });
}

function startGtaMissionLaunch(contact) {
  gameState = GAME_STATES.GTA_TRANSITION;
  rpModalOpen = false;
  input.setEnabled(false);
  hangar.setVisible(false);

  // Spawn aircraft, wingmen, and target fleet in the live 3D world BEFORE camera dives in!
  missionManager.prepareMission(contact, (summary) => enterDebrief(summary));
  renderGtaTransitionOverlay(uiRoot, contact);

  cameraRig.startGtaTransition({
    targetAircraft: playerAircraft,
    onBeat: (beatIdx) => {
      sound.playGtaBeat(beatIdx);
      pulseGtaFlash(uiRoot);
    },
    onComplete: () => {
      enterCombat();
    },
  });
}

function enterCombat() {
  gameState = GAME_STATES.PLAYING;
  const mobileEl = hud.mount(missionManager.missionType, sound.muted);
  input.bindMobileControls(mobileEl);
  input.setEnabled(true);

  const isJet = progression.getSelectedAircraft().type === 'jet';
  sound.setEngineActive(true, isJet);
  missionManager.activateCombat();
}

function enterPause() {
  if (gameState !== GAME_STATES.PLAYING) return;
  gameState = GAME_STATES.PAUSED;
  input.setEnabled(false);
  sound.setEngineActive(false);

  const showPause = () => {
    renderPauseOverlay(
      uiRoot,
      {
        invertY: input.invertY,
        lowGraphics,
        forceTouch: hud.forceMobileControls,
      },
      {
        onResume: () => {
          uiRoot.querySelector('#pause-modal')?.remove();
          gameState = GAME_STATES.PLAYING;
          input.setEnabled(true);
          sound.setEngineActive(true, progression.getSelectedAircraft().type === 'jet');
        },
        onToggleInvertY: () => {
          input.invertY = !input.invertY;
          showPause();
        },
        onToggleLowGfx: () => {
          lowGraphics = !lowGraphics;
          cameraRig.lowGraphics = lowGraphics;
          renderer.setPixelRatio(lowGraphics ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5));
          showPause();
        },
        onToggleForceTouch: () => {
          hud.forceMobileControls = !hud.forceMobileControls;
          const mc = uiRoot.querySelector('#mobile-controls');
          if (mc) mc.classList.toggle('is-visible', hud.forceMobileControls || isMobileDevice);
          showPause();
        },
        onAbortToHangar: () => enterHangar(),
      }
    );
  };
  showPause();
}

function enterDebrief(summary) {
  gameState = GAME_STATES.DEBRIEF;
  input.setEnabled(false);
  sound.setEngineActive(false);
  cameraRig.setMode('VICTORY_ORBIT');

  renderDebriefScreen(uiRoot, summary, {
    onGoRadar: () => {
      missionManager.abort();
      enterRadarRoom();
    },
    onGoHangar: () => {
      enterHangar();
    },
  });
}

// --- 3D Projected Floating Tag for the Hangar Radar Tent ---
const tentProjVec = new THREE.Vector3();
function updateHangarTentTag() {
  const tag = uiRoot.querySelector('#tent-3d-tag');
  if (!tag) return;
  if (rpModalOpen) {
    tag.style.display = 'none';
    return;
  }

  hangar.getTentWorldPosition(tentProjVec);
  tentProjVec.project(camera);
  if (tentProjVec.z > 1) {
    tag.style.display = 'none';
    return;
  }
  const sx = Math.max(96, Math.min(window.innerWidth - 96, (tentProjVec.x * 0.5 + 0.5) * window.innerWidth));
  const sy = Math.max(82, Math.min(window.innerHeight - 130, (-tentProjVec.y * 0.5 + 0.5) * window.innerHeight));
  tag.style.display = 'inline-flex';
  tag.style.left = `${sx.toFixed(1)}px`;
  tag.style.top = `${sy.toFixed(1)}px`;
}

// --- Resize Handler ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Boot directly into the live 3D War Thunder Hangar! ---
enterHangar();

// --- Main Loop (clamped dt protects against tab-switch jumps) ---
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  const radarBonuses = progression.getRadarBonuses();
  hangar.update(dt, elapsed, radarBonuses.sweepMult);

  if (gameState === GAME_STATES.HANGAR) {
    cameraRig.update(dt, elapsed, { aircraft: null, isDraggingHangar });
    updateHangarTentTag();
  } else if (gameState === GAME_STATES.RADAR_ROOM) {
    radarSystem.update(dt);
    cameraRig.update(dt, elapsed, { aircraft: null, isDraggingHangar: false });
  } else if (gameState === GAME_STATES.GTA_TRANSITION) {
    // Let formation & targets cruise smoothly during the 3-beat dive
    playerAircraft.update(dt * 0.25, elapsed, {});
    wingmen.update(dt * 0.25, elapsed, playerAircraft, missionManager.getActiveTargets());
    cameraRig.update(dt, elapsed, { aircraft: playerAircraft, isDraggingHangar: false });
  } else if (gameState === GAME_STATES.PLAYING) {
    if (input.consumePause()) {
      enterPause();
    } else {
      const frameInput = input.getState(missionManager.missionType);
      missionManager.update(dt, elapsed, frameInput);
      explosions.update(dt);

      const isJet = progression.getSelectedAircraft().type === 'jet';
      const speedSpan = Math.max(1, playerAircraft.stats.boostSpeed - playerAircraft.stats.minSpeed);
      const speedNorm = THREE.MathUtils.clamp(
        (playerAircraft.speed - playerAircraft.stats.minSpeed) / speedSpan,
        0,
        1
      );
      sound.updateEnginePitch(speedNorm, isJet);

      if (missionManager.finishing && missionManager.finishVictory) {
        cameraRig.setMode('VICTORY_ORBIT');
      }
      cameraRig.update(dt, elapsed, { aircraft: playerAircraft, isDraggingHangar: false });
      hud.update(dt, {
        aircraft: playerAircraft,
        camera,
        missionManager,
        weapons,
      });
    }
  } else if (gameState === GAME_STATES.DEBRIEF) {
    explosions.update(dt);
    cameraRig.update(dt, elapsed, { aircraft: playerAircraft, isDraggingHangar: false });
  }

  skyAndOcean.update(dt, elapsed, camera.position);
  renderer.render(scene, camera);
}

animate();
