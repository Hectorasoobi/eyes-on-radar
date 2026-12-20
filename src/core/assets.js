// Historical 1940s Luftwaffe & Allied Air/Naval 3D Model Registry & GLTFLoader Cache.
// Supports taildragger ground stance in Hangar, fixed vs retractable landing gear, dual propellers (Do 335),
// twin jet exhaust cones (Me 262), real Hangar shadow casting, and crisp 256px PS1 nearest-neighbor camos.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { COLORS } from '../config.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';
import fleetManifest from '../data/fleetManifest.json';

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);
const texLoader = new THREE.TextureLoader();
const templateCache = new Map();
const cockpitCache = new Map();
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
    tricycleGear: {
      halfTrack: 0.145,
      mainZ: 0.48,
      noseZ: 0.14,
      mainTireR: 0.36,
      noseTireR: 0.24,
      clearance: 0.78,
    },
    taildraggerPitch: 0,
    category: 'aircraft',
    texMaxDim: 256,
  },
  f4u_corsair: {
    url: './models/f4u-corsair.glb',
    targetSpan: 12.2,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    autoPitch: true,
    category: 'aircraft',
    texMaxDim: 256,
    lazy: true,
    fallbackKey: 'fw190_a8',
  },
  p47_thunderbolt: {
    url: './models/p47-thunderbolt.glb',
    targetSpan: 12.4,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    autoPitch: true,
    category: 'aircraft',
    texMaxDim: 256,
    lazy: true,
    fallbackKey: 'fw190_a8',
  },
  hurricane_mk2: {
    url: './models/hurricane-mk2.glb',
    targetSpan: 12.2,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    autoPitch: true,
    category: 'aircraft',
    texMaxDim: 256,
    lazy: true,
    fallbackKey: 'bf109_g14',
  },
  spitfire_mk9: {
    url: './models/spitfire-mk9.glb',
    targetSpan: 11.2,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    paramGear: { halfTrack: 0.254, mainZ: 0.4, tireR: 0.33, strut: 0.95 },
    taildraggerPitch: 0.19,
    category: 'aircraft',
    texMaxDim: 256,
    lazy: true,
    fallbackKey: 'bf109_g14',
  },
  a6m2_zero: {
    url: './models/a6m2-zero.glb',
    targetSpan: 11.8,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    paramGear: { halfTrack: 0.15, mainZ: 0.37, tireR: 0.3, strut: 0.85 },
    taildraggerPitch: 0.19,
    category: 'aircraft',
    texMaxDim: 256,
    lazy: true,
    fallbackKey: 'bf109_g14',
  },
  ki84_hayate: {
    url: './models/ki84-hayate.glb',
    targetSpan: 11.0,
    rotY: 0,
    isJet: false,
    fixedGear: false,
    paramGear: { halfTrack: 0.19, mainZ: 0.38, tireR: 0.32, strut: 0.9 },
    taildraggerPitch: 0.19,
    category: 'aircraft',
    texMaxDim: 256,
    lazy: true,
    fallbackKey: 'fw190_a8',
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
    lazy: true,
  },
};

