// Custom Multi-Layer PBR Terrain & Mountain Shader for 16km Real-World Terrarium Theaters.
// Features:
// - Mipmapped + anisotropic Poly Haven CC0 textures (with crisp procedural FBM Canvas fallbacks)
// - World-space triplanar cliff projection (zero UV stretch on sheer mountain walls)
// - Stratified geological rock bands & sharp slope transition (worldNormal.y < 0.78)
// - Elevation zones: seabed, wet shoreline + coastal foam, biome plains, snow only on flatter peaks
// - Low-frequency macro noise (±15%) to eliminate high-altitude tiling repetition
// - Distance + altitude aerial perspective haze & 450p distance mip attenuation

import * as THREE from 'three';

const loader = new THREE.TextureLoader();

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeFallbackTexture(baseRgb, accentRgb, seed, { isNormal = false } = {}) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = makeRng(seed);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const w1 = Math.sin((x / size) * Math.PI * 4 + (y / size) * Math.PI * 2);
      const w2 = Math.cos((y / size) * Math.PI * 6 - (x / size) * Math.PI * 2);
      const n = (w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5;
      const grain = (rng() - 0.5) * 0.14;

      if (isNormal) {
        const nx = Math.cos((x / size) * Math.PI * 8 + w2) * 0.28 + grain * 0.6;
        const ny = Math.sin((y / size) * Math.PI * 8 + w1) * 0.28 + grain * 0.6;
        const nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));
        img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      } else {
        const t = THREE.MathUtils.clamp(n + grain, 0, 1);
        img.data[idx] = Math.round(THREE.MathUtils.lerp(baseRgb[0], accentRgb[0], t));
        img.data[idx + 1] = Math.round(THREE.MathUtils.lerp(baseRgb[1], accentRgb[1], t));
        img.data[idx + 2] = Math.round(THREE.MathUtils.lerp(baseRgb[2], accentRgb[2], t));
      }
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (!isNormal) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedTerrainTextures = null;

export function loadTerrainShaderTextures(maxAnisotropy = 4, onUpgrade = null) {
  const aniso = Math.max(1, Math.min(16, maxAnisotropy || 4));
  if (!cachedTerrainTextures) {
    cachedTerrainTextures = {
      cliffDiff: makeFallbackTexture([68, 66, 70], [108, 102, 98], 101),
      cliffNor: makeFallbackTexture([128, 128, 255], [128, 128, 255], 102, { isNormal: true }),
      grassDiff: makeFallbackTexture([58, 92, 48], [86, 114, 62], 201),
      grassNor: makeFallbackTexture([128, 128, 255], [128, 128, 255], 202, { isNormal: true }),
      sandDiff: makeFallbackTexture([176, 140, 92], [214, 178, 122], 301),
      sandNor: makeFallbackTexture([128, 128, 255], [128, 128, 255], 302, { isNormal: true }),
      snowDiff: makeFallbackTexture([218, 228, 238], [244, 248, 255], 401),
      snowNor: makeFallbackTexture([128, 128, 255], [128, 128, 255], 402, { isNormal: true }),
      brickDiff: makeFallbackTexture([132, 74, 56], [168, 102, 78], 501),
      concreteDiff: makeFallbackTexture([118, 116, 112], [156, 152, 144], 601),
      listeners: new Set(),
    };

    for (const k of Object.keys(cachedTerrainTextures)) {
      const tex = cachedTerrainTextures[k];
      if (tex && tex.isTexture) {
        tex.anisotropy = aniso;
      }
    }

    const loadImg = (key, relPath, isSrgb) => {
      loader.load(
        `${import.meta.env.BASE_URL}${relPath}`,
        (t) => {
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.anisotropy = aniso;
          if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
          t.needsUpdate = true;
          cachedTerrainTextures[key] = t;
          for (const cb of cachedTerrainTextures.listeners) {
            cb(key, t);
          }
        },
        undefined,
        () => {}
      );
    };

    loadImg('cliffDiff', 'textures/terrain/cliff_diff.jpg', true);
    loadImg('cliffNor', 'textures/terrain/cliff_nor.jpg', false);
    loadImg('grassDiff', 'textures/terrain/grass_diff.jpg', true);
    loadImg('grassNor', 'textures/terrain/grass_nor.jpg', false);
    loadImg('sandDiff', 'textures/terrain/sand_diff.jpg', true);
    loadImg('sandNor', 'textures/terrain/sand_nor.jpg', false);
    loadImg('snowDiff', 'textures/terrain/snow_diff.jpg', true);
    loadImg('snowNor', 'textures/terrain/snow_nor.jpg', false);
    loadImg('brickDiff', 'textures/terrain/brick_diff.jpg', true);
    loadImg('concreteDiff', 'textures/terrain/concrete_diff.jpg', true);
  }

  if (typeof onUpgrade === 'function') {
    cachedTerrainTextures.listeners.add(onUpgrade);
  }
  return cachedTerrainTextures;
}

