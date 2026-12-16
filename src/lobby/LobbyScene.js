// Living War Thunder-inspired 1940s Coastal/Alpine Airfield Lobby Diorama.
// Layers:
// - Foreground Hero Apron: Concrete + steel pad, hero aircraft with slow idle prop spin,
//   exhaust heat puffs, wingtip nav lights, wheel chocks, sandbags, bomb carts, fuel drums & crates.
// - Midground Structures: Open corrugated hangar bay, clickable Command Radar Tent with glowing green
//   live radar map table & rotating radar dish, ATC control tower with blinking red beacon.
// - Background Horizon: Lit active runway, swaying windsock, coastal bay with distant islands & ridges.
// - Action Loops: Patrol fighter flybys (15-20s), perimeter Tiger tank & field car traffic,
//   2 distant ridge Flak 88 AA batteries firing bursts every 4-7s, and live SUNNY/RAINY/SNOWY weather!

import * as THREE from 'three';
import { AIRCRAFT_CATALOG, COLORS } from '../config.js';
import { createHistoricalModel, loadPropModel } from '../core/assets.js';
import { progression } from '../core/progression.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import {
  applyAircraftLivery,
  computeLocalBounds,
  loadLobbyAsset,
} from './LobbyAssets.js';

function psxMat(color, map = null, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    vertexColors: opts.vertexColors ?? false,
    roughness: opts.roughness ?? 0.9,
    metalness: opts.metalness ?? 0.08,
    flatShading: false,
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

const APRON_TOP_Y = 0.26;
const STEEL_PAD_TOP_Y = 0.28;

function groundAircraftToSurface(aircraftMesh, surfaceTopY) {
  if (!aircraftMesh) return;
  aircraftMesh.position.y = 0;
  aircraftMesh.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  aircraftMesh.traverse((obj) => {
    if (!obj.isMesh || !obj.visible || !obj.geometry) return;
    if (obj.parent?.name === '_lobbyMarkings') return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
    box.union(tmpBox);
  });
  if (!box.isEmpty() && Number.isFinite(box.min.y)) {
    aircraftMesh.position.y += surfaceTopY - box.min.y;
    aircraftMesh.updateMatrixWorld(true);
  }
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

function buildCoastalRidgeRing(tex) {
  const radialSegs = 144;
  const ringSegs = 14;
  const innerR = 175;
  const outerR = 390;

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

      // Leave an open northern coastal sea mouth around z < 0 (-Math.PI/2)
      const seaGap = Math.max(0, -Math.sin(ang));
      const bayOpening = THREE.MathUtils.smoothstep(seaGap, 0.55, 0.96);

      const ridgeNoise =
        Math.abs(Math.sin(ang * 5.0 + 0.6)) * 22 +
        Math.abs(Math.cos(ang * 11.0 - 1.1)) * 12 +
        Math.sin(ang * 19.0 + rt * 5.0) * 6 +
        8;

      const y = (-0.4 + envelope * ridgeNoise * (0.45 + rt * 0.65)) * (1 - bayOpening * 0.85);
      positions.push(x, y, z);
      uvs.push((s / radialSegs) * 24, rt * 4);

      const c = new THREE.Color();
      if (y < 7) c.setHex(0x4d613e);
      else if (y < 18) c.setHex(0x63696d);
      else if (y < 27) c.setHex(0x9ca4ad);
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
    { x: -95, z: -235, rx: 38, h: 19 },
    { x: 25, z: -285, rx: 52, h: 24 },
    { x: 145, z: -225, rx: 42, h: 17 },
  ];
  for (const s of specs) {
    const geo = new THREE.ConeGeometry(s.rx, s.h, 9);
    const mesh = new THREE.Mesh(geo, islandMat);
    mesh.scale.set(1.3, 1, 0.72);
    mesh.position.set(s.x, s.h * 0.36 - 2, s.z);
    group.add(mesh);
  }
  return { group, islandMat };
}

export function createLobbyScene(scene, { skyAndOcean, psxPipeline, radarCanvas }) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  const tex = getPsxTextures();
  const glowTex = makeGlowSpriteTexture();
  const softParticleTex = makeSoftParticleTexture();

  let currentWeather = 'sunny';

  // --- 1. Coastal Airfield Plateau, Water Bay & Horizon Ridges ---
  const valleyGeo = new THREE.CircleGeometry(195, 48);
  valleyGeo.rotateX(-Math.PI / 2);
  const valleyMat = psxMat(0x526741, makeScaledTex(tex.terrainDetail, 18, 18), {
    roughness: 0.95,
    snap: false,
  });
  const valleyFloor = new THREE.Mesh(valleyGeo, valleyMat);
  valleyFloor.position.set(0, -0.1, 20);
  valleyFloor.receiveShadow = true;
  root.add(valleyFloor);

  // Coastal water bay visible beyond the active northern runway & islands
  const seaMat = psxMat(0x1b4566, makeScaledTex(tex.terrainDetail, 24, 24), {
    roughness: 0.28,
    metalness: 0.22,
    snap: false,
  });
  const coastalBay = new THREE.Mesh(new THREE.PlaneGeometry(920, 420), seaMat);
  coastalBay.rotation.x = -Math.PI / 2;
  coastalBay.position.set(0, -0.45, -265);
  coastalBay.receiveShadow = true;
  root.add(coastalBay);

  const ridge = buildCoastalRidgeRing(tex);
  root.add(ridge.mesh);
  const islands = buildDistantIslands(tex);
  root.add(islands.group);

  // Raised gravel ridge pads for the two distant Flak 88 positions
  const ridgePadMat = psxMat(0x4b5342, makeScaledTex(tex.terrainDetail, 4, 4), { roughness: 0.95 });
  for (const [fx, fy, fz] of [
    [-56, 7.2, -112],
    [44, 8.2, -120],
  ]) {
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(7, 13, fy + 1.5, 7), ridgePadMat);
    mound.position.set(fx, (fy - 1.5) * 0.5, fz);
    root.add(mound);
  }

  // --- 2. Foreground Hero Concrete + Weathered Steel Apron, Runway & Perimeter Road ---
  const apronMat = psxMat(0x7d8287, makeScaledTex(tex.concreteApron, 10, 10), {
    roughness: 0.92,
    metalness: 0.04,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(74, 0.36, 62), apronMat);
  apron.position.set(0, 0.08, -2); // top strictly at APRON_TOP_Y = 0.26
  apron.receiveShadow = true;
  root.add(apron);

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

  // Engine oil-stain decal under hero plane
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

  const jointMat = psxMat(0x4b5057, null, {
    roughness: 0.95,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (let i = -30; i <= 30; i += 10) {
    const jx = new THREE.Mesh(new THREE.BoxGeometry(72, 0.02, 0.14), jointMat);
    jx.position.set(0, APRON_TOP_Y + 0.004, i - 2);
    root.add(jx);
    const jz = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 60), jointMat);
    jz.position.set(i, APRON_TOP_Y + 0.004, -2);
    root.add(jz);
  }

  // Active Tarmac / Dirt Runway stretching into horizon + glowing edge lights
  const runwayMat = psxMat(0x4c5157, makeScaledTex(tex.concreteApron, 20, 3), {
    roughness: 0.92,
    metalness: 0.05,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const mainRunway = new THREE.Mesh(new THREE.BoxGeometry(290, 0.28, 18), runwayMat);
  mainRunway.position.set(0, 0.12, -36);
  mainRunway.receiveShadow = true;
  root.add(mainRunway);

  const yellowLineMat = psxMat(0xd4a94c, null, {
    roughness: 0.9,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(270, 0.03, 0.26), yellowLineMat);
  centerLine.position.set(0, 0.275, -36);
  root.add(centerLine);

  // Rear perimeter dirt road for Tank & Jeep traffic (z = -50)
  const perimeterRoadMat = psxMat(0x635947, makeScaledTex(tex.terrainDetail, 18, 2), {
    roughness: 0.95,
    snap: false,
  });
  const perimeterRoad = new THREE.Mesh(new THREE.BoxGeometry(240, 0.18, 10.5), perimeterRoadMat);
  perimeterRoad.position.set(0, 0.06, -50);
  perimeterRoad.receiveShadow = true;
  root.add(perimeterRoad);

  // Glowing Runway Edge Lights (HDR emissive for selective bloom)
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
  for (let x = -112; x <= 112; x += 16) {
    for (const sideZ of [-26.8, -45.2]) {
      const bulb = new THREE.Mesh(edgeBulbGeo, edgeBulbMat);
      bulb.position.set(x, 0.28, sideZ);
      root.add(bulb);
      const sp = new THREE.Sprite(edgeGlowMat);
      sp.position.set(x, 0.34, sideZ);
      sp.scale.set(1.4, 1.4, 1);
      root.add(sp);
    }
  }

  // --- 3. Hero Aircraft Anchor, Wingtip Nav Lights, Wheel Chocks & Idle Heat Haze ---
  const aircraftAnchor = new THREE.Group();
  aircraftAnchor.position.set(0, 0, 0);
  aircraftAnchor.rotation.y = 0.56;
  root.add(aircraftAnchor);

  const navGlowGroup = new THREE.Group();
  aircraftAnchor.add(navGlowGroup);
  const chocksGroup = new THREE.Group();
  aircraftAnchor.add(chocksGroup);

  const secondaryAnchor = new THREE.Group();
  secondaryAnchor.position.set(22.0, 0, -21.0);
  secondaryAnchor.rotation.y = -0.82;
  root.add(secondaryAnchor);

  const parkedStukaAnchor = new THREE.Group();
  parkedStukaAnchor.position.set(-24.0, 0, -20.5);
  parkedStukaAnchor.rotation.y = 0.65;
  root.add(parkedStukaAnchor);

  let activeAircraftId = null;
  let activeMesh = null;
  let secondaryMesh = null;
  let secondaryKey = null;
  let parkedStukaMesh = null;
  let loadSeq = 0;

  // Engine exhaust heat/smoke haze pool at hero aircraft nose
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

    // Wingtip Navigation Lights (Port Red, Starboard Green) + Tail Beacon
    const wingY = box.min.y + size.y * 0.45;
    const tipZ = center.z - size.z * 0.04;
    const portPos = new THREE.Vector3(box.min.x + 0.18, wingY, tipZ);
    const starPos = new THREE.Vector3(box.max.x - 0.18, wingY, tipZ);
    const tailPos = new THREE.Vector3(center.x, box.min.y + size.y * 0.72, box.max.z - 0.15);

    const lightsSpec = [
      { pos: portPos, hdr: new THREE.Color(1.0, 0.16, 0.12).multiplyScalar(2.4), spriteCol: 0xff3b2f, s: 0.56 },
      { pos: starPos, hdr: new THREE.Color(0.16, 1.0, 0.42).multiplyScalar(2.4), spriteCol: 0x35ff7a, s: 0.56 },
      { pos: tailPos, hdr: new THREE.Color(1.0, 0.88, 0.65).multiplyScalar(1.8), spriteCol: 0xffe4ad, s: 0.42 },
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

    // Place wheel chocks flush on STEEL_PAD_TOP_Y snugged against main gear track
    if (wheelChockTemplate) {
      let trackX = Math.max(1.05, size.x * 0.13);
      let gearZ = center.z - size.z * 0.14;
      const gNode = mesh.userData?.gear;
      if (gNode && gNode.visible) {
        mesh.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(aircraftAnchor.matrixWorld).invert();
        const gb = new THREE.Box3();
        const tb = new THREE.Box3();
        gNode.traverse((c) => {
          if (!c.isMesh || !c.geometry) return;
          if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
          tb.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld).applyMatrix4(inv);
          gb.union(tb);
        });
        if (!gb.isEmpty()) {
          trackX = Math.max(0.95, (gb.max.x - gb.min.x) * 0.44);
          gearZ = gb.min.z + (gb.max.z - gb.min.z) * 0.18;
        }
      }
      for (const side of [-1, 1]) {
        const ch = wheelChockTemplate.clone(true);
        ch.position.set(side * trackX, STEEL_PAD_TOP_Y, gearZ - 0.34);
        ch.rotation.y = Math.PI / 2;
        chocksGroup.add(ch);
      }
    }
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

    const wingmanKey = spec.modelKey === 'bf109_g14' ? 'fw190_a8' : 'bf109_g14';
    if (secondaryKey !== wingmanKey) {
      secondaryKey = wingmanKey;
      const sec = await createHistoricalModel(wingmanKey, { inFlight: false });
      if (seq !== loadSeq) return;
      if (secondaryMesh) secondaryAnchor.remove(secondaryMesh);
      secondaryMesh = sec;
      secondaryAnchor.add(secondaryMesh);
      groundAircraftToSurface(secondaryMesh, APRON_TOP_Y);
    }

    if (!parkedStukaMesh) {
      const staticKey = spec.modelKey === 'ju87_stuka' ? 'fw190_a8' : 'ju87_stuka';
      const st = await createHistoricalModel(staticKey, { inFlight: false });
      if (seq !== loadSeq) return;
      parkedStukaMesh = st;
      parkedStukaAnchor.add(parkedStukaMesh);
      groundAircraftToSurface(parkedStukaMesh, APRON_TOP_Y);
    }
  }

  function applyCustomization(cust) {
    if (activeMesh) {
      applyAircraftLivery(activeMesh, cust);
      groundAircraftToSurface(activeMesh, STEEL_PAD_TOP_Y);
    }
  }

  // --- 4. Signature Red-White Blast Deflector + Corrugated Steel Hangar ---
  const redMat = psxMat(0x943b38, tex.baffleStripe, { roughness: 0.86 });
  const whiteMat = psxMat(0xdcd5c8, tex.baffleStripe, { roughness: 0.86 });
  const steelMat = psxMat(0x3a424b, tex.militaryProp, { roughness: 0.72, metalness: 0.35 });

  const baffleGroup = new THREE.Group();
  baffleGroup.position.set(-4.2, 0.18, -13.2);
  baffleGroup.rotation.y = 0.24;
  for (let i = 0; i < 16; i += 1) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 3.8, 0.22),
      i % 2 === 0 ? whiteMat : redMat
    );
    panel.position.set((i - 7.5) * 1.46, 1.65, 0);
    panel.rotation.x = -0.34;
    panel.castShadow = true;
    baffleGroup.add(panel);
    if (i % 2 === 0) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), steelMat);
      strut.position.set((i - 7.5) * 1.46, 1.4, -0.92);
      strut.rotation.x = 0.36;
      baffleGroup.add(strut);
    }
  }
  root.add(baffleGroup);

  // Open Corrugated Hangar Structure on Left Midground
  const hangarBayGroup = new THREE.Group();
  hangarBayGroup.position.set(-32, 0.1, -22);
  hangarBayGroup.rotation.y = Math.PI / 2 - 0.18;
  root.add(hangarBayGroup);

  const hangarBayLight = new THREE.PointLight(0xffb45c, 18, 34, 1.4);
  hangarBayLight.position.set(-30, 5.2, -22);
  root.add(hangarBayLight);

  // --- 5. Clickable Command Radar Tent + Glowing Green Radar Map Table + Rotating Dish ---
  const tentAnchor = new THREE.Group();
  tentAnchor.position.set(18.5, 0.2, -11.5);
  tentAnchor.rotation.y = -0.78;
  root.add(tentAnchor);

  const crtLight = new THREE.PointLight(COLORS.hex.phosphorGreen, 5.2, 16);
  crtLight.position.set(0, 2.2, 2.8);
  tentAnchor.add(crtLight);

  const warmLight = new THREE.PointLight(COLORS.hex.amberGold, 8.5, 22);
  warmLight.position.set(0, 3.8, 1.2);
  tentAnchor.add(warmLight);

  // Glowing green tactical radar map table perched at the Command Tent entrance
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

  // Rotating Radar Dish on Steel Mast beside Tent
  const dishTowerBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.65, 8.0, 4),
    steelMat
  );
  dishTowerBase.position.set(23.5, 4.0, -16.5);
  dishTowerBase.castShadow = true;
  root.add(dishTowerBase);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(23.5, 8.1, -16.5);
  root.add(dishPivot);

  const dishBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 6, 6),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 1.0, 0.55).multiplyScalar(2.4),
      toneMapped: false,
    })
  );
  dishBeacon.position.set(0, 3.9, 0);
  dishPivot.add(dishBeacon);

  // --- 6. Control Tower with Blinking Red Aviation Beacon ---
  const towerAnchor = new THREE.Group();
  towerAnchor.position.set(-26, 0.1, -44);
  towerAnchor.rotation.y = 0.35;
  root.add(towerAnchor);

  const atcBeaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.14, 0.1).multiplyScalar(2.8),
    toneMapped: false,
  });
  const atcBeaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), atcBeaconMat);
  atcBeaconMesh.position.set(0, 14.3, 0);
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
  atcBeaconHalo.position.set(0, 14.3, 0);
  atcBeaconHalo.scale.set(3.2, 3.2, 1);
  towerAnchor.add(atcBeaconHalo);

  const atcBeaconLight = new THREE.PointLight(0xff3322, 6, 26);
  atcBeaconLight.position.set(0, 14.5, 0);
  towerAnchor.add(atcBeaconLight);

  // --- 7. Animated Swaying Windsock ---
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

  // --- 8. Background Action Loops State (Patrol Flyby, Ground Traffic, Flak 88 AA) ---
  const patrolGroup = new THREE.Group();
  patrolGroup.visible = false;
  root.add(patrolGroup);
  const patrolPlanes = [];
  let patrolTimer = 4.2;
  let patrolActive = false;
  let patrolX = -180;

  let tankGroup = null;
  let tankTurret = null;
  let tankX = -45;
  let tankDir = 1;

  let jeepGroup = null;
  let jeepWheels = [];
  let jeepX = 52;
  let jeepDir = -1;

  const flakSites = [
    { pos: new THREE.Vector3(-56, 7.2, -112), cooldown: 2.2, burstLeft: 0, subTimer: 0, flash: null },
    { pos: new THREE.Vector3(44, 8.2, -120), cooldown: 5.0, burstLeft: 0, subTimer: 0, flash: null },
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
    flakTracers.push({
      mesh,
      active: false,
      vel: new THREE.Vector3(),
      targetY: 85,
    });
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
    site.flashTimer = 0;
  }

  // --- 9. Weather Particles (Dust Motes / Rain Streaks / Drifting Snow) ---
  const dustCount = 180;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    dustPos[i * 3] = (Math.random() - 0.5) * 46;
    dustPos[i * 3 + 1] = 0.6 + Math.random() * 14;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 46;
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
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  root.add(dustPoints);

  const rainCount = 520;
  const rainPos = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i += 1) {
    const x = (Math.random() - 0.5) * 75;
    const y = Math.random() * 26;
    const z = (Math.random() - 0.5) * 75;
    rainPos[i * 6] = x;
    rainPos[i * 6 + 1] = y;
    rainPos[i * 6 + 2] = z;
    rainPos[i * 6 + 3] = x - 0.28;
    rainPos[i * 6 + 4] = y - 1.35;
    rainPos[i * 6 + 5] = z + 0.16;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainLines = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: 0xb8cde0, transparent: true, opacity: 0.52 })
  );
  rainLines.visible = false;
  root.add(rainLines);

  const snowCount = 440;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i += 1) {
    snowPos[i * 3] = (Math.random() - 0.5) * 75;
    snowPos[i * 3 + 1] = Math.random() * 24;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 75;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      map: softParticleTex,
      color: 0xf0f6fc,
      size: 0.36,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  snowPoints.visible = false;
  root.add(snowPoints);

  // --- 10. Populate Curated GLB Models & Procedural Fallback Airfield Props ---
  const sc250TrolleyGroup = new THREE.Group();
  sc250TrolleyGroup.position.set(6.8, 0.2, -1.4);
  sc250TrolleyGroup.rotation.y = -0.45;
  root.add(sc250TrolleyGroup);

  async function populateLobbyDiorama() {
    const [
      chocks,
      hangarBay,
      tentModel,
      radarDish,
      towerModel,
      windsockModel,
      flakModel,
      sandbag,
      fuelDrum,
      supplyCrate,
      ammoCrate,
      bombCart,
      floodlight,
      genCart,
      foldTable,
      fieldRadio,
      treePine,
      treeSnow,
      treeAutumn,
      tiger,
      jeep,
      cargoTruck,
      patrolTpl,
      sc250Tpl,
    ] = await Promise.all([
      loadLobbyAsset('wheel_chocks', { scale: 1.0 }),
      loadLobbyAsset('hangar_arch', { targetHeight: 11.2 }),
      loadLobbyAsset('command_tent', { targetHeight: 5.6 }),
      loadLobbyAsset('radar_dish', { targetHeight: 3.8 }),
      loadLobbyAsset('control_tower', { targetHeight: 13.4 }),
      loadLobbyAsset('windsock', { targetHeight: 5.6 }),
      loadLobbyAsset('flak88', { targetHeight: 4.5 }),
      loadLobbyAsset('sandbag_wall', { targetHeight: 1.15 }),
      loadLobbyAsset('fuel_drum', { targetHeight: 1.2 }),
      loadLobbyAsset('supply_crate', { targetHeight: 1.25 }),
      loadLobbyAsset('ammo_crate', { targetHeight: 0.9 }),
      loadLobbyAsset('bomb_cart', { targetHeight: 1.1 }),
      loadLobbyAsset('runway_floodlight', { targetHeight: 2.8 }),
      loadLobbyAsset('generator', { targetHeight: 1.4 }),
      loadLobbyAsset('folding_table', { targetHeight: 1.28 }),
      loadLobbyAsset('field_radio', { targetHeight: 0.56 }),
      loadLobbyAsset('tree_pine', { targetHeight: 1.0 }),
      loadLobbyAsset('tree_snow', { targetHeight: 1.0 }),
      loadLobbyAsset('tree_autumn', { targetHeight: 1.0 }),
      loadLobbyAsset('tank_tiger', { targetHeight: 3.1 }),
      loadLobbyAsset('jeep_german', { targetHeight: 1.85 }),
      loadLobbyAsset('cargo_truck', { targetHeight: 2.85 }),
      loadLobbyAsset('patrol_fighter', { targetHeight: 2.3 }),
      loadPropModel('sc250_bomb', 0.62),
    ]);

    wheelChockTemplate = chocks;
    if (activeMesh) attachNavLightsAndChocks(activeMesh);

    // Open corrugated steel hangar bays (left background)
    for (let b = 0; b < 3; b += 1) {
      const bay = hangarBay.clone(true);
      bay.position.set(0, 0, (b - 1) * 9.1);
      hangarBayGroup.add(bay);
    }

    // Command Tent + Interior Radar Folding Table + Field Radio
    tentAnchor.add(tentModel);
    mapTableGroup.add(foldTable);
    fieldRadio.position.set(-1.1, 1.32, 0.3);
    fieldRadio.rotation.y = 0.45;
    mapTableGroup.add(fieldRadio);

    dishPivot.add(radarDish);
    towerAnchor.add(towerModel);

    // Windsock mast base
    windsockAnchor.add(windsockModel);

    // Distant Ridge Flak 88 Positions
    for (const site of flakSites) {
      const gun = flakModel.clone(true);
      gun.position.copy(site.pos);
      gun.rotation.y = 0.3;
      root.add(gun);
    }

    // Hero Apron Foreground Dressing (wheel chocks, sandbags, fuel drums, crates, bomb carts)
    const sb1 = sandbag.clone(true);
    sb1.position.set(-10.8, 0.18, -6.5);
    sb1.rotation.y = 0.42;
    root.add(sb1);
    const sb2 = sandbag.clone(true);
    sb2.position.set(-12.6, 0.18, -3.0);
    sb2.rotation.y = 1.15;
    root.add(sb2);
    const sb3 = sandbag.clone(true);
    sb3.position.set(13.2, 0.18, -7.8);
    sb3.rotation.y = -0.55;
    root.add(sb3);

    const drumOffsets = [
      [11.2, -4.4],
      [12.3, -4.9],
      [11.8, -5.8],
      [-9.8, -10.5],
      [-10.9, -11.0],
    ];
    for (const [dx, dz] of drumOffsets) {
      const d = fuelDrum.clone(true);
      d.position.set(dx, 0.18, dz);
      root.add(d);
    }

    const crateCoords = [
      [10.2, -3.2, 0.2],
      [13.4, -3.8, -0.35],
      [-11.8, -9.2, 0.5],
    ];
    for (const [cx, cz, cr] of crateCoords) {
      const c = supplyCrate.clone(true);
      c.position.set(cx, 0.18, cz);
      c.rotation.y = cr;
      root.add(c);
    }
    ammoCrate.position.set(8.6, 0.18, -5.6);
    ammoCrate.rotation.y = 0.72;
    root.add(ammoCrate);

    // Bomb cart + 2 classic SC250 bomb trolleys on right apron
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

    genCart.position.set(7.4, 0.18, -6.5);
    genCart.rotation.y = 0.45;
    root.add(genCart);

    for (const [lx, lz, lrot] of [
      [-14.5, -18.5, 0.4],
      [14.5, -18.5, -0.4],
    ]) {
      const fl = floodlight.clone(true);
      fl.position.set(lx, 0.18, lz);
      fl.rotation.y = lrot;
      root.add(fl);
    }

    cargoTruck.position.set(-18.5, APRON_TOP_Y, -25.5);
    cargoTruck.rotation.y = 0.72;
    root.add(cargoTruck);

    // --- Rich 1940s Forward Luftwaffe Workshop, Camo Awning, AA Nest & Work-Lamps ---
    const woodMat = psxMat(0x6b4e34, tex.woodPlanks, { roughness: 0.9 });
    const camoMat = psxMat(0x4c583c, tex.tentCanvas, { roughness: 0.94, side: THREE.DoubleSide });
    const redToolMat = psxMat(0x88352e, tex.militaryProp, { roughness: 0.72, metalness: 0.25 });
    const ironMat = psxMat(0x343a40, tex.militaryProp, { roughness: 0.6, metalness: 0.48 });

    // 1. Camouflage Maintenance Awning flanking left-rear apron
    const awning = new THREE.Group();
    awning.position.set(-17.5, APRON_TOP_Y, -10.5);
    awning.rotation.y = 0.36;
    for (const [px, pz, h] of [
      [-4.2, -2.8, 4.4],
      [4.2, -2.8, 4.4],
      [-4.2, 2.8, 3.6],
      [4.2, 2.8, 3.6],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.24), woodMat);
      post.position.set(px, h * 0.5, pz);
      post.castShadow = true;
      awning.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 6.6), steelMat);
    roof.position.set(0, 4.05, 0);
    roof.rotation.x = 0.14;
    roof.castShadow = true;
    awning.add(roof);
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.75, 0.08), camoMat);
    tarp.position.set(0, 3.3, 3.22);
    awning.add(tarp);
    const awningLamp = new THREE.PointLight(0xffb45c, 12, 18, 1.5);
    awningLamp.position.set(0, 3.6, 0);
    awning.add(awningLamp);
    root.add(awning);

    // 2. Wooden Mechanic Step-Ladder beside hero cockpit
    const ladder = new THREE.Group();
    ladder.position.set(-5.4, STEEL_PAD_TOP_Y, 2.6);
    ladder.rotation.y = 0.85;
    for (const lx of [-0.32, 0.32]) {
      const railFront = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.9, 0.07), woodMat);
      railFront.position.set(lx, 0.92, 0.26);
      railFront.rotation.x = -0.22;
      ladder.add(railFront);
      const railBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.06), woodMat);
      railBack.position.set(lx, 0.92, -0.26);
      railBack.rotation.x = 0.22;
      ladder.add(railBack);
    }
    for (let r = 0; r < 4; r += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.18), woodMat);
      step.position.set(0, 0.38 + r * 0.42, 0.22 - r * 0.05);
      ladder.add(step);
    }
    root.add(ladder);

    // 3. Rolling Mechanic Tool Cart + Steel Toolbox
    const cart = new THREE.Group();
    cart.position.set(-6.8, STEEL_PAD_TOP_Y, -1.2);
    cart.rotation.y = 0.35;
    const cartBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.65), redToolMat);
    cartBody.position.y = 0.5;
    cartBody.castShadow = true;
    cart.add(cartBody);
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.34), ironMat);
    toolbox.position.set(0.1, 0.98, 0);
    cart.add(toolbox);
    for (const wx of [-0.46, 0.46]) {
      for (const wz of [-0.24, 0.24]) {
        const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8), tireMat);
        caster.rotation.z = Math.PI / 2;
        caster.position.set(wx, 0.11, wz);
        cart.add(caster);
      }
    }
    root.add(cart);

    // 4. Spare 3-Blade Propeller leaning on Supply Crate
    const spareCrate = supplyCrate.clone(true);
    spareCrate.position.set(9.8, APRON_TOP_Y, -2.5);
    spareCrate.rotation.y = -0.35;
    root.add(spareCrate);
    const spareProp = new THREE.Group();
    spareProp.position.set(9.15, APRON_TOP_Y + 0.95, -2.2);
    spareProp.rotation.set(-0.26, -0.4, 0.15);
    const spHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.26, 8), ironMat);
    spHub.rotation.x = Math.PI / 2;
    spareProp.add(spHub);
    for (let b = 0; b < 3; b += 1) {
      const ang = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.04), ironMat);
      blade.position.set(Math.sin(ang) * 0.56, Math.cos(ang) * 0.56, 0);
      blade.rotation.z = -ang;
      spareProp.add(blade);
    }
    root.add(spareProp);

    // 5. Extra Horizontal Fuel Drums + Ammo Stack Clusters
    for (const [hx, hz, hr] of [
      [-12.2, 4.4, 0.4],
      [-13.1, 4.9, 0.4],
      [12.4, 3.2, -0.6],
    ]) {
      const hd = fuelDrum.clone(true);
      hd.rotation.z = Math.PI / 2;
      hd.rotation.y = hr;
      hd.position.set(hx, APRON_TOP_Y + 0.36, hz);
      root.add(hd);
    }
    const frontAmmo = ammoCrate.clone(true);
    frontAmmo.position.set(11.6, APRON_TOP_Y, 2.2);
    frontAmmo.rotation.y = -0.5;
    root.add(frontAmmo);

    // 6. Sandbagged Anti-Aircraft Emplacement (x=26, z=-24)
    const aaNest = new THREE.Group();
    aaNest.position.set(26, APRON_TOP_Y, -24);
    for (let a = 0; a < 6; a += 1) {
      const ang = (a / 6) * Math.PI * 2;
      const sbRing = sandbag.clone(true);
      sbRing.position.set(Math.cos(ang) * 3.1, 0, Math.sin(ang) * 3.1);
      sbRing.rotation.y = -ang + Math.PI / 2;
      aaNest.add(sbRing);
    }
    const nestGun = flakModel.clone(true);
    nestGun.scale.setScalar(0.85);
    aaNest.add(nestGun);
    root.add(aaNest);

    // 7. Field Radio Antenna Mast beside Command Tent
    const mast = new THREE.Group();
    mast.position.set(15.2, APRON_TOP_Y, -15.5);
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 11.5, 6), ironMat);
    mastPole.position.y = 5.75;
    mast.add(mastPole);
    const mastTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.35, 0.1).multiplyScalar(2.4), toneMapped: false })
    );
    mastTip.position.y = 11.6;
    mast.add(mastTip);
    root.add(mast);

    // 8. Parked 1940s Staff Car on apron periphery
    const parkedCar = jeep.clone(true);
    parkedCar.position.set(14.8, APRON_TOP_Y, 7.2);
    parkedCar.rotation.y = -2.25;
    root.add(parkedCar);

    // 9. Warm Tungsten Gooseneck Work-Lamp Poles lighting the apron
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
        const poolLight = new THREE.PointLight(0xffb85c, 16, 22, 1.5);
        poolLight.position.set(0, 4.2, 1.1);
        pole.add(poolLight);
      }
      root.add(pole);
    }

    //Perimeter Trees (cleanly framing left, right, and rear hills — never blocking hero view)
    const treePlacements = [
      [-42, -26, 0, 12.2],
      [-48, -8, 2, 10.6],
      [-46, 12, 1, 13.0],
      [-38, 26, 0, 11.4],
      [-24, -58, 2, 12.2],
      [-4, -60, 0, 13.8],
      [18, -58, 2, 11.8],
      [36, -44, 0, 13.2],
      [44, -22, 2, 11.4],
      [46, -2, 0, 12.8],
      [42, 18, 1, 10.8],
      [30, 32, 0, 12.0],
      [-60, -42, 1, 14.8],
      [58, -36, 2, 14.2],
      [-26, 36, 0, 12.6],
      [10, 42, 2, 11.6],
    ];
    const treeTpls = [treePine, treeSnow, treeAutumn];
    for (let i = 0; i < treePlacements.length; i += 1) {
      const [tx, tz, kind, h] = treePlacements[i];
      const t = treeTpls[kind].clone(true);
      t.scale.multiplyScalar(h);
      t.position.set(tx, 0, tz);
      t.rotation.y = i * 1.17;
      root.add(t);
    }

    // Perimeter Patrol Tank (Tiger I) & Field Car (Kubelwagen)
    tankGroup = tiger;
    tankGroup.position.set(tankX, 0.05, -52.5);
    tankGroup.rotation.y = -Math.PI / 2;
    tankTurret = tankGroup.getObjectByName('Turret');
    root.add(tankGroup);

    jeepGroup = jeep;
    jeepGroup.position.set(jeepX, 0.05, -47.5);
    jeepGroup.rotation.y = Math.PI / 2;
    jeepWheels = [
      jeepGroup.getObjectByName('Wheel_FL'),
      jeepGroup.getObjectByName('Wheel_FR'),
      jeepGroup.getObjectByName('Wheel_RL'),
      jeepGroup.getObjectByName('Wheel_RR'),
    ].filter(Boolean);
    root.add(jeepGroup);

    // 3-Plane Patrol Flyby V-Formation
    const offsets = [
      [0, 0, 0],
      [-10, 1.5, -8],
      [-10, 1.5, 8],
    ];
    for (const [ox, oy, oz] of offsets) {
      const p = patrolTpl.clone(true);
      p.position.set(ox, oy, oz);
      p.rotation.y = -Math.PI / 2;
      patrolGroup.add(p);
      patrolPlanes.push({
        root: p,
        prop: p.getObjectByName('Propeller'),
      });
    }
  }

  function spawnFlakBurst(site) {
    const tracer = flakTracers.find((t) => !t.active);
    if (!tracer) return;

    tracer.active = true;
    tracer.mesh.visible = true;
    tracer.mesh.position.set(site.pos.x, site.pos.y + 3.2, site.pos.z);

    const vx = (Math.random() - 0.5) * 44;
    const vy = 115 + Math.random() * 25;
    const vz = -22 + (Math.random() - 0.5) * 36;
    tracer.vel.set(vx, vy, vz);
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

    // Unified WeatherEffects system handles torrential rain, blizzard snow, mist wisps & lightning
    dustPoints.visible = currentWeather === 'sunny';
    rainLines.visible = false;
    snowPoints.visible = false;

    if (currentWeather === 'rainy') {
      apronMat.color.setHex(0x404750);
      apronMat.roughness = 0.08;
      apronMat.metalness = 0.42;
      apronMat.envMapIntensity = 2.8;
      steelPadMat.color.setHex(0x282f37);
      steelPadMat.roughness = 0.06;
      steelPadMat.metalness = 0.62;
      steelPadMat.envMapIntensity = 3.0;
      runwayMat.color.setHex(0x2c3239);
      runwayMat.roughness = 0.1;
      runwayMat.metalness = 0.36;
      runwayMat.envMapIntensity = 2.6;
      valleyMat.color.setHex(0x364430);
      seaMat.color.setHex(0x102232);
      islands.islandMat.color.setHex(0x354035);
    } else if (currentWeather === 'foggy') {
      apronMat.color.setHex(0x70767d);
      apronMat.roughness = 0.84;
      apronMat.metalness = 0.06;
      apronMat.envMapIntensity = 0.85;
      steelPadMat.color.setHex(0x464e56);
      steelPadMat.roughness = 0.72;
      steelPadMat.metalness = 0.2;
      steelPadMat.envMapIntensity = 0.9;
      runwayMat.color.setHex(0x4a5056);
      runwayMat.roughness = 0.86;
      runwayMat.metalness = 0.06;
      runwayMat.envMapIntensity = 0.85;
      valleyMat.color.setHex(0x556250);
      seaMat.color.setHex(0x203a4e);
      islands.islandMat.color.setHex(0x525d56);
    } else if (currentWeather === 'snowy') {
      apronMat.color.setHex(0xb4c0cb);
      apronMat.roughness = 0.58;
      apronMat.metalness = 0.06;
      apronMat.envMapIntensity = 1.25;
      steelPadMat.color.setHex(0x6e7b88);
      steelPadMat.roughness = 0.54;
      steelPadMat.metalness = 0.18;
      steelPadMat.envMapIntensity = 1.25;
      runwayMat.color.setHex(0x8a95a0);
      runwayMat.roughness = 0.62;
      runwayMat.metalness = 0.06;
      runwayMat.envMapIntensity = 1.2;
      valleyMat.color.setHex(0xd2dde8);
      seaMat.color.setHex(0x224462);
      islands.islandMat.color.setHex(0xb4c4d4);
    } else {
      apronMat.color.setHex(0x7d8287);
      apronMat.roughness = 0.92;
      apronMat.metalness = 0.04;
      apronMat.envMapIntensity = 1.0;
      steelPadMat.color.setHex(0x4c545c);
      steelPadMat.roughness = 0.78;
      steelPadMat.metalness = 0.22;
      steelPadMat.envMapIntensity = 1.0;
      runwayMat.color.setHex(0x4c5157);
      runwayMat.roughness = 0.92;
      runwayMat.metalness = 0.05;
      runwayMat.envMapIntensity = 1.0;
      valleyMat.color.setHex(0x526741);
      seaMat.color.setHex(0x1b4566);
      islands.islandMat.color.setHex(0x52614d);
    }
  }

  let isTentHovered = false;

  function setTentHover(hovered) {
    isTentHovered = hovered;
    tentHoverRing.material.opacity = hovered ? 0.85 : 0.24;
    crtLight.intensity = hovered ? 8.5 : 5.2;
    warmLight.intensity = hovered ? 11.5 : 8.5;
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
    dishPivot.rotation.y += dt * 1.15 * sweepMult;

    if (!root.visible) return;

    liveRadarTex.needsUpdate = true;

    const pulse = 1 + Math.sin(elapsed * (isTentHovered ? 6 : 2.4)) * 0.04;
    tentHoverRing.scale.setScalar(pulse);

    // 1. Hero aircraft idle propeller spin + warm engine exhaust wisps
    if (activeMesh) {
      if (activeMesh.userData.propeller) {
        activeMesh.userData.propeller.rotation.z += dt * 7.2;
      }
      if (activeMesh.userData.propellerRear) {
        activeMesh.userData.propellerRear.rotation.z -= dt * 7.2;
      }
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

    // 2. Blinking Red ATC Beacon (1.4s cycle)
    const blinkPhase = (elapsed % 1.4) / 1.4;
    const beaconOn = blinkPhase < 0.32;
    atcBeaconMesh.visible = beaconOn;
    atcBeaconHalo.visible = beaconOn;
    atcBeaconLight.intensity = beaconOn ? 7.5 : 0;

    // 3. Animated Swaying Windsock
    const windSpeed = currentWeather === 'sunny' ? 2.2 : 4.2;
    const droop = currentWeather === 'sunny' ? -0.18 : -0.05;
    windsockPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.16;
    for (let i = 0; i < sockSegments.length; i += 1) {
      sockSegments[i].rotation.z =
        droop * 0.28 + Math.sin(elapsed * windSpeed - i * 0.85) * 0.08;
      sockSegments[i].rotation.y = Math.cos(elapsed * windSpeed * 0.8 - i * 0.7) * 0.11;
    }

    // 4. Patrol Flybys (every 15-20s across distant runway horizon)
    if (!patrolActive) {
      patrolTimer -= dt;
      if (patrolTimer <= 0) {
        patrolActive = true;
        patrolX = -185;
        patrolGroup.visible = true;
        patrolGroup.position.set(patrolX, 26 + Math.sin(elapsed) * 2, -68);
        patrolTimer = 15 + Math.random() * 5;
      }
    } else {
      patrolX += dt * 44;
      patrolGroup.position.x = patrolX;
      patrolGroup.position.y = 26 + Math.sin(elapsed * 1.1) * 1.4;
      for (const pp of patrolPlanes) {
        if (pp.prop) pp.prop.rotation.z += dt * 34;
        pp.root.rotation.z = Math.sin(elapsed * 1.2) * 0.09;
      }
      if (patrolX > 185) {
        patrolActive = false;
        patrolGroup.visible = false;
      }
    }

    // 5. Ground Traffic: Tiger Tank & Field Jeep along Rear Perimeter Road
    if (tankGroup) {
      tankX += tankDir * dt * 4.2;
      if (tankX > 92) {
        tankX = 92;
        tankDir = -1;
      } else if (tankX < -92) {
        tankX = -92;
        tankDir = 1;
      }
      tankGroup.position.x = tankX;
      tankGroup.rotation.y = tankDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (tankTurret) {
        tankTurret.rotation.y = Math.sin(elapsed * 0.55) * 0.38;
      }
    }

    if (jeepGroup) {
      jeepX += jeepDir * dt * 9.5;
      if (jeepX > 105) {
        jeepX = 105;
        jeepDir = -1;
      } else if (jeepX < -105) {
        jeepX = -105;
        jeepDir = 1;
      }
      jeepGroup.position.x = jeepX;
      jeepGroup.rotation.y = jeepDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const w of jeepWheels) {
        w.rotation.x -= dt * 9.5;
      }
    }

    // 6. Distant Ridge Flak 88 Anti-Aircraft Bursts (every 4-7s)
    for (const site of flakSites) {
      if (site.flashTimer > 0) {
        site.flashTimer -= dt;
        if (site.flashTimer <= 0) site.light.intensity = 0;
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
          site.cooldown = 4 + Math.random() * 3;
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
      const s = 4.5 + k * 7.5;
      pf.smoke.scale.set(s, s, 1);
      pf.smoke.material.opacity = (1 - k) * 0.8;
      pf.smoke.position.y += dt * 1.4;
      if (pf.age < 0.22) {
        const fk = pf.age / 0.22;
        pf.flash.scale.set(9 * (1 - fk * 0.4), 9 * (1 - fk * 0.4), 1);
        pf.flash.material.opacity = 1 - fk;
      } else {
        pf.flash.visible = false;
      }
    }

    // 7. Ambient Weather Particle Updates
    if (dustPoints.visible) {
      const arr = dustGeo.attributes.position.array;
      for (let i = 0; i < dustCount; i += 1) {
        arr[i * 3] += dt * 0.45;
        arr[i * 3 + 1] += Math.sin(elapsed + i) * dt * 0.12;
        if (arr[i * 3] > 23) arr[i * 3] = -23;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }

    if (rainLines.visible) {
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < rainCount; i += 1) {
        const idx = i * 6;
        arr[idx] -= dt * 5.2;
        arr[idx + 1] -= dt * 28.0;
        arr[idx + 2] += dt * 2.6;
        if (arr[idx + 1] < 0) {
          arr[idx] = (Math.random() - 0.5) * 75;
          arr[idx + 1] = 24 + Math.random() * 4;
          arr[idx + 2] = (Math.random() - 0.5) * 75;
        }
        arr[idx + 3] = arr[idx] - 0.28;
        arr[idx + 4] = arr[idx + 1] - 1.35;
        arr[idx + 5] = arr[idx + 2] + 0.16;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if (snowPoints.visible) {
      const arr = snowGeo.attributes.position.array;
      for (let i = 0; i < snowCount; i += 1) {
        const idx = i * 3;
        arr[idx] += Math.sin(elapsed * 1.4 + i) * dt * 0.85;
        arr[idx + 1] -= dt * 3.2;
        if (arr[idx + 1] < 0) {
          arr[idx] = (Math.random() - 0.5) * 75;
          arr[idx + 1] = 23 + Math.random() * 3;
          arr[idx + 2] = (Math.random() - 0.5) * 75;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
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
