// Cohesive CC0 1.0 Low-Poly 3D Model Registry & GLTFLoader Cache.
// Loads hand-modeled Zuujis aircraft, WWII warships/bombers, and Kenney/Quaternius airfield props,
// normalizing every model cleanly onto Y=0 (for ground/water) or centered (for flight).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORS } from '../config.js';

const loader = new GLTFLoader();
const templateCache = new Map();
const pendingLoads = new Map();

const MODEL_SPECS = {
  spitfire_mk7: {
    url: './models/spitfire-mk7.glb',
    targetSpan: 11.2,
    rotY: 0,
    isJet: false,
    hasGearNode: true,
    flatShade: false,
  },
  f86_sabre: {
    url: './models/f86-sabre.glb',
    targetSpan: 11.4,
    rotY: 0,
    isJet: true,
    hasGearNode: true,
    flatShade: false,
  },
  mig_15: {
    url: './models/mig15.glb',
    targetSpan: 10.4,
    rotY: 0,
    isJet: true,
    hasGearNode: true,
    flatShade: false,
  },
  f4_phantom: {
    url: './models/f4-phantom.glb',
    targetSpan: 12.6,
    rotY: 0,
    isJet: true,
    hasGearNode: true,
    flatShade: false,
  },
  ww2_bomber: {
    url: './models/ww2-bomber.glb',
    targetSpan: 24.0,
    rotY: Math.PI,
    isJet: false,
    flatShade: true,
  },
  ww2_battleship: {
    url: './models/ww2-battleship.glb',
    targetSpan: 70.0,
    rotY: 3.822,
    isShip: true,
    flatShade: true,
  },
  ww2_carrier: {
    url: './models/ww2-carrier.glb',
    targetSpan: 66.0,
    rotY: Math.PI,
    isShip: true,
    flatShade: true,
  },
};

const PROP_URLS = {
  hangar_bldg: './models/props/hangar-bldg.glb',
  fuel_tank: './models/props/fuel-tank.glb',
  mil_truck: './models/props/mil-truck.glb',
  generator_cart: './models/props/generator-cart.glb',
  radar_dish: './models/props/radar-dish.glb',
  mil_tent: './models/props/mil-tent.glb',
  supply_crate: './models/props/supply-crate.glb',
  fuel_barrel: './models/props/fuel-barrel.glb',
  pine_green: './models/props/pine-green.glb',
  pine_autumn: './models/props/pine-autumn.glb',
};

function enhanceMaterials(root, forceFlat = false) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat.isMeshStandardMaterial) {
        mat.envMapIntensity = 1.0;
        if (mat.roughness > 0.85) mat.roughness = 0.78;
        if (forceFlat) {
          mat.flatShading = true;
          mat.needsUpdate = true;
        }
      }
    }
  });
}

async function loadNormalized(cacheKey, url, { rotY = 0, targetSpan = null, targetHeight = null, flatShade = false } = {}) {
  if (templateCache.has(cacheKey)) return templateCache.get(cacheKey);
  if (pendingLoads.has(cacheKey)) return pendingLoads.get(cacheKey);

  const promise = loader
    .loadAsync(url)
    .then((gltf) => {
      const raw = gltf.scene;
      enhanceMaterials(raw, flatShade);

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
      pivot.position.set(
        -center.x * scale,
        -box.min.y * scale,
        -center.z * scale
      );
      normalized.add(pivot);
      normalized.updateMatrixWorld(true);

      const finalBox = new THREE.Box3().setFromObject(normalized);
      normalized.userData.height = finalBox.max.y - finalBox.min.y;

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
  const aircraftJobs = Object.entries(MODEL_SPECS).map(([key, spec]) =>
    loadNormalized(`model:${key}`, spec.url, {
      rotY: spec.rotY,
      targetSpan: spec.targetSpan,
      flatShade: spec.flatShade,
    })
  );
  const propJobs = Object.entries(PROP_URLS).map(([key, url]) =>
    loadNormalized(`prop:${key}`, url, { targetHeight: 1.0, flatShade: true })
  );
  await Promise.all([...aircraftJobs, ...propJobs]);
}

export async function createHistoricalModel(key, { inFlight = false } = {}) {
  const spec = MODEL_SPECS[key];
  if (!spec) return createFallbackPlaceholder();

  const tpl = await loadNormalized(`model:${key}`, spec.url, {
    rotY: spec.rotY,
    targetSpan: spec.targetSpan,
    flatShade: spec.flatShade,
  });
  if (!tpl) return createFallbackPlaceholder();

  const clone = tpl.clone(true);

  if (inFlight && !spec.isShip) {
    const h = tpl.userData.height || 2;
    clone.children[0].position.y -= h * 0.45;
  }

  let propNode = null;
  clone.traverse((child) => {
    const n = (child.name || '').toLowerCase();
    if (n.includes('gear') && inFlight) {
      child.visible = false;
    }
    if (n.includes('propeller') || n.includes('prop')) {
      propNode = child;
    }
  });

  if (inFlight && !spec.isJet && !spec.isShip && !propNode) {
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 1.05, 16),
      new THREE.MeshBasicMaterial({
        color: COLORS.hex.warmPaper,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    disc.position.set(0, 0.1, -spec.targetSpan * 0.45);
    clone.add(disc);
    propNode = disc;
  }

  let afterburner = null;
  if (inFlight && spec.isJet) {
    afterburner = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 2.5, 8),
      new THREE.MeshBasicMaterial({
        color: COLORS.hex.amberGold,
        transparent: true,
        opacity: 0.85,
      })
    );
    afterburner.rotation.x = Math.PI / 2;
    afterburner.position.set(0, 0.1, spec.targetSpan * 0.56);
    clone.add(afterburner);
  }

  clone.userData.propeller = propNode;
  clone.userData.afterburner = afterburner;
  clone.userData.isJet = Boolean(spec.isJet);
  return clone;
}

// Loads a normalized Kenney/Quaternius CC0 airfield prop scaled cleanly to targetHeight (bottom at Y=0)
export async function loadPropModel(propKey, targetHeight = 2.0) {
  const url = PROP_URLS[propKey];
  if (!url) return new THREE.Group();
  const tpl = await loadNormalized(`prop:${propKey}`, url, { targetHeight: 1.0, flatShade: true });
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
      new THREE.MeshStandardMaterial({ color: 0x4b5842, flatShading: true })
    )
  );
  return g;
}