// Merge all converted FGAddon aircraft from src/data/fleetManifest.json into MODEL_SPECS (all lazy!)
for (const entry of fleetManifest.aircraft || []) {
  if (MODEL_SPECS[entry.id]) {
    const cur = MODEL_SPECS[entry.id];
    cur.lazy = true;
    cur.cockpitUrl = entry.cockpitUrl || null;
    cur.cockpitEyeRaw = entry.cockpitEyeRaw || null;
    cur.roleClass = entry.roleClass || cur.roleClass || 'fighter';
    cur.gearType = entry.gearType || cur.gearType || 'taildragger';
    if (entry.id === 'b17_fortress') {
      cur.targetSpan = entry.targetSpan || 31.6;
      cur.category = 'aircraft';
      cur.autoGear = true;
    }
  } else {
    MODEL_SPECS[entry.id] = {
      url: entry.url,
      targetSpan: entry.targetSpan || 12.0,
      rotY: 0,
      isJet: entry.roleClass === 'jet',
      fixedGear: entry.gearType === 'seaplane' || entry.id === 'ju87_stuka' || entry.id === 'd3a_val',
      autoGear: true,
      autoPitch: true,
      category: 'aircraft',
      texMaxDim: entry.roleClass === 'bomber' || entry.roleClass === 'patrol' ? 384 : 256,
      lazy: true,
      cockpitUrl: entry.cockpitUrl || null,
      cockpitEyeRaw: entry.cockpitEyeRaw || null,
      roleClass: entry.roleClass || 'fighter',
      gearType: entry.gearType || 'taildragger',
      fallbackKey: entry.roleClass === 'bomber' || entry.roleClass === 'patrol' ? 'b17_fortress' : 'bf109_g14',
    };
  }
}
for (const spec of Object.values(MODEL_SPECS)) {
  spec.lazy = true;
}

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

export function repairZeroNormals(geo) {
  const posAttr = geo?.attributes?.position;
  if (!posAttr) return;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const normalAttr = geo.attributes.normal;
  if (!normalAttr) return;

  const bad = new Set();
  for (let i = 0; i < normalAttr.count; i += 1) {
    const nx = normalAttr.getX(i);
    const ny = normalAttr.getY(i);
    const nz = normalAttr.getZ(i);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz) || nx * nx + ny * ny + nz * nz < 1e-6) {
      bad.add(i);
    }
  }
  if (bad.size === 0) return;

  const index = geo.index;
  const triVertCount = index ? index.count : posAttr.count;
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceN = new THREE.Vector3();

  for (let i = 0; i + 2 < triVertCount; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    if (!bad.has(a) && !bad.has(b) && !bad.has(c)) continue;

    pA.fromBufferAttribute(posAttr, a);
    pB.fromBufferAttribute(posAttr, b);
    pC.fromBufferAttribute(posAttr, c);
    ab.subVectors(pB, pA);
    ac.subVectors(pC, pA);
    faceN.crossVectors(ab, ac);
    const len = faceN.length();
    if (len <= 1e-8) continue;

    faceN.multiplyScalar(1 / len);
    for (const v of [a, b, c]) {
      if (bad.has(v)) {
        normalAttr.setXYZ(v, faceN.x, faceN.y, faceN.z);
        bad.delete(v);
      }
    }
    if (bad.size === 0) break;
  }

  for (const v of bad) {
    normalAttr.setXYZ(v, 0, 1, 0);
  }
  normalAttr.needsUpdate = true;
}

function enhanceMaterials(root, { category = 'aircraft', texMaxDim = 256, forceFlat = false } = {}) {
  const tex = getPsxTextures();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    repairZeroNormals(obj.geometry);

    if (category === 'aircraft' || category === 'prop') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;

      if (mat.isMeshStandardMaterial) {
        mat.envMapIntensity = 1.05;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.metalnessMap = null;

        if (mat.map && mat.map.image) {
          mat.map.generateMipmaps = true;
          mat.map.minFilter = THREE.LinearMipmapLinearFilter;
          mat.map.magFilter = THREE.LinearFilter;
          mat.map.anisotropy = 8;
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.needsUpdate = true;
          mat.flatShading = false;
          mat.roughness = 0.68;
          mat.metalness = 0.16;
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
      const finalSize = new THREE.Vector3();
      finalBox.getSize(finalSize);
      normalized.userData.height = finalSize.y;
      normalized.userData.span = finalSize.x;
      normalized.userData.length = finalSize.z;
      normalized.userData.scale = scale;
      normalized.userData.normOffset = pivot.position.clone();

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

// Strict Lazy-Load: On initial startup, fetch ONLY the single active lobby aircraft (+ SC250 bomb trolley prop).
export async function preloadAllModels(initialAircraftId = 'bf109_g14') {
  const jobs = [
    loadPropModel('sc250_bomb', 0.62),
  ];
  const spec = MODEL_SPECS[initialAircraftId] || MODEL_SPECS.bf109_g14;
  if (spec) {
    jobs.push(
      loadNormalized(`model:${initialAircraftId}`, spec.url, {
        rotY: spec.rotY,
        targetSpan: spec.targetSpan,
        category: spec.category,
        texMaxDim: spec.texMaxDim || 256,
      })
    );
  }
  await Promise.all(jobs);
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

// ---- Precise visible-vertex helpers (no inflated bounding-box corners) ----
const _hv = new THREE.Vector3();
function isShownInTree(obj, root) {
  for (let o = obj; o; o = o.parent) {
    if (!o.visible) return false;
    if (o === root) break;
  }
  return true;
}
function forEachVisibleVertex(root, cb, skipFn = null) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !isShownInTree(obj, root)) return;
    if (/shadow|helper|bbox|hitbox|_lobbyMarkings/i.test(obj.name || '')) return;
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (m && (m.visible === false || (m.transparent && m.opacity <= 0.02))) return;
    if (skipFn && skipFn(obj)) return;
    const pos = obj.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i += 1) {
      _hv.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      cb(_hv);
    }
  });
}

