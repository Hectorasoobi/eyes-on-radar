// 3D Interior Command Bunker / Tent Tactical Console at TENT_ORIGIN (0, -140, 0).
// Blends our live sweeping parchment tactical chart with the gritty 1940s
// "Strike from the Skies" riveted olive-drab steel console aesthetic:
// - Left/Main Recessed Map Bay with bolted frame & corner clamps
// - Right-Side Industrial Control Panel: interactive 3-prong mechanical knife-switch,
//   caged pilot lamps, and 3 recessed vintage analog dial/meter gauges with live quivering needles
// - Moody warm overhead bunker spotlight + dark shadowed room periphery.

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
      roughness: opts.roughness ?? 0.78,
      metalness: opts.metalness ?? 0.25,
      flatShading: false,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
    }),
    { snap: opts.snap !== false }
  );
}

function makeAnalogDialTexture(title, unit, isRect = false) {
  const w = isRect ? 256 : 160;
  const h = isRect ? 128 : 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Weathered sepia-cream vintage dial face
  ctx.fillStyle = '#ddd0b2';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, isRect ? h * 0.85 : h * 0.5, 10, w * 0.5, h * 0.5, w * 0.65);
  grad.addColorStop(0, 'rgba(255, 248, 226, 0.25)');
  grad.addColorStop(1, 'rgba(58, 42, 26, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#241c14';
  ctx.fillStyle = '#241c14';
  if (isRect) {
    const cx = w * 0.5;
    const cy = h * 0.98;
    const rad = h * 0.74;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();

    for (let i = 0; i <= 12; i += 1) {
      const a = Math.PI * 1.18 + (i / 12) * Math.PI * 0.64;
      const inner = i % 3 === 0 ? rad - 13 : rad - 8;
      ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      ctx.stroke();
    }
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, h * 0.56);
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#7c2b1e';
    ctx.fillText(unit, cx, h * 0.74);
  } else {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = w * 0.41;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i <= 16; i += 1) {
      const a = Math.PI * 0.75 + (i / 16) * Math.PI * 1.5;
      const inner = i % 4 === 0 ? rad - 12 : rad - 7;
      ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      ctx.stroke();
    }
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy - 12);
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#6c2a1e';
    ctx.fillText(unit, cx, cy + 28);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createTentMapScene(scene, radarCanvas) {
  const root = new THREE.Group();
  root.position.copy(TENT_ORIGIN);
  root.visible = false;

  const tex = getPsxTextures();
  const canvasTex = tex.tentCanvas.clone();
  canvasTex.repeat.set(6, 4);
  canvasTex.needsUpdate = true;

  const floorTex = tex.woodPlanks.clone();
  floorTex.repeat.set(7, 6);
  floorTex.needsUpdate = true;

  const metalTex = tex.aircraftMetal.clone();
  metalTex.repeat.set(4, 3);
  metalTex.needsUpdate = true;

  let powerIsOn = true;

  // --- 1. Dark Gritty Bunker / Command Tent Shell & Planked Concrete Floor ---
  const bunkerWallMat = psxMat(0x232824, canvasTex, {
    roughness: 0.96,
    metalness: 0.04,
    side: THREE.BackSide,
  });
  const tentShell = new THREE.Mesh(new THREE.BoxGeometry(32, 16, 28), bunkerWallMat);
  tentShell.position.set(0, 4.6, 0);
  root.add(tentShell);

  const floorMat = psxMat(0x252824, floorTex, { roughness: 0.94, metalness: 0.06, snap: false });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(32, 28), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -3.4;
  root.add(floorMesh);

  const rafterMat = psxMat(0x2b241d, tex.woodPlanks, { roughness: 0.92, metalness: 0.05 });
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 26), rafterMat);
  ridgeBeam.position.set(0, 14.5, -10.5);
  root.add(ridgeBeam);

  // --- 2. Heavy Riveted Olive-Drab Steel Tactical Console (snap: false for sharp 450p industrial lines) ---
  const oliveSteelMat = psxMat(0x414a39, metalTex, {
    roughness: 0.68,
    metalness: 0.44,
    snap: false,
  });
  const darkIronMat = psxMat(0x23282a, tex.militaryProp, {
    roughness: 0.56,
    metalness: 0.58,
    snap: false,
  });
  const rivetMat = psxMat(0x181c1d, null, { roughness: 0.45, metalness: 0.72, snap: false });
  const brassMat = psxMat(COLORS.hex.brass, tex.militaryProp, {
    roughness: 0.38,
    metalness: 0.78,
    snap: false,
  });
  const steelBladeMat = psxMat(0xbcc6cc, null, {
    roughness: 0.28,
    metalness: 0.88,
    snap: false,
  });
  const bakeliteMat = psxMat(0x281814, null, { roughness: 0.48, metalness: 0.12, snap: false });

  // Main unified console chassis (X: -9.1 .. +9.2, Z: -5.2 .. +5.2)
  const consoleChassis = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.85, 10.6), oliveSteelMat);
  consoleChassis.position.set(0.1, -0.25, 0);
  root.add(consoleChassis);

  const lowerApron = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.65, 9.8), darkIronMat);
  lowerApron.position.set(0.1, -0.95, 0);
  root.add(lowerApron);

  // Heavy steel console legs grounded to bunker floor (y = -3.4)
  for (const [lx, lz] of [
    [-8.2, -4.3],
    [8.4, -4.3],
    [-8.2, 4.3],
    [8.4, 4.3],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.0, 0.85), darkIronMat);
    leg.position.set(lx, -1.9, lz);
    root.add(leg);
  }

  // --- 3. Left/Main Recessed Map Bay (X: -8.6 .. +4.4) ---
  // Raised olive-steel perimeter bezels forming recessed frame around parchment map
  const mapBed = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.16, 9.4), darkIronMat);
  mapBed.position.set(-2.1, 0.2, 0);
  root.add(mapBed);

  const bezelTop = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.44, 0.56), oliveSteelMat);
  bezelTop.position.set(-2.1, 0.36, -4.82);
  root.add(bezelTop);
  const bezelBot = bezelTop.clone();
  bezelBot.position.z = 4.82;
  root.add(bezelBot);

  const bezelLeft = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 10.2), oliveSteelMat);
  bezelLeft.position.set(-8.62, 0.36, 0);
  root.add(bezelLeft);
  const spineDivider = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 10.2), darkIronMat);
  spineDivider.position.set(4.35, 0.41, 0);
  root.add(spineDivider);

  // Tactile steel rivets along the frame
  const rivetGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 6);
  for (let rx = -8.2; rx <= 8.6; rx += 1.4) {
    for (const rz of [-4.82, 4.82]) {
      const rv = new THREE.Mesh(rivetGeo, rivetMat);
      rv.position.set(rx, 0.6, rz);
      root.add(rv);
    }
  }
  for (let rz = -3.8; rz <= 3.8; rz += 1.52) {
    for (const rx of [-8.62, 4.35, 8.95]) {
      const rv = new THREE.Mesh(rivetGeo, rivetMat);
      rv.position.set(rx, 0.66, rz);
      root.add(rv);
    }
  }

  // Laid-Flat Tactical Parchment Map Sheet (snap: false for pixel-accurate UV raycast)
  const mapTexture = new THREE.CanvasTexture(radarCanvas);
  mapTexture.colorSpace = THREE.SRGBColorSpace;
  mapTexture.minFilter = THREE.LinearMipmapLinearFilter;
  mapTexture.magFilter = THREE.LinearFilter;
  mapTexture.generateMipmaps = true;
  mapTexture.anisotropy = 8;

  const mapMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      map: mapTexture,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    { snap: false }
  );

  const mapPlane = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 8.75), mapMat);
  mapPlane.rotation.x = -Math.PI / 2;
  mapPlane.position.set(-2.1, 0.295, 0);
  root.add(mapPlane);

  // Bolted gunmetal corner clamps holding the parchment chart flat
  for (const [cx, cz] of [
    [-7.95, -4.15],
    [3.75, -4.15],
    [-7.95, 4.15],
    [3.75, 4.15],
  ]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.44), darkIronMat);
    clamp.position.set(cx, 0.33, cz);
    root.add(clamp);
  }

  // --- 4. Right-Side Industrial Control Panel (X: +4.65 .. +8.95) ---
  const panelDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.36, 9.8), oliveSteelMat);
  panelDeck.position.set(6.85, 0.34, 0);
  root.add(panelDeck);

  // Right outer bezel
  const bezelRight = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.54, 10.2), oliveSteelMat);
  bezelRight.position.set(8.95, 0.41, 0);
  root.add(bezelRight);

  // 4A. Top Bank (z = -2.2): Chunky 3-Prong Mechanical Knife-Switch + Indicator Lamps
  const switchBase = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.22, 2.85), bakeliteMat);
  switchBase.position.set(6.75, 0.62, -2.2);
  root.add(switchBase);

  // 3 parallel brass contact jaw clips & hinge posts
  for (const sx of [-0.75, 0, 0.75]) {
    const hingePost = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 0.22), brassMat);
    hingePost.position.set(6.75 + sx, 0.84, -1.25);
    root.add(hingePost);

    const jawClip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.26), brassMat);
    jawClip.position.set(6.75 + sx, 0.88, -2.95);
    root.add(jawClip);
  }

  // Articulated 3-prong blade lever pivoting smoothly ON (-0.58) <-> OFF (+0.58)
  const knifeSwitchPivot = new THREE.Group();
  knifeSwitchPivot.position.set(6.75, 0.88, -1.25);
  knifeSwitchPivot.rotation.x = -0.58; // Starts ON, closed into jaws
  root.add(knifeSwitchPivot);

  for (const sx of [-0.75, 0, 0.75]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.82, 0.18), steelBladeMat);
    blade.position.set(sx, 0.91, 0);
    knifeSwitchPivot.add(blade);
  }
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.25, 10), bakeliteMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 1.82, 0);
  knifeSwitchPivot.add(crossbar);

  const gripCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.8, 10), bakeliteMat);
  gripCap.rotation.x = Math.PI / 2;
  gripCap.position.set(0, 2.05, 0.35);
  knifeSwitchPivot.add(gripCap);

  // Raycast hitbox around the 3-prong knife switch so clicking toggles Radar Power directly
  const switchHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 2.6, 3.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  switchHitbox.position.set(6.75, 1.4, -2.1);
  root.add(switchHitbox);

  // Vintage Caged Pilot Lamps flanking the Knife Switch
  const greenLampMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.24, 1.0, 0.48).multiplyScalar(2.4),
    toneMapped: false,
  });
  const redLampMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.35, 0.12, 0.1),
    toneMapped: false,
  });
  const greenHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.2, 10), darkIronMat);
  greenHousing.position.set(5.45, 0.6, -4.05);
  root.add(greenHousing);
  const greenLens = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), greenLampMat);
  greenLens.position.set(5.45, 0.72, -4.05);
  root.add(greenLens);

  const redHousing = greenHousing.clone();
  redHousing.position.set(8.05, 0.6, -4.05);
  root.add(redHousing);
  const redLens = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), redLampMat);
  redLens.position.set(8.05, 0.72, -4.05);
  root.add(redLens);

  const statusLampLight = new THREE.PointLight(0x45e68b, 5.5, 8);
  statusLampLight.position.set(6.75, 1.4, -3.6);
  root.add(statusLampLight);

  // 4B. Bottom Bank (z = +1.0..+4.0): 3 Recessed Vintage Analog Gauges (2 Circular + 1 Rectangular)
  const dialSignalTex = makeAnalogDialTexture('SIG dB', 'ECHO', false);
  const dialFreqTex = makeAnalogDialTexture('FREQ', 'MHz', false);
  const meterGainTex = makeAnalogDialTexture('RECEIVER GAIN', 'V.U.', true);

  const glassCapMat = new THREE.MeshStandardMaterial({
    color: 0xdbe8ef,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const needleMat = psxMat(0x181412, null, { roughness: 0.5, metalness: 0.3, snap: false });

  function buildCircularGauge(x, z, faceTex) {
    const g = new THREE.Group();
    g.position.set(x, 0.52, z);

    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.22, 16), darkIronMat);
    bezel.position.y = 0.04;
    g.add(bezel);

    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 16),
      psxMat(0xffffff, faceTex, { roughness: 0.82, metalness: 0.04, snap: false })
    );
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.155;
    g.add(face);

    const needlePivot = new THREE.Group();
    needlePivot.position.set(0, 0.175, 0);
    const needleBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.52), needleMat);
    needleBar.position.set(0, 0, -0.2);
    needlePivot.add(needleBar);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 8), brassMat);
    needlePivot.add(cap);
    g.add(needlePivot);

    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.68, 16), glassCapMat);
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = 0.195;
    g.add(glass);

    root.add(g);
    return needlePivot;
  }

  const needle1 = buildCircularGauge(5.75, 1.1, dialSignalTex);
  const needle2 = buildCircularGauge(7.75, 1.1, dialFreqTex);

  // Rectangular VU / Gain Meter at (6.75, 3.15)
  const rectMeterGroup = new THREE.Group();
  rectMeterGroup.position.set(6.75, 0.52, 3.15);
  const rectBezel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 1.56), darkIronMat);
  rectBezel.position.y = 0.04;
  rectMeterGroup.add(rectBezel);

  const rectFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 1.32),
    psxMat(0xffffff, meterGainTex, { roughness: 0.82, metalness: 0.04, snap: false })
  );
  rectFace.rotation.x = -Math.PI / 2;
  rectFace.position.y = 0.155;
  rectMeterGroup.add(rectFace);

  const needle3 = new THREE.Group();
  needle3.position.set(0, 0.175, 0.56);
  const n3Bar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 0.92), needleMat);
  n3Bar.position.set(0, 0, -0.44);
  needle3.add(n3Bar);
  rectMeterGroup.add(needle3);

  const rectGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.32), glassCapMat);
  rectGlass.rotation.x = -Math.PI / 2;
  rectGlass.position.y = 0.195;
  rectMeterGroup.add(rectGlass);
  root.add(rectMeterGroup);

  // --- 5. Shadowed Background Bunker Crates / Radio Equipment ---
  for (const [bx, by, bz, bw, bh, bd] of [
    [-11.8, -1.9, -6.5, 3.2, 3.0, 2.2],
    [11.5, -2.0, -7.2, 2.8, 2.8, 2.5],
    [-11.2, -2.3, 6.2, 2.4, 2.2, 2.8],
  ]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), rafterMat);
    crate.position.set(bx, by, bz);
    root.add(crate);
  }

  // --- 6. Moody Overhead Bunker Spotlight Illuminating the Console (pushed back clear of camera!) ---
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), darkIronMat);
  cord.position.set(-2.2, 11.5, -9.6);
  root.add(cord);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(1.5, 1.05, 12, 1, true),
    psxMat(0x28352e, tex.militaryProp, { side: THREE.DoubleSide })
  );
  shade.position.set(-2.2, 9.2, -9.6);
  root.add(shade);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.86, 0.58).multiplyScalar(2.4), toneMapped: false })
  );
  bulb.position.set(-2.2, 8.85, -9.6);
  root.add(bulb);

  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(-0.5, 0.2, 0);
  root.add(spotTarget);

  const spotLight = new THREE.SpotLight(0xffcf88, 115, 36, 0.72, 0.62, 1.3);
  spotLight.position.set(-1.0, 8.8, -1.2);
  spotLight.target = spotTarget;
  root.add(spotLight);

  const consoleWarmFill = new THREE.PointLight(0xffc878, 18, 22, 1.4);
  consoleWarmFill.position.set(1.5, 4.8, 1.2);
  root.add(consoleWarmFill);

  const bunkerCoolAmbient = new THREE.PointLight(0x5c7288, 6, 30, 1.5);
  bunkerCoolAmbient.position.set(-7, 6.5, 7);
  root.add(bunkerCoolAmbient);

  scene.add(root);

  function setPowerLed(isOn) {
    powerIsOn = Boolean(isOn);
    if (powerIsOn) {
      greenLampMat.color.setRGB(0.55, 2.4, 1.15);
      redLampMat.color.setRGB(0.32, 0.1, 0.08);
      statusLampLight.color.setHex(COLORS.hex.phosphorGreen);
      statusLampLight.intensity = 5.5;
    } else {
      greenLampMat.color.setRGB(0.1, 0.35, 0.16);
      redLampMat.color.setRGB(2.4, 0.55, 0.38);
      statusLampLight.color.setHex(COLORS.hex.dangerRed);
      statusLampLight.intensity = 4.5;
    }
  }

  function setVisible(visible) {
    root.visible = visible;
  }

  function update(elapsed) {
    if (!root.visible) return;
    mapTexture.needsUpdate = true;

    // Smoothly pivot the 3-prong knife switch between ON (-0.58) and OFF (+0.58)
    const targetSwitchAngle = powerIsOn ? -0.58 : 0.58;
    knifeSwitchPivot.rotation.x += (targetSwitchAngle - knifeSwitchPivot.rotation.x) * 0.22;

    // Animate vintage analog gauge needles (active subtle electrical quiver vs zero drop)
    const n1Target = powerIsOn ? -0.35 + Math.sin(elapsed * 6.5) * 0.12 + Math.sin(elapsed * 19) * 0.04 : 1.15;
    const n2Target = powerIsOn ? 0.18 + Math.cos(elapsed * 4.2) * 0.09 + Math.sin(elapsed * 15) * 0.03 : 1.15;
    const n3Target = powerIsOn ? -0.22 + Math.sin(elapsed * 8.1) * 0.08 : 0.52;

    needle1.rotation.y += (n1Target - needle1.rotation.y) * 0.18;
    needle2.rotation.y += (n2Target - needle2.rotation.y) * 0.18;
    needle3.rotation.y += (n3Target - needle3.rotation.y) * 0.18;

    spotLight.intensity = 102 + Math.sin(elapsed * 6.8) * 2.5;
  }

  setPowerLed(true);

  return {
    root,
    mapPlane,
    switchHitbox,
    setPowerLed,
    setVisible,
    update,
  };
}
