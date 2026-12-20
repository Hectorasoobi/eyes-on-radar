// Authentic 1940s FGAddon Audio Engine powered by Howler.js (zero synthesized oscillators).
// Features:
// - Distinct per-aircraft engine idle & flight recordings (DB 605, Twin-Wasp Radial, Jumo 211, Do 335, Jumo 004 Jet)
// - Smooth Lobby crossfade when switching aircraft slots
// - Exponentially smoothed throttle/airspeed rate & volume modulation + wind & stall loops
// - Overlapping pitch-varied MG/cannon gunfire, distance-attenuated explosions & flak, gear & touchdown SFX.

import { Howl, Howler } from 'howler';
import { AIRCRAFT_CATALOG } from '../config.js';

const AUDIO_BASE = `${import.meta.env.BASE_URL}audio/`;

export const MUSIC_TRACKS = {
  beethoven_7_2: {
    id: 'beethoven_7_2',
    label: 'Beethoven — Sym. 7, II. Allegretto',
    file: 'lobby_beethoven7_allegretto.mp3',
    baseVol: 0.36,
  },
};

const MUSIC_VOL_KEY = 'eor_music_vol';
const MUSIC_LEVELS = [1.0, 0.5, 0.0];

function loadSavedMusicLevel() {
  try {
    const raw = localStorage.getItem(MUSIC_VOL_KEY);
    if (raw !== null) {
      const val = Number(raw);
      if (Number.isFinite(val) && val >= 0 && val <= 1) return val;
    }
  } catch {
    // Ignore storage errors in private browsing
  }
  return 1.0;
}

export const AIRCRAFT_AUDIO_PROFILES = {
  bf109_g14: {
    engine: 'engine_db605.mp3',
    gun: 'gun_mg.mp3',
    idleRate: 0.68,
    cruiseRate: 1.0,
    maxRate: 1.38,
    idleVol: 0.16,
    flightVolMin: 0.18,
    flightVolMax: 0.42,
    gunVol: 0.42,
  },
  fw190_a8: {
    engine: 'engine_radial.mp3',
    gun: 'gun_cannon20.mp3',
    idleRate: 0.66,
    cruiseRate: 0.98,
    maxRate: 1.34,
    idleVol: 0.17,
    flightVolMin: 0.2,
    flightVolMax: 0.44,
    gunVol: 0.48,
  },
  ju87_stuka: {
    engine: 'engine_stuka.mp3',
    gun: 'gun_mg.mp3',
    idleRate: 0.66,
    cruiseRate: 0.96,
    maxRate: 1.32,
    idleVol: 0.16,
    flightVolMin: 0.18,
    flightVolMax: 0.4,
    gunVol: 0.38,
  },
  do335_pfeil: {
    engine: 'engine_do335.mp3',
    gun: 'gun_cannon20.mp3',
    idleRate: 0.68,
    cruiseRate: 1.02,
    maxRate: 1.4,
    idleVol: 0.17,
    flightVolMin: 0.2,
    flightVolMax: 0.44,
    gunVol: 0.5,
  },
  me262_schwalbe: {
    engine: 'engine_me262.mp3',
    gun: 'gun_cannon20.mp3',
    idleRate: 0.7,
    cruiseRate: 1.04,
    maxRate: 1.38,
    idleVol: 0.15,
    flightVolMin: 0.18,
    flightVolMax: 0.4,
    gunVol: 0.52,
  },
  // Merlin V12 (FGAddon spitfireIX / Hurricane merlin_rpm2) — British inline fighters
  hurricane_mk2: {
    engine: 'engine_merlin.mp3',
    gun: 'gun_spitfire.mp3',
    idleRate: 0.68,
    cruiseRate: 1,
    maxRate: 1.36,
    idleVol: 0.17,
    flightVolMin: 0.19,
    flightVolMax: 0.42,
    gunVol: 0.4,
  },
  spitfire_mk9: {
    engine: 'engine_merlin.mp3',
    gun: 'gun_spitfire.mp3',
    idleRate: 0.7,
    cruiseRate: 1.04,
    maxRate: 1.4,
    idleVol: 0.17,
    flightVolMin: 0.2,
    flightVolMax: 0.44,
    gunVol: 0.46,
  },
  // Heavy double-row radials (FGAddon radial loop) — US fighters
  f4u_corsair: {
    engine: 'engine_radial.mp3',
    gun: 'gun_mg.mp3',
    idleRate: 0.62,
    cruiseRate: 0.92,
    maxRate: 1.28,
    idleVol: 0.19,
    flightVolMin: 0.22,
    flightVolMax: 0.46,
    gunVol: 0.5,
  },
  p47_thunderbolt: {
    engine: 'engine_radial.mp3',
    gun: 'gun_mg.mp3',
    idleRate: 0.6,
    cruiseRate: 0.9,
    maxRate: 1.24,
    idleVol: 0.2,
    flightVolMin: 0.23,
    flightVolMax: 0.48,
    gunVol: 0.54,
  },
  // Lighter Sakae / Homare radials (same radial recording, pitched higher) — Japanese fighters
  a6m2_zero: {
    engine: 'engine_radial.mp3',
    gun: 'gun_cannon20.mp3',
    idleRate: 0.8,
    cruiseRate: 1.14,
    maxRate: 1.5,
    idleVol: 0.15,
    flightVolMin: 0.17,
    flightVolMax: 0.38,
    gunVol: 0.4,
  },
  ki84_hayate: {
    engine: 'engine_radial.mp3',
    gun: 'gun_cannon20.mp3',
    idleRate: 0.76,
    cruiseRate: 1.1,
    maxRate: 1.46,
    idleVol: 0.16,
    flightVolMin: 0.18,
    flightVolMax: 0.4,
    gunVol: 0.44,
  },
};

