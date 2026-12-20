// Atmospheric Sky, Reflective Ocean (Water.js + Sky.js + PMREMGenerator),
// 3D Layered CloudDeck, and Per-Theater Dynamic Wind & Lighting Presets.
// Preserves the stylized sunset sky for the Hangar Diorama while delivering
// breathtaking 16km combat atmospheres across Pacific Atoll, Norwegian Fjord, and El Alamein.

import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { WORLD } from '../config.js';
import { PSX_SHARED_UNIFORMS } from '../vfx/psxPipeline.js';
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
  uniform vec3 uFogHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uCloudLight;
  uniform vec3 uCloudShadow;
  uniform vec3 uSunDir;
  uniform float uSunIntensity;
  uniform float uCloudOpacity;
  uniform float uTime;
  uniform float uPsxMode;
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

  float fbm4(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(7.3, 3.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos - cameraPosition);
    float h = clamp(dir.y, -0.15, 1.0);

    vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(-0.02, 0.24, h));
    sky = mix(sky, uTopColor, smoothstep(0.18, 0.74, h));

    vec3 sunDir = normalize(uSunDir);
    float sunAmt = max(dot(dir, sunDir), 0.0);

    sky += uSunColor * pow(sunAmt, 6.0) * 0.62 * uSunIntensity;
    sky += uSunColor * pow(sunAmt, 24.0) * 0.55 * uSunIntensity;
    sky += vec3(1.0, 0.90, 0.68) * smoothstep(0.9945, 0.9984, sunAmt) * 2.2 * uSunIntensity;

    float horizonGlow = pow(1.0 - abs(dir.y), 5.8) * (0.36 + 0.64 * pow(sunAmt, 1.6));
    sky += uHorizonColor * horizonGlow * 0.34 * mix(0.28, 1.0, uSunIntensity);

    if (dir.y > 0.01) {
      if (uPsxMode > 0.5) {
        vec2 cloudUv = dir.xz / (max(dir.y, 0.08) + 0.14) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
        cloudUv = floor(cloudUv * 42.0) / 42.0;
        float rawCloud = fbm3(cloudUv);
        float mask = smoothstep(0.46, 0.80, rawCloud) * smoothstep(0.02, 0.18, dir.y);
        float banded = floor(mask * 3.5 + 0.25) / 3.5;

        float sunRim = clamp(pow(sunAmt, 2.2) * 0.85 * uSunIntensity + (1.0 - smoothstep(0.05, 0.48, dir.y)) * 0.35, 0.0, 1.0);
        vec3 cloudCol = mix(uCloudShadow, uCloudLight, sunRim);
        sky = mix(sky, cloudCol, banded * uCloudOpacity);
      } else {
        vec2 baseUv = dir.xz / (max(dir.y, 0.06) + 0.16) * 1.35 + vec2(uTime * 0.006, uTime * 0.0022);
        vec2 warp = vec2(fbm4(baseUv * 0.7 + vec2(4.2, 1.9)), fbm4(baseUv * 0.7 - vec2(2.7, 6.4)));
        float rawCloud = fbm4(baseUv + warp * 0.85);
        float heightFade = smoothstep(0.015, 0.16, dir.y) * (1.0 - smoothstep(0.62, 0.96, dir.y) * 0.28);
        float mask = smoothstep(0.40, 0.78, rawCloud) * heightFade;
        // Backlit crimson-amber undersides near the sun, cool slate-indigo crowns away from sun
        float strataLit = clamp(fbm4(baseUv + sunDir.xz * 0.22 + warp * 0.5) - rawCloud + 0.42, 0.0, 1.0);
        float sunForward = pow(sunAmt, 2.6) * uSunIntensity;
        float rimLit = clamp(strataLit * 0.7 + sunForward * 0.9 + (1.0 - smoothstep(0.03, 0.42, dir.y)) * 0.32, 0.0, 1.0);
        vec3 cloudCol = mix(uCloudShadow, uCloudLight, rimLit);
        // Edge forward-scattering glow
        float edgeMask = smoothstep(0.08, 0.45, mask) * (1.0 - smoothstep(0.45, 0.92, mask));
        cloudCol += uSunColor * edgeMask * pow(sunAmt, 4.0) * 0.85 * uSunIntensity;
        sky = mix(sky, cloudCol, mask * uCloudOpacity);
      }
    }

    // Seamless Mourning Tide atmospheric horizon mist band dissolving distant sea & silhouettes
    float mistBand = exp(-max(dir.y, -0.02) * 11.5);
    vec3 mistTint = mix(uFogHorizonColor, uHorizonColor, 0.35 + 0.35 * pow(sunAmt, 2.0));
    sky = mix(sky, mistTint, clamp(mistBand * 0.86, 0.0, 0.92));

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

  const isMobileShadow =
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 860;
  const sunLight = new THREE.DirectionalLight(0xffc88a, 2.85);
  sunLight.position.copy(sunDirection).multiplyScalar(320);
  sunLight.shadow.mapSize.set(isMobileShadow ? 1024 : 2048, isMobileShadow ? 1024 : 2048);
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
    uTopColor: { value: new THREE.Color('#0f1f38') },
    uMidColor: { value: new THREE.Color('#544b66') },
    uHorizonColor: { value: new THREE.Color('#e57942') },
    uFogHorizonColor: { value: new THREE.Color('#d87e52') },
    uSunColor: { value: new THREE.Color('#ffd084') },
    uCloudLight: { value: new THREE.Color('#ffb886') },
    uCloudShadow: { value: new THREE.Color('#2c334a') },
    uSunDir: { value: sunDirection.clone() },
    uSunIntensity: { value: 0.96 },
    uCloudOpacity: { value: 0.8 },
    uTime: { value: 0 },
    uPsxMode: PSX_SHARED_UNIFORMS.uPsxMode,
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
    sunColor: 0xffc876,
    waterColor: 0x07253a,
    distortionScale: 3.0,
    fog: true,
  });
  Object.assign(water.material.uniforms, {
    uDeepColor: { value: new THREE.Color(0x061a2b) },
    uShallowColor: { value: new THREE.Color(0x164656) },
    uSparkleIntensity: { value: 1.05 },
    uFoamAmount: { value: 0.75 },
    uHorizonFogColor: { value: new THREE.Color(0xd87e52) },
    uHorizonFogDensity: { value: 0.0029 },
    uIsLobby: { value: 1.0 },
    uWeatherMode: { value: 0.0 },
    uPsxMode: PSX_SHARED_UNIFORMS.uPsxMode,
  });
  water.material.fragmentShader = /* glsl */ `
    uniform sampler2D mirrorSampler;
    uniform float alpha;
    uniform float time;
    uniform float size;
    uniform float distortionScale;
    uniform sampler2D normalSampler;
    uniform vec3 sunColor;
    uniform vec3 sunDirection;
    uniform vec3 eye;
    uniform vec3 waterColor;
    uniform vec3 uDeepColor;
    uniform vec3 uShallowColor;
    uniform float uSparkleIntensity;
    uniform float uFoamAmount;
    uniform vec3 uHorizonFogColor;
    uniform float uHorizonFogDensity;
    uniform float uIsLobby;
    uniform float uWeatherMode;
    uniform float uPsxMode;

    varying vec4 mirrorCoord;
    varying vec4 worldPosition;

    vec4 getNoise( vec2 uv ) {
      vec2 uv0 = ( uv / 103.0 ) + vec2( time / 17.0, time / 29.0 );
      vec2 uv1 = uv / 107.0 - vec2( time / -19.0, time / 31.0 );
      vec2 uv2 = uv / vec2( 8907.0, 9803.0 ) + vec2( time / 101.0, time / 97.0 );
      vec2 uv3 = uv / vec2( 1091.0, 1027.0 ) - vec2( time / 109.0, time / -113.0 );
      vec4 noise = texture2D( normalSampler, uv0 ) +
        texture2D( normalSampler, uv1 ) +
        texture2D( normalSampler, uv2 ) +
        texture2D( normalSampler, uv3 );
      return noise * 0.5 - 1.0;
    }

    float waterHash( vec2 p ) {
      return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 );
    }

    float waterNoise( vec2 p ) {
      vec2 i = floor( p );
      vec2 f = fract( p );
      vec2 u = f * f * ( 3.0 - 2.0 * f );
      return mix(
        mix( waterHash( i ), waterHash( i + vec2( 1.0, 0.0 ) ), u.x ),
        mix( waterHash( i + vec2( 0.0, 1.0 ) ), waterHash( i + vec2( 1.0, 1.0 ) ), u.x ),
        u.y
      );
    }

    #include <common>
    #include <packing>
    #include <bsdfs>
    #include <fog_pars_fragment>
    #include <logdepthbuf_pars_fragment>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>

      vec2 wxz = worldPosition.xz;
      vec4 noisePrimary = getNoise( wxz * size );
      vec4 noiseDetail = getNoise( wxz * size * 2.4 + vec2( time * 0.45, -time * 0.35 ) );
      vec3 combined = mix( noisePrimary.xzy, noiseDetail.xzy, 0.42 );
      float waveAmp = mix( 1.35, 1.95, clamp( uFoamAmount - 0.75, 0.0, 1.0 ) );
      vec3 surfaceNormal = normalize( vec3( combined.x * waveAmp, max( 0.35, combined.y ), combined.z * waveAmp ) );

      vec3 worldToEye = eye - worldPosition.xyz;
      float distance = max( 0.001, length( worldToEye ) );
      vec3 eyeDirection = worldToEye / distance;
      vec3 sunDirN = normalize( sunDirection );

      vec2 distortion = surfaceNormal.xz * ( 0.001 + 1.0 / distance ) * distortionScale;
      vec2 mirrorUv = mirrorCoord.xy / max( 0.001, mirrorCoord.w ) + distortion;
      vec3 reflectionSample = texture2D( mirrorSampler, clamp( mirrorUv, 0.002, 0.998 ) ).rgb;

      float theta = max( dot( eyeDirection, surfaceNormal ), 0.0 );
      float rf0 = 0.045;
      float reflectance = clamp( rf0 + ( 1.0 - rf0 ) * pow( 1.0 - theta, 4.2 ), 0.0, 0.96 );

      // Deep ocean vs shallow coastal tint
      float shoreMask = 0.0;
      float coastFoam = 0.0;
      if ( uIsLobby > 0.5 ) {
        float coastCurveZ = -58.0 - sin( wxz.x * 0.022 + 0.4 ) * 7.0 - cos( wxz.x * 0.048 ) * 3.5;
        float eastCoastX = 88.0 + sin( wxz.y * 0.03 ) * 8.0;
        float distNorth = max( 0.0, coastCurveZ - wxz.y );
        float distEast = max( 0.0, wxz.x - eastCoastX );
        float coastDist = wxz.x > eastCoastX && wxz.y > coastCurveZ ? distEast : ( wxz.y < coastCurveZ ? distNorth : 999.0 );
        if ( wxz.x > eastCoastX && wxz.y < coastCurveZ ) coastDist = min( distNorth, distEast );

        shoreMask = 1.0 - smoothstep( 4.0, 52.0, coastDist );

        // Animated lapping shoreline foam waves
        float lapNoise = waterNoise( wxz * 0.14 + vec2( time * 0.3, -time * 0.22 ) );
        float lapWave = sin( coastDist * 0.55 - time * 1.9 + lapNoise * 4.2 ) * 0.5 + 0.5;
        float coastRim = ( 1.0 - smoothstep( 0.0, 11.5, coastDist ) ) * ( 0.45 + 0.55 * lapWave );

        // Soft foam collars around pier (56, -76), USS Kidd (42, -172), and Escort (-48, -155)
        float dPier = length( ( wxz - vec2( 56.0, -76.0 ) ) * vec2( 0.65, 1.0 ) );
        float dKidd = length( ( wxz - vec2( 42.0, -172.0 ) ) * vec2( 1.25, 0.42 ) );
        float dEscort = length( ( wxz - vec2( -48.0, -155.0 ) ) * vec2( 1.2, 0.52 ) );
        float shipFoam = ( 1.0 - smoothstep( 5.0, 15.0, dPier ) ) * 0.65
          + ( 1.0 - smoothstep( 10.0, 26.0, dKidd ) ) * ( 0.5 + 0.5 * sin( dKidd * 0.7 - time * 2.1 ) )
          + ( 1.0 - smoothstep( 8.0, 20.0, dEscort ) ) * ( 0.5 + 0.5 * sin( dEscort * 0.8 - time * 2.3 ) );

        coastFoam = clamp( coastRim * 0.95 + shipFoam * 0.72, 0.0, 1.0 );
      }

      vec3 bodyColor = mix( uDeepColor, uShallowColor, shoreMask * 0.65 + ( 1.0 - theta ) * 0.14 );
      vec3 bodyScatter = mix( waterColor, bodyColor, 0.72 ) * ( 0.62 + 0.38 * theta );
      float diffAmt = max( dot( sunDirN, surfaceNormal ), 0.0 );
      vec3 litBody = ( bodyScatter + sunColor * diffAmt * 0.14 ) * mix( 0.85, 1.0, getShadowMask() );

      // Dark deep-water Fresnel reflection
      vec3 reflected = reflectionSample * mix( vec3( 0.86, 0.92, 1.0 ), vec3( 1.0 ), 0.5 );
      vec3 col = mix( litBody, reflected, reflectance );

      // Layered sun-path shimmer + crisp dancing micro-facet specular sparkles!
      vec3 sparkleN = normalize( mix( surfaceNormal, normalize( vec3( noiseDetail.x * 2.4, 0.95, noiseDetail.z * 2.4 ) ), 0.62 ) );
      vec3 reflSun = reflect( -sunDirN, sparkleN );
      float specAlign = max( dot( eyeDirection, reflSun ), 0.0 );
      float broadPath = pow( specAlign, 24.0 ) * 0.55;
      float crispGlint = pow( specAlign, 210.0 );
      float twinkle = 0.55 + 0.45 * sin( time * 4.6 + waterNoise( wxz * 0.32 + time * 0.4 ) * 22.0 );
      float distAtten = exp( -distance * ( uIsLobby > 0.5 ? 0.0014 : 0.00018 ) );
      vec3 sunSparkle = sunColor * ( broadPath + crispGlint * twinkle * 3.8 ) * uSparkleIntensity * distAtten;

      // Secondary subtle sky-crest glints across waves
      float skyCrest = pow( max( 0.0, dot( eyeDirection, reflect( vec3( 0.0, -1.0, 0.0 ), sparkleN ) ) ), 18.0 );
      float crestNoise = smoothstep( 0.56, 0.92, noiseDetail.y * 0.5 + 0.5 );
      vec3 skyGlint = mix( vec3( 0.68, 0.82, 0.96 ), sunColor, 0.35 ) * skyCrest * crestNoise * 0.28 * uSparkleIntensity * distAtten;

      col += sunSparkle + skyGlint;

      // Storm whitecaps + shoreline/ship foam
      float whitecapNoise = waterNoise( wxz * 0.09 + vec2( time * 0.7, -time * 0.4 ) );
      float whitecaps = max( 0.0, uFoamAmount - 0.88 ) * smoothstep( 0.64, 0.90, whitecapNoise * ( 0.6 + 0.6 * length( combined.xz ) ) );
      float totalFoam = clamp( coastFoam * min( 1.2, uFoamAmount ) + whitecaps * 0.85, 0.0, 0.92 );
      vec3 foamCol = mix( vec3( 0.66, 0.74, 0.78 ), vec3( 0.96, 0.93, 0.88 ), clamp( 0.3 + diffAmt * 0.7, 0.0, 1.0 ) );
      if ( uWeatherMode > 0.5 && uWeatherMode < 1.5 ) foamCol *= vec3( 0.74, 0.82, 0.90 ); // rainy storm blue
      if ( uWeatherMode > 1.5 && uWeatherMode < 2.5 ) foamCol *= vec3( 0.84, 0.90, 0.88 ); // foggy sage mist
      col = mix( col, foamCol, totalFoam * 0.78 );

      // Seamless horizon-matched exponential depth fog (linear HDR — no double tonemapping!)
      float fogAmt = 1.0 - exp( -uHorizonFogDensity * uHorizonFogDensity * distance * distance );
      float sunScatter = pow( max( dot( -eyeDirection, sunDirN ), 0.0 ), 5.0 ) * ( uWeatherMode < 0.5 ? 0.38 : 0.10 );
      vec3 finalFog = uHorizonFogColor + sunColor * sunScatter * 0.42;
      col = mix( col, finalFog, clamp( fogAmt, 0.0, 0.992 ) );

      gl_FragColor = vec4( col, alpha );
    }
  `;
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
      wu.uIsLobby.value = 1.0;
      if (weatherOrTheater === 'rainy') {
        wu.waterColor.value.setHex(0x061b2c);
        wu.uDeepColor.value.setHex(0x051422);
        wu.uShallowColor.value.setHex(0x163242);
        wu.sunColor.value.setHex(0x7ca2c4);
        wu.distortionScale.value = 5.4;
        wu.size.value = 1.15;
        wu.uSparkleIntensity.value = 0.52;
        wu.uFoamAmount.value = 1.45;
        wu.uHorizonFogColor.value.setHex(0x3d5166);
        wu.uHorizonFogDensity.value = 0.0046;
        wu.uWeatherMode.value = 1.0;
      } else if (weatherOrTheater === 'foggy') {
        wu.waterColor.value.setHex(0x23383b);
        wu.uDeepColor.value.setHex(0x17282b);
        wu.uShallowColor.value.setHex(0x3a5250);
        wu.sunColor.value.setHex(0xc8d8d0);
        wu.distortionScale.value = 1.7;
        wu.size.value = 1.5;
        wu.uSparkleIntensity.value = 0.42;
        wu.uFoamAmount.value = 0.58;
        wu.uHorizonFogColor.value.setHex(0xa6b8b0);
        wu.uHorizonFogDensity.value = 0.0066;
        wu.uWeatherMode.value = 2.0;
      } else if (weatherOrTheater === 'snowy') {
        wu.waterColor.value.setHex(0x0f273c);
        wu.uDeepColor.value.setHex(0x091b2b);
        wu.uShallowColor.value.setHex(0x2a485e);
        wu.sunColor.value.setHex(0xd8e8fa);
        wu.distortionScale.value = 3.0;
        wu.size.value = 1.3;
        wu.uSparkleIntensity.value = 0.92;
        wu.uFoamAmount.value = 0.88;
        wu.uHorizonFogColor.value.setHex(0xc4d4e2);
        wu.uHorizonFogDensity.value = 0.0039;
        wu.uWeatherMode.value = 3.0;
      } else {
        wu.waterColor.value.setHex(0x07253a);
        wu.uDeepColor.value.setHex(0x061a2b);
        wu.uShallowColor.value.setHex(0x164656);
        wu.sunColor.value.setHex(0xffc876);
        wu.distortionScale.value = 2.8;
        wu.size.value = 1.25;
        wu.uSparkleIntensity.value = 1.18;
        wu.uFoamAmount.value = 0.78;
        wu.uHorizonFogColor.value.setHex(0xd87e52);
        wu.uHorizonFogDensity.value = 0.0029;
        wu.uWeatherMode.value = 0.0;
      }

      if (weatherOrTheater === 'rainy') {
        skyUniforms.uTopColor.value.set('#0e1723');
        skyUniforms.uMidColor.value.set('#26374a');
        skyUniforms.uHorizonColor.value.set('#455c72');
        skyUniforms.uFogHorizonColor.value.set('#3d5166');
        skyUniforms.uSunColor.value.set('#7ea0c2');
        skyUniforms.uCloudLight.value.set('#485b6e');
        skyUniforms.uCloudShadow.value.set('#141d28');
        skyUniforms.uSunIntensity.value = 0.14;
        skyUniforms.uCloudOpacity.value = 0.95;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0x88a8ca);
        sunLight.intensity = 1.2;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0x6e88a6);
        hemiLight.groundColor.setHex(0x1c2530);
        hemiLight.intensity = 1.3;
        fillLight.color.setHex(0x5e7692);
        fillLight.intensity = 0.56;
        baseSunColorHex = 0x88a8ca;
        baseSunIntensity = 1.2;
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
        skyUniforms.uTopColor.value.set('#5d6e6d');
        skyUniforms.uMidColor.value.set('#8ea09d');
        skyUniforms.uHorizonColor.value.set('#b8c7bf');
        skyUniforms.uFogHorizonColor.value.set('#a6b8b0');
        skyUniforms.uSunColor.value.set('#d2ded8');
        skyUniforms.uCloudLight.value.set('#c4d2cb');
        skyUniforms.uCloudShadow.value.set('#6d7d7c');
        skyUniforms.uSunIntensity.value = 0.24;
        skyUniforms.uCloudOpacity.value = 0.9;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xc2d0ca);
        sunLight.intensity = 1.15;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xb0c0b8);
        hemiLight.groundColor.setHex(0x5c6966);
        hemiLight.intensity = 1.48;
        fillLight.color.setHex(0x94a6a0);
        fillLight.intensity = 0.68;
        baseSunColorHex = 0xc2d0ca;
        baseSunIntensity = 1.15;
        baseHemiIntensity = 1.48;

        applyEnvForSkyParams('hangar:foggy', {
          turbidity: 4.5,
          rayleigh: 0.9,
          mieCoefficient: 0.02,
          mieDirectionalG: 0.5,
          skyLum: 0.34,
          skySat: 0.55,
          zenithTint: [0.74, 0.84, 0.86],
          horizonTint: [0.84, 0.9, 0.88],
          sunVec: computeSunVector(16, -135),
        });
      } else if (weatherOrTheater === 'snowy') {
        skyUniforms.uTopColor.value.set('#364a60');
        skyUniforms.uMidColor.value.set('#8096aa');
        skyUniforms.uHorizonColor.value.set('#d4e2ee');
        skyUniforms.uFogHorizonColor.value.set('#c4d4e2');
        skyUniforms.uSunColor.value.set('#edf4fc');
        skyUniforms.uCloudLight.value.set('#e6eef6');
        skyUniforms.uCloudShadow.value.set('#5c6f82');
        skyUniforms.uSunIntensity.value = 0.34;
        skyUniforms.uCloudOpacity.value = 0.9;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xd8e8fa);
        sunLight.intensity = 1.6;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xc4d8ec);
        hemiLight.groundColor.setHex(0x748494);
        hemiLight.intensity = 1.5;
        fillLight.color.setHex(0xb0c8de);
        fillLight.intensity = 0.72;
        baseSunColorHex = 0xd8e8fa;
        baseSunIntensity = 1.6;
        baseHemiIntensity = 1.5;

        applyEnvForSkyParams('hangar:snowy', {
          turbidity: 3.0,
          rayleigh: 1.1,
          mieCoefficient: 0.015,
          mieDirectionalG: 0.55,
          skyLum: 0.36,
          skySat: 0.88,
          zenithTint: [0.68, 0.82, 1.08],
          horizonTint: [0.88, 0.94, 1.04],
          sunVec: computeSunVector(20, -135),
        });
      } else {
        skyUniforms.uTopColor.value.set('#0f1f38');
        skyUniforms.uMidColor.value.set('#544b66');
        skyUniforms.uHorizonColor.value.set('#e57942');
        skyUniforms.uFogHorizonColor.value.set('#d87e52');
        skyUniforms.uSunColor.value.set('#ffd084');
        skyUniforms.uCloudLight.value.set('#ffb886');
        skyUniforms.uCloudShadow.value.set('#2c334a');
        skyUniforms.uSunIntensity.value = 0.96;
        skyUniforms.uCloudOpacity.value = 0.8;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xffc88a);
        sunLight.intensity = 2.85;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0x86a8d0);
        hemiLight.groundColor.setHex(0x283238);
        hemiLight.intensity = 1.42;
        fillLight.color.setHex(0x7498c0);
        fillLight.intensity = 0.78;
        baseSunColorHex = 0xffc88a;
        baseSunIntensity = 2.85;
        baseHemiIntensity = 1.42;

        applyEnvForSkyParams('hangar:sunny', {
          turbidity: 6.2,
          rayleigh: 2.5,
          mieCoefficient: 0.006,
          mieDirectionalG: 0.86,
          skyLum: 0.44,
          skySat: 1.32,
          zenithTint: [0.54, 0.68, 1.18],
          horizonTint: [1.18, 0.86, 0.66],
          sunVec: computeSunVector(10.0, -136),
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
      skySat = 0.52;
      zenithTint = isDesert ? [0.95, 0.86, 0.72] : [0.74, 0.84, 0.84];
      horizonTint = isDesert ? [1.10, 0.94, 0.74] : [0.84, 0.90, 0.88];
      sunColor = isDesert ? 0xf5c892 : 0xcad8d2;
      sunIntensity = spec.sunIntensity * 0.48;
      hemiSky = isDesert ? 0xdec09a : 0xaebcb6;
      hemiIntensity = 1.48;
      waterColor = 0x1a3034;
      waterSunColor = 0xc6d6ce;
      fogColor = isDesert ? 0xd9b382 : 0x99aca5;
      fogDensity = 0.00054;
    } else if (activeCombatWeather === 'snowy') {
      turbidity = 4.2;
      skyLum = 0.35;
      skySat = 0.84;
      zenithTint = [0.64, 0.80, 1.12];
      horizonTint = [0.88, 0.94, 1.05];
      sunColor = 0xd6e8ff;
      sunIntensity = spec.sunIntensity * 0.74;
      hemiSky = 0xc2d8ee;
      hemiGround = 0x6c7c8c;
      hemiIntensity = 1.58;
      waterColor = 0x0e283b;
      waterSunColor = 0xd6e6f8;
      distortionScale = spec.distortionScale * 1.25;
      fogColor = 0xc0d0de;
      fogDensity = 0.00044;
    } else {
      // Mourning Tide Golden Sunset Contrast
      skySat = Math.min(1.40, spec.skySat * 1.1);
      sunIntensity = spec.sunIntensity * 1.16;
      horizonTint = [
        spec.horizonTint[0] * 1.08,
        spec.horizonTint[1] * 0.98,
        spec.horizonTint[2] * 0.92,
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
      wu.uDeepColor.value.setHex(waterColor).multiplyScalar(0.68);
      wu.uShallowColor.value.setHex(waterColor).offsetHSL(0.02, 0.05, 0.08);
      wu.distortionScale.value = distortionScale;
      wu.size.value = spec.waterSize;
      wu.uIsLobby.value = 0.0;
      wu.uHorizonFogColor.value.setHex(fogColor);
      wu.uHorizonFogDensity.value = fogDensity;
      wu.uWeatherMode.value =
        activeCombatWeather === 'rainy'
          ? 1.0
          : activeCombatWeather === 'foggy'
            ? 2.0
            : activeCombatWeather === 'snowy'
              ? 3.0
              : 0.0;
      wu.uSparkleIntensity.value =
        activeCombatWeather === 'rainy'
          ? 0.45
          : activeCombatWeather === 'foggy'
            ? 0.35
            : activeCombatWeather === 'snowy'
              ? 0.85
              : 1.15;
      wu.uFoamAmount.value =
        activeCombatWeather === 'rainy'
          ? 1.45
          : activeCombatWeather === 'foggy'
            ? 0.55
            : 0.82;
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
