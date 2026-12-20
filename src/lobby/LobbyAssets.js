// Smart Lobby GLTFLoader with automatic cohesive low-poly/PS1 procedural fallbacks
// plus real-time 1940s camouflage paint & tactical emblem system for player aircraft.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';
import { getPsxTextures, pixelateExistingTexture } from '../vfx/psxTextures.js';
import { repairZeroNormals } from '../core/assets.js';

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
const fgTexLoader = new THREE.TextureLoader();
const templateCache = new Map();
const pendingLoads = new Map();
const liveryTexCache = new Map();

function psxFallbackMat(color, map = null, opts = {}) {
  return applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color,
      map,
      roughness: opts.roughness ?? 0.9,
      metalness: opts.metalness ?? 0.08,
      flatShading: opts.flatShading ?? true,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      side: opts.side ?? THREE.FrontSide,
    }),
    { snap: opts.snap !== false }
  );
}

function finalizeFallback(group, { castShadow = true } = {}) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y)) {
    group.position.y -= box.min.y;
  }
  group.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = castShadow;
      ch.receiveShadow = true;
    }
  });
  return group;
}

// --- Procedural Cohesive Low-Poly/PS1 Fallbacks ---
function fallbackHangarArch() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const shellMat = psxFallbackMat(0x525a62, tex.baffleStripe, { metalness: 0.25 });
  const darkMat = psxFallbackMat(0x1f242b, tex.militaryProp);
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(4.3, 4.3, 4.0, 10, 1, true, 0, Math.PI),
    shellMat
  );
  arch.rotation.z = Math.PI / 2;
  arch.rotation.y = Math.PI / 2;
  arch.scale.set(1, 0.78, 1);
  g.add(arch);
  const back = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.2, 0.25), darkMat);
  back.position.set(0, 1.6, -1.9);
  g.add(back);
  return finalizeFallback(g);
}

function fallbackCommandTent() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const canvasMat = psxFallbackMat(0x58614a, tex.tentCanvas);
  const woodMat = psxFallbackMat(0x4a3525, tex.woodPlanks);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.2, 4), canvasMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.0;
  g.add(roof);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.4, 4.0), canvasMat);
  walls.position.y = 0.7;
  g.add(walls);
  for (const sx of [-2.1, 2.1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), woodMat);
    post.position.set(sx, 0.75, 2.0);
    g.add(post);
  }
  return finalizeFallback(g);
}

function fallbackRadarDish() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const steelMat = psxFallbackMat(0x46515c, tex.militaryProp, { metalness: 0.3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.2, 6), steelMat);
  base.position.y = 0.6;
  g.add(base);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.7, 10, 1, true), steelMat);
  dish.rotation.x = Math.PI / 2.6;
  dish.position.set(0, 1.6, 0.2);
  g.add(dish);
  const feed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.9), steelMat);
  feed.position.set(0, 1.75, 0.65);
  g.add(feed);
  return finalizeFallback(g);
}

function fallbackControlTower() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const woodMat = psxFallbackMat(0x634a34, tex.woodPlanks);
  const roofMat = psxFallbackMat(0x3a434d, tex.militaryProp);
  for (const sx of [-1.0, 1.0]) {
    for (const sz of [-1.0, 1.0]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 0.2), woodMat);
      leg.position.set(sx, 2.1, sz);
      g.add(leg);
    }
  }
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.2, 2.5), woodMat);
  cab.position.y = 4.4;
  g.add(cab);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.7, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 5.3;
  g.add(roof);
  return finalizeFallback(g);
}

function fallbackWindsock() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6),
    psxFallbackMat(0x7a828a, tex.militaryProp)
  );
  pole.position.y = 2.2;
  g.add(pole);
  return finalizeFallback(g);
}

function fallbackFlak88() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const greyMat = psxFallbackMat(0x4b5258, tex.militaryProp, { metalness: 0.25 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.35, 6), greyMat);
  base.position.y = 0.18;
  g.add(base);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.15), greyMat);
  shield.position.set(0, 1.1, 0.2);
  g.add(shield);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 3.8, 6), greyMat);
  barrel.rotation.x = Math.PI / 3.2;
  barrel.position.set(0, 2.0, -1.1);
  g.add(barrel);
  return finalizeFallback(g);
}

function fallbackSandbagWall() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const bagMat = psxFallbackMat(0x9a8969, tex.tentCanvas);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.25, 0.42), bagMat);
      bag.position.set((col - 1) * 0.78 + (row % 2) * 0.15, 0.14 + row * 0.24, 0);
      g.add(bag);
    }
  }
  return finalizeFallback(g);
}

