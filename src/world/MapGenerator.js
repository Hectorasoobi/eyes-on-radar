// 16km x 16km Multi-Theater Procedural World & Runway Generator
// Supports PACIFIC_ATOLL, NORWEGIAN_FJORD, and EL_ALAMEIN with:
// - Seeded multi-octave FBM heightfield terrain (zero heavy external terrain GLBs)
// - Optional grayscale heightmap .png drop-in override from ./maps/<theater>.png
// - Smoothstep-flattened 1,200m x 60m friendly airfield runway at (0, runwayY, 5500)
// - Instanced low-poly runway lights, threshold markings, hangars, tower, windsock & props.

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
    fogColor: 0x89a9c2,
    fogDensity: 0.00014,
    runwayColor: 0x4b5158,
    runwayRoughness: 0.9,
  },
  NORWEGIAN_FJORD: {
    id: 'NORWEGIAN_FJORD',
    shortName: 'FJORD',
    name: 'Norwegian Fjord',
    subtitle: 'Snow-Capped Peaks, Misty Waterway & Valley Radar Complex',
    runwayY: 22.0,
    hasOcean: true,
    fogColor: 0x6f8194,
    fogDensity: 0.00017,
    runwayColor: 0x454c54,
    runwayRoughness: 0.85,
  },
  EL_ALAMEIN: {
    id: 'EL_ALAMEIN',
    shortName: 'DESERT',
    name: 'El Alamein',
    subtitle: 'Golden-Hour Desert Dunes & Armored Supply Highway',
    runwayY: 26.0,
    hasOcean: false,
    fogColor: 0xd4a678,
    fogDensity: 0.00016,
    runwayColor: 0x8b7454,
    runwayRoughness: 0.96,
  },
};

const pngHeightCache = new Map();
let activeTheaterId = 'PACIFIC_ATOLL';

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

  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uz;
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

  // Inner strictly flat apron + runway plateau (120m wide x 1360m long)
  if (dx <= 60 && dz <= 680) return runwayY;
  if (dx >= 280 || dz >= 1020) return rawHeight;

  const mx = smoothstep(60, 280, dx);
  const mz = smoothstep(680, 1020, dz);
  const blend = Math.max(mx, mz);
  return THREE.MathUtils.lerp(runwayY, rawHeight, blend);
}

// Winding North-South fjord channel centerline for NORWEGIAN_FJORD
export function fjordCenterX(z) {
  return Math.sin(z * 0.00042 + 0.4) * 1450 + Math.cos(z * 0.00085) * 380;
}

