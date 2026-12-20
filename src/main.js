// Eyes On Radar — Main Entry Point & 5-Stage War Thunder Game State Machine:
// Alpine Lobby Hangar -> Command Tent Wooden Map -> GTA V Transition -> Mainland Air/Naval Battles -> Debrief.

import * as THREE from 'three';
import './hud/styles.css';
import { GAME_STATES } from './config.js';
import { eventBus } from './core/eventBus.js';
import { progression } from './core/progression.js';
import { preloadAllModels } from './core/assets.js';
import { InputManager } from './core/input.js';
import { createSkyAndOcean } from './world/skyAndOcean.js';
import { WeatherEffects } from './world/WeatherEffects.js';
import { MapGenerator, preloadAllTheaterHeightmaps, THEATERS } from './world/MapGenerator.js';
import { createLobbyScene } from './lobby/LobbyScene.js';
import { renderLobbyScreen } from './lobby/LobbyUI.js';
import { createTentMapScene } from './tent/tentMapScene.js';
import { RadarSystem } from './radar/radarSystem.js';
import { PlayerAircraft } from './flight/aircraft.js';
import { CameraRig } from './flight/cameraRig.js';
import { ExplosionManager } from './vfx/explosions.js';
import { FlightTrailsManager } from './vfx/trails.js';
import { PsxRenderPipeline } from './vfx/psxPipeline.js';
import { NavalTargetManager } from './mission/navalTargets.js';
import { AirTargetManager } from './mission/airTargets.js';
import { GroundTargetManager } from './missions/GroundTargetManager.js';
import { AlliedSquadronManager } from './mission/alliedSquadron.js';
import { WeaponsSystem } from './mission/weapons.js';
import { MissionManager } from './missions/MissionManager.js';
import { resolveAssignedAircraft, setFreeAircraftMode } from './missions/MissionCatalog.js';
import { SoundEngine } from './audio/soundEngine.js';
import { CombatHud } from './hud/hud.js';
import {
  pulseGtaFlash,
  renderDebriefScreen,
  renderGtaTransitionOverlay,
  renderPauseOverlay,
  renderRadarRoomScreen,
} from './hud/screens.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
const isMobileDevice =
  window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 860;

// --- WebGL Renderer & PS1 Pipeline ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const _sunNdc = new THREE.Vector3();
const _camFwd = new THREE.Vector3();

const psxPipeline = new PsxRenderPipeline(renderer);

const scene = new THREE.Scene();
const hangarFog = new THREE.FogExp2(0xcfa88d, 0.00105);
const combatFog = new THREE.FogExp2(0xc97b5d, 0.00058);
scene.fog = hangarFog;

const camera = new THREE.PerspectiveCamera(
  46,
  window.innerWidth / window.innerHeight,
  0.8,
  18000
);

// --- Core Subsystems ---
const skyAndOcean = createSkyAndOcean(scene, renderer);
const weatherEffects = new WeatherEffects(scene);
const mapGenerator = new MapGenerator(scene, renderer);
const radarSystem = new RadarSystem();
const sound = new SoundEngine();
const lobby = createLobbyScene(scene, {
  skyAndOcean,
  psxPipeline,
  radarCanvas: radarSystem.canvas,
  sound,
});
const tentMap = createTentMapScene(scene, radarSystem.canvas);

const input = new InputManager();
input.bindCanvasPointer(canvas);
const explosions = new ExplosionManager(scene);
const trails = new FlightTrailsManager(scene, explosions);
const playerAircraft = new PlayerAircraft(scene);
const cameraRig = new CameraRig(camera);
const alliedSquadron = new AlliedSquadronManager(scene);
const navalTargets = new NavalTargetManager(scene, explosions);
const airTargets = new AirTargetManager(scene, explosions);
const groundTargets = new GroundTargetManager(scene, explosions);
const weapons = new WeaponsSystem(scene, explosions);

const missionManager = new MissionManager({
  aircraft: playerAircraft,
  mapGenerator,
  alliedSquadron,
  navalTargets,
  airTargets,
  groundTargets,
  weapons,
  explosions,
});