function fallbackFuelDrum() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.92, 10),
    psxFallbackMat(0x4f5f47, tex.militaryProp)
  );
  drum.position.y = 0.46;
  g.add(drum);
  return finalizeFallback(g);
}

function fallbackCrate(w = 1.1, h = 0.85, color = 0x7b5d3b) {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, w * 0.86),
    psxFallbackMat(color, tex.woodPlanks)
  );
  box.position.y = h * 0.5;
  g.add(box);
  return finalizeFallback(g);
}

function fallbackBombCart() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.14, 1.9),
    psxFallbackMat(0x525e46, tex.militaryProp)
  );
  bed.position.y = 0.32;
  g.add(bed);
  const bomb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 1.35, 8),
    psxFallbackMat(0x4b535a, tex.militaryProp)
  );
  bomb.rotation.x = Math.PI / 2;
  bomb.position.y = 0.55;
  g.add(bomb);
  return finalizeFallback(g);
}

function fallbackFloodlight() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.14, 2.0, 6),
    psxFallbackMat(0x424a52, tex.militaryProp)
  );
  pole.position.y = 1.0;
  g.add(pole);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.32, 0.25),
    psxFallbackMat(0xffecb8, null, { emissive: 0xffd27a, emissiveIntensity: 1.4 })
  );
  head.position.set(0, 2.05, 0);
  g.add(head);
  return finalizeFallback(g);
}

function fallbackGenerator() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.95, 0.9),
    psxFallbackMat(0x4a5744, tex.militaryProp)
  );
  body.position.y = 0.52;
  g.add(body);
  return finalizeFallback(g);
}

function fallbackTable() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const wood = psxFallbackMat(0x6b4b32, tex.woodPlanks);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.9), wood);
  top.position.y = 0.78;
  g.add(top);
  for (const sx of [-0.78, 0.78]) {
    for (const sz of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.76, 0.07), wood);
      leg.position.set(sx, 0.38, sz);
      g.add(leg);
    }
  }
  return finalizeFallback(g);
}

function fallbackRadio() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.38, 0.36),
    psxFallbackMat(0x3a444d, tex.militaryProp)
  );
  body.position.y = 0.19;
  g.add(body);
  return finalizeFallback(g);
}

function fallbackTree(foliageColor = 0x3b5932) {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.26, 1.5, 6),
    psxFallbackMat(0x523927, tex.woodPlanks)
  );
  trunk.position.y = 0.75;
  g.add(trunk);
  const fMat = psxFallbackMat(foliageColor, tex.foliagePixel);
  const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.4, 6), fMat);
  c1.position.y = 2.3;
  g.add(c1);
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.0, 6), fMat);
  c2.position.y = 3.5;
  g.add(c2);
  return finalizeFallback(g, { castShadow: false });
}

function fallbackTankTiger() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const armour = psxFallbackMat(0x746d58, tex.militaryProp);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 5.4), armour);
  hull.name = 'Hull';
  hull.position.y = 0.7;
  g.add(hull);
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Turret';
  turretPivot.position.set(0, 1.65, -0.1);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.75, 8), armour);
  turretPivot.add(turret);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.2, 6), armour);
  barrel.name = 'Barrel';
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, -2.0);
  turretPivot.add(barrel);
  g.add(turretPivot);
  return finalizeFallback(g);
}

function fallbackJeep() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const olive = psxFallbackMat(0x636b55, tex.militaryProp);
  const rubber = psxFallbackMat(0x232629, null);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 3.3), olive);
  hull.name = 'Hull';
  hull.position.y = 0.7;
  g.add(hull);
  const wheels = [
    ['Wheel_FL', -0.75, -1.1],
    ['Wheel_FR', 0.75, -1.1],
    ['Wheel_RL', -0.75, 1.1],
    ['Wheel_RR', 0.75, 1.1],
  ];
  for (const [name, wx, wz] of wheels) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 8), rubber);
    w.name = name;
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  return finalizeFallback(g);
}

function fallbackCargoTruck() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const olive = psxFallbackMat(0x525d47, tex.militaryProp);
  const canvas = psxFallbackMat(0x787660, tex.tentCanvas);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.8, 2.0), olive);
  cab.position.set(0, 1.15, -1.6);
  g.add(cab);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 3.8), canvas);
  bed.position.set(0, 1.35, 1.2);
  g.add(bed);
  return finalizeFallback(g);
}

