// 16km x 16km Multi-Theater Real-World Terrarium DEM & Procedural World Generator
// Supports 4 selectable theaters:
// - PACIFIC_ATOLL (Bora Bora Terrarium DEM)
// - NORWEGIAN_FJORD (Narvik Ofotfjord Terrarium DEM)
// - EL_ALAMEIN (Sinai Rocky Desert Canyons Terrarium DEM)
// - BOSPHORUS_CITY (Istanbul Bosphorus Strait Terrarium DEM + 1940s Coastal Metropolis)

import * as THREE from 'three';
import { WORLD } from '../config.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { THEATER_ATMOS } from './skyAndOcean.js';
import {
  createTerrainMaterial,
  loadTerrainShaderTextures,
  refreshTerrainMaterialTextures,
  updateTerrainWeather,
} from './TerrainShader.js';
import { CityBuilder } from './CityBuilder.js';

export const THEATERS = {
  PACIFIC_ATOLL: {
    id: 'PACIFIC_ATOLL',
    shortName: 'PACIFIC',
    name: 'Pacific Atoll',
    subtitle: 'Volcanic Pacific Island, Reef Lagoon & Shipping Lanes',
    heightmapFile: 'maps/pacific_island.png',
    runwayY: 16.0,
    hasOcean: true,
    useAirfieldIsland: true,
    elevScale: 0.88,
    elevMax: 640,
    seaThreshold: 1.0,
    snowLine: 9999,
    biomeMode: 0,
    fogColor: 0x9fa8b6,
    fogDensity: 0.00011,
    runwayColor: 0x828689,
    runwayRoughness: 0.78,
    shoulderColor: 0x8a7d62,
  },
  NORWEGIAN_FJORD: {
    id: 'NORWEGIAN_FJORD',
    shortName: 'FJORD',
    name: 'Norwegian Fjord',
    subtitle: 'Narvik Snow-Capped Peaks, Deep Fjord & Valley Radar Complex',
    heightmapFile: 'maps/fjord_narvik.png',
    runwayY: 20.0,
    hasOcean: true,
    useAirfieldIsland: true,
    elevScale: 0.78,
    elevMax: 960,
    seaThreshold: 1.2,
    snowLine: 300,
    biomeMode: 1,
    fogColor: 0x74879c,
    fogDensity: 0.000145,
    runwayColor: 0x7c8288,
    runwayRoughness: 0.78,
    shoulderColor: 0x6e6a62,
    depotPad: { x: -4500, z: -2200, y: 155, rInner: 240, rOuter: 560 },
  },
  EL_ALAMEIN: {
    id: 'EL_ALAMEIN',
    shortName: 'DESERT',
    name: 'El Alamein',
    subtitle: 'Sinai Desert Canyons, Rocky Ridges & Armored Supply Highway',
    heightmapFile: 'maps/desert_canyon.png',
    runwayY: 24.0,
    hasOcean: false,
    useAirfieldIsland: false,
    normalizeRange: [14, 680],
    snowLine: 9999,
    biomeMode: 2,
    fogColor: 0xc9a77f,
    fogDensity: 0.00013,
    runwayColor: 0xa48c6a,
    runwayRoughness: 0.95,
    shoulderColor: 0xa68e6c,
  },
  BOSPHORUS_CITY: {
    id: 'BOSPHORUS_CITY',
    shortName: 'CITY',
    name: 'Bosphorus Metropolis',
    subtitle: '1940s Coastal Strait, Harbor Docks & AA Searchlights',
    heightmapFile: 'maps/city_bosphorus.png',
    runwayY: 14.0,
    hasOcean: true,
    useAirfieldIsland: true,
    elevScale: 1.55,
    elevMax: 410,
    seaThreshold: 1.0,
    snowLine: 9999,
    biomeMode: 3,
    fogColor: 0x8c8090,
    fogDensity: 0.000125,
    runwayColor: 0x7c8288,
    runwayRoughness: 0.78,
    shoulderColor: 0x7a7366,
    dockyardPad: { x: -1150, z: 1050, y: 10.0, rInner: 210, rOuter: 420 },
  },
};

const demHeightCache = new Map();
const demLoadPromises = new Map();
let activeTheaterId = 'PACIFIC_ATOLL';
let activeCityBuilder = null;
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

