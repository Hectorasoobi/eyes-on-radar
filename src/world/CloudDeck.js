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
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 64, y: 64, r: 44, a: 0.72 },
    { x: 44, y: 66, r: 34, a: 0.62 },
    { x: 84, y: 68, r: 34, a: 0.62 },
    { x: 56, y: 48, r: 32, a: 0.68 },
    { x: 74, y: 50, r: 30, a: 0.64 },
    { x: 64, y: 78, r: 30, a: 0.48 },
  ];

  for (const l of lobes) {
    const g = ctx.createRadialGradient(l.x, l.y, l.r * 0.14, l.x, l.y, l.r);
    g.addColorStop(0, `rgba(255,255,255,${l.a})`);
    g.addColorStop(0.55, `rgba(255,255,255,${(l.a * 0.52).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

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

  varying vec2 vUv;
  varying float vShade;
  varying float vCamDist;

  void main() {
    vec4 texel = texture2D(uMap, vUv);
    if (texel.a < 0.02) discard;

    float litFactor = clamp(vUv.y * 0.62 + vShade * 0.38, 0.0, 1.0);
    vec3 col = mix(uShadowColor, uSunlitColor, litFactor);

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vCamDist * vCamDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float nearFade = smoothstep(22.0, 120.0, vCamDist);
    float farFade = 1.0 - smoothstep(10500.0, 14800.0, vCamDist);
    float alpha = texel.a * uOpacity * nearFade * farFade;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const THEATER_CLOUD_PRESETS = {
  PACIFIC_ATOLL: {
    sunlit: 0xffe2be,
    shadow: 0x6d7c98,
    opacity: 0.78,
    densityScale: 1.0,
  },
  NORWEGIAN_FJORD: {
    sunlit: 0xdce7f2,
    shadow: 0x556778,
    opacity: 0.86,
    densityScale: 1.15,
  },
  EL_ALAMEIN: {
    sunlit: 0xffebd2,
    shadow: 0x9a816e,
    opacity: 0.58,
    densityScale: 0.72,
  },
  BOSPHORUS_CITY: {
    sunlit: 0xffc796,
    shadow: 0x4b556e,
    opacity: 0.74,
    densityScale: 0.92,
  },
};

export class CloudDeck {
  constructor(scene) {
    this.scene = scene;
    this.banks = [];
    this.puffBankIdx = [];
    this.puffLocalOffset = [];
    this.bankCount = 62;
    this.densityScale = 1.0;

    const rng = createRng(194406);
    const totalPuffsList = [];

    for (let b = 0; b < this.bankCount; b += 1) {
      let cx = (rng() * 2 - 1) * 7200;
      let cz = (rng() * 2 - 1) * 7200;
      // Keep low-altitude immediate runway climb-out lane relatively clear below 1,050m
      const distRw = Math.hypot(cx, cz - 5500);
      const cy = distRw < 1400 ? 1280 + rng() * 1050 : 820 + rng() * 1560;
      const rx = 320 + rng() * 240;
      const ry = 105 + rng() * 75;
      const rz = 260 + rng() * 210;

      const bank = { cx, cy, cz, rx, ry, rz };
      this.banks.push(bank);

      const puffCount = 5 + (b % 2);
      for (let p = 0; p < puffCount; p += 1) {
        const lx = (rng() * 2 - 1) * rx * 0.78;
        const ly = (rng() * 2 - 1) * ry * 0.45;
        const lz = (rng() * 2 - 1) * rz * 0.78;
        const sx = 240 + rng() * 220;
        const sy = 125 + rng() * 105;
        const shade = THREE.MathUtils.clamp(0.45 + ly / (ry || 1) * 0.45 + (rng() - 0.5) * 0.25, 0, 1);
        const roll = (rng() - 0.5) * 0.5;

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
      uShadowColor: { value: new THREE.Color(0x6d7c98) },
      uFogColor: { value: new THREE.Color(0xb69c8c) },
      uFogDensity: { value: 0.00011 },
      uOpacity: { value: 0.78 },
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

  setTheater(theaterId, fogColorHex = 0xb69c8c, fogDensity = 0.00011) {
    const preset = THEATER_CLOUD_PRESETS[theaterId] || THEATER_CLOUD_PRESETS.PACIFIC_ATOLL;
    this.uniforms.uSunlitColor.value.setHex(preset.sunlit);
    this.uniforms.uShadowColor.value.setHex(preset.shadow);
    this.uniforms.uFogColor.value.setHex(fogColorHex);
    this.uniforms.uFogDensity.value = fogDensity;
    this.uniforms.uOpacity.value = preset.opacity;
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