function cycleCameraAndNotify() {
  const nextView = cameraRig.cycleFlightView(playerAircraft);
  sound.playUiClick();
  const title =
    nextView === 'COCKPIT'
      ? '3D COCKPIT VIEW'
      : nextView === 'BOMB_SIGHT'
        ? 'OPTICAL BOMBSIGHT'
        : 'CHASE VIEW';
  const subtitle =
    nextView === 'COCKPIT'
      ? playerAircraft.roleClass === 'bomber' || playerAircraft.roleClass === 'patrol'
        ? 'PRESS [V] FOR BOMBSIGHT'
        : '1940s FLIGHT DECK · [C] FREE LOOK'
      : nextView === 'BOMB_SIGHT'
        ? 'NORDEN / LOTFE DOWNWARD OPTIC'
        : '3RD PERSON FLIGHT';
  hud.showEventBanner({ title, subtitle });
}

const hud = new CombatHud(uiRoot, {
  onPause: () => enterPause(),
  onCycleCamera: () => cycleCameraAndNotify(),
  onToggleMute: () => {
    sound.unlock();
    return sound.toggleMute();
  },
});

// --- Application State ---
let gameState = GAME_STATES.HANGAR;
let lobbyTab = 'HANGAR';
let weather = 'sunny';
let questsOpen = false;
let mobilePanelOpen = !isMobileDevice;
let isScrambling = false;
let rpModalOpen = false;
let rpModalTab = 'mods';
let loadingAircraftName = null;
let lowGraphics = false;
let lastGearDown = true;
let lastFlapsDown = false;

lobby.setCallbacks({
  onHeroMetrics: (span, length, height) => {
    cameraRig.setHangarCraftMetrics(span, length, height);
  },
  onLoadingChange: (isLoading, name) => {
    loadingAircraftName = isLoading ? name : null;
    const pill = uiRoot.querySelector('#lobby-loading-pill');
    const txt = uiRoot.querySelector('#lobby-loading-text');
    if (pill && txt) {
      pill.classList.toggle('is-visible', Boolean(isLoading));
      txt.textContent = isLoading ? `LOADING ${String(name || 'AIRCRAFT').toUpperCase()}...` : '';
    }
  },
});

function applyLobbyFogForWeather(w) {
  if (w === 'rainy') {
    hangarFog.color.setHex(0x3d5166);
    hangarFog.density = 0.0046;
  } else if (w === 'foggy') {
    hangarFog.color.setHex(0xa6b8b0);
    hangarFog.density = 0.0066;
  } else if (w === 'snowy') {
    hangarFog.color.setHex(0xc4d4e2);
    hangarFog.density = 0.0039;
  } else {
    hangarFog.color.setHex(0xd87e52);
    hangarFog.density = 0.0029;
  }
}

const WEATHER_ORDER = ['sunny', 'rainy', 'foggy', 'snowy'];
const WEATHER_LABELS = {
  sunny: 'SUNNY GOD RAYS',
  rainy: 'STORM & HEAVY RAIN',
  foggy: 'DENSE FOG / DRY HAZE',
  snowy: 'BLIZZARD SNOW',
};

function applyLobbyWeather(w) {
  lobby.setWeather(w);
  applyLobbyFogForWeather(w);
  weatherEffects.setWeather(w, 'hangar');
  psxPipeline.setWeatherPreset(w);
  sound.setWeatherAmbience(w, 'hangar');
}

function applyCombatWeather(w, theaterId) {
  skyAndOcean.setAtmosphere('combat', theaterId, w);
  const cfg = skyAndOcean.getCurrentFogConfig();
  combatFog.color.setHex(cfg.color);
  combatFog.density = cfg.density;
  mapGenerator.setWeather(w, cfg);
  weatherEffects.setWeather(w, 'combat', theaterId);
  psxPipeline.setWeatherPreset(w);
  sound.setWeatherAmbience(w, 'combat');
}

// --- Event Bus Wiring ---
window.addEventListener('pointerdown', () => sound.unlock(), { once: true, passive: true });
window.addEventListener('keydown', () => sound.unlock(), { once: true, passive: true });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && rpModalOpen) {
    rpModalOpen = false;
    refreshCurrentScreen();
  }
});

eventBus.on('weapon:bombDropped', () => {
  sound.playBombDrop();
  cameraRig.addShake(0.18);
});
// Historical sortie lock: in combat the assigned mission aircraft (or active Test Flight override) drives audio
function sortieAircraftId() {
  if (missionManager.sortieAircraftId) return missionManager.sortieAircraftId;
  const hangarId = progression.getInspectedAircraft().id;
  return missionManager.contact ? resolveAssignedAircraft(missionManager.contact, hangarId) : hangarId;
}