const BIOME_CONFIG = {
  PACIFIC_ATOLL: { mode: 0, normalRepeat: 120 },
  NORWEGIAN_FJORD: { mode: 1, normalRepeat: 140 },
  EL_ALAMEIN: { mode: 2, normalRepeat: 135 },
  BOSPHORUS_CITY: { mode: 3, normalRepeat: 130 },
};

function selectTexturesForTheater(theaterId, texSet) {
  if (theaterId === 'NORWEGIAN_FJORD') {
    return {
      ground: texSet.grassDiff,
      cliff: texSet.cliffDiff,
      accent: texSet.snowDiff,
      normal: texSet.cliffNor,
    };
  }
  if (theaterId === 'EL_ALAMEIN') {
    return {
      ground: texSet.sandDiff,
      cliff: texSet.cliffDiff,
      accent: texSet.sandDiff,
      normal: texSet.sandNor,
    };
  }
  if (theaterId === 'BOSPHORUS_CITY') {
    return {
      ground: texSet.grassDiff,
      cliff: texSet.cliffDiff,
      accent: texSet.concreteDiff,
      normal: texSet.cliffNor,
    };
  }
  return {
    ground: texSet.grassDiff,
    cliff: texSet.cliffDiff,
    accent: texSet.sandDiff,
    normal: texSet.cliffNor,
  };
}

export function createTerrainMaterial({
  theaterId,
  textures,
  sunDir,
  hazeColor = 0xb69c8c,
  hazeDensity = 0.00012,
  snowLine = 260,
}) {
  const cfg = BIOME_CONFIG[theaterId] || BIOME_CONFIG.PACIFIC_ATOLL;
  const chosen = selectTexturesForTheater(theaterId, textures);

  const normTex = chosen.normal.clone();
  normTex.repeat.set(cfg.normalRepeat, cfg.normalRepeat);
  normTex.needsUpdate = true;

  const uniforms = {
    uGroundTex: { value: chosen.ground },
    uCliffTex: { value: chosen.cliff },
    uAccentTex: { value: chosen.accent },
    uBiomeMode: { value: cfg.mode },
    uSnowLine: { value: snowLine },
    uHazeColor: { value: new THREE.Color(hazeColor) },
    uSunDir: { value: (sunDir || new THREE.Vector3(-0.6, 0.25, -0.7)).clone().normalize() },
    uHazeDensity: { value: hazeDensity },
    uWetness: { value: 0.0 },
    uSnowBoost: { value: 0.0 },
    uLowMistDensity: { value: 0.0 },
    uLowMistHeight: { value: 210.0 },
    uMistColor: { value: new THREE.Color(hazeColor) },
    uTime: { value: 0.0 },
  };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: normTex,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughness: 0.92,
    metalness: 0.02,
  });

  mat.userData.terrainUniforms = uniforms;
  mat.userData.theaterId = theaterId;
  mat.customProgramCacheKey = () => 'eor_terrain_pbr_v3';

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vTerrWorldPos;
varying vec3 vTerrWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 terrWp = modelMatrix * vec4(transformed, 1.0);
vTerrWorldPos = terrWp.xyz;
vTerrWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uGroundTex;
uniform sampler2D uCliffTex;
uniform sampler2D uAccentTex;
uniform float uBiomeMode;
uniform float uSnowLine;
uniform vec3 uHazeColor;
uniform vec3 uSunDir;
uniform float uHazeDensity;
uniform float uWetness;
uniform float uSnowBoost;
uniform float uLowMistDensity;
uniform float uLowMistHeight;
uniform vec3 uMistColor;
uniform float uTime;

