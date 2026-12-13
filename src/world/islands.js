// Low-poly volcanic archipelago + coastal airfield island at (0, 0, 0).
// Exposes fast analytic getTerrainHeight(x, z) for 60 FPS CCIP targeting and collision checks.

import * as THREE from 'three';
import { COLORS, FLIGHT } from '../config.js';

// Deterministic archipelago layout (radius & peak height for analytic height lookups)
const ARCHIPELAGO_ISLANDS = [
  { x: -240, z: -195, radius: 74, height: 48, seed: 1.1 },
  { x: 255, z: -220, radius: 82, height: 56, seed: 2.3 },
  { x: -310, z: 165, radius: 68, height: 42, seed: 3.7 },
  { x: 285, z: 190, radius: 78, height: 52, seed: 4.5 },
  { x: -45, z: -385, radius: 92, height: 64, seed: 5.9 },
  { x: 35, z: 360, radius: 70, height: 44, seed: 6.4 },
];

export const AIRFIELD_DECK_Y = 2.6;
const AIRFIELD_RADIUS = 56;

function seededNoise(x, z, seed) {
  return (
    Math.sin(x * 0.09 + seed) * Math.cos(z * 0.08 - seed * 0.7) * 0.5 +
    Math.sin((x + z) * 0.05 + seed * 1.3) * 0.5
  );
}

// Fast analytic terrain height at any (x, z) world coordinate (water level = 0)
export function getTerrainHeight(x, z) {
  // Check central airfield island first
  const dHome = Math.hypot(x, z);
  if (dHome < AIRFIELD_RADIUS) {
    if (dHome < 36) return AIRFIELD_DECK_Y;
    const t = 1 - (dHome - 36) / (AIRFIELD_RADIUS - 36);
    return Math.max(0, t * AIRFIELD_DECK_Y);
  }

  let maxH = 0;
  for (const isl of ARCHIPELAGO_ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < isl.radius) {
      const falloff = Math.cos((d / isl.radius) * (Math.PI / 2));
      const h = Math.pow(falloff, 1.35) * isl.height;
      if (h > maxH) maxH = h;
    }
  }
  return maxH;
}

function buildVolcanicIsland(spec, rockMat, mossMat, sandMat, treeMat) {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);

  // Main rocky volcanic cone with jittered vertices for crisp low-poly look
  const geo = new THREE.ConeGeometry(spec.radius, spec.height, 9, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const hNorm = (vy + spec.height / 2) / spec.height;
    const n = seededNoise(vx + spec.x, vz + spec.z, spec.seed);
    if (hNorm > 0.05 && hNorm < 0.96) {
      pos.setX(i, vx * (1 + n * 0.24));
      pos.setZ(i, vz * (1 + n * 0.24));
      pos.setY(i, vy + n * 3.5);
    }
  }
  geo.computeVertexNormals();

  const peak = new THREE.Mesh(geo, rockMat);
  peak.position.y = spec.height / 2 - 2.5;
  group.add(peak);

  // Sandy coastal skirt
  const shore = new THREE.Mesh(
    new THREE.CylinderGeometry(spec.radius * 0.92, spec.radius * 1.06, 3.6, 10),
    sandMat
  );
  shore.position.y = 0.2;
  group.add(shore);

  // Mid-altitude mossy shoulder
  const shoulder = new THREE.Mesh(
    new THREE.ConeGeometry(spec.radius * 0.56, spec.height * 0.55, 7),
    mossMat
  );
  shoulder.position.set(spec.radius * 0.26, spec.height * 0.24, -spec.radius * 0.16);
  group.add(shoulder);

  // Handful of low-poly coastal pines
  const treeGeo = new THREE.ConeGeometry(2.6, 8.5, 5);
  for (let t = 0; t < 6; t += 1) {
    const a = spec.seed + t * 1.05;
    const r = spec.radius * (0.48 + (t % 3) * 0.12);
    const tree = new THREE.Mesh(treeGeo, treeMat);
    tree.position.set(Math.cos(a) * r, 7.5 + (t % 2) * 3, Math.sin(a) * r);
    group.add(tree);
  }

  return group;
}

export function createArchipelago(scene) {
  const root = new THREE.Group();

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x4b4244,
    roughness: 0.9,
    metalness: 0.06,
    flatShading: true,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d3b,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    color: 0x9c8265,
    roughness: 0.95,
    metalness: 0.02,
    flatShading: true,
  });
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0x2a3f2f,
    roughness: 0.88,
    flatShading: true,
  });

  // --- Central Coastal Airfield Island (Hangar home base at 0,0,0) ---
  const homeGroup = new THREE.Group();

  const baseRock = new THREE.Mesh(
    new THREE.CylinderGeometry(42, AIRFIELD_RADIUS, 6.2, 12),
    rockMat
  );
  baseRock.position.y = -0.5;
  homeGroup.add(baseRock);

  const grassTop = new THREE.Mesh(
    new THREE.CylinderGeometry(41.2, 42.2, 0.45, 12),
    mossMat
  );
  grassTop.position.y = AIRFIELD_DECK_Y - 0.22;
  homeGroup.add(grassTop);

  // Decorative coastal cliffs along the western/northern edge of the airfield island
  const cliffCoords = [
    [-27, -22, 14, 18],
    [-16, -30, 11, 13],
    [28, -24, 13, 16],
    [34, -10, 10, 11],
  ];
  for (const [cx, cz, cr, ch] of cliffCoords) {
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(cr, ch, 6), rockMat);
    cliff.position.set(cx, AIRFIELD_DECK_Y + ch * 0.35, cz);
    cliff.rotation.y = cx * 0.2;
    homeGroup.add(cliff);
  }

  root.add(homeGroup);

  // Surrounding volcanic islands
  for (const spec of ARCHIPELAGO_ISLANDS) {
    root.add(buildVolcanicIsland(spec, rockMat, mossMat, sandMat, treeMat));
  }

  // Subtle glowing tactical combat-zone perimeter ring on the ocean surface
  const boundaryRing = new THREE.Mesh(
    new THREE.RingGeometry(FLIGHT.combatZoneMaxRadius - 2.5, FLIGHT.combatZoneMaxRadius, 72),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.phosphorGreen,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  boundaryRing.rotation.x = -Math.PI / 2;
  boundaryRing.position.y = 0.6;
  root.add(boundaryRing);

  scene.add(root);

  return {
    root,
    islands: ARCHIPELAGO_ISLANDS,
    boundaryRing,
    getTerrainHeight,
  };
}
