// Living 1940s Coastal Military Airbase Lobby Diorama (EYES ON RADAR).
// Combines real FlightGear Scenemodels & FGData buildings, vehicles, warship, boat, textures & audio
// with cohesive 450p PS1 shaders, all 4 live weather presets (Sun/Rain/Snow/Fog), and 60 FPS ambient life:
// - Center Hero Apron: FlightGear concrete slab + steel pad, grounded hero aircraft (Stuka & Me 262 gear safe),
//   slow idle prop spin, engine exhaust puffs, wingtip nav lights, oil stain & real-contact wheel chocks.
// - Back-Left Open Hangar: FlightGear #904 open military hangar housing a dynamic second fleet aircraft,
//   warm tungsten interior lamps, tow tractor, GPU cart, mechanics & distant RAF C-Type hangar/bunker.
// - Right/Midground Tactical Zone: Clickable Radar Command Tent with live glowing radar map table,
//   FlightGear RAF Control Tower, rotating dual-beam military beacon, spinning radar array, fuel tanks & crash tender.
// - Coastal Cliff & Sea: Sculpted cliff headland dropping into live reflective Water.js ocean,
//   FlightGear coastal jetty, offshore WW2 Fletcher-class Destroyer (USS Kidd DD-661) & patrolling LCM-6 boat.
// - Ambient Life: 3-5 plane WWII V-formation flybys (with Doppler flyby audio), walking ground crew & soldiers,
//   dense instanced perimeter forest, patrolling Tiger tank & field jeep, and distant Flak 88 ridge bursts.

import * as THREE from 'three';
import { AIRCRAFT_CATALOG, COLORS } from '../config.js';
import {
  createHistoricalModel,
  loadPropModel,
  groundAircraftToY,
  collectLowVertices,
} from '../core/assets.js';
import { progression } from '../core/progression.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import {
  applyAircraftLivery,
  computeLocalBounds,
  loadLobbyAsset,
  loadLobbyTexture,
} from './LobbyAssets.js';
import { createLobbyCrew } from './LobbyCrew.js';

const APRON_TOP_Y = 0.26;
const STEEL_PAD_TOP_Y = 0.28;
const SEA_LEVEL_Y = -6.5;

// Back-left FlightGear open military hangar (#904 has open door along -X)
const OPEN_HANGAR_POS = new THREE.Vector3(-19.5, APRON_TOP_Y, -21.0);
const OPEN_HANGAR_ROT_Y = Math.atan2(21.0, -19.5); // -X door faces hero apron (0, 0)
const SECONDARY_YAW = Math.atan2(-19.5, -21.0); // nose (-Z) points out door to hero apron

function psxMat(color, map = null, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    vertexColors: opts.vertexColors ?? false,
    roughness: opts.roughness ?? 0.9,
    metalness: opts.metalness ?? 0.08,
    flatShading: opts.flatShading ?? false,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
  });
  return applyPsxMaterial(mat, { snap: opts.snap !== false });
}

function makeOilStainTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(10, 11, 13, 0.72)');
  g.addColorStop(0.55, 'rgba(16, 17, 19, 0.42)');
  g.addColorStop(1, 'rgba(16, 17, 19, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeBeamFadeTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.38)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function makeWakeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(235, 246, 255, 0.75)');
  g.addColorStop(0.4, 'rgba(215, 236, 250, 0.45)');
  g.addColorStop(1, 'rgba(215, 236, 250, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(38, 0);
  ctx.lineTo(62, 128);
  ctx.lineTo(2, 128);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function groundAircraftToSurface(aircraftMesh, surfaceTopY) {
  groundAircraftToY(aircraftMesh, surfaceTopY);
}

function makeScaledTex(baseTex, rx, ry) {
  const cloned = baseTex.clone();
  cloned.repeat.set(rx, ry);
  cloned.needsUpdate = true;
  return cloned;
}

function makeGlowSpriteTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function makeSoftParticleTexture() {
  const size = 16;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(8, 8, 1, 8, 8, 7.5);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

// Sculpted coastal airbase headland plateau dropping via rocky cliff escarpment into Water.js sea
function buildCoastalHeadland(grassTex, cliffTex) {
  const group = new THREE.Group();
  const segX = 56;
  const segZ = 56;
  const minX = -155, maxX = 145;
  const minZ = -86, maxZ = 145;
  const geo = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    // Gently curving northern/northeastern coastline cliff edge (leaves runway at z=-36 & road at z=-50 completely flat!)
    const coastCurveZ = -58 - Math.sin(x * 0.022 + 0.4) * 7 - Math.cos(x * 0.048) * 3.5;
    const eastCoastX = 88 + Math.sin(z * 0.03) * 8;
    const distFromNorthEdge = z - coastCurveZ;
    const distFromEastEdge = eastCoastX - x;

    let y = -0.06;
    if (distFromNorthEdge < 0) {
      const t = THREE.MathUtils.clamp(-distFromNorthEdge / 16, 0, 1);
      const rugged = Math.sin(x * 0.21 + z * 0.17) * 0.8 + Math.cos(x * 0.37) * 0.5;
      y = -0.06 - Math.pow(t, 1.35) * 9.0 + (1 - Math.abs(t * 2 - 1)) * rugged;
    }
    if (distFromEastEdge < 0) {
      const t = THREE.MathUtils.clamp(-distFromEastEdge / 18, 0, 1);
      y = Math.min(y, -0.06 - Math.pow(t, 1.3) * 9.2);
    }

    // Subtle rolling grassy hills on far south/west landward flanks
    if (z > 42 && Math.abs(x) < 140) {
      const h = THREE.MathUtils.smoothstep(z, 42, 128) * (4.5 + Math.sin(x * 0.05) * 2.2);
      y += h;
    }
    if (x < -82 && z > -50) {
      const h = THREE.MathUtils.smoothstep(-x, 82, 145) * (5.5 + Math.cos(z * 0.06) * 2.0);
      y += h;
    }

    pos.setY(i, y);

    if (y < -6.2) {
      col.setHex(0x887f69); // wet sandy/pebble shoreline
    } else if (y < -0.55) {
      col.setHex(0x6e6c64); // coastal cliff granite
    } else {
      col.setHex(0x65784f); // airfield grass turf
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = psxMat(0xffffff, grassTex, {
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    snap: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);

  // Rugged cliff-face rock outcrop boulders along the northern shore edge
  const rockMat = psxMat(0x6d6a62, cliffTex, { roughness: 0.95, snap: false });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockCount = 26;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i += 1) {
    const rx = -105 + i * 8.4 + Math.sin(i * 2.7) * 2.5;
    const rz = -62 - Math.sin(rx * 0.022 + 0.4) * 7 - Math.cos(rx * 0.048) * 3.5 - (i % 3) * 3.2;
    const sx = 2.4 + (i % 4) * 1.1;
    const sy = 1.6 + ((i * 3) % 4) * 0.9;
    const sz = 2.2 + ((i * 5) % 3) * 1.2;
    dummy.position.set(rx, -6.2 + (i % 2) * 1.2, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(i * 0.3, i * 1.1, i * 0.2);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  group.add(rockInst);

  return { group, headlandMat: mat, rockMat };
}

function buildCoastalRidgeRing(tex) {
  const radialSegs = 144;
  const ringSegs = 14;
  const innerR = 175;
  const outerR = 395;

  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r <= ringSegs; r += 1) {
    const rt = r / ringSegs;
    const radius = THREE.MathUtils.lerp(innerR, outerR, rt);
    const envelope = Math.sin(rt * Math.PI);

    for (let s = 0; s <= radialSegs; s += 1) {
      const ang = (s / radialSegs) * Math.PI * 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;

      // Wide open northern & northeastern ocean vista so coastline, islands & warship shine!
      const seaArc = Math.max(0, -Math.sin(ang - 0.25));
      const bayOpening = THREE.MathUtils.smoothstep(seaArc, 0.22, 0.65);

      const ridgeNoise =
        Math.abs(Math.sin(ang * 5.0 + 0.6)) * 22 +
        Math.abs(Math.cos(ang * 11.0 - 1.1)) * 12 +
        Math.sin(ang * 19.0 + rt * 5.0) * 6 +
        8;

      const y = (-7.5 + envelope * ridgeNoise * (0.48 + rt * 0.72)) * (1 - bayOpening) - bayOpening * 12.0;
      positions.push(x, y, z);
      uvs.push((s / radialSegs) * 24, rt * 4);

      const c = new THREE.Color();
      if (y < 4) c.setHex(0x4d613e);
      else if (y < 16) c.setHex(0x63696d);
      else if (y < 25) c.setHex(0x9ca4ad);
      else c.setHex(0xebf1f7);
      colors.push(c.r, c.g, c.b);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < ringSegs; r += 1) {
    for (let s = 0; s < radialSegs; s += 1) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = psxMat(0xffffff, makeScaledTex(tex.terrainDetail, 1, 1), {
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, mat };
}

function buildDistantIslands(tex) {
  const group = new THREE.Group();
  const islandMat = psxMat(0x52614d, makeScaledTex(tex.terrainDetail, 4, 4), { roughness: 0.95 });
  const specs = [
    { x: -135, z: -265, rx: 46, h: 22 },
    { x: -10, z: -340, rx: 62, h: 26 },
    { x: 175, z: -255, rx: 48, h: 21 },
    { x: 255, z: -150, rx: 42, h: 18 },
  ];
  for (const s of specs) {
    const geo = new THREE.ConeGeometry(s.rx, s.h, 9);
    const mesh = new THREE.Mesh(geo, islandMat);
    mesh.scale.set(1.35, 1, 0.72);
    mesh.position.set(s.x, SEA_LEVEL_Y + s.h * 0.36 - 1.5, s.z);
    group.add(mesh);
  }
  return { group, islandMat };
}

// Dense instanced perimeter forest framing landward south, west & east sides (only 3 draw calls!)
function buildInstancedForest(parent, tex) {
  const positions = [];
  let seed = 194401;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const clusters = [
    { cx: -62, cz: -26, r: 16, n: 18 },
    { cx: -64, cz: 10, r: 22, n: 24 },
    { cx: -52, cz: 46, r: 22, n: 22 },
    { cx: -8, cz: 58, r: 24, n: 22 },
    { cx: 38, cz: 46, r: 22, n: 20 },
    { cx: 64, cz: 16, r: 18, n: 18 },
    { cx: 56, cz: -14, r: 14, n: 12 },
  ];

  for (const cl of clusters) {
    for (let i = 0; i < cl.n; i += 1) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * cl.r;
      const tx = cl.cx + Math.cos(a) * d;
      const tz = cl.cz + Math.sin(a) * d;
      if (tx > -44 && tx < 38 && tz > -56 && tz < 30) continue;
      if (tz < -56) continue;
      let ty = -0.06;
      if (tz > 42) ty += THREE.MathUtils.smoothstep(tz, 42, 128) * (4.5 + Math.sin(tx * 0.05) * 2.2);
      if (tx < -82 && tz > -50) ty += THREE.MathUtils.smoothstep(-tx, 82, 145) * (5.5 + Math.cos(tz * 0.06) * 2.0);
      positions.push({
        x: tx,
        y: ty - 0.15,
        z: tz,
        scale: 0.72 + rng() * 0.68,
        rot: rng() * Math.PI * 2,
        autumn: rng() < 0.24,
      });
    }
  }

  const count = positions.length;
  const trunkMat = psxMat(0x4b3626, tex.woodPlanks, { roughness: 0.94, snap: false });
  const foliageMat = psxMat(0xffffff, tex.foliagePixel, { roughness: 0.92, snap: false });

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 5);
  trunkGeo.translate(0, 1.6, 0);
  const coneLowGeo = new THREE.ConeGeometry(2.6, 5.2, 6);
  coneLowGeo.translate(0, 4.4, 0);
  const coneTopGeo = new THREE.ConeGeometry(1.9, 4.6, 6);
  coneTopGeo.translate(0, 7.2, 0);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const lowInst = new THREE.InstancedMesh(coneLowGeo, foliageMat, count);
  const topInst = new THREE.InstancedMesh(coneTopGeo, foliageMat, count);
  trunkInst.receiveShadow = true;
  lowInst.receiveShadow = true;
  topInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const p = positions[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.scale.setScalar(p.scale);
    dummy.rotation.set(0, p.rot, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    lowInst.setMatrixAt(i, dummy.matrix);
    topInst.setMatrixAt(i, dummy.matrix);
    baseCol.setHex(p.autumn ? 0xa36434 : 0x3b5835);
    lowInst.setColorAt(i, baseCol);
    baseCol.setHex(p.autumn ? 0xc07c3c : 0x486940);
    topInst.setColorAt(i, baseCol);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  lowInst.instanceMatrix.needsUpdate = true;
  topInst.instanceMatrix.needsUpdate = true;
  if (lowInst.instanceColor) lowInst.instanceColor.needsUpdate = true;
  if (topInst.instanceColor) topInst.instanceColor.needsUpdate = true;

  parent.add(trunkInst, lowInst, topInst);

  return {
    setWeatherTint(w) {
      if (w === 'snowy') {
        foliageMat.color.setHex(0xc8d8e6);
      } else if (w === 'rainy') {
        foliageMat.color.setHex(0x6e7d74);
      } else if (w === 'foggy') {
        foliageMat.color.setHex(0x9aa8a2);
      } else {
        foliageMat.color.setHex(0xffffff);
      }
    },
  };
}

export function createLobbyScene(scene, { skyAndOcean, psxPipeline, radarCanvas, sound = null }) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  const tex = getPsxTextures();
  const glowTex = makeGlowSpriteTexture();
  const softParticleTex = makeSoftParticleTexture();
  const wakeTex = makeWakeTexture();
  const beamTex = makeBeamFadeTexture();

  // FlightGear FGData Ground & Runway Textures (graceful procedural fallback)
  const fgApronTex = loadLobbyTexture('fg_apron_concrete.jpg', 9, 8, tex.concreteApron);
  const fgRunwayTex = loadLobbyTexture('fg_runway_tarmac.jpg', 18, 2, tex.concreteApron);
  const fgGrassTex = loadLobbyTexture('fg_airfield_grass.jpg', 24, 24, tex.terrainDetail);
  const fgCliffTex = loadLobbyTexture('fg_cliff_rock.jpg', 8, 4, tex.terrainDetail);

  let currentWeather = 'sunny';

  // --- 1. Coastal Headland Plateau, Rocky Cliff & Horizon Ridges (live Water.js sits at y = -6.5) ---
  const headland = buildCoastalHeadland(fgGrassTex, fgCliffTex);
  root.add(headland.group);

  const ridge = buildCoastalRidgeRing(tex);
  root.add(ridge.mesh);
  const islands = buildDistantIslands(tex);
  root.add(islands.group);

  const forest = buildInstancedForest(root, tex);

  // Raised gravel mounds for the two distant coastal Flak 88 positions
  const ridgePadMat = psxMat(0x4b5342, makeScaledTex(tex.terrainDetail, 4, 4), { roughness: 0.95 });
  for (const [fx, fy, fz] of [
    [-68, 4.4, -52],
    [62, 4.8, -50],
  ]) {
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 11.5, fy + 1.8, 7), ridgePadMat);
    mound.position.set(fx, (fy - 1.8) * 0.5, fz);
    root.add(mound);
  }

  // --- 2. Concrete Hero Apron, Hangar Spur, Steel Pad, Active Runway & Perimeter Road ---
  const apronMat = psxMat(0x90959a, fgApronTex, {
    roughness: 0.9,
    metalness: 0.04,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(74, 0.36, 56), apronMat);
  apron.position.set(0, 0.08, -2); // top strictly at APRON_TOP_Y = 0.26
  apron.receiveShadow = true;
  root.add(apron);

  // Extended concrete apron spur under the back-left open hangar
  const hangarPad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.36, 28), apronMat);
  hangarPad.position.set(OPEN_HANGAR_POS.x, 0.08, OPEN_HANGAR_POS.z); // top strictly at APRON_TOP_Y = 0.26
  hangarPad.receiveShadow = true;
  root.add(hangarPad);

  // Weathered steel-plate pad directly beneath hero aircraft
  const steelPadMat = psxMat(0x4c545c, makeScaledTex(tex.aircraftMetal, 6, 5), {
    roughness: 0.78,
    metalness: 0.22,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const steelPad = new THREE.Mesh(new THREE.BoxGeometry(15, 0.38, 13), steelPadMat);
  steelPad.position.set(0, 0.09, 0); // top strictly at STEEL_PAD_TOP_Y = 0.28
  steelPad.receiveShadow = true;
  root.add(steelPad);

  // Subtle dark engine oil-stain decal under hero plane
  const oilMat = psxMat(0xffffff, makeOilStainTexture(), {
    roughness: 0.18,
    metalness: 0.15,
    snap: false,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
  });
  const oilStain = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.2), oilMat);
  oilStain.rotation.x = -Math.PI / 2;
  oilStain.rotation.z = 0.56;
  oilStain.position.set(-0.6, STEEL_PAD_TOP_Y + 0.008, -0.9);
  root.add(oilStain);

  const jointMat = psxMat(0x444950, null, {
    roughness: 0.95,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (let i = -24; i <= 24; i += 12) {
    const jx = new THREE.Mesh(new THREE.BoxGeometry(72, 0.02, 0.14), jointMat);
    jx.position.set(0, APRON_TOP_Y + 0.004, i - 2);
    root.add(jx);
    const jz = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 54), jointMat);
    jz.position.set(i, APRON_TOP_Y + 0.004, -2);
    root.add(jz);
  }

  // Painted yellow taxiway lead-in lines & hero stand circle
  const yellowLineMat = psxMat(0xd6aa46, null, {
    roughness: 0.88,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const standRing = new THREE.Mesh(new THREE.RingGeometry(8.4, 8.68, 36), yellowLineMat);
  standRing.rotation.x = -Math.PI / 2;
  standRing.position.set(0, APRON_TOP_Y + 0.012, 0);
  root.add(standRing);

  const taxiLineHangar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 18.5), yellowLineMat);
  taxiLineHangar.position.set(-10.2, APRON_TOP_Y + 0.012, -8.5);
  taxiLineHangar.rotation.y = 0.88;
  root.add(taxiLineHangar);

  // Active Tarmac Runway along northern coastal cliff edge (z = -36)
  const runwayMat = psxMat(0x52575e, fgRunwayTex, {
    roughness: 0.9,
    metalness: 0.05,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const mainRunway = new THREE.Mesh(new THREE.BoxGeometry(250, 0.28, 17), runwayMat);
  mainRunway.position.set(-4, 0.12, -36);
  mainRunway.receiveShadow = true;
  root.add(mainRunway);

  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(235, 0.03, 0.28), yellowLineMat);
  centerLine.position.set(-4, 0.275, -36);
  root.add(centerLine);

  // Rear perimeter dirt road for Tiger Tank & Jeep traffic (z = -50)
  const perimeterRoadMat = psxMat(0x635947, makeScaledTex(tex.terrainDetail, 18, 2), {
    roughness: 0.95,
    snap: false,
  });
  const perimeterRoad = new THREE.Mesh(new THREE.BoxGeometry(210, 0.18, 9.5), perimeterRoadMat);
  perimeterRoad.position.set(-4, 0.06, -49.5);
  perimeterRoad.receiveShadow = true;
  root.add(perimeterRoad);

  // Glowing Runway Edge Lights
  const edgeBulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.72, 0.28).multiplyScalar(2.2),
    toneMapped: false,
  });
  const edgeGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffb85c,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const edgeBulbGeo = new THREE.SphereGeometry(0.16, 6, 6);
  for (let x = -110; x <= 102; x += 16) {
    for (const sideZ of [-27.2, -44.8]) {
      const bulb = new THREE.Mesh(edgeBulbGeo, edgeBulbMat);
      bulb.position.set(x, 0.28, sideZ);
      root.add(bulb);
      const sp = new THREE.Sprite(edgeGlowMat);
      sp.position.set(x, 0.34, sideZ);
      sp.scale.set(1.4, 1.4, 1);
      root.add(sp);
    }
  }

  // --- 3. Hero Aircraft Anchor, Wingtip Nav Lights, Wheel Chocks & Exhaust Haze ---
  const aircraftAnchor = new THREE.Group();
  aircraftAnchor.position.set(0, 0, 0);
  aircraftAnchor.rotation.y = 0.56;
  root.add(aircraftAnchor);

  const navGlowGroup = new THREE.Group();
  aircraftAnchor.add(navGlowGroup);
  const chocksGroup = new THREE.Group();
  aircraftAnchor.add(chocksGroup);

  // Secondary aircraft parked INSIDE the back-left open FlightGear hangar!
  const secondaryAnchor = new THREE.Group();
  secondaryAnchor.position.set(OPEN_HANGAR_POS.x, 0, OPEN_HANGAR_POS.z);
  secondaryAnchor.rotation.y = SECONDARY_YAW;
  root.add(secondaryAnchor);

  let activeAircraftId = null;
  let activeMesh = null;
  let secondaryMesh = null;
  let secondaryKey = null;
  let loadSeq = 0;

  const exhaustPool = [];
  const exhaustMatBase = new THREE.SpriteMaterial({
    map: softParticleTex,
    color: 0xc2b8ac,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  for (let i = 0; i < 14; i += 1) {
    const sp = new THREE.Sprite(exhaustMatBase.clone());
    sp.position.set(0, -10, 0);
    aircraftAnchor.add(sp);
    exhaustPool.push({
      sprite: sp,
      age: (i / 14) * 1.4,
      life: 1.4,
      side: i % 2 === 0 ? -1 : 1,
    });
  }

  let heroEngineNoseZ = -3.4;
  let heroEngineNoseY = 1.45;
  let wheelChockTemplate = null;

  function attachNavLightsAndChocks(mesh) {
    navGlowGroup.clear();
    chocksGroup.clear();

    const box = computeLocalBounds(mesh);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    heroEngineNoseZ = box.min.z + size.z * 0.18;
    heroEngineNoseY = box.min.y + size.y * 0.48;

    const wingY = box.min.y + size.y * 0.45;
    const tipZ = center.z - size.z * 0.04;
    const lightsSpec = [
      { pos: new THREE.Vector3(box.min.x + 0.18, wingY, tipZ), hdr: new THREE.Color(1.0, 0.16, 0.12).multiplyScalar(2.4), spriteCol: 0xff3b2f, s: 0.56 },
      { pos: new THREE.Vector3(box.max.x - 0.18, wingY, tipZ), hdr: new THREE.Color(0.16, 1.0, 0.42).multiplyScalar(2.4), spriteCol: 0x35ff7a, s: 0.56 },
      { pos: new THREE.Vector3(center.x, box.min.y + size.y * 0.72, box.max.z - 0.15), hdr: new THREE.Color(1.0, 0.88, 0.65).multiplyScalar(1.8), spriteCol: 0xffe4ad, s: 0.42 },
    ];
    for (const ls of lightsSpec) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({ color: ls.hdr, toneMapped: false })
      );
      bulb.position.copy(ls.pos);
      navGlowGroup.add(bulb);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: ls.spriteCol,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.copy(ls.pos);
      halo.scale.set(ls.s, ls.s, 1);
      navGlowGroup.add(halo);
    }

    if (wheelChockTemplate) {
      aircraftAnchor.updateMatrixWorld(true);
      mesh.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(aircraftAnchor.matrixWorld).invert();
      const low = collectLowVertices(mesh, STEEL_PAD_TOP_Y + 0.32).map((v) => v.applyMatrix4(inv));
      const contacts = [];
      for (const side of [-1, 1]) {
        const buckets = new Map();
        for (const v of low) {
          if (v.x * side < 0.5) continue;
          const k = Math.round(v.z / 0.9);
          let bk = buckets.get(k);
          if (!bk) {
            bk = { n: 0, x: 0, z: 0 };
            buckets.set(k, bk);
          }
          bk.n += 1;
          bk.x += v.x;
          bk.z += v.z;
        }
        let best = null;
        for (const bk of buckets.values()) if (!best || bk.n > best.n) best = bk;
        if (best) contacts.push({ x: best.x / best.n, z: best.z / best.n });
      }
      if (contacts.length < 2) {
        const tx = Math.max(1.05, size.x * 0.13);
        const gz = center.z - size.z * 0.14;
        contacts.length = 0;
        contacts.push({ x: -tx, z: gz }, { x: tx, z: gz });
      }
      for (const cp of contacts) {
        const ch = wheelChockTemplate.clone(true);
        ch.position.set(cp.x, STEEL_PAD_TOP_Y, cp.z - 0.42);
        ch.rotation.y = Math.PI / 2;
        chocksGroup.add(ch);
      }
    }
  }

  function pickSecondaryModelKey(heroModelKey) {
    const candidates = ['fw190_a8', 'bf109_g14', 'spitfire_mk9', 'f4u_corsair', 'ju87_stuka'];
    return candidates.find((k) => k !== heroModelKey) || 'bf109_g14';
  }

  async function setAircraft(aircraftId) {
    const spec = AIRCRAFT_CATALOG[aircraftId];
    if (!spec) return;
    if (activeAircraftId === aircraftId && activeMesh) {
      applyAircraftLivery(activeMesh, progression.getCustomization());
      groundAircraftToSurface(activeMesh, STEEL_PAD_TOP_Y);
      return;
    }

    activeAircraftId = aircraftId;
    const seq = ++loadSeq;
    const mesh = await createHistoricalModel(spec.modelKey, { inFlight: false });
    if (seq !== loadSeq) return;

    if (activeMesh) aircraftAnchor.remove(activeMesh);
    activeMesh = mesh;
    applyAircraftLivery(activeMesh, progression.getCustomization());
    aircraftAnchor.add(activeMesh);
    groundAircraftToSurface(activeMesh, STEEL_PAD_TOP_Y);
    attachNavLightsAndChocks(activeMesh);

    // Park a DIFFERENT aircraft from the fleet inside the back-left open hangar
    const wingmanKey = pickSecondaryModelKey(spec.modelKey);
    if (secondaryKey !== wingmanKey) {
      secondaryKey = wingmanKey;
      const sec = await createHistoricalModel(wingmanKey, { inFlight: false });
      if (seq !== loadSeq) return;
      if (secondaryMesh) secondaryAnchor.remove(secondaryMesh);
      secondaryMesh = sec;
      secondaryAnchor.add(secondaryMesh);
      groundAircraftToSurface(secondaryMesh, APRON_TOP_Y);
    }
  }

  function applyCustomization(cust) {
    if (activeMesh) {
      applyAircraftLivery(activeMesh, cust);
      groundAircraftToSurface(activeMesh, STEEL_PAD_TOP_Y);
    }
  }

  // --- 4. Back-Left Open Military Hangar Anchor & Warm Tungsten Interior Lighting ---
  const steelMat = psxMat(0x3a424b, tex.militaryProp, { roughness: 0.72, metalness: 0.35 });
  const ironMat = psxMat(0x343a40, tex.militaryProp, { roughness: 0.6, metalness: 0.48 });

  const openHangarAnchor = new THREE.Group();
  openHangarAnchor.position.copy(OPEN_HANGAR_POS);
  openHangarAnchor.rotation.y = OPEN_HANGAR_ROT_Y;
  root.add(openHangarAnchor);

  const hangarInteriorLight = new THREE.PointLight(0xffb45c, 28, 34, 1.3);
  hangarInteriorLight.position.set(0, 6.2, 0);
  openHangarAnchor.add(hangarInteriorLight);

  const hangarThresholdLight = new THREE.PointLight(0xffc97a, 16, 22, 1.4);
  hangarThresholdLight.position.set(-7.5, 5.2, 0);
  openHangarAnchor.add(hangarThresholdLight);

  // Two visible warm industrial pendant lamps hanging inside the open hangar bay
  const pendantBulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.84, 0.5).multiplyScalar(2.8),
    toneMapped: false,
  });
  for (const pz of [-4.0, 4.0]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.36, 8, 1, true), ironMat);
    shade.position.set(0.5, 6.65, pz);
    openHangarAnchor.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), pendantBulbMat);
    bulb.position.set(0.5, 6.45, pz);
    openHangarAnchor.add(bulb);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffc66e,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(0.5, 6.4, pz);
    halo.scale.set(2.4, 2.4, 1);
    openHangarAnchor.add(halo);
  }

  // --- 5. Right / Midground Tactical Zone (Radar Tent, RAF Tower, Rotating Beacon & Radar Array) ---
  const tentAnchor = new THREE.Group();
  tentAnchor.position.set(18.5, 0.2, -11.5);
  tentAnchor.rotation.y = -0.78;
  root.add(tentAnchor);

  const crtLight = new THREE.PointLight(COLORS.hex.phosphorGreen, 5.5, 16);
  crtLight.position.set(0, 2.2, 2.8);
  tentAnchor.add(crtLight);

  const warmLight = new THREE.PointLight(COLORS.hex.amberGold, 9.0, 22);
  warmLight.position.set(0, 3.8, 1.2);
  tentAnchor.add(warmLight);

  const liveRadarTex = new THREE.CanvasTexture(radarCanvas);
  liveRadarTex.colorSpace = THREE.SRGBColorSpace;
  liveRadarTex.minFilter = THREE.NearestFilter;
  liveRadarTex.magFilter = THREE.NearestFilter;
  liveRadarTex.generateMipmaps = false;

  const mapTableGroup = new THREE.Group();
  mapTableGroup.position.set(0, 0, 4.1);
  tentAnchor.add(mapTableGroup);

  const mapGlowSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.0),
    new THREE.MeshBasicMaterial({
      map: liveRadarTex,
      color: new THREE.Color(0.75, 1.45, 0.95),
      toneMapped: false,
    })
  );
  mapGlowSurface.rotation.x = -Math.PI / 2;
  mapGlowSurface.position.set(0, 1.38, 0);
  mapTableGroup.add(mapGlowSurface);

  const tentHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 7.2, 11.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  tentHitbox.position.set(0, 3.3, 1.0);
  tentAnchor.add(tentHitbox);

  const tentHoverRing = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 5.2, 24),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  tentHoverRing.rotation.x = -Math.PI / 2;
  tentHoverRing.position.set(0, 0.1, 0.8);
  tentAnchor.add(tentHoverRing);

  // Spinning Radar Array Pivot (populated with FlightGear #8828 MASS Radar)
  const dishPivot = new THREE.Group();
  dishPivot.position.set(24.2, 0.0, -18.5);
  root.add(dishPivot);

  const dishBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 6, 6),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 1.0, 0.55).multiplyScalar(2.4),
      toneMapped: false,
    })
  );
  dishBeacon.position.set(0, 12.6, 0);
  dishPivot.add(dishBeacon);

  // RAF Control Tower Anchor (right-midground beside tent & runway)
  const towerAnchor = new THREE.Group();
  towerAnchor.position.set(29.5, 0.08, -26.5);
  towerAnchor.rotation.y = -0.52;
  root.add(towerAnchor);

  const atcBeaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.16, 0.1).multiplyScalar(2.8),
    toneMapped: false,
  });
  const atcBeaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), atcBeaconMat);
  atcBeaconMesh.position.set(0, 12.1, 0);
  towerAnchor.add(atcBeaconMesh);

  const atcBeaconHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff2b1f,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  atcBeaconHalo.position.set(0, 12.1, 0);
  atcBeaconHalo.scale.set(3.2, 3.2, 1);
  towerAnchor.add(atcBeaconHalo);

  const atcBeaconLight = new THREE.PointLight(0xff3322, 6, 26);
  atcBeaconLight.position.set(0, 12.3, 0);
  towerAnchor.add(atcBeaconLight);

  // Rotating Dual-Beam Military Aviation Beacon mounted atop FlightGear #217 beacon head
  const beaconTowerGroup = new THREE.Group();
  beaconTowerGroup.position.set(35.0, 0.0, -24.5);
  root.add(beaconTowerGroup);
  const beaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 11.5, 6), steelMat);
  beaconMast.position.y = 5.75;
  beaconMast.castShadow = true;
  beaconTowerGroup.add(beaconMast);

  const beaconRotatePivot = new THREE.Group();
  beaconRotatePivot.position.y = 12.2;
  beaconTowerGroup.add(beaconRotatePivot);

  const beamGeo = new THREE.ConeGeometry(1.9, 24, 10, 1, true);
  beamGeo.translate(0, -12, 0);
  beamGeo.rotateX(Math.PI / 2);
  const greenBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0x45ff8b,
      map: beamTex,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beaconRotatePivot.add(greenBeam);
  const amberBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      map: beamTex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  amberBeam.rotation.y = Math.PI;
  beaconRotatePivot.add(amberBeam);

  // Animated Swaying Windsock
  const windsockAnchor = new THREE.Group();
  windsockAnchor.position.set(11.5, 0.15, -24.5);
  root.add(windsockAnchor);

  const windsockPivot = new THREE.Group();
  windsockPivot.position.set(0, 5.2, 0);
  windsockAnchor.add(windsockPivot);

  const sockSegments = [];
  const sockRed = psxMat(0xc83e2e, tex.tentCanvas, { roughness: 0.9 });
  const sockWhite = psxMat(0xe8dfd0, tex.tentCanvas, { roughness: 0.9 });
  let sockParent = windsockPivot;
  for (let i = 0; i < 4; i += 1) {
    const segGroup = new THREE.Group();
    segGroup.position.set(i === 0 ? 0.18 : 0.42, 0, 0);
    const r0 = 0.24 - i * 0.04;
    const r1 = 0.2 - i * 0.04;
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(r1, r0, 0.44, 8, 1, true),
      i % 2 === 0 ? sockRed : sockWhite
    );
    cone.rotation.z = -Math.PI / 2;
    cone.position.x = 0.22;
    segGroup.add(cone);
    sockParent.add(segGroup);
    sockSegments.push(segGroup);
    sockParent = segGroup;
  }

  // --- 6. Offshore Maritime Group (Destroyer USS Kidd DD-661 & Patrolling LCM-6 Boat) ---
  const destroyerGroup = new THREE.Group();
  destroyerGroup.position.set(42, SEA_LEVEL_Y, -172);
  destroyerGroup.rotation.y = -0.35;
  root.add(destroyerGroup);

  const destroyerWake = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 62),
    new THREE.MeshBasicMaterial({
      map: wakeTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  destroyerWake.rotation.x = -Math.PI / 2;
  destroyerWake.position.set(0, 0.18, 42);
  destroyerGroup.add(destroyerWake);

  const shipSmokePool = [];
  for (let i = 0; i < 10; i += 1) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softParticleTex,
        color: 0x3b4046,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    destroyerGroup.add(sp);
    shipSmokePool.push({ sprite: sp, age: (i / 10) * 4.5, life: 4.5, stack: i % 2 });
  }

  const patrolBoatGroup = new THREE.Group();
  patrolBoatGroup.position.set(-14, SEA_LEVEL_Y, -98);
  root.add(patrolBoatGroup);
  const boatWake = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 22),
    new THREE.MeshBasicMaterial({
      map: wakeTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  boatWake.rotation.x = -Math.PI / 2;
  boatWake.position.set(0, 0.16, 15);
  patrolBoatGroup.add(boatWake);
  let boatPhase = 0;

  // --- 7. Ambient Life State: 3-5 Plane V-Formation, Walking Ground Crew, Tank, Jeep, Flak 88 ---
  const crew = createLobbyCrew(root, APRON_TOP_Y);

  const patrolGroup = new THREE.Group();
  patrolGroup.visible = false;
  root.add(patrolGroup);
  const patrolPlanes = [];
  let patrolTimer = 1.6;
  let patrolActive = false;
  let patrolProgress = 0;
  let patrolFlybySfxPlayed = false;
  let patrolStart = new THREE.Vector3(-190, 18, -56);
  let patrolEnd = new THREE.Vector3(190, 19, -76);

  let tankGroup = null;
  let tankTurret = null;
  let tankX = -45;
  let tankDir = 1;

  let jeepGroup = null;
  let jeepWheels = [];
  let jeepX = 52;
  let jeepDir = -1;

  const flakSites = [
    { pos: new THREE.Vector3(-68, 4.4, -52), cooldown: 2.5, burstLeft: 0, subTimer: 0, light: null, flashTimer: 0 },
    { pos: new THREE.Vector3(62, 4.8, -50), cooldown: 5.5, burstLeft: 0, subTimer: 0, light: null, flashTimer: 0 },
  ];
  const flakTracers = [];
  const flakPuffs = [];
  const tracerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.62, 0.18).multiplyScalar(2.6),
    toneMapped: false,
  });
  const tracerGeo = new THREE.BoxGeometry(0.24, 2.8, 0.24);
  for (let i = 0; i < 12; i += 1) {
    const mesh = new THREE.Mesh(tracerGeo, tracerMat);
    mesh.visible = false;
    root.add(mesh);
    flakTracers.push({ mesh, active: false, vel: new THREE.Vector3(), targetY: 85 });
  }
  for (let i = 0; i < 16; i += 1) {
    const smoke = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.spriteFlak,
        color: 0x3b3d42,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    smoke.visible = false;
    root.add(smoke);
    const flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffaa44,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flash.visible = false;
    root.add(flash);
    flakPuffs.push({ smoke, flash, active: false, age: 0, life: 3.4 });
  }
  for (const site of flakSites) {
    const light = new THREE.PointLight(0xffd266, 0, 42);
    light.position.copy(site.pos).add(new THREE.Vector3(0, 3.2, 0));
    root.add(light);
    site.light = light;
  }

  // Subtle sunlit golden dust motes in Sunny weather
  const dustCount = 160;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    dustPos[i * 3] = (Math.random() - 0.5) * 48;
    dustPos[i * 3 + 1] = 0.6 + Math.random() * 14;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 48;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      map: softParticleTex,
      color: 0xffddb0,
      size: 0.28,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  root.add(dustPoints);

  const sc250TrolleyGroup = new THREE.Group();
  sc250TrolleyGroup.position.set(6.8, APRON_TOP_Y, -1.4);
  sc250TrolleyGroup.rotation.y = -0.45;
  root.add(sc250TrolleyGroup);

  // --- 8. Staged Asset Loading (Tier 1 hero/foreground first, Tier 2 distant/maritime lazy) ---
  async function populateLobbyDiorama() {
    // TIER 1: Hero & Immediate Airfield (renders crisp within <1s)
    const [
      chocks,
      fgOpenHangar,
      tentModel,
      fgRafTower,
      fgRadarArray,
      fgBeaconHead,
      fgTowTractor,
      fgGpuCart,
      windsockModel,
      sandbag,
      fuelDrum,
      supplyCrate,
      ammoCrate,
      bombCart,
      foldTable,
      fieldRadio,
      sc250Tpl,
      patrolTpl,
    ] = await Promise.all([
      loadLobbyAsset('wheel_chocks', { scale: 1.0 }),
      loadLobbyAsset('fg_open_hangar', { targetHeight: 7.6 }),
      loadLobbyAsset('command_tent', { targetHeight: 5.6 }),
      loadLobbyAsset('fg_raf_tower', { targetHeight: 8.6 }),
      loadLobbyAsset('fg_radar_array', { targetHeight: 11.4 }),
      loadLobbyAsset('fg_beacon_tower', { targetHeight: 1.65 }),
      loadLobbyAsset('fg_tow_tractor', { targetHeight: 1.75 }),
      loadLobbyAsset('fg_gpu_cart', { targetHeight: 1.45 }),
      loadLobbyAsset('windsock', { targetHeight: 5.6 }),
      loadLobbyAsset('sandbag_wall', { targetHeight: 1.15 }),
      loadLobbyAsset('fuel_drum', { targetHeight: 1.2 }),
      loadLobbyAsset('supply_crate', { targetHeight: 1.25 }),
      loadLobbyAsset('ammo_crate', { targetHeight: 0.9 }),
      loadLobbyAsset('bomb_cart', { targetHeight: 1.1 }),
      loadLobbyAsset('folding_table', { targetHeight: 1.28 }),
      loadLobbyAsset('field_radio', { targetHeight: 0.56 }),
      loadPropModel('sc250_bomb', 0.62),
      loadLobbyAsset('patrol_fighter', { targetHeight: 2.3 }),
    ]);

    wheelChockTemplate = chocks;
    if (activeMesh) attachNavLightsAndChocks(activeMesh);

    // Back-left open FlightGear military hangar housing the secondary aircraft (muted military steel grey)
    fgOpenHangar.traverse((ch) => {
      if (ch.isMesh && ch.material && ch.material.color) {
        ch.material = ch.material.clone();
        ch.material.color.multiplyScalar(0.62);
      }
    });
    openHangarAnchor.add(fgOpenHangar);

    // Command Tent + live green radar table + field radio
    tentAnchor.add(tentModel);
    mapTableGroup.add(foldTable);
    fieldRadio.position.set(-1.1, 1.32, 0.3);
    fieldRadio.rotation.y = 0.45;
    mapTableGroup.add(fieldRadio);

    // FlightGear RAF Control Tower, spinning Radar Array & Rotating Beacon Head
    towerAnchor.add(fgRafTower);
    dishPivot.add(fgRadarArray);
    fgBeaconHead.position.y = 11.4;
    beaconTowerGroup.add(fgBeaconHead);
    windsockAnchor.add(windsockModel);

    // Hangar threshold FlightGear ground equipment (tow tractor muted olive + GPU cart)
    fgTowTractor.traverse((ch) => {
      if (ch.isMesh && ch.material && ch.material.color) {
        const c = ch.material.color;
        if (c.r > 0.45 && c.g > 0.35 && c.b < 0.25) {
          ch.material = ch.material.clone();
          ch.material.color.setHex(0x4f5a46);
          ch.material.roughness = 0.88;
          ch.material.metalness = 0.14;
        }
      }
    });
    fgTowTractor.position.set(-15.5, APRON_TOP_Y, -9.8);
    fgTowTractor.rotation.y = 0.92;
    root.add(fgTowTractor);

    fgGpuCart.position.set(-14.0, APRON_TOP_Y, -16.8);
    fgGpuCart.rotation.y = 2.4;
    root.add(fgGpuCart);

    // Hero Apron Dressing (sandbags, fuel drums, supply/ammo crates, SC250 bomb trolleys)
    for (const [sx, sz, sr] of [
      [-10.8, -5.8, 0.42],
      [-12.6, -2.5, 1.15],
      [13.0, -7.8, -0.55],
    ]) {
      const sb = sandbag.clone(true);
      sb.position.set(sx, APRON_TOP_Y, sz);
      sb.rotation.y = sr;
      root.add(sb);
    }

    for (const [dx, dz] of [
      [11.2, -4.4],
      [12.3, -4.9],
      [11.8, -5.8],
      [-17.2, -23.0],
      [-18.3, -23.6],
      [-28.5, -13.0],
    ]) {
      const d = fuelDrum.clone(true);
      d.position.set(dx, APRON_TOP_Y, dz);
      root.add(d);
    }

    for (const [cx, cz, cr] of [
      [10.2, -3.2, 0.2],
      [13.4, -3.8, -0.35],
      [-27.5, -18.5, 0.7],
      [-19.5, -24.5, 0.25],
    ]) {
      const c = supplyCrate.clone(true);
      c.position.set(cx, APRON_TOP_Y, cz);
      c.rotation.y = cr;
      root.add(c);
    }
    ammoCrate.position.set(8.6, APRON_TOP_Y, -5.6);
    ammoCrate.rotation.y = 0.72;
    root.add(ammoCrate);

    // Bomb cart + 2 SC250 trolleys near hero plane
    bombCart.position.set(0, 0, -1.5);
    sc250TrolleyGroup.add(bombCart);

    const trolleyOliveMat = psxMat(0x556448, tex.militaryProp, { roughness: 0.85 });
    const tireMat = psxMat(0x25282c, null, { roughness: 0.95 });
    const bombColors = [0x4c5844, 0x8ea4b0];
    for (let b = 0; b < 2; b += 1) {
      const cart = new THREE.Group();
      cart.position.set(b * 0.45, 0, b * 1.45);
      cart.rotation.y = b * 0.16;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.72), trolleyOliveMat);
      frame.position.y = 0.24;
      frame.castShadow = true;
      cart.add(frame);
      for (const wx of [-0.62, 0.62]) {
        for (const wz of [-0.4, 0.4]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), tireMat);
          w.rotation.x = Math.PI / 2;
          w.position.set(wx, 0.16, wz);
          cart.add(w);
        }
      }
      const bomb = sc250Tpl.clone(true);
      bomb.traverse((ch) => {
        if (ch.isMesh && ch.material) {
          ch.material = ch.material.clone();
          ch.material.color.setHex(bombColors[b]);
          ch.castShadow = true;
        }
      });
      bomb.rotation.y = Math.PI / 2;
      bomb.position.set(0, 0.34, 0);
      cart.add(bomb);
      sc250TrolleyGroup.add(cart);
    }

    // Mechanic rolling tool cart & wooden step-ladder beside hero cockpit
    const woodMat = psxMat(0x6b4e34, tex.woodPlanks, { roughness: 0.9 });
    const redToolMat = psxMat(0x88352e, tex.militaryProp, { roughness: 0.72, metalness: 0.25 });
    const ladder = new THREE.Group();
    ladder.position.set(-5.4, STEEL_PAD_TOP_Y, 2.6);
    ladder.rotation.y = 0.85;
    for (const lx of [-0.32, 0.32]) {
      const rF = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.9, 0.07), woodMat);
      rF.position.set(lx, 0.92, 0.26);
      rF.rotation.x = -0.22;
      ladder.add(rF);
      const rB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.06), woodMat);
      rB.position.set(lx, 0.92, -0.26);
      rB.rotation.x = 0.22;
      ladder.add(rB);
    }
    for (let r = 0; r < 4; r += 1) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.18), woodMat);
      st.position.set(0, 0.38 + r * 0.42, 0.22 - r * 0.05);
      ladder.add(st);
    }
    root.add(ladder);

    const toolCart = new THREE.Group();
    toolCart.position.set(-6.8, STEEL_PAD_TOP_Y, -1.2);
    toolCart.rotation.y = 0.35;
    const tcBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.65), redToolMat);
    tcBody.position.y = 0.5;
    tcBody.castShadow = true;
    toolCart.add(tcBody);
    const tcBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.34), ironMat);
    tcBox.position.set(0.1, 0.98, 0);
    toolCart.add(tcBox);
    root.add(toolCart);

    // Warm Tungsten Gooseneck Work-Lamp Poles lighting the hero apron
    const lampBulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.82, 0.48).multiplyScalar(2.6),
      toneMapped: false,
    });
    for (const [wx, wz, rotY, addPool] of [
      [-9.6, -8.8, 0.65, true],
      [9.8, -8.8, -0.65, true],
      [-13.6, 5.6, 1.9, false],
    ]) {
      const pole = new THREE.Group();
      pole.position.set(wx, APRON_TOP_Y, wz);
      pole.rotation.y = rotY;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.8, 6), ironMat);
      shaft.position.y = 2.4;
      pole.add(shaft);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.1), ironMat);
      arm.position.set(0, 4.8, 0.48);
      pole.add(arm);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 8, 1, true), ironMat);
      hood.position.set(0, 4.68, 0.96);
      pole.add(hood);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), lampBulbMat);
      bulb.position.set(0, 4.56, 0.96);
      pole.add(bulb);
      if (addPool) {
        const poolLight = new THREE.PointLight(0xffb85c, 14, 22, 1.5);
        poolLight.position.set(0, 4.2, 1.1);
        pole.add(poolLight);
      }
      root.add(pole);
    }

    // 5-Slot Overhead WWII V-Formation (3, 4, or 5 planes activated per flyby)
    const vOffsets = [
      [0, 0, 0],
      [-10.5, 1.2, -9.0],
      [-10.5, 1.2, 9.0],
      [-21.0, 2.5, -18.0],
      [-21.0, 2.5, 18.0],
    ];
    for (const [ox, oy, oz] of vOffsets) {
      const p = patrolTpl.clone(true);
      p.position.set(ox, oy, oz);
      p.rotation.y = -Math.PI / 2;
      const trailGeo = new THREE.PlaneGeometry(18, 0.36);
      trailGeo.rotateX(-Math.PI / 2);
      const trailMat = new THREE.MeshBasicMaterial({
        color: 0xeef5fc,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (const side of [-4.2, 4.2]) {
        const tr = new THREE.Mesh(trailGeo, trailMat);
        tr.position.set(side, 0.0, 12.2);
        p.add(tr);
      }
      patrolGroup.add(p);
      patrolPlanes.push({ root: p, prop: p.getObjectByName('Propeller') });
    }

    // TIER 2: Lazy-loaded Background FlightGear Airbase Structures, Vehicles, Flak & Maritime Ships
    const [
      fgDestroyer,
      fgLcm6,
      fgCtypeHangar,
      fgAmmoBunker,
      fgGuardroom,
      fgCrashTender,
      fgFuelTanks,
      fgFence,
      fgPier,
      flakModel,
      tiger,
      jeep,
      cargoTruck,
    ] = await Promise.all([
      loadLobbyAsset('fg_destroyer_kidd', { targetHeight: 13.5 }),
      loadLobbyAsset('fg_patrol_lcm6', { targetHeight: 6.2 }),
      loadLobbyAsset('fg_ctype_hangar', { targetHeight: 11.2 }),
      loadLobbyAsset('fg_ammo_bunker', { targetHeight: 4.8 }),
      loadLobbyAsset('fg_guardroom', { targetHeight: 4.2 }),
      loadLobbyAsset('fg_crashtender', { targetHeight: 3.1 }),
      loadLobbyAsset('fg_fuel_tanks', { targetHeight: 4.4 }),
      loadLobbyAsset('fg_fence', { targetHeight: 2.3 }),
      loadLobbyAsset('fg_coastal_pier', { targetHeight: 4.2 }),
      loadLobbyAsset('flak88', { targetHeight: 4.5 }),
      loadLobbyAsset('tank_tiger', { targetHeight: 3.1 }),
      loadLobbyAsset('jeep_german', { targetHeight: 1.85 }),
      loadLobbyAsset('cargo_truck', { targetHeight: 2.85 }),
    ]);

    // Offshore coastal destroyer & smaller boat cleanly visible past northern headland
    if (patrolBoatGroup) patrolBoatGroup.position.set(-6, SEA_LEVEL_Y, -96);
    fgDestroyer.position.y = -0.8;
    destroyerGroup.add(fgDestroyer);

    fgLcm6.position.y = -0.35;
    patrolBoatGroup.add(fgLcm6);

    // Coastal jetty extending from eastern cliff cove into the bay
    fgPier.position.set(56, SEA_LEVEL_Y + 0.1, -76);
    fgPier.rotation.y = 0.25;
    root.add(fgPier);

    // Distant base depth structures (classic RAF C-Type hangar, ammo bunker, guardroom, fuel depot, fences)
    fgCtypeHangar.position.set(-64, 0.0, -14);
    fgCtypeHangar.rotation.y = 1.48;
    root.add(fgCtypeHangar);

    fgAmmoBunker.position.set(-48, -0.2, -45);
    fgAmmoBunker.rotation.y = 0.25;
    root.add(fgAmmoBunker);

    fgGuardroom.position.set(34, 0.0, 12);
    fgGuardroom.rotation.y = -0.9;
    root.add(fgGuardroom);

    fgFuelTanks.position.set(42, 0.0, -21);
    fgFuelTanks.rotation.y = 0.35;
    root.add(fgFuelTanks);

    // Repaint bright-yellow civilian crash tender to weathered 1940s military olive drab
    fgCrashTender.traverse((ch) => {
      if (ch.isMesh && ch.material && ch.material.color) {
        ch.material = ch.material.clone();
        const lum = 0.299 * ch.material.color.r + 0.587 * ch.material.color.g + 0.114 * ch.material.color.b;
        if (lum > 0.22) {
          ch.material.color.setHex(0x4c5644);
          ch.material.roughness = 0.88;
          ch.material.metalness = 0.14;
        }
      }
    });
    fgCrashTender.position.set(-12.5, APRON_TOP_Y, -26.5);
    fgCrashTender.rotation.y = 0.25;
    root.add(fgCrashTender);

    cargoTruck.position.set(-30, APRON_TOP_Y, -25.5);
    cargoTruck.rotation.y = 0.65;
    root.add(cargoTruck);

    // Military perimeter fences framing east & west flanks
    for (const [fx, fz, frot] of [
      [-40, 12, 0],
      [-40, -8, 0],
      [38, -2, 0],
      [38, -22, 0],
    ]) {
      const fn = fgFence.clone(true);
      fn.position.set(fx, 0, fz);
      fn.rotation.y = frot;
      root.add(fn);
    }

    // Coastal Flak 88 ridge batteries
    for (const site of flakSites) {
      const gun = flakModel.clone(true);
      gun.position.copy(site.pos);
      gun.rotation.y = 0.3;
      root.add(gun);
    }

    // Patrolling Tiger Tank & Field Jeep on Rear Perimeter Road
    tankGroup = tiger;
    tankGroup.position.set(tankX, 0.05, -51.2);
    tankGroup.rotation.y = -Math.PI / 2;
    tankTurret = tankGroup.getObjectByName('Turret');
    root.add(tankGroup);

    jeepGroup = jeep;
    jeepGroup.position.set(jeepX, 0.05, -47.6);
    jeepGroup.rotation.y = Math.PI / 2;
    jeepWheels = [
      jeepGroup.getObjectByName('Wheel_FL'),
      jeepGroup.getObjectByName('Wheel_FR'),
      jeepGroup.getObjectByName('Wheel_RL'),
      jeepGroup.getObjectByName('Wheel_RR'),
    ].filter(Boolean);
    root.add(jeepGroup);
  }

  function spawnFlakBurst(site) {
    const tracer = flakTracers.find((t) => !t.active);
    if (!tracer) return;
    tracer.active = true;
    tracer.mesh.visible = true;
    tracer.mesh.position.set(site.pos.x, site.pos.y + 3.2, site.pos.z);
    tracer.vel.set((Math.random() - 0.5) * 44, 115 + Math.random() * 25, -22 + (Math.random() - 0.5) * 36);
    tracer.targetY = 66 + Math.random() * 38;
    tracer.mesh.lookAt(tracer.mesh.position.clone().add(tracer.vel));
    tracer.mesh.rotateX(Math.PI / 2);
    site.light.intensity = 22;
    site.flashTimer = 0.11;
  }

  function spawnFlakPuff(pos) {
    const puff = flakPuffs.find((p) => !p.active);
    if (!puff) return;
    puff.active = true;
    puff.age = 0;
    puff.smoke.visible = true;
    puff.smoke.position.copy(pos);
    puff.smoke.scale.set(4.5, 4.5, 1);
    puff.smoke.material.opacity = 0.85;
    puff.flash.visible = true;
    puff.flash.position.copy(pos);
    puff.flash.scale.set(8.5, 8.5, 1);
    puff.flash.material.opacity = 0.95;
  }

  function setWeather(weather) {
    currentWeather = ['sunny', 'rainy', 'foggy', 'snowy'].includes(weather) ? weather : 'sunny';
    skyAndOcean.setAtmosphere('hangar', currentWeather);
    forest.setWeatherTint(currentWeather);
    dustPoints.visible = currentWeather === 'sunny';

    const lampBoost = currentWeather === 'rainy' ? 1.55 : currentWeather === 'foggy' ? 1.35 : currentWeather === 'snowy' ? 1.25 : 1.0;
    hangarInteriorLight.intensity = 28 * lampBoost;
    hangarThresholdLight.intensity = 16 * lampBoost;
    warmLight.intensity = (isTentHovered ? 12 : 9) * lampBoost;

    if (currentWeather === 'rainy') {
      apronMat.color.setHex(0x4b535c);
      apronMat.roughness = 0.08;
      apronMat.metalness = 0.44;
      apronMat.envMapIntensity = 2.8;
      steelPadMat.color.setHex(0x282f37);
      steelPadMat.roughness = 0.06;
      steelPadMat.metalness = 0.62;
      steelPadMat.envMapIntensity = 3.0;
      runwayMat.color.setHex(0x2c3239);
      runwayMat.roughness = 0.1;
      runwayMat.metalness = 0.36;
      runwayMat.envMapIntensity = 2.6;
      headland.headlandMat.color.setHex(0x707870);
      islands.islandMat.color.setHex(0x354035);
    } else if (currentWeather === 'foggy') {
      apronMat.color.setHex(0x7e858c);
      apronMat.roughness = 0.84;
      apronMat.metalness = 0.06;
      apronMat.envMapIntensity = 0.85;
      steelPadMat.color.setHex(0x464e56);
      steelPadMat.roughness = 0.72;
      steelPadMat.metalness = 0.2;
      steelPadMat.envMapIntensity = 0.9;
      runwayMat.color.setHex(0x4e545b);
      runwayMat.roughness = 0.86;
      runwayMat.metalness = 0.06;
      runwayMat.envMapIntensity = 0.85;
      headland.headlandMat.color.setHex(0x889088);
      islands.islandMat.color.setHex(0x525d56);
    } else if (currentWeather === 'snowy') {
      apronMat.color.setHex(0xc4d0dc);
      apronMat.roughness = 0.56;
      apronMat.metalness = 0.06;
      apronMat.envMapIntensity = 1.25;
      steelPadMat.color.setHex(0x748290);
      steelPadMat.roughness = 0.52;
      steelPadMat.metalness = 0.18;
      steelPadMat.envMapIntensity = 1.25;
      runwayMat.color.setHex(0x909ba6);
      runwayMat.roughness = 0.6;
      runwayMat.metalness = 0.06;
      runwayMat.envMapIntensity = 1.2;
      headland.headlandMat.color.setHex(0xdce6f0);
      islands.islandMat.color.setHex(0xb4c4d4);
    } else {
      apronMat.color.setHex(0x90959a);
      apronMat.roughness = 0.9;
      apronMat.metalness = 0.04;
      apronMat.envMapIntensity = 1.0;
      steelPadMat.color.setHex(0x4c545c);
      steelPadMat.roughness = 0.78;
      steelPadMat.metalness = 0.22;
      steelPadMat.envMapIntensity = 1.0;
      runwayMat.color.setHex(0x52575e);
      runwayMat.roughness = 0.9;
      runwayMat.metalness = 0.05;
      runwayMat.envMapIntensity = 1.0;
      headland.headlandMat.color.setHex(0xffffff);
      islands.islandMat.color.setHex(0x52614d);
    }
  }

  let isTentHovered = false;

  function setTentHover(hovered) {
    isTentHovered = hovered;
    tentHoverRing.material.opacity = hovered ? 0.85 : 0.24;
    crtLight.intensity = hovered ? 8.5 : 5.5;
    warmLight.intensity = hovered ? 12.0 : 9.0;
  }

  function setVisible(visible) {
    root.visible = visible;
  }

  function getTentWorldPosition(target = new THREE.Vector3()) {
    return tentAnchor.getWorldPosition(target).add(new THREE.Vector3(0, 5.2, 0));
  }

  function getTentFocusPose() {
    const worldCenter = mapTableGroup.getWorldPosition(new THREE.Vector3());
    return {
      camPos: new THREE.Vector3(worldCenter.x - 5.6, 4.6, worldCenter.z + 5.8),
      lookAt: new THREE.Vector3(worldCenter.x, 1.5, worldCenter.z),
    };
  }

  function update(dt, elapsed, sweepMult = 1) {
    dishPivot.rotation.y += dt * 1.1 * sweepMult;
    beaconRotatePivot.rotation.y += dt * 1.25;

    if (!root.visible) return;

    liveRadarTex.needsUpdate = true;

    const pulse = 1 + Math.sin(elapsed * (isTentHovered ? 6 : 2.4)) * 0.04;
    tentHoverRing.scale.setScalar(pulse);

    // Hero aircraft idle propeller spin + exhaust wisps
    if (activeMesh) {
      if (activeMesh.userData.propeller) activeMesh.userData.propeller.rotation.z += dt * 7.2;
      if (activeMesh.userData.propellerRear) activeMesh.userData.propellerRear.rotation.z -= dt * 7.2;
    }

    for (const p of exhaustPool) {
      p.age += dt;
      if (p.age >= p.life) p.age = 0;
      const t = p.age / p.life;
      p.sprite.position.set(
        p.side * (0.48 + t * 0.35),
        heroEngineNoseY + t * 1.25 + Math.sin(elapsed * 4 + p.side) * 0.06,
        heroEngineNoseZ + 0.8 + t * 2.8
      );
      const s = 0.28 + t * 0.65;
      p.sprite.scale.set(s, s, 1);
      p.sprite.material.opacity = Math.sin(t * Math.PI) * 0.16;
    }

    // Blinking Red ATC Beacon
    const beaconOn = (elapsed % 1.4) / 1.4 < 0.32;
    atcBeaconMesh.visible = beaconOn;
    atcBeaconHalo.visible = beaconOn;
    atcBeaconLight.intensity = beaconOn ? 7.5 : 0;

    // Animated Swaying Windsock
    const windSpeed = currentWeather === 'rainy' ? 4.8 : currentWeather === 'snowy' ? 4.0 : 2.2;
    const droop = currentWeather === 'sunny' ? -0.18 : -0.05;
    windsockPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.16;
    for (let i = 0; i < sockSegments.length; i += 1) {
      sockSegments[i].rotation.z = droop * 0.28 + Math.sin(elapsed * windSpeed - i * 0.85) * 0.08;
      sockSegments[i].rotation.y = Math.cos(elapsed * windSpeed * 0.8 - i * 0.7) * 0.11;
    }

    // Offshore Destroyer bobbing + funnel smoke & LCM-6 coastal patrol
    const chop = currentWeather === 'rainy' ? 2.1 : currentWeather === 'foggy' ? 0.6 : 1.0;
    destroyerGroup.position.y = SEA_LEVEL_Y + Math.sin(elapsed * 0.85) * 0.22 * chop;
    destroyerGroup.rotation.z = Math.sin(elapsed * 0.72) * 0.018 * chop;
    destroyerGroup.rotation.x = Math.cos(elapsed * 0.54) * 0.008 * chop;
    for (const sp of shipSmokePool) {
      sp.age += dt;
      if (sp.age >= sp.life) sp.age = 0;
      const t = sp.age / sp.life;
      const stackZ = sp.stack === 0 ? -12 : 10;
      sp.sprite.position.set(t * 14 + Math.sin(elapsed + sp.stack) * 1.2, 16.2 + t * 9.5, stackZ + t * 6);
      const s = 2.6 + t * 6.8;
      sp.sprite.scale.set(s, s, 1);
      sp.sprite.material.opacity = Math.sin(t * Math.PI) * 0.26;
    }

    boatPhase += dt * 0.08;
    const bx = 4 + Math.sin(boatPhase) * 34;
    const bz = -96 + Math.cos(boatPhase * 2) * 8;
    const vx = Math.cos(boatPhase) * 34 * 0.08;
    const vz = -Math.sin(boatPhase * 2) * 16 * 0.08;
    patrolBoatGroup.position.set(bx, SEA_LEVEL_Y + Math.sin(elapsed * 1.45) * 0.14 * chop, bz);
    patrolBoatGroup.rotation.y = Math.atan2(-vx, -vz);
    patrolBoatGroup.rotation.z = Math.sin(elapsed * 1.65) * 0.03 * chop;

    // Walking ground crew & hangar mechanics
    crew.update(dt, elapsed);

    // 3-to-5 Plane Overhead WWII V-Formation Flybys (every 15-25s)
    if (!patrolActive) {
      patrolTimer -= dt;
      if (patrolTimer <= 0 && patrolPlanes.length >= 3) {
        patrolActive = true;
        patrolProgress = 0;
        patrolFlybySfxPlayed = false;
        const activeCount = 3 + Math.floor(Math.random() * 3); // 3, 4, or 5 aircraft
        for (let i = 0; i < patrolPlanes.length; i += 1) {
          patrolPlanes[i].root.visible = i < activeCount;
        }
        const ltr = Math.random() > 0.35;
        const alt = 16 + Math.random() * 5;
        patrolStart.set(ltr ? -195 : 195, alt, -56 + (Math.random() - 0.5) * 18);
        patrolEnd.set(ltr ? 195 : -195, alt + 1.5, -74 + (Math.random() - 0.5) * 18);
        patrolGroup.position.copy(patrolStart);
        patrolGroup.lookAt(patrolEnd);
        patrolGroup.rotateY(Math.PI);
        patrolGroup.visible = true;
        patrolTimer = 15 + Math.random() * 10;
      }
    } else {
      patrolProgress += dt / 9.0;
      patrolGroup.position.lerpVectors(patrolStart, patrolEnd, patrolProgress);
      patrolGroup.position.y += Math.sin(patrolProgress * Math.PI) * 3.0;
      for (const pp of patrolPlanes) {
        if (!pp.root.visible) continue;
        if (pp.prop) pp.prop.rotation.z += dt * 34;
        pp.root.rotation.z = Math.sin(elapsed * 1.15) * 0.08;
      }
      if (!patrolFlybySfxPlayed && patrolProgress > 0.35) {
        patrolFlybySfxPlayed = true;
        sound?.playFormationFlyby?.();
      }
      if (patrolProgress >= 1) {
        patrolActive = false;
        patrolGroup.visible = false;
      }
    }

    // Perimeter Tiger Tank & Jeep Traffic
    if (tankGroup) {
      tankX += tankDir * dt * 4.2;
      if (tankX > 76) { tankX = 76; tankDir = -1; }
      else if (tankX < -76) { tankX = -76; tankDir = 1; }
      tankGroup.position.x = tankX;
      tankGroup.rotation.y = tankDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (tankTurret) tankTurret.rotation.y = Math.sin(elapsed * 0.55) * 0.38;
    }

    if (jeepGroup) {
      jeepX += jeepDir * dt * 9.2;
      if (jeepX > 82) { jeepX = 82; jeepDir = -1; }
      else if (jeepX < -82) { jeepX = -82; jeepDir = 1; }
      jeepGroup.position.x = jeepX;
      jeepGroup.rotation.y = jeepDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const w of jeepWheels) w.rotation.x -= dt * 9.2;
    }

    // Distant Ridge Flak 88 AA Bursts
    for (const site of flakSites) {
      if (site.flashTimer > 0) {
        site.flashTimer -= dt;
        if (site.flashTimer <= 0 && site.light) site.light.intensity = 0;
      }
      if (site.burstLeft > 0) {
        site.subTimer -= dt;
        if (site.subTimer <= 0) {
          spawnFlakBurst(site);
          site.burstLeft -= 1;
          site.subTimer = 0.24 + Math.random() * 0.14;
        }
      } else {
        site.cooldown -= dt;
        if (site.cooldown <= 0) {
          site.burstLeft = 2 + Math.floor(Math.random() * 2);
          site.subTimer = 0;
          site.cooldown = 4.5 + Math.random() * 3.5;
        }
      }
    }
    for (const tr of flakTracers) {
      if (!tr.active) continue;
      tr.mesh.position.addScaledVector(tr.vel, dt);
      if (tr.mesh.position.y >= tr.targetY) {
        tr.active = false;
        tr.mesh.visible = false;
        spawnFlakPuff(tr.mesh.position);
      }
    }
    for (const pf of flakPuffs) {
      if (!pf.active) continue;
      pf.age += dt;
      if (pf.age >= pf.life) {
        pf.active = false;
        pf.smoke.visible = false;
        pf.flash.visible = false;
        continue;
      }
      const k = pf.age / pf.life;
      pf.smoke.scale.setScalar(4.5 + k * 7.5);
      pf.smoke.material.opacity = (1 - k) * 0.8;
      pf.smoke.position.y += dt * 1.4;
      if (pf.age < 0.22) {
        const fk = pf.age / 0.22;
        pf.flash.scale.setScalar(9 * (1 - fk * 0.4));
        pf.flash.material.opacity = 1 - fk;
      } else {
        pf.flash.visible = false;
      }
    }

    // Golden Hour Dust Motes
    if (dustPoints.visible) {
      const arr = dustGeo.attributes.position.array;
      for (let i = 0; i < dustCount; i += 1) {
        arr[i * 3] += dt * 0.45;
        arr[i * 3 + 1] += Math.sin(elapsed + i) * dt * 0.12;
        if (arr[i * 3] > 24) arr[i * 3] = -24;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
  }

  populateLobbyDiorama();
  setWeather('sunny');
  scene.add(root);

  return {
    root,
    tentHitbox,
    setAircraft,
    applyCustomization,
    setWeather,
    getWeather: () => currentWeather,
    setTentHover,
    setVisible,
    getTentWorldPosition,
    getTentFocusPose,
    update,
  };
}