function computePacificHeight(x, z) {
  let h = -22;

  // Main Friendly Airfield Island around (0, 5500)
  const dMain = Math.hypot((x - 0) * 0.85, (z - 5500) * 0.68);
  if (dMain < 1450) {
    const islandMask = 1 - smoothstep(620, 1450, dMain);
    const n = fbm2(x * 0.0011, z * 0.0011, 11, 3) * 28;
    const hillX = Math.hypot(x + 420, z - 5600);
    const hill = Math.max(0, 1 - hillX / 480) * 58;
    h = THREE.MathUtils.lerp(-22, 14 + n + hill, islandMask);
  }

  // Outer Volcanic Atoll Islands (leaving central sea lane z in [-1600, 1800] open!)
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

  // Branch side fjord heading NW toward hidden valley radar depot (-2100, -1800)
  const branchDist = Math.abs((z + 1800) - (x + 2100) * 0.28);
  const inBranch = x < cx && x > -2550 && Math.abs(z + 1800) < 1200 ? 1 - smoothstep(260, 620, branchDist) : 0;

  let h = -22;
  if (distFromChannel > halfWidth * 0.72) {
    const shoreMask = smoothstep(halfWidth * 0.72, halfWidth + 680, distFromChannel);
    const alpine = ridgeFbm(x * 0.00045, z * 0.00045, 17, 4) * 1180 + fbm2(x * 0.0012, z * 0.0012, 23, 3) * 140;
    h = THREE.MathUtils.lerp(-18, 22 + Math.max(0, alpine), shoreMask);
  }

  if (inBranch > 0.01) {
    h = THREE.MathUtils.lerp(h, -14, inBranch * 0.75);
  }

  // Friendly Fjord Airfield Peninsulas / Shelf around (0, 5500)
  const dAf = Math.hypot((x - 0) * 0.9, (z - 5500) * 0.65);
  if (dAf < 1350) {
    const afMask = 1 - smoothstep(620, 1350, dAf);
    h = THREE.MathUtils.lerp(h, THEATERS.NORWEGIAN_FJORD.runwayY, afMask);
  }

  // Hidden Enemy Valley Radar & Fuel Complex Plateau at (-2100, -1800)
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

  // Rocky canyons & mesas outside center highway
  const mesaRaw = ridgeFbm(x * 0.00038, z * 0.00038, 53, 3);
  const mesaMask = smoothstep(0.45, 0.78, mesaRaw);
  const mesa = mesaMask * 245;

  let h = 28 + dunes + mesa;

  // Flatten East-West Desert Supply Highway along z = -600 (y = 32)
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

// Optional PNG grayscale heightmap drop-in override from ./maps/<theater>.png (silent if absent)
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

function getBiomeVertexColor(theaterId, h) {
  if (theaterId === 'NORWEGIAN_FJORD') {
    if (h < 1.5) return new THREE.Color(0x4b5862);
    if (h < 42) return new THREE.Color(0x425641);
    if (h < 190) return new THREE.Color(0x5d646b);
    if (h < 340) return new THREE.Color(0x7d848d);
    return new THREE.Color(0xe3ebf2);
  }
  if (theaterId === 'EL_ALAMEIN') {
    if (h < 34) return new THREE.Color(0xc8a46e);
    if (h < 68) return new THREE.Color(0xd5b17a);
    if (h < 145) return new THREE.Color(0x9e7a52);
    return new THREE.Color(0x785b40);
  }
  // PACIFIC_ATOLL
  if (h < 1.0) return new THREE.Color(0xb6a47c);
  if (h < 5.5) return new THREE.Color(0xd9c79b);
  if (h < 52) return new THREE.Color(0x436d39);
  if (h < 160) return new THREE.Color(0x3a5a35);
  return new THREE.Color(0x5b5d62);
}

export class MapGenerator {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this.currentTheaterId = null;
    this.theaterGroup = null;
    this.windsockSegments = [];
    this.beaconMesh = null;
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
    this.windsockSegments = [];
    this.beaconMesh = null;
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
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTheaterHeight(theaterId, x, z);
      pos.setY(i, y);

      const c = getBiomeVertexColor(theaterId, y);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainTex = tex.terrainDetail.clone();
    terrainTex.repeat.set(96, 96);
    terrainTex.needsUpdate = true;

    const terrainMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: terrainTex,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    grp.add(terrainMesh);

    // Infinite desert horizon apron outside 16km border when theater has no ocean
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

    // 2. Smooth 1,200m x 60m Friendly Runway Complex at (0, runwayY, 5500)
    const rw = getTheaterRunwayInfo(theaterId);
    const airfield = new THREE.Group();
    airfield.position.set(rw.x, rw.y, rw.z);

    const rwTex = tex.concreteApron.clone();
    rwTex.repeat.set(4, 36);
    rwTex.needsUpdate = true;
    const runwayMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: spec.runwayColor,
        map: rwTex,
        roughness: spec.runwayRoughness,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    const runwayStrip = new THREE.Mesh(new THREE.BoxGeometry(rw.width, 0.28, rw.length), runwayMat);
    runwayStrip.receiveShadow = true;
    airfield.add(runwayStrip);

    // Threshold piano keys + dashed centerline (InstancedMesh = 1 draw call!)
    const markingMat = applyPsxMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xe8e2d2,
        roughness: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      })
    );
    const markMatrices = [];
    const dummy = new THREE.Object3D();

    // North & South threshold bars
    for (const tz of [-rw.length * 0.47, rw.length * 0.47]) {
      for (let b = -3; b <= 3; b += 1) {
        if (b === 0) continue;
        dummy.position.set(b * 6.5, 0.155, tz);
        dummy.scale.set(2.4, 0.04, 28);
        dummy.updateMatrix();
        markMatrices.push(dummy.matrix.clone());
      }
    }
    // Centerline dashes
    for (let dz = -rw.length * 0.42; dz <= rw.length * 0.42; dz += 45) {
      dummy.position.set(0, 0.155, dz);
      dummy.scale.set(1.4, 0.04, 22);
      dummy.updateMatrix();
      markMatrices.push(dummy.matrix.clone());
    }
    const markInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      markingMat,
      markMatrices.length
    );
    markMatrices.forEach((m, idx) => markInst.setMatrixAt(idx, m));
    markInst.instanceMatrix.needsUpdate = true;
    airfield.add(markInst);

    // Runway Edge Lights (HDR glowing bulbs along both 1,200m edges)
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

    // Control Tower with Blinking Red Beacon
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
    let sockParent = new THREE.Group();
    sockParent.position.set(0, 10.7, 0);
    sockGroup.add(sockParent);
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
        new THREE.MeshStandardMaterial({ color: 0x7c684d, map: rwTex, roughness: 0.95 })
      );
      const road = new THREE.Mesh(new THREE.BoxGeometry(11600, 0.2, 34), roadMat);
      road.position.set(0, 32.15, -600);
      grp.add(road);
    }

    // 4. Theater-Specific Instanced Props / Trees / Rocks (keep away from runway & water)
    this._populateTheaterProps(grp, theaterId, rw);

    return grp;
  }

  _populateTheaterProps(grp, theaterId, rw) {
    const tex = getPsxTextures();
    const isDesert = theaterId === 'EL_ALAMEIN';
    const countLimit = 520;
    const transforms = [];
    const colors = [];
    const dummy = new THREE.Object3D();

    const palette =
      theaterId === 'NORWEGIAN_FJORD'
        ? [new THREE.Color(0x2e4a38), new THREE.Color(0x405d4a), new THREE.Color(0xb2c2ce)]
        : isDesert
          ? [new THREE.Color(0x9a7852), new THREE.Color(0x7c5f41), new THREE.Color(0xb38f62)]
          : [new THREE.Color(0x2f5e2c), new THREE.Color(0x3f7337), new THREE.Color(0x4e7c3d)];

    for (let i = 0; i < 1800 && transforms.length < countLimit; i += 1) {
      const rx = hash2(i * 1.13, 4.7, 91);
      const rz = hash2(i * 2.31, 9.1, 37);
      const tx = (rx * 2 - 1) * 7200;
      const tz = (rz * 2 - 1) * 7200;

      // Never place inside runway corridor
      if (Math.abs(tx - rw.x) < 160 && Math.abs(tz - rw.z) < 880) continue;
      if (isDesert && Math.abs(tz + 600) < 90) continue;

      const ty = sampleTheaterHeight(theaterId, tx, tz);
      if (ty < 4 || ty > (theaterId === 'NORWEGIAN_FJORD' ? 320 : 220)) continue;

      const s = isDesert ? 2.8 + hash2(i, 3, 7) * 5.2 : 1.8 + hash2(i, 3, 7) * 1.8;
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, hash2(i, 7, 13) * Math.PI * 2, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      transforms.push(dummy.matrix.clone());
      colors.push(palette[i % palette.length]);
    }

    if (transforms.length === 0) return;

    if (isDesert) {
      const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);
      const rockMat = applyPsxMaterial(
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.terrainDetail, roughness: 0.95 })
      );
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, transforms.length);
      transforms.forEach((m, idx) => {
        rockInst.setMatrixAt(idx, m);
        rockInst.setColorAt(idx, colors[idx]);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      grp.add(rockInst);
      return;
    }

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

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, transforms.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, transforms.length);
    transforms.forEach((m, idx) => {
      trunkInst.setMatrixAt(idx, m);
      crownInst.setMatrixAt(idx, m);
      crownInst.setColorAt(idx, colors[idx]);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    grp.add(trunkInst);
    grp.add(crownInst);
  }

  setRtbGatesVisible(visible) {
    if (this.rtbGatesGroup) {
      this.rtbGatesGroup.visible = Boolean(visible);
    }
  }

  update(elapsed) {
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
    for (let i = 0; i < this.windsockSegments.length; i += 1) {
      this.windsockSegments[i].rotation.z =
        -0.06 + Math.sin(elapsed * 2.8 - i * 0.85) * 0.08;
      this.windsockSegments[i].rotation.y =
        Math.cos(elapsed * 2.2 - i * 0.7) * 0.1;
    }
  }
}
