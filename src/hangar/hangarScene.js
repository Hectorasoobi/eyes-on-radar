// Dedicated War Thunder-style Golden-Hour Sunset Luftwaffe Airfield Hangar (independent scenic lobby).
// Inspired by the War Thunder Bf 109 Airfield Hangar:
// - Realistic continuous low snow-capped alpine ridge perimeter (no giant pyramids)
// - Concrete tarmac apron receiving real directional silhouette shadow from the parked aircraft
// - Large corrugated steel Main Hangar left + two Arched Quonset Hangars + ATC Control Tower + Lattice Towers
// - Signature 16-panel Red-and-White Blast Deflector + 3 Wheeled SC250 Bomb Trolleys
// - WWII Flatbed & Cargo Military Trucks, Quaternius Pine/Autumn trees, Distant 2nd parked fighter
// - Clickable 3D Radar Command Tent + Rotating Radar Dish Tower

import * as THREE from 'three';
import { AIRCRAFT_CATALOG, COLORS } from '../config.js';
import { createHistoricalModel, loadPropModel } from '../core/assets.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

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
  });
  return applyPsxMaterial(mat, { snap: opts.snap !== false });
}

function makeScaledTex(baseTex, rx, ry) {
  const cloned = baseTex.clone();
  cloned.repeat.set(rx, ry);
  cloned.needsUpdate = true;
  return cloned;
}

function buildAlpineRidgeRing(tex) {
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
    // Smooth rise to mid ridge around rt=0.62, tapering softly at far horizon
    const envelope = Math.sin(rt * Math.PI);

    for (let s = 0; s <= radialSegs; s += 1) {
      const ang = (s / radialSegs) * Math.PI * 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;

      const ridgeNoise =
        Math.abs(Math.sin(ang * 5.0 + 0.6)) * 22 +
        Math.abs(Math.cos(ang * 11.0 - 1.1)) * 12 +
        Math.sin(ang * 19.0 + rt * 5.0) * 6 +
        8;

      const y = -0.3 + envelope * ridgeNoise * (0.45 + rt * 0.65);
      positions.push(x, y, z);
      uvs.push((s / radialSegs) * 24, rt * 4);

      const c = new THREE.Color();
      if (y < 7) c.setHex(0x4d613e); // Foothill pine-green skirt
      else if (y < 18) c.setHex(0x63696d); // Alpine slate rock
      else if (y < 27) c.setHex(0x9ca4ad); // High scree / frost line
      else c.setHex(0xebf1f7); // Natural alpine snow caps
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

  const mesh = new THREE.Mesh(
    geo,
    psxMat(0xffffff, makeScaledTex(tex.terrainDetail, 1, 1), {
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  mesh.receiveShadow = true;
  return mesh;
}

function buildLatticeTower(height, steelMat, lampMat) {
  const tower = new THREE.Group();
  const baseW = 1.6;
  const topW = 0.55;
  const strutGeo = new THREE.BoxGeometry(0.14, height, 0.14);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(strutGeo, steelMat);
      post.position.set(sx * ((baseW + topW) * 0.25), height * 0.5, sz * ((baseW + topW) * 0.25));
      post.rotation.z = sx * 0.032;
      post.rotation.x = -sz * 0.032;
      post.castShadow = true;
      tower.add(post);
    }
  }

  const rungs = Math.floor(height / 3.5);
  for (let r = 1; r <= rungs; r += 1) {
    const t = r / (rungs + 0.5);
    const w = THREE.MathUtils.lerp(baseW, topW, t) * 1.15;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, w), steelMat);
    bar.position.y = r * 3.4;
    tower.add(bar);
  }

  const rack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.45), steelMat);
  rack.position.y = height + 0.2;
  tower.add(rack);

  const glow = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.2), lampMat);
  glow.position.set(0, height + 0.2, 0.22);
  tower.add(glow);

  return tower;
}