varying vec3 vTerrWorldPos;
varying vec3 vTerrWorldNormal;

float terrHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float terrNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = terrHash(i);
  float b = terrHash(i + vec2(1.0, 0.0));
  float c = terrHash(i + vec2(0.0, 1.0));
  float d = terrHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float terrHash3(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float terrNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = terrHash3(i + vec3(0.0, 0.0, 0.0));
  float n100 = terrHash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = terrHash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = terrHash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = terrHash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = terrHash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = terrHash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = terrHash3(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float terrFbm3(vec3 p) {
  float v = 0.0;
  v += 0.5 * terrNoise3(p);
  p = p * 2.03 + vec3(13.7, 7.3, 19.1);
  v += 0.3 * terrNoise3(p);
  p = p * 2.03 + vec3(5.9, 17.1, 3.7);
  v += 0.2 * terrNoise3(p);
  return v;
}

vec3 sampleTriplanarRock(sampler2D tex, vec3 wp, vec3 wn) {
  vec3 w = pow(abs(wn), vec3(4.0));
  w /= max(0.001, w.x + w.y + w.z);
  float s = 0.0028;
  vec3 cX = texture2D(tex, wp.zy * s).rgb;
  vec3 cY = texture2D(tex, wp.xz * s * 0.85).rgb;
  vec3 cZ = texture2D(tex, wp.xy * s).rgb;
  return cX * w.x + cY * w.y + cZ * w.z;
}

vec3 sampleRotatedGround(sampler2D tex, vec2 xz, float s) {
  vec3 a = texture2D(tex, xz * s).rgb;
  vec2 rot = vec2(xz.x * 0.866 - xz.y * 0.5, xz.x * 0.5 + xz.y * 0.866);
  vec3 b = texture2D(tex, rot * s * 0.57).rgb;
  return mix(a, b, 0.45);
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 wn = normalize(vTerrWorldNormal);
  float slopeY = clamp(wn.y, 0.0, 1.0);
  float wy = vTerrWorldPos.y;
  float camDist = length(cameraPosition - vTerrWorldPos);

  // Macro variation noise (±15%) breaks high-altitude texture tiling completely
  float nA = terrNoise(vTerrWorldPos.xz * 0.00055);
  float nB = terrNoise(vTerrWorldPos.xz * 0.00165 + vec2(19.4, 7.1));
  float macroShade = 0.85 + (nA * 0.65 + nB * 0.35) * 0.30;

  float detailAtten = smoothstep(7500.0, 1600.0, camDist);

  // Triplanar craggy rock blended with organic domain-warped geological strata
  vec3 triRock = sampleTriplanarRock(uCliffTex, vTerrWorldPos, wn);
  vec3 sp = vTerrWorldPos * vec3(0.0022, 0.011, 0.0022);
  vec3 warp = vec3(terrFbm3(sp * 0.7 + 3.1), terrFbm3(sp * 0.7 + 9.7), terrFbm3(sp * 0.7 + 17.3)) - 0.5;
  float layer = terrFbm3(sp + warp * 1.8);
  float sedBreak = smoothstep(0.42, 0.58, terrFbm3(sp * vec3(2.3, 4.1, 2.3) + warp));
  float fracture = abs(terrFbm3(vTerrWorldPos * 0.018) - 0.5) * 2.0;
  float crack = 1.0 - smoothstep(0.0, 0.12, fracture);
  float strataBands = mix(0.72, 1.14, layer) * mix(0.92, 1.04, sedBreak) * (1.0 - crack * 0.28 * detailAtten);
  float sunRelief = clamp(dot(wn, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);

  vec3 cliffTint = uBiomeMode < 0.5
    ? vec3(0.42, 0.43, 0.47)
    : uBiomeMode < 1.5
      ? vec3(0.46, 0.50, 0.56)
      : uBiomeMode < 2.5
        ? vec3(0.84, 0.58, 0.40)
        : vec3(0.64, 0.61, 0.58);
  vec3 cliffCol = mix(cliffTint * 0.55, triRock * cliffTint * 1.45, 0.45 + 0.55 * detailAtten);
  cliffCol *= strataBands * macroShade;
  cliffCol *= mix(0.78, 1.16, sunRelief) * (1.0 - crack * 0.3);

  vec3 groundSample = sampleRotatedGround(uGroundTex, vTerrWorldPos.xz, 0.0046);
  vec3 accentSample = sampleRotatedGround(uAccentTex, vTerrWorldPos.xz, 0.0042);

  vec3 biomeCol;
  if (uBiomeMode < 0.5) {
    // PACIFIC_ATOLL
    vec3 reef = vec3(0.10, 0.38, 0.42);
    vec3 sandCol = accentSample * vec3(1.12, 1.04, 0.88);
    vec3 jungleCol = groundSample * vec3(0.70, 0.98, 0.58);
    float shoreT = smoothstep(-2.0, 2.2, wy);
    float vegT = smoothstep(2.6, 11.0, wy);
    biomeCol = mix(reef, sandCol, shoreT);
    biomeCol = mix(biomeCol, jungleCol, vegT);
    float foamRim = (1.0 - abs(smoothstep(-0.2, 2.6, wy) * 2.0 - 1.0)) * 0.24;
    biomeCol += vec3(0.72, 0.78, 0.78) * foamRim;
  } else if (uBiomeMode < 1.5) {
    // NORWEGIAN_FJORD
    vec3 seabed = vec3(0.16, 0.21, 0.26);
    vec3 tundra = groundSample * vec3(0.74, 0.82, 0.68);
    vec3 alpineSlate = mix(tundra, cliffCol * 0.92, smoothstep(85.0, 240.0, wy));
    float shoreT = smoothstep(-0.5, 5.5, wy);
    biomeCol = mix(seabed, alpineSlate, shoreT);
    // Snow clings ONLY to flatter upper ledges (sheer rock peaks remain exposed!)
    float snowMask = smoothstep(uSnowLine - 40.0, uSnowLine + 65.0, wy) * smoothstep(0.88, 0.955, slopeY);
    vec3 snowCol = accentSample * vec3(1.02, 1.05, 1.12);
    biomeCol = mix(biomeCol, snowCol, snowMask * 0.94);
  } else if (uBiomeMode < 2.5) {
    // EL_ALAMEIN (Desert Dunes + Sinai Rocky Ridges)
    vec3 duneSand = groundSample * vec3(1.16, 0.98, 0.76);
    vec3 redPlateau = mix(duneSand, cliffCol * vec3(1.18, 0.96, 0.82), smoothstep(75.0, 240.0, wy));
    biomeCol = redPlateau;
  } else {
    // BOSPHORUS_CITY (Wet Quay + Cobbled Urban Stone + Anatolian Green Hills)
    vec3 quayStone = vec3(0.26, 0.28, 0.30);
    vec3 urbanPaving = accentSample * vec3(0.86, 0.81, 0.74);
    vec3 hillForest = groundSample * vec3(0.72, 0.84, 0.62);
    float urbanBand = smoothstep(1.2, 5.0, wy) * (1.0 - smoothstep(112.0, 158.0, wy));
    float hillT = smoothstep(95.0, 155.0, wy);
    biomeCol = mix(quayStone, urbanPaving, smoothstep(0.5, 4.2, wy));
    biomeCol = mix(biomeCol, hillForest, hillT * 0.92 + (1.0 - urbanBand) * smoothstep(12.0, 45.0, wy) * 0.38);
  }

  // Sharp slope-driven geological cliff strata override tuned to 16km mountain slope angles
  float cliffMask = uBiomeMode > 2.5
    ? (1.0 - smoothstep(0.80, 0.92, slopeY)) * smoothstep(2.0, 12.0, wy)
    : (1.0 - smoothstep(0.83, 0.945, slopeY));
  if (uBiomeMode < 0.5) {
    cliffMask *= smoothstep(1.5, 6.0, wy);
  }

  vec3 finalTerrain = mix(biomeCol * macroShade, cliffCol, cliffMask);
  finalTerrain *= mix(0.92, 1.05, sunRelief);

  // Dampen wet shoreline tone near sea level
  if (uBiomeMode != 2.0) {
    float wetBand = 1.0 - smoothstep(-0.5, 3.4, wy);
    finalTerrain *= mix(1.0, 0.74, wetBand * 0.75);
  }

  // Blizzard heavy snowfall blanket
  if (uSnowBoost > 0.01) {
    float flatSnow = smoothstep(0.56, 0.88, slopeY) * smoothstep(-0.5, 4.0, wy);
    float snowNoise = terrNoise(vTerrWorldPos.xz * 0.012);
    float cov = clamp(flatSnow * (0.72 + 0.38 * snowNoise) * uSnowBoost, 0.0, 0.96);
    vec3 snowTint = vec3(0.90, 0.95, 1.04) * mix(0.86, 1.08, sunRelief);
    finalTerrain = mix(finalTerrain, snowTint, cov);
  }

  // Mirror-wet rain darkening + pooled tarmac/cliff saturation
  if (uWetness > 0.01) {
    float puddle = smoothstep(0.28, 0.72, terrNoise(vTerrWorldPos.xz * 0.018)) * smoothstep(0.72, 0.96, slopeY);
    finalTerrain *= mix(1.0, mix(0.68, 0.48, puddle), uWetness);
  }

  diffuseColor.rgb *= clamp(finalTerrain, 0.04, 1.45);
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if (uBiomeMode != 2.0) {
  float shoreWet = 1.0 - smoothstep(-0.4, 3.2, vTerrWorldPos.y);
  roughnessFactor = mix(roughnessFactor, 0.38, shoreWet * 0.65);
}
if (uWetness > 0.01) {
  vec3 rWn = normalize(vTerrWorldNormal);
  float rPuddle = smoothstep(0.28, 0.72, terrNoise(vTerrWorldPos.xz * 0.018)) * smoothstep(0.72, 0.96, rWn.y);
  float rRipple = 0.03 * sin(vTerrWorldPos.x * 0.7 + vTerrWorldPos.z * 0.6 + uTime * 11.0);
  roughnessFactor = mix(roughnessFactor, clamp(0.18 - rPuddle * 0.12 + rRipple, 0.06, 0.24), uWetness);
}
if (uSnowBoost > 0.01) {
  float rSnow = smoothstep(0.56, 0.88, normalize(vTerrWorldNormal).y);
  roughnessFactor = mix(roughnessFactor, 0.42, rSnow * uSnowBoost * 0.65);
}`
      )
      .replace(
        '#include <fog_fragment>',
        `{
  if (uWetness > 0.01) {
    vec3 Vw = normalize(cameraPosition - vTerrWorldPos);
    vec3 Nw = normalize(vTerrWorldNormal);
    float fres = pow(1.0 - max(dot(Vw, Nw), 0.0), 3.0);
    float puddle = smoothstep(0.28, 0.70, terrNoise(vTerrWorldPos.xz * 0.018)) * smoothstep(0.72, 0.96, Nw.y);
    float ripple = 0.85 + 0.15 * sin(vTerrWorldPos.x * 0.65 + vTerrWorldPos.z * 0.55 + uTime * 11.0);
    vec3 wetSpec = mix(vec3(0.24, 0.34, 0.48), vec3(0.58, 0.70, 0.86), fres) * (0.28 + 0.72 * puddle) * ripple;
    gl_FragColor.rgb += wetSpec * uWetness * (0.35 + 0.75 * fres);
  }
  vec3 toFrag = vTerrWorldPos - cameraPosition;
  float dist = length(toFrag);
  vec3 viewDir = toFrag / max(0.001, dist);
  float altDamp = mix(1.0, exp(-max(0.0, vTerrWorldPos.y) * 0.00085), 0.42);
  float fogAmt = 1.0 - exp(-uHazeDensity * uHazeDensity * dist * dist * altDamp);
  float sunScatter = pow(max(dot(viewDir, uSunDir), 0.0), 6.0) * 0.55;
  vec3 horizonHaze = uHazeColor + vec3(0.30, 0.18, 0.06) * sunScatter;
  if (uLowMistDensity > 0.01) {
    float valley = 1.0 - smoothstep(10.0, uLowMistHeight, vTerrWorldPos.y);
    float mistDist = 1.0 - exp(-dist * 0.00075 * (0.35 + 1.15 * uLowMistDensity));
    float mistBand = clamp(valley * mistDist * uLowMistDensity, 0.0, 0.92);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uMistColor, mistBand);
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, horizonHaze, clamp(fogAmt, 0.0, 0.985));
}`
      );
  };

  return mat;
}

export function refreshTerrainMaterialTextures(mat, textures) {
  if (!mat?.userData?.terrainUniforms) return;
  const u = mat.userData.terrainUniforms;
  const theaterId = mat.userData.theaterId;
  const chosen = selectTexturesForTheater(theaterId, textures);
  u.uGroundTex.value = chosen.ground;
  u.uCliffTex.value = chosen.cliff;
  u.uAccentTex.value = chosen.accent;

  const cfg = BIOME_CONFIG[theaterId] || BIOME_CONFIG.PACIFIC_ATOLL;
  const normTex = chosen.normal.clone();
  normTex.repeat.set(cfg.normalRepeat, cfg.normalRepeat);
  normTex.needsUpdate = true;
  mat.normalMap = normTex;
  mat.needsUpdate = true;
}

export function updateTerrainWeather(mat, { weather = 'sunny', theaterId = 'PACIFIC_ATOLL', hazeColor, hazeDensity } = {}) {
  if (!mat?.userData?.terrainUniforms) return;
  const u = mat.userData.terrainUniforms;
  u.uWetness.value = weather === 'rainy' ? 1.0 : 0.0;
  u.uSnowBoost.value = weather === 'snowy' ? 0.95 : 0.0;
  u.uLowMistDensity.value =
    weather === 'foggy' ? 1.0 : weather === 'snowy' ? 0.45 : weather === 'rainy' ? 0.38 : 0.08;
  u.uLowMistHeight.value = theaterId === 'NORWEGIAN_FJORD' ? 320.0 : 210.0;
  if (hazeColor !== undefined) {
    u.uHazeColor.value.setHex(hazeColor);
    u.uMistColor.value.setHex(hazeColor);
  }
  if (hazeDensity !== undefined) {
    u.uHazeDensity.value = hazeDensity;
  }
  mat.envMapIntensity = weather === 'rainy' ? 2.4 : weather === 'snowy' ? 1.25 : 1.0;
}