eventBus.on('weapon:gunFired', () => {
  sound.playGunShot(sortieAircraftId());
});
eventBus.on('weapon:hit', ({ isBomb, target, killed }) => {
  sound.playHitMarker();
  hud.triggerHitmarker(Boolean(killed));
  if (target) {
    hud.showHitCam({ target, isBomb });
  }
  if (isBomb) {
    const dist =
      target && playerAircraft.root.visible
        ? playerAircraft.root.position.distanceTo(target.position)
        : 120;
    sound.playExplosion(dist, true);
    cameraRig.addShake(0.5);
  }
});
eventBus.on('target:destroyed', ({ target } = {}) => {
  const dist =
    target && playerAircraft.root.visible
      ? playerAircraft.root.position.distanceTo(target.position)
      : 150;
  sound.playExplosion(dist, true);
  hud.triggerHitmarker(true);
  cameraRig.addShake(0.65);
  progression.recordTargetDestroyed();
});
eventBus.on('hud:banner', (payload) => {
  hud.showEventBanner(payload);
});
eventBus.on('weather:thunder', ({ delayMs = 350 } = {}) => {
  setTimeout(() => {
    if (weather === 'rainy' && (gameState === GAME_STATES.HANGAR || gameState === GAME_STATES.PLAYING)) {
      sound.playThunder();
    }
  }, delayMs);
});
eventBus.on('enemy:gunFired', ({ distance = 400, isBomber = false } = {}) => {
  sound.playEnemyGunFire(distance, isBomber);
});
eventBus.on('player:damaged', ({ amount = 15 } = {}) => {
  sound.playAirframeHit();
  sound.playExplosion(120, false);
  cameraRig.addShake(0.55);
  hud.triggerDamageSmudge(amount);
});
eventBus.on('player:crashed', ({ position }) => {
  sound.stopAllLoops();
  sound.playExplosion(0, true);
  cameraRig.addShake(0.85);
  cameraRig.startCrashOrbit(position);
});
eventBus.on('vfx:waterSplash', ({ position }) => {
  explosions.spawnWaterSplash(position);
});
eventBus.on('vfx:touchdown', ({ position }) => {
  sound.playTouchdown();
  explosions.spawnSmokePuff(position.clone().add(new THREE.Vector3(0, 0.5, 0)), {
    onFire: false,
    color: 0xd6cfc2,
    scale: 0.9,
  });
});
const _flakLocal = new THREE.Vector3();
eventBus.on('vfx:flakBurst', ({ position }) => {
  if (gameState !== GAME_STATES.PLAYING || !playerAircraft.root.visible) return;
  const dist = playerAircraft.root.position.distanceTo(position);
  sound.playFlak(dist);
  if (dist < 220) {
    const intensity = Math.max(0.08, (1 - dist / 220) * 0.28);
    _flakLocal.copy(position).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());
    const len2d = Math.hypot(_flakLocal.x, _flakLocal.y) || 1;
    cameraRig.addDirectionalShake(intensity, -_flakLocal.x / len2d, -_flakLocal.y / len2d);
  }
});

// --- Raycaster & Orbit/Map Interaction ---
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
  if (gameState === GAME_STATES.HANGAR && !rpModalOpen) {
    isDraggingHangar = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    return;
  }

  if (gameState === GAME_STATES.RADAR_ROOM && !rpModalOpen) {
    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, camera);
    if (tentMap.switchHitbox) {
      const swHits = raycaster.intersectObject(tentMap.switchHitbox, false);
      if (swHits.length > 0) {
        sharedUiHandlers.onToggleRadarPower();
        return;
      }
    }
    const hits = raycaster.intersectObject(tentMap.mapPlane, false);
    if (hits.length > 0 && hits[0].uv) {
      const clicked = radarSystem.hitTestUV(hits[0].uv.x, hits[0].uv.y);
      if (clicked) {
        radarSystem.selectContact(clicked.id);
        sound.playRadarPing();
        refreshCurrentScreen();
      }
    }
  }
});