function buildQuonsetHangar(steelMat, darkBayMat) {
  const g = new THREE.Group();
  const archGeo = new THREE.CylinderGeometry(8.5, 8.5, 22, 12, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateY(Math.PI / 2);
  const shell = new THREE.Mesh(archGeo, steelMat);
  shell.scale.set(1, 0.72, 1);
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  const bay = new THREE.Mesh(new THREE.BoxGeometry(12.5, 4.8, 0.6), darkBayMat);
  bay.position.set(0, 2.4, 10.8);
  g.add(bay);
  return g;
}

function buildAtcTower(concreteMat, glassMat, steelMat) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 12.5, 5.2), concreteMat);
  shaft.position.y = 6.25;
  shaft.castShadow = true;
  g.add(shaft);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.7, 7.6), concreteMat);
  deck.position.y = 12.7;
  g.add(deck);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.6, 6.4), glassMat);
  cab.position.y = 14.3;
  g.add(cab);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 7.2), steelMat);
  roof.position.y = 15.8;
  g.add(roof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 6), steelMat);
  mast.position.y = 18.0;
  g.add(mast);

  return g;
}

export function createHangarScene(scene) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  const tex = getPsxTextures();

  // --- Valley Floor + Natural Low Snow-Capped Alpine Mountain Ring ---
  const valleyGeo = new THREE.CircleGeometry(420, 48);
  valleyGeo.rotateX(-Math.PI / 2);
  const valleyFloor = new THREE.Mesh(
    valleyGeo,
    psxMat(0x526741, makeScaledTex(tex.terrainDetail, 24, 24), { roughness: 0.95 })
  );
  valleyFloor.position.y = -0.05;
  valleyFloor.receiveShadow = true;
  root.add(valleyFloor);

  root.add(buildAlpineRidgeRing(tex));

  // --- Concrete Airfield Apron, Expansion Joints & Back Runway ---
  const apronMat = psxMat(0x7d8287, makeScaledTex(tex.concreteApron, 10, 10), {
    roughness: 0.94,
    metalness: 0.04,
  });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(74, 0.22, 62), apronMat);
  apron.position.set(0, 0.08, -2);
  apron.receiveShadow = true;
  root.add(apron);

  const jointMat = psxMat(0x4b5057, null, { roughness: 0.95 });
  for (let i = -30; i <= 30; i += 10) {
    const jx = new THREE.Mesh(new THREE.BoxGeometry(72, 0.24, 0.14), jointMat);
    jx.position.set(0, 0.08, i - 2);
    root.add(jx);
    const jz = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 60), jointMat);
    jz.position.set(i, 0.08, -2);
    root.add(jz);
  }

  // Asphalt Runway & Taxiway running across midfield behind the parked fighter
  const asphaltMat = psxMat(0x51565c, makeScaledTex(tex.concreteApron, 18, 3), {
    roughness: 0.94,
  });
  const mainRunway = new THREE.Mesh(new THREE.BoxGeometry(260, 0.16, 20), asphaltMat);
  mainRunway.position.set(0, 0.04, -36);
  mainRunway.receiveShadow = true;
  root.add(mainRunway);

  const yellowLineMat = psxMat(0xd4a94c, null, { roughness: 0.9 });
  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(240, 0.18, 0.26), yellowLineMat);
  centerLine.position.set(0, 0.05, -36);
  root.add(centerLine);

  // Subtle grass tufts & autumn foliage along concrete seam edge
  const grassTuftMat = psxMat(0x5d723c, tex.foliagePixel, { roughness: 0.95 });
  for (let g = 0; g < 16; g += 1) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.35 + (g % 3) * 0.14, 0.35, 5), grassTuftMat);
    tuft.position.set(4.5 + (g - 8) * 3.1, 0.22, 6.2 + (g % 2) * 0.9);
    root.add(tuft);
  }

  // --- Hero Aircraft Anchor at Exact Origin (0, 0.2, 0) ---
  const aircraftAnchor = new THREE.Group();
  aircraftAnchor.position.set(0, 0.2, 0);
  aircraftAnchor.rotation.y = 0.56;
  root.add(aircraftAnchor);

  let activeAircraftId = null;
  let activeMesh = null;
  let loadSeq = 0;

  // Far parked companion Luftwaffe aircraft on background runway
  const secondaryAnchor = new THREE.Group();
  secondaryAnchor.position.set(5.5, 0.14, -34.0);
  secondaryAnchor.rotation.y = -0.78;
  root.add(secondaryAnchor);
  let secondaryMesh = null;
  let secondaryKey = null;

  async function setAircraft(aircraftId) {
    const spec = AIRCRAFT_CATALOG[aircraftId];
    if (!spec) return;
    if (activeAircraftId === aircraftId && activeMesh) return;

    activeAircraftId = aircraftId;
    const seq = ++loadSeq;
    const mesh = await createHistoricalModel(spec.modelKey, { inFlight: false });
    if (seq !== loadSeq) return;

    if (activeMesh) aircraftAnchor.remove(activeMesh);
    activeMesh = mesh;
    aircraftAnchor.add(activeMesh);

    const wingmanKey = spec.modelKey === 'bf109_g14' ? 'fw190_a8' : 'bf109_g14';
    if (secondaryKey !== wingmanKey) {
      secondaryKey = wingmanKey;
      const sec = await createHistoricalModel(wingmanKey, { inFlight: false });
      if (seq !== loadSeq) return;
      if (secondaryMesh) secondaryAnchor.remove(secondaryMesh);
      secondaryMesh = sec;
      secondaryAnchor.add(secondaryMesh);
    }
  }

  // --- Large Corrugated Main Hangar Building (Left Background, outside camera orbit & sun path!) ---
  const hangarSteelMat = psxMat(0x555d65, makeScaledTex(tex.baffleStripe, 8, 5), {
    roughness: 0.85,
    metalness: 0.25,
  });
  const darkBayMat = psxMat(0x21262c, tex.militaryProp, { roughness: 0.95 });
  const mainHangar = new THREE.Group();
  mainHangar.position.set(-42, 0.1, -24);
  mainHangar.rotation.y = 0.28;
  const mhBody = new THREE.Mesh(new THREE.BoxGeometry(22, 11.5, 24), hangarSteelMat);
  mhBody.position.y = 5.75;
  mhBody.castShadow = false;
  mhBody.receiveShadow = true;
  mainHangar.add(mhBody);
  const mhDoor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8.2, 18), darkBayMat);
  mhDoor.position.set(11.05, 4.1, 0);
  mainHangar.add(mhDoor);
  const mhRoof = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.7, 25), psxMat(0x3a4046, tex.militaryProp));
  mhRoof.position.y = 11.7;
  mainHangar.add(mhRoof);
  root.add(mainHangar);

  // --- Signature Red-and-White Striped Angled Blast Deflectors (Reference Img 1 & 3) ---
  const redMat = psxMat(0x943b38, tex.baffleStripe, { roughness: 0.86 });
  const whiteMat = psxMat(0xdcd5c8, tex.baffleStripe, { roughness: 0.86 });
  const steelMat = psxMat(0x3a424b, tex.militaryProp, { roughness: 0.72, metalness: 0.35 });

  function addBlastDeflector(px, pz, rotY, count) {
    const grp = new THREE.Group();
    grp.position.set(px, 0.18, pz);
    grp.rotation.y = rotY;
    for (let i = 0; i < count; i += 1) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 3.8, 0.22),
        i % 2 === 0 ? whiteMat : redMat
      );
      panel.position.set((i - (count - 1) * 0.5) * 1.46, 1.65, 0);
      panel.rotation.x = -0.34;
      panel.castShadow = true;
      grp.add(panel);

      if (i % 2 === 0) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), steelMat);
        strut.position.set((i - (count - 1) * 0.5) * 1.46, 1.4, -0.92);
        strut.rotation.x = 0.36;
        grp.add(strut);
      }
    }
    root.add(grp);
  }
  addBlastDeflector(-4.0, -12.6, 0.24, 16);
  addBlastDeflector(12.0, -49.0, -0.08, 12);

  // --- Lattice Light Towers, Quonset Hangars & ATC Control Tower ---
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffefc8 });
  const lt1 = buildLatticeTower(19, steelMat, lampGlowMat);
  lt1.position.set(-16.5, 0.1, -17.5);
  root.add(lt1);
  const lt2 = buildLatticeTower(21, steelMat, lampGlowMat);
  lt2.position.set(17.5, 0.1, -34);
  root.add(lt2);

  const q1 = buildQuonsetHangar(hangarSteelMat, darkBayMat);
  q1.position.set(22, 0.1, -68);
  q1.rotation.y = -0.25;
  root.add(q1);
  const q2 = buildQuonsetHangar(hangarSteelMat, darkBayMat);
  q2.position.set(-4, 0.1, -72);
  q2.rotation.y = 0.1;
  root.add(q2);

  const concreteMat = psxMat(0xa5aaae, makeScaledTex(tex.concreteApron, 3, 3), { roughness: 0.92 });
  const atcGlassMat = psxMat(0x284357, null, { roughness: 0.25, metalness: 0.3 });
  const atcTower = buildAtcTower(concreteMat, atcGlassMat, steelMat);
  atcTower.position.set(-34, 0.1, -56);
  atcTower.rotation.y = 0.4;
  root.add(atcTower);

  // --- 3 Wheeled Bomb Trolleys with Real SC250 WWII Bombs (Reference Img 1 & 3) ---
  const trolleyGroup = new THREE.Group();
  trolleyGroup.position.set(6.4, 0.2, -1.6);
  trolleyGroup.rotation.y = -0.45;
  root.add(trolleyGroup);

  const trolleyOliveMat = psxMat(0x556448, tex.militaryProp, { roughness: 0.85 });
  const tireMat = psxMat(0x25282c, null, { roughness: 0.95 });

  async function populateBombsAndProps() {
    const [
      sc250Tpl,
      fuelTank,
      milTruck,
      genCart,
      tentMesh,
      dishMesh,
      crate1,
      barrel1,
      pine1,
      pine2,
      autumn1,
      autumn2,
      bush1,
      rock1,
    ] = await Promise.all([
      loadPropModel('sc250_bomb', 0.65),
      loadPropModel('fuel_tank', 4.4),
      loadPropModel('mil_truck', 2.9),
      loadPropModel('generator_cart', 1.8),
      loadPropModel('mil_tent', 4.6),
      loadPropModel('radar_dish', 4.4),
      loadPropModel('supply_crate', 1.45),
      loadPropModel('fuel_barrel', 1.25),
      loadPropModel('pine_green', 1.0),
      loadPropModel('pine_green_2', 1.0),
      loadPropModel('pine_autumn', 1.0),
      loadPropModel('pine_autumn_2', 1.0),
      loadPropModel('bush_1', 1.0),
      loadPropModel('rock_1', 1.0),
    ]);

    const bombColors = [0x4c5844, 0x8ea4b0, 0x52575d];
    for (let b = 0; b < 3; b += 1) {
      const cart = new THREE.Group();
      cart.position.set((b - 1) * 0.45, 0, (b - 1) * 1.42);
      cart.rotation.y = (b - 1) * 0.14;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.72), trolleyOliveMat);
      frame.position.y = 0.24;
      frame.castShadow = true;
      cart.add(frame);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.1), steelMat);
      tongue.position.set(-1.12, 0.22, 0);
      cart.add(tongue);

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

      trolleyGroup.add(cart);
    }

    // WWII Airfield Vehicles, Fuel Tank, Generator, Crates & Tent Props
    fuelTank.position.set(-14.5, 0.18, -22.5);
    root.add(fuelTank);

    milTruck.position.set(11.4, 0.18, -14.2);
    milTruck.rotation.y = -0.82;
    root.add(milTruck);

    const milTruck2 = milTruck.clone();
    milTruck2.position.set(-16.5, 0.18, -28.5);
    milTruck2.rotation.y = 0.68;
    root.add(milTruck2);

    genCart.position.set(7.2, 0.18, -6.2);
    genCart.rotation.y = 0.45;
    root.add(genCart);

    tentMesh.scale.multiplyScalar(1.35);
    tentAnchor.add(tentMesh);
    dishPivot.add(dishMesh);

    crate1.position.set(14.5, 0.18, -5.2);
    crate1.rotation.y = 0.3;
    root.add(crate1);

    const crate2 = crate1.clone();
    crate2.position.set(-14.5, 0.18, -11.5);
    root.add(crate2);

    for (let i = 0; i < 3; i += 1) {
      const b = barrel1.clone();
      b.position.set(13.0 + i * 1.1, 0.18, -7.8 - (i % 2) * 0.9);
      root.add(b);
    }

    // Lush 360° Perimeter Quaternius Pine & Autumn Trees + Bushes & Boulders
    const treePlacements = [
      [-42, -26, 0, 12.8], [-48, -10, 2, 10.6], [-45, 10, 1, 13.5], [-38, 25, 3, 11.2],
      [-22, -46, 2, 12.2], [-6, -52, 0, 14.4], [14, -50, 3, 11.8], [32, -42, 1, 13.6],
      [44, -22, 2, 11.4], [46, -2, 0, 13.0], [42, 18, 3, 10.8], [30, 32, 1, 12.4],
      [-58, -42, 1, 15.2], [56, -36, 2, 14.6], [-60, 22, 2, 13.8], [58, 20, 0, 14.8],
      [-2, -62, 1, 15.5], [-34, -58, 3, 13.8], [46, -56, 2, 13.2], [-50, -54, 0, 14.2],
      [-26, 36, 0, 13.2], [8, 42, 2, 12.0], [-68, -14, 3, 14.5], [68, -12, 1, 14.2],
    ];
    const tpls = [pine1, pine2, autumn1, autumn2];
    for (let i = 0; i < treePlacements.length; i += 1) {
      const [tx, tz, kind, h] = treePlacements[i];
      const tree = tpls[kind].clone(true);
      tree.scale.setScalar(h);
      tree.position.set(tx, 0, tz);
      tree.rotation.y = i * 1.17;
      root.add(tree);
    }

    const bushCoords = [[-22, 24], [-10, -24], [28, -22], [35, 6], [-32, 12]];
    for (let i = 0; i < bushCoords.length; i += 1) {
      const [bx, bz] = bushCoords[i];
      const b = bush1.clone(true);
      b.scale.setScalar(2.4 + (i % 2) * 0.7);
      b.position.set(bx, 0, bz);
      root.add(b);
    }

    const rockCoords = [[-36, 6], [34, -18], [16, -25]];
    for (let i = 0; i < rockCoords.length; i += 1) {
      const [rx, rz] = rockCoords[i];
      const r = rock1.clone(true);
      r.scale.setScalar(2.2 + i * 0.4);
      r.position.set(rx, 0, rz);
      r.rotation.y = i * 1.4;
      root.add(r);
    }
  }

  // --- Clickable 3D Command Tent + Rotating Radar Dish Tower ---
  const tentAnchor = new THREE.Group();
  tentAnchor.position.set(22.0, 0.2, -13.0);
  tentAnchor.rotation.y = -0.68;
  root.add(tentAnchor);

  const crtLight = new THREE.PointLight(COLORS.hex.phosphorGreen, 3.2, 14);
  crtLight.position.set(0, 2.0, 0);
  tentAnchor.add(crtLight);

  const warmLight = new THREE.PointLight(COLORS.hex.amberGold, 4.4, 20);
  warmLight.position.set(0, 2.8, 3.6);
  tentAnchor.add(warmLight);

  const tentHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 7.2, 10.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  tentHitbox.position.set(0, 3.3, 0);
  tentAnchor.add(tentHitbox);

  const tentHoverRing = new THREE.Mesh(
    new THREE.RingGeometry(4.8, 5.4, 24),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  tentHoverRing.rotation.x = -Math.PI / 2;
  tentHoverRing.position.set(0, 0.1, 0);
  tentAnchor.add(tentHoverRing);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(27.0, 8.6, -19.5);
  root.add(dishPivot);

  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 8.4, 4), steelMat);
  towerBase.position.set(27.0, 4.2, -19.5);
  root.add(towerBase);

  populateBombsAndProps();
  scene.add(root);

  let isTentHovered = false;

  function setTentHover(hovered) {
    isTentHovered = hovered;
    tentHoverRing.material.opacity = hovered ? 0.85 : 0.24;
    crtLight.intensity = hovered ? 6.0 : 3.2;
    warmLight.intensity = hovered ? 6.6 : 4.4;
  }

  function setVisible(visible) {
    root.visible = visible;
  }

  function getTentWorldPosition(target = new THREE.Vector3()) {
    return tentAnchor.getWorldPosition(target).add(new THREE.Vector3(0, 5.2, 0));
  }

  function update(dt, elapsed, sweepMult = 1) {
    dishPivot.rotation.y += dt * 1.15 * sweepMult;

    if (root.visible) {
      const pulse = 1 + Math.sin(elapsed * (isTentHovered ? 6 : 2.4)) * 0.04;
      tentHoverRing.scale.setScalar(pulse);
    }
  }

  return {
    root,
    tentHitbox,
    setAircraft,
    setTentHover,
    setVisible,
    getTentWorldPosition,
    update,
  };
}