export const AUDIO_PROFILE_PRESETS = {
  db605: { engine: 'engine_db605.mp3', gun: 'gun_mg.mp3', idleRate: 0.68, cruiseRate: 1.0, maxRate: 1.38, idleVol: 0.16, flightVolMin: 0.18, flightVolMax: 0.42, gunVol: 0.42 },
  radial: { engine: 'engine_radial.mp3', gun: 'gun_cannon20.mp3', idleRate: 0.66, cruiseRate: 0.98, maxRate: 1.34, idleVol: 0.17, flightVolMin: 0.2, flightVolMax: 0.44, gunVol: 0.48 },
  radial_heavy: { engine: 'engine_radial.mp3', gun: 'gun_mg.mp3', idleRate: 0.61, cruiseRate: 0.91, maxRate: 1.26, idleVol: 0.19, flightVolMin: 0.22, flightVolMax: 0.47, gunVol: 0.52 },
  radial_light: { engine: 'engine_radial.mp3', gun: 'gun_cannon20.mp3', idleRate: 0.78, cruiseRate: 1.12, maxRate: 1.48, idleVol: 0.15, flightVolMin: 0.17, flightVolMax: 0.39, gunVol: 0.42 },
  merlin: { engine: 'engine_merlin.mp3', gun: 'gun_spitfire.mp3', idleRate: 0.69, cruiseRate: 1.02, maxRate: 1.39, idleVol: 0.17, flightVolMin: 0.2, flightVolMax: 0.44, gunVol: 0.44 },
  allison_v12: { engine: 'engine_allison_v12.mp3', gun: 'gun_mg.mp3', idleRate: 0.68, cruiseRate: 1.0, maxRate: 1.36, idleVol: 0.17, flightVolMin: 0.19, flightVolMax: 0.43, gunVol: 0.44 },
  twin_radial: { engine: 'engine_twin_radial.mp3', gun: 'gun_cannon20.mp3', idleRate: 0.64, cruiseRate: 0.95, maxRate: 1.28, idleVol: 0.19, flightVolMin: 0.22, flightVolMax: 0.47, gunVol: 0.5 },
  heavy_bomber: { engine: 'engine_heavy_bomber.mp3', gun: 'gun_b17.mp3', idleRate: 0.62, cruiseRate: 0.92, maxRate: 1.22, idleVol: 0.21, flightVolMin: 0.24, flightVolMax: 0.5, gunVol: 0.44 },
  patrol_boat: { engine: 'engine_patrol_boat.mp3', gun: 'gun_b17.mp3', idleRate: 0.6, cruiseRate: 0.88, maxRate: 1.18, idleVol: 0.2, flightVolMin: 0.22, flightVolMax: 0.46, gunVol: 0.4 },
  soviet_inline: { engine: 'engine_soviet_inline.mp3', gun: 'gun_heavy30.mp3', idleRate: 0.68, cruiseRate: 1.0, maxRate: 1.36, idleVol: 0.17, flightVolMin: 0.2, flightVolMax: 0.44, gunVol: 0.48 },
  stuka: { engine: 'engine_stuka.mp3', gun: 'gun_mg.mp3', idleRate: 0.66, cruiseRate: 0.96, maxRate: 1.32, idleVol: 0.16, flightVolMin: 0.18, flightVolMax: 0.4, gunVol: 0.38 },
  do335: { engine: 'engine_do335.mp3', gun: 'gun_cannon20.mp3', idleRate: 0.68, cruiseRate: 1.02, maxRate: 1.4, idleVol: 0.17, flightVolMin: 0.2, flightVolMax: 0.44, gunVol: 0.5 },
  jet_me262: { engine: 'engine_me262.mp3', gun: 'gun_heavy30.mp3', idleRate: 0.7, cruiseRate: 1.04, maxRate: 1.38, idleVol: 0.15, flightVolMin: 0.18, flightVolMax: 0.42, gunVol: 0.52 },
  jet_early: { engine: 'engine_jet_early.mp3', gun: 'gun_cannon20.mp3', idleRate: 0.72, cruiseRate: 1.06, maxRate: 1.42, idleVol: 0.15, flightVolMin: 0.18, flightVolMax: 0.42, gunVol: 0.48 },
};

