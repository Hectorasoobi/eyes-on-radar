// Atmospheric Sky, Reflective Ocean (Water.js + Sky.js + PMREMGenerator),
// 3D Layered CloudDeck, and Per-Theater Dynamic Wind & Lighting Presets.
// Preserves the stylized sunset sky for the Hangar Diorama while delivering
// breathtaking 16km combat atmospheres across Pacific Atoll, Norwegian Fjord, and El Alamein.

import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { WORLD } from '../config.js';
import { CloudDeck } from './CloudDeck.js';

const HANGAR_SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HANGAR_SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uCloudLight;
  uniform vec3 uCloudShadow;
  uniform vec3 uSunDir;
  uniform float uSunIntensity;
  uniform float uCloudOpacity;
  uniform float uTime;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    v += 0.55 * noise2(p);
    v += 0.28 * noise2(p * 2.05 + vec2(11.3, 4.7));
    v += 0.17 * noise2(p * 4.15 - vec2(5.1, 8.9));
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos - cameraPosition);
    float h = clamp(dir.y, -0.15, 1.0);

    vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(-0.02, 0.22, h));
    sky = mix(sky, uTopColor, smoothstep(0.16, 0.72, h));

    vec3 sunDir = normalize(uSunDir);
    float sunAmt = max(dot(dir, sunDir), 0.0);

    sky += uSunColor * pow(sunAmt, 7.0) * 0.55 * uSunIntensity;
    sky += vec3(1.0, 0.92, 0.72) * smoothstep(0.9945, 0.9982, sunAmt) * 2.4 * uSunIntensity;

    float horizonGlow = pow(1.0 - abs(dir.y), 6.5) * (0.32 + 0.68 * pow(sunAmt, 1.8));
    sky += uHorizonColor * horizonGlow * 0.28 * mix(0.25, 1.0, uSunIntensity);

    if (dir.y > 0.02) {
      vec2 cloudUv = dir.xz / (max(dir.y, 0.08) + 0.14) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
      cloudUv = floor(cloudUv * 42.0) / 42.0;
      float rawCloud = fbm3(cloudUv);
      float mask = smoothstep(0.46, 0.80, rawCloud) * smoothstep(0.02, 0.18, dir.y);
      float banded = floor(mask * 3.5 + 0.25) / 3.5;

      float sunRim = clamp(pow(sunAmt, 2.2) * 0.85 * uSunIntensity + (1.0 - smoothstep(0.05, 0.48, dir.y)) * 0.35, 0.0, 1.0);
      vec3 cloudCol = mix(uCloudShadow, uCloudLight, sunRim);
      sky = mix(sky, cloudCol, banded * uCloudOpacity);
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

function makeFallbackWaterNormals() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      const dx =
        Math.cos(u * 2 + v) * 0.35 +
        Math.cos(u * 4 - v * 3) * 0.22 +
        Math.cos(u * 6 + v * 5) * 0.12;
      const dz =
        Math.sin(v * 2 - u) * 0.35 +
        Math.sin(v * 5 + u * 2) * 0.22 +
        Math.sin(v * 7 - u * 4) * 0.12;
      const nx = Math.max(-1, Math.min(1, dx * 0.45));
      const ny = Math.max(-1, Math.min(1, dz * 0.45));
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export const THEATER_ATMOS = {
  PACIFIC_ATOLL: {
    elevation: 9.5,
    azimuth: -136,
    turbidity: 5.0,
    rayleigh: 2.3,
    mieCoefficient: 0.0055,
    mieDirectionalG: 0.84,
    skyLum: 0.4,
    skySat: 1.3,
    zenithTint: [0.62, 0.8, 1.22],
    horizonTint: [1.1, 0.95, 0.8],
    sunColor: 0xffd092,
    sunIntensity: 2.85,
    hemiSky: 0xc2e2fc,
    hemiGround: 0x26445c,
    hemiIntensity: 1.5,
    hasWater: true,
    waterColor: 0x07405a,
    waterSunColor: 0xffc97a,
    distortionScale: 3.0,
    waterSize: 0.72,
    fogColor: 0x9fa8b6,
    fogDensity: 0.00011,
    windBase: { x: 9.5, z: 3.2, strength: 1.0 },
  },
  NORWEGIAN_FJORD: {
    elevation: 13.5,
    azimuth: -142,
    turbidity: 3.2,
    rayleigh: 1.45,
    mieCoefficient: 0.012,
    mieDirectionalG: 0.65,
    skyLum: 0.36,
    skySat: 1.15,
    zenithTint: [0.7, 0.84, 1.12],
    horizonTint: [0.92, 0.98, 1.06],
    sunColor: 0xd0e2f5,
    sunIntensity: 2.1,
    hemiSky: 0xa6c2dc,
    hemiGround: 0x34424e,
    hemiIntensity: 1.55,
    hasWater: true,
    waterColor: 0x0b2a3d,
    waterSunColor: 0xcfe2f5,
    distortionScale: 2.6,
    waterSize: 0.82,
    fogColor: 0x74879c,
    fogDensity: 0.000145,
    windBase: { x: 13.0, z: 5.5, strength: 1.35 },
  },
  EL_ALAMEIN: {
    elevation: 16.0,
    azimuth: -125,
    turbidity: 7.5,
    rayleigh: 2.6,
    mieCoefficient: 0.011,
    mieDirectionalG: 0.82,
    skyLum: 0.42,
    skySat: 1.2,
    zenithTint: [0.72, 0.84, 1.1],
    horizonTint: [1.12, 0.98, 0.8],
    sunColor: 0xffd496,
    sunIntensity: 2.9,
    hemiSky: 0xffe2ba,
    hemiGround: 0x8e6f48,
    hemiIntensity: 1.55,
    hasWater: false,
    waterColor: 0x0b3a58,
    waterSunColor: 0xffd496,
    distortionScale: 3.0,
    waterSize: 0.75,
    fogColor: 0xc9a77f,
    fogDensity: 0.00013,
    windBase: { x: 11.0, z: -4.2, strength: 1.15 },
  },
  BOSPHORUS_CITY: {
    elevation: 6.5,
    azimuth: -118,
    turbidity: 6.0,
    rayleigh: 2.8,
    mieCoefficient: 0.0068,
    mieDirectionalG: 0.85,
    skyLum: 0.38,
    skySat: 1.3,
    zenithTint: [0.7, 0.72, 1.18],
    horizonTint: [1.14, 0.9, 0.86],
    sunColor: 0xffb470,
    sunIntensity: 2.45,
    hemiSky: 0x7c9ec2,
    hemiGround: 0x2a2832,
    hemiIntensity: 1.45,
    hasWater: true,
    waterColor: 0x0a3047,
    waterSunColor: 0xffb874,
    distortionScale: 2.8,
    waterSize: 0.78,
    fogColor: 0x8c8090,
    fogDensity: 0.000125,
    windBase: { x: 8.5, z: 3.8, strength: 0.95 },
  },
};

function patchSkyMaterial(skyObj) {
  const m = skyObj.material;
  m.uniforms.uSkyLum = { value: 0.4 };
  m.uniforms.uSkySat = { value: 1.25 };
  m.uniforms.uZenithTint = { value: new THREE.Vector3(0.66, 0.82, 1.18) };
  m.uniforms.uHorizonTint = { value: new THREE.Vector3(1.08, 0.96, 0.84) };
  m.fragmentShader = m.fragmentShader
    .replace(
      'uniform vec3 up;',
      'uniform vec3 up;\nuniform float uSkyLum;\nuniform float uSkySat;\nuniform vec3 uZenithTint;\nuniform vec3 uHorizonTint;'
    )
    .replace(
      'gl_FragColor = vec4( retColor, 1.0 );',
      `vec3 eorDir = normalize( vWorldPosition - cameraPosition );
float eorUp = clamp( eorDir.y, 0.0, 1.0 );
vec3 eorCol = retColor * uSkyLum;
float eorL = dot( eorCol, vec3( 0.2126, 0.7152, 0.0722 ) );
eorCol = max( mix( vec3( eorL ), eorCol, uSkySat ), 0.0 );
eorCol *= mix( uHorizonTint, uZenithTint, smoothstep( 0.02, 0.55, eorUp ) );
gl_FragColor = vec4( eorCol, 1.0 );`
    );
  m.needsUpdate = true;
}

function setSkyGrade(skyObj, spec = {}) {
  const u = skyObj.material.uniforms;
  u.uSkyLum.value = spec.skyLum ?? 0.42;
  u.uSkySat.value = spec.skySat ?? 1.2;
  if (spec.zenithTint) u.uZenithTint.value.fromArray(spec.zenithTint);
  else u.uZenithTint.value.set(0.66, 0.82, 1.18);
  if (spec.horizonTint) u.uHorizonTint.value.fromArray(spec.horizonTint);
  else u.uHorizonTint.value.set(1.08, 0.96, 0.84);
}

export function createSkyAndOcean(scene, renderer = null) {
  const sunDirection = new THREE.Vector3(-0.72, 0.21, -0.66).normalize();
  let activeMode = 'hangar';
  let activeTheater = 'PACIFIC_ATOLL';
  let activeCombatWeather = 'sunny';
  let baseSunIntensity = 2.65;
  let baseHemiIntensity = 1.35;
  let baseSunColorHex = 0xffcfa0;
  let currentFogConfig = { color: 0x9fa8b6, density: 0.00011 };

  const sunLight = new THREE.DirectionalLight(0xffcfa0, 2.65);
  sunLight.position.copy(sunDirection).multiplyScalar(320);
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -26;
  sunLight.shadow.camera.right = 26;
  sunLight.shadow.camera.top = 26;
  sunLight.shadow.camera.bottom = -26;
  sunLight.shadow.camera.near = 140;
  sunLight.shadow.camera.far = 520;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xa4c8eb, 0x364234, 1.35);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x88acd4, 0.82);
  fillLight.position.set(220, 140, 260);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffc48a, 0.22);
  scene.add(rimLight);

  function configureShadowRig(mode) {
    if (mode === 'combat') {
      sunLight.shadow.camera.left = -70;
      sunLight.shadow.camera.right = 70;
      sunLight.shadow.camera.top = 70;
      sunLight.shadow.camera.bottom = -70;
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 1400;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.045;
    } else {
      sunLight.shadow.camera.left = -38;
      sunLight.shadow.camera.right = 38;
      sunLight.shadow.camera.top = 38;
      sunLight.shadow.camera.bottom = -38;
      sunLight.shadow.camera.near = 120;
      sunLight.shadow.camera.far = 560;
      sunLight.shadow.bias = -0.0007;
      sunLight.shadow.normalBias = 0.025;
      sunLight.target.position.set(-4, 0, -6);
      sunLight.target.updateMatrixWorld();
    }
    sunLight.shadow.camera.updateProjectionMatrix();
  }

  // 1. Hangar Stylized Painted Sky Dome (keeps Lobby weather presets intact)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#1f3c63') },
    uMidColor: { value: new THREE.Color('#847f98') },
    uHorizonColor: { value: new THREE.Color('#f49c5e') },
    uSunColor: { value: new THREE.Color('#ffcf84') },
    uCloudLight: { value: new THREE.Color('#ffd3a8') },
    uCloudShadow: { value: new THREE.Color('#5b617a') },
    uSunDir: { value: sunDirection.clone() },
    uSunIntensity: { value: 1.0 },
    uCloudOpacity: { value: 0.72 },
    uTime: { value: 0 },
  };
  const skyGeo = new THREE.SphereGeometry(WORLD.skyRadius, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: HANGAR_SKY_VERTEX_SHADER,
    fragmentShader: HANGAR_SKY_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // 2. Three.js Atmospheric Preetham Sky for 16km Combat Theaters
  const combatSky = new Sky();
  combatSky.scale.setScalar(45000);
  combatSky.frustumCulled = false;
  combatSky.visible = false;
  patchSkyMaterial(combatSky);
  scene.add(combatSky);

  // 3. Reflective Animated Ocean (Three.js Water.js) with Procedural Normal Fallback
  const fallbackNormals = makeFallbackWaterNormals();
  const isMobile =
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 860;
  const waterTexSize = isMobile ? 256 : 512;

  const waterGeo = new THREE.PlaneGeometry(36000, 36000);
  const water = new Water(waterGeo, {
    textureWidth: waterTexSize,
    textureHeight: waterTexSize,
    waterNormals: fallbackNormals,
    sunDirection: sunDirection.clone(),
    sunColor: 0xffc97a,
    waterColor: 0x0b3a58,
    distortionScale: 3.4,
    fog: true,
  });
  water.material.fragmentShader = water.material.fragmentShader
    .replace('float rf0 = 0.3;', 'float rf0 = 0.08;')
    .replace(
      'vec3 outgoingLight = albedo;',
      'vec3 outgoingLight = albedo * vec3(0.92, 0.97, 1.02) + waterColor * 0.18 * (1.0 - reflectance) + specularLight * 0.55;'
    );
  water.material.needsUpdate = true;
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WORLD.waterLevel, 0);
  water.frustumCulled = false;
  water.material.uniforms.size.value = 0.72;
  water.visible = false;
  scene.add(water);

  // Async load high-detail Water normals from public/textures/waternormals.jpg
  new THREE.TextureLoader().load(
    `${import.meta.env.BASE_URL}textures/waternormals.jpg`,
    (loadedTex) => {
      loadedTex.wrapS = THREE.RepeatWrapping;
      loadedTex.wrapT = THREE.RepeatWrapping;
      water.material.uniforms.normalSampler.value = loadedTex;
    },
    undefined,
    () => {}
  );

  // 4. Layered 3D Billboard Cloud Deck (820m - 2,380m)
  const cloudDeck = new CloudDeck(scene);

  // 5. PMREMGenerator Environment Map Cache for realistic aircraft reflections
  let pmremGenerator = null;
  let envScene = null;
  let envSky = null;
  const envCache = new Map();

  function applyEnvForSkyParams(cacheKey, skyParams) {
    if (!renderer) return;
    try {
      if (envCache.has(cacheKey)) {
        scene.environment = envCache.get(cacheKey).texture;
        scene.environmentIntensity = 0.85;
        return;
      }
      if (!pmremGenerator) {
        pmremGenerator = new THREE.PMREMGenerator(renderer);
        pmremGenerator.compileEquirectangularShader();
        envScene = new THREE.Scene();
        envSky = new Sky();
        envSky.scale.setScalar(10000);
        patchSkyMaterial(envSky);
        envScene.add(envSky);
      }
      const u = envSky.material.uniforms;
      u.turbidity.value = skyParams.turbidity;
      u.rayleigh.value = skyParams.rayleigh;
      u.mieCoefficient.value = skyParams.mieCoefficient;
      u.mieDirectionalG.value = skyParams.mieDirectionalG;
      u.sunPosition.value.copy(skyParams.sunVec);
      setSkyGrade(envSky, skyParams);

      const rt = pmremGenerator.fromScene(envScene, 0.04);
      envCache.set(cacheKey, rt);
      scene.environment = rt.texture;
      scene.environmentIntensity = 0.85;
    } catch {
      // Non-fatal fallback if WebGL context does not support PMREM
    }
  }

  function computeSunVector(elevationDeg, azimuthDeg) {
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);
    return new THREE.Vector3().setFromSphericalCoords(1, phi, theta).normalize();
  }

  function setAtmosphere(mode, weatherOrTheater = 'sunny', combatWeather = 'sunny') {
    activeMode = mode;

    if (mode === 'hangar') {
      configureShadowRig('hangar');
      sunDirection.set(-0.78, 0.25, -0.57).normalize();
      rimLight.intensity = 0.22;
      rimLight.position.set(sunDirection.x, 0.12, sunDirection.z).normalize().multiplyScalar(500);
      skyUniforms.uSunDir.value.copy(sunDirection);
      skyMesh.visible = true;
      combatSky.visible = false;
      activeCombatWeather = ['sunny', 'rainy', 'foggy', 'snowy'].includes(weatherOrTheater)
        ? weatherOrTheater
        : 'sunny';
      water.visible = true;
      water.position.y = -6.5;
      cloudDeck.setVisible(false);

      const wu = water.material.uniforms;
      wu.sunDirection.value.copy(sunDirection);
      if (weatherOrTheater === 'rainy') {
        wu.waterColor.value.setHex(0x051828);
        wu.sunColor.value.setHex(0x7c9cb8);
        wu.distortionScale.value = 5.6;
        wu.size.value = 1.2;
      } else if (weatherOrTheater === 'foggy') {
        wu.waterColor.value.setHex(0x1c3544);
        wu.sunColor.value.setHex(0xc8d4df);
        wu.distortionScale.value = 1.8;
        wu.size.value = 1.6;
      } else if (weatherOrTheater === 'snowy') {
        wu.waterColor.value.setHex(0x0f2c42);
        wu.sunColor.value.setHex(0xd4e6f8);
        wu.distortionScale.value = 3.2;
        wu.size.value = 1.4;
      } else {
        wu.waterColor.value.setHex(0x083b5c);
        wu.sunColor.value.setHex(0xffc876);
        wu.distortionScale.value = 2.8;
        wu.size.value = 1.4;
      }

      if (weatherOrTheater === 'rainy') {
        skyUniforms.uTopColor.value.set('#18202a');
        skyUniforms.uMidColor.value.set('#374452');
        skyUniforms.uHorizonColor.value.set('#5c6c7c');
        skyUniforms.uSunColor.value.set('#8ca2b8');
        skyUniforms.uCloudLight.value.set('#5a6878');
        skyUniforms.uCloudShadow.value.set('#222a34');
        skyUniforms.uSunIntensity.value = 0.08;
        skyUniforms.uCloudOpacity.value = 0.94;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0x98b6d4);
        sunLight.intensity = 1.25;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0x7a92aa);
        hemiLight.groundColor.setHex(0x1f2730);
        hemiLight.intensity = 1.3;
        fillLight.color.setHex(0x6c8299);
        fillLight.intensity = 0.6;
        baseSunColorHex = 0x98b6d4;
        baseSunIntensity = 1.25;
        baseHemiIntensity = 1.3;

        applyEnvForSkyParams('hangar:rainy', {
          turbidity: 2.5,
          rayleigh: 0.7,
          mieCoefficient: 0.025,
          mieDirectionalG: 0.45,
          skyLum: 0.24,
          skySat: 0.85,
          zenithTint: [0.55, 0.7, 0.95],
          horizonTint: [0.68, 0.76, 0.86],
          sunVec: computeSunVector(18, -135),
        });
      } else if (weatherOrTheater === 'foggy') {
        skyUniforms.uTopColor.value.set('#6a7a8a');
        skyUniforms.uMidColor.value.set('#96a4b2');
        skyUniforms.uHorizonColor.value.set('#bac6d2');
        skyUniforms.uSunColor.value.set('#dce4ec');
        skyUniforms.uCloudLight.value.set('#cfd8e0');
        skyUniforms.uCloudShadow.value.set('#7a8794');
        skyUniforms.uSunIntensity.value = 0.22;
        skyUniforms.uCloudOpacity.value = 0.88;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xc8d4df);
        sunLight.intensity = 1.2;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xb4c2cf);
        hemiLight.groundColor.setHex(0x646e78);
        hemiLight.intensity = 1.5;
        fillLight.color.setHex(0x9aa8b6);
        fillLight.intensity = 0.72;
        baseSunColorHex = 0xc8d4df;
        baseSunIntensity = 1.2;
        baseHemiIntensity = 1.5;

        applyEnvForSkyParams('hangar:foggy', {
          turbidity: 4.5,
          rayleigh: 0.9,
          mieCoefficient: 0.02,
          mieDirectionalG: 0.5,
          skyLum: 0.34,
          skySat: 0.6,
          zenithTint: [0.75, 0.82, 0.92],
          horizonTint: [0.85, 0.88, 0.92],
          sunVec: computeSunVector(16, -135),
        });
      } else if (weatherOrTheater === 'snowy') {
        skyUniforms.uTopColor.value.set('#3d5064');
        skyUniforms.uMidColor.value.set('#8094a8');
        skyUniforms.uHorizonColor.value.set('#c4d2e0');
        skyUniforms.uSunColor.value.set('#e6eef8');
        skyUniforms.uCloudLight.value.set('#e2eaf2');
        skyUniforms.uCloudShadow.value.set('#647486');
        skyUniforms.uSunIntensity.value = 0.35;
        skyUniforms.uCloudOpacity.value = 0.9;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xd6e8fc);
        sunLight.intensity = 1.65;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xc4d8ec);
        hemiLight.groundColor.setHex(0x7d8b96);
        hemiLight.intensity = 1.5;
        fillLight.color.setHex(0xb4cae0);
        fillLight.intensity = 0.75;
        baseSunColorHex = 0xd6e8fc;
        baseSunIntensity = 1.65;
        baseHemiIntensity = 1.5;

        applyEnvForSkyParams('hangar:snowy', {
          turbidity: 3.0,
          rayleigh: 1.1,
          mieCoefficient: 0.015,
          mieDirectionalG: 0.55,
          skyLum: 0.36,
          skySat: 0.9,
          zenithTint: [0.68, 0.82, 1.08],
          horizonTint: [0.88, 0.94, 1.04],
          sunVec: computeSunVector(20, -135),
        });
      } else {
        skyUniforms.uTopColor.value.set('#142f58');
        skyUniforms.uMidColor.value.set('#687498');
        skyUniforms.uHorizonColor.value.set('#f49852');
        skyUniforms.uSunColor.value.set('#ffd27a');
        skyUniforms.uCloudLight.value.set('#ffe2b4');
        skyUniforms.uCloudShadow.value.set('#465070');
        skyUniforms.uSunIntensity.value = 0.92;
        skyUniforms.uCloudOpacity.value = 0.76;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xffd2a0);
        sunLight.intensity = 2.95;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xb4d6f4);
        hemiLight.groundColor.setHex(0x465442);
        hemiLight.intensity = 1.55;
        fillLight.color.setHex(0x88acd4);
        fillLight.intensity = 0.85;
        baseSunColorHex = 0xffd2a0;
        baseSunIntensity = 2.95;
        baseHemiIntensity = 1.55;

        applyEnvForSkyParams('hangar:sunny', {
          turbidity: 5.5,
          rayleigh: 2.3,
          mieCoefficient: 0.0055,
          mieDirectionalG: 0.84,
          skyLum: 0.44,
          skySat: 1.32,
          zenithTint: [0.6, 0.78, 1.24],
          horizonTint: [1.14, 0.94, 0.78],
          sunVec: computeSunVector(10.5, -136),
        });
      }
      return;
    }

    // Combat 16km Theater Atmosphere + 4 Extreme Weather Overrides
    const theaterId = THEATER_ATMOS[weatherOrTheater] ? weatherOrTheater : 'PACIFIC_ATOLL';
    activeTheater = theaterId;
    activeCombatWeather = ['sunny', 'rainy', 'foggy', 'snowy'].includes(combatWeather)
      ? combatWeather
      : 'sunny';
    const spec = THEATER_ATMOS[theaterId];

    const sunVec = computeSunVector(spec.elevation, spec.azimuth);
    sunDirection.copy(sunVec);

    let turbidity = spec.turbidity;
    let skyLum = spec.skyLum;
    let skySat = spec.skySat;
    let zenithTint = [...spec.zenithTint];
    let horizonTint = [...spec.horizonTint];
    let sunColor = spec.sunColor;
    let sunIntensity = spec.sunIntensity;
    let hemiSky = spec.hemiSky;
    let hemiGround = spec.hemiGround;
    let hemiIntensity = spec.hemiIntensity;
    let waterColor = spec.waterColor;
    let waterSunColor = spec.waterSunColor;
    let distortionScale = spec.distortionScale;
    let fogColor = spec.fogColor;
    let fogDensity = spec.fogDensity;

    if (activeCombatWeather === 'rainy') {
      turbidity = Math.min(18, spec.turbidity + 6.5);
      skyLum = 0.22;
      skySat = 0.85;
      zenithTint = [0.46, 0.62, 0.88];
      horizonTint = [0.58, 0.68, 0.80];
      sunColor = 0x8eaad0;
      sunIntensity = spec.sunIntensity * 0.42;
      hemiSky = 0x627c98;
      hemiGround = 0x1e2832;
      hemiIntensity = 1.25;
      waterColor = 0x051c2e;
      waterSunColor = 0x7ea2c6;
      distortionScale = spec.distortionScale * 1.85;
      fogColor = 0x4b5c6e;
      fogDensity = spec.fogDensity * 2.2;
    } else if (activeCombatWeather === 'foggy') {
      const isDesert = theaterId === 'EL_ALAMEIN';
      turbidity = 12.0;
      skyLum = 0.34;
      skySat = 0.55;
      zenithTint = isDesert ? [0.95, 0.86, 0.72] : [0.78, 0.84, 0.90];
      horizonTint = isDesert ? [1.10, 0.94, 0.74] : [0.88, 0.91, 0.94];
      sunColor = isDesert ? 0xf5c892 : 0xd2dce6;
      sunIntensity = spec.sunIntensity * 0.50;
      hemiSky = isDesert ? 0xdec09a : 0xb2bec8;
      hemiIntensity = 1.48;
      waterColor = 0x1b3446;
      waterSunColor = 0xc8d4df;
      fogColor = isDesert ? 0xd9b382 : 0x96a3b0;
      fogDensity = 0.00052;
    } else if (activeCombatWeather === 'snowy') {
      turbidity = 4.2;
      skyLum = 0.35;
      skySat = 0.88;
      zenithTint = [0.64, 0.80, 1.12];
      horizonTint = [0.88, 0.94, 1.05];
      sunColor = 0xd6e8ff;
      sunIntensity = spec.sunIntensity * 0.74;
      hemiSky = 0xc2d8ee;
      hemiGround = 0x6c7c8c;
      hemiIntensity = 1.58;
      waterColor = 0x103046;
      waterSunColor = 0xd2e4f8;
      distortionScale = spec.distortionScale * 1.25;
      fogColor = 0xb6c8da;
      fogDensity = 0.00044;
    } else {
      // Hyper-Golden Sunny Contrast
      skySat = Math.min(1.42, spec.skySat * 1.12);
      sunIntensity = spec.sunIntensity * 1.18;
      horizonTint = [
        spec.horizonTint[0] * 1.06,
        spec.horizonTint[1] * 1.01,
        spec.horizonTint[2] * 0.95,
      ];
    }

    currentFogConfig = { color: fogColor, density: fogDensity };
    baseSunColorHex = sunColor;
    baseSunIntensity = sunIntensity;
    baseHemiIntensity = hemiIntensity;

    skyMesh.visible = false;
    combatSky.visible = true;
    const skyU = combatSky.material.uniforms;
    skyU.turbidity.value = turbidity;
    skyU.rayleigh.value = spec.rayleigh;
    skyU.mieCoefficient.value = spec.mieCoefficient;
    skyU.mieDirectionalG.value = spec.mieDirectionalG;
    skyU.sunPosition.value.copy(sunVec);
    setSkyGrade(combatSky, { skyLum, skySat, zenithTint, horizonTint });

    sunLight.position.copy(sunVec).multiplyScalar(1800);
    sunLight.color.setHex(sunColor);
    sunLight.intensity = sunIntensity;
    sunLight.castShadow = true;
    configureShadowRig('combat');

    rimLight.intensity = activeCombatWeather === 'sunny' ? 0.44 : 0.28;
    rimLight.position.set(sunVec.x, 0.12, sunVec.z).normalize().multiplyScalar(500);

    hemiLight.color.setHex(hemiSky);
    hemiLight.groundColor.setHex(hemiGround);
    hemiLight.intensity = hemiIntensity;

    fillLight.color.setHex(0x88acd4);
    fillLight.intensity = activeCombatWeather === 'rainy' ? 0.56 : 0.80;

    water.visible = spec.hasWater;
    water.position.y = WORLD.waterLevel;
    if (spec.hasWater) {
      const wu = water.material.uniforms;
      wu.sunDirection.value.copy(sunVec);
      wu.sunColor.value.setHex(waterSunColor);
      wu.waterColor.value.setHex(waterColor);
      wu.distortionScale.value = distortionScale;
      wu.size.value = spec.waterSize;
    }

    cloudDeck.setTheater(theaterId, fogColor, fogDensity, activeCombatWeather);
    cloudDeck.setSunDir(sunVec);
    cloudDeck.setVisible(true);

    applyEnvForSkyParams(`combat:${theaterId}:${activeCombatWeather}`, {
      turbidity,
      rayleigh: spec.rayleigh,
      mieCoefficient: spec.mieCoefficient,
      mieDirectionalG: spec.mieDirectionalG,
      skyLum,
      skySat,
      zenithTint,
      horizonTint,
      sunVec,
    });
  }

  function setLightningFlash(intensity = 0) {
    if (intensity > 0.005) {
      sunLight.color.setHex(0xdbeaff);
      sunLight.intensity = baseSunIntensity + intensity * 4.5;
      hemiLight.intensity = baseHemiIntensity + intensity * 2.2;
    } else {
      sunLight.color.setHex(baseSunColorHex);
      sunLight.intensity = baseSunIntensity;
      hemiLight.intensity = baseHemiIntensity;
    }
  }

  function getCurrentFogConfig() {
    return currentFogConfig;
  }

  function getWindState(elapsed = 0) {
    const spec = THEATER_ATMOS[activeTheater] || THEATER_ATMOS.PACIFIC_ATOLL;
    const base = spec.windBase;
    const wMult =
      activeMode === 'combat'
        ? activeCombatWeather === 'rainy'
          ? 1.6
          : activeCombatWeather === 'snowy'
            ? 1.85
            : 1.0
        : 0.7;
    const gust = (1 + Math.sin(elapsed * 0.42) * 0.25 + Math.cos(elapsed * 0.87) * 0.12) * wMult;
    return {
      x: base.x * gust,
      z: base.z * gust,
      strength: base.strength * gust,
      gust,
    };
  }

  function sampleCloudDensity(pos) {
    if (activeMode !== 'combat') return 0;
    return cloudDeck.sampleDensity(pos);
  }

  function update(dt, elapsed, cameraPos, playerPos = null) {
    skyUniforms.uTime.value = elapsed;

    if (cameraPos) {
      skyMesh.position.copy(cameraPos);
      if (combatSky.visible) {
        combatSky.position.copy(cameraPos);
      }
    }

    if (activeMode === 'combat' && playerPos) {
      const snap = 140 / 1024;
      sunLight.target.position.set(
        Math.round(playerPos.x / snap) * snap,
        playerPos.y,
        Math.round(playerPos.z / snap) * snap
      );
      sunLight.position.copy(sunLight.target.position).addScaledVector(sunDirection, 600);
      sunLight.target.updateMatrixWorld();
    }

    if (water.visible) {
      const waveRate = activeCombatWeather === 'rainy' ? 0.92 : activeCombatWeather === 'foggy' ? 0.36 : 0.54;
      water.material.uniforms.time.value += dt * waveRate;
    }

    if (cloudDeck.mesh.visible) {
      const wind = getWindState(elapsed);
      cloudDeck.update(dt, wind);
    }
  }

  return {
    sunDirection,
    sunLight,
    hemiLight,
    fillLight,
    rimLight,
    skyMesh,
    combatSky,
    water,
    oceanMesh: water,
    cloudDeck,
    setAtmosphere,
    setLightningFlash,
    getCurrentFogConfig,
    getWindState,
    sampleCloudDensity,
    update,
  };
}
