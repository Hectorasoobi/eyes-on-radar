// Single source of truth for palette, aircraft specs, War Thunder RP tree, and physics constants.

export const COLORS = {
  deepNavy: '#0D1B2A',
  steelPanel: '#1B2A41',
  sunsetCoral: '#FF6B4A',
  amberGold: '#FFB86C',
  phosphorGreen: '#45E68B',
  brass: '#D4A359',
  dangerRed: '#FF3B4E',
  warmPaper: '#ECE7D5',

  // Numeric hex equivalents for Three.js
  hex: {
    deepNavy: 0x0d1b2a,
    steelPanel: 0x1b2a41,
    sunsetCoral: 0xff6b4a,
    amberGold: 0xffb86c,
    phosphorGreen: 0x45e68b,
    brass: 0xd4a359,
    dangerRed: 0xff3b4e,
    warmPaper: 0xece7d5,
    oliveDrab: 0x4b5842,
    gunmetal: 0x394452,
    silverJet: 0xcbd5e1,
    cloudWarm: 0xf4c7a8,
  },
};

export const GAME_STATES = {
  HANGAR: 'HANGAR',
  RADAR_ROOM: 'RADAR_ROOM',
  GTA_TRANSITION: 'GTA_TRANSITION',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  DEBRIEF: 'DEBRIEF',
};

export const MISSION_TYPES = {
  NAVAL_STRIKE: 'NAVAL_STRIKE',
  AIR_INTERCEPT: 'AIR_INTERCEPT',
};

// 1940s Prop Fighter (default) & 1950s Early Jet (unlocked via War Thunder RP research)
export const AIRCRAFT_CATALOG = {
  sahin_mk4: {
    id: 'sahin_mk4',
    name: 'Şahin Mk.IV',
    era: '1944 · Pervaneli Avcı-Bombardıman',
    shortCode: 'SHN-4',
    type: 'prop',
    unlockedByDefault: true,
    researchId: null,
    modelPath: './models/prop-fighter.glb',
    description:
      'Yüksek manevralı 1940\'lar pervaneli avcı-bombardıman. Alçak irtifa dalış bombardımanı ve yakın hava önlemesi için dengeli gövde.',
    stats: {
      cruiseSpeed: 46,
      minSpeed: 28,
      boostSpeed: 68,
      turnRate: 1.55,
      pitchRate: 1.35,
      maxHp: 100,
      bombCooldown: 1.7,
      gunDamage: 18,
      gunFireRate: 0.11,
    },
  },
  yildirim_f52: {
    id: 'yildirim_f52',
    name: 'Yıldırım F-52',
    era: '1952 · Erken Nesil Jet Avcı',
    shortCode: 'YLD-52',
    type: 'jet',
    unlockedByDefault: false,
    researchId: 'yildirim_f52',
    modelPath: './models/early-jet.glb',
    description:
      'Ok kanatlı 1950\'ler erken dönem jeti. Yüksek seyir hızı, art yakıcı (afterburner) itkisi ve ağır top bataryası ile üstün taarruz gücü.',
    stats: {
      cruiseSpeed: 60,
      minSpeed: 36,
      boostSpeed: 92,
      turnRate: 1.7,
      pitchRate: 1.5,
      maxHp: 125,
      bombCooldown: 1.35,
      gunDamage: 24,
      gunFireRate: 0.09,
    },
  },
};

