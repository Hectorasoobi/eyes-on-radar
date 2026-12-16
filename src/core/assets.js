// Historical 1940s Luftwaffe & Allied Air/Naval 3D Model Registry & GLTFLoader Cache.
// Supports taildragger ground stance in Hangar, fixed vs retractable landing gear, dual propellers (Do 335),
// twin jet exhaust cones (Me 262), real Hangar shadow casting, and crisp 256px PS1 nearest-neighbor camos.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORS } from '../config.js';
import { getPsxTextures, pixelateExistingTexture } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
const templateCache = new Map();
const pendingLoads = new Map();
const externalLiveryCache = new Map();

const MODEL_SPECS = {
  bf109_g14: {
    url: './models/bf109-g14.glb',
    targetSpan: 10.6,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    proceduralGear: 'bf109',
    taildraggerPitch: 0.185,
    category: 'aircraft',
    texMaxDim: 256,
  },
  fw190_a8: {
    url: './models/fw190-a8.glb',
    targetSpan: 10.8,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    proceduralGear: 'fw190',
    taildraggerPitch: 0.175,
    category: 'aircraft',
    texMaxDim: 256,
  },
  ju87_stuka: {
    url: './models/ju87-stuka.glb',
    targetSpan: 13.0,
    rotY: 0,
    isJet: false,
    fixedGear: true,
    taildraggerPitch: 0.202,
    category: 'aircraft',
    texMaxDim: 256,
  },
  do335_pfeil: {
    url: './models/do335-pfeil.glb',
    targetSpan: 13.2,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    taildraggerPitch: 0,
    category: 'aircraft',
    texMaxDim: 256,
  },
  me262_schwalbe: {
    url: './models/me262-schwalbe.glb',
    targetSpan: 12.2,
    rotY: 0,
    isJet: true,
    fixedGear: false,
    taildraggerPitch: 0,
    category: 'aircraft',
    texMaxDim: 256,
  },
  ww2_bomber: {
    url: './models/ww2-bomber.glb',
    targetSpan: 24.0,
    rotY: Math.PI,
    isJet: false,
    category: 'enemy',
    texMaxDim: 112,
  },
  b17_fortress: {
    url: './models/b17-fortress.glb',
    targetSpan: 31.0,
    rotY: 0,
    isJet: false,
    category: 'enemy',
    texMaxDim: 128,
    fallbackKey: 'ww2_bomber',
    lazy: true,
  },
  spitfire_mk2: {
    url: './models/spitfire-mk2.glb',
    targetSpan: 11.2,
    rotY: 0,
    isJet: false,
    category: 'enemy',
    texMaxDim: 128,
    fallbackKey: 'fw190_a8',
    lazy: true,
  },
  ww2_battleship: {
    url: './models/ww2-battleship.glb',
    targetSpan: 70.0,
    rotY: 3.822,
    isShip: true,
    category: 'enemy',
    texMaxDim: 112,
  },
  ww2_carrier: {
    url: './models/ww2-carrier.glb',
    targetSpan: 66.0,
    rotY: Math.PI,
    isShip: true,
    category: 'enemy',
    texMaxDim: 112,
  },
};

const PROP_SPECS = {
  hangar_bldg: { url: './models/props/hangar-bldg.glb', category: 'prop' },
  fuel_tank: { url: './models/props/fuel-tank.glb', category: 'prop' },
  mil_truck: { url: './models/props/mil-truck.glb', category: 'prop' },
  generator_cart: { url: './models/props/generator-cart.glb', category: 'prop' },
  radar_dish: { url: './models/props/radar-dish.glb', category: 'prop' },
  mil_tent: { url: './models/props/mil-tent.glb', category: 'tent' },
  supply_crate: { url: './models/props/supply-crate.glb', category: 'prop' },
  fuel_barrel: { url: './models/props/fuel-barrel.glb', category: 'prop' },
  sc250_bomb: { url: './models/props/sc250-bomb.glb', category: 'prop' },
  pine_green: { url: './models/props/tree-pine-1.glb', category: 'foliage' },
  pine_green_2: { url: './models/props/tree-pine-2.glb', category: 'foliage' },
  pine_autumn: { url: './models/props/tree-autumn-1.glb', category: 'foliage' },
  pine_autumn_2: { url: './models/props/tree-autumn-2.glb', category: 'foliage' },
  bush_1: { url: './models/props/bush-1.glb', category: 'foliage' },
  rock_1: { url: './models/props/rock-1.glb', category: 'prop' },
};