function getSharedRunwayTextures(maxAnisotropy, onUpgrade) {
  const aniso = Math.max(1, Math.min(16, maxAnisotropy || 4));
  if (!sharedEnvTextures) {
    const fallbackRunwayN = makeFallbackNormalMap();
    const psx = getPsxTextures();
    const fallbackRunwayD = psx.concreteApron.clone();
    fallbackRunwayD.needsUpdate = true;

    sharedEnvTextures = {
      runwayDiffuse: fallbackRunwayD,
      runwayNormal: fallbackRunwayN,
    };

    const loadTiled = (relPath, isSrgb, onReady) => {
      texLoader.load(
        `${import.meta.env.BASE_URL}${relPath}`,
        (t) => {
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.anisotropy = aniso;
          if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
          t.needsUpdate = true;
          onReady(t);
        },
        undefined,
        () => {}
      );
    };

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

function buildRunwayMarkingsTexture(maxAnisotropy = 4) {
  const w = 512;
  const h = 2048;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(232, 226, 210, 0.78)';
  ctx.fillRect(18, 22, 10, h - 44);
  ctx.fillRect(w - 28, 22, 10, h - 44);

  for (let y = 260; y < h - 260; y += 92) {
    ctx.fillRect(w / 2 - 5, y, 10, 48);
  }

  for (const ty of [340, h - 480]) {
    for (let s = 0; s < 26; s += 1) {
      const sx = w / 2 + ((s % 7) - 3) * 14 + (s % 2 === 0 ? -4 : 4);
      const len = 46 + (s % 5) * 28;
      const alpha = 0.22 + (s % 3) * 0.08;
      ctx.fillStyle = `rgba(18, 20, 22, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx - 3, ty + (s % 4) * 24, 6, len);
    }
  }

  ctx.fillStyle = 'rgba(236, 230, 214, 0.88)';
  for (const ty of [36, h - 126]) {
    for (let b = -3; b <= 3; b += 1) {
      if (b === 0) continue;
      ctx.fillRect(w / 2 + b * 54 - 11, ty, 22, 90);
    }
  }

  ctx.fillRect(w / 2 - 88, 250, 28, 72);
  ctx.fillRect(w / 2 + 60, 250, 28, 72);
  ctx.fillRect(w / 2 - 88, h - 322, 28, 72);
  ctx.fillRect(w / 2 + 60, h - 322, 28, 72);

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
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, Math.min(16, maxAnisotropy || 4));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic 2D seeded noise (procedural fallback & airfield prop scatter)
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
    surfaceOffset: 0.42,
    length: WORLD.runwayLength,
    width: WORLD.runwayWidth,
    thresholdSouthZ: WORLD.runwayPos.z + WORLD.runwayLength * 0.43,
    thresholdNorthZ: WORLD.runwayPos.z - WORLD.runwayLength * 0.43,
  };
}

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

function applyPadFlatten(rawHeight, x, z, pad) {
  if (!pad) return rawHeight;
  const d = Math.hypot(x - pad.x, z - pad.z);
  if (d <= pad.rInner) return pad.y;
  if (d >= pad.rOuter) return rawHeight;
  const t = smoothstep(pad.rInner, pad.rOuter, d);
  return THREE.MathUtils.lerp(pad.y, rawHeight, t);
}

function applyTheaterEngineeringMasks(rawHeight, spec, x, z) {
  let h = rawHeight;

  // 1. Friendly coastal airfield peninsula/atoll base around (0, 5500) on ocean theaters
  if (spec.useAirfieldIsland) {
    const dIsland = Math.hypot((x - WORLD.runwayPos.x) * 1.1, (z - WORLD.runwayPos.z) * 0.72);
    if (dIsland < 1180) {
      const m = 1 - smoothstep(420, 1180, dIsland);
      const apronBase = Math.max(h, spec.runwayY - 2.0);
      h = THREE.MathUtils.lerp(h, apronBase, m);
    }
  }

  // 2. El Alamein Supply Highway Corridor (z = -600, x in [-6200..6200])
  if (spec.id === 'EL_ALAMEIN') {
    const dzRoad = Math.abs(z + 600);
    if (dzRoad < 230 && Math.abs(x) < 6200) {
      const roadKeep = 1 - smoothstep(65, 230, dzRoad);
      const baseRoad = Math.min(h, 46);
      h = THREE.MathUtils.lerp(h, Math.max(20, baseRoad), roadKeep);
    }
  }

  // 3. Fortified mission pads (Narvik NW Depot & Bosphorus Industrial Dockyard)
  if (spec.depotPad) {
    h = applyPadFlatten(h, x, z, spec.depotPad);
  }
  if (spec.dockyardPad) {
    h = applyPadFlatten(h, x, z, spec.dockyardPad);
  }

  // 4. Flat 1,200m x 60m Friendly Runway Zone
  return applyRunwayFlattenMask(h, x, z, spec.runwayY);
}

// Fallback procedural heights (used only before Terrarium PNG decode finishes)
function computeProceduralFallback(theaterId, x, z) {
  if (theaterId === 'EL_ALAMEIN') {
    const dunes = fbm2(x * 0.00055, z * 0.00055, 31, 4) * 58;
    const mesa = smoothstep(0.45, 0.78, ridgeFbm(x * 0.00038, z * 0.00038, 53, 3)) * 245;
    return Math.max(12, 28 + dunes + mesa);
  }
  if (theaterId === 'NORWEGIAN_FJORD') {
    const cx = Math.sin(z * 0.00042 + 0.4) * 1450;
    const d = Math.abs(x - cx);
    if (d < 620) return -18;
    const m = smoothstep(620, 1300, d);
    return THREE.MathUtils.lerp(-18, 25 + ridgeFbm(x * 0.00045, z * 0.00045, 17, 4) * 760, m);
  }
  const d = Math.hypot(x, z);
  if (d < 2200) {
    const m = 1 - smoothstep(450, 2200, d);
    return -18 + m * 280;
  }
  return -18;
}

// Bilinearly interpolated height sampling from decoded Terrarium float array
function sampleDemBilinear(entry, x, z) {
  const u = THREE.MathUtils.clamp((x + WORLD.halfTheater) / WORLD.theaterSize, 0, 1);
  const v = THREE.MathUtils.clamp((z + WORLD.halfTheater) / WORLD.theaterSize, 0, 1);

  const fx = u * (entry.w - 1);
  const fz = v * (entry.h - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(entry.w - 1, x0 + 1);
  const z1 = Math.min(entry.h - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;

  const w = entry.w;
  const h00 = entry.heights[z0 * w + x0];
  const h10 = entry.heights[z0 * w + x1];
  const h01 = entry.heights[z1 * w + x0];
  const h11 = entry.heights[z1 * w + x1];

  const a = h00 + (h10 - h00) * tx;
  const b = h01 + (h11 - h01) * tx;
  return a + (b - a) * tz;
}

export function sampleTheaterHeight(theaterId, x, z) {
  const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
  const dem = demHeightCache.get(spec.id);
  const raw = dem ? sampleDemBilinear(dem, x, z) : computeProceduralFallback(spec.id, x, z);
  return applyTheaterEngineeringMasks(raw, spec, x, z);
}

export function sampleTheaterSlopeNormalY(theaterId, x, z) {
  const eps = 22;
  const hL = sampleTheaterHeight(theaterId, x - eps, z);
  const hR = sampleTheaterHeight(theaterId, x + eps, z);
  const hD = sampleTheaterHeight(theaterId, x, z - eps);
  const hU = sampleTheaterHeight(theaterId, x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  return ny / Math.hypot(nx, ny, nz);
}

export function getActiveTerrainHeight(x, z) {
  return sampleTheaterHeight(activeTheaterId, x, z);
}

export function getActiveRunwayInfo() {
  return getTheaterRunwayInfo(activeTheaterId);
}

export function checkActiveObstacleCollision(x, y, z) {
  if (activeTheaterId !== 'BOSPHORUS_CITY' || !activeCityBuilder) return null;
  return activeCityBuilder.checkObstacleCollision(x, y, z);
}

export async function tryLoadTerrariumHeightmap(theaterId) {
  const spec = THEATERS[theaterId];
  if (!spec) return null;
  if (demHeightCache.has(theaterId)) return demHeightCache.get(theaterId);
  if (demLoadPromises.has(theaterId)) return demLoadPromises.get(theaterId);

  const p = (async () => {
    const url = `${import.meta.env.BASE_URL}${spec.heightmapFile}`;
    try {
      const res = await fetch(url);
      const ctype = res.headers.get('content-type') || '';
      if (!res.ok || !ctype.startsWith('image/')) {
        demHeightCache.set(theaterId, null);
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
      const w = bmp.width;
      const h = bmp.height;
      const rawHeights = new Float32Array(w * h);

      let minRaw = 1e9;
      let maxRaw = -1e9;
      for (let i = 0; i < w * h; i += 1) {
        const idx = i * 4;
        // Exact AWS Open Data Terrarium formula
        const elevMeters = data[idx] * 256 + data[idx + 1] + data[idx + 2] / 256 - 32768;
        rawHeights[i] = elevMeters;
        if (elevMeters < minRaw) minRaw = elevMeters;
        if (elevMeters > maxRaw) maxRaw = elevMeters;
      }

      const scaled = new Float32Array(w * h);
      if (spec.normalizeRange) {
        const [outMin, outMax] = spec.normalizeRange;
        const span = Math.max(1, maxRaw - minRaw);
        for (let i = 0; i < scaled.length; i += 1) {
          const norm = (rawHeights[i] - minRaw) / span;
          scaled[i] = outMin + Math.pow(norm, 1.15) * (outMax - outMin);
        }
      } else {
        const seaTh = spec.seaThreshold ?? 1.0;
        const elevScale = spec.elevScale ?? 1.0;
        const elevMax = spec.elevMax ?? 850;
        for (let i = 0; i < scaled.length; i += 1) {
          const e = rawHeights[i];
          if (e <= seaTh) {
            scaled[i] = -18.0;
          } else {
            const compressed = e > 700 ? 700 + (e - 700) * 0.45 : e;
            scaled[i] = Math.min(elevMax, Math.max(1.8, compressed * elevScale));
          }
        }
      }

      // Light 3x3 Gaussian smoothing pass ONLY on elevated land pixels to eliminate 1px DEM stair-steps
      const smoothed = new Float32Array(w * h);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const idx = y * w + x;
          const center = scaled[idx];
          if (spec.hasOcean && center <= 0) {
            smoothed[idx] = center;
            continue;
          }
          let sum = 0;
          let weightSum = 0;
          for (let oy = -1; oy <= 1; oy += 1) {
            const sy = Math.min(h - 1, Math.max(0, y + oy));
            for (let ox = -1; ox <= 1; ox += 1) {
              const sx = Math.min(w - 1, Math.max(0, x + ox));
              const wt = (ox === 0 ? 2 : 1) * (oy === 0 ? 2 : 1);
              const val = scaled[sy * w + sx];
              if (spec.hasOcean && val <= 0) continue;
              sum += val * wt;
              weightSum += wt;
            }
          }
          smoothed[idx] = weightSum > 0 ? sum / weightSum : center;
        }
      }

      // Deterministic micro-crag ridge detail on elevated mountain slopes (keeps sea & low plains untouched)
      for (let y = 0; y < h; y += 1) {
        const wz = (y / (h - 1)) * WORLD.theaterSize - WORLD.halfTheater;
        for (let x = 0; x < w; x += 1) {
          const idx = y * w + x;
          const elev = smoothed[idx];
          if (elev <= 45) continue;
          const wx = (x / (w - 1)) * WORLD.theaterSize - WORLD.halfTheater;
          const ridgeMask = Math.min(1, (elev - 45) / 260);
          const ridge = (ridgeFbm(wx * 0.00145, wz * 0.00145, 43, 3) - 0.38) * 38;
          smoothed[idx] = Math.max(25, elev + ridge * ridgeMask);
        }
      }

      const entry = { w, h, heights: smoothed };
      demHeightCache.set(theaterId, entry);
      return entry;
    } catch {
      demHeightCache.set(theaterId, null);
      return null;
    }
  })();

  demLoadPromises.set(theaterId, p);
  return p;
}

export async function preloadAllTheaterHeightmaps(onLoaded) {
  const ids = Object.keys(THEATERS);
  await Promise.all(
    ids.map(async (id) => {
      const entry = await tryLoadTerrariumHeightmap(id);
      if (entry && onLoaded) onLoaded(id);
    })
  );
}

export class MapGenerator {
  constructor(scene, renderer = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.maxAnisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;

    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this.currentTheaterId = null;
    this.theaterGroup = null;
    this.cityBuilder = null;
    this.windsockGroup = null;
    this.windsockSegments = [];
    this.beaconMesh = null;
    this.terrainMat = null;
    this.runwayMat = null;
    this.markingsTex = buildRunwayMarkingsTexture(this.maxAnisotropy);

    this.runwayTextures = getSharedRunwayTextures(this.maxAnisotropy, () =>
      this._refreshRunwayMaterials()
    );
    this.terrainTextures = loadTerrainShaderTextures(this.maxAnisotropy, () =>
      refreshTerrainMaterialTextures(this.terrainMat, this.terrainTextures)
    );
  }

  _refreshRunwayMaterials() {
    if (this.runwayMat) {
      if (this.runwayTextures.runwayDiffuse) {
        const rd = this.runwayTextures.runwayDiffuse.clone();
        rd.repeat.set(3, 40);
        rd.anisotropy = Math.min(16, this.maxAnisotropy);
        rd.needsUpdate = true;
        this.runwayMat.map = rd;
      }
      if (this.runwayTextures.runwayNormal) {
        const rn = this.runwayTextures.runwayNormal.clone();
        rn.repeat.set(3, 40);
        rn.anisotropy = Math.min(16, this.maxAnisotropy);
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
    await tryLoadTerrariumHeightmap(id);

    if (this.currentTheaterId === id && this.theaterGroup) {
      activeCityBuilder = id === 'BOSPHORUS_CITY' ? this.cityBuilder : null;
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
    this.cityBuilder = null;
    activeCityBuilder = null;
    this.windsockGroup = null;
    this.windsockSegments = [];
    this.beaconMesh = null;
    this.terrainMat = null;
    this.runwayMat = null;
    this.shoulderMat = null;
    this.activeWeather = 'sunny';
    this.activeFogConfig = null;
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
    const atmos = THEATER_ATMOS[theaterId] || THEATER_ATMOS.PACIFIC_ATOLL;
    const phi = THREE.MathUtils.degToRad(90 - atmos.elevation);
    const theta = THREE.MathUtils.degToRad(atmos.azimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta).normalize();

    const grp = new THREE.Group();
    const tex = getPsxTextures();

    // 1. 16,000m x 16,000m Terrarium Heightfield Mesh (256x256 segs) + Analytical Normals
    const segs = 256;
    const terrainGeo = new THREE.PlaneGeometry(WORLD.theaterSize, WORLD.theaterSize, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const norm = terrainGeo.attributes.normal;
    const step = WORLD.theaterSize / segs;

    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTheaterHeight(theaterId, x, z);
      pos.setY(i, y);

      const hL = sampleTheaterHeight(theaterId, x - step, z);
      const hR = sampleTheaterHeight(theaterId, x + step, z);
      const hD = sampleTheaterHeight(theaterId, x, z - step);
      const hU = sampleTheaterHeight(theaterId, x, z + step);
      const nx = hL - hR;
      const ny = 2 * step;
      const nz = hD - hU;
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i, nx / len, ny / len, nz / len);
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;

    this.terrainMat = createTerrainMaterial({
      theaterId,
      textures: this.terrainTextures,
      sunDir,
      hazeColor: spec.fogColor,
      hazeDensity: spec.fogDensity,
      snowLine: spec.snowLine,
    });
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

    const rwDiff = this.runwayTextures.runwayDiffuse.clone();
    rwDiff.repeat.set(3, 40);
    rwDiff.anisotropy = Math.min(16, this.maxAnisotropy);
    rwDiff.needsUpdate = true;
    const rwNorm = this.runwayTextures.runwayNormal.clone();
    rwNorm.repeat.set(3, 40);
    rwNorm.anisotropy = Math.min(16, this.maxAnisotropy);
    rwNorm.needsUpdate = true;

    this.runwayMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: spec.runwayColor,
        map: rwDiff,
        normalMap: rwNorm,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: spec.runwayRoughness,
        metalness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
      { snap: false }
    );
    const runwayStrip = new THREE.Mesh(
      new THREE.BoxGeometry(rw.width, 0.42, rw.length),
      this.runwayMat
    );
    runwayStrip.position.y = 0.21;
    runwayStrip.receiveShadow = true;
    airfield.add(runwayStrip);

    const shoulderMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: spec.shoulderColor ?? 0x8a7d62,
        roughness: 0.97,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -0.5,
        polygonOffsetUnits: -1,
      }),
      { snap: false }
    );
    this.shoulderMat = shoulderMat;
    const shoulder = new THREE.Mesh(
      new THREE.BoxGeometry(rw.width + 16, 0.34, rw.length + 28),
      shoulderMat
    );
    shoulder.position.y = 0.14;
    shoulder.receiveShadow = true;
    airfield.add(shoulder);

    const markGeo = new THREE.PlaneGeometry(rw.width * 0.96, rw.length * 0.98);
    markGeo.rotateX(-Math.PI / 2);
    const markMat = applyPsxMaterial(
      new THREE.MeshBasicMaterial({
        map: this.markingsTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -6,
      }),
      { snap: false }
    );
    const markingsOverlay = new THREE.Mesh(markGeo, markMat);
    markingsOverlay.position.y = 0.445;
    airfield.add(markingsOverlay);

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
      dummy.position.set(lx, 0.86, lz);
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
      dummy.position.set(lx, 0.78, lz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      threshInst.setMatrixAt(idx, dummy.matrix);
    });
    threshInst.instanceMatrix.needsUpdate = true;
    airfield.add(threshInst);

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

    // Animated Windsock beside South Takeoff Threshold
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
      const roadY = sampleTheaterHeight('EL_ALAMEIN', -450, -600);
      const road = new THREE.Mesh(new THREE.BoxGeometry(11600, 0.25, 34), roadMat);
      road.position.set(0, roadY + 0.16, -600);
      grp.add(road);
    }

    // 4. Bosphorus Metropolis 1940s Coastal Cityscape
    if (theaterId === 'BOSPHORUS_CITY') {
      this.cityBuilder = new CityBuilder({
        rw,
        sampleHeight: (x, z) => sampleTheaterHeight('BOSPHORUS_CITY', x, z),
        sampleSlopeNormalY: (x, z) => sampleTheaterSlopeNormalY('BOSPHORUS_CITY', x, z),
        dockyardPad: spec.dockyardPad,
        terrainTextures: this.terrainTextures,
        maxAnisotropy: this.maxAnisotropy,
      });
      activeCityBuilder = this.cityBuilder;
      grp.add(this.cityBuilder.group);
    }

    // 5. Theater-Specific Instanced Props / Palms / Pines / Rocks
    this._populateTheaterProps(grp, theaterId, rw);

    return grp;
  }

  _populateTheaterProps(grp, theaterId, rw) {
    const tex = getPsxTextures();
    const isDesert = theaterId === 'EL_ALAMEIN';
    const isPacific = theaterId === 'PACIFIC_ATOLL';
    const isCity = theaterId === 'BOSPHORUS_CITY';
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

    for (
      let i = 0;
      i < 2600 && pineTransforms.length + palmTransforms.length + rockTransforms.length < 780;
      i += 1
    ) {
      const rx = hash2(i * 1.13, 4.7, 91);
      const rz = hash2(i * 2.31, 9.1, 37);
      const nearAirfield = !isCity && i % 4 === 0;
      const tx = nearAirfield ? (rx * 2 - 1) * 950 : (rx * 2 - 1) * 7200;
      const tz = nearAirfield ? 5500 + (rz * 2 - 1) * 1100 : (rz * 2 - 1) * 7200;

      if (Math.abs(tx - rw.x) < 160 && Math.abs(tz - rw.z) < 880) continue;
      if (isDesert && Math.abs(tz + 600) < 95) continue;

      const ty = sampleTheaterHeight(theaterId, tx, tz);
      if (ty < 2.4 || ty > (theaterId === 'NORWEGIAN_FJORD' ? 285 : 250)) continue;

      const ny = sampleTheaterSlopeNormalY(theaterId, tx, tz);
      if (ny < 0.72) continue;

      // In BOSPHORUS_CITY, keep trees/rocks out of dense urban neighborhoods (<125m gentle slope)
      if (isCity && ty < 122 && ny > 0.92) continue;

      const rotY = hash2(i, 7, 13) * Math.PI * 2;
      const isRock = isDesert || i % 6 === 0 || ty < 5.5 || ny < 0.84;

      if (isRock) {
        const s = isDesert ? 2.6 + hash2(i, 3, 7) * 5.0 : 1.5 + hash2(i, 3, 7) * 3.0;
        dummy.position.set(tx, ty - 0.35, tz);
        dummy.rotation.set(hash2(i, 2, 5) * 0.4, rotY, hash2(i, 9, 1) * 0.4);
        dummy.scale.set(s * 1.2, s * 0.72, s);
        dummy.updateMatrix();
        rockTransforms.push(dummy.matrix.clone());
        rockColors.push(rockPalette[i % rockPalette.length]);
      } else if (isPacific && ty < 48) {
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

  setWeather(weather = 'sunny', fogConfig = null) {
    this.activeWeather = weather;
    if (fogConfig) this.activeFogConfig = fogConfig;

    const theaterId = this.currentTheaterId || activeTheaterId;
    const spec = THEATERS[theaterId] || THEATERS.PACIFIC_ATOLL;
    const hazeColor = this.activeFogConfig?.color ?? spec.fogColor;
    const hazeDensity = this.activeFogConfig?.density ?? spec.fogDensity;

    if (this.terrainMat) {
      updateTerrainWeather(this.terrainMat, {
        weather,
        theaterId,
        hazeColor,
        hazeDensity,
      });
    }

    if (this.runwayMat) {
      if (weather === 'rainy') {
        this.runwayMat.color.setHex(0x3b424a);
        this.runwayMat.roughness = 0.08;
        this.runwayMat.metalness = 0.4;
        this.runwayMat.envMapIntensity = 2.6;
      } else if (weather === 'snowy') {
        this.runwayMat.color.setHex(0x9faab6);
        this.runwayMat.roughness = 0.42;
        this.runwayMat.metalness = 0.08;
        this.runwayMat.envMapIntensity = 1.25;
      } else if (weather === 'foggy') {
        this.runwayMat.color.setHex(spec.runwayColor);
        this.runwayMat.roughness = 0.84;
        this.runwayMat.metalness = 0.05;
        this.runwayMat.envMapIntensity = 0.85;
      } else {
        this.runwayMat.color.setHex(spec.runwayColor);
        this.runwayMat.roughness = spec.runwayRoughness;
        this.runwayMat.metalness = 0.06;
        this.runwayMat.envMapIntensity = 1.15;
      }
      this.runwayMat.needsUpdate = true;
    }

    if (this.shoulderMat) {
      if (weather === 'rainy') {
        this.shoulderMat.color.setHex(0x453e34);
        this.shoulderMat.roughness = 0.14;
        this.shoulderMat.metalness = 0.25;
        this.shoulderMat.envMapIntensity = 2.0;
      } else if (weather === 'snowy') {
        this.shoulderMat.color.setHex(0xd6e2ee);
        this.shoulderMat.roughness = 0.56;
        this.shoulderMat.metalness = 0.04;
        this.shoulderMat.envMapIntensity = 1.15;
      } else {
        this.shoulderMat.color.setHex(spec.shoulderColor ?? 0x8a7d62);
        this.shoulderMat.roughness = 0.97;
        this.shoulderMat.metalness = 0.0;
        this.shoulderMat.envMapIntensity = 1.0;
      }
      this.shoulderMat.needsUpdate = true;
    }

    this.cityBuilder?.setWeather(weather);
  }

  setRtbGatesVisible(visible) {
    if (this.rtbGatesGroup) {
      this.rtbGatesGroup.visible = Boolean(visible);
    }
  }

  update(dt, elapsed, windState = null, playerPos = null, explosions = null) {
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
      this.windsockSegments[i].rotation.y = Math.cos(elapsed * 2.2 - i * 0.7) * 0.1 * flutterAmp;
    }
    if (this.terrainMat?.userData?.terrainUniforms) {
      this.terrainMat.userData.terrainUniforms.uTime.value = elapsed;
    }
    if (this.cityBuilder && this.currentTheaterId === 'BOSPHORUS_CITY') {
      this.cityBuilder.update(dt, elapsed, windState, playerPos, explosions);
    }
  }
}
