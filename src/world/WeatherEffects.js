// Camera-following 3D Extreme Weather Particle & Lightning System
// Runs across BOTH Hangar Lobby and 16km Combat Theaters in 3 lightweight draw calls:
// - 1,400 slanted torrential rain streaks (LineSegments)
// - Dual-depth blizzard snow (1,100 mid-range + 500 hero near-camera flakes)
// - Drifting ground mist / dry heat-haze wisps (160 sprites)
// - Periodic dramatic storm lightning flashes with synchronized thunderclap events.

import * as THREE from 'three';
import { eventBus } from '../core/eventBus.js';

function makeSnowflakeTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1.5, 16, 16, 15.5);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.42, 'rgba(235,245,255,0.82)');
  g.addColorStop(1, 'rgba(220,235,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeMistTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function wrapCoord(val, camVal, halfSpan) {
  const full = halfSpan * 2;
  let rel = val - camVal;
  if (rel > halfSpan) rel -= Math.ceil((rel - halfSpan) / full) * full;
  else if (rel < -halfSpan) rel += Math.ceil((-halfSpan - rel) / full) * full;
  return camVal + rel;
}

export class WeatherEffects {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.weather = 'sunny';
    this.mode = 'hangar';
    this.theaterId = 'PACIFIC_ATOLL';
    this.lightningTimer = 4.5 + Math.random() * 5.0;
    this.flashEnvelope = 0;

    const snowTex = makeSnowflakeTexture();
    const mistTex = makeMistTexture();