function fallbackPatrolFighter() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const hullMat = psxFallbackMat(0x5d6856, tex.aircraftMetal);
  const fuse = new THREE.Mesh(new THREE.ConeGeometry(0.55, 7.6, 6), hullMat);
  fuse.name = 'Hull';
  fuse.rotation.x = -Math.PI / 2;
  g.add(fuse);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 1.5), hullMat);
  wing.position.set(0, -0.08, -0.4);
  g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.75), hullMat);
  tail.position.set(0, 0.1, 3.1);
  g.add(tail);
  const prop = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.18, 0.08),
    psxFallbackMat(0x2a2e34, null)
  );
  prop.name = 'Propeller';
  prop.position.set(0, 0, -3.9);
  g.add(prop);
  return finalizeFallback(g);
}

function fallbackWheelChocks() {
  const tex = getPsxTextures();
  const g = new THREE.Group();
  const yellowMat = psxFallbackMat(0xd6a438, tex.militaryProp);
  const darkMat = psxFallbackMat(0x23262b, tex.militaryProp);
  const chock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 3), yellowMat);
  chock.rotation.z = Math.PI / 2;
  chock.position.y = 0.14;
  g.add(chock);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.24), darkMat);
  stripe.position.set(0, 0.12, 0);
  g.add(stripe);
  return finalizeFallback(g);
}

export const LOBBY_ASSET_MANIFEST = {
  hangar_arch: {
    url: './models/lobby/hangar-arch.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackHangarArch,
  },
  command_tent: {
    url: './models/lobby/command-tent.glb',
    category: 'tent',
    defaultScale: 1,
    buildFallback: fallbackCommandTent,
  },
  radar_dish: {
    url: './models/lobby/radar-dish.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackRadarDish,
  },
  control_tower: {
    url: './models/lobby/control-tower.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackControlTower,
  },
  windsock: {
    url: './models/lobby/windsock.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackWindsock,
  },
  flak88: {
    url: './models/lobby/flak88.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackFlak88,
  },
  sandbag_wall: {
    url: './models/lobby/sandbag-wall.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackSandbagWall,
  },
  fuel_drum: {
    url: './models/lobby/fuel-drum.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackFuelDrum,
  },
  supply_crate: {
    url: './models/lobby/supply-crate.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(1.1, 0.85, 0x7b5d3b),
  },
  ammo_crate: {
    url: './models/lobby/ammo-crate.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(1.3, 0.7, 0x4f5a44),
  },
  bomb_cart: {
    url: './models/lobby/bomb-cart.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackBombCart,
  },
  runway_floodlight: {
    url: './models/lobby/runway-floodlight.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackFloodlight,
  },
  generator: {
    url: './models/lobby/generator.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackGenerator,
  },
  folding_table: {
    url: './models/lobby/folding-table.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackTable,
  },
  field_radio: {
    url: './models/lobby/field-radio.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackRadio,
  },
  tree_pine: {
    url: './models/lobby/tree-pine.glb',
    category: 'foliage',
    defaultScale: 1,
    buildFallback: () => fallbackTree(0x3a5933),
  },
  tree_snow: {
    url: './models/lobby/tree-snow.glb',
    category: 'foliage',
    defaultScale: 1,
    buildFallback: () => fallbackTree(0xb8cad6),
  },
  tree_autumn: {
    url: './models/lobby/tree-autumn.glb',
    category: 'foliage',
    defaultScale: 1,
    buildFallback: () => fallbackTree(0xa85f2c),
  },
  tank_tiger: {
    url: './models/lobby/tank-tiger.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackTankTiger,
  },
  jeep_german: {
    url: './models/lobby/jeep-german.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackJeep,
  },
  cargo_truck: {
    url: './models/lobby/cargo-truck.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackCargoTruck,
  },
  patrol_fighter: {
    url: './models/lobby/patrol-fighter.glb',
    category: 'aircraft',
    defaultScale: 1,
    buildFallback: fallbackPatrolFighter,
  },
  wheel_chocks: {
    url: './models/lobby/wheel-chocks.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackWheelChocks,
  },
  // --- Harvested FlightGear Scenemodels & FGData Airbase/Maritime Assets (GPLv2+) ---
  fg_open_hangar: {
    url: './models/lobby/fg-open-hangar.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackHangarArch,
  },
  fg_ctype_hangar: {
    url: './models/lobby/fg-ctype-hangar.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackHangarArch,
  },
  fg_raf_tower: {
    url: './models/lobby/fg-raf-tower.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackControlTower,
  },
  fg_ammo_bunker: {
    url: './models/lobby/fg-ammo-bunker.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(8, 3.2, 0x5c614c),
  },
  fg_guardroom: {
    url: './models/lobby/fg-guardroom.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(6, 3.6, 0x76746c),
  },
  fg_beacon_tower: {
    url: './models/lobby/fg-beacon-tower.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackFloodlight,
  },
  fg_radar_array: {
    url: './models/lobby/fg-radar-array.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackRadarDish,
  },
  fg_tow_tractor: {
    url: './models/lobby/fg-tow-tractor.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackJeep,
  },
  fg_gpu_cart: {
    url: './models/lobby/fg-gpu-cart.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackGenerator,
  },
  fg_crashtender: {
    url: './models/lobby/fg-crashtender.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackCargoTruck,
  },
  fg_fuel_tanks: {
    url: './models/lobby/fg-fuel-tanks.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackFuelDrum,
  },
  fg_fence: {
    url: './models/lobby/fg-fence.glb',
    category: 'fence',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(12, 2.2, 0x525a52),
  },
  fg_coastal_pier: {
    url: './models/lobby/fg-coastal-pier.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(6, 1.8, 0x625648),
  },
  fg_destroyer_kidd: {
    url: './models/lobby/fg-destroyer-kidd.glb',
    category: 'ship',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(12, 4, 0x4b5560),
  },
  fg_patrol_lcm6: {
    url: './models/lobby/fg-patrol-lcm6.glb',
    category: 'ship',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(6, 2.5, 0x4e5952),
  },
  fg_control_tower: {
    url: './models/lobby/fg-control-tower.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackControlTower,
  },
  fg_radar_lirs: {
    url: './models/lobby/fg-radar-lirs.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackRadarDish,
  },
  fg_atc_antenna: {
    url: './models/lobby/fg-atc-antenna.glb',
    category: 'prop',
    defaultScale: 1,
    buildFallback: fallbackRadarDish,
  },
  fg_fuel_depot: {
    url: './models/lobby/fg-fuel-depot.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackFuelDrum,
  },
  fg_mil_truck: {
    url: './models/lobby/fg-mil-truck.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackCargoTruck,
  },
  fg_humvee_util: {
    url: './models/lobby/fg-humvee-util.glb',
    category: 'vehicle',
    defaultScale: 1,
    buildFallback: fallbackJeep,
  },
  fg_revetment: {
    url: './models/lobby/fg-revetment.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackSandbagWall,
  },
  fg_escort_psc9: {
    url: './models/lobby/fg-escort-psc9.glb',
    category: 'ship',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(10, 3.2, 0x4d5963),
  },
  // Rear & General Lobby Buildings / Coastal Landmarks
  fg_water_tower: {
    url: './models/lobby/fg-water-tower.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(4, 12, 0x6f6e68),
  },
  fg_barracks: {
    url: './models/lobby/fg-barracks.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(16, 6, 0x735b4d),
  },
  fg_medium_hangar: {
    url: './models/lobby/fg-medium-hangar.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackHangarArch,
  },
  fg_hangar_small: {
    url: './models/lobby/fg-hangar-small.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: fallbackHangarArch,
  },
  fg_european_barn: {
    url: './models/lobby/fg-european-barn.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(10, 6, 0x6b5644),
  },
  fg_coastal_house1: {
    url: './models/lobby/fg-coastal-house1.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(7, 5, 0x80796d),
  },
  fg_coastal_house2: {
    url: './models/lobby/fg-coastal-house2.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(9, 6, 0x7c7468),
  },
  fg_lighthouse: {
    url: './models/lobby/fg-lighthouse.glb',
    category: 'building',
    defaultScale: 1,
    buildFallback: () => fallbackCrate(4, 14, 0xbab4a8),
  },
};

