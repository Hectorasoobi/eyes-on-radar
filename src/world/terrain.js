// Massive Coastal Mainland Continent with Nearest-Neighbor PS1 Ground Textures
// and Gouraud Biome Shading across valleys, alpine peaks, inland airfield, and instanced forests.

import * as THREE from 'three';
import { WORLD } from '../config.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

export const AIRFIELD_POS = { x: WORLD.airfieldPos.x, z: WORLD.airfieldPos.z };
export const AIRFIELD_Y = WORLD.airfieldY;

// Winding coastline dividing Western Mainland from the Eastern Coastal Bay
export function coastX(z) {
  return 235 + Math.sin(z * 0.0042) * 105 + Math.cos(z * 0.0095) * 48;
}

// Fast analytic terrain height at any (x, z) world coordinate (water level = 0)
export function getTerrainHeight(x, z) {
  const cx = coastX(z);
  const distInland = cx - x; // Positive = inland, Negative = bay water

  if (distInland <= -55) {
    return -12;
  }

  const coastBlend = THREE.MathUtils.smoothstep(distInland, -55, 110);
  if (coastBlend <= 0.01) return -12;

  const rolling =
    Math.sin(x * 0.0055 + 0.7) * Math.cos(z * 0.0052 - 0.4) * 24 +
    Math.sin((x - z) * 0.011) * 12 +
    Math.cos(x * 0.022 + z * 0.018) * 5;

  const mountainMask =
    THREE.MathUtils.smoothstep(-x, -40, 460) * 0.55 +
    THREE.MathUtils.smoothstep(-z, 40, 520) * 0.65;
  const ridge =
    Math.abs(Math.sin(x * 0.0062 - z * 0.0048)) * 78 +
    Math.abs(Math.cos(x * 0.012 + z * 0.009)) * 34;

  let height = -10 + coastBlend * (28 + rolling + mountainMask * ridge);

  if (z > 420) {
    const southFade = 1 - THREE.MathUtils.smoothstep(z, 420, 760);
    height = THREE.MathUtils.lerp(-10, height, southFade);
  }

  // Flatten the Inland Combat Airfield Plateau smoothly around (-240, -80)
  const dAirfield = Math.hypot(x - AIRFIELD_POS.x, z - AIRFIELD_POS.z);
  if (dAirfield < 185) {
    const t = 1 - THREE.MathUtils.smoothstep(dAirfield, 95, 185);
    height = THREE.MathUtils.lerp(height, AIRFIELD_Y, t);
  }

  return height;
}

function getBiomeColor(h) {
  if (h < 0.8) return new THREE.Color(0xa69878); // Submerged sandbar
  if (h < 4.5) return new THREE.Color(0xd2c09a); // Sandy coastline
  if (h < 34) return new THREE.Color(0x587846); // Lush valley grass
  if (h < 68) return new THREE.Color(0x7c6d48); // Autumn highland slope
  if (h < 108) return new THREE.Color(0x696c74); // Alpine granite rock
  return new THREE.Color(0xe6eef6); // Snow-capped peaks
}

export function createMainlandWorld(scene) {
  const root = new THREE.Group();
  root.visible = false;

  const tex = getPsxTextures();
  const terrainMap = tex.terrainDetail.clone();
  terrainMap.repeat.set(44, 44);
  terrainMap.needsUpdate = true;

  // 1. Massive 2600x2600 Mainland Terrain Mesh (Gouraud biome shading + coarse PS1 ground texels!)
  const geo = new THREE.PlaneGeometry(2600, 2600, 128, 128);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const col = getBiomeColor(y);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: terrainMap,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: false,
    })
  );
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  root.add(terrainMesh);

  // 2. Visible Inland Combat Airfield at (-240, 22, -80)
  const base = new THREE.Group();
  base.position.set(AIRFIELD_POS.x, AIRFIELD_Y + 0.15, AIRFIELD_POS.z);

  const runwayTex = tex.concreteApron.clone();
  runwayTex.repeat.set(2, 10);
  runwayTex.needsUpdate = true;
  const runwayMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x4b515a,
      map: runwayTex,
      roughness: 0.94,
      flatShading: false,
    })
  );
  const runway = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 134), runwayMat);
  base.add(runway);

  const stripeMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.88 })
  );
  for (let sz = -52; sz <= 52; sz += 14) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.34, 6.5), stripeMat);
    stripe.position.set(0, 0, sz);
    base.add(stripe);
  }

  const hangarMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x5c6672,
      map: tex.militaryProp,
      roughness: 0.86,
      flatShading: false,
    })
  );
  const hangar1 = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 22), hangarMat);
  hangar1.position.set(-22, 3.7, -18);
  base.add(hangar1);

  const hangar2 = hangar1.clone();
  hangar2.position.set(-22, 3.7, 14);
  base.add(hangar2);

  root.add(base);

  // 3. Instanced Low-Poly Pine & Autumn Forests across Mainland Valleys (2 Draw Calls!)
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 2.8, 5);
  trunkGeo.translate(0, 1.4, 0);
  const crownGeo = new THREE.ConeGeometry(2.7, 8.2, 6);
  crownGeo.translate(0, 6.2, 0);

  const trunkMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x564130,
      map: tex.woodPlanks,
      roughness: 0.95,
      flatShading: false,
    })
  );
  const crownMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.foliagePixel,
      roughness: 0.9,
      flatShading: false,
    })
  );

  const treeTransforms = [];
  const treeColors = [];
  const greenPalette = [
    new THREE.Color(0x365838),
    new THREE.Color(0x466b43),
    new THREE.Color(0x886036),
    new THREE.Color(0x9a4f30),
  ];

  for (let i = 0; i < 650 && treeTransforms.length < 340; i += 1) {
    const rx = Math.sin(i * 12.9898) * 43758.5453;
    const rz = Math.sin(i * 78.233) * 24634.6345;
    const tx = -950 + (rx - Math.floor(rx)) * 1220;
    const tz = -950 + (rz - Math.floor(rz)) * 1650;

    if (Math.hypot(tx - AIRFIELD_POS.x, tz - AIRFIELD_POS.z) < 120) continue;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 7 || ty > 58) continue;

    const scale = 0.85 + ((i * 7) % 5) * 0.14;
    const dummy = new THREE.Object3D();
    dummy.position.set(tx, ty - 0.3, tz);
    dummy.rotation.y = (i * 1.7) % (Math.PI * 2);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    treeTransforms.push(dummy.matrix.clone());
    treeColors.push(greenPalette[i % greenPalette.length]);
  }

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeTransforms.length);
  for (let i = 0; i < treeTransforms.length; i += 1) {
    trunkInst.setMatrixAt(i, treeTransforms[i]);
    crownInst.setMatrixAt(i, treeTransforms[i]);
    crownInst.setColorAt(i, treeColors[i]);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;

  root.add(trunkInst);
  root.add(crownInst);

  scene.add(root);

  function setVisible(visible) {
    root.visible = visible;
  }

  return {
    root,
    setVisible,
    getTerrainHeight,
  };
}
