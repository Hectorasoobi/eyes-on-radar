// Aesthetic Sunset Sky Dome with Quantized Painted PS1 Cloud Bands,
// Pixelated Retro Coastal Ocean with Sunset Glint & Distance Haze, and Stylized Low-Poly Cloud Deck.
// Supports two atmospheric presets:
// - 'hangar': Golden-Hour Alpine Sunset (crisp sunset glow over encircling alpine mountains)
// - 'combat': Dramatic Coral-Gold Dusk over Mainland Continent & Eastern Bay

import * as THREE from 'three';
import { COLORS, WORLD } from '../config.js';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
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

    // Broad warm sunset glow & bold stepped sun disc
    sky += uSunColor * pow(sunAmt, 7.0) * 0.42 * uSunIntensity;
    sky += vec3(1.0, 0.92, 0.72) * smoothstep(0.9945, 0.9982, sunAmt) * 1.45 * uSunIntensity;

    float horizonGlow = pow(1.0 - abs(dir.y), 6.5) * (0.32 + 0.68 * pow(sunAmt, 1.8));
    sky += uHorizonColor * horizonGlow * 0.28 * mix(0.25, 1.0, uSunIntensity);

    // Quantized painted PS1 sky cloud bands projected across upper hemisphere
    if (dir.y > 0.02) {
      vec2 cloudUv = dir.xz / (max(dir.y, 0.08) + 0.14) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
      // Slight coarse texel snap to evoke 1999 painted skybox texture
      cloudUv = floor(cloudUv * 42.0) / 42.0;
      float rawCloud = fbm3(cloudUv);
      float mask = smoothstep(0.46, 0.80, rawCloud) * smoothstep(0.02, 0.18, dir.y);
      float banded = floor(mask * 3.5 + 0.25) / 3.5;

      // Sunlit lower edge vs plum shadow tone
      float sunRim = clamp(pow(sunAmt, 2.2) * 0.85 * uSunIntensity + (1.0 - smoothstep(0.05, 0.48, dir.y)) * 0.35, 0.0, 1.0);
      vec3 cloudCol = mix(uCloudShadow, uCloudLight, sunRim);
      sky = mix(sky, cloudCol, banded * uCloudOpacity);
    }

    gl_FragColor = vec4(sky, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  void main() {
    vec3 pos = position;
    vec4 wp = modelMatrix * vec4(pos, 1.0);

    float w1 = sin(wp.x * 0.032 + uTime * 1.15) * cos(wp.z * 0.026 + uTime * 0.85) * 1.15;
    float w2 = sin((wp.x * 0.065 - wp.z * 0.055) + uTime * 1.65) * 0.45;
    float wave = w1 + w2;

    wp.y += wave;
    vWaveHeight = wave;
    vWorldPos = wp.xyz;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uCrestColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  void main() {
    vec3 fdx = dFdx(vWorldPos);
    vec3 fdy = dFdy(vWorldPos);
    vec3 normal = normalize(cross(fdx, fdy));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 sunDir = normalize(uSunDir);

    // Coarse pixelated PS1 sea texel pattern
    vec2 seaCell = floor(vWorldPos.xz * 0.28 + vec2(uTime * 0.35, -uTime * 0.2));
    float rippleTex = fract(sin(dot(seaCell, vec2(12.9898, 78.233))) * 43758.5453);

    float crest = smoothstep(-1.1, 1.35, vWaveHeight + (rippleTex - 0.5) * 0.28);
    vec3 color = mix(uDeepColor, uMidColor, crest * 0.88);
    color = mix(color, uCrestColor, smoothstep(0.9, 1.55, vWaveHeight) * 0.35);

    float diff = max(dot(normal, sunDir), 0.0);
    color += uSunColor * diff * 0.18;

    // Stepped sunset glitter path on water
    vec3 halfVec = normalize(sunDir + viewDir);
    float rawSpec = pow(max(dot(normal, halfVec), 0.0), 34.0);
    float spec = floor(rawSpec * 4.0) / 4.0;
    color += uSunColor * spec * 1.15;

    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
    color = mix(color, uFogColor, fresnel * 0.42);

    // Atmospheric coastal distance fog scaled for 16km theater altitude & range
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(2200.0, 9400.0, dist);
    color = mix(color, uFogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyAndOcean(scene) {
  const sunDirection = new THREE.Vector3(-0.72, 0.21, -0.66).normalize();

  const sunLight = new THREE.DirectionalLight(0xffcfa0, 2.65);
  sunLight.position.copy(sunDirection).multiplyScalar(320);
  sunLight.shadow.mapSize.set(512, 512);
  sunLight.shadow.camera.left = -26;
  sunLight.shadow.camera.right = 26;
  sunLight.shadow.camera.top = 26;
  sunLight.shadow.camera.bottom = -26;
  sunLight.shadow.camera.near = 140;
  sunLight.shadow.camera.far = 520;
  sunLight.shadow.bias = -0.0008;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xa4c8eb, 0x364234, 1.35);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x88acd4, 0.82);
  fillLight.position.set(220, 140, 260);
  scene.add(fillLight);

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
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  const oceanUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color('#10233b') },
    uMidColor: { value: new THREE.Color('#1d4062') },
    uCrestColor: { value: new THREE.Color('#6a8fb0') },
    uSunColor: { value: new THREE.Color('#ffc278') },
    uSunDir: { value: sunDirection.clone() },
    uFogColor: { value: new THREE.Color('#c97b5d') },
  };

  const oceanGeo = new THREE.PlaneGeometry(WORLD.oceanSize, WORLD.oceanSize, 96, 96);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    uniforms: oceanUniforms,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = WORLD.waterLevel;
  oceanMesh.visible = false;
  scene.add(oceanMesh);

  // Stylized Low-Poly 3D Cloud Deck spread across 16km theater
  const cloudGroup = new THREE.Group();
  const cloudMat = applyPsxMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xf4e4d6,
      emissive: COLORS.hex.sunsetCoral,
      emissiveIntensity: 0.12,
      roughness: 0.94,
      flatShading: false,
      transparent: true,
      opacity: 0.88,
    })
  );

  const clouds = [];
  const puffGeo = new THREE.DodecahedronGeometry(1, 0);

  for (let i = 0; i < 36; i += 1) {
    const cluster = new THREE.Group();
    const angle = (i / 36) * Math.PI * 2 + (i % 3) * 0.25;
    const radius = 900 + ((i * 389) % 5800);
    const altitude = 920 + ((i * 193) % 1280);

    const puffCount = 3 + (i % 3);
    for (let p = 0; p < puffCount; p += 1) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const scaleX = 95 + ((i * 23 + p * 19) % 120);
      const scaleY = 28 + ((i + p) % 4) * 8;
      const scaleZ = 80 + ((i * 17 + p * 13) % 90);
      puff.scale.set(scaleX, scaleY, scaleZ);
      puff.position.set(
        (p - (puffCount - 1) / 2) * 85,
        (p % 2) * 14,
        ((p * 17) % 35) - 18
      );
      puff.rotation.y = p * 0.8;
      cluster.add(puff);
    }

    cluster.position.set(Math.cos(angle) * radius, altitude, Math.sin(angle) * radius);
    cluster.userData.driftSpeed = 6.5 + (i % 4) * 2.2;
    cloudGroup.add(cluster);
    clouds.push(cluster);
  }
  scene.add(cloudGroup);

  function setAtmosphere(mode, weather = 'sunny') {
    if (mode === 'hangar') {
      sunDirection.set(-0.68, 0.24, -0.69).normalize();
      skyUniforms.uSunDir.value.copy(sunDirection);
      oceanMesh.visible = false;
      cloudGroup.visible = true;

      if (weather === 'rainy') {
        skyUniforms.uTopColor.value.set('#222d38');
        skyUniforms.uMidColor.value.set('#485664');
        skyUniforms.uHorizonColor.value.set('#707f8d');
        skyUniforms.uSunColor.value.set('#96a8ba');
        skyUniforms.uCloudLight.value.set('#6a7785');
        skyUniforms.uCloudShadow.value.set('#2c3540');
        skyUniforms.uSunIntensity.value = 0.12;
        skyUniforms.uCloudOpacity.value = 0.92;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0x9cb8d4);
        sunLight.intensity = 1.35;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0x7d93a8);
        hemiLight.groundColor.setHex(0x222a32);
        hemiLight.intensity = 1.25;
        fillLight.color.setHex(0x6c8299);
        fillLight.intensity = 0.55;
      } else if (weather === 'snowy') {
        skyUniforms.uTopColor.value.set('#4a5c6e');
        skyUniforms.uMidColor.value.set('#8e9fad');
        skyUniforms.uHorizonColor.value.set('#cbd6e0');
        skyUniforms.uSunColor.value.set('#e6eef8');
        skyUniforms.uCloudLight.value.set('#e2eaf2');
        skyUniforms.uCloudShadow.value.set('#728191');
        skyUniforms.uSunIntensity.value = 0.42;
        skyUniforms.uCloudOpacity.value = 0.85;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xdcebff);
        sunLight.intensity = 1.75;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xc8daec);
        hemiLight.groundColor.setHex(0x7d8b96);
        hemiLight.intensity = 1.45;
        fillLight.color.setHex(0xb4cae0);
        fillLight.intensity = 0.72;
      } else {
        // Golden-Hour Alpine Sunset (default)
        skyUniforms.uTopColor.value.set('#1f3c63');
        skyUniforms.uMidColor.value.set('#847f98');
        skyUniforms.uHorizonColor.value.set('#f2a468');
        skyUniforms.uSunColor.value.set('#ffcf84');
        skyUniforms.uCloudLight.value.set('#ffdcb4');
        skyUniforms.uCloudShadow.value.set('#5a627d');
        skyUniforms.uSunIntensity.value = 1.0;
        skyUniforms.uCloudOpacity.value = 0.72;

        sunLight.position.set(170, 145, 220);
        sunLight.color.setHex(0xffd6ac);
        sunLight.intensity = 2.75;
        sunLight.castShadow = true;
        hemiLight.color.setHex(0xb4d6f4);
        hemiLight.groundColor.setHex(0x465442);
        hemiLight.intensity = 1.55;
        fillLight.color.setHex(0x88acd4);
        fillLight.intensity = 0.82;
      }
      cloudGroup.visible = false;
    } else {
      const theaterId = weather;
      if (theaterId === 'NORWEGIAN_FJORD') {
        // Arctic twilight overcast over fjords
        sunDirection.set(-0.62, 0.26, -0.74).normalize();
        skyUniforms.uSunDir.value.copy(sunDirection);
        oceanUniforms.uSunDir.value.copy(sunDirection);
        skyUniforms.uSunIntensity.value = 0.45;
        skyUniforms.uCloudOpacity.value = 0.84;

        skyUniforms.uTopColor.value.set('#1f3145');
        skyUniforms.uMidColor.value.set('#4c6075');
        skyUniforms.uHorizonColor.value.set('#8ca0b4');
        skyUniforms.uSunColor.value.set('#d2e2f2');
        skyUniforms.uCloudLight.value.set('#c4d4e4');
        skyUniforms.uCloudShadow.value.set('#3e4e60');

        oceanUniforms.uDeepColor.value.set('#0e2030');
        oceanUniforms.uMidColor.value.set('#1a3852');
        oceanUniforms.uCrestColor.value.set('#6a8298');
        oceanUniforms.uFogColor.value.set('#6f8194');

        sunLight.position.copy(sunDirection).multiplyScalar(1800);
        sunLight.color.setHex(0xc8dcf0);
        sunLight.intensity = 1.9;
        sunLight.castShadow = false;
        hemiLight.color.setHex(0xa8c2dc);
        hemiLight.groundColor.setHex(0x3a4854);
        hemiLight.intensity = 1.45;
        oceanMesh.visible = true;
      } else if (theaterId === 'EL_ALAMEIN') {
        // Golden-hour desert dunes haze
        sunDirection.set(-0.78, 0.22, -0.58).normalize();
        skyUniforms.uSunDir.value.copy(sunDirection);
        skyUniforms.uSunIntensity.value = 1.05;
        skyUniforms.uCloudOpacity.value = 0.48;

        skyUniforms.uTopColor.value.set('#224570');
        skyUniforms.uMidColor.value.set('#8d8696');
        skyUniforms.uHorizonColor.value.set('#f0b67d');
        skyUniforms.uSunColor.value.set('#ffd58a');
        skyUniforms.uCloudLight.value.set('#ffe2bc');
        skyUniforms.uCloudShadow.value.set('#7a6c68');

        sunLight.position.copy(sunDirection).multiplyScalar(1800);
        sunLight.color.setHex(0xffd296);
        sunLight.intensity = 2.7;
        sunLight.castShadow = false;
        hemiLight.color.setHex(0xffe0b8);
        hemiLight.groundColor.setHex(0x8a6d48);
        hemiLight.intensity = 1.45;
        oceanMesh.visible = false;
      } else {
        // PACIFIC_ATOLL — Crisp coral-gold sea horizon
        sunDirection.set(-0.74, 0.23, -0.64).normalize();
        skyUniforms.uSunDir.value.copy(sunDirection);
        oceanUniforms.uSunDir.value.copy(sunDirection);
        skyUniforms.uSunIntensity.value = 1.0;
        skyUniforms.uCloudOpacity.value = 0.68;

        skyUniforms.uTopColor.value.set('#183a66');
        skyUniforms.uMidColor.value.set('#5e7fa0');
        skyUniforms.uHorizonColor.value.set('#f2aa72');
        skyUniforms.uSunColor.value.set('#ffcf84');
        skyUniforms.uCloudLight.value.set('#ffd8ac');
        skyUniforms.uCloudShadow.value.set('#54647a');

        oceanUniforms.uDeepColor.value.set('#0e2a4a');
        oceanUniforms.uMidColor.value.set('#1a4a78');
        oceanUniforms.uCrestColor.value.set('#6aa0c8');
        oceanUniforms.uFogColor.value.set('#89a9c2');

        sunLight.position.copy(sunDirection).multiplyScalar(1800);
        sunLight.color.setHex(0xffd4a0);
        sunLight.intensity = 2.65;
        sunLight.castShadow = false;
        hemiLight.color.setHex(0xc8e2fa);
        hemiLight.groundColor.setHex(0x24405a);
        hemiLight.intensity = 1.45;
        oceanMesh.visible = true;
      }

      fillLight.color.setHex(0x88acd4);
      fillLight.intensity = 0.82;
      cloudGroup.visible = true;
    }
  }

  function update(dt, elapsed, cameraPos) {
    skyUniforms.uTime.value = elapsed;
    oceanUniforms.uTime.value = elapsed;
    if (cameraPos) {
      skyMesh.position.copy(cameraPos);
      if (oceanMesh.visible) {
        oceanMesh.position.x = Math.round(cameraPos.x / 400) * 400;
        oceanMesh.position.z = Math.round(cameraPos.z / 400) * 400;
      }
    }
    for (const c of clouds) {
      c.position.x += c.userData.driftSpeed * dt;
      if (c.position.x > 7200) c.position.x = -7200;
    }
  }

  return {
    sunDirection,
    sunLight,
    hemiLight,
    fillLight,
    skyMesh,
    oceanMesh,
    cloudGroup,
    setAtmosphere,
    update,
  };
}