function getProfile(aircraftId) {
  if (AIRCRAFT_AUDIO_PROFILES[aircraftId]) return AIRCRAFT_AUDIO_PROFILES[aircraftId];
  const presetKey = AIRCRAFT_CATALOG[aircraftId]?.audioProfile;
  if (presetKey && AUDIO_PROFILE_PRESETS[presetKey]) return AUDIO_PROFILE_PRESETS[presetKey];
  return AUDIO_PROFILE_PRESETS.db605;
}

export class SoundEngine {
  constructor() {
    this.muted = false;
    this.unlocked = false;
    this.cache = new Map();

    // Active continuous loop state
    this.mode = 'stopped'; // 'stopped' | 'lobby' | 'flight'
    this.activeAircraftId = 'bf109_g14';
    this.activeEngineKey = null;
    this.engineHowl = null;
    this.engineSoundId = null;

    this.windHowl = null;
    this.windSoundId = null;
    this.stallHowl = null;
    this.stallSoundId = null;
    this.rollHowl = null;
    this.rollSoundId = null;
    this.rainHowl = null;
    this.rainSoundId = null;
    this.blizzardHowl = null;
    this.blizzardSoundId = null;
    this.bomberDroneHowl = null;
    this.bomberDroneSoundId = null;
    this.seaHowl = null;
    this.seaSoundId = null;
    this.activeWeather = 'sunny';
    this.lastEnemyGunTime = 0;
    this.starterPlayedForSortie = false;

    // Smoothed modulation state
    this.smoothRate = 0.7;
    this.smoothEngineVol = 0.16;
    this.smoothWindVol = 0;
    this.smoothStallVol = 0;
    this.smoothRollVol = 0;
    this.smoothBomberDroneVol = 0;

    // Web Audio Mastering Chain (low-shelf warmth, presence, G-LOC filter, soft compressor)
    this.masterWired = false;
    this.gLocFilter = null;

    // Modular lazy-loaded lobby soundtrack channel (supports future tracks like Kino radio)
    this.activeMusicTrackId = 'beethoven_7_2';
    this.musicHowls = new Map();
    this.musicHowl = null;
    this.musicSoundId = null;
    this.musicContext = 'off'; // 'lobby' | 'tent' | 'off'
    this.musicLevel = loadSavedMusicLevel();
    this.musicPauseTimer = null;
    this.pendingMusicFadeIn = false;

    // Preload core shared SFX immediately
    [
      'gun_mg.mp3',
      'gun_cannon20.mp3',
      'explosion.mp3',
      'flak.mp3',
      'gear.mp3',
      'touchdown.mp3',
      'hit_impact.mp3',
      'ui_click.mp3',
      'rumble.mp3',
      'siren.mp3',
      'starter.mp3',
      'bomb_whistle.mp3',
      'flaps.mp3',
      'airframe_hit.mp3',
      'thunder.mp3',
      'gun_spitfire.mp3',
      'gun_b17.mp3',
      'flyby_formation.mp3',
    ].forEach((file) => this._getHowl(file, false));
  }

