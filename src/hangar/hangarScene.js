// Authentic War Thunder-style 1940s Airfield Hangar centered around the player's parked aircraft.
// Features concrete tarmac apron, red-and-white angled blast deflector wall, corrugated hangar building,
// aerial bomb ordnance rack, coastal pines, and a clickable 3D Radar Command Tent.

import * as THREE from 'three';
import { AIRCRAFT_CATALOG, COLORS } from '../config.js';
import { AIRFIELD_DECK_Y } from '../world/islands.js';
import { createHistoricalModel } from '../core/assets.js';

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.82,
    metalness: opts.metalness ?? 0.14,
    flatShading: true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

export function createHangarScene(scene) {
  const root = new THREE.Group();
  root.position.set(0, AIRFIELD_DECK_Y, 0);

  // --- Wide Weathered Concrete Apron & Runway ---
  const apronMat = flatMat(0x52575e, { roughness: 0.94, metalness: 0.04 });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(52, 0.2, 52), apronMat);
  apron.position.set(0, 0.1, -2);
  root.add(apron);

  // Subtle tarmac expansion-joint lines
  const jointMat = flatMat(0x3a3f46, { roughness: 0.95 });
  for (let i = -20; i <= 20; i += 8) {
    const lineX = new THREE.Mesh(new THREE.BoxGeometry(50, 0.22, 0.12), jointMat);
    lineX.position.set(0, 0.1, i - 2);
    root.add(lineX);

    const lineZ = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 50), jointMat);
    lineZ.position.set(i, 0.1, -2);
    root.add(lineZ);
  }

  // Main Runway Strip extending behind
  const runway = new THREE.Mesh(new THREE.BoxGeometry(16, 0.18, 72), flatMat(0x41464d));
  runway.position.set(-14, 0.09, -8);
  root.add(runway);

  // --- Aircraft Showcase Anchor at Exact Origin (0, 0, 0) so Orbit Camera pivots cleanly around it ---
  const aircraftAnchor = new THREE.Group();
  aircraftAnchor.position.set(0, 0.2, 0);
  aircraftAnchor.rotation.y = 0.55; // Classic 3/4 War Thunder hangar hero angle
  root.add(aircraftAnchor);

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
    if (seq !== loadSeq) return; // Discard stale async load

    if (activeMesh) {
      aircraftAnchor.remove(activeMesh);
    }
    activeMesh = mesh;
    aircraftAnchor.add(activeMesh);
  }

  // --- Signature Red-and-White Angled Blast Deflector Baffle (War Thunder Screenshot 1!) ---
  const baffleGroup = new THREE.Group();
  baffleGroup.position.set(-3.5, 0.2, -13.5);
  baffleGroup.rotation.y = 0.22;
  root.add(baffleGroup);

  const redMat = flatMat(0x7d3230, { roughness: 0.78 });
  const whiteMat = flatMat(0xcac4b8, { roughness: 0.78 });
  const steelMat = flatMat(0x2f363e, { roughness: 0.65, metalness: 0.45 });

  for (let i = 0; i < 14; i += 1) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 3.6, 0.22),
      i % 2 === 0 ? whiteMat : redMat
    );
    panel.position.set((i - 6.5) * 1.48, 1.55, 0);
    panel.rotation.x = -0.34;
    baffleGroup.add(panel);

    if (i % 2 === 0) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.0, 0.18), steelMat);
      strut.position.set((i - 6.5) * 1.48, 1.35, -0.9);
      strut.rotation.x = 0.36;
      baffleGroup.add(strut);
    }
  }

  // --- Corrugated Aircraft Hangar Building (Background-Left) ---
  const hangarBldg = new THREE.Group();
  hangarBldg.position.set(-22, 0.2, -16);
  hangarBldg.rotation.y = 0.28;
  root.add(hangarBldg);

  const wallMat = flatMat(0x4f565e, { roughness: 0.8, metalness: 0.32 });
  const doorMat = flatMat(0x283038, { roughness: 0.75, metalness: 0.38 });
  const roofMat = flatMat(0x3a424a, { roughness: 0.75, metalness: 0.4 });

  const bldgBody = new THREE.Mesh(new THREE.BoxGeometry(16, 7.6, 18), wallMat);
  bldgBody.position.y = 3.8;
  hangarBldg.add(bldgBody);

  const bldgDoor = new THREE.Mesh(new THREE.BoxGeometry(12.5, 6.2, 0.4), doorMat);
  bldgDoor.position.set(0, 3.1, 9.05);
  hangarBldg.add(bldgDoor);

  const bldgRoof = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 18.4, 8, 1, false, 0, Math.PI), roofMat);
  bldgRoof.rotation.z = Math.PI / 2;
  bldgRoof.rotation.y = Math.PI / 2;
  bldgRoof.scale.set(1, 0.32, 1);
  bldgRoof.position.y = 7.6;
  hangarBldg.add(bldgRoof);

  // --- WWII Bomb Ordnance Row on Wooden Chocks (Right of Parked Aircraft, War Thunder style) ---
  const bombGroup = new THREE.Group();
  bombGroup.position.set(8.2, 0.2, 2.2);
  bombGroup.rotation.y = -0.35;
  root.add(bombGroup);

  const bombBodyMat = flatMat(0x525d49, { roughness: 0.7, metalness: 0.25 });
  const bombFinMat = flatMat(0x343a3e, { roughness: 0.65, metalness: 0.35 });
  const woodMat = flatMat(0x5d442d, { roughness: 0.9 });

  for (let b = 0; b < 4; b += 1) {
    const item = new THREE.Group();
    item.position.set(0, 0.34, (b - 1.5) * 1.15);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.55, 8), bombBodyMat);
    body.rotation.z = Math.PI / 2;
    item.add(body);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 8), bombBodyMat);
    nose.rotation.z = Math.PI / 2;
    nose.position.x = -1.0;
    item.add(nose);

    const fins = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.62), bombFinMat);
    fins.position.x = 0.82;
    item.add(fins);

    const chock = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.56), woodMat);
    chock.position.y = -0.27;
    item.add(chock);

    bombGroup.add(item);
  }

  // --- Pine Trees around Airfield Perimeter ---
  const treeMat = flatMat(0x2d4232, { roughness: 0.9 });
  const trunkMat = flatMat(0x4b3828, { roughness: 0.95 });
  const treePositions = [
    [-31, 4], [-34, -8], [-28, -28], [-12, -31], [4, -29], [28, -26], [33, -12], [29, 8],
  ];
  for (const [tx, tz] of treePositions) {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 2.2, 5), trunkMat);
    trunk.position.y = 1.1;
    tree.add(trunk);
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(2.3, 5.4, 6), treeMat);
    cone1.position.y = 4.4;
    tree.add(cone1);
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.2, 6), treeMat);
    cone2.position.y = 6.8;
    tree.add(cone2);
    root.add(tree);
  }

  // --- Clickable 3D Radar Command Tent (Right-Rear of Apron) ---
  const tentGroup = new THREE.Group();
  tentGroup.position.set(17.5, 0.2, -10.5);
  tentGroup.rotation.y = -0.62;
  root.add(tentGroup);

  const canvasMat = flatMat(0x64654d, { roughness: 0.92, metalness: 0.04 });
  const canvasRoofMat = flatMat(0x757459, { roughness: 0.9, metalness: 0.04 });
  const sandbagMat = flatMat(0x97866b, { roughness: 0.95 });
  const crtMat = flatMat(COLORS.hex.phosphorGreen, {
    emissive: COLORS.hex.phosphorGreen,
    emissiveIntensity: 1.4,
  });
  const lanternMat = flatMat(COLORS.hex.amberGold, {
    emissive: COLORS.hex.amberGold,
    emissiveIntensity: 1.8,
  });

  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 7.6), canvasMat);
  wallLeft.position.set(-4.0, 1.6, 0);
  tentGroup.add(wallLeft);

  const wallRight = wallLeft.clone();
  wallRight.position.x = 4.0;
  tentGroup.add(wallRight);

  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.2, 0.35), canvasMat);
  wallBack.position.set(0, 1.6, -3.7);
  tentGroup.add(wallBack);

  const roofGeo = new THREE.CylinderGeometry(0.05, 5.9, 8.2, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.scale(1.02, 0.34, 1.0);
  const roof = new THREE.Mesh(roofGeo, canvasRoofMat);
  roof.position.set(0, 4.15, 0);
  tentGroup.add(roof);

  // Map table glimpse & glowing CRT unit inside doorway
  const innerTable = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 2.2), woodMat);
  innerTable.position.set(0, 0.5, -1.3);
  tentGroup.add(innerTable);

  const innerScope = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 0.8), steelMat);
  innerScope.position.set(-1.3, 1.4, -1.6);
  tentGroup.add(innerScope);

  const innerScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), crtMat);
  innerScreen.position.set(-1.3, 1.45, -1.19);
  tentGroup.add(innerScreen);

  const crtLight = new THREE.PointLight(COLORS.hex.phosphorGreen, 3.0, 14);
  crtLight.position.set(0, 2.0, -0.4);
  tentGroup.add(crtLight);

  const lanternL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.46, 0.3), lanternMat);
  lanternL.position.set(-3.7, 2.55, 3.85);
  tentGroup.add(lanternL);
  const lanternR = lanternL.clone();
  lanternR.position.x = 3.7;
  tentGroup.add(lanternR);

  const warmLight = new THREE.PointLight(COLORS.hex.amberGold, 4.5, 22);
  warmLight.position.set(0, 3.1, 4.6);
  tentGroup.add(warmLight);

  for (let i = 0; i < 6; i += 1) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 0.7), sandbagMat);
    bag.position.set(-5.4 + i * 0.4, 0.25 + (i % 2) * 0.4, -2.3 + i * 0.7);
    bag.rotation.y = 0.4;
    tentGroup.add(bag);
  }

  // Rotating Radar Dish Tower beside Command Tent
  const towerGroup = new THREE.Group();
  towerGroup.position.set(22.5, 0.2, -17.5);
  root.add(towerGroup);

  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 2.1, 8.2, 4), steelMat);
  towerBase.position.y = 4.1;
  towerGroup.add(towerBase);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 8.9, 0);
  towerGroup.add(dishPivot);

  const dishFrame = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.5, 0.3),
    flatMat(COLORS.hex.brass, { roughness: 0.5, metalness: 0.6 })
  );
  dishPivot.add(dishFrame);

  const dishGrid = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 2.1, 0.46),
    new THREE.MeshBasicMaterial({ color: COLORS.hex.phosphorGreen, wireframe: true })
  );
  dishPivot.add(dishGrid);

  // Windsock Pole
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.0, 6), steelMat);
  sockPole.position.set(-13.5, 3.0, 9.5);
  root.add(sockPole);
  const windsock = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 2.2, 7),
    flatMat(COLORS.hex.sunsetCoral, { emissive: COLORS.hex.sunsetCoral, emissiveIntensity: 0.2 })
  );
  windsock.rotation.z = -Math.PI / 2;
  windsock.position.set(-12.3, 5.6, 9.5);
  root.add(windsock);

  // Generous invisible hitbox for Command Tent Raycaster click
  const tentHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 7.8, 11.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  tentHitbox.position.set(0, 3.6, 0.4);
  tentGroup.add(tentHitbox);

  const tentHoverRing = new THREE.Mesh(
    new THREE.RingGeometry(5.5, 6.1, 24),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  tentHoverRing.rotation.x = -Math.PI / 2;
  tentHoverRing.position.set(0, 0.14, 0.4);
  tentGroup.add(tentHoverRing);

  scene.add(root);

  let isTentHovered = false;

  function setTentHover(hovered) {
    isTentHovered = hovered;
    tentHoverRing.material.opacity = hovered ? 0.82 : 0.24;
    crtLight.intensity = hovered ? 6.0 : 3.0;
    warmLight.intensity = hovered ? 6.5 : 4.5;
  }

  function setVisible(visible) {
    // Only hide the parked showcase aircraft while flying; keep the airfield base visible in the world
    aircraftAnchor.visible = visible;
    tentHoverRing.visible = visible;
  }

  function getTentWorldPosition(target = new THREE.Vector3()) {
    return tentGroup.getWorldPosition(target).add(new THREE.Vector3(0, 4.8, 0));
  }

  function update(dt, elapsed, sweepMult = 1) {
    dishPivot.rotation.y += dt * 1.15 * sweepMult;
    windsock.rotation.y = Math.sin(elapsed * 3.1) * 0.16;

    const pulse = 1 + Math.sin(elapsed * (isTentHovered ? 6 : 2.4)) * 0.04;
    tentHoverRing.scale.setScalar(pulse);

    if (aircraftAnchor.visible && activeMesh && activeMesh.userData.propeller) {
      activeMesh.userData.propeller.rotation.z += dt * 5.2;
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