// Shifts aircraftRoot.position.y so the lowest VISIBLE mesh vertex (tire bottoms) sits exactly on targetY.
export function groundAircraftToY(aircraftRoot, targetY) {
  if (!aircraftRoot) return null;
  let minY = Infinity;
  forEachVisibleVertex(aircraftRoot, (v) => {
    if (v.y < minY) minY = v.y;
  });
  if (!Number.isFinite(minY)) return null;
  aircraftRoot.position.y += targetY - minY;
  aircraftRoot.updateMatrixWorld(true);
  return minY;
}

// World-space visible vertices lower than maxY (used to find the real wheel contact patches for chocks).
export function collectLowVertices(root, maxY) {
  const pts = [];
  forEachVisibleVertex(root, (v) => {
    if (v.y <= maxY) pts.push(v.clone());
  });
  return pts;
}

function isUnder(obj, node) {
  for (let o = obj; o; o = o.parent) if (o === node) return true;
  return false;
}

function computeBodyBounds(clone, gearNode) {
  const box = new THREE.Box3();
  forEachVisibleVertex(
    clone,
    (v) => box.expandByPoint(v),
    (obj) => {
      if (gearNode && isUnder(obj, gearNode)) return true;
      return /^(propeller|prop)$/i.test(obj.parent?.name || '') || /^(propeller|prop)$/i.test(obj.name || '');
    }
  );
  return box;
}

// Procedural extended taildragger gear scaled to the model's real size (for GLBs whose gear is modelled retracted).
function buildParametricTaildraggerGear(box, { halfTrack, mainZ, tireR, strut }) {
  const g = new THREE.Group();
  g.name = 'procedural_gear';
  const span = box.max.x - box.min.x;
  const len = box.max.z - box.min.z;
  const strutMat = applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x5c6659, roughness: 0.65, metalness: 0.32 }));
  const darkMat = applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x363b40, roughness: 0.55, metalness: 0.55 }));
  const tireMat = applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.94, metalness: 0.04 }));

  const belly = box.min.y;
  const footX = halfTrack * span;
  const rootX = footX * 0.6;
  const zMain = box.min.z + mainZ * len;
  const topY = belly + 0.35;
  const wheelY = topY - strut;
  const tailZ = box.max.z - 0.07 * len;
  const tailR = 0.16;
  const mainBottom = wheelY - tireR;
  const tailBottom = mainBottom + (tailZ - zMain) * Math.tan(0.19);
  const tailY = tailBottom + tailR;

  for (const side of [-1, 1]) {
    const start = new THREE.Vector3(side * rootX, topY, zMain);
    const end = new THREE.Vector3(side * footX, wheelY, zMain - 0.05);
    const dir = end.clone().sub(start);
    const oleo = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, dir.length(), 7), strutMat);
    oleo.position.copy(start).addScaledVector(dir, 0.5);
    oleo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.add(oleo);
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.05, dir.length() * 0.7, 0.22), strutMat);
    fairing.position.copy(start).addScaledVector(dir, 0.42);
    fairing.quaternion.copy(oleo.quaternion);
    g.add(fairing);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(tireR, tireR, 0.17, 12), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.copy(end).add(new THREE.Vector3(side * 0.07, 0, 0));
    g.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(tireR * 0.52, tireR * 0.52, 0.19, 10), darkMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(tire.position);
    g.add(hub);
  }
  const tailStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.42, 6), darkMat);
  tailStrut.position.set(0, tailY + 0.2, tailZ - 0.05);
  g.add(tailStrut);
  const tailTire = new THREE.Mesh(new THREE.CylinderGeometry(tailR, tailR, 0.1, 10), tireMat);
  tailTire.rotation.z = Math.PI / 2;
  tailTire.position.set(0, tailY, tailZ);
  g.add(tailTire);
  g.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });
  return g;
}

