// Asset loader with GLTFLoader normalization + clean procedural 1940s/1950s low-poly fallbacks.
// The game renders crisp flat-shaded aircraft/ships immediately, and automatically upgrades to
// CC0 .glb models when dropped into public/models/ in Phase 2.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORS } from '../config.js';

const gltfLoader = new GLTFLoader();
const modelCache = new Map();

function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0.25,
    flatShading: true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

// 1940s Prop Fighter-Bomber ("Şahin Mk.IV") — faces -Z (Three.js forward convention)
export function createProceduralPropFighter({ isAlly = false, isEnemy = false } = {}) {
  const root = new THREE.Group();

  const bodyColor = isEnemy ? 0x5c3638 : isAlly ? 0x4b5f4a : COLORS.hex.oliveDrab;
  const trimColor = isEnemy ? COLORS.hex.dangerRed : COLORS.hex.amberGold;
  const bellyColor = isEnemy ? 0x3b3d46 : 0x8fa1ad;

  const bodyMat = stdMat(bodyColor, { roughness: 0.65, metalness: 0.2 });
  const trimMat = stdMat(trimColor, { roughness: 0.5, metalness: 0.3 });
  const bellyMat = stdMat(bellyColor, { roughness: 0.7, metalness: 0.15 });
  const canopyMat = stdMat(0x284b63, {
    roughness: 0.15,
    metalness: 0.75,
    emissive: isEnemy ? 0x33080e : 0x0b2a22,
    emissiveIntensity: 0.35,
  });

  // Main fuselage (tapered cylinder along Z, nose toward -Z)
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.64, 2.5, 6), bodyMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, -1.65);
  root.add(nose);

  const midFuselage = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.96, 2.3), bodyMat);
  midFuselage.position.set(0, 0, 0.2);
  root.add(midFuselage);

  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.24, 3.1, 6), bodyMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 0.06, 2.65);
  root.add(tailBoom);

  // Nose band + spinner cone
  const cowlingBand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.38, 6), trimMat);
  cowlingBand.rotation.x = Math.PI / 2;
  cowlingBand.position.set(0, 0, -2.75);
  root.add(cowlingBand);

  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 6), trimMat);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0, -3.35);
  root.add(spinner);

  // Bubble canopy (1940s Mustang/Spitfire silhouette)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 1.55), canopyMat);
  canopy.position.set(0, 0.66, 0.35);
  root.add(canopy);

  // Dihedral main wings (slightly swept low-wing monoplane)
  const wingGeo = new THREE.BoxGeometry(4.4, 0.14, 1.48);
  const leftWing = new THREE.Mesh(wingGeo, bodyMat);
  leftWing.position.set(-2.35, -0.14, -0.35);
  leftWing.rotation.z = -0.07;
  leftWing.rotation.y = 0.08;
  root.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, bodyMat);
  rightWing.position.set(2.35, -0.14, -0.35);
  rightWing.rotation.z = 0.07;
  rightWing.rotation.y = -0.08;
  root.add(rightWing);

  // Wingtip accent stripes
  const tipGeo = new THREE.BoxGeometry(0.55, 0.16, 1.32);
  const leftTip = new THREE.Mesh(tipGeo, trimMat);
  leftTip.position.set(-4.35, -0.02, -0.18);
  root.add(leftTip);
  const rightTip = new THREE.Mesh(tipGeo, trimMat);
  rightTip.position.set(4.35, -0.02, -0.18);
  root.add(rightTip);

  // Horizontal tailplane + vertical stabilizer
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.11, 0.78), bellyMat);
  hTail.position.set(0, 0.14, 3.65);
  root.add(hTail);

  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 1.05), bodyMat);
  vTail.position.set(0, 0.76, 3.55);
  root.add(vTail);

  const rudderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.85), trimMat);
  rudderTrim.position.set(0, 1.18, 3.6);
  root.add(rudderTrim);

  // Under-belly bomb (visual detail)
  const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.25, 6), stdMat(0x2b2d32));
  bomb.rotation.x = Math.PI / 2;
  bomb.position.set(0, -0.64, -0.3);
  root.add(bomb);

  // Spinning propeller blades + semi-transparent blur disc
  const propGroup = new THREE.Group();
  propGroup.position.set(0, 0, -3.28);
  const bladeMat = stdMat(0x1e2228, { roughness: 0.4, metalness: 0.5 });
  for (let i = 0; i < 3; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.04), bladeMat);
    blade.rotation.z = (i * Math.PI * 2) / 3;
    blade.position.set(
      Math.sin((i * Math.PI * 2) / 3) * 0.65,
      Math.cos((i * Math.PI * 2) / 3) * 0.65,
      0
    );
    propGroup.add(blade);
  }
  const blurDisc = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 1.32, 18),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.warmPaper,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  propGroup.add(blurDisc);
  root.add(propGroup);

  root.userData.propeller = propGroup;
  root.userData.wingTips = [
    new THREE.Vector3(-4.55, 0, -0.15),
    new THREE.Vector3(4.55, 0, -0.15),
  ];

  return root;
}