  _getHowl(filename, loop = false) {
    const key = `${filename}:${loop ? 'L' : 'S'}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const howl = new Howl({
      src: [`${AUDIO_BASE}${filename}`],
      loop,
      preload: true,
      volume: loop ? 0 : 0.5,
      onloaderror: () => {},
    });
    this.cache.set(key, howl);
    return howl;
  }

  _ensureMasteringChain() {
    if (this.masterWired || !Howler.ctx || !Howler.masterGain) return;
    try {
      const ctx = Howler.ctx;
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 145;
      lowShelf.gain.value = 4.2;

      const presencePeak = ctx.createBiquadFilter();
      presencePeak.type = 'peaking';
      presencePeak.frequency.value = 2400;
      presencePeak.Q.value = 0.9;
      presencePeak.gain.value = 1.5;

      const gLocFilter = ctx.createBiquadFilter();
      gLocFilter.type = 'lowpass';
      gLocFilter.frequency.value = 18000;
      gLocFilter.Q.value = 0.7;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      Howler.masterGain.disconnect();
      Howler.masterGain.connect(lowShelf);
      lowShelf.connect(presencePeak);
      presencePeak.connect(gLocFilter);
      gLocFilter.connect(compressor);
      compressor.connect(ctx.destination);

      this.gLocFilter = gLocFilter;
      this.masterWired = true;
    } catch {
      // Fallback safely to direct Howler masterGain output
    }
  }

  _resetGlocAudio() {
    if (this.gLocFilter && Howler.ctx) {
      this.gLocFilter.frequency.setTargetAtTime(18000, Howler.ctx.currentTime, 0.05);
    }
  }

  unlock() {
    if (Howler.ctx && Howler.ctx.state === 'suspended') {
      Howler.ctx.resume().catch(() => {});
    }
    this._ensureMasteringChain();
    const firstUnlock = !this.unlocked;
    this.unlocked = true;

    if (firstUnlock && this.mode !== 'stopped' && this.engineSoundId === null) {
      if (this.mode === 'lobby') {
        this._startEngineForLobby(this.activeAircraftId);
        this.setWeatherAmbience(this.activeWeather, 'hangar');
      } else if (this.mode === 'flight') {
        this._startFlightLoops(this.activeAircraftId);
        this.setWeatherAmbience(this.activeWeather, 'combat');
      }
    }

    // Resume / fade in lobby soundtrack cleanly on first user gesture if autoplay was blocked
    if (this.musicContext === 'lobby' || this.musicContext === 'tent') {
      const isPlaying = this.musicHowl && this.musicSoundId !== null && this.musicHowl.playing(this.musicSoundId);
      if (this.pendingMusicFadeIn || !isPlaying) {
        this.pendingMusicFadeIn = false;
        this._startOrFadeMusic(this.musicContext, 2500);
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    Howler.mute(this.muted);
    return this.muted;
  }

  _fadeOutEngine(howl, soundId, durationMs = 350) {
    if (!howl || soundId === null) return;
    const startVol = howl.volume(soundId) ?? 0;
    howl.fade(startVol, 0, durationMs, soundId);
    setTimeout(() => {
      try {
        howl.stop(soundId);
      } catch {
        // Ignore already stopped id
      }
    }, durationMs + 40);
  }

  _startEngineForLobby(aircraftId) {
    const profile = getProfile(aircraftId);
    const nextKey = profile.engine;
    const lobbyIdleVol = profile.idleVol * 0.72;

    if (this.engineHowl && this.activeEngineKey === nextKey && this.engineSoundId !== null) {
      this.engineHowl.rate(profile.idleRate, this.engineSoundId);
      this.engineHowl.fade(this.engineHowl.volume(this.engineSoundId) ?? 0, lobbyIdleVol, 350, this.engineSoundId);
      this.smoothRate = profile.idleRate;
      this.smoothEngineVol = lobbyIdleVol;
      return;
    }

    if (this.engineHowl && this.engineSoundId !== null) {
      this._fadeOutEngine(this.engineHowl, this.engineSoundId, 360);
    }

    const howl = this._getHowl(nextKey, true);
    const sid = howl.play();
    howl.rate(profile.idleRate, sid);
    howl.volume(0, sid);
    howl.fade(0, lobbyIdleVol, 420, sid);

    this.activeEngineKey = nextKey;
    this.engineHowl = howl;
    this.engineSoundId = sid;
    this.smoothRate = profile.idleRate;
    this.smoothEngineVol = lobbyIdleVol;
  }

  _stopAuxFlightLoops() {
    if (this.windHowl && this.windSoundId !== null) {
      this.windHowl.stop(this.windSoundId);
      this.windSoundId = null;
    }
    if (this.stallHowl && this.stallSoundId !== null) {
      this.stallHowl.stop(this.stallSoundId);
      this.stallSoundId = null;
    }
    if (this.rollHowl && this.rollSoundId !== null) {
      this.rollHowl.stop(this.rollSoundId);
      this.rollSoundId = null;
    }
    if (this.bomberDroneHowl && this.bomberDroneSoundId !== null) {
      this.bomberDroneHowl.stop(this.bomberDroneSoundId);
      this.bomberDroneSoundId = null;
    }
    this.smoothWindVol = 0;
    this.smoothStallVol = 0;
    this.smoothRollVol = 0;
    this.smoothBomberDroneVol = 0;
  }

  _stopWeatherAmbience() {
    if (this.rainHowl && this.rainSoundId !== null) {
      this.rainHowl.stop(this.rainSoundId);
      this.rainSoundId = null;
    }
    if (this.blizzardHowl && this.blizzardSoundId !== null) {
      this.blizzardHowl.stop(this.blizzardSoundId);
      this.blizzardSoundId = null;
    }
    if (this.seaHowl && this.seaSoundId !== null) {
      this.seaHowl.stop(this.seaSoundId);
      this.seaSoundId = null;
    }
  }

  setWeatherAmbience(weather = 'sunny', mode = 'combat') {
    this.activeWeather = weather;
    if (!this.unlocked) return;
    this._ensureMasteringChain();

    if (weather === 'rainy') {
      if (this.blizzardHowl && this.blizzardSoundId !== null) {
        this._fadeOutEngine(this.blizzardHowl, this.blizzardSoundId, 260);
        this.blizzardSoundId = null;
      }
      if (!this.rainHowl) this.rainHowl = this._getHowl('rain_storm.mp3', true);
      const targetVol = mode === 'hangar' ? 0.24 : 0.30;
      if (this.rainSoundId === null) {
        this.rainSoundId = this.rainHowl.play();
        this.rainHowl.volume(0, this.rainSoundId);
        this.rainHowl.fade(0, targetVol, 400, this.rainSoundId);
      } else {
        this.rainHowl.fade(this.rainHowl.volume(this.rainSoundId) ?? 0, targetVol, 300, this.rainSoundId);
      }
    } else if (weather === 'snowy') {
      if (this.rainHowl && this.rainSoundId !== null) {
        this._fadeOutEngine(this.rainHowl, this.rainSoundId, 260);
        this.rainSoundId = null;
      }
      if (!this.blizzardHowl) this.blizzardHowl = this._getHowl('blizzard_wind.mp3', true);
      const targetVol = mode === 'hangar' ? 0.22 : 0.28;
      if (this.blizzardSoundId === null) {
        this.blizzardSoundId = this.blizzardHowl.play();
        this.blizzardHowl.volume(0, this.blizzardSoundId);
        this.blizzardHowl.fade(0, targetVol, 400, this.blizzardSoundId);
      } else {
        this.blizzardHowl.fade(
          this.blizzardHowl.volume(this.blizzardSoundId) ?? 0,
          targetVol,
          300,
          this.blizzardSoundId
        );
      }
    } else {
      if (this.rainHowl && this.rainSoundId !== null) {
        this._fadeOutEngine(this.rainHowl, this.rainSoundId, 320);
        this.rainSoundId = null;
      }
      if (this.blizzardHowl && this.blizzardSoundId !== null) {
        this._fadeOutEngine(this.blizzardHowl, this.blizzardSoundId, 320);
        this.blizzardSoundId = null;
      }
    }

    // Coastal sea surf loop exclusively in Hangar Lobby mode
    if (mode === 'hangar') {
      if (!this.seaHowl) this.seaHowl = this._getHowl('sea_waves.mp3', true);
      const seaVol = weather === 'rainy' ? 0.19 : weather === 'foggy' ? 0.09 : weather === 'snowy' ? 0.08 : 0.11;
      if (this.seaSoundId === null) {
        this.seaSoundId = this.seaHowl.play();
        this.seaHowl.volume(0, this.seaSoundId);
        this.seaHowl.fade(0, seaVol, 500, this.seaSoundId);
      } else {
        this.seaHowl.fade(this.seaHowl.volume(this.seaSoundId) ?? 0, seaVol, 350, this.seaSoundId);
      }
    } else if (this.seaHowl && this.seaSoundId !== null) {
      this._fadeOutEngine(this.seaHowl, this.seaSoundId, 300);
      this.seaSoundId = null;
    }
  }

  _startFlightLoops(aircraftId) {
    const profile = getProfile(aircraftId);
    const nextKey = profile.engine;

    if (!this.engineHowl || this.activeEngineKey !== nextKey || this.engineSoundId === null) {
      if (this.engineHowl && this.engineSoundId !== null) {
        this._fadeOutEngine(this.engineHowl, this.engineSoundId, 280);
      }
      const howl = this._getHowl(nextKey, true);
      const sid = howl.play();
      howl.rate(profile.idleRate, sid);
      howl.volume(profile.flightVolMin, sid);
      this.activeEngineKey = nextKey;
      this.engineHowl = howl;
      this.engineSoundId = sid;
      this.smoothRate = profile.idleRate;
      this.smoothEngineVol = profile.flightVolMin;
    } else {
      this.engineHowl.volume(profile.flightVolMin, this.engineSoundId);
      this.smoothEngineVol = profile.flightVolMin;
    }

    if (!this.windHowl) this.windHowl = this._getHowl('wind.mp3', true);
    if (this.windSoundId === null) {
      this.windSoundId = this.windHowl.play();
      this.windHowl.volume(0, this.windSoundId);
      this.windHowl.rate(0.85, this.windSoundId);
    }

    if (!this.stallHowl) this.stallHowl = this._getHowl('stall.mp3', true);
    if (this.stallSoundId === null) {
      this.stallSoundId = this.stallHowl.play();
      this.stallHowl.volume(0, this.stallSoundId);
    }

    if (!this.rollHowl) this.rollHowl = this._getHowl('runway_roll.mp3', true);
    if (this.rollSoundId === null) {
      this.rollSoundId = this.rollHowl.play();
      this.rollHowl.volume(0, this.rollSoundId);
    }

    if (!this.bomberDroneHowl) this.bomberDroneHowl = this._getHowl('bomber_drone.mp3', true);
    if (this.bomberDroneSoundId === null) {
      this.bomberDroneSoundId = this.bomberDroneHowl.play();
      this.bomberDroneHowl.volume(0, this.bomberDroneSoundId);
    }
  }

  // Smooth per-aircraft engine idle loop for the Lobby Hangar
  setLobbyIdle(aircraftId) {
    this.activeAircraftId = aircraftId || this.activeAircraftId;
    this.mode = 'lobby';
    this._stopAuxFlightLoops();
    this._resetGlocAudio();
    if (!this.unlocked) return;
    this._ensureMasteringChain();
    this._startEngineForLobby(this.activeAircraftId);
  }

  // Full flight audio mode (engine + wind + stall shudder + runway roll)
  setFlightMode(aircraftId) {
    this.activeAircraftId = aircraftId || this.activeAircraftId;
    this.mode = 'flight';
    this.starterPlayedForSortie = false;
    this._resetGlocAudio();
    if (!this.unlocked) return;
    this._ensureMasteringChain();
    this._startFlightLoops(this.activeAircraftId);
  }

  stopAllLoops() {
    this.mode = 'stopped';
    this._resetGlocAudio();
    if (this.engineHowl && this.engineSoundId !== null) {
      this._fadeOutEngine(this.engineHowl, this.engineSoundId, 260);
      this.engineSoundId = null;
    }
    this._stopAuxFlightLoops();
    this._stopWeatherAmbience();
  }

  // --- Modular Lazy-Loaded Lobby Soundtrack Channel ---
  _getMusicHowl(trackId) {
    const spec = MUSIC_TRACKS[trackId] || MUSIC_TRACKS.beethoven_7_2;
    if (this.musicHowls.has(spec.id)) return this.musicHowls.get(spec.id);

    const howl = new Howl({
      src: [`${AUDIO_BASE}${spec.file}`],
      html5: true,
      loop: true,
      preload: false,
      volume: 0,
      onloaderror: () => {
        this.pendingMusicFadeIn = false;
      },
      onplayerror: () => {
        this.pendingMusicFadeIn = true;
      },
    });
    this.musicHowls.set(spec.id, howl);
    return howl;
  }

  _targetMusicVolume(context) {
    const spec = MUSIC_TRACKS[this.activeMusicTrackId] || MUSIC_TRACKS.beethoven_7_2;
    if (context === 'off') return 0;
    const duck = context === 'tent' ? 0.4 : 1.0;
    return spec.baseVol * this.musicLevel * duck;
  }

  _clearMusicPauseTimer() {
    if (this.musicPauseTimer !== null) {
      clearTimeout(this.musicPauseTimer);
      this.musicPauseTimer = null;
    }
  }

  _startOrFadeMusic(context, fadeMs = 750) {
    this._clearMusicPauseTimer();
    const targetVol = this._targetMusicVolume(context);
    if (targetVol <= 0.0001 && context !== 'off') {
      if (this.musicHowl && this.musicSoundId !== null) {
        const cur = this.musicHowl.volume(this.musicSoundId) ?? 0;
        this.musicHowl.fade(cur, 0, Math.min(fadeMs, 350), this.musicSoundId);
      }
      return;
    }

    if (!this.musicHowl) {
      this.musicHowl = this._getMusicHowl(this.activeMusicTrackId);
    }
    const howl = this.musicHowl;
    if (howl.state() === 'unloaded') {
      howl.load();
    }

    if (this.musicSoundId === null || !howl.playing(this.musicSoundId)) {
      const sid = this.musicSoundId !== null ? howl.play(this.musicSoundId) : howl.play();
      this.musicSoundId = sid;
      howl.volume(0, sid);
      howl.fade(0, targetVol, fadeMs, sid);
    } else {
      const cur = howl.volume(this.musicSoundId) ?? 0;
      howl.fade(cur, targetVol, fadeMs, this.musicSoundId);
    }
  }

  tryAutoplayMusic() {
    this.musicContext = 'lobby';
    if (this.musicLevel <= 0.0001) return;
    if (!this.unlocked) {
      this.pendingMusicFadeIn = true;
      return;
    }
    this._startOrFadeMusic('lobby', 2500);
  }

  setMusicContext(context = 'lobby') {
    const prev = this.musicContext;
    this.musicContext = context;

    if (context === 'off') {
      this.pendingMusicFadeIn = false;
      this._clearMusicPauseTimer();
      if (this.musicHowl && this.musicSoundId !== null) {
        const h = this.musicHowl;
        const sid = this.musicSoundId;
        const cur = h.volume(sid) ?? 0;
        h.fade(cur, 0, 1400, sid);
        this.musicPauseTimer = setTimeout(() => {
          this.musicPauseTimer = null;
          if (this.musicContext === 'off') {
            try {
              h.pause(sid);
            } catch {
              // Ignore paused/stopped track
            }
          }
        }, 1450);
      }
      return;
    }

    if (!this.unlocked) {
      this.pendingMusicFadeIn = true;
      return;
    }

    const fadeMs = prev === 'off' ? 1800 : 750;
    this._startOrFadeMusic(context, fadeMs);
  }

  setMusicTrack(trackId) {
    if (!MUSIC_TRACKS[trackId] || trackId === this.activeMusicTrackId) return;
    this._clearMusicPauseTimer();
    const prevHowl = this.musicHowl;
    const prevSid = this.musicSoundId;
    if (prevHowl && prevSid !== null) {
      const cur = prevHowl.volume(prevSid) ?? 0;
      prevHowl.fade(cur, 0, 900, prevSid);
      setTimeout(() => {
        try {
          prevHowl.stop(prevSid);
        } catch {
          // Ignore already stopped id
        }
      }, 940);
    }
    this.activeMusicTrackId = trackId;
    this.musicHowl = this._getMusicHowl(trackId);
    this.musicSoundId = null;
    if (this.musicContext !== 'off' && this.unlocked) {
      this._startOrFadeMusic(this.musicContext, 1200);
    } else if (this.musicContext !== 'off') {
      this.pendingMusicFadeIn = true;
    }
  }

  getMusicLevel() {
    return this.musicLevel;
  }

  cycleMusicLevel() {
    const idx = MUSIC_LEVELS.findIndex((lv) => Math.abs(lv - this.musicLevel) < 0.05);
    const next = MUSIC_LEVELS[(idx + 1) % MUSIC_LEVELS.length];
    this.musicLevel = next;
    try {
      localStorage.setItem(MUSIC_VOL_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    if (this.musicContext !== 'off' && this.unlocked) {
      this._startOrFadeMusic(this.musicContext, 300);
    }
    return this.musicLevel;
  }

  // Exponentially smoothed pitch/volume modulation every frame during combat
  updateFlightAudio(
    dt,
    {
      throttle = 0,
      iasKmh = 0,
      onGround = true,
      stallWarning = false,
      cloudDensity = 0,
      gLocIntensity = 0,
      cameraView = 'CHASE',
      bomberProximity = 0,
    } = {}
  ) {
    if (this.mode !== 'flight' || !this.unlocked || !this.engineHowl || this.engineSoundId === null) {
      return;
    }

    const profile = getProfile(this.activeAircraftId);
    const thr = Math.max(0, Math.min(1.1, throttle));
    const diveBoost = Math.max(0, (iasKmh - 360) / 260) * 0.12;

    let targetRate;
    if (thr <= 0.75) {
      const k = thr / 0.75;
      targetRate = profile.idleRate + (profile.cruiseRate - profile.idleRate) * k;
    } else {
      const k = Math.min(1, (thr - 0.75) / 0.35);
      targetRate = profile.cruiseRate + (profile.maxRate - profile.cruiseRate) * k;
    }
    targetRate = Math.min(1.45, targetRate + diveBoost);

    const viewBoost = cameraView === 'COCKPIT' || cameraView === 'GUNSIGHT' ? 0.06 : cameraView === 'BOMB_SIGHT' ? -0.04 : 0;
    const targetVol =
      profile.flightVolMin +
      (profile.flightVolMax + viewBoost - profile.flightVolMin) * Math.min(1, thr / 1.05);

    const alpha = 1 - Math.exp(-Math.max(0.001, dt) * 4.5);
    this.smoothRate += (targetRate - this.smoothRate) * alpha;
    this.smoothEngineVol += (targetVol - this.smoothEngineVol) * alpha;

    this.engineHowl.rate(this.smoothRate, this.engineSoundId);
    this.engineHowl.volume(this.smoothEngineVol, this.engineSoundId);

    // Airflow wind rush scaled by airspeed, cloud immersion & high-speed runway roll
    const airFrac = onGround
      ? Math.max(0, Math.min(0.24, ((iasKmh - 90) / 80) * 0.24))
      : Math.max(0, Math.min(1, (iasKmh - 120) / 420));
    const targetWindVol = Math.min(0.42, airFrac * 0.25 + cloudDensity * 0.15);
    this.smoothWindVol += (targetWindVol - this.smoothWindVol) * alpha;
    if (this.windHowl && this.windSoundId !== null) {
      this.windHowl.volume(this.smoothWindVol, this.windSoundId);
      this.windHowl.rate(0.8 + airFrac * 0.45 + cloudDensity * 0.12, this.windSoundId);
    }

    // Subtle G-LOC peripheral audio muffling under heavy blackout
    if (this.gLocFilter && Howler.ctx) {
      const gClamped = Math.max(0, Math.min(1, gLocIntensity));
      const cutoff = 18000 * Math.pow(520 / 18000, gClamped);
      this.gLocFilter.frequency.setTargetAtTime(cutoff, Howler.ctx.currentTime, 0.08);
    }

    // Stall shudder buffet warning
    const targetStallVol = stallWarning && !onGround ? 0.24 : 0;
    this.smoothStallVol += (targetStallVol - this.smoothStallVol) * alpha;
    if (this.stallHowl && this.stallSoundId !== null) {
      this.stallHowl.volume(this.smoothStallVol, this.stallSoundId);
    }

    // Engine starter ignition cough on initial throttle-up on runway
    if (onGround && !this.starterPlayedForSortie && thr > 0.04) {
      this.starterPlayedForSortie = true;
      this.playStarter();
    }

    // Runway tire/airframe roll rumble while rolling on tarmac
    const targetRollVol = onGround && iasKmh > 8 ? Math.min(0.32, (iasKmh / 160) * 0.32) : 0;
    this.smoothRollVol += (targetRollVol - this.smoothRollVol) * alpha;
    if (this.rollHowl && this.rollSoundId !== null) {
      this.rollHowl.volume(this.smoothRollVol, this.rollSoundId);
      this.rollHowl.rate(0.78 + Math.min(1, iasKmh / 180) * 0.45, this.rollSoundId);
    }

    // Heavy multi-engine B-17 bomber drone scales with proximity to combat box
    const targetDroneVol = Math.max(0, Math.min(1, bomberProximity)) * 0.28;
    this.smoothBomberDroneVol += (targetDroneVol - this.smoothBomberDroneVol) * alpha;
    if (this.bomberDroneHowl && this.bomberDroneSoundId !== null) {
      this.bomberDroneHowl.volume(this.smoothBomberDroneVol, this.bomberDroneSoundId);
      this.bomberDroneHowl.rate(0.94, this.bomberDroneSoundId);
    }
  }

  playGunShot(aircraftId) {
    if (this.muted || !this.unlocked) return;
    const profile = getProfile(aircraftId || this.activeAircraftId);
    const howl = this._getHowl(profile.gun, false);
    const sid = howl.play();
    howl.volume(profile.gunVol, sid);
    howl.rate(0.93 + Math.random() * 0.14, sid);
  }

  playBombDrop() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('bomb_whistle.mp3', false);
    const sid = howl.play();
    howl.volume(0.3, sid);
    howl.rate(0.98 + Math.random() * 0.08, sid);
  }

  playExplosion(distance = 0, heavy = true) {
    if (this.muted || !this.unlocked) return;
    const att = Math.max(0.12, Math.min(1, 1 - distance / 2600));
    const howl = this._getHowl('explosion.mp3', false);
    const sid = howl.play();
    howl.volume((heavy ? 0.62 : 0.42) * att, sid);
    howl.rate(0.88 + Math.random() * 0.2, sid);
  }

  playFlak(distance = 300) {
    if (this.muted || !this.unlocked) return;
    const att = Math.max(0.08, Math.min(1, 1 - distance / 1800));
    const howl = this._getHowl('flak.mp3', false);
    const sid = howl.play();
    howl.volume(0.45 * att, sid);
    howl.rate(0.85 + Math.random() * 0.3, sid);
  }

  playGearToggle() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('gear.mp3', false);
    const sid = howl.play();
    howl.volume(0.38, sid);
    howl.rate(1.0, sid);
  }

  playTouchdown() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('touchdown.mp3', false);
    const sid = howl.play();
    howl.volume(0.44, sid);
    howl.rate(0.95 + Math.random() * 0.1, sid);
  }

  playHitMarker() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('hit_impact.mp3', false);
    const sid = howl.play();
    howl.volume(0.34, sid);
    howl.rate(0.95 + Math.random() * 0.16, sid);
  }

  playRadarPing() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('ui_click.mp3', false);
    const sid = howl.play();
    howl.volume(0.28, sid);
    howl.rate(1.15, sid);
  }

  playGtaBeat(beatIndex = 0) {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('rumble.mp3', false);
    const sid = howl.play();
    howl.volume(0.45, sid);
    howl.rate(0.85 + beatIndex * 0.12, sid);
  }

  playAirRaidSiren() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('siren.mp3', false);
    const sid = howl.play();
    howl.volume(0.34, sid);
    howl.rate(1.0, sid);
  }

  playStarter() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('starter.mp3', false);
    const sid = howl.play();
    howl.volume(0.34, sid);
    howl.rate(1.0, sid);
  }

  playFlapsToggle() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('flaps.mp3', false);
    const sid = howl.play();
    howl.volume(0.32, sid);
    howl.rate(1.0, sid);
  }

  playAirframeHit() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('airframe_hit.mp3', false);
    const sid = howl.play();
    howl.volume(0.48, sid);
    howl.rate(0.94 + Math.random() * 0.14, sid);
  }

  playThunder() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('thunder.mp3', false);
    const sid = howl.play();
    howl.volume(0.58, sid);
    howl.rate(0.88 + Math.random() * 0.22, sid);
  }

  playEnemyGunFire(distance = 400, isBomber = false) {
    if (this.muted || !this.unlocked) return;
    const now = performance.now();
    if (now - this.lastEnemyGunTime < 180) return;
    this.lastEnemyGunTime = now;
    const att = Math.max(0.06, Math.min(0.85, 1 - distance / 1100));
    const howl = this._getHowl(isBomber ? 'gun_b17.mp3' : 'gun_spitfire.mp3', false);
    const sid = howl.play();
    howl.volume(0.32 * att, sid);
    howl.rate(0.92 + Math.random() * 0.16, sid);
  }

  playFormationFlyby() {
    if (this.muted || !this.unlocked || this.mode !== 'lobby') return;
    const howl = this._getHowl('flyby_formation.mp3', false);
    const sid = howl.play();
    howl.volume(0.18 + Math.random() * 0.06, sid);
    howl.rate(0.94 + Math.random() * 0.12, sid);
  }

  playUiClick() {
    if (this.muted || !this.unlocked) return;
    const howl = this._getHowl('ui_click.mp3', false);
    const sid = howl.play();
    howl.volume(0.24, sid);
    howl.rate(1.05, sid);
  }
}