// Procedural tricycle landing gear (nose + twin main oleos, braces, bay doors, thick tires & hubs)
// for jets like the Me 262 whose source AC3D model omits gear struts.
function buildParametricTricycleGear(
  box,
  { halfTrack = 0.145, mainZ = 0.48, noseZ = 0.14, mainTireR = 0.36, noseTireR = 0.24, clearance = 0.78 } = {}
) {
  const g = new THREE.Group();
  g.name = 'procedural_tricycle_gear';
  const span = box.max.x - box.min.x;
  const len = box.max.z - box.min.z;
  const strutMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0x626b62, roughness: 0.62, metalness: 0.35 })
  );
  const darkMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0x2f343a, roughness: 0.52, metalness: 0.58 })
  );
  const chromeMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.28, metalness: 0.85 })
  );
  const tireMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.94, metalness: 0.04 })
  );

  const belly = box.min.y;
  const wheelBottomY = belly - clearance;
  const zMain = box.min.z + mainZ * len;
  const zNose = box.min.z + noseZ * len;

  // Nose landing gear (forward-raked oleo + chrome piston + scissor link + fork + bay door + tire)
  const noseHubY = wheelBottomY + noseTireR;
  const noseTopY = belly + 0.52;
  const noseStart = new THREE.Vector3(0, noseTopY, zNose + 0.26);
  const noseEnd = new THREE.Vector3(0, noseHubY, zNose);
  const nDir = noseEnd.clone().sub(noseStart);
  const nLen = nDir.length();
  const noseOleo = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, nLen * 0.68, 8), strutMat);
  noseOleo.position.copy(noseStart).addScaledVector(nDir, 0.34);
  noseOleo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nDir.clone().normalize());
  g.add(noseOleo);

  const nosePiston = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, nLen * 0.42, 8), chromeMat);
  nosePiston.position.copy(noseStart).addScaledVector(nDir, 0.78);
  nosePiston.quaternion.copy(noseOleo.quaternion);
  g.add(nosePiston);

  const noseDoor = new THREE.Mesh(new THREE.BoxGeometry(0.05, nLen * 0.55, 0.36), strutMat);
  noseDoor.position.set(0.24, (noseTopY + noseHubY) * 0.5 + 0.08, zNose + 0.14);
  noseDoor.rotation.z = -0.18;
  g.add(noseDoor);

  const noseFork = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.1), darkMat);
  noseFork.position.set(0, noseHubY + noseTireR * 0.35, zNose);
  g.add(noseFork);

  const noseTire = new THREE.Mesh(new THREE.CylinderGeometry(noseTireR, noseTireR, 0.18, 12), tireMat);
  noseTire.rotation.z = Math.PI / 2;
  noseTire.position.set(0, noseHubY, zNose);
  g.add(noseTire);

  const noseHub = new THREE.Mesh(
    new THREE.CylinderGeometry(noseTireR * 0.52, noseTireR * 0.52, 0.2, 10),
    darkMat
  );
  noseHub.rotation.z = Math.PI / 2;
  noseHub.position.copy(noseTire.position);
  g.add(noseHub);

  // Twin Main Landing Gear (inward-leaning oleos, braces, bay doors, thick tires & hubs)
  const mainHubY = wheelBottomY + mainTireR;
  const mainTopY = belly + 0.62;
  const footX = halfTrack * span;
  const rootX = footX * 0.78;
  for (const side of [-1, 1]) {
    const start = new THREE.Vector3(side * rootX, mainTopY, zMain);
    const end = new THREE.Vector3(side * footX, mainHubY, zMain - 0.06);
    const dir = end.clone().sub(start);
    const mLen = dir.length();

    const oleo = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, mLen * 0.65, 8), strutMat);
    oleo.position.copy(start).addScaledVector(dir, 0.33);
    oleo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.add(oleo);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, mLen * 0.44, 8), chromeMat);
    piston.position.copy(start).addScaledVector(dir, 0.78);
    piston.quaternion.copy(oleo.quaternion);
    g.add(piston);

    // Diagonal retraction brace
    const bStart = new THREE.Vector3(side * (rootX * 0.48), mainTopY - 0.08, zMain + 0.34);
    const bEnd = new THREE.Vector3(side * ((rootX + footX) * 0.5), (mainTopY + mainHubY) * 0.5, zMain - 0.02);
    const bDir = bEnd.clone().sub(bStart);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, bDir.length(), 6), darkMat);
    brace.position.copy(bStart).addScaledVector(bDir, 0.5);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.clone().normalize());
    g.add(brace);

    // Outer gear fairing door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, mLen * 0.68, 0.42), strutMat);
    door.position.copy(start).addScaledVector(dir, 0.42);
    door.position.x += side * 0.14;
    door.quaternion.copy(oleo.quaternion);
    g.add(door);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(mainTireR, mainTireR, 0.24, 14), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(end.x + side * 0.1, mainHubY, end.z);
    g.add(tire);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(mainTireR * 0.52, mainTireR * 0.52, 0.26, 10),
      darkMat
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(tire.position);
    g.add(hub);
  }

  g.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });
  return g;
}

