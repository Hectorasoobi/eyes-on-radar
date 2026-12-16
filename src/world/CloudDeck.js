// Single-draw-call Instanced Billboard 3D Cloud Deck (820m - 2,380m altitude)
// with per-theater sunset/twilight shading, camera proximity fade, fog blending, and fly-through density sampling.

import * as THREE from 'three';

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCloudPuffTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 128, y: 128, r: 88, a: 0.72 },
    { x: 88, y: 132, r: 68, a: 0.62 },
    { x: 168, y: 136, r: 68, a: 0.62 },
    { x: 112, y: 96, r: 64, a: 0.68 },
    { x: 148, y: 100, r: 60, a: 0.64 },
    { x: 128, y: 156, r: 60, a: 0.48 },
  ];

  const billowRng = createRng(7741);
  for (let i = 0; i < 14; i += 1) {
    lobes.push({
      x: 50 + billowRng() * 156,
      y: 40 + billowRng() * 90,
      r: 14 + billowRng() * 16,
      a: 0.55,
    });
  }

  for (let i = 0; i < lobes.length; i += 1) {
    const l = lobes[i];
    const g = ctx.createRadialGradient(l.x, l.y, l.r * 0.14, l.x, l.y, l.r);
    g.addColorStop(0, `rgba(255,255,255,${l.a})`);
    if (i < 6) {
      g.addColorStop(0.55, `rgba(255,255,255,${(l.a * 0.52).toFixed(3)})`);
    } else {
      g.addColorStop(0.6, `rgba(255,255,255,${(l.a * 0.5).toFixed(3)})`);
    }
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'destination-in';
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, 'rgba(255,255,255,1)');
  baseGrad.addColorStop(0.72, 'rgba(255,255,255,1)');
  baseGrad.addColorStop(0.9, 'rgba(255,255,255,0)');
  baseGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const CLOUD_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aOffset;
  attribute vec2 aScale;
  attribute float aShade;
  attribute float aRoll;

  varying vec2 vUv;
  varying float vShade;
  varying float vCamDist;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vShade = aShade;

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

    float cs = cos(aRoll);
    float sn = sin(aRoll);
    vec2 local = vec2(
      position.x * cs - position.y * sn,
      position.x * sn + position.y * cs
    ) * aScale;

    vec3 worldPos = aOffset + camRight * local.x + camUp * local.y;
    vWorldPos = worldPos;
    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    vCamDist = max(0.0, -mvPos.z);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uSunlitColor;
  uniform vec3 uShadowColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uOpacity;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying float vShade;
  varying float vCamDist;
  varying vec3 vWorldPos;

  float hgPhase(float c, float g) {
    float g2 = g * g;
    return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5);
  }

  void main() {
    vec4 texel = texture2D(uMap, vUv);
    if (texel.a < 0.02) discard;

    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float cosT = dot(viewDir, normalize(uSunDir));
    float density = texel.a;
    float topLit = smoothstep(0.0, 1.0, clamp(vUv.y * 0.7 + vShade * 0.45 - 0.1, 0.0, 1.0));
    vec3 col = mix(uShadowColor * 0.72, uSunlitColor * 1.55, topLit);
    col *= mix(1.0, 0.68, smoothstep(0.48, 0.92, density) * (1.0 - topLit));
    float edge = 1.0 - smoothstep(0.06, 0.58, density);
    float mie = clamp(hgPhase(cosT, 0.78) * 0.13, 0.0, 4.5);
    col += uSunlitColor * vec3(1.18, 0.96, 0.72) * mie * edge * 2.6;
    col += uSunlitColor * max(-cosT, 0.0) * topLit * 0.18;

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vCamDist * vCamDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float nearFade = smoothstep(22.0, 120.0, vCamDist);
    float farFade = 1.0 - smoothstep(12500.0, 17200.0, vCamDist);
    float alpha = texel.a * uOpacity * nearFade * farFade;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const THEATER_CLOUD_PRESETS = {
  PACIFIC_ATOLL: {
    sunlit: 0xffe4b8,
    shadow: 0x45567c,
    opacity: 0.84,
    densityScale: 1.05,
  },
  NORWEGIAN_FJORD: {
    sunlit: 0xdde9f5,
    shadow: 0x3b4d66,
    opacity: 0.88,
    densityScale: 1.2,
  },
  EL_ALAMEIN: {
    sunlit: 0xffe8c4,
    shadow: 0x826854,
    opacity: 0.66,
    densityScale: 0.78,
  },
  BOSPHORUS_CITY: {
    sunlit: 0xffc688,
    shadow: 0x363e5c,
    opacity: 0.82,
    densityScale: 1.0,
  },
};

export class CloudDeck {
  constructor(scene) {
    this.scene = scene;
    this.banks = [];
    this.puffBankIdx = [];
    this.puffLocalOffset = [];
    this.bankCount = 96;
    this.densityScale = 1.0;

    const rng = createRng(194406);
    const totalPuffsList = [];

    for (let b = 0; b < this.bankCount; b += 1) {
      let cx = (rng() * 2 - 1) * 7600;
      let cz = (rng() * 2 - 1) * 7600;
      // Keep low-altitude immediate runway climb-out lane clear below 1,280m
      const distRw = Math.hypot(cx, cz - 5500);
      const cy = distRw < 1500 ? 1280 + rng() * 1450 : 750 + rng() * 2150;
      const rx = 760 + rng() * 640;
      const ry = 280 + rng() * 250;
      const rz = 680 + rng() * 580;

      const bank = { cx, cy, cz, rx, ry, rz };
      this.banks.push(bank);

      const puffCount = 5 + (b % 3);
      for (let p = 0; p < puffCount; p += 1) {
        const lx = (rng() * 2 - 1) * rx * 0.74;
        const ly = (rng() * 2 - 1) * ry * 0.48;
        const lz = (rng() * 2 - 1) * rz * 0.74;
        const sx = 620 + rng() * 620;
        const sy = 330 + rng() * 340;
        const shade = THREE.MathUtils.clamp(0.45 + ly / (ry || 1) * 0.48 + (rng() - 0.5) * 0.25, 0, 1);
        const roll = (rng() - 0.5) * 0.55;

        totalPuffsList.push({
          bankIdx: b,
          lx,
          ly,
          lz,
          sx,
          sy,
          shade,
          roll,
          wx: cx + lx,
          wy: cy + ly,
          wz: cz + lz,
        });
      }
    }

    this.puffCount = totalPuffsList.length;
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    geo.instanceCount = this.puffCount;

    const offsets = new Float32Array(this.puffCount * 3);
    const scales = new Float32Array(this.puffCount * 2);
    const shades = new Float32Array(this.puffCount);
    const rolls = new Float32Array(this.puffCount);

    for (let i = 0; i < this.puffCount; i += 1) {
      const p = totalPuffsList[i];
      this.puffBankIdx.push(p.bankIdx);
      this.puffLocalOffset.push([p.lx, p.ly, p.lz]);
      offsets[i * 3] = p.wx;
      offsets[i * 3 + 1] = p.wy;
      offsets[i * 3 + 2] = p.wz;
      scales[i * 2] = p.sx;
      scales[i * 2 + 1] = p.sy;
      shades[i] = p.shade;
      rolls[i] = p.roll;
    }

    this.offsetAttr = new THREE.InstancedBufferAttribute(offsets, 3);
    this.offsetAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aOffset', this.offsetAttr);
    geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
    geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(shades, 1));
    geo.setAttribute('aRoll', new THREE.InstancedBufferAttribute(rolls, 1));

    this.uniforms = {
      uMap: { value: makeCloudPuffTexture() },
      uSunlitColor: { value: new THREE.Color(0xffe2be) },
      uShadowColor: { value: new THREE.Color(0x5d6e8e) },
      uFogColor: { value: new THREE.Color(0x9fa8b6) },
      uFogDensity: { value: 0.00011 },
      uOpacity: { value: 0.78 },
      uSunDir: { value: new THREE.Vector3(-0.72, 0.21, -0.66).normalize() },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  setVisible(visible) {
    this.mesh.visible = Boolean(visible);
  }

  setSunDir(v) {
    this.uniforms.uSunDir.value.copy(v).normalize();
  }

  setTheater(theaterId, fogColorHex = 0x9fa8b6, fogDensity = 0.00011, weather = 'sunny') {
    const preset = THEATER_CLOUD_PRESETS[theaterId] || THEATER_CLOUD_PRESETS.PACIFIC_ATOLL;
    let sunlitHex = preset.sunlit;
    let shadowHex = preset.shadow;
    let opacity = preset.opacity;

    if (weather === 'rainy') {
      sunlitHex = 0x8ea0b8;
      shadowHex = 0x222c3c;
      opacity = 0.94;
    } else if (weather === 'foggy') {
      sunlitHex = theaterId === 'EL_ALAMEIN' ? 0xe6c89e : 0xcad4de;
      shadowHex = theaterId === 'EL_ALAMEIN' ? 0x9c8264 : 0x6e7b8a;
      opacity = 0.86;
    } else if (weather === 'snowy') {
      sunlitHex = 0xe8f1fa;
      shadowHex = 0x5c728a;
      opacity = 0.92;
    }

    this.uniforms.uSunlitColor.value.setHex(sunlitHex);
    this.uniforms.uShadowColor.value.setHex(shadowHex);
    this.uniforms.uFogColor.value.setHex(fogColorHex);
    this.uniforms.uFogDensity.value = fogDensity;
    this.uniforms.uOpacity.value = opacity;
    this.densityScale = preset.densityScale;
  }

  update(dt, windVec = { x: 8, z: 3 }) {
    if (!this.mesh.visible || dt <= 0) return;

    const dx = (windVec.x || 0) * dt;
    const dz = (windVec.z || 0) * dt;
    const wrapLimit = 7600;

    for (let b = 0; b < this.bankCount; b += 1) {
      const bank = this.banks[b];
      bank.cx += dx;
      bank.cz += dz;
      if (bank.cx > wrapLimit) bank.cx -= wrapLimit * 2;
      else if (bank.cx < -wrapLimit) bank.cx += wrapLimit * 2;
      if (bank.cz > wrapLimit) bank.cz -= wrapLimit * 2;
      else if (bank.cz < -wrapLimit) bank.cz += wrapLimit * 2;
    }

    const arr = this.offsetAttr.array;
    for (let i = 0; i < this.puffCount; i += 1) {
      const bank = this.banks[this.puffBankIdx[i]];
      const lo = this.puffLocalOffset[i];
      arr[i * 3] = bank.cx + lo[0];
      arr[i * 3 + 1] = bank.cy + lo[1];
      arr[i * 3 + 2] = bank.cz + lo[2];
    }
    this.offsetAttr.needsUpdate = true;
  }

  sampleDensity(pos) {
    if (!this.mesh.visible || !pos) return 0;
    if (pos.y < 680 || pos.y > 2600) return 0;

    let maxD = 0;
    for (let b = 0; b < this.bankCount; b += 1) {
      const bank = this.banks[b];
      const ny = (pos.y - bank.cy) / bank.ry;
      if (Math.abs(ny) >= 1.15) continue;
      const nx = (pos.x - bank.cx) / bank.rx;
      if (Math.abs(nx) >= 1.15) continue;
      const nz = (pos.z - bank.cz) / bank.rz;
      if (Math.abs(nz) >= 1.15) continue;

      const dSq = nx * nx + ny * ny + nz * nz;
      if (dSq < 1.25) {
        const d = Math.max(0, 1 - dSq / 1.25);
        const smooth = d * d * (3 - 2 * d);
        if (smooth > maxD) maxD = smooth;
      }
    }
    return Math.min(1, maxD * this.densityScale);
  }
}