// War Thunder-style discrete Research Tree (NO generic Lv.1/Lv.2/Lv.3).
// Players select an active research target and fill its RP bar from missions or Free RP.
export const RESEARCH_TREE = [
  // --- RADAR RESEARCH TREE (Radar Tent) ---
  {
    id: 'scr270_antenna',
    category: 'radar',
    tier: 1,
    name: 'SCR-270 Uzun Menzil Anteni',
    shortCode: 'SCR-270',
    rpCost: 140,
    requires: null,
    summary: 'Radar tarama menzilini +%35 genişletir; açık denizdeki uzak konvoyları açığa çıkarır.',
    effects: { radarRangeMult: 1.35 },
  },
  {
    id: 'dipole_drive',
    category: 'radar',
    tier: 1,
    name: 'Döner Dipol Motoru',
    shortCode: 'DP-DRV',
    rpCost: 140,
    requires: null,
    summary: 'Radar ışını dönüş hızını +%40 artırır, temas fosfor izleri ekranda daha uzun parlar.',
    effects: { radarSweepMult: 1.4, blipFadeBonus: 1.5 },
  },
  {
    id: 'iff_decoder',
    category: 'radar',
    tier: 2,
    name: 'IFF Dost/Düşman Çözücü',
    shortCode: 'IFF-MK2',
    rpCost: 200,
    requires: 'scr270_antenna',
    summary: 'Hedef filo sayısı ve tehdit sınıfını çözer; savaşta CCIP ve öngörü nişangah kilidini +%25 genişletir.',
    effects: { iffIntel: true, reticleAssistMult: 1.25 },
  },
  {
    id: 'coastal_early_warning',
    category: 'radar',
    tier: 2,
    name: 'Kıyı Erken Uyarı Ağı',
    shortCode: 'EW-NET',
    rpCost: 240,
    requires: 'dipole_drive',
    summary: 'Yüksek RP ödüllü Ağır Kruvazör Konvoyu ve Büyük Bombardıman Filosu görevlerini radara düşürür.',
    effects: { eliteContacts: true, rpBonusMult: 1.2 },
  },

  // --- AIRCRAFT MODIFICATIONS (Hangar) ---
  {
    id: 'octane_150',
    category: 'aircraft_mod',
    tier: 1,
    name: '150 Oktan Yakıt Enjeksiyonu',
    shortCode: '150-OCT',
    rpCost: 120,
    requires: null,
    summary: 'Tüm uçakların seyir ve tam gaz hızını +%14 artırır.',
    effects: { speedMult: 1.14 },
  },
  {
    id: 'armored_cockpit',
    category: 'aircraft_mod',
    tier: 1,
    name: 'Zırhlı Kokpit Plakası',
    shortCode: 'ARM-PLT',
    rpCost: 150,
    requires: null,
    summary: 'Gövde dayanıklılığına +30 HP ekler, uçaksavar hasarını azaltır.',
    effects: { bonusHp: 30 },
  },
  {
    id: 'wing_m2_ammo',
    category: 'aircraft_mod',
    tier: 2,
    name: 'M2 Çift Kanat Mühimmatı',
    shortCode: 'M2-APIT',
    rpCost: 180,
    requires: 'octane_150',
    summary: 'Makineli tüfek hasarını +%25 artırır, bomba dolum süresini %20 kısaltır.',
    effects: { gunDamageMult: 1.25, bombCooldownMult: 0.8 },
  },

  // --- NEW AIRCRAFT RESEARCH (Hangar Tech Tree) ---
  {
    id: 'yildirim_f52',
    category: 'aircraft',
    tier: 2,
    name: 'Yıldırım F-52 (1950\'ler Erken Jet)',
    shortCode: 'F-52 JET',
    rpCost: 420,
    requires: null,
    summary: '1950\'ler yüksek hızlı ok kanatlı erken jet. Art yakıcı motor ve ağır top bataryasıyla Hangarda açılır.',
    effects: { unlocksAircraft: 'yildirim_f52' },
  },
];

export const FLIGHT = {
  maxPitchRad: (50 * Math.PI) / 180,
  minPitchRad: (-55 * Math.PI) / 180,
  maxBankRad: (52 * Math.PI) / 180,
  gravity: 36,
  bombBlastRadius: 22,
  seaSkimWarnAltitude: 9,
  seaSkimBounceAltitude: 2.2,
  combatZoneWarnRadius: 540,
  combatZoneMaxRadius: 680,
  maxAltitude: 240,
};

export const WORLD = {
  oceanSize: 2800,
  skyRadius: 1800,
  waterLevel: 0,
};