// Derives the exact nose-up ground stance of a taildragger from its main-wheel & tailwheel bottoms.
function computeAutoTaildraggerPitch(clone, gearNode) {
  if (!gearNode) return 0.19;
  let zMin = Infinity;
  let zMax = -Infinity;
  const pts = [];
  clone.updateMatrixWorld(true);
  gearNode.traverse((m) => {
    if (!m.isMesh || !m.geometry) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      pts.push(v);
      if (v.z < zMin) zMin = v.z;
      if (v.z > zMax) zMax = v.z;
    }
  });
  if (!pts.length) return 0.19;
  const split = zMin + 0.62 * (zMax - zMin);
  let front = null;
  let rear = null;
  for (const v of pts) {
    if (v.z < split) {
      if (!front || v.y < front.y) front = v;
    } else if (!rear || v.y < rear.y) {
      rear = v;
    }
  }
  if (!front || !rear || rear.z - front.z < 1) return 0.19;
  const th = Math.atan((rear.y - front.y) / (rear.z - front.z));
  return Math.min(0.32, Math.max(0.05, th));
}

// Painted steel/timber beaching dolly cradle for seaplanes & flying boats parked on the concrete apron/runway
function buildBeachingCradle(box) {
  const g = new THREE.Group();
  g.name = 'procedural_beaching_cradle';
  const span = Math.max(8, box.max.x - box.min.x);
  const len = Math.max(6, box.max.z - box.min.z);
  const steelMat = applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x454f59, roughness: 0.72, metalness: 0.38 }));
  const timberMat = applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x735235, roughness: 0.92, metalness: 0.04 }));
  const tireMat = applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.95, metalness: 0.05 }));

  const halfW = Math.min(2.6, Math.max(1.2, span * 0.11));
  const halfL = Math.min(4.2, Math.max(1.6, len * 0.2));
  const cz = (box.min.z + box.max.z) * 0.45;
  const hullY = box.min.y;
  const wheelR = Math.min(0.55, Math.max(0.28, span * 0.018));
  const deckY = hullY - 0.12;
  const wheelY = deckY - wheelR * 1.1;

  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, halfL * 2), steelMat);
    rail.position.set(sx * halfW, deckY, cz);
    g.add(rail);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, halfL * 1.5), timberMat);
    pad.position.set(sx * halfW * 0.85, hullY + 0.08, cz);
    g.add(pad);

    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * (halfW + 0.18), wheelY, cz + sz * (halfL * 0.72));
      g.add(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.48, wheelR * 0.48, 0.29, 8), steelMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      g.add(hub);
    }
  }
  for (const sz of [-1, 1]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.1, 0.22, 0.24), steelMat);
    cross.position.set(0, deckY, cz + sz * (halfL * 0.72));
    g.add(cross);
  }
  g.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });
  return g;
}

