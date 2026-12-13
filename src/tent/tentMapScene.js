// 3D Interior of the 1940s Airfield Command Tent located at TENT_ORIGIN (0, -140, 0).
// Renders a weathered dark-oak wooden map table with nearest-neighbor canvas textures
// and the live sweeping tactical radar chart laid flat across the tabletop.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { TENT_ORIGIN } from '../flight/cameraRig.js';
import { getPsxTextures } from '../vfx/psxTextures.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

function psxMat(color, map = null, opts = {}) {
  return applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color,
      map,
      roughness: opts.roughness ?? 0.88,
      metalness: opts.metalness ?? 0.08,
      flatShading: false,
      side: opts.side ?? THREE.FrontSide,
    }),
    { snap: opts.snap !== false }
  );
}

export function createTentMapScene(scene, radarCanvas) {
  const root = new THREE.Group();
  root.position.copy(TENT_ORIGIN);
  root.visible = false;

  const tex = getPsxTextures();
  const canvasTex = tex.tentCanvas.clone();
  canvasTex.repeat.set(6, 4);
  canvasTex.needsUpdate = true;

  const oakTex = tex.woodPlanks.clone();
  oakTex.repeat.set(4, 3);
  oakTex.needsUpdate = true;

  // --- Enclosed 1940s Canvas Tent Walls ---
  const tentCanvasMat = psxMat(0x4a5040, canvasTex, {
    roughness: 0.96,
    side: THREE.BackSide,
  });
  const tentShell = new THREE.Mesh(new THREE.BoxGeometry(30, 16, 26), tentCanvasMat);
  tentShell.position.set(0, 6.0, 0);
  root.add(tentShell);

  const beamMat = psxMat(0x443223, tex.woodPlanks, { roughness: 0.92 });
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 25), beamMat);
  ridgeBeam.position.set(0, 11.2, 0);
  root.add(ridgeBeam);

  // --- Weathered Dark-Oak Command Map Table ---
  const oakMat = psxMat(0x694930, oakTex, { roughness: 0.86, metalness: 0.05 });
  const darkOakMat = psxMat(0x452e1d, tex.woodPlanks, { roughness: 0.9 });
  const brassMat = psxMat(COLORS.hex.brass, tex.militaryProp, { roughness: 0.5, metalness: 0.55 });
  const steelMat = psxMat(0x313c46, tex.militaryProp, { roughness: 0.65, metalness: 0.4 });

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.55, 12.0), oakMat);
  tableTop.position.set(0, 0, 0);
  root.add(tableTop);

  const rimFront = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.68, 0.35), darkOakMat);
  rimFront.position.set(0, -0.04, 6.05);
  root.add(rimFront);
  const rimBack = rimFront.clone();
  rimBack.position.z = -6.05;
  root.add(rimBack);
  const rimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.68, 12.4), darkOakMat);
  rimLeft.position.set(-9.05, -0.04, 0);
  root.add(rimLeft);
  const rimRight = rimLeft.clone();
  rimRight.position.x = 9.05;
  root.add(rimRight);

  for (let i = -2; i <= 2; i += 1) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.57, 0.04), darkOakMat);
    seam.position.set(0, 0, i * 2.1);
    root.add(seam);
  }

  [
    [-8.0, -3.2, -5.0],
    [8.0, -3.2, -5.0],
    [-8.0, -3.2, 5.0],
    [8.0, -3.2, 5.0],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.75, 6.0, 0.75), darkOakMat);
    leg.position.set(lx, ly, lz);
    root.add(leg);
  });

  // --- Laid-Flat Tactical Map Sheet (NearestFilter crisp bitmap; snap disabled for accurate UV hitTest) ---
  const mapTexture = new THREE.CanvasTexture(radarCanvas);
  mapTexture.colorSpace = THREE.SRGBColorSpace;
  mapTexture.minFilter = THREE.NearestFilter;
  mapTexture.magFilter = THREE.NearestFilter;
  mapTexture.generateMipmaps = false;
  mapTexture.anisotropy = 1;

  const mapMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      map: mapTexture,
      roughness: 0.82,
      metalness: 0.04,
    }),
    { snap: false }
  );

  const mapPlane = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 9.5), mapMat);
  mapPlane.rotation.x = -Math.PI / 2;
  mapPlane.position.set(0.4, 0.3, 0);
  root.add(mapPlane);

  [
    [-5.9, 0.38, -4.4],
    [6.7, 0.38, -4.4],
    [-5.9, 0.38, 4.4],
    [6.7, 0.38, 4.4],
  ].forEach(([wx, wy, wz]) => {
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 8), brassMat);
    weight.position.set(wx, wy, wz);
    root.add(weight);
  });

  const radioBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 3.4), steelMat);
  radioBox.position.set(-7.3, 0.92, -1.4);
  radioBox.rotation.y = 0.16;
  root.add(radioBox);

  const dial1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), brassMat);
  dial1.rotation.z = Math.PI / 2;
  dial1.position.set(-6.22, 0.95, -0.8);
  root.add(dial1);

  const dial2 = dial1.clone();
  dial2.position.z = -1.7;
  root.add(dial2);

  const powerLedMat = new THREE.MeshBasicMaterial({ color: COLORS.hex.phosphorGreen });
  const powerLed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), powerLedMat);
  powerLed.position.set(-6.22, 1.32, -2.2);
  root.add(powerLed);

  const ruler = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 4.2), brassMat);
  ruler.position.set(7.6, 0.32, 1.4);
  ruler.rotation.y = -0.22;
  root.add(ruler);

  const folder = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.12, 2.3),
    psxMat(0x9b8466, tex.militaryProp)
  );
  folder.position.set(-7.3, 0.34, 2.9);
  folder.rotation.y = -0.14;
  root.add(folder);

  // --- Overhead Warm Brass Lamp illuminating the Wooden Map Table ---
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.5, 6), steelMat);
  cord.position.set(0, 9.6, 0);
  root.add(cord);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 1.1, 12, 1, true),
    psxMat(0x2d3c33, tex.militaryProp)
  );
  shade.position.set(0, 6.7, 0);
  root.add(shade);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe4a8 })
  );
  bulb.position.set(0, 6.3, 0);
  root.add(bulb);

  const tableLamp = new THREE.PointLight(0xffd28e, 46, 32, 1.4);
  tableLamp.position.set(0, 6.0, 0.5);
  root.add(tableLamp);

  const tentFill = new THREE.PointLight(0x8aa8c8, 13, 28, 1.5);
  tentFill.position.set(-4, 7.5, 6);
  root.add(tentFill);

  scene.add(root);

  function setPowerLed(isOn) {
    powerLedMat.color.setHex(isOn ? COLORS.hex.phosphorGreen : COLORS.hex.dangerRed);
  }

  function setVisible(visible) {
    root.visible = visible;
  }

  function update(elapsed) {
    if (!root.visible) return;
    mapTexture.needsUpdate = true;
    tableLamp.intensity = 45 + Math.sin(elapsed * 7.3) * 1.2;
  }

  return {
    root,
    mapPlane,
    setPowerLed,
    setVisible,
    update,
  };
}