const lobbyTexCache = new Map();

export function loadLobbyAlphaTexture(filename, fallbackTex = null) {
  const key = `alpha:${filename}`;
  if (lobbyTexCache.has(key)) return lobbyTexCache.get(key);
  const url = `${import.meta.env.BASE_URL}textures/lobby/${filename}`;
  const tex = fgTexLoader.load(
    url,
    (loaded) => {
      loaded.wrapS = THREE.ClampToEdgeWrapping;
      loaded.wrapT = THREE.ClampToEdgeWrapping;
      loaded.minFilter = THREE.LinearMipmapLinearFilter;
      loaded.magFilter = THREE.LinearFilter;
      loaded.generateMipmaps = true;
      loaded.anisotropy = 8;
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.needsUpdate = true;
    },
    undefined,
    () => {
      if (fallbackTex?.image) {
        tex.image = fallbackTex.image;
        tex.needsUpdate = true;
      }
    }
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  lobbyTexCache.set(key, tex);
  return tex;
}

export function loadLobbyTexture(filename, repeatX = 1, repeatY = 1, fallbackTex = null) {
  const key = `${filename}:${repeatX}:${repeatY}`;
  if (lobbyTexCache.has(key)) return lobbyTexCache.get(key);
  const url = `${import.meta.env.BASE_URL}textures/lobby/${filename}`;
  const tex = fgTexLoader.load(
    url,
    (loaded) => {
      loaded.wrapS = THREE.RepeatWrapping;
      loaded.wrapT = THREE.RepeatWrapping;
      loaded.repeat.set(repeatX, repeatY);
      loaded.minFilter = THREE.LinearMipmapLinearFilter;
      loaded.magFilter = THREE.LinearFilter;
      loaded.generateMipmaps = true;
      loaded.anisotropy = 8;
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.needsUpdate = true;
    },
    undefined,
    () => {
      if (fallbackTex?.image) {
        tex.image = fallbackTex.image;
        tex.needsUpdate = true;
      }
    }
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  lobbyTexCache.set(key, tex);
  return tex;
}

function enhanceLobbyMaterials(root, category) {
  const isFoliage = category === 'foliage';
  const isShip = category === 'ship';
  const isBuilding = category === 'building';
  const isFence = category === 'fence';

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    repairZeroNormals(obj.geometry);
    obj.castShadow = !isFoliage && !isShip && !isFence;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map && mat.map.image) {
        mat.map.wrapS = THREE.RepeatWrapping;
        mat.map.wrapT = THREE.RepeatWrapping;
        mat.map.generateMipmaps = true;
        mat.map.minFilter = THREE.LinearMipmapLinearFilter;
        mat.map.magFilter = THREE.LinearFilter;
        mat.map.anisotropy = 8;
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
      }
      if (mat.isMeshStandardMaterial) {
        mat.envMapIntensity = isShip ? 0.95 : 0.85;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.metalnessMap = null;
        mat.roughness = isShip ? 0.68 : 0.88;
        mat.metalness = isShip ? 0.24 : 0.08;
        // Clamp bright untextured colors so nothing looks plastic or blows out under bloom
        if (!mat.map && mat.color) {
          const mx = Math.max(mat.color.r, mat.color.g, mat.color.b);
          if (mx > 0.72) mat.color.multiplyScalar(0.72 / mx);
        }
        if (isBuilding || isFence || isShip) {
          mat.side = THREE.DoubleSide;
        }
      }
      applyPsxMaterial(mat, { snap: !isBuilding && !isFence });
      mat.needsUpdate = true;
    }
  });
}

