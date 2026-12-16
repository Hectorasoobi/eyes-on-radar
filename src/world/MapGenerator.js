// 16km x 16km Multi-Theater Procedural World & Runway Generator
// Supports PACIFIC_ATOLL, NORWEGIAN_FJORD, and EL_ALAMEIN with:
// - Seeded multi-octave FBM heightfield terrain + slope & elevation multi-biome shading + PBR normal detail
// - Optional grayscale heightmap .png drop-in override from ./maps/<theater>.png
// - Smoothstep-flattened 1,200m x 60m friendly airfield runway at (0, runwayY, 5500)
// - Weathered tarmac, painted 09/27 markings, rubber skid marks, threshold/edge lights, animated windsock & theater props.

import * as THREE from 'three';
import { WORLD } from '../config.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';
import { getPsxTextures } from '../vfx/psxTextures.js';

export const THEATERS = {
  PACIFIC_ATOLL: {
    id: 'PACIFIC_ATOLL',
    shortName: 'PACIFIC',
    name: 'Pacific Atoll',
    subtitle: 'Coral Airfield Island & Open Shipping Lanes',
    runwayY: 16.0,
    hasOcean: true,
    fogColor: 0xb69c8c,
    fogDensity: 0.00011,
    runwayColor: 0x5c6269,
    runwayRoughness: 0.88,
  },
  NORWEGIAN_FJORD: {
    id: 'NORWEGIAN_FJORD',
    shortName: 'FJORD',
    name: 'Norwegian Fjord',
    subtitle: 'Snow-Capped Peaks, Misty Waterway & Valley Radar Complex',
    runwayY: 22.0,
    hasOcean: true,
    fogColor: 0x7f93a8,
    fogDensity: 0.000145,
    runwayColor: 0x555c65,
    runwayRoughness: 0.84,
  },
  EL_ALAMEIN: {
    id: 'EL_ALAMEIN',
    shortName: 'DESERT',
    name: 'El Alamein',
    subtitle: 'Golden-Hour Desert Dunes & Armored Supply Highway',
    runwayY: 26.0,
    hasOcean: false,
    fogColor: 0xd8ae7e,
    fogDensity: 0.00013,
    runwayColor: 0xa48c6a,
    runwayRoughness: 0.95,
  },
};

const pngHeightCache = new Map();
let activeTheaterId = 'PACIFIC_ATOLL';
const texLoader = new THREE.TextureLoader();

let sharedEnvTextures = null;
function makeFallbackNormalMap() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = Math.sin(x * 0.49 + y * 0.2) * 0.22;
      const ny = Math.cos(y * 0.49 - x * 0.3) * 0.22;
      const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function getSharedEnvTextures(onUpgrade) {
  if (!sharedEnvTextures) {
    const fallbackTerrainN = makeFallbackNormalMap();
    const fallbackRunwayN = makeFallbackNormalMap();
    const psx = getPsxTextures();
    const fallbackRunwayD = psx.concreteApron.clone();
    fallbackRunwayD.needsUpdate = true;

    sharedEnvTextures = {
      terrainNormal: fallbackTerrainN,
      runwayDiffuse: fallbackRunwayD,
      runwayNormal: fallbackRunwayN,
      loaded: false,
    };

    const loadTiled = (relPath, isSrgb, onReady) => {
      texLoader.load(
        `${import.meta.env.BASE_URL}${relPath}`,
        (t) => {
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
          t.needsUpdate = true;
          onReady(t);
        },
        undefined,
        () => {}
      );
    };

    loadTiled('textures/terrain_normal.jpg', false, (t) => {
      sharedEnvTextures.terrainNormal = t;
      onUpgrade?.();
    });
    loadTiled('textures/runway_asphalt.jpg', true, (t) => {
      sharedEnvTextures.runwayDiffuse = t;
      onUpgrade?.();
    });
    loadTiled('textures/runway_normal.jpg', false, (t) => {
      sharedEnvTextures.runwayNormal = t;
      onUpgrade?.();
    });
  }
  return sharedEnvTextures;
}