// Procedural stylized 1940s WWII generic cockpit frame for aircraft lacking convertible FGAddon interiors
function buildGenericWW2Cockpit(roleClass, camLocal) {
  const g = new THREE.Group();
  g.name = 'generic_ww2_cockpit';
  const isWide = roleClass === 'bomber' || roleClass === 'patrol';
  const w = isWide ? 1.72 : 0.82;
  const zPanel = -0.78;
  const yBase = -0.34;

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x262d28, roughness: 0.8, metalness: 0.3 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1d2326, roughness: 0.72, metalness: 0.45 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x2c3b2f });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8bb6c9, transparent: true, opacity: 0.14, roughness: 0.2 });

  // Coaming / glare shield + main instrument panel
  const coam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.48), metalMat);
  coam.position.set(0, -0.14, zPanel + 0.08);
  g.add(coam);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.38, 0.08), metalMat);
  panel.position.set(0, yBase, zPanel);
  g.add(panel);

  // Subtle recessed dial faces across panel
  const dialCount = isWide ? 6 : 4;
  for (let i = 0; i < dialCount; i += 1) {
    const dx = ((i / (dialCount - 1)) - 0.5) * (w * 0.72);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 12), glowMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, yBase + (i % 2 === 0 ? 0.06 : -0.06), zPanel + 0.045);
    g.add(dial);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.008, 6, 12), frameMat);
    rim.position.set(dx, yBase + (i % 2 === 0 ? 0.06 : -0.06), zPanel + 0.05);
    g.add(rim);
  }

  // Side sills & windshield bow struts (keeps forward view wide open!)
  for (const s of [-1, 1]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 1.35), metalMat);
    sill.position.set(s * (w * 0.5), yBase + 0.05, -0.2);
    g.add(sill);

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.56, 0.045), frameMat);
    pillar.position.set(s * (w * 0.42), 0.14, zPanel + 0.2);
    pillar.rotation.z = s * 0.22;
    pillar.rotation.x = 0.28;
    g.add(pillar);
  }
  const topArch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.042, 0.045), frameMat);
  topArch.position.set(0, 0.39, zPanel + 0.31);
  g.add(topArch);

  const windscreen = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, 0.5), glassMat);
  windscreen.position.set(0, 0.14, zPanel + 0.23);
  windscreen.rotation.x = -0.3;
  g.add(windscreen);

  // Reflector glass mount for fighters
  if (!isWide) {
    const sightBase = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.14), frameMat);
    sightBase.position.set(0, -0.04, zPanel + 0.18);
    g.add(sightBase);
    const sightGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.095), glassMat);
    sightGlass.position.set(0, 0.04, zPanel + 0.22);
    sightGlass.rotation.x = -0.42;
    g.add(sightGlass);
  }

  // Stick / Yoke
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.4, 8), frameMat);
  stick.position.set(0, yBase - 0.12, -0.48);
  stick.rotation.x = 0.18;
  g.add(stick);
  if (isWide) {
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 12), frameMat);
    yoke.position.set(0, yBase + 0.08, -0.44);
    g.add(yoke);
  }

  g.position.copy(camLocal);
  return g;
}