function enhanceMaterials(root, { category = 'aircraft', texMaxDim = 256, forceFlat = false } = {}) {
  const tex = getPsxTextures();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;

    if (category === 'aircraft' || category === 'prop') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;

      if (mat.isMeshStandardMaterial) {
        mat.envMapIntensity = 0.85;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.metalnessMap = null;

        if (mat.map && mat.map.image) {
          mat.map = pixelateExistingTexture(mat.map, texMaxDim);
          mat.flatShading = false;
          mat.roughness = 0.88;
          mat.metalness = 0.08;
        } else if (mat.transparent) {
          // Leave cockpit glass clean & glossy
          mat.roughness = 0.25;
          mat.metalness = 0.12;
        } else {
          const lum = mat.color
            ? 0.299 * mat.color.r + 0.587 * mat.color.g + 0.114 * mat.color.b
            : 0.5;
          if (lum >= 0.12) {
            let chosenTex = tex.militaryProp;
            if (category === 'aircraft') chosenTex = tex.aircraftMetal;
            else if (category === 'foliage') chosenTex = tex.foliagePixel;
            else if (category === 'tent') chosenTex = tex.tentCanvas;

            mat.map = chosenTex;
            if (mat.color) {
              mat.color.setRGB(
                Math.min(1, mat.color.r * 1.1),
                Math.min(1, mat.color.g * 1.1),
                Math.min(1, mat.color.b * 1.1)
              );
            }
          }
          mat.roughness = 0.88;
          mat.metalness = 0.08;
          mat.flatShading = forceFlat;
        }
      }

      applyPsxMaterial(mat, { snap: true });
      mat.needsUpdate = true;
    }
  });
}

async function loadNormalized(
  cacheKey,
  url,
  { rotY = 0, targetSpan = null, targetHeight = null, flatShade = false, category = 'prop', texMaxDim = 256 } = {}
) {
  if (templateCache.has(cacheKey)) return templateCache.get(cacheKey);
  if (pendingLoads.has(cacheKey)) return pendingLoads.get(cacheKey);

  const promise = loader
    .loadAsync(url)
    .then((gltf) => {
      const raw = gltf.scene;
      enhanceMaterials(raw, { category, texMaxDim, forceFlat: flatShade });

      const pivot = new THREE.Group();
      raw.rotation.y = rotY;
      pivot.add(raw);
      pivot.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(pivot);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      let scale = 1;
      if (targetHeight) {
        scale = targetHeight / (size.y || 1);
      } else if (targetSpan) {
        scale = targetSpan / (Math.max(size.x, size.z) || 1);
      }

      const normalized = new THREE.Group();
      pivot.scale.setScalar(scale);
      pivot.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      normalized.add(pivot);
      normalized.updateMatrixWorld(true);

      const finalBox = new THREE.Box3().setFromObject(normalized);
      normalized.userData.height = finalBox.max.y - finalBox.min.y;
      normalized.userData.scale = scale;

      templateCache.set(cacheKey, normalized);
      return normalized;
    })
    .catch((err) => {
      console.warn(`[Assets] Failed to load ${url}:`, err);
      return null;
    })
    .finally(() => {
      pendingLoads.delete(cacheKey);
    });

  pendingLoads.set(cacheKey, promise);
  return promise;
}

export async function preloadAllModels() {
  const aircraftJobs = Object.entries(MODEL_SPECS)
    .filter(([, spec]) => !spec.lazy)
    .map(([key, spec]) =>
      loadNormalized(`model:${key}`, spec.url, {
        rotY: spec.rotY,
        targetSpan: spec.targetSpan,
        category: spec.category,
        texMaxDim: spec.texMaxDim || 256,
      })
    );
  const propJobs = Object.entries(PROP_SPECS).map(([key, spec]) =>
    loadNormalized(`prop:${key}`, spec.url, {
      targetHeight: 1.0,
      category: spec.category,
      texMaxDim: 128,
    })
  );
  await Promise.all([...aircraftJobs, ...propJobs]);
}