async function fetchValidGlbBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  if (!buf || buf.byteLength < 12) return null;
  // Verify binary glTF magic header ('glTF' == 0x46546c67 LE)
  if (new DataView(buf).getUint32(0, true) !== 0x46546c67) return null;
  return buf;
}

function normalizeLoadedTemplate(raw) {
  raw.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const normalized = new THREE.Group();
  raw.position.set(-center.x, -box.min.y, -center.z);
  normalized.add(raw);
  normalized.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(normalized);
  normalized.userData.height = finalBox.max.y - finalBox.min.y || 1;
  return normalized;
}

export async function loadLobbyAsset(key, { scale = 1, targetHeight = null } = {}) {
  const spec = LOBBY_ASSET_MANIFEST[key];
  if (!spec) return new THREE.Group();

  let tplPromise = templateCache.get(key) ? Promise.resolve(templateCache.get(key)) : pendingLoads.get(key);
  if (!tplPromise) {
    tplPromise = (async () => {
      try {
        const buf = await fetchValidGlbBuffer(spec.url);
        if (buf) {
          const gltf = await gltfLoader.parseAsync(buf, '');
          enhanceLobbyMaterials(gltf.scene, spec.category);
          const norm = normalizeLoadedTemplate(gltf.scene);
          templateCache.set(key, norm);
          return norm;
        }
      } catch {
        // Silent graceful fallback to procedural low-poly mesh
      }
      const fb = normalizeLoadedTemplate(spec.buildFallback());
      templateCache.set(key, fb);
      return fb;
    })().finally(() => {
      pendingLoads.delete(key);
    });
    pendingLoads.set(key, tplPromise);
  }

  const tpl = await tplPromise;
  const clone = tpl.clone(true);
  const s = targetHeight
    ? targetHeight / (tpl.userData.height || 1)
    : scale * (spec.defaultScale || 1);
  clone.scale.setScalar(s);
  return clone;
}