window.addEventListener('pointermove', (e) => {
  if (gameState === GAME_STATES.RADAR_ROOM && !rpModalOpen) {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    cameraRig.setTentParallax(nx, ny);

    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, camera);
    const swHits = tentMap.switchHitbox
      ? raycaster.intersectObject(tentMap.switchHitbox, false)
      : [];
    const hits = raycaster.intersectObject(tentMap.mapPlane, false);
    const hoveringBlip =
      hits.length > 0 && hits[0].uv && radarSystem.hitTestUV(hits[0].uv.x, hits[0].uv.y);
    canvas.style.cursor = swHits.length > 0 || hoveringBlip ? 'pointer' : 'default';
    return;
  }

  if (gameState === GAME_STATES.HANGAR && !rpModalOpen && !isScrambling) {
    if (lobbyTab === 'RADAR_OPS') {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      cameraRig.setTentParallax(nx, ny);
    }

    if (isDraggingHangar && (lobbyTab === 'HANGAR' || lobbyTab === 'CUSTOMIZE')) {
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 4) dragMoved = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      cameraRig.orbitHangar(dx, dy);
      return;
    }

    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(lobby.tentHitbox, false);
    const hoveringTent = hits.length > 0;
    lobby.setTentHover(hoveringTent);
    canvas.style.cursor = hoveringTent
      ? 'pointer'
      : lobbyTab === 'RADAR_OPS'
        ? 'default'
        : 'grab';
    return;
  }

  canvas.style.cursor = gameState === GAME_STATES.PLAYING ? 'crosshair' : 'default';
});

window.addEventListener('pointerup', (e) => {
  if (!isDraggingHangar) return;
  isDraggingHangar = false;
  if (gameState !== GAME_STATES.HANGAR || rpModalOpen || dragMoved || isScrambling) return;

  updatePointerNdc(e);
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(lobby.tentHitbox, false);
  if (hits.length > 0) {
    sound.playRadarPing();
    enterRadarRoom();
  }
});