function buildRunwayMarkingsTexture() {
  const w = 512;
  const h = 2048;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Side edge stripes
  ctx.fillStyle = 'rgba(232, 226, 210, 0.78)';
  ctx.fillRect(18, 22, 10, h - 44);
  ctx.fillRect(w - 28, 22, 10, h - 44);

  // Dashed centerline
  for (let y = 260; y < h - 260; y += 92) {
    ctx.fillRect(w / 2 - 5, y, 10, 48);
  }

  // Dark weathered rubber touchdown skid marks (both ends)
  for (const ty of [340, h - 480]) {
    for (let s = 0; s < 26; s += 1) {
      const sx = w / 2 + ((s % 7) - 3) * 14 + (s % 2 === 0 ? -4 : 4);
      const len = 46 + (s % 5) * 28;
      const alpha = 0.22 + (s % 3) * 0.08;
      ctx.fillStyle = `rgba(18, 20, 22, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx - 3, ty + (s % 4) * 24, 6, len);
    }
  }

  // Threshold piano bars (North y=36, South y=h-126)
  ctx.fillStyle = 'rgba(236, 230, 214, 0.88)';
  for (const ty of [36, h - 126]) {
    for (let b = -3; b <= 3; b += 1) {
      if (b === 0) continue;
      ctx.fillRect(w / 2 + b * 54 - 11, ty, 22, 90);
    }
  }

  // Aiming point blocks
  ctx.fillRect(w / 2 - 88, 250, 28, 72);
  ctx.fillRect(w / 2 + 60, 250, 28, 72);
  ctx.fillRect(w / 2 - 88, h - 322, 28, 72);
  ctx.fillRect(w / 2 + 60, h - 322, 28, 72);

  // Runway Numbers: South "09" (player takeoff), North "27" (RTB landing approach)
  ctx.fillStyle = 'rgba(236, 230, 214, 0.9)';
  ctx.font = 'bold 88px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('09', w / 2, h - 190);

  ctx.save();
  ctx.translate(w / 2, 190);
  ctx.rotate(Math.PI);
  ctx.fillText('27', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic 2D seeded noise
function hash2(ix, iz, seed) {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c + (d - c) * ux - (a + (b - a) * ux)) * uz;
}

function fbm2(x, z, seed = 1, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * (valueNoise2(x * freq, z * freq, seed + i * 19.3) * 2 - 1);
    freq *= 2.05;
    amp *= 0.5;
  }
  return sum;
}

function ridgeFbm(x, z, seed = 7, octaves = 4) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    const n = 1 - Math.abs(valueNoise2(x * freq, z * freq, seed + i * 31.1) * 2 - 1);
    sum += amp * n * n;
    freq *= 2.03;
    amp *= 0.48;
  }
  return sum;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getTheaterRunwayInfo(theaterId = activeTheaterId) {
  const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
  return {
    x: WORLD.runwayPos.x,
    z: WORLD.runwayPos.z,
    y: spec.runwayY,
    surfaceOffset: 0.14,
    length: WORLD.runwayLength,
    width: WORLD.runwayWidth,
    thresholdSouthZ: WORLD.runwayPos.z + WORLD.runwayLength * 0.43,
    thresholdNorthZ: WORLD.runwayPos.z - WORLD.runwayLength * 0.43,
  };
}

// Smoothstep 1,200m x 60m Friendly Runway Zone Mask around (0, 5500)
function applyRunwayFlattenMask(rawHeight, x, z, runwayY) {
  const dx = Math.abs(x - WORLD.runwayPos.x);
  const dz = Math.abs(z - WORLD.runwayPos.z);

  if (dx <= 60 && dz <= 680) return runwayY;
  if (dx >= 280 || dz >= 1020) return rawHeight;

  const mx = smoothstep(60, 280, dx);
  const mz = smoothstep(680, 1020, dz);
  const blend = Math.max(mx, mz);
  return THREE.MathUtils.lerp(runwayY, rawHeight, blend);
}

export function fjordCenterX(z) {
  return Math.sin(z * 0.00042 + 0.4) * 1450 + Math.cos(z * 0.00085) * 380;
}

function computePacificHeight(x, z) {
  let h = -22;

  const dMain = Math.hypot((x - 0) * 0.85, (z - 5500) * 0.68);
  if (dMain < 1450) {
    const islandMask = 1 - smoothstep(620, 1450, dMain);
    const n = fbm2(x * 0.0011, z * 0.0011, 11, 3) * 28;
    const hillX = Math.hypot(x + 420, z - 5600);
    const hill = Math.max(0, 1 - hillX / 480) * 58;
    h = THREE.MathUtils.lerp(-22, 14 + n + hill, islandMask);
  }

  const volcanicIslands = [
    { x: -3700, z: -2200, r: 1280, peak: 340, seed: 2 },
    { x: 4200, z: -2600, r: 1380, peak: 390, seed: 3 },
    { x: -4600, z: 2400, r: 1120, peak: 260, seed: 4 },
    { x: 3500, z: 1800, r: 1050, peak: 220, seed: 5 },
    { x: 900, z: -4900, r: 1450, peak: 420, seed: 6 },
    { x: -1900, z: -5100, r: 1200, peak: 310, seed: 7 },
  ];
  for (const isl of volcanicIslands) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < isl.r) {
      const m = 1 - smoothstep(isl.r * 0.18, isl.r, d);
      const cone = Math.pow(m, 1.35) * isl.peak;
      const crater = d < isl.r * 0.16 ? (1 - d / (isl.r * 0.16)) * 55 : 0;
      const detail = fbm2(x * 0.0016, z * 0.0016, isl.seed, 3) * 45 * m;
      h = Math.max(h, -18 + m * 22 + cone + detail - crater);
    }
  }

  return h;
}

function computeFjordHeight(x, z) {
  const cx = fjordCenterX(z);
  const halfWidth = 820 + Math.sin(z * 0.0009) * 180;
  const distFromChannel = Math.abs(x - cx);

  const branchDist = Math.abs(z + 1800 - (x + 2100) * 0.28);
  const inBranch =
    x < cx && x > -2550 && Math.abs(z + 1800) < 1200 ? 1 - smoothstep(260, 620, branchDist) : 0;

  let h = -22;
  if (distFromChannel > halfWidth * 0.72) {
    const shoreMask = smoothstep(halfWidth * 0.72, halfWidth + 680, distFromChannel);
    const alpine =
      ridgeFbm(x * 0.00045, z * 0.00045, 17, 4) * 1180 +
      fbm2(x * 0.0012, z * 0.0012, 23, 3) * 140;
    h = THREE.MathUtils.lerp(-18, 22 + Math.max(0, alpine), shoreMask);
  }

  if (inBranch > 0.01) {
    h = THREE.MathUtils.lerp(h, -14, inBranch * 0.75);
  }

  const dAf = Math.hypot((x - 0) * 0.9, (z - 5500) * 0.65);
  if (dAf < 1350) {
    const afMask = 1 - smoothstep(620, 1350, dAf);
    h = THREE.MathUtils.lerp(h, THEATERS.NORWEGIAN_FJORD.runwayY, afMask);
  }

  const dDepot = Math.hypot(x + 2100, z + 1800);
  if (dDepot < 680) {
    const depotMask = 1 - smoothstep(320, 680, dDepot);
    h = THREE.MathUtils.lerp(h, 185, depotMask);
  }

  return h;
}

function computeDesertHeight(x, z) {
  const dunes =
    fbm2(x * 0.00055, z * 0.00055, 31, 4) * 58 +
    Math.sin(x * 0.0018 + z * 0.0011) * 14 +
    fbm2(x * 0.0022, z * 0.0022, 41, 2) * 12;

  const mesaRaw = ridgeFbm(x * 0.00038, z * 0.00038, 53, 3);
  const mesaMask = smoothstep(0.45, 0.78, mesaRaw);
  const mesa = mesaMask * 245;

  let h = 28 + dunes + mesa;

  const dzRoad = Math.abs(z + 600);
  if (dzRoad < 240 && Math.abs(x) < 6200) {
    const roadKeep = 1 - smoothstep(55, 240, dzRoad);
    h = THREE.MathUtils.lerp(h, 32, roadKeep);
  }

  return Math.max(8, h);
}

function sampleProceduralHeight(theaterId, x, z) {
  if (theaterId === 'NORWEGIAN_FJORD') return computeFjordHeight(x, z);
  if (theaterId === 'EL_ALAMEIN') return computeDesertHeight(x, z);
  return computePacificHeight(x, z);
}

function samplePngOverride(override, x, z) {
  const u = THREE.MathUtils.clamp((x + WORLD.halfTheater) / WORLD.theaterSize, 0, 1);
  const v = THREE.MathUtils.clamp((z + WORLD.halfTheater) / WORLD.theaterSize, 0, 1);
  const px = Math.min(override.w - 1, Math.floor(u * (override.w - 1)));
  const pz = Math.min(override.h - 1, Math.floor(v * (override.h - 1)));
  return override.heights[pz * override.w + px];
}

export function sampleTheaterHeight(theaterId, x, z) {
  const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
  const override = pngHeightCache.get(theaterId);
  const raw = override ? samplePngOverride(override, x, z) : sampleProceduralHeight(theaterId, x, z);
  return applyRunwayFlattenMask(raw, x, z, spec.runwayY);
}

export function getActiveTerrainHeight(x, z) {
  return sampleTheaterHeight(activeTheaterId, x, z);
}

export function getActiveRunwayInfo() {
  return getTheaterRunwayInfo(activeTheaterId);
}

async function tryLoadPngHeightmap(theaterId) {
  if (pngHeightCache.has(theaterId)) return pngHeightCache.get(theaterId);
  const url = `./maps/${theaterId.toLowerCase()}.png`;
  try {
    const res = await fetch(url);
    const ctype = res.headers.get('content-type') || '';
    if (!res.ok || !ctype.startsWith('image/')) {
      pngHeightCache.set(theaterId, null);
      return null;
    }
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    const heights = new Float32Array(bmp.width * bmp.height);
    const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
    const maxScale = theaterId === 'NORWEGIAN_FJORD' ? 1100 : theaterId === 'EL_ALAMEIN' ? 320 : 380;
    for (let i = 0; i < heights.length; i += 1) {
      heights[i] = (data[i * 4] / 255) * maxScale + (spec.hasOcean ? -20 : 12);
    }
    const entry = { w: bmp.width, h: bmp.height, heights };
    pngHeightCache.set(theaterId, entry);
    return entry;
  } catch {
    pngHeightCache.set(theaterId, null);
    return null;
  }
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

// Elevation + Slope + Organic FBM Multi-Biome Vertex Color Blender
function getBiomeVertexColor(theaterId, h, slope, x, z, out) {
  const n = fbm2(x * 0.0024, z * 0.0024, 77, 2) * 0.5 + 0.5;

  if (theaterId === 'NORWEGIAN_FJORD') {
    if (h < 1.2) {
      out.setHex(0x3a4854);
    } else if (h < 5.5) {
      _cA.setHex(0x525c64);
      _cB.setHex(0x7c8790);
      out.copy(_cA).lerp(_cB, smoothstep(1.2, 5.5, h));
    } else if (h < 95) {
      _cA.setHex(0x3a523e);
      _cB.setHex(0x4e664b);
      out.copy(_cA).lerp(_cB, n);
    } else if (h < 250) {
      _cA.setHex(0x4d5d4e);
      _cB.setHex(0x636b73);
      out.copy(_cA).lerp(_cB, smoothstep(95, 230, h));
    } else {
      _cA.setHex(0x747c85);
      _cB.setHex(0xeaf1f7);
      out.copy(_cA).lerp(_cB, smoothstep(230, 390, h));
    }

    // Exposed steep dark granite cliffs override grass/snow on steep slopes
    const cliffBlend = smoothstep(0.08, 0.24, slope);
    if (cliffBlend > 0.01) {
      _cA.setHex(h > 270 ? 0x5c636c : 0x454c54);
      out.lerp(_cA, cliffBlend * 0.92);
    }
    return out;
  }

  if (theaterId === 'EL_ALAMEIN') {
    _cA.setHex(0xc8a26a);
    _cB.setHex(0xdcb880);
    out.copy(_cA).lerp(_cB, n * 0.8 + smoothstep(24, 65, h) * 0.2);

    if (h > 75) {
      _cA.setHex(0xa87d52);
      out.lerp(_cA, smoothstep(75, 165, h) * 0.85);
    }
    const canyonCliff = smoothstep(0.06, 0.2, slope);
    if (canyonCliff > 0.01 || h > 140) {
      _cA.setHex(0x74553c);
      out.lerp(_cA, Math.max(canyonCliff * 0.88, smoothstep(140, 240, h) * 0.65));
    }
    return out;
  }

  // PACIFIC_ATOLL
  if (h < -1.5) {
    out.setHex(0x2a6c74);
  } else if (h < 2.2) {
    _cA.setHex(0xc9d2c4);
    _cB.setHex(0xdfd0a6);
    out.copy(_cA).lerp(_cB, smoothstep(-1.5, 2.2, h));
  } else if (h < 7.5) {
    _cA.setHex(0xdac698);
    _cB.setHex(0x4b773c);
    out.copy(_cA).lerp(_cB, smoothstep(2.2, 7.5, h));
  } else if (h < 185) {
    _cA.setHex(0x3a6433);
    _cB.setHex(0x4f7d3f);
    out.copy(_cA).lerp(_cB, n);
  } else {
    _cA.setHex(0x4f6845);
    _cB.setHex(0x5b5d62);
    out.copy(_cA).lerp(_cB, smoothstep(185, 310, h));
  }

  const volcanicCliff = smoothstep(0.11, 0.28, slope);
  if (volcanicCliff > 0.01 && h > 5) {
    _cA.setHex(0x4a4d54);
    out.lerp(_cA, volcanicCliff * 0.9);
  }
  return out;
}

export class MapGenerator {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this.currentTheaterId = null;
    this.theaterGroup = null;
    this.windsockGroup = null;
    this.windsockSegments = [];
    this.beaconMesh = null;
    this.terrainMat = null;
    this.runwayMat = null;
    this.markingsTex = buildRunwayMarkingsTexture();

    this.envTextures = getSharedEnvTextures(() => this._refreshLoadedMaterials());
  }

  _refreshLoadedMaterials() {
    if (this.terrainMat && this.envTextures.terrainNormal) {
      const tNorm = this.envTextures.terrainNormal.clone();
      tNorm.repeat.set(140, 140);
      tNorm.needsUpdate = true;
      this.terrainMat.normalMap = tNorm;
      this.terrainMat.needsUpdate = true;
    }
    if (this.runwayMat) {
      if (this.envTextures.runwayDiffuse) {
        const rd = this.envTextures.runwayDiffuse.clone();
        rd.repeat.set(3, 40);
        rd.needsUpdate = true;
        this.runwayMat.map = rd;
      }
      if (this.envTextures.runwayNormal) {
        const rn = this.envTextures.runwayNormal.clone();
        rn.repeat.set(3, 40);
        rn.needsUpdate = true;
        this.runwayMat.normalMap = rn;
      }
      this.runwayMat.needsUpdate = true;
    }
  }

  setVisible(visible) {
    this.root.visible = visible;
  }

  async loadTheater(theaterId) {
    const id = THEATERS[theaterId] ? theaterId : 'PACIFIC_ATOLL';
    activeTheaterId = id;
    await tryLoadPngHeightmap(id);

    if (this.currentTheaterId === id && this.theaterGroup) {
      this.root.visible = true;
      return this.getRunwayInfo();
    }

    if (this.theaterGroup) {
      this.root.remove(this.theaterGroup);
      this.theaterGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }

    this.currentTheaterId = id;
    this.windsockGroup = null;
    this.windsockSegments = [];
    this.beaconMesh = null;
    this.terrainMat = null;
    this.runwayMat = null;
    this.theaterGroup = this._buildTheaterGeometry(id);
    this.root.add(this.theaterGroup);
    this.root.visible = true;
    return this.getRunwayInfo();
  }

  getRunwayInfo() {
    return getTheaterRunwayInfo(this.currentTheaterId || activeTheaterId);
  }

  _buildTheaterGeometry(theaterId) {
    const spec = THEATERS[theaterId];
    const grp = new THREE.Group();
    const tex = getPsxTextures();

    // 1. Massive 16,000m x 16,000m Seeded FBM Terrain Heightfield (192x192 segments = smooth 60 FPS)
    const terrainGeo = new THREE.PlaneGeometry(WORLD.theaterSize, WORLD.theaterSize, 192, 192);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTheaterHeight(theaterId, x, z);
      pos.setY(i, y);
    }
    terrainGeo.computeVertexNormals();

    const norm = terrainGeo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const slope = 1 - THREE.MathUtils.clamp(norm.getY(i), 0, 1);
      getBiomeVertexColor(theaterId, y, slope, x, z, tmpCol);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainTex = tex.terrainDetail.clone();
    terrainTex.repeat.set(128, 128);
    terrainTex.needsUpdate = true;

    const terrainNormTex = this.envTextures.terrainNormal.clone();
    terrainNormTex.repeat.set(140, 140);
    terrainNormTex.needsUpdate = true;

    this.terrainMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: terrainTex,
        normalMap: terrainNormTex,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.92,
        metalness: 0.03,
      })
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.receiveShadow = true;
    grp.add(terrainMesh);

    if (!spec.hasOcean) {
      const skirtGeo = new THREE.RingGeometry(7900, 15200, 32);
      skirtGeo.rotateX(-Math.PI / 2);
      const skirtMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0xc29e68, roughness: 0.96, metalness: 0.0 })
      );
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.y = 22;
      grp.add(skirt);
    }

    // 2. Detailed 1,200m x 60m Friendly Runway Complex at (0, runwayY, 5500)
    const rw = getTheaterRunwayInfo(theaterId);
    const airfield = new THREE.Group();
    airfield.position.set(rw.x, rw.y, rw.z);

    const rwDiff = this.envTextures.runwayDiffuse.clone();
    rwDiff.repeat.set(3, 40);
    rwDiff.needsUpdate = true;
    const rwNorm = this.envTextures.runwayNormal.clone();
    rwNorm.repeat.set(3, 40);
    rwNorm.needsUpdate = true;

    this.runwayMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: spec.runwayColor,
        map: rwDiff,
        normalMap: rwNorm,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: spec.runwayRoughness,
        metalness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    const runwayStrip = new THREE.Mesh(
      new THREE.BoxGeometry(rw.width, 0.28, rw.length),
      this.runwayMat
    );
    runwayStrip.receiveShadow = true;
    airfield.add(runwayStrip);

    // Crisp painted 09 / 27 numbers, threshold bars, centerline & rubber skid marks
    const markGeo = new THREE.PlaneGeometry(rw.width * 0.96, rw.length * 0.98);
    markGeo.rotateX(-Math.PI / 2);
    const markMat = new THREE.MeshBasicMaterial({
      map: this.markingsTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const markingsOverlay = new THREE.Mesh(markGeo, markMat);
    markingsOverlay.position.y = 0.155;
    airfield.add(markingsOverlay);

    // Runway Edge Lights (HDR glowing amber along edges + green threshold bulbs)
    const dummy = new THREE.Object3D();
    const lightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.78, 0.35).multiplyScalar(2.2),
      toneMapped: false,
    });
    const lightCoords = [];
    for (let dz = -rw.length * 0.48; dz <= rw.length * 0.48; dz += 75) {
      lightCoords.push([-rw.width * 0.52, dz], [rw.width * 0.52, dz]);
    }
    const lightInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.65, 6, 6),
      lightMat,
      lightCoords.length
    );
    lightCoords.forEach(([lx, lz], idx) => {
      dummy.position.set(lx, 0.65, lz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      lightInst.setMatrixAt(idx, dummy.matrix);
    });
    lightInst.instanceMatrix.needsUpdate = true;
    airfield.add(lightInst);

    const threshBulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.28, 1.0, 0.56).multiplyScalar(2.3),
      toneMapped: false,
    });
    const threshCoords = [];
    for (const tz of [-rw.length * 0.49, rw.length * 0.49]) {
      for (let tx = -rw.width * 0.45; tx <= rw.width * 0.45; tx += 9) {
        threshCoords.push([tx, tz]);
      }
    }
    const threshInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.5, 6, 6),
      threshBulbMat,
      threshCoords.length
    );
    threshCoords.forEach(([lx, lz], idx) => {
      dummy.position.set(lx, 0.5, lz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      threshInst.setMatrixAt(idx, dummy.matrix);
    });
    threshInst.instanceMatrix.needsUpdate = true;
    airfield.add(threshInst);

    // Airfield Hangars & Control Tower beside Runway Apron
    const hangarMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x56606a,
        map: tex.baffleStripe,
        roughness: 0.85,
      })
    );
    for (const hz of [340, 415]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(28, 11, 38), hangarMat);
      h.position.set(-54, 5.5, hz);
      airfield.add(h);
    }

    const towerMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({ color: 0x868a8e, map: tex.concreteApron, roughness: 0.9 })
    );
    const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(7, 18, 7), towerMat);
    towerShaft.position.set(-52, 9, 495);
    airfield.add(towerShaft);

    const towerCab = new THREE.Mesh(
      new THREE.BoxGeometry(10, 4, 10),
      applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x264458, roughness: 0.3 }))
    );
    towerCab.position.set(-52, 19.5, 495);
    airfield.add(towerCab);

    this.beaconMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 8, 8),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.0, 0.14, 0.1).multiplyScalar(2.6),
        toneMapped: false,
      })
    );
    this.beaconMesh.position.set(-52, 23.0, 495);
    airfield.add(this.beaconMesh);

    // Animated Windsock beside South Takeoff Threshold (points downwind dynamically)
    const sockGroup = new THREE.Group();
    sockGroup.position.set(42, 0, 455);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 11, 6),
      applyPsxMaterial(new THREE.MeshStandardMaterial({ color: 0x7a828a, roughness: 0.8 }))
    );
    pole.position.y = 5.5;
    sockGroup.add(pole);

    const sockRed = applyPsxMaterial(
      new THREE.MeshStandardMaterial({ color: 0xcc3e2c, roughness: 0.9 })
    );
    const sockWhite = applyPsxMaterial(
      new THREE.MeshStandardMaterial({ color: 0xebe3d5, roughness: 0.9 })
    );
    const swivel = new THREE.Group();
    swivel.position.set(0, 10.7, 0);
    sockGroup.add(swivel);
    this.windsockGroup = swivel;

    let sockParent = swivel;
    for (let s = 0; s < 4; s += 1) {
      const seg = new THREE.Group();
      seg.position.set(s === 0 ? 0.3 : 1.0, 0, 0);
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45 - s * 0.08, 0.55 - s * 0.08, 1.0, 7, 1, true),
        s % 2 === 0 ? sockRed : sockWhite
      );
      cone.rotation.z = -Math.PI / 2;
      cone.position.x = 0.5;
      seg.add(cone);
      sockParent.add(seg);
      this.windsockSegments.push(seg);
      sockParent = seg;
    }
    airfield.add(sockGroup);

    // Animated 3D RTB Approach Alignment Gates (North glideslope into runway)
    const gatesGroup = new THREE.Group();
    gatesGroup.visible = false;
    const gateOffsets = [
      { dz: -600 - 380, dy: 34, w: 68, h: 32, col: 0x45e68b },
      { dz: -600 - 920, dy: 72, w: 78, h: 36, col: 0x45e68b },
      { dz: -600 - 1520, dy: 118, w: 88, h: 42, col: 0xffb86c },
      { dz: -600 - 2180, dy: 168, w: 98, h: 48, col: 0xffb86c },
    ];
    for (const g of gateOffsets) {
      const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(g.w, g.h, 2));
      const mat = new THREE.LineBasicMaterial({
        color: g.col,
        transparent: true,
        opacity: 0.85,
      });
      const frame = new THREE.LineSegments(boxGeo, mat);
      frame.position.set(0, g.dy, g.dz);
      gatesGroup.add(frame);
    }
    airfield.add(gatesGroup);
    this.rtbGatesGroup = gatesGroup;

    grp.add(airfield);

    // 3. El Alamein Supply Highway Corridor (z = -600)
    if (theaterId === 'EL_ALAMEIN') {
      const roadMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0x7c684d, map: rwDiff, roughness: 0.95 })
      );
      const road = new THREE.Mesh(new THREE.BoxGeometry(11600, 0.2, 34), roadMat);
      road.position.set(0, 32.15, -600);
      grp.add(road);
    }

    // 4. Theater-Specific Instanced Props / Palms / Pines / Rocks
    this._populateTheaterProps(grp, theaterId, rw);

    return grp;
  }

  _populateTheaterProps(grp, theaterId, rw) {
    const tex = getPsxTextures();
    const isDesert = theaterId === 'EL_ALAMEIN';
    const isPacific = theaterId === 'PACIFIC_ATOLL';
    const dummy = new THREE.Object3D();

    const pineTransforms = [];
    const pineColors = [];
    const palmTransforms = [];
    const rockTransforms = [];
    const rockColors = [];

    const pinePalette =
      theaterId === 'NORWEGIAN_FJORD'
        ? [new THREE.Color(0x284233), new THREE.Color(0x3a5544), new THREE.Color(0x889da8)]
        : [new THREE.Color(0x2d5b2b), new THREE.Color(0x3e7136), new THREE.Color(0x4d7b3c)];
    const rockPalette = isDesert
      ? [new THREE.Color(0x9a7852), new THREE.Color(0x7c5f41), new THREE.Color(0xb38f62)]
      : [new THREE.Color(0x52575e), new THREE.Color(0x646b74), new THREE.Color(0x43484e)];

    for (let i = 0; i < 2400 && pineTransforms.length + palmTransforms.length + rockTransforms.length < 760; i += 1) {
      const rx = hash2(i * 1.13, 4.7, 91);
      const rz = hash2(i * 2.31, 9.1, 37);
      // Bias ~28% around friendly airfield island so airfield edges feel richly dressed
      const nearAirfield = i % 4 === 0;
      const tx = nearAirfield ? (rx * 2 - 1) * 950 : (rx * 2 - 1) * 7200;
      const tz = nearAirfield ? 5500 + (rz * 2 - 1) * 1100 : (rz * 2 - 1) * 7200;

      if (Math.abs(tx - rw.x) < 150 && Math.abs(tz - rw.z) < 860) continue;
      if (isDesert && Math.abs(tz + 600) < 90) continue;

      const ty = sampleTheaterHeight(theaterId, tx, tz);
      if (ty < 2.2 || ty > (theaterId === 'NORWEGIAN_FJORD' ? 320 : 220)) continue;

      const rotY = hash2(i, 7, 13) * Math.PI * 2;
      const isRock = isDesert || i % 6 === 0 || ty < 5.5;

      if (isRock) {
        const s = isDesert ? 2.6 + hash2(i, 3, 7) * 5.0 : 1.5 + hash2(i, 3, 7) * 3.0;
        dummy.position.set(tx, ty - 0.35, tz);
        dummy.rotation.set(hash2(i, 2, 5) * 0.4, rotY, hash2(i, 9, 1) * 0.4);
        dummy.scale.set(s * 1.2, s * 0.72, s);
        dummy.updateMatrix();
        rockTransforms.push(dummy.matrix.clone());
        rockColors.push(rockPalette[i % rockPalette.length]);
      } else if (isPacific && ty < 42) {
        const s = 1.6 + hash2(i, 5, 11) * 1.3;
        dummy.position.set(tx, ty, tz);
        dummy.rotation.set(0, rotY, (hash2(i, 4, 8) - 0.5) * 0.14);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        palmTransforms.push(dummy.matrix.clone());
      } else {
        const s = 1.8 + hash2(i, 3, 7) * 1.9;
        dummy.position.set(tx, ty, tz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        pineTransforms.push(dummy.matrix.clone());
        pineColors.push(pinePalette[i % pinePalette.length]);
      }
    }

    if (rockTransforms.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);
      const rockMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.terrainDetail, roughness: 0.95 })
      );
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
      rockTransforms.forEach((m, idx) => {
        rockInst.setMatrixAt(idx, m);
        rockInst.setColorAt(idx, rockColors[idx]);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      grp.add(rockInst);
    }

    if (palmTransforms.length > 0) {
      const pTrunkGeo = new THREE.CylinderGeometry(0.28, 0.58, 7.2, 5);
      pTrunkGeo.translate(0, 3.6, 0);
      const pFrondGeo = new THREE.ConeGeometry(4.4, 2.2, 6);
      pFrondGeo.translate(0, 7.1, 0);

      const pTrunkMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0x6c533c, map: tex.woodPlanks, roughness: 0.94 })
      );
      const pFrondMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0x457d34, map: tex.foliagePixel, roughness: 0.88 })
      );

      const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmTransforms.length);
      const pFrondInst = new THREE.InstancedMesh(pFrondGeo, pFrondMat, palmTransforms.length);
      palmTransforms.forEach((m, idx) => {
        pTrunkInst.setMatrixAt(idx, m);
        pFrondInst.setMatrixAt(idx, m);
      });
      pTrunkInst.instanceMatrix.needsUpdate = true;
      pFrondInst.instanceMatrix.needsUpdate = true;
      grp.add(pTrunkInst);
      grp.add(pFrondInst);
    }

    if (pineTransforms.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.45, 0.75, 4.0, 5);
      trunkGeo.translate(0, 2.0, 0);
      const crownGeo = new THREE.ConeGeometry(3.4, 11.5, 6);
      crownGeo.translate(0, 8.2, 0);

      const trunkMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0x564130, map: tex.woodPlanks, roughness: 0.95 })
      );
      const crownMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.foliagePixel, roughness: 0.9 })
      );

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pineTransforms.length);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, pineTransforms.length);
      pineTransforms.forEach((m, idx) => {
        trunkInst.setMatrixAt(idx, m);
        crownInst.setMatrixAt(idx, m);
        crownInst.setColorAt(idx, pineColors[idx]);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      grp.add(trunkInst);
      grp.add(crownInst);
    }
  }

  setRtbGatesVisible(visible) {
    if (this.rtbGatesGroup) {
      this.rtbGatesGroup.visible = Boolean(visible);
    }
  }

  update(elapsed, windState = null) {
    if (!this.root.visible) return;
    if (this.beaconMesh) {
      this.beaconMesh.visible = (elapsed % 1.4) / 1.4 < 0.35;
    }
    if (this.rtbGatesGroup && this.rtbGatesGroup.visible) {
      const pulse = 0.62 + Math.sin(elapsed * 4.2) * 0.25;
      for (const child of this.rtbGatesGroup.children) {
        if (child.material) child.material.opacity = pulse;
      }
    }
    if (this.windsockGroup && windState) {
      this.windsockGroup.rotation.y = Math.atan2(-windState.z, windState.x);
    }
    const flutterAmp = windState ? Math.min(1.6, windState.strength || 1.0) : 1.0;
    for (let i = 0; i < this.windsockSegments.length; i += 1) {
      this.windsockSegments[i].rotation.z =
        -0.06 + Math.sin(elapsed * (2.8 + flutterAmp * 0.9) - i * 0.85) * 0.08 * flutterAmp;
      this.windsockSegments[i].rotation.y =
        Math.cos(elapsed * 2.2 - i * 0.7) * 0.1 * flutterAmp;
    }
  }
}