// --- Real-Time Historical WWII Camouflage Paint, PBR Sheen & Tactical Markings ---
export const PAINT_SCHEMES = [
  {
    id: 'standard',
    label: 'Luftwaffe RLM 74/75/76',
    swatches: ['#5f6e52', '#8e9985'],
    tint: null,
    whitewash: 0,
    roughness: 0.78,
    metalness: 0.14,
  },
  {
    id: 'olive',
    label: 'RAF Temperate Day',
    swatches: ['#546642', '#3a462d'],
    tint: [0.46, 0.56, 0.36],
    whitewash: 0,
    roughness: 0.86,
    metalness: 0.06,
  },
  {
    id: 'desert',
    label: 'North Africa Sand',
    swatches: ['#caa972', '#9c7d4d'],
    tint: [0.85, 0.72, 0.49],
    whitewash: 0.14,
    roughness: 0.94,
    metalness: 0.03,
  },
  {
    id: 'winter',
    label: 'Arctic Whitewash',
    swatches: ['#e1e8ef', '#9aa8b8'],
    tint: [0.92, 0.95, 0.98],
    whitewash: 0.62,
    roughness: 0.96,
    metalness: 0.02,
  },
  {
    id: 'naval',
    label: 'IJN Navy Grey',
    swatches: ['#5c6c78', '#384652'],
    tint: [0.44, 0.52, 0.58],
    whitewash: 0.1,
    roughness: 0.74,
    metalness: 0.16,
  },
  {
    id: 'aluminum',
    label: 'USAAF Bare Aluminum',
    swatches: ['#cfd6de', '#8e9aa8'],
    tint: [0.84, 0.87, 0.91],
    whitewash: 0.35,
    roughness: 0.34,
    metalness: 0.62,
  },
  {
    id: 'night',
    label: 'Nachtjäger Black',
    swatches: ['#313844', '#1b2029'],
    tint: [0.24, 0.28, 0.34],
    whitewash: 0,
    roughness: 0.92,
    metalness: 0.05,
  },
  {
    id: 'fg_squadron',
    label: 'FGAddon Ace Livery',
    swatches: ['#4f6246', '#d8b24c'],
    tint: [0.58, 0.64, 0.48],
    whitewash: 0.05,
    roughness: 0.72,
    metalness: 0.16,
    fgTextures: {
      bf109_g14: 'bf109_jg53.png',
      fw190_a8: 'fw190_jg2.png',
      ju87_stuka: 'ju87_trop.png',
      me262_schwalbe: 'me262_kg54.png',
    },
  },
  {
    id: 'fg_theater',
    label: 'FGAddon Frontline Camo',
    swatches: ['#b6996c', '#d5e0eb'],
    tint: [0.76, 0.74, 0.66],
    whitewash: 0.25,
    roughness: 0.84,
    metalness: 0.08,
    fgTextures: {
      bf109_g14: 'bf109_trop.png',
      fw190_a8: 'fw190_winter.png',
    },
  },
];

function getFgLiveryTexture(filename, flipY = false) {
  const cacheKey = `fg_${filename}_${flipY ? 1 : 0}`;
  if (liveryTexCache.has(cacheKey)) return liveryTexCache.get(cacheKey);
  const url = `${import.meta.env.BASE_URL}textures/liveries/${filename}`;
  const tex = fgTexLoader.load(url, (loaded) => {
    loaded.minFilter = THREE.NearestFilter;
    loaded.magFilter = THREE.NearestFilter;
    loaded.generateMipmaps = false;
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.flipY = flipY;
    loaded.needsUpdate = true;
  });
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = flipY;
  liveryTexCache.set(cacheKey, tex);
  return tex;
}