function applyExternalLivery(clone, liveryUrl) {
  if (!liveryUrl) return;
  let tex = externalLiveryCache.get(liveryUrl);
  if (!tex) {
    tex = texLoader.load(liveryUrl, (loaded) => {
      loaded.minFilter = THREE.NearestFilter;
      loaded.magFilter = THREE.NearestFilter;
      loaded.generateMipmaps = false;
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.flipY = false;
      loaded.needsUpdate = true;
    });
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    externalLiveryCache.set(liveryUrl, tex);
  }

  clone.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const next = mats.map((m) => {
      if (!m || m.transparent || !m.map) return m;
      const cloned = m.clone();
      cloned.map = tex;
      applyPsxMaterial(cloned, { snap: true });
      cloned.needsUpdate = true;
      return cloned;
    });
    obj.material = Array.isArray(obj.material) ? next : next[0];
  });
}

function buildExtendedTaildraggerGear(kind) {
  const g = new THREE.Group();
  g.name = 'procedural_gear';

  const strutMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0x5c6659, roughness: 0.65, metalness: 0.32 })
  );
  const darkMetalMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0x363b40, roughness: 0.55, metalness: 0.55 })
  );
  const tireMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.94, metalness: 0.04 })
  );

  const isFw = kind === 'fw190';
  const rootX = isFw ? 1.88 : 0.82;
  const footX = isFw ? 1.72 : 1.32;
  const mainZ = isFw ? -1.12 : -1.25;
  const topY = 0.66;
  const wheelY = isFw ? -0.52 : -0.46;
  const tireR = 0.34;
  const tailZ = 3.65;
  const tailWheelY = 0.44;
  const tailTireR = 0.17;

  for (const side of [-1, 1]) {
    const start = new THREE.Vector3(side * rootX, topY, mainZ);
    const end = new THREE.Vector3(side * footX, wheelY, mainZ - 0.12);
    const dir = end.clone().sub(start);
    const len = dir.length();

    const oleo = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, len, 7), strutMat);
    oleo.position.copy(start).addScaledVector(dir, 0.5);
    oleo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.add(oleo);

    // Gear cover fairing door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, len * 0.68, 0.24), strutMat);
    door.position.copy(start).addScaledVector(dir, 0.44);
    door.position.x += side * 0.06;
    door.quaternion.copy(oleo.quaternion);
    g.add(door);

    // Diagonal retraction brace
    const braceStart = new THREE.Vector3(side * (rootX * 0.65), topY - 0.05, mainZ + 0.38);
    const braceEnd = new THREE.Vector3(side * ((rootX + footX) * 0.5), (topY + wheelY) * 0.5, mainZ - 0.04);
    const bDir = braceEnd.clone().sub(braceStart);
    const brace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, bDir.length(), 6),
      darkMetalMat
    );
    brace.position.copy(braceStart).addScaledVector(bDir, 0.5);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.clone().normalize());
    g.add(brace);

    // Main tire + steel hub
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(tireR, tireR, 0.19, 12), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.copy(end).add(new THREE.Vector3(side * 0.08, 0, 0));
    g.add(tire);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(tireR * 0.52, tireR * 0.52, 0.21, 10),
      darkMetalMat
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(tire.position);
    g.add(hub);
  }

  // Rear tailwheel assembly
  const tailStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.46, 6), darkMetalMat);
  tailStrut.position.set(0, tailWheelY + 0.22, tailZ - 0.08);
  tailStrut.rotation.x = -0.3;
  g.add(tailStrut);

  const tailTire = new THREE.Mesh(
    new THREE.CylinderGeometry(tailTireR, tailTireR, 0.11, 10),
    tireMat
  );
  tailTire.rotation.z = Math.PI / 2;
  tailTire.position.set(0, tailWheelY, tailZ);
  g.add(tailTire);

  g.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });
  return g;
}