    // 1. Torrential Slanted Rain (1,400 streaks inside 90x55x90m box)
    this.rainCount = 1400;
    const rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i += 1) {
      const x = (Math.random() - 0.5) * 90;
      const y = (Math.random() - 0.5) * 55;
      const z = (Math.random() - 0.5) * 90;
      rainPos[i * 6] = x;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.45;
      rainPos[i * 6 + 4] = y - 2.3;
      rainPos[i * 6 + 5] = z + 0.25;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xc2d8ee,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);

    // 2A. Mid-Range Blizzard Snow (1,100 flakes in 110x65x110m box)
    this.snowMidCount = 1100;
    const snowMidPos = new Float32Array(this.snowMidCount * 3);
    this.snowMidPhase = new Float32Array(this.snowMidCount);
    for (let i = 0; i < this.snowMidCount; i += 1) {
      snowMidPos[i * 3] = (Math.random() - 0.5) * 110;
      snowMidPos[i * 3 + 1] = (Math.random() - 0.5) * 65;
      snowMidPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
      this.snowMidPhase[i] = Math.random() * Math.PI * 2;
    }
    this.snowMidGeo = new THREE.BufferGeometry();
    this.snowMidGeo.setAttribute('position', new THREE.BufferAttribute(snowMidPos, 3));
    this.snowMidMat = new THREE.PointsMaterial({
      map: snowTex,
      color: 0xf4f9ff,
      size: 0.55,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.snowMidPoints = new THREE.Points(this.snowMidGeo, this.snowMidMat);
    this.snowMidPoints.frustumCulled = false;
    this.snowMidPoints.visible = false;
    this.group.add(this.snowMidPoints);

    // 2B. Hero Near-Camera Swirling Flakes (500 flakes in 38x26x38m box)
    this.snowNearCount = 500;
    const snowNearPos = new Float32Array(this.snowNearCount * 3);
    this.snowNearPhase = new Float32Array(this.snowNearCount);
    for (let i = 0; i < this.snowNearCount; i += 1) {
      snowNearPos[i * 3] = (Math.random() - 0.5) * 38;
      snowNearPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
      snowNearPos[i * 3 + 2] = (Math.random() - 0.5) * 38;
      this.snowNearPhase[i] = Math.random() * Math.PI * 2;
    }
    this.snowNearGeo = new THREE.BufferGeometry();
    this.snowNearGeo.setAttribute('position', new THREE.BufferAttribute(snowNearPos, 3));
    this.snowNearMat = new THREE.PointsMaterial({
      map: snowTex,
      color: 0xffffff,
      size: 0.95,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.snowNearPoints = new THREE.Points(this.snowNearGeo, this.snowNearMat);
    this.snowNearPoints.frustumCulled = false;
    this.snowNearPoints.visible = false;
    this.group.add(this.snowNearPoints);

    // 3. Drifting Fog / Dry-Haze Mist Wisps (160 sprites in 120x40x120m box)
    this.mistCount = 160;
    const mistPos = new Float32Array(this.mistCount * 3);
    for (let i = 0; i < this.mistCount; i += 1) {
      mistPos[i * 3] = (Math.random() - 0.5) * 120;
      mistPos[i * 3 + 1] = (Math.random() - 0.5) * 40;
      mistPos[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }
    this.mistGeo = new THREE.BufferGeometry();
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    this.mistMat = new THREE.PointsMaterial({
      map: mistTex,
      color: 0xc2cdd8,
      size: 15.0,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.mistPoints = new THREE.Points(this.mistGeo, this.mistMat);
    this.mistPoints.frustumCulled = false;
    this.mistPoints.visible = false;
    this.group.add(this.mistPoints);

    scene.add(this.group);
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
  }

  setWeather(weather = 'sunny', mode = 'combat', theaterId = 'PACIFIC_ATOLL') {
    this.weather = weather;
    this.mode = mode;
    this.theaterId = theaterId;

    this.rainLines.visible = weather === 'rainy';
    this.snowMidPoints.visible = weather === 'snowy';
    this.snowNearPoints.visible = weather === 'snowy';
    this.mistPoints.visible = weather === 'foggy';

    if (weather === 'foggy') {
      const isDesert = mode === 'combat' && theaterId === 'EL_ALAMEIN';
      this.mistMat.color.setHex(isDesert ? 0xdec094 : 0xc2cdd8);
      this.mistMat.opacity = mode === 'hangar' ? 0.11 : 0.15;
    }

    if (weather !== 'rainy') {
      this.flashEnvelope = 0;
    }
  }

  update(dt, elapsed, cameraPos, windState = { x: 8, z: 3, strength: 1 }) {
    if (!this.group.visible || !cameraPos || dt <= 0) return 0;

    const wx = windState.x ?? 8;
    const wz = windState.z ?? 3;
    const cx = cameraPos.x;
    const cy = cameraPos.y;
    const cz = cameraPos.z;

    if (this.rainLines.visible) {
      const arr = this.rainGeo.attributes.position.array;
      const fallSpeed = 48.0;
      const slantX = -(wx * 0.65 + 4.5);
      const slantZ = -(wz * 0.65 - 2.0);
      for (let i = 0; i < this.rainCount; i += 1) {
        const idx = i * 6;
        let x = arr[idx] + slantX * dt;
        let y = arr[idx + 1] - fallSpeed * dt;
        let z = arr[idx + 2] + slantZ * dt;

        x = wrapCoord(x, cx, 45);
        y = wrapCoord(y, cy, 27.5);
        z = wrapCoord(z, cz, 45);

        arr[idx] = x;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
        arr[idx + 3] = x + slantX * 0.048;
        arr[idx + 4] = y - fallSpeed * 0.048;
        arr[idx + 5] = z + slantZ * 0.048;
      }
      this.rainGeo.attributes.position.needsUpdate = true;

      // Periodic storm lightning flashes + double-flicker thunder trigger
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 5.5 + Math.random() * 6.5;
        this.flashEnvelope = 1.0;
        eventBus.emit('weather:thunder', { delayMs: 220 + Math.random() * 580 });
      }
    }

    let lightningIntensity = 0;
    if (this.flashEnvelope > 0.001) {
      this.flashEnvelope = Math.max(0, this.flashEnvelope - dt * 2.4);
      const pulseA = Math.pow(this.flashEnvelope, 2.2);
      const pulseB = Math.max(0, Math.sin(this.flashEnvelope * 19.0)) * this.flashEnvelope * 0.85;
      lightningIntensity = Math.min(1.35, (pulseA + pulseB) * 1.15);
    }

    if (this.snowMidPoints.visible) {
      const midArr = this.snowMidGeo.attributes.position.array;
      const windX = wx * 0.55;
      const windZ = wz * 0.55;
      for (let i = 0; i < this.snowMidCount; i += 1) {
        const idx = i * 3;
        const ph = this.snowMidPhase[i];
        let x = midArr[idx] + (windX + Math.sin(elapsed * 1.8 + ph) * 3.8) * dt;
        let y = midArr[idx + 1] - (6.8 + Math.cos(elapsed * 1.3 + ph) * 1.4) * dt;
        let z = midArr[idx + 2] + (windZ + Math.cos(elapsed * 1.5 + ph) * 3.4) * dt;
        midArr[idx] = wrapCoord(x, cx, 55);
        midArr[idx + 1] = wrapCoord(y, cy, 32.5);
        midArr[idx + 2] = wrapCoord(z, cz, 55);
      }
      this.snowMidGeo.attributes.position.needsUpdate = true;

      const nearArr = this.snowNearGeo.attributes.position.array;
      for (let i = 0; i < this.snowNearCount; i += 1) {
        const idx = i * 3;
        const ph = this.snowNearPhase[i];
        let x = nearArr[idx] + (windX * 1.3 + Math.sin(elapsed * 2.5 + ph) * 5.2) * dt;
        let y = nearArr[idx + 1] - (9.2 + Math.sin(elapsed * 1.7 + ph) * 2.0) * dt;
        let z = nearArr[idx + 2] + (windZ * 1.3 + Math.cos(elapsed * 2.1 + ph) * 4.6) * dt;
        nearArr[idx] = wrapCoord(x, cx, 19);
        nearArr[idx + 1] = wrapCoord(y, cy, 13);
        nearArr[idx + 2] = wrapCoord(z, cz, 19);
      }
      this.snowNearGeo.attributes.position.needsUpdate = true;
    }

    if (this.mistPoints.visible) {
      const mArr = this.mistGeo.attributes.position.array;
      for (let i = 0; i < this.mistCount; i += 1) {
        const idx = i * 3;
        let x = mArr[idx] + (wx * 0.25 + Math.sin(elapsed * 0.35 + i) * 1.1) * dt;
        let y = mArr[idx + 1] + Math.cos(elapsed * 0.4 + i * 0.7) * 0.35 * dt;
        let z = mArr[idx + 2] + (wz * 0.25 + Math.cos(elapsed * 0.3 + i) * 1.1) * dt;
        mArr[idx] = wrapCoord(x, cx, 60);
        mArr[idx + 1] = wrapCoord(y, cy, 20);
        mArr[idx + 2] = wrapCoord(z, cz, 60);
      }
      this.mistGeo.attributes.position.needsUpdate = true;
    }

    return lightningIntensity;
  }
}
