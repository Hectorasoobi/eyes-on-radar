// War Thunder-style 1940s Coastal Airfield Hangar sitting at (0, AIRFIELD_DECK_Y, 0).
// Displays the player's selected aircraft on the tarmac right beside a clickable 3D Radar Command Tent
// with glowing CRT consoles inside, warm brass lanterns, sandbags, windsock, and rotating dish tower.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { AIRFIELD_DECK_Y } from '../world/islands.js';
import { createProceduralEarlyJet, createProceduralPropFighter } from '../core/assets.js';

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.15,
    flatShading: true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

export function createHangarScene(scene) {
  const root = new THREE.Group();
  root.position.set(0, AIRFIELD_DECK_Y, 0);

  // --- Concrete Runway & Apron ---
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.18, 66),
    flatMat(0x3a404a, { roughness: 0.92, metalness: 0.05 })
  );
  runway.position.set(-4, 0.09, 2);
  root.add(runway);

  // Runway dashed centerline markings
  const stripeMat = flatMat(0xd6cfc0, { roughness: 0.85 });
  for (let z = -24; z <= 28; z += 8) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 3.8), stripeMat);
    stripe.position.set(-4, 0.1, z);
    root.add(stripe);
  }

  // Apron pad next to the Radar Tent
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.16, 22),
    flatMat(0x464b54, { roughness: 0.9 })
  );
  apron.position.set(11, 0.08, -4);
  root.add(apron);

  // --- Aircraft Showcase Pedestal (War Thunder center focus) ---
  const aircraftAnchor = new THREE.Group();
  aircraftAnchor.position.set(-3.5, 1.55, 2);
  aircraftAnchor.rotation.y = -0.35;
  root.add(aircraftAnchor);

  const aircraftMeshes = {
    sahin_mk4: createProceduralPropFighter(),
    yildirim_f52: createProceduralEarlyJet(),
  };

  // Add subtle landing gear struts to hangar display meshes
  const gearMat = flatMat(0x22262c, { roughness: 0.6, metalness: 0.4 });
  Object.values(aircraftMeshes).forEach((mesh) => {
    const leftGear = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.15, 5), gearMat);
    leftGear.position.set(-1.35, -0.85, -0.5);
    mesh.add(leftGear);
    const rightGear = leftGear.clone();
    rightGear.position.x = 1.35;
    mesh.add(rightGear);
    const leftWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 8), gearMat);
    leftWheel.rotation.z = Math.PI / 2;
    leftWheel.position.set(-1.35, -1.4, -0.5);
    mesh.add(leftWheel);
    const rightWheel = leftWheel.clone();
    rightWheel.position.x = 1.35;
    mesh.add(rightWheel);
  });

  let activeAircraftId = 'sahin_mk4';
  aircraftAnchor.add(aircraftMeshes[activeAircraftId]);

  // --- Clickable 3D Radar Command Tent (inspired directly by hangar-poster.jpg!) ---
  const tentGroup = new THREE.Group();
  tentGroup.position.set(12.5, 0, -5.5);
  tentGroup.rotation.y = -0.55;
  root.add(tentGroup);

  const canvasMat = flatMat(0x6c6b53, { roughness: 0.92, metalness: 0.04 });
  const canvasRoofMat = flatMat(0x7c795e, { roughness: 0.9, metalness: 0.04 });
  const darkWoodMat = flatMat(0x4c3a28, { roughness: 0.88 });
  const sandbagMat = flatMat(0x9a896d, { roughness: 0.95 });
  const crtMat = flatMat(COLORS.hex.phosphorGreen, {
    emissive: COLORS.hex.phosphorGreen,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const lanternMat = flatMat(COLORS.hex.amberGold, {
    emissive: COLORS.hex.amberGold,
    emissiveIntensity: 1.8,
  });

  // Tent walls (left, right, back — open front reveals glowing green CRT scopes!)
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 7.6), canvasMat);
  wallLeft.position.set(-4.0, 1.6, 0);
  tentGroup.add(wallLeft);

  const wallRight = wallLeft.clone();
  wallRight.position.x = 4.0;
  tentGroup.add(wallRight);

  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.2, 0.35), canvasMat);
  wallBack.position.set(0, 1.6, -3.7);
  tentGroup.add(wallBack);

  // Pitched canvas roof (triangular prism)
  const roofGeo = new THREE.CylinderGeometry(0.05, 5.9, 8.2, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.scale(1.02, 0.34, 1.0);
  const roof = new THREE.Mesh(roofGeo, canvasRoofMat);
  roof.position.set(0, 4.15, 0);
  tentGroup.add(roof);

  // Glowing 1940s CRT Radar Desk inside the tent
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 1.4), flatMat(0x283238));
  desk.position.set(0, 0.55, -1.6);
  tentGroup.add(desk);

  const scope1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.85), flatMat(0x1f282d));
  scope1.position.set(-1.1, 1.55, -1.7);
  tentGroup.add(scope1);
  const screen1 = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.65), crtMat);
  screen1.position.set(-1.1, 1.58, -1.26);
  tentGroup.add(screen1);

  const scope2 = scope1.clone();
  scope2.position.set(1.0, 1.55, -1.7);
  tentGroup.add(scope2);
  const screen2 = screen1.clone();
  screen2.position.set(1.0, 1.58, -1.26);
  tentGroup.add(screen2);

  // Interior CRT green glow light + exterior warm doorway lanterns
  const crtLight = new THREE.PointLight(COLORS.hex.phosphorGreen, 3.2, 14);
  crtLight.position.set(0, 2.0, -0.5);
  tentGroup.add(crtLight);

  const lanternLeft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.32), lanternMat);
  lanternLeft.position.set(-3.7, 2.55, 3.85);
  tentGroup.add(lanternLeft);
  const lanternRight = lanternLeft.clone();
  lanternRight.position.x = 3.7;
  tentGroup.add(lanternRight);

  const warmLight = new THREE.PointLight(COLORS.hex.amberGold, 4.2, 22);
  warmLight.position.set(0, 3.1, 4.8);
  tentGroup.add(warmLight);

  // Crates, fuel barrels, and sandbags around the tent
  const barrelMat = flatMat(0x304252, { roughness: 0.6, metalness: 0.4 });
  [
    [-5.2, 0.75, 2.8],
    [-5.9, 0.75, 1.8],
    [5.2, 0.75, 3.2],
  ].forEach(([bx, by, bz]) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.45, 7), barrelMat);
    barrel.position.set(bx, by, bz);
    tentGroup.add(barrel);
  });

  [
    [5.1, 0.65, 1.2],
    [5.6, 0.65, -0.4],
  ].forEach(([cx, cy, cz]) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 1.3), darkWoodMat);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = 0.25;
    tentGroup.add(crate);
  });

  for (let i = 0; i < 6; i += 1) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.75), sandbagMat);
    bag.position.set(-5.8 + i * 0.4, 0.28 + (i % 2) * 0.42, -2.5 + i * 0.7);
    bag.rotation.y = 0.4;
    tentGroup.add(bag);
  }

  // --- Rotating 1940s Radar Dish Tower right behind the Command Tent ---
  const towerGroup = new THREE.Group();
  towerGroup.position.set(16.8, 0, -13.5);
  root.add(towerGroup);

  const towerMat = flatMat(0x3c454e, { roughness: 0.6, metalness: 0.5 });
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 8.5, 4), towerMat);
  towerBase.position.y = 4.25;
  towerGroup.add(towerBase);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 9.2, 0);
  towerGroup.add(dishPivot);

  const dishFrame = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.6, 0.35),
    flatMat(COLORS.hex.brass, { roughness: 0.5, metalness: 0.6 })
  );
  dishPivot.add(dishFrame);

  const dishGrid = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 2.2, 0.5),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      wireframe: true,
    })
  );
  dishPivot.add(dishGrid);

  // --- Windsock Pole beside Runway ---
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 6), towerMat);
  sockPole.position.set(6.5, 3.1, -11);
  root.add(sockPole);

  const windsock = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 2.4, 7),
    flatMat(COLORS.hex.sunsetCoral, { emissive: COLORS.hex.sunsetCoral, emissiveIntensity: 0.25 })
  );
  windsock.rotation.z = -Math.PI / 2;
  windsock.position.set(7.8, 5.8, -11);
  root.add(windsock);

  // Invisible generous hit box around the Radar Tent + Dish for effortless Raycaster clicks!
  const tentHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 7.5, 11.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  tentHitbox.position.set(0, 3.4, 0.5);
  tentHitbox.userData.interactive = 'radar_tent';
  tentGroup.add(tentHitbox);

  // Glowing green hover outline ring around the tent entrance
  const tentHoverRing = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 6.2, 24),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  tentHoverRing.rotation.x = -Math.PI / 2;
  tentHoverRing.position.set(0, 0.14, 0.5);
  tentGroup.add(tentHoverRing);

  scene.add(root);

  let isTentHovered = false;

  function setAircraft(aircraftId) {
    if (!aircraftMeshes[aircraftId] || aircraftId === activeAircraftId) return;
    aircraftAnchor.remove(aircraftMeshes[activeAircraftId]);
    activeAircraftId = aircraftId;
    aircraftAnchor.add(aircraftMeshes[activeAircraftId]);
  }

  function setTentHover(hovered) {
    isTentHovered = hovered;
    tentHoverRing.material.opacity = hovered ? 0.85 : 0.26;
    crtLight.intensity = hovered ? 6.0 : 3.2;
    warmLight.intensity = hovered ? 6.5 : 4.2;
  }

  function setVisible(visible) {
    // Keep runway & tent visible in the world even during flight so you can fly over your own base!
    // Only hide the parked display aircraft while the player is flying it in the air.
    aircraftAnchor.visible = visible;
    tentHoverRing.visible = visible;
  }

  function getTentWorldPosition(target = new THREE.Vector3()) {
    return tentGroup.getWorldPosition(target).add(new THREE.Vector3(0, 4.6, 0));
  }

  function getAircraftWorldPosition(target = new THREE.Vector3()) {
    return aircraftAnchor.getWorldPosition(target);
  }

  function update(dt, elapsed, sweepMult = 1) {
    // Spin the coastal radar dish tower!
    dishPivot.rotation.y += dt * 1.1 * sweepMult;

    // Gentle windsock flutter
    windsock.rotation.y = Math.sin(elapsed * 3.1) * 0.16;

    // Hover ring pulse
    const pulse = 1 + Math.sin(elapsed * (isTentHovered ? 6 : 2.5)) * 0.04;
    tentHoverRing.scale.setScalar(pulse);

    // Idle propeller / jet heat flicker on the display plane
    const mesh = aircraftMeshes[activeAircraftId];
    if (aircraftAnchor.visible) {
      if (mesh.userData.propeller) {
        mesh.userData.propeller.rotation.z += dt * 6.5;
      }
      if (mesh.userData.afterburner) {
        mesh.userData.afterburner.scale.set(0.65, 0.35 + Math.sin(elapsed * 20) * 0.08, 0.65);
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
    getAircraftWorldPosition,
    update,
  };
}