export async function createHistoricalModel(key, { inFlight = false, liveryUrl = null } = {}) {
  let activeKey = key;
  let spec = MODEL_SPECS[activeKey];
  if (!spec) return createFallbackPlaceholder();

  let tpl = await loadNormalized(`model:${activeKey}`, spec.url, {
    rotY: spec.rotY,
    targetSpan: spec.targetSpan,
    category: spec.category,
    texMaxDim: spec.texMaxDim || 256,
  });
  if (!tpl && spec.fallbackKey && MODEL_SPECS[spec.fallbackKey]) {
    activeKey = spec.fallbackKey;
    spec = MODEL_SPECS[activeKey];
    tpl = await loadNormalized(`model:${activeKey}`, spec.url, {
      rotY: spec.rotY,
      targetSpan: spec.targetSpan,
      category: spec.category,
      texMaxDim: spec.texMaxDim || 256,
    });
  }
  if (!tpl) return createFallbackPlaceholder();

  const clone = tpl.clone(true);
  clone.userData.aircraftKey = key;
  if (liveryUrl) applyExternalLivery(clone, liveryUrl);

  if (inFlight && !spec.isShip) {
    const h = tpl.userData.height || 2;
    clone.children[0].position.y -= h * 0.45;
  }

  let propNode = null;
  let propRearNode = null;
  let gearNode = null;
  clone.traverse((child) => {
    const n = (child.name || '').toLowerCase();
    if (n === 'gear') {
      gearNode = child;
      if (spec.proceduralGear || (inFlight && !spec.fixedGear)) {
        child.visible = false;
      } else {
        child.visible = true;
      }
    }
    if (n === 'propeller' || n === 'prop') {
      propNode = child;
    } else if (n === 'propeller_rear') {
      propRearNode = child;
    }
  });

  if (spec.proceduralGear) {
    const procGear = buildExtendedTaildraggerGear(spec.proceduralGear);
    if (inFlight && !spec.isShip) {
      const h = tpl.userData.height || 2;
      procGear.position.y -= h * 0.45;
    }
    procGear.visible = !inFlight || Boolean(spec.fixedGear);
    clone.add(procGear);
    gearNode = procGear;
  }

  // Authentic nose-up taildragger ground stance when parked in the Hangar
  if (!inFlight && !spec.isShip && spec.taildraggerPitch) {
    clone.rotation.x = spec.taildraggerPitch;
    clone.updateMatrixWorld(true);
    const pitchedBox = new THREE.Box3().setFromObject(clone);
    clone.position.y -= pitchedBox.min.y;
  }

  // Twin under-wing Jumo 004 exhaust flames for Me 262 in flight
  let afterburner = null;
  if (inFlight && spec.isJet) {
    afterburner = new THREE.Group();
    const flameGeo = new THREE.ConeGeometry(0.32, 2.0, 6);
    flameGeo.rotateX(Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: COLORS.hex.amberGold,
      transparent: true,
      opacity: 0.85,
    });
    for (const side of [-1, 1]) {
      const cone = new THREE.Mesh(flameGeo, flameMat);
      cone.position.set(side * 2.15, -0.35, 2.4);
      afterburner.add(cone);
    }
    clone.add(afterburner);
  }

  clone.userData.propeller = propNode;
  clone.userData.propellerRear = propRearNode;
  clone.userData.gear = gearNode;
  clone.userData.fixedGear = Boolean(spec.fixedGear);
  clone.userData.taildraggerPitch = spec.taildraggerPitch || 0;
  clone.userData.afterburner = afterburner;
  clone.userData.isJet = Boolean(spec.isJet);
  return clone;
}

// Loads a normalized CC0 prop scaled cleanly to targetHeight (bottom at Y=0)
export async function loadPropModel(propKey, targetHeight = 2.0) {
  const spec = PROP_SPECS[propKey];
  if (!spec) return new THREE.Group();
  const tpl = await loadNormalized(`prop:${propKey}`, spec.url, {
    targetHeight: 1.0,
    category: spec.category,
  });
  if (!tpl) return new THREE.Group();
  const clone = tpl.clone(true);
  clone.scale.setScalar(targetHeight);
  return clone;
}

function createFallbackPlaceholder() {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(8, 1.2, 6),
      applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x4b5842, roughness: 0.9 }))
    )
  );
  return g;
}