function createPaintedTexture(origTex, scheme) {
  const cacheKey = `${origTex.uuid}_${scheme.id}`;
  if (liveryTexCache.has(cacheKey)) return liveryTexCache.get(cacheKey);
  if (!origTex.image || !origTex.image.width || !origTex.image.height) return origTex;

  const w = origTex.image.width;
  const h = origTex.image.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(origTex.image, 0, 0, w, h);

  try {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const [tr, tg, tb] = scheme.tint;
    const lift = scheme.whitewash || 0;

    for (let i = 0; i < d.length; i += 4) {
      const rn = d[i] / 255;
      const gn = d[i + 1] / 255;
      const bn = d[i + 2] / 255;
      const lum = 0.299 * rn + 0.587 * gn + 0.114 * bn;
      const sat = Math.max(rn, gn, bn) - Math.min(rn, gn, bn);

      // Preserve black insignia/seams and pure neutral white cross outlines
      if (lum < 0.16) continue;
      if (sat < 0.08 && lum > 0.84) continue;

      const baseLum = THREE.MathUtils.lerp(Math.min(1, lum * 1.18), 0.92, lift);
      const outR = THREE.MathUtils.lerp(rn, baseLum * tr * 1.15, 0.82);
      const outG = THREE.MathUtils.lerp(gn, baseLum * tg * 1.15, 0.82);
      const outB = THREE.MathUtils.lerp(bn, baseLum * tb * 1.15, 0.82);

      // 5-bit PS1 color bucketing
      d[i] = Math.min(255, Math.round((outR * 255) / 8) * 8);
      d[i + 1] = Math.min(255, Math.round((outG * 255) / 8) * 8);
      d[i + 2] = Math.min(255, Math.round((outB * 255) / 8) * 8);
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    // Fallback if canvas pixel read is restricted
  }

  const out = new THREE.CanvasTexture(canvas);
  out.wrapS = origTex.wrapS;
  out.wrapT = origTex.wrapT;
  out.flipY = origTex.flipY;
  out.repeat.copy(origTex.repeat);
  out.offset.copy(origTex.offset);
  out.minFilter = THREE.NearestFilter;
  out.magFilter = THREE.NearestFilter;
  out.generateMipmaps = false;
  out.colorSpace = THREE.SRGBColorSpace;
  out.needsUpdate = true;

  liveryTexCache.set(cacheKey, out);
  return out;
}

export function computeLocalBounds(root) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const box = new THREE.Box3();
  const pt = new THREE.Vector3();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || obj.parent?.name === '_lobbyMarkings') return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const gb = obj.geometry.boundingBox;
    if (!gb) return;
    relMat.multiplyMatrices(invRoot, obj.matrixWorld);
    for (let ix = 0; ix < 2; ix += 1) {
      for (let iy = 0; iy < 2; iy += 1) {
        for (let iz = 0; iz < 2; iz += 1) {
          pt.set(
            ix ? gb.max.x : gb.min.x,
            iy ? gb.max.y : gb.min.y,
            iz ? gb.max.z : gb.min.z
          ).applyMatrix4(relMat);
          box.expandByPoint(pt);
        }
      }
    }
  });
  return box;
}

function raycastLocalSurface(aircraftMesh, airframeMeshes, localOrigin, localDir) {
  aircraftMesh.updateMatrixWorld(true);
  const worldOrigin = localOrigin.clone().applyMatrix4(aircraftMesh.matrixWorld);
  const worldDir = localDir.clone().transformDirection(aircraftMesh.matrixWorld).normalize();
  const rc = new THREE.Raycaster(worldOrigin, worldDir, 0.01, 20);
  const hits = rc.intersectObjects(airframeMeshes, false);
  if (hits.length === 0) return null;
  return aircraftMesh.worldToLocal(hits[0].point.clone());
}