// 1950s Swept-Wing Early Jet ("Yıldırım F-52" — Sabre / MiG-15 inspired)
export function createProceduralEarlyJet() {
  const root = new THREE.Group();

  const silverMat = stdMat(COLORS.hex.silverJet, { roughness: 0.32, metalness: 0.72 });
  const coralMat = stdMat(COLORS.hex.sunsetCoral, { roughness: 0.42, metalness: 0.35 });
  const darkMat = stdMat(0x202938, { roughness: 0.5, metalness: 0.6 });
  const canopyMat = stdMat(0x1f4959, {
    roughness: 0.12,
    metalness: 0.8,
    emissive: COLORS.hex.phosphorGreen,
    emissiveIntensity: 0.2,
  });

  // Tubular jet fuselage with open nose air intake
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 6.2, 8), silverMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 0, 0.2);
  root.add(fuselage);

  const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.09, 6, 10), coralMat);
  intakeRing.position.set(0, 0, -2.9);
  root.add(intakeRing);

  const intakeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 8), darkMat);
  intakeCore.rotation.x = Math.PI / 2;
  intakeCore.position.set(0, 0, -2.8);
  root.add(intakeCore);

  // Teardrop jet canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.5, 1.75), canopyMat);
  canopy.position.set(0, 0.62, -0.55);
  root.add(canopy);

  // Swept wings (35° sweep)
  const wingGeo = new THREE.BoxGeometry(4.6, 0.13, 1.45);
  const leftWing = new THREE.Mesh(wingGeo, silverMat);
  leftWing.position.set(-2.25, -0.1, 0.45);
  leftWing.rotation.y = 0.48;
  root.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, silverMat);
  rightWing.position.set(2.25, -0.1, 0.45);
  rightWing.rotation.y = -0.48;
  root.add(rightWing);

  // Coral nose/tail stripes
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.56, 0.7, 8), coralMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 0, -1.55);
  root.add(stripe);

  // Swept tailplane + high T-ish fin
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.75), silverMat);
  hTail.position.set(0, 0.25, 3.05);
  root.add(hTail);

  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 1.15), coralMat);
  vTail.position.set(0, 0.85, 2.85);
  vTail.rotation.x = -0.25;
  root.add(vTail);

  // Glowing afterburner cone
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 1.85, 8),
    new THREE.MeshBasicMaterial({
      color: COLORS.hex.amberGold,
      transparent: true,
      opacity: 0.85,
    })
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0, 0, 4.15);
  root.add(flame);

  root.userData.afterburner = flame;
  root.userData.wingTips = [
    new THREE.Vector3(-4.1, -0.1, 1.45),
    new THREE.Vector3(4.1, -0.1, 1.45),
  ];

  return root;
}

// Loads a .glb model from public/models/ and normalizes its size, with automatic fallback.
export async function loadModelWithFallback(url, targetSize, fallbackFactory) {
  const fallback = fallbackFactory();
  if (!url) return fallback;

  if (modelCache.has(url)) {
    return modelCache.get(url).clone(true);
  }

  try {
    const gltf = await gltfLoader.loadAsync(url);
    const scene = gltf.scene;
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = targetSize / maxDim;
    scene.scale.setScalar(scale);
    scene.position.sub(center.multiplyScalar(scale));

    const wrapper = new THREE.Group();
    wrapper.add(scene);
    modelCache.set(url, wrapper);
    return wrapper.clone(true);
  } catch {
    // Missing or optional .glb -> cleanly use procedural low-poly model
    return fallback;
  }
}