export function getModelSpec(key) {
  return MODEL_SPECS[key] || null;
}

function isTricycleGearNode(gearNode, span) {
  if (!gearNode) return false;
  let frontLow = null;
  let rearLow = null;
  gearNode.traverse((m) => {
    if (!m.isMesh || !m.geometry) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (!frontLow || v.z < frontLow.z) frontLow = v;
      if (!rearLow || v.z > rearLow.z) rearLow = v;
    }
  });
  if (!frontLow || !rearLow) return false;
  // Tricycle if frontmost wheel lies near centerline (nose gear) and spans noticeably forward
  return Math.abs(frontLow.x) < span * 0.08 && rearLow.z - frontLow.z > 1.2 && Math.abs(frontLow.y - rearLow.y) < 0.7;
}

// Lazy-loads separate Draco 3D cockpit GLB directly inside exterior pivot (or builds generic WWII frame).
export async function loadAircraftCockpit(key, exteriorClone, roleClass = 'fighter', camLocal = new THREE.Vector3(0, 1.1, -0.6)) {
  if (!exteriorClone) return null;
  const spec = MODEL_SPECS[key];
  const pivot = exteriorClone.children[0];
  let cockpitObj = null;

  if (spec?.cockpitUrl) {
    if (cockpitCache.has(key)) {
      const cached = cockpitCache.get(key);
      if (cached) cockpitObj = cached.clone(true);
    } else {
      try {
        const gltf = await loader.loadAsync(spec.cockpitUrl);
        const raw = gltf.scene;
        raw.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return;
          repairZeroNormals(obj.geometry);
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (mat.isMeshStandardMaterial) {
              mat.side = THREE.DoubleSide;
              if (mat.map) {
                mat.map.generateMipmaps = true;
                mat.map.minFilter = THREE.LinearMipmapLinearFilter;
                mat.map.magFilter = THREE.LinearFilter;
                mat.map.anisotropy = 8;
                mat.map.colorSpace = THREE.SRGBColorSpace;
                mat.map.needsUpdate = true;
              }
              if (mat.transparent) {
                mat.opacity = Math.min(mat.opacity, 0.22);
                mat.depthWrite = false;
              }
              mat.roughness = mat.transparent ? 0.2 : 0.82;
              mat.metalness = mat.transparent ? 0.12 : 0.16;
            }
            applyPsxMaterial(mat, { snap: false });
          }
        });
        cockpitCache.set(key, raw);
        cockpitObj = raw.clone(true);
      } catch (err) {
        console.warn(`[Cockpit] Fallback for ${key}:`, err?.message || err);
        cockpitCache.set(key, null);
      }
    }
  }

  if (cockpitObj && pivot) {
    // Attach inside normalized exterior pivot so scale/offset/rotation match millimeter-for-millimeter!
    cockpitObj.name = 'cockpit_3d_fg';
    pivot.add(cockpitObj);
    return { node: cockpitObj, isAuthentic: true };
  }

  const fallback = buildGenericWW2Cockpit(roleClass, camLocal);
  exteriorClone.add(fallback);
  return { node: fallback, isAuthentic: false };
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
  const propellers = [];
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
    if (/^propeller(_\d+)?$/.test(n) || n === 'prop') {
      if (!propNode) propNode = child;
      propellers.push(child);
    } else if (n === 'propeller_rear') {
      propRearNode = child;
    }
  });

  let resolvedPitch = spec.taildraggerPitch || 0;
  if (spec.tricycleGear) {
    if (gearNode) gearNode.visible = false;
    const bodyBox = computeBodyBounds(clone, gearNode);
    const tg = buildParametricTricycleGear(bodyBox, spec.tricycleGear);
    tg.visible = !inFlight;
    clone.add(tg);
    gearNode = tg;
    resolvedPitch = 0;
  } else if (spec.paramGear) {
    if (gearNode) gearNode.visible = false;
    const bodyBox = computeBodyBounds(clone, gearNode);
    const pg = buildParametricTaildraggerGear(bodyBox, spec.paramGear);
    pg.visible = !inFlight;
    clone.add(pg);
    gearNode = pg;
  } else if (spec.autoGear && !spec.isShip) {
    const bodyBox = computeBodyBounds(clone, gearNode);
    let gearMinY = Infinity;
    if (gearNode) {
      clone.updateMatrixWorld(true);
      gearNode.traverse((m) => {
        if (!m.isMesh || !m.geometry) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          _hv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (_hv.y < gearMinY) gearMinY = _hv.y;
        }
      });
    }
    const hasExtendedGear = gearNode && gearMinY < bodyBox.min.y - 0.14;
    if (spec.gearType === 'seaplane' && !hasExtendedGear) {
      const cradle = buildBeachingCradle(bodyBox);
      cradle.visible = !inFlight;
      clone.add(cradle);
      gearNode = cradle;
      resolvedPitch = 0;
    } else if (!hasExtendedGear) {
      if (gearNode) gearNode.visible = false;
      if (spec.gearType === 'tricycle') {
        const tg = buildParametricTricycleGear(bodyBox, {
          halfTrack: 0.15, mainZ: 0.5, noseZ: 0.15,
          mainTireR: Math.max(0.28, (bodyBox.max.x - bodyBox.min.x) * 0.028),
          noseTireR: Math.max(0.2, (bodyBox.max.x - bodyBox.min.x) * 0.02),
          clearance: Math.max(0.65, (bodyBox.max.x - bodyBox.min.x) * 0.06),
        });
        tg.visible = !inFlight;
        clone.add(tg);
        gearNode = tg;
        resolvedPitch = 0;
      } else {
        const span = Math.max(8, bodyBox.max.x - bodyBox.min.x);
        const pg = buildParametricTaildraggerGear(bodyBox, {
          halfTrack: 0.16, mainZ: 0.36,
          tireR: Math.max(0.26, span * 0.025),
          strut: Math.max(0.75, span * 0.075),
        });
        pg.visible = !inFlight;
        clone.add(pg);
        gearNode = pg;
        resolvedPitch = 0.16;
      }
    } else if (hasExtendedGear) {
      if (spec.gearType === 'tricycle' || isTricycleGearNode(gearNode, bodyBox.max.x - bodyBox.min.x)) {
        resolvedPitch = 0;
      } else {
        resolvedPitch = computeAutoTaildraggerPitch(clone, gearNode);
      }
    }
  } else if (spec.autoPitch && gearNode) {
    resolvedPitch = computeAutoTaildraggerPitch(clone, gearNode);
  }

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
  if (!inFlight && !spec.isShip && resolvedPitch) {
    clone.rotation.x = resolvedPitch;
    clone.updateMatrixWorld(true);
    const pitchedBox = new THREE.Box3().setFromObject(clone);
    clone.position.y -= pitchedBox.min.y;
  }

  // Twin under-wing Jumo 004 exhaust flames for Me 262 / jets in flight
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
  clone.userData.propellers = propellers;
  clone.userData.gear = gearNode;
  clone.userData.fixedGear = Boolean(spec.fixedGear);
  clone.userData.taildraggerPitch = resolvedPitch;
  clone.userData.afterburner = afterburner;
  clone.userData.isJet = Boolean(spec.isJet);
  clone.userData.gearType = spec.gearType || 'taildragger';
  clone.userData.cockpitEyeRaw = spec.cockpitEyeRaw || null;
  clone.userData.normScale = tpl.userData.scale || 1;
  clone.userData.normOffset = tpl.userData.normOffset || new THREE.Vector3();
  clone.userData.span = tpl.userData.span || spec.targetSpan || 12;
  clone.userData.length = tpl.userData.length || 10;
  clone.userData.height = tpl.userData.height || 3.5;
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