function buildGeometricMarkings(aircraftMesh, { tailBand, wingEmblem }) {
  const prev = aircraftMesh.getObjectByName('_lobbyMarkings');
  if (prev) aircraftMesh.remove(prev);
  if (!tailBand && !wingEmblem) return;

  const group = new THREE.Group();
  group.name = '_lobbyMarkings';

  const airframeMeshes = [];
  aircraftMesh.traverse((obj) => {
    if (obj.isMesh && obj.parent?.name !== '_lobbyMarkings') airframeMeshes.push(obj);
  });

  const box = computeLocalBounds(aircraftMesh);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const amberMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0xe6b43a, roughness: 0.85, metalness: 0.08 })
  );
  const whiteMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0xe9eef2, roughness: 0.85, metalness: 0.06 })
  );

  if (tailBand) {
    const tailZ = box.max.z - size.z * 0.24;
    const hitTop = raycastLocalSurface(
      aircraftMesh,
      airframeMeshes,
      new THREE.Vector3(0, box.max.y + 0.5, tailZ),
      new THREE.Vector3(0, -1, 0)
    );
    const hitBot = raycastLocalSurface(
      aircraftMesh,
      airframeMeshes,
      new THREE.Vector3(0, box.min.y - 0.5, tailZ),
      new THREE.Vector3(0, 1, 0)
    );
    const bandY = hitTop && hitBot ? (hitTop.y + hitBot.y) * 0.5 : center.y;
    const hitSide = raycastLocalSurface(
      aircraftMesh,
      airframeMeshes,
      new THREE.Vector3(3.0, bandY, tailZ),
      new THREE.Vector3(-1, 0, 0)
    );
    const fuseR = hitSide ? Math.max(0.2, Math.abs(hitSide.x) + 0.025) : Math.max(0.24, size.y * 0.16);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(fuseR, fuseR * 0.9, 0.62, 10, 1, true),
      amberMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(center.x, bandY, tailZ);
    group.add(band);

    const noseZ = box.min.z + size.z * 0.16;
    const nTop = raycastLocalSurface(
      aircraftMesh,
      airframeMeshes,
      new THREE.Vector3(0, box.max.y + 0.5, noseZ),
      new THREE.Vector3(0, -1, 0)
    );
    const nBot = raycastLocalSurface(
      aircraftMesh,
      airframeMeshes,
      new THREE.Vector3(0, box.min.y - 0.5, noseZ),
      new THREE.Vector3(0, 1, 0)
    );
    const noseY = nTop && nBot ? (nTop.y + nBot.y) * 0.5 : center.y;
    const hitNose = raycastLocalSurface(
      aircraftMesh,
      airframeMeshes,
      new THREE.Vector3(3.0, noseY, noseZ),
      new THREE.Vector3(-1, 0, 0)
    );
    const noseR = hitNose ? Math.max(0.22, Math.abs(hitNose.x) + 0.025) : Math.max(0.26, size.y * 0.17);
    const noseBand = new THREE.Mesh(
      new THREE.CylinderGeometry(noseR * 0.94, noseR, 0.36, 10, 1, true),
      amberMat
    );
    noseBand.rotation.x = Math.PI / 2;
    noseBand.position.set(center.x, noseY, noseZ);
    group.add(noseBand);
  }

  if (wingEmblem) {
    const stripeZ = center.z - size.z * 0.05;
    for (const side of [-1, 1]) {
      const xPos = center.x + side * size.x * 0.31;
      const hitWing = raycastLocalSurface(
        aircraftMesh,
        airframeMeshes,
        new THREE.Vector3(xPos, box.max.y + 1.0, stripeZ),
        new THREE.Vector3(0, -1, 0)
      );
      const wingY = (hitWing ? hitWing.y : box.min.y + size.y * 0.46) + 0.04;
      const whiteBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 1.3), whiteMat);
      whiteBar.position.set(xPos, wingY, stripeZ);
      group.add(whiteBar);

      const amberBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 1.3), amberMat);
      amberBar.position.set(xPos + side * 0.32, wingY, stripeZ);
      group.add(amberBar);
    }
  }

  aircraftMesh.add(group);
}

export function applyAircraftLivery(
  aircraftMesh,
  { schemeId = 'standard', tailBand = false, wingEmblem = false } = {}
) {
  if (!aircraftMesh) return;
  const scheme = PAINT_SCHEMES.find((s) => s.id === schemeId) || PAINT_SCHEMES[0];

  aircraftMesh.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.parent?.name === '_lobbyMarkings') return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const nextMats = mats.map((srcMat) => {
      if (!srcMat || srcMat.transparent) return srcMat;

      // Skip dark rubber tires & dark spinner hubs that have no texture map
      if (!srcMat.map && srcMat.color) {
        const lum =
          0.299 * srcMat.color.r + 0.587 * srcMat.color.g + 0.114 * srcMat.color.b;
        if (lum < 0.14) return srcMat;
      }

      const mat = srcMat.userData?._liveryCloned ? srcMat : srcMat.clone();
      mat.userData = { ...(srcMat.userData || {}), _liveryCloned: true };
      if (!mat.userData._origColor && mat.color) {
        mat.userData._origColor = mat.color.clone();
      }
      if (mat.userData._origMap === undefined) {
        mat.userData._origMap = mat.map || null;
      }

      const origMap = mat.userData._origMap;
      const origColor = mat.userData._origColor;
      const craftKey = aircraftMesh.userData?.aircraftKey;
      const fgFile = craftKey && scheme.fgTextures ? scheme.fgTextures[craftKey] : null;

      if (fgFile && origMap) {
        mat.map = getFgLiveryTexture(fgFile, Boolean(origMap.flipY));
        if (mat.color && origColor) mat.color.copy(origColor);
      } else if (scheme.id === 'standard' || !scheme.tint) {
        mat.map = origMap;
        if (mat.color && origColor) mat.color.copy(origColor);
      } else if (origMap) {
        mat.map = createPaintedTexture(origMap, scheme);
        if (mat.color && origColor) mat.color.copy(origColor);
      } else if (mat.color && origColor) {
        const [tr, tg, tb] = scheme.tint;
        mat.color.setRGB(tr, tg, tb);
      }

      if (typeof mat.roughness === 'number') {
        mat.roughness = scheme.roughness ?? 0.8;
      }
      if (typeof mat.metalness === 'number') {
        mat.metalness = scheme.metalness ?? 0.12;
      }

      applyPsxMaterial(mat, { snap: true });
      mat.needsUpdate = true;
      return mat;
    });

    obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
  });

  buildGeometricMarkings(aircraftMesh, { tailBand, wingEmblem });
}
