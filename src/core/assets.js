// CC0 1.0 Historical 3D Model Registry & GLTFLoader Cache.
// Loads verified real .glb aircraft & warships from public/models/ with exact axis calibration,
// automatic ground-contact normalization, landing-gear retraction in flight, and spinning props.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORS } from '../config.js';

const loader = new GLTFLoader();
const templateCache = new Map();
const pendingLoads = new Map();

// Calibrated metadata for every CC0 .glb model in public/models/
// All normalized models face -Z (Three.js forward), rest on Y=0 (for Hangar/Water), or center on Y=0 (for Flight).
const MODEL_SPECS = {
  spitfire_mk7: {
    url: './models/spitfire-mk7.glb',
    targetSpan: 11.2,
    rotY: 0,
    isJet: false,
    hasPropNode: true,
    hasGearNode: true,
  },
  ww2_fighter: {
    url: './models/ww2-fighter.glb',
    targetSpan: 10.6,
    rotY: Math.PI, // Nose originally +Z -> align forward along -Z
    isJet: false,
    hasPropNode: false,
    hasGearNode: false,
  },
  f86_sabre: {
    url: './models/f86-sabre.glb',
    targetSpan: 11.4,
    rotY: 0,
    isJet: true,
    hasPropNode: false,
    hasGearNode: true,
  },
  mig_15: {
    url: './models/mig15.glb',
    targetSpan: 10.4,
    rotY: 0,
    isJet: true,
    hasPropNode: false,
    hasGearNode: true,
  },
  ww2_bomber: {
    url: './models/ww2-bomber.glb',
    targetSpan: 24.0,
    rotY: Math.PI, // Nose originally at +Z -> flip to -Z
    isJet: false,
    hasPropNode: false,
    hasGearNode: false,
  },
  ww2_battleship: {
    url: './models/ww2-battleship.glb',
    targetSpan: 68.0,
    rotY: 3.822, // Aligns diagonal hull strictly along -Z with pointed bow forward
    isShip: true,
  },
  ww2_carrier: {
    url: './models/ww2-carrier.glb',
    targetSpan: 64.0,
    rotY: Math.PI, // Starboard island on +X, bow facing -Z
    isShip: true,
  },
};

function enhanceMaterials(root) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat.isMeshStandardMaterial) {
        mat.envMapIntensity = 1.0;
        if (mat.roughness > 0.85) mat.roughness = 0.78;
      }
    }
  });
}

async function loadTemplate(key) {
  if (templateCache.has(key)) return templateCache.get(key);
  if (pendingLoads.has(key)) return pendingLoads.get(key);

  const spec = MODEL_SPECS[key];
  if (!spec) return null;

  const promise = loader
    .loadAsync(spec.url)
    .then((gltf) => {
      const raw = gltf.scene;
      enhanceMaterials(raw);

      // Rotate first so bounding box measures aligned extents
      const pivot = new THREE.Group();
      raw.rotation.y = spec.rotY || 0;
      pivot.add(raw);
      pivot.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(pivot);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const majorDim = Math.max(size.x, size.z) || 1;
      const scale = spec.targetSpan / majorDim;

      const normalized = new THREE.Group();
      pivot.scale.setScalar(scale);
      pivot.position.set(
        -center.x * scale,
        -box.min.y * scale, // Bottom rests cleanly at Y = 0!
        -center.z * scale
      );
      normalized.add(pivot);
      normalized.updateMatrixWorld(true);

      const finalBox = new THREE.Box3().setFromObject(normalized);
      normalized.userData.height = finalBox.max.y - finalBox.min.y;
      normalized.userData.spec = spec;

      templateCache.set(key, normalized);
      return normalized;
    })
    .catch((err) => {
      console.warn(`[Assets] Failed to load ${spec.url}:`, err);
      return null;
    })
    .finally(() => {
      pendingLoads.delete(key);
    });

  pendingLoads.set(key, promise);
  return promise;
}

// Preload all historical aircraft & warships right at startup so Hangar & Missions switch instantaneously
export async function preloadAllModels() {
  await Promise.all(Object.keys(MODEL_SPECS).map((key) => loadTemplate(key)));
}

// Clones a ready-to-use historical 3D model with optional landing-gear hiding & jet afterburner
export async function createHistoricalModel(key, { inFlight = false } = {}) {
  const tpl = await loadTemplate(key);
  if (!tpl) {
    return createFallbackPlaceholder();
  }

  const clone = tpl.clone(true);
  const spec = MODEL_SPECS[key];

  // Center vertically for airborne flight; keep wheels/keel on Y = 0 for Hangar / Ocean!
  if (inFlight && !spec.isShip) {
    const h = tpl.userData.height || 2;
    clone.children[0].position.y -= h * 0.45;
  }

  let propNode = null;
  clone.traverse((child) => {
    const n = (child.name || '').toLowerCase();
    if (n.includes('gear') && inFlight) {
      child.visible = false; // Retract landing gear in flight!
    }
    if (n.includes('propeller') || n.includes('prop')) {
      propNode = child;
    }
  });

  // Add subtle translucent propeller spin disc for prop fighters in flight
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

  // Add glowing afterburner plume on 1950s early jets when flying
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

function createFallbackPlaceholder() {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(8, 1.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x4b5842, flatShading: true })
  );
  g.add(mesh);
  return g;
}