let lastPinchDist = 0;
canvas.addEventListener(
  'touchstart',
  (e) => {
    if (gameState === GAME_STATES.HANGAR && e.touches.length === 2) {
      lastPinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  },
  { passive: true }
);
canvas.addEventListener(
  'touchmove',
  (e) => {
    if (gameState === GAME_STATES.HANGAR && !rpModalOpen && e.touches.length === 2) {
      e.preventDefault();
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (lastPinchDist > 0) {
        cameraRig.zoomHangar((lastPinchDist - d) * 3.5);
      }
      lastPinchDist = d;
    }
  },
  { passive: false }
);

canvas.addEventListener(
  'wheel',
  (e) => {
    if (gameState === GAME_STATES.HANGAR && !rpModalOpen && !isScrambling) {
      e.preventDefault();
      cameraRig.zoomHangar(e.deltaY);
    }
  },
  { passive: false }
);

// --- UI Handlers ---
const sharedUiHandlers = {
  isMuted: () => sound.muted,
  getLoadingAircraftName: () => loadingAircraftName,
  getMusicLevel: () => sound.getMusicLevel(),
  onCycleMusic: () => {
    sound.unlock();
    sound.cycleMusicLevel();
    refreshCurrentScreen();
  },
  getGraphicsLabel: () => psxPipeline.getModeLabel(),
  onCycleGraphics: () => {
    sound.unlock();
    psxPipeline.cycleMode();
    refreshCurrentScreen();
  },
  onToggleMute: () => {
    sound.unlock();
    sound.toggleMute();
    refreshCurrentScreen();
  },
  onSetLobbyTab: (tab) => {
    sound.unlock();
    if (tab === 'RADAR_OPS') {
      sound.playRadarPing();
      enterRadarRoom();
      return;
    }
    lobbyTab = tab;
    questsOpen = false;
    cameraRig.setLobbyTab(tab, lobby.getTentFocusPose());
    refreshCurrentScreen();
  },
  onSetWeather: (nextWeather) => {
    sound.unlock();
    weather = nextWeather;
    applyLobbyWeather(weather);
    refreshCurrentScreen();
  },
  onToggleQuests: () => {
    sound.unlock();
    questsOpen = !questsOpen;
    refreshCurrentScreen();
  },
  onToggleMobilePanel: () => {
    sound.unlock();
    mobilePanelOpen = !mobilePanelOpen;
    refreshCurrentScreen();
  },
  onCustomize: (partial) => {
    sound.unlock();
    const updated = progression.setCustomization(partial);
    lobby.applyCustomization(updated);
    refreshCurrentScreen();
  },
  onToggleRpModal: (open, tab = rpModalTab) => {
    sound.unlock();
    rpModalOpen = open;
    if (tab) rpModalTab = tab;
    refreshCurrentScreen();
  },
  onProgressionChanged: () => {
    const id = progression.getInspectedAircraft().id;
    lobby.setAircraft(id);
    sound.setLobbyIdle(id);
    refreshCurrentScreen();
  },
  onSelectAircraft: (id) => {
    sound.unlock();
    progression.selectAircraft(id);
    lobby.setAircraft(id);
    sound.setLobbyIdle(id);
    refreshCurrentScreen();
  },
  onInspectAircraft: (id) => {
    sound.unlock();
    progression.setInspectedAircraft(id);
    lobby.setAircraft(id);
    sound.setLobbyIdle(id);
    refreshCurrentScreen();
  },
  onTestFlight: (id) => {
    sound.unlock();
    progression.setInspectedAircraft(id);
    if (!radarSystem.poweredOn) {
      radarSystem.togglePower();
      tentMap.setPowerLed(true);
    }
    const contact = radarSystem.getSelectedContact() || radarSystem.getVisibleContacts()[0];
    if (!contact) return;
    missionManager.overrideAircraftId = id;
    startGtaMissionLaunch(contact);
  },
  onOpenFullRadarRoom: () => {
    sound.unlock();
    sound.playRadarPing();
    enterRadarRoom();
  },
  onBackToHangar: () => {
    sound.unlock();
    enterHangar();
sound.tryAutoplayMusic();
  },
  onToggleRadarPower: () => {
    sound.unlock();
    const isOn = radarSystem.togglePower();
    tentMap.setPowerLed(isOn);
    if (isOn) sound.playRadarPing();
    refreshCurrentScreen();
  },
  onSelectContact: () => {
    sound.unlock();
    sound.playRadarPing();
    refreshCurrentScreen();
  },
  onSetSortieMode: (isFree) => {
    sound.unlock();
    setFreeAircraftMode(isFree);
    refreshCurrentScreen();
  },
  onLaunchMission: (contact) => {
    sound.unlock();
    startGtaMissionLaunch(contact);
  },
  onScramble: () => {
    if (isScrambling) return;
    sound.unlock();
    if (!radarSystem.poweredOn) {
      radarSystem.togglePower();
      tentMap.setPowerLed(true);
    }
    let contact = radarSystem.getSelectedContact();
    if (!contact) {
      const hangarId = progression.getInspectedAircraft().id;
      const visible = radarSystem.getVisibleContacts();
      const first = visible.find((c) => c.aircraftPool?.includes(hangarId)) || visible[0];
      if (first) {
        radarSystem.selectContact(first.id);
        contact = first;
      }
    }
    if (!contact) return;

    isScrambling = true;
    questsOpen = false;
    rpModalOpen = false;
    sound.playGtaBeat(0);
    cameraRig.startLobbyScramble(() => {
      isScrambling = false;
      startGtaMissionLaunch(contact);
    });
  },
};

function refreshCurrentScreen() {
  if (gameState === GAME_STATES.HANGAR) {
    renderLobbyScreen(uiRoot, {
      lobbyTab,
      weather,
      questsOpen,
      mobilePanelOpen,
      rpModalOpen,
      rpTab: rpModalTab,
      radarSystem,
      handlers: sharedUiHandlers,
    });
  } else if (gameState === GAME_STATES.RADAR_ROOM) {
    renderRadarRoomScreen(uiRoot, radarSystem, sharedUiHandlers, {
      rpModalOpen,
      rpTab: rpModalTab,
    });
  }
}

function enterHangar() {
  gameState = GAME_STATES.HANGAR;
  lobbyTab = 'HANGAR';
  questsOpen = false;
  isScrambling = false;
  rpModalOpen = false;
  input.setEnabled(false);
  const activeCraftId = progression.getInspectedAircraft().id;
  sound.setLobbyIdle(activeCraftId);
  sound.setMusicContext('lobby');
  missionManager.abort();
  trails.clear();

  tentMap.setVisible(false);
  mapGenerator.setVisible(false);
  lobby.setVisible(true);
  weatherEffects.setVisible(true);
  applyLobbyWeather(weather);
  scene.fog = hangarFog;

  // Fallback cleanup so line 657 reuses single activeCraftId cleanly
  lobby.setAircraft(activeCraftId);
  cameraRig.resetFlightView(playerAircraft);
  cameraRig.setLobbyTab('HANGAR', lobby.getTentFocusPose());
  cameraRig.setMode('HANGAR_ORBIT');
  refreshCurrentScreen();
}

function enterRadarRoom() {
  gameState = GAME_STATES.RADAR_ROOM;
  rpModalOpen = false;
  rpModalTab = 'radar';
  input.setEnabled(false);
  sound.stopAllLoops();
  sound.setMusicContext('tent');

  scene.fog = null;
  lobby.setVisible(false);
  mapGenerator.setVisible(false);
  weatherEffects.setVisible(false);
  psxPipeline.setLightningFlash(0);
  skyAndOcean.setLightningFlash(0);
  tentMap.setVisible(true);
  tentMap.setPowerLed(radarSystem.poweredOn);
  cameraRig.setMode('RADAR_VIEW');

  if (radarSystem.poweredOn && !radarSystem.getSelectedContact()) {
    const first = radarSystem.getVisibleContacts()[0];
    if (first) radarSystem.selectContact(first.id);
  }
  radarSystem.renderChart();

  renderRadarRoomScreen(uiRoot, radarSystem, sharedUiHandlers, {
    rpModalOpen,
    rpTab: rpModalTab,
  });
}

async function startGtaMissionLaunch(contact) {
  gameState = GAME_STATES.GTA_TRANSITION;
  rpModalOpen = false;
  input.setEnabled(false);
  sound.setMusicContext('off');

  tentMap.setVisible(false);
  lobby.setVisible(false);
  mapGenerator.setVisible(true);

  const theaterId = contact.theaterId || 'PACIFIC_ATOLL';
  weatherEffects.setVisible(true);
  applyCombatWeather(weather, theaterId);
  scene.fog = combatFog;
  hud.setTheater(theaterId);
  trails.setTheater(theaterId);
  cameraRig.resetFlightView(playerAircraft);

  renderGtaTransitionOverlay(uiRoot, contact);
  trails.clear();
  await missionManager.prepareMission(contact, (summary) => enterDebrief(summary));
  applyCombatWeather(weather, theaterId);
  hud.setTheater(theaterId, true);

  if (contact.sirenOnStart) {
    sound.playAirRaidSiren();
  }

  cameraRig.startGtaTransition({
    targetAircraft: playerAircraft,
    runwayInfo: mapGenerator.getRunwayInfo(),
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

  lastGearDown = playerAircraft.gearDown;
  lastFlapsDown = playerAircraft.flapsDown;
  sound.setFlightMode(sortieAircraftId());
  sound.setWeatherAmbience(weather, 'combat');
  sound.setMusicContext('off');
  missionManager.activateCombat();
  hud.update(0, {
    aircraft: playerAircraft,
    camera,
    missionManager,
    weapons,
    inputManager: input,
    allies: alliedSquadron.allies,
    cameraView: cameraRig.flightView,
    freeLookActive: false,
  });
}

function enterPause() {
  if (gameState !== GAME_STATES.PLAYING) return;
  gameState = GAME_STATES.PAUSED;
  input.setEnabled(false);
  sound.playUiClick();
  sound.stopAllLoops();

  const showPause = () => {
    renderPauseOverlay(
      uiRoot,
      {
        invertY: input.invertY,
        graphicsLabel: psxPipeline.getModeLabel(),
        jitterEnabled: psxPipeline.jitterEnabled,
        forceTouch: hud.forceMobileControls,
      },
      {
        onResume: () => {
          uiRoot.querySelector('#pause-modal')?.remove();
          gameState = GAME_STATES.PLAYING;
          input.setEnabled(true);
          sound.setFlightMode(sortieAircraftId());
        },
        onRestartMission: () => {
          uiRoot.querySelector('#pause-modal')?.remove();
          const c = missionManager.contact;
          if (c) startGtaMissionLaunch(c);
          else enterHangar();
sound.tryAutoplayMusic();
        },
        onToggleInvertY: () => {
          input.invertY = !input.invertY;
          showPause();
        },
        onCycleGraphics: () => {
          psxPipeline.cycleMode();
          lowGraphics = psxPipeline.modeKey === 'ps1_450p';
          cameraRig.lowGraphics = lowGraphics;
          showPause();
        },
        onToggleJitter: () => {
          psxPipeline.setJitterEnabled(!psxPipeline.jitterEnabled);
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
  sound.stopAllLoops();
  sound.setMusicContext('off');
  cameraRig.setMode(summary.victory ? 'VICTORY_ORBIT' : 'CRASH_ORBIT');

  renderDebriefScreen(uiRoot, summary, {
    onRetryMission: () => {
      const c = missionManager.contact;
      if (c) startGtaMissionLaunch(c);
      else enterHangar();
sound.tryAutoplayMusic();
    },
    onGoRadar: () => {
      missionManager.abort();
      enterRadarRoom();
    },
    onGoHangar: () => {
      enterHangar();
sound.tryAutoplayMusic();
    },
  });
}

// --- 3D Projected Floating Tag for the Hangar Radar Tent (zero UI overlap) ---
const tentProjVec = new THREE.Vector3();
function rectsOverlap(a, b, pad = 14) {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}
function updateHangarTentTag() {
  const tag = uiRoot.querySelector('#tent-3d-tag');
  if (!tag) return;
  if (rpModalOpen || isScrambling) {
    tag.style.display = 'none';
    return;
  }

  lobby.getTentWorldPosition(tentProjVec);
  tentProjVec.project(camera);
  // Hide cleanly when behind camera or outside viewport instead of clamping onto edges over cards
  if (
    tentProjVec.z > 1 ||
    tentProjVec.z < -1 ||
    Math.abs(tentProjVec.x) > 0.96 ||
    Math.abs(tentProjVec.y) > 0.92
  ) {
    tag.style.display = 'none';
    return;
  }

  const sx = (tentProjVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-tentProjVec.y * 0.5 + 0.5) * window.innerHeight;
  const pw = tag.offsetWidth || 184;
  const ph = tag.offsetHeight || 34;
  const pillRect = {
    left: sx - pw * 0.5,
    right: sx + pw * 0.5,
    top: sy - ph * 0.5,
    bottom: sy + ph * 0.5,
  };

  const blockers = uiRoot.querySelectorAll(
    '.lobby-panel-wrap.is-left .lobby-card, .lobby-topbar, .lobby-bottom-bar'
  );
  for (const el of blockers) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && rectsOverlap(pillRect, r, 14)) {
      tag.style.display = 'none';
      return;
    }
  }

  tag.style.display = 'inline-flex';
  tag.style.left = `${sx.toFixed(1)}px`;
  tag.style.top = `${sy.toFixed(1)}px`;
}

// --- Resize Handler ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  psxPipeline.resize(window.innerWidth, window.innerHeight);
});

// --- Strict Lazy-Load ONLY active lobby aircraft & Enter Living Coastal Airbase ---
preloadAllModels(progression.getSelectedAircraft().id);
preloadAllTheaterHeightmaps((tid) => {
  radarSystem.invalidateTheaterCache(tid);
  hud.invalidateTheaterCache(tid);
});
enterHangar();
sound.tryAutoplayMusic();

// --- Main Loop ---
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  const radarBonuses = progression.getRadarBonuses();
  lobby.update(dt, elapsed, radarBonuses.sweepMult);

  if (gameState === GAME_STATES.HANGAR) {
    radarSystem.update(dt * 0.45);
    cameraRig.update(dt, elapsed, { aircraft: null, isDraggingHangar });
    updateHangarTentTag();
  } else if (gameState === GAME_STATES.RADAR_ROOM) {
    radarSystem.update(dt);
    tentMap.update(elapsed);
    cameraRig.update(dt, elapsed, { aircraft: null, isDraggingHangar: false });
  } else if (gameState === GAME_STATES.GTA_TRANSITION) {
    playerAircraft.update(dt * 0.25, elapsed, {});
    alliedSquadron.update(dt * 0.25, elapsed, missionManager.getActiveTargets());
    cameraRig.update(dt, elapsed, { aircraft: playerAircraft, isDraggingHangar: false });
  } else if (gameState === GAME_STATES.PAUSED) {
    if (input.consumePause()) {
      uiRoot.querySelector('#pause-modal')?.remove();
      gameState = GAME_STATES.PLAYING;
      input.setEnabled(true);
      sound.playUiClick();
      sound.setFlightMode(sortieAircraftId());
      sound.setWeatherAmbience(weather, 'combat');
    }
  } else if (gameState === GAME_STATES.PLAYING) {
    if (input.consumePause()) {
      enterPause();
    } else {
      if (input.consumeHelpToggle()) {
        hud.toggleControlsHelp();
        sound.playUiClick();
      }
      if (input.consumeInstrumentsToggle()) {
        hud.toggleInstruments();
        sound.playUiClick();
      }
      if (input.consumeCameraCycle()) {
        cycleCameraAndNotify();
      }
      if (input.consumeWeatherCycle()) {
        const idx = WEATHER_ORDER.indexOf(weather);
        weather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
        applyCombatWeather(weather, missionManager.contact?.theaterId || 'PACIFIC_ATOLL');
        sound.playUiClick();
        hud.showEventBanner({
          title: `WEATHER: ${WEATHER_LABELS[weather] || weather.toUpperCase()}`,
          subtitle: 'PRESS [U] TO CYCLE ENVIRONMENT',
        });
      }
      const frameInput = input.getState(missionManager.missionType);
      const cloudDensity = skyAndOcean.sampleCloudDensity(playerAircraft.root.position);
      const windState = skyAndOcean.getWindState(elapsed);
      missionManager.update(dt, elapsed, frameInput, { cloudDensity, windState });
      explosions.update(dt);
      trails.update(dt, elapsed, playerAircraft, missionManager.getActiveTargets(), camera);

      const bomberDist = missionManager.airTargets.getNearestBomberDistance(
        playerAircraft.root.position
      );
      const bomberProximity = bomberDist < 1400 ? Math.max(0, 1 - bomberDist / 1400) : 0;

      sound.updateFlightAudio(dt, {
        throttle: playerAircraft.actualThrottle || 0,
        iasKmh: playerAircraft.iasKmh || 0,
        onGround: playerAircraft.onGround,
        stallWarning: playerAircraft.stallWarning,
        cloudDensity,
        gLocIntensity: Math.max(playerAircraft.gLocBlackout || 0, playerAircraft.gLocRedout || 0),
        cameraView: cameraRig.flightView,
        bomberProximity,
      });
      if (playerAircraft.gearDown !== lastGearDown) {
        lastGearDown = playerAircraft.gearDown;
        sound.playGearToggle();
      }
      if (playerAircraft.flapsDown !== lastFlapsDown) {
        lastFlapsDown = playerAircraft.flapsDown;
        sound.playFlapsToggle();
      }

      if (missionManager.finishing && missionManager.finishVictory) {
        cameraRig.setMode('VICTORY_ORBIT');
      }
      cameraRig.update(dt, elapsed, {
        aircraft: playerAircraft,
        isDraggingHangar: false,
        freeLookActive: frameInput.freeLookActive,
        freeLookDeltaX: frameInput.freeLookDeltaX,
        freeLookDeltaY: frameInput.freeLookDeltaY,
      });
      hud.update(dt, {
        aircraft: playerAircraft,
        camera,
        missionManager,
        weapons,
        inputManager: input,
        allies: alliedSquadron.allies,
        cameraView: cameraRig.flightView,
        freeLookActive: frameInput.freeLookActive,
      });
    }
  } else if (gameState === GAME_STATES.DEBRIEF) {
    explosions.update(dt);
    trails.update(dt, elapsed, playerAircraft, missionManager.getActiveTargets(), camera);
    cameraRig.update(dt, elapsed, { aircraft: playerAircraft, isDraggingHangar: false });
  }

  skyAndOcean.update(dt, elapsed, camera.position, playerAircraft?.root?.position || null);
  const lightning = weatherEffects.update(
    dt,
    elapsed,
    camera.position,
    skyAndOcean.getWindState(elapsed)
  );
  skyAndOcean.setLightningFlash(lightning);
  psxPipeline.setLightningFlash(lightning);

  camera.getWorldDirection(_camFwd);
  const sunDot = _camFwd.dot(skyAndOcean.sunDirection);
  let sunVis = 0;
  if (sunDot > 0.2) {
    _sunNdc.copy(camera.position).addScaledVector(skyAndOcean.sunDirection, 5000).project(camera);
    const edge = Math.max(Math.abs(_sunNdc.x), Math.abs(_sunNdc.y));
    const wAtt = weather === 'rainy' ? 0.12 : weather === 'foggy' ? 0.35 : weather === 'snowy' ? 0.25 : 1.0;
    const modeAtt = gameState === GAME_STATES.HANGAR ? 0.48 : 1.0;
    sunVis =
      THREE.MathUtils.smoothstep(sunDot, 0.2, 0.85) *
      (1 - THREE.MathUtils.smoothstep(edge, 0.7, 1.25)) *
      wAtt *
      modeAtt;
  }
  psxPipeline.setSunGlare(_sunNdc.x * 0.5 + 0.5, _sunNdc.y * 0.5 + 0.5, sunVis);
  psxPipeline.render(scene, camera, elapsed);
}

animate();
