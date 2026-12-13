// Dedicated War Thunder-style Golden-Hour Sunset Airfield Hangar (independent scenic lobby).
// Built with PS1 nearest-neighbor textured CC0 Kenney/Quaternius airfield props, surrounding
// snow-capped alpine mountains, concrete tarmac apron, red-white blast baffle, aerial bombs,
// and a ground contact shadow under the parked aircraft.

import * as THREE from 'three';
import { AIRCRAFT_CATALOG, COLORS } from '../config.js';
import { createHistoricalModel, loadPropModel } from '../core/assets.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

function psxMat(color, map = null, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    roughness: opts.roughness ?? 0.9,
    metalness: opts.metalness ?? 0.08,
    flatShading: false,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
  return applyPsxMaterial(mat, { snap: opts.snap !== false });
}

function makeScaledTex(baseTex, rx, ry) {
  const cloned = baseTex.clone();
  cloned.repeat.set(rx, ry);
  cloned.needsUpdate = true;
  return cloned;
}

function buildContactShadowTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5 - size / 2) / (size / 2);
      const ny = (y + 0.5 - size / 2) / (size / 2);
      const d = Math.hypot(nx * 0.95, ny * 1.15);
      if (d > 0.94 || (d > 0.52 && (x + y) % 2 === 1)) {
        img.data[idx + 3] = 0;
        continue;
      }
      img.data[idx] = 10;
      img.data[idx + 1] = 14;
      img.data[idx + 2] = 20;
      img.data[idx + 3] = d < 0.45 ? 165 : 105;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createHangarScene(scene) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  const tex = getPsxTextures();

  // --- Scenic Alpine Valley Floor & Encircling Snow-Capped Mountain Ring ---
  const valleyGeo = new THREE.CircleGeometry(460, 48);
  valleyGeo.rotateX(-Math.PI / 2);
  const valleyFloor = new THREE.Mesh(
    valleyGeo,
    psxMat(0x556b44, makeScaledTex(tex.terrainDetail, 18, 18), { roughness: 0.95 })
  );
  valleyFloor.position.y = -0.05;
  root.add(valleyFloor);

  // Distant faceted alpine mountain ring with snow caps
  const rockTex = makeScaledTex(tex.terrainDetail, 4, 4);
  const rockMat = psxMat(0x5f6872, rockTex, { roughness: 0.94 });
  const snowMat = psxMat(0xe8eef4, rockTex, { roughness: 0.82 });
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * Math.PI * 2;
    const dist = 205 + (i % 3) * 38;
    const height = 42 + (i % 5) * 16;
    const radius = 38 + (i % 4) * 12;

    const peak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), rockMat);
    peak.position.set(Math.cos(a) * dist, height * 0.45, Math.sin(a) * dist);
    peak.rotation.y = a * 1.7;
    root.add(peak);

    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.42, height * 0.42, 6), snowMat);
    snowCap.position.set(Math.cos(a) * dist, height * 0.75, Math.sin(a) * dist);
    snowCap.rotation.y = a * 1.7;
    root.add(snowCap);
  }

  // --- Concrete Airfield Apron & Expansion Joints ---
  const apronMat = psxMat(0x747a80, makeScaledTex(tex.concreteApron, 10, 10), {
    roughness: 0.94,
    metalness: 0.04,
  });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(74, 0.22, 68), apronMat);
  apron.position.set(0, 0.08, -4);
  root.add(apron);

  const jointMat = psxMat(0x4b5158, null, { roughness: 0.95 });
  for (let i = -30; i <= 30; i += 10) {
    const jx = new THREE.Mesh(new THREE.BoxGeometry(72, 0.24, 0.14), jointMat);
    jx.position.set(0, 0.08, i - 4);
    root.add(jx);
    const jz = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 66), jointMat);
    jz.position.set(i, 0.08, -4);
    root.add(jz);
  }

  const runwayMat = psxMat(0x60666d, makeScaledTex(tex.concreteApron, 3, 16), {
    roughness: 0.94,
  });
  const runway = new THREE.Mesh(new THREE.BoxGeometry(18, 0.18, 120), runwayMat);
  runway.position.set(-18, 0.06, -32);
  root.add(runway);

  // --- Parked Hero Aircraft at Exact Origin (0, 0.2, 0) + PS1 Contact Shadow ---
  const aircraftAnchor = new THREE.Group();
  aircraftAnchor.position.set(0, 0.2, 0);
  aircraftAnchor.rotation.y = 0.52;
  root.add(aircraftAnchor);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(11.8, 10.6),
    new THREE.MeshBasicMaterial({
      map: buildContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.23, 0);
  shadowDisc.rotation.z = 0.52;
  root.add(shadowDisc);

  let activeAircraftId = null;
  let activeMesh = null;
  let loadSeq = 0;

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
  }

  // --- Signature Red-and-White Striped Angled Blast Deflector ---
  const baffleGroup = new THREE.Group();
  baffleGroup.position.set(-3.2, 0.18, -12.6);
  baffleGroup.rotation.y = 0.22;
  root.add(baffleGroup);

  const redMat = psxMat(0x943b38, tex.baffleStripe, { roughness: 0.86 });
  const whiteMat = psxMat(0xdcd5c8, tex.baffleStripe, { roughness: 0.86 });
  const steelMat = psxMat(0x3a424b, tex.militaryProp, { roughness: 0.72, metalness: 0.35 });

  for (let i = 0; i < 16; i += 1) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 3.8, 0.22),
      i % 2 === 0 ? whiteMat : redMat
    );
    panel.position.set((i - 7.5) * 1.46, 1.65, 0);
    panel.rotation.x = -0.34;
    baffleGroup.add(panel);

    if (i % 2 === 0) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), steelMat);
      strut.position.set((i - 7.5) * 1.46, 1.4, -0.92);
      strut.rotation.x = 0.36;
      baffleGroup.add(strut);
    }
  }

  // --- Aerial Bomb Ordnance Row on Wooden Chocks ---
  const bombGroup = new THREE.Group();
  bombGroup.position.set(8.2, 0.2, 2.5);
  bombGroup.rotation.y = -0.38;
  root.add(bombGroup);

  const bombBodyMat = psxMat(0x637159, tex.militaryProp, { roughness: 0.78, metalness: 0.18 });
  const bombFinMat = psxMat(0x3f464b, tex.militaryProp, { roughness: 0.74, metalness: 0.28 });
  const woodMat = psxMat(0x6c4f35, tex.woodPlanks, { roughness: 0.92 });

  for (let b = 0; b < 4; b += 1) {
    const item = new THREE.Group();
    item.position.set(0, 0.35, (b - 1.5) * 1.15);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.58, 8), bombBodyMat);
    body.rotation.z = Math.PI / 2;
    item.add(body);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.54, 8), bombBodyMat);
    nose.rotation.z = Math.PI / 2;
    nose.position.x = -1.02;
    item.add(nose);

    const fins = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.64, 0.64), bombFinMat);
    fins.position.x = 0.84;
    item.add(fins);

    const chock = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.56), woodMat);
    chock.position.y = -0.28;
    item.add(chock);

    bombGroup.add(item);
  }

  // --- Clickable 3D Command Tent + Rotating Radar Dish Tower ---
  const tentAnchor = new THREE.Group();
  tentAnchor.position.set(19.5, 0.2, -10.5);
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
  dishPivot.position.set(24.5, 8.6, -17.5);
  root.add(dishPivot);

  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 8.4, 4), steelMat);
  towerBase.position.set(24.5, 4.2, -17.5);
  root.add(towerBase);

  // --- Populate Real CC0 Kenney & Quaternius Airfield Props Asynchronously ---
  async function populateAirfieldProps() {
    const [
      hangarBldg,
      fuelTank,
      milTruck,
      genCart,
      tentMesh,
      dishMesh,
      crate1,
      barrel1,
    ] = await Promise.all([
      loadPropModel('hangar_bldg', 11.5),
      loadPropModel('fuel_tank', 4.6),
      loadPropModel('mil_truck', 3.4),
      loadPropModel('generator_cart', 1.85),
      loadPropModel('mil_tent', 4.6),
      loadPropModel('radar_dish', 4.4),
      loadPropModel('supply_crate', 1.5),
      loadPropModel('fuel_barrel', 1.25),
    ]);

    hangarBldg.position.set(-25, 0.15, -20);
    hangarBldg.rotation.y = 0.26;
    root.add(hangarBldg);

    fuelTank.position.set(-11.0, 0.18, -16.5);
    root.add(fuelTank);

    milTruck.position.set(10.5, 0.18, -11.8);
    milTruck.rotation.y = -0.85;
    root.add(milTruck);

    genCart.position.set(7.4, 0.18, -5.8);
    genCart.rotation.y = 0.45;
    root.add(genCart);

    tentMesh.scale.multiplyScalar(1.35);
    tentAnchor.add(tentMesh);

    dishPivot.add(dishMesh);

    crate1.position.set(14.0, 0.18, -5.2);
    crate1.rotation.y = 0.3;
    root.add(crate1);

    const crate2 = crate1.clone();
    crate2.position.set(-14.5, 0.18, -11.5);
    root.add(crate2);

    for (let i = 0; i < 3; i += 1) {
      const b = barrel1.clone();
      b.position.set(12.8 + i * 1.1, 0.18, -7.8 - (i % 2) * 0.9);
      root.add(b);
    }

    const treePlacements = [
      [-38, -26, true, 12.5], [-43, -12, false, 10.8], [-40, 8, true, 13.0],
      [-34, 24, false, 11.4], [-18, -38, false, 12.0], [-4, -39, true, 14.0],
      [12, -37, false, 11.6], [28, -32, true, 13.2], [40, -18, false, 11.2],
      [42, -2, true, 12.6], [38, 16, false, 10.5], [26, 28, true, 12.0],
      [-55, -36, true, 15.0], [52, -32, false, 14.2], [-56, 22, false, 13.5],
      [54, 18, true, 14.5], [0, -52, true, 15.2], [-28, -48, false, 13.8],
    ];

    const [pineGreenTpl, pineAutumnTpl] = await Promise.all([
      loadPropModel('pine_green', 1.0),
      loadPropModel('pine_autumn', 1.0),
    ]);

    for (let i = 0; i < treePlacements.length; i += 1) {
      const [tx, tz, isGreen, h] = treePlacements[i];
      const tree = (isGreen ? pineGreenTpl : pineAutumnTpl).clone(true);
      tree.scale.setScalar(h);
      tree.position.set(tx, 0, tz);
      tree.rotation.y = i * 1.1;
      root.add(tree);
    }
  }

  populateAirfieldProps();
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
      if (activeMesh && activeMesh.userData.propeller) {
        activeMesh.userData.propeller.rotation.z += dt * 5.2;
      }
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
