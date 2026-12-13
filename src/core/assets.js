// Cohesive CC0 1.0 Low-Poly 3D Model Registry & GLTFLoader Cache.
// Automatically generates box-projected UVs for untextured Zuujis aircraft, downscales embedded
// enemy warship/bomber textures to nearest-neighbor PS1 bitmaps, and applies vertex-snapping materials.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORS } from '../config.js';
import { getPsxTextures, pixelateExistingTexture } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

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
    category: 'aircraft',
    flatShade: false,
  },
  f86_sabre: {
    url: './models/f86-sabre.glb',
    targetSpan: 11.4,
    rotY: 0,
    isJet: true,
    hasGearNode: true,
    category: 'aircraft',
    flatShade: false,
  },
  mig_15: {
    url: './models/mig15.glb',
    targetSpan: 10.4,
    rotY: 0,
    isJet: true,
    hasGearNode: true,
    category: 'aircraft',
    flatShade: false,
  },
  f4_phantom: {
    url: './models/f4-phantom.glb',
    targetSpan: 12.6,
    rotY: 0,
    isJet: true,
    hasGearNode: true,
    category: 'aircraft',
    flatShade: false,
  },
  ww2_bomber: {
    url: './models/ww2-bomber.glb',
    targetSpan: 24.0,
    rotY: Math.PI,
    isJet: false,
    category: 'enemy',
    flatShade: false,
  },
  ww2_battleship: {
    url: './models/ww2-battleship.glb',
    targetSpan: 70.0,
    rotY: 3.822,
    isShip: true,
    category: 'enemy',
    flatShade: false,
  },
  ww2_carrier: {
    url: './models/ww2-carrier.glb',
    targetSpan: 66.0,
    rotY: Math.PI,
    isShip: true,
    category: 'enemy',
    flatShade: false,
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
  pine_green: { url: './models/props/pine-green.glb', category: 'foliage' },
  pine_autumn: { url: './models/props/pine-autumn.glb', category: 'foliage' },
};

function ensureBoxUVs(geometry, tileSize = 1.4) {
  if (!geometry || geometry.attributes.uv || !geometry.attributes.position) return;
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }

  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const invTile = 1 / tileSize;

  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = px * invTile;
      v = pz * invTile;
    } else if (nx >= ny && nx >= nz) {
      u = pz * invTile;
      v = py * invTile;
    } else {
      u = px * invTile;
      v = py * invTile;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
}

function enhanceMaterials(root, { category = 'aircraft', forceFlat = false } = {}) {
  const tex = getPsxTextures();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;

    if (category === 'aircraft') {
      ensureBoxUVs(obj.geometry, 1.4);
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
          mat.map = pixelateExistingTexture(mat.map, 112);
          mat.flatShading = false;
          mat.roughness = 0.9;
          mat.metalness = 0.06;
        } else {
          const lum = mat.color
            ? 0.299 * mat.color.r + 0.587 * mat.color.g + 0.114 * mat.color.b
            : 0.5;
          const isDarkOrGlass = mat.transparent || lum < 0.12;

          if (!isDarkOrGlass) {
            let chosenTex = tex.militaryProp;
            if (category === 'aircraft') chosenTex = tex.aircraftMetal;
            else if (category === 'foliage') chosenTex = tex.foliagePixel;
            else if (category === 'tent') chosenTex = tex.tentCanvas;

            mat.map = chosenTex;
            if (mat.color) {
              mat.color.setRGB(
                Math.min(1, mat.color.r * 1.12),
                Math.min(1, mat.color.g * 1.12),
                Math.min(1, mat.color.b * 1.12)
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
  { rotY = 0, targetSpan = null, targetHeight = null, flatShade = false, category = 'prop' } = {}
) {
  if (templateCache.has(cacheKey)) return templateCache.get(cacheKey);
  if (pendingLoads.has(cacheKey)) return pendingLoads.get(cacheKey);

  const promise = loader
    .loadAsync(url)
    .then((gltf) => {
      const raw = gltf.scene;
      enhanceMaterials(raw, { category, forceFlat: flatShade });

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
      category: spec.category,
    })
  );
  const propJobs = Object.entries(PROP_SPECS).map(([key, spec]) =>
    loadNormalized(`prop:${key}`, spec.url, {
      targetHeight: 1.0,
      flatShade: false,
      category: spec.category,
    })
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
    category: spec.category,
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
      new THREE.RingGeometry(0.18, 1.05, 12),
      new THREE.MeshBasicMaterial({
        color: COLORS.hex.warmPaper,
        transparent: true,
        opacity: 0.25,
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
      new THREE.ConeGeometry(0.42, 2.5, 6),
      new THREE.MeshBasicMaterial({
        color: COLORS.hex.amberGold,
        transparent: true,
        opacity: 0.9,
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
  const spec = PROP_SPECS[propKey];
  if (!spec) return new THREE.Group();
  const tpl = await loadNormalized(`prop:${propKey}`, spec.url, {
    targetHeight: 1.0,
    flatShade: false,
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
