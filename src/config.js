// Central configuration: Authentic 1935-1946 Multi-Nation WWII Aircraft Roster (5 Nations),
// War Thunder RP Modifications & Research Tree, 16km theaters, and flight physics.

import fleetManifest from './data/fleetManifest.json';

export const COLORS = {
  deepNavy: '#0D1B2A',
  steelPanel: '#171E26',
  sunsetCoral: '#FF6B4A',
  amberGold: '#FFB86C',
  phosphorGreen: '#45E68B',
  brass: '#D4A359',
  dangerRed: '#D94336',
  warmPaper: '#E6E2D6',
  rpBlue: '#5AB4FF',

  hex: {
    deepNavy: 0x0d1b2a,
    steelPanel: 0x171e26,
    sunsetCoral: 0xff6b4a,
    amberGold: 0xffb86c,
    phosphorGreen: 0x45e68b,
    brass: 0xd4a359,
    dangerRed: 0xd94336,
    warmPaper: 0xe6e2d6,
    oliveDrab: 0x4b5842,
    gunmetal: 0x394452,
    silverJet: 0xcbd5e1,
    cloudWarm: 0xf0c9ad,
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
  AIRFIELD_DEFENSE: 'AIRFIELD_DEFENSE',
  NAVAL_STRIKE: 'NAVAL_STRIKE',
  CAS_GROUND: 'CAS_GROUND',
  AIR_INTERCEPT: 'AIR_INTERCEPT',
  DEPOT_RAID: 'DEPOT_RAID',
};

// Authentic 1940s Luftwaffe Roster (FlightGear GPLv2 models with painted WWII camouflages)
export const AIRCRAFT_CATALOG = {
  bf109_g14: {
    id: 'bf109_g14',
    name: 'Bf 109 G-14',
    designation: 'Messerschmitt Bf 109 G-14',
    engine: 'Daimler-Benz DB 605AM (1,800 PS)',
    histMaxKmh: 668,
    histClimbMs: 21.0,
    histManeuver: 86,
    histFirepower: 72,
    nation: 'Germany',
    flag: 'DE',
    year: 1944,
    br: '5.3',
    role: 'Air Superiority Fighter',
    type: 'prop',
    unlockedByDefault: true,
    researchId: null,
    modelKey: 'bf109_g14',
    armament: '1x 20mm MG 151/20, 2x 13mm MG 131, 1x SC 250 Bomb',
    description:
      'Iconic late-war Gustav interceptor featuring mottled Stalingrad-style camo, agile climb rate, and centerline bomb mount.',
    stats: {
      cruiseSpeed: 54,
      minSpeed: 29,
      maxSpeed: 88,
      boostSpeed: 73,
      rollRate: 2.5,
      pitchRate: 1.55,
      maxHp: 100,
      bombCooldown: 1.7,
      gunDamage: 22,
      gunFireRate: 0.095,
    },
    realistic: {
      massKg: 3150,
      cruiseKmh: 330,
      maxLevelKmh: 475,
      wepKmh: 515,
      stallKmh: 144,
      rotateKmh: 160,
      rollRate: 1.75,
      pitchRate: 0.88,
    },
  },
  fw190_a8: {
    id: 'fw190_a8',
    name: 'Fw 190 A-8',
    designation: 'Focke-Wulf Fw 190 A-8',
    engine: 'BMW 801 D-2 14-Cyl Radial (1,700 PS)',
    histMaxKmh: 652,
    histClimbMs: 15.0,
    histManeuver: 82,
    histFirepower: 90,
    nation: 'Germany',
    flag: 'DE',
    year: 1944,
    br: '5.0',
    role: 'Heavy Radial Fighter-Bomber',
    type: 'prop',
    unlockedByDefault: true,
    researchId: null,
    modelKey: 'fw190_a8',
    armament: '4x 20mm MG 151/20, 2x 13mm MG 131, 1x SC 500 Bomb',
    description:
      'Radial-engined Butcher Bird with blinding roll rate, four wing-root 20mm cannons, and rugged armored fuselage.',
    stats: {
      cruiseSpeed: 56,
      minSpeed: 30,
      maxSpeed: 91,
      boostSpeed: 76,
      rollRate: 2.95,
      pitchRate: 1.5,
      maxHp: 118,
      bombCooldown: 1.5,
      gunDamage: 27,
      gunFireRate: 0.09,
    },
    realistic: {
      massKg: 3900,
      cruiseKmh: 345,
      maxLevelKmh: 490,
      wepKmh: 530,
      stallKmh: 150,
      rotateKmh: 165,
      rollRate: 2.15,
      pitchRate: 0.84,
    },
  },
  ju87_stuka: {
    id: 'ju87_stuka',
    name: 'Ju 87 B-2 Stuka',
    designation: 'Junkers Ju 87 B-2 Stuka',
    engine: 'Junkers Jumo 211Da V12 (1,200 PS)',
    histMaxKmh: 390,
    histClimbMs: 8.5,
    histManeuver: 62,
    histFirepower: 76,
    nation: 'Germany',
    flag: 'DE',
    year: 1941,
    br: '1.7',
    role: 'Inverted-Gull Dive Bomber',
    type: 'prop',
    unlockedByDefault: true,
    researchId: null,
    modelKey: 'ju87_stuka',
    armament: '2x 7.92mm MG 17, 1x 500 kg + 2x 50 kg SC Bombs',
    description:
      'Classic inverted-gull-wing dive bomber built for pinpoint coastal shipping strikes with rapid bomb cycling.',
    stats: {
      cruiseSpeed: 46,
      minSpeed: 25,
      maxSpeed: 76,
      boostSpeed: 62,
      rollRate: 1.9,
      pitchRate: 1.65,
      maxHp: 130,
      bombCooldown: 1.15,
      gunDamage: 16,
      gunFireRate: 0.11,
    },
    realistic: {
      massKg: 4250,
      cruiseKmh: 285,
      maxLevelKmh: 395,
      wepKmh: 430,
      stallKmh: 128,
      rotateKmh: 148,
      rollRate: 1.32,
      pitchRate: 0.92,
    },
  },
  do335_pfeil: {
    id: 'do335_pfeil',
    name: 'Do 335 A-0 Pfeil',
    designation: 'Dornier Do 335 A-0 Pfeil',
    engine: '2× Daimler-Benz DB 603A (3,500 PS)',
    histMaxKmh: 763,
    histClimbMs: 18.5,
    histManeuver: 68,
    histFirepower: 94,
    nation: 'Germany',
    flag: 'DE',
    year: 1945,
    br: '4.3',
    role: 'Push-Pull Heavy Interceptor',
    type: 'prop',
    unlockedByDefault: false,
    researchId: 'do335_pfeil',
    modelKey: 'do335_pfeil',
    armament: '1x 30mm MK 103, 2x 20mm MG 151, 2x SC 250 Bombs',
    description:
      'Tandem push-pull twin-engine piston speedster delivering deadly centerline 30mm bomber-shredding firepower.',
    stats: {
      cruiseSpeed: 64,
      minSpeed: 34,
      maxSpeed: 102,
      boostSpeed: 86,
      rollRate: 2.35,
      pitchRate: 1.52,
      maxHp: 135,
      bombCooldown: 1.35,
      gunDamage: 32,
      gunFireRate: 0.095,
    },
    realistic: {
      massKg: 7400,
      cruiseKmh: 380,
      maxLevelKmh: 535,
      wepKmh: 575,
      stallKmh: 158,
      rotateKmh: 172,
      rollRate: 1.58,
      pitchRate: 0.78,
    },
  },
  me262_schwalbe: {
    id: 'me262_schwalbe',
    name: 'Me 262 A-1a',
    designation: 'Messerschmitt Me 262 A-1a',
    engine: '2× Junkers Jumo 004B Turbojets',
    histMaxKmh: 870,
    histClimbMs: 20.0,
    histManeuver: 74,
    histFirepower: 98,
    nation: 'Germany',
    flag: 'DE',
    year: 1944,
    br: '7.0',
    role: 'Early Twin-Jet Interceptor',
    type: 'jet',
    unlockedByDefault: false,
    researchId: 'me262_schwalbe',
    modelKey: 'me262_schwalbe',
    armament: '4x 30mm MK 108 Cannons, 2x SC 250 Bombs',
    description:
      'World’s first operational jet fighter (1944) powered by twin Jumo 004 turbojets and four nose-mounted 30mm cannons.',
    stats: {
      cruiseSpeed: 72,
      minSpeed: 38,
      maxSpeed: 116,
      boostSpeed: 96,
      rollRate: 2.6,
      pitchRate: 1.62,
      maxHp: 125,
      bombCooldown: 1.3,
      gunDamage: 36,
      gunFireRate: 0.085,
    },
    realistic: {
      massKg: 6400,
      cruiseKmh: 420,
      maxLevelKmh: 590,
      wepKmh: 635,
      stallKmh: 162,
      rotateKmh: 175,
      rollRate: 1.68,
      pitchRate: 0.85,
    },
  },
};

// --- Playable WW2 Nations (5 Nations) ---
export const NATIONS = {
  USA: { id: 'USA', label: 'USA', flag: 'US', air: 'USAAF / US NAVY' },
  Germany: { id: 'Germany', label: 'Germany', flag: 'DE', air: 'LUFTWAFFE' },
  'Great Britain': { id: 'Great Britain', label: 'Great Britain', flag: 'GB', air: 'ROYAL AIR FORCE' },
  Japan: { id: 'Japan', label: 'Japan', flag: 'JP', air: 'IJN / IJA AIR SERVICE' },
  USSR: { id: 'USSR', label: 'USSR', flag: 'SU', air: 'VVS RED AIR FORCE' },
};
export const NATION_ORDER = ['USA', 'Germany', 'Great Britain', 'Japan', 'USSR'];

export const ROLE_SHORT_LABELS = {
  fighter: 'FTR',
  heavy_fighter: 'HVY',
  bomber: 'BMB',
  patrol: 'PTR',
  jet: 'JET',
};

function deriveOrdnance(roleClass) {
  if (roleClass === 'bomber') return { bombSalvo: 3, bombDamage: 145, blastMult: 1.35 };
  if (roleClass === 'patrol') return { bombSalvo: 2, bombDamage: 130, blastMult: 1.25 };
  if (roleClass === 'heavy_fighter') return { bombSalvo: 2, bombDamage: 120, blastMult: 1.1 };
  return { bombSalvo: 1, bombDamage: 115, blastMult: 1.0 };
}

// Compact factory: derives arcade stats from historical numbers (same scale as the German roster).
function mkCraft(c) {
  const k = 0.1317;
  const maxSpeed = Math.round(c.histMaxKmh * k);
  return {
    id: c.id,
    name: c.name,
    designation: c.designation,
    engine: c.engine,
    histMaxKmh: c.histMaxKmh,
    histClimbMs: c.histClimbMs,
    histManeuver: c.histManeuver,
    histFirepower: c.histFirepower,
    nation: c.nation,
    flag: NATIONS[c.nation].flag,
    year: c.year,
    br: c.br,
    role: c.role,
    type: 'prop',
    unlockedByDefault: Boolean(c.unlocked),
    researchId: c.unlocked ? null : c.id,
    modelKey: c.id,
    armament: c.armament,
    offensive: c.offensive,
    secondary: c.secondary,
    belt: c.belt,
    description: c.description,
    stats: {
      cruiseSpeed: Math.round(maxSpeed * 0.62),
      minSpeed: Math.round(maxSpeed * 0.33),
      maxSpeed,
      boostSpeed: Math.round(maxSpeed * 0.83),
      rollRate: c.roll,
      pitchRate: c.pitch,
      maxHp: c.hp,
      bombCooldown: c.bombCd || 1.5,
      gunDamage: c.dmg,
      gunFireRate: c.rate,
    },
    realistic: {
      massKg: c.mass,
      cruiseKmh: c.cruise,
      maxLevelKmh: c.maxLevel,
      wepKmh: c.maxLevel + 40,
      stallKmh: c.stall,
      rotateKmh: c.stall + 20,
      rollRate: c.rollR,
      pitchRate: c.pitchR,
    },
  };
}

const NEW_CRAFT = [
  {
    id: 'hurricane_mk2', name: 'Hurricane Mk IIb', designation: 'Hawker Hurricane Mk IIb',
    engine: 'Rolls-Royce Merlin XX V12 (1,185 hp)', nation: 'Great Britain', year: 1941, br: '2.3',
    role: 'Rugged Fabric-Wing Fighter', unlocked: true,
    histMaxKmh: 550, histClimbMs: 13.0, histManeuver: 80, histFirepower: 78,
    armament: '12x 7.7mm Browning Mk II', offensive: '12× 7.7mm Browning Mk II', secondary: 'No secondary load', belt: 'Ball / AP-Incendiary',
    description: 'Battle of Britain workhorse with a sturdy tube-and-fabric airframe and a massed battery of twelve rifle-calibre Brownings.',
    roll: 2.0, pitch: 1.5, hp: 120, dmg: 12, rate: 0.075, mass: 3400, cruise: 300, maxLevel: 440, stall: 130, rollR: 1.55, pitchR: 0.82,
  },
  {
    id: 'spitfire_mk9', name: 'Spitfire Mk IX', designation: 'Supermarine Spitfire Mk IX',
    engine: 'Rolls-Royce Merlin 61 V12 (1,565 hp)', nation: 'Great Britain', year: 1943, br: '4.3',
    role: 'High-Altitude Interceptor',
    histMaxKmh: 657, histClimbMs: 16.5, histManeuver: 88, histFirepower: 74,
    armament: '2x 20mm Hispano Mk II, 4x 7.7mm Browning', offensive: '2× 20mm Hispano + 4× 7.7mm Browning', secondary: '1× 500 lb Bomb', belt: 'HE / AP-I mixed',
    description: 'Elliptical-wing Merlin 61 interceptor combining superb turn rate with a two-stage supercharged climb.',
    roll: 2.6, pitch: 1.6, hp: 105, dmg: 22, rate: 0.09, mass: 3400, cruise: 340, maxLevel: 480, stall: 135, rollR: 1.9, pitchR: 0.9,
  },
  {
    id: 'f4u_corsair', name: 'F4U-1D Corsair', designation: 'Vought F4U-1D Corsair',
    engine: 'Pratt & Whitney R-2800-8W Double Wasp (2,250 hp)', nation: 'USA', year: 1944, br: '3.7',
    role: 'Inverted Gull-Wing Carrier Fighter', unlocked: true,
    histMaxKmh: 718, histClimbMs: 15.0, histManeuver: 76, histFirepower: 88,
    armament: '6x 12.7mm M2 Browning', offensive: '6× 12.7mm M2 Browning', secondary: '2× 1,000 lb Bombs', belt: 'AP / API / Tracer',
    description: 'Gull-winged Pacific carrier brawler: big R-2800, heavy .50 cal punch and excellent dive speed.',
    roll: 2.5, pitch: 1.45, hp: 128, dmg: 20, rate: 0.085, mass: 5300, cruise: 350, maxLevel: 500, stall: 150, rollR: 1.8, pitchR: 0.8,
  },
  {
    id: 'p47_thunderbolt', name: 'P-47D Thunderbolt', designation: 'Republic P-47D-30 Thunderbolt',
    engine: 'Pratt & Whitney R-2800-59 Double Wasp (2,300 hp)', nation: 'USA', year: 1944, br: '4.7',
    role: 'Heavy Turbo-Radial Fighter-Bomber',
    histMaxKmh: 690, histClimbMs: 13.5, histManeuver: 66, histFirepower: 92,
    armament: '8x 12.7mm M2 Browning', offensive: '8× 12.7mm M2 Browning', secondary: '2× 1,000 lb Bombs + 10 HVAR', belt: 'API / Tracer',
    description: 'The Jug: eight wing-mounted .50 cals, a turbo-charged R-2800 and legendary ruggedness for ground attack.',
    roll: 2.2, pitch: 1.35, hp: 150, dmg: 20, rate: 0.08, bombCd: 1.4, mass: 7800, cruise: 360, maxLevel: 505, stall: 160, rollR: 1.5, pitchR: 0.72,
  },
  {
    id: 'a6m2_zero', name: 'A6M2 Zero', designation: 'Mitsubishi A6M2 Type 0 Model 21',
    engine: 'Nakajima Sakae 12 14-Cyl Radial (950 hp)', nation: 'Japan', year: 1941, br: '3.3',
    role: 'Light Carrier Fighter', unlocked: true,
    histMaxKmh: 534, histClimbMs: 15.7, histManeuver: 96, histFirepower: 60,
    armament: '2x 20mm Type 99, 2x 7.7mm Type 97', offensive: '2× 20mm Type 99 + 2× 7.7mm Type 97', secondary: '2× 60 kg Bombs', belt: 'HE / Tracer',
    description: 'Feather-light long-range carrier fighter with unmatched low-speed turning and light structure.',
    roll: 2.9, pitch: 1.7, hp: 90, dmg: 18, rate: 0.095, bombCd: 1.6, mass: 2400, cruise: 300, maxLevel: 430, stall: 110, rollR: 2.3, pitchR: 1.0,
  },
  {
    id: 'ki84_hayate', name: 'Ki-84 Hayate', designation: 'Nakajima Ki-84-Ia Hayate "Frank"',
    engine: 'Nakajima Ha-45 Homare 18-Cyl Radial (1,900 hp)', nation: 'Japan', year: 1944, br: '4.7',
    role: 'Late-War Army Fighter',
    histMaxKmh: 624, histClimbMs: 19.0, histManeuver: 84, histFirepower: 74,
    armament: '2x 20mm Ho-5, 2x 12.7mm Ho-103', offensive: '2× 20mm Ho-5 + 2× 12.7mm Ho-103', secondary: '2× 250 kg Bombs', belt: 'HE / AP-I',
    description: "Japan's best army fighter of the war: strong radial, hard-hitting cannons and a real climb advantage.",
    roll: 2.6, pitch: 1.55, hp: 108, dmg: 22, rate: 0.09, bombCd: 1.5, mass: 3700, cruise: 340, maxLevel: 480, stall: 140, rollR: 1.9, pitchR: 0.88,
  },
];
for (const c of NEW_CRAFT) AIRCRAFT_CATALOG[c.id] = mkCraft(c);

// Offensive / secondary / belt labels for the original German roster (Modifications strip)
Object.assign(AIRCRAFT_CATALOG.bf109_g14, { offensive: '1× 20mm MG 151/20 + 2× 13mm MG 131', secondary: '1× SC 250 Bomb', belt: 'Minengeschoss / AP-I' });
Object.assign(AIRCRAFT_CATALOG.fw190_a8, { offensive: '4× 20mm MG 151/20 + 2× 13mm MG 131', secondary: '1× SC 500 Bomb', belt: 'Minengeschoss / AP-I' });
Object.assign(AIRCRAFT_CATALOG.ju87_stuka, { offensive: '2× 7.92mm MG 17', secondary: '1× SC 500 + 2× SC 50 Bombs', belt: 'Ball / Tracer' });
Object.assign(AIRCRAFT_CATALOG.do335_pfeil, { offensive: '1× 30mm MK 103 + 2× 20mm MG 151', secondary: '2× SC 250 Bombs', belt: 'HE / AP-T' });
Object.assign(AIRCRAFT_CATALOG.me262_schwalbe, { offensive: '4× 30mm MK 108', secondary: '2× SC 250 Bombs', belt: 'Minengeschoss HE' });

export const AIRCRAFT_ORDER = [
  'f4u_corsair',
  'p47_thunderbolt',
  'bf109_g14',
  'fw190_a8',
  'ju87_stuka',
  'do335_pfeil',
  'me262_schwalbe',
  'hurricane_mk2',
  'spitfire_mk9',
  'a6m2_zero',
  'ki84_hayate',
];

// Visual Tech Tree layout (rank band, branch column, prerequisite aircraft for the vertical arrow)
export const TREE_BRANCHES = ['Fighters & Interceptors', 'Heavy Fighters & Attackers', 'Bombers & Maritime Patrol'];
export const TECH_TREE_LAYOUT = {
  USA: [],
  Germany: [],
  'Great Britain': [],
  Japan: [],
  USSR: [],
};

// Merge every verified aircraft from src/data/fleetManifest.json into catalog, order, tree & RP nodes
const dynamicResearchNodes = [];
function derivePhysicsForManifest(m) {
  const rc = m.roleClass || 'fighter';
  const mass = m.massKg || 4000;
  const maxLevel = Math.round(Math.min(640, Math.max(290, m.histMaxKmh * 0.76)));
  const stall = rc === 'bomber' || rc === 'patrol' ? 128 : rc === 'jet' ? 162 : Math.round(115 + Math.min(45, mass / 200));
  const rollR = rc === 'bomber' ? 0.65 : rc === 'patrol' ? 0.58 : rc === 'heavy_fighter' ? 1.25 : rc === 'jet' ? 1.65 : 1.85;
  const pitchR = rc === 'bomber' ? 0.45 : rc === 'patrol' ? 0.42 : rc === 'heavy_fighter' ? 0.7 : rc === 'jet' ? 0.85 : 0.9;
  return {
    massKg: mass,
    cruiseKmh: Math.round(maxLevel * 0.72),
    maxLevelKmh: maxLevel,
    wepKmh: maxLevel + 40,
    maxDiveKmh: m.maxDiveKmh || Math.round(maxLevel * 1.32),
    stallKmh: stall,
    rotateKmh: stall + 18,
    rollRate: rollR,
    pitchRate: pitchR,
    thrustScale: m.thrustScale || (rc === 'bomber' ? 0.76 : rc === 'patrol' ? 0.72 : rc === 'jet' ? 1.14 : 1.0),
  };
}

for (const m of fleetManifest.aircraft || []) {
  const rc = m.roleClass || 'fighter';
  const isJet = rc === 'jet';
  const ord = deriveOrdnance(rc);
  const realPhys = derivePhysicsForManifest(m);

  if (AIRCRAFT_CATALOG[m.id]) {
    const unlockedNow = Boolean(m.unlockedByDefault || AIRCRAFT_CATALOG[m.id].unlockedByDefault);
    Object.assign(AIRCRAFT_CATALOG[m.id], {
      roleClass: rc,
      gearType: m.gearType || 'taildragger',
      audioProfile: m.audioProfile || AIRCRAFT_CATALOG[m.id].audioProfile,
      hasAuthenticCockpit: Boolean(m.cockpitUrl),
      cockpitUrl: m.cockpitUrl || null,
      ordnance: ord,
      realSpanM: m.realSpanM || 12,
      unlockedByDefault: unlockedNow,
      researchId: unlockedNow ? null : AIRCRAFT_CATALOG[m.id].researchId,
      realistic: { ...AIRCRAFT_CATALOG[m.id].realistic, maxDiveKmh: realPhys.maxDiveKmh, thrustScale: realPhys.thrustScale },
    });
  } else {
    const maxSpeed = Math.round((m.histMaxKmh || 550) * 0.1317);
    AIRCRAFT_CATALOG[m.id] = {
      id: m.id,
      name: m.name,
      designation: m.designation,
      engine: m.engine,
      histMaxKmh: m.histMaxKmh,
      histClimbMs: m.histClimbMs,
      histManeuver: m.histManeuver,
      histFirepower: m.histFirepower,
      nation: m.nation,
      flag: NATIONS[m.nation]?.flag || 'XX',
      year: m.year,
      br: m.br,
      role: m.role,
      roleClass: rc,
      gearType: m.gearType || 'taildragger',
      audioProfile: m.audioProfile || 'radial',
      hasAuthenticCockpit: Boolean(m.cockpitUrl),
      cockpitUrl: m.cockpitUrl || null,
      ordnance: ord,
      realSpanM: m.realSpanM || 12,
      type: isJet ? 'jet' : 'prop',
      unlockedByDefault: Boolean(m.unlockedByDefault),
      researchId: m.unlockedByDefault ? null : m.id,
      modelKey: m.id,
      armament: m.armament,
      offensive: m.armament,
      secondary: rc === 'bomber' || rc === 'patrol' ? 'Bomb / Torpedo Bay' : 'Centerline Hardpoint',
      belt: isJet ? 'HE-I / AP-T' : 'Universal / Tracer',
      description: `${m.designation} (${m.year}) — ${m.role} sourced from FlightGear FGAddon.`,
      stats: {
        cruiseSpeed: Math.round(maxSpeed * 0.62),
        minSpeed: Math.round(maxSpeed * 0.33),
        maxSpeed,
        boostSpeed: Math.round(maxSpeed * 0.83),
        rollRate: rc === 'bomber' ? 1.15 : rc === 'patrol' ? 1.0 : rc === 'heavy_fighter' ? 1.9 : 2.55,
        pitchRate: rc === 'bomber' ? 0.95 : rc === 'patrol' ? 0.85 : rc === 'heavy_fighter' ? 1.3 : 1.55,
        maxHp: rc === 'bomber' ? 220 : rc === 'patrol' ? 200 : rc === 'heavy_fighter' ? 148 : isJet ? 128 : 110,
        bombCooldown: rc === 'bomber' ? 1.15 : rc === 'patrol' ? 1.3 : 1.5,
        gunDamage: rc === 'heavy_fighter' || isJet ? 28 : rc === 'bomber' ? 20 : 21,
        gunFireRate: isJet ? 0.085 : 0.095,
      },
      realistic: realPhys,
    };
  }

  if (!AIRCRAFT_ORDER.includes(m.id)) AIRCRAFT_ORDER.push(m.id);
  const nationLayout = TECH_TREE_LAYOUT[m.nation] || (TECH_TREE_LAYOUT[m.nation] = []);
  if (!nationLayout.some((e) => e.id === m.id)) {
    nationLayout.push({
      id: m.id,
      rank: m.rank || 1,
      col: m.col ?? (rc === 'bomber' || rc === 'patrol' ? 2 : rc === 'heavy_fighter' ? 1 : 0),
      prev: m.prev || null,
    });
  }
  if (!AIRCRAFT_CATALOG[m.id].unlockedByDefault && m.rpCost > 0) {
    dynamicResearchNodes.push({
      id: m.id,
      category: 'aircraft',
      tier: m.rank || 2,
      name: `${m.name} (${m.year})`,
      shortCode: m.name.split(' ')[0].toUpperCase(),
      rpCost: m.rpCost,
      requires: null,
      unlocksAircraftId: m.id,
      summary: `Unlocks ${m.designation} (${m.role}).`,
      effects: { unlocksAircraft: m.id },
    });
  }
}

// Reorder AIRCRAFT_ORDER cleanly by nation + rank + br
AIRCRAFT_ORDER.sort((aId, bId) => {
  const a = AIRCRAFT_CATALOG[aId];
  const b = AIRCRAFT_CATALOG[bId];
  const na = NATION_ORDER.indexOf(a.nation);
  const nb = NATION_ORDER.indexOf(b.nation);
  if (na !== nb) return na - nb;
  const rDiff = (parseFloat(a.br) || 1) - (parseFloat(b.br) || 1);
  if (rDiff !== 0) return rDiff;
  return a.year - b.year;
});

// War Thunder-style discrete RP Modifications & 1940s Luftwaffe Research Tree
export const RESEARCH_TREE = [
  // --- MODIFICATIONS MATRIX (col 0-1 Flight performance, 2-3 Survivability, 4-5 Weaponry; Tiers I-IV) ---
  {
    id: 'fuselage_repair', category: 'flight', tier: 1, col: 0, name: 'Fuselage repair', shortCode: 'FUS-I', rpCost: 110, requires: null,
    summary: 'Restores riveted skin integrity (+15 Hull HP).',
    effects: { bonusHp: 15 },
  },
  {
    id: 'airframe', category: 'flight', tier: 2, col: 0, name: 'Airframe', shortCode: 'AIR-II', rpCost: 140, requires: 'fuselage_repair',
    summary: 'Cleaner airframe lines and stiffer spars (+3% handling).',
    effects: { maneuverMult: 1.03 },
  },
  {
    id: 'wings_repair', category: 'flight', tier: 3, col: 0, name: 'Wings repair', shortCode: 'WNG-III', rpCost: 170, requires: 'airframe',
    summary: 'Re-skinned wing panels (+10 Hull HP).',
    effects: { bonusHp: 10 },
  },
  {
    id: 'cover', category: 'flight', tier: 4, col: 0, name: 'Cover', shortCode: 'CVR-IV', rpCost: 200, requires: 'wings_repair',
    summary: 'Smoothed fabric/panel cover (+6 Hull HP).',
    effects: { bonusHp: 6 },
  },
  {
    id: 'radiator', category: 'flight', tier: 1, col: 1, name: 'Radiator', shortCode: 'RAD-I', rpCost: 120, requires: null,
    summary: 'Improves engine cooling for sustained cruise (+8% Speed).',
    effects: { speedMult: 1.08 },
  },
  {
    id: 'compressor', category: 'flight', tier: 2, col: 1, name: 'Compressor', shortCode: 'COMP-II', rpCost: 160, requires: 'radiator',
    summary: 'Supercharger boost for climb & turn authority (+10% Pitch & Roll).',
    effects: { maneuverMult: 1.1 },
  },
  {
    id: 'engine_mod', category: 'flight', tier: 3, col: 1, name: 'Engine', shortCode: 'ENG-III', rpCost: 190, requires: 'compressor',
    summary: 'Tuned power plant (+3% Speed).',
    effects: { speedMult: 1.03 },
  },
  {
    id: 'engine_injection', category: 'flight', tier: 4, col: 1, name: 'Engine injection', shortCode: 'INJ-IV', rpCost: 230, requires: 'engine_mod',
    summary: 'Water-methanol / boost injection (+8% WEP Speed).',
    effects: { speedMult: 1.08 },
  },
  {
    id: 'armor_plating', category: 'survivability', tier: 1, col: 2, name: 'Airframe armor', shortCode: 'ARM-I', rpCost: 120, requires: null,
    summary: 'Armour plating behind the cockpit (+10 Hull HP).',
    effects: { bonusHp: 10 },
  },
  {
    id: 'pilot_armor', category: 'survivability', tier: 2, col: 2, name: 'Cockpit armor', shortCode: 'ARM-II', rpCost: 150, requires: 'armor_plating',
    summary: 'Thicker windscreen & head armour (+8 Hull HP).',
    effects: { bonusHp: 8 },
  },
  {
    id: 'sealed_tanks', category: 'survivability', tier: 2, col: 3, name: 'Self-sealing fuel tanks', shortCode: 'TNK-II', rpCost: 150, requires: null,
    summary: 'Rubber-lined tanks resist fire (+8 Hull HP).',
    effects: { bonusHp: 8 },
  },
  {
    id: 'fire_suppress', category: 'survivability', tier: 3, col: 3, name: 'Fire suppression', shortCode: 'FIR-III', rpCost: 180, requires: 'sealed_tanks',
    summary: 'Engine bay extinguisher (+6 Hull HP).',
    effects: { bonusHp: 6 },
  },
  {
    id: 'offensive_belts', category: 'weaponry', tier: 1, col: 4, name: 'Offensive belts', shortCode: 'BELT-I', rpCost: 130, requires: null,
    summary: 'HE / AP-I tracer belts (+25% Gun Damage).',
    effects: { gunDamageMult: 1.25 },
  },
  {
    id: 'new_guns', category: 'weaponry', tier: 2, col: 4, name: 'New cannons / MGs', shortCode: 'GUN-II', rpCost: 170, requires: 'offensive_belts',
    summary: 'Improved barrels and feed (+12% Gun Damage).',
    effects: { gunDamageMult: 1.12 },
  },
  {
    id: 'sc_500_rack', category: 'weaponry', tier: 1, col: 5, name: 'Bomb rack', shortCode: 'RACK-I', rpCost: 140, requires: null,
    summary: 'Streamlined shackles (-22% Bomb Reload) and a wider blast aid.',
    effects: { bombCooldownMult: 0.78, reticleAssistMult: 1.18 },
  },
  {
    id: 'heavy_ordnance', category: 'weaponry', tier: 2, col: 5, name: 'Heavy ordnance', shortCode: 'ORD-II', rpCost: 180, requires: 'sc_500_rack',
    summary: 'Heavier bombs, faster arming (-10% Bomb Reload).',
    effects: { bombCooldownMult: 0.9 },
  },

  // --- RADAR TENT RESEARCH ---
  {
    id: 'scr270_antenna',
    category: 'radar',
    tier: 1,
    name: 'Freya Long-Range Array',
    shortCode: 'FREYA',
    rpCost: 140,
    requires: null,
    summary: 'Expands early-warning radar range (+35%) across the mainland chart.',
    effects: { radarRangeMult: 1.35 },
  },
  {
    id: 'dipole_drive',
    category: 'radar',
    tier: 1,
    name: 'Rotary Dipole Drive',
    shortCode: 'DIPOLE',
    rpCost: 140,
    requires: null,
    summary: 'Increases radar sweep RPM (+40%) and phosphor persistence.',
    effects: { radarSweepMult: 1.4, blipFadeBonus: 1.4 },
  },
  {
    id: 'iff_decoder',
    category: 'radar',
    tier: 2,
    name: 'FuG 25a IFF Decoder',
    shortCode: 'FUG-25A',
    rpCost: 190,
    requires: 'scr270_antenna',
    summary: 'Decodes exact enemy fleet composition on the table chart (+20% RP Reward).',
    effects: { iffIntel: true, rpBonusMult: 1.2, reticleAssistMult: 1.15 },
  },

  // --- MULTI-NATION AIRCRAFT RESEARCH ---
  {
    id: 'do335_pfeil', category: 'aircraft', tier: 3, name: 'Do 335 A-0 Pfeil (1945)', shortCode: 'DO-335', rpCost: 320, requires: null,
    summary: 'Unlocks the push-pull Do 335 Pfeil heavy fighter.',
    effects: { unlocksAircraft: 'do335_pfeil' },
  },
  {
    id: 'me262_schwalbe', category: 'aircraft', tier: 3, name: 'Me 262 A-1a Schwalbe (1944)', shortCode: 'ME-262', rpCost: 460, requires: 'do335_pfeil',
    summary: 'Unlocks the twin-jet Me 262 interceptor.',
    effects: { unlocksAircraft: 'me262_schwalbe' },
  },
  {
    id: 'spitfire_mk9', category: 'aircraft', tier: 3, name: 'Spitfire Mk IX (1943)', shortCode: 'SPIT-IX', rpCost: 260, requires: null,
    summary: 'Unlocks the Merlin 61 Spitfire Mk IX.',
    effects: { unlocksAircraft: 'spitfire_mk9' },
  },
  {
    id: 'p47_thunderbolt', category: 'aircraft', tier: 3, name: 'P-47D Thunderbolt (1944)', shortCode: 'P-47D', rpCost: 300, requires: null,
    summary: 'Unlocks the eight-gun P-47D Thunderbolt.',
    effects: { unlocksAircraft: 'p47_thunderbolt' },
  },
  {
    id: 'ki84_hayate', category: 'aircraft', tier: 3, name: 'Ki-84 Hayate (1944)', shortCode: 'KI-84', rpCost: 300, requires: null,
    summary: 'Unlocks the Ki-84 Hayate army fighter.',
    effects: { unlocksAircraft: 'ki84_hayate' },
  },
];

// Append dynamically harvested aircraft research nodes without duplicating existing static ones
const _staticNodeIds = new Set(RESEARCH_TREE.map((n) => n.id));
for (const dn of dynamicResearchNodes) {
  if (!_staticNodeIds.has(dn.id)) {
    RESEARCH_TREE.push(dn);
    _staticNodeIds.add(dn.id);
  }
}

export const FLIGHT = {
  maxPitchRad: (62 * Math.PI) / 180,
  minPitchRad: (-62 * Math.PI) / 180,
  maxBankRad: (74 * Math.PI) / 180,
  gravity: 9.81,
  bombGravity: 24.0,
  bombBlastRadius: 38,
  seaSkimWarnAltitude: 18,
  seaSkimBounceAltitude: 2.5,
  combatZoneWarnRadius: 7400,
  combatZoneMaxRadius: 7900,
  maxAltitude: 4200,
};

export const WORLD = {
  theaterSize: 16000,
  halfTheater: 8000,
  mapSize: 16000,
  oceanSize: 32000,
  skyRadius: 15000,
  waterLevel: 0,
  runwayPos: { x: 0, z: 5500 },
  runwayLength: 1200,
  runwayWidth: 60,
  airfieldPos: { x: 0, z: 5500 },
  airfieldY: 18.0,
};
