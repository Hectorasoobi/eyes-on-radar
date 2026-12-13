// Atmospheric Sky Dome, Faceted Low-Poly Coastal Ocean, and Stylized Cloud Layer.
// Supports two lighting presets:
// - 'hangar': Crisp War Thunder Alpine Late-Afternoon Daylight (clear blue-gold sky, no ocean)
// - 'combat': Warm Golden Dusk over the Mainland Continent & Eastern Coastal Bay

import * as THREE from 'three';
import { COLORS, WORLD } from '../config.js';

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
  uniform vec3 uSunDir;
  varying vec3 vWorldPos;

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, -0.15, 1.0);

    vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(-0.02, 0.25, h));
    sky = mix(sky, uTopColor, smoothstep(0.18, 0.78, h));

    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
    sky += uSunColor * pow(sunAmt, 12.0) * 0.42;
    sky += vec3(1.0, 0.94, 0.8) * smoothstep(0.9965, 0.9988, sunAmt) * 1.4;

    float horizonGlow = pow(1.0 - abs(dir.y), 7.5) * (0.28 + 0.72 * pow(sunAmt, 2.0));
    sky += uHorizonColor * horizonGlow * 0.22;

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

    float w1 = sin(wp.x * 0.032 + uTime * 1.15) * cos(wp.z * 0.026 + uTime * 0.85) * 1.25;
    float w2 = sin((wp.x * 0.065 - wp.z * 0.055) + uTime * 1.65) * 0.5;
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
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  void main() {
    vec3 fdx = dFdx(vWorldPos);
    vec3 fdy = dFdy(vWorldPos);
    vec3 normal = normalize(cross(fdx, fdy));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 sunDir = normalize(uSunDir);

    float crest = smoothstep(-1.2, 1.5, vWaveHeight);
    vec3 color = mix(uDeepColor, uMidColor, crest * 0.85);
    color = mix(color, uCrestColor, smoothstep(0.95, 1.7, vWaveHeight) * 0.32);

    float diff = max(dot(normal, sunDir), 0.0);
    color += uSunColor * diff * 0.16;

    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 42.0);
    color += uSunColor * spec * 1.1;

    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
    color = mix(color, uFogColor, fresnel * 0.35);

    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(550.0, 1650.0, dist);
    color = mix(color, uFogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyAndOcean(scene) {
  const sunDirection = new THREE.Vector3(-0.62, 0.34, -0.71).normalize();

  const sunLight = new THREE.DirectionalLight(0xffe1b5, 2.5);
  sunLight.position.copy(sunDirection).multiplyScalar(420);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xaad0ef, 0x3b4d3e, 1.35);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x95bee0, 0.85);
  fillLight.position.set(200, 140, 260);
  scene.add(fillLight);

  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#2c5885') },
    uMidColor: { value: new THREE.Color('#7ca3c4') },
    uHorizonColor: { value: new THREE.Color('#e6c298') },
    uSunColor: { value: new THREE.Color('#ffdf9e') },
    uSunDir: { value: sunDirection.clone() },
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
    uDeepColor: { value: new THREE.Color('#10263f') },
    uMidColor: { value: new THREE.Color('#1d4166') },
    uCrestColor: { value: new THREE.Color('#5a88b0') },
    uSunColor: { value: new THREE.Color('#ffd08a') },
    uSunDir: { value: sunDirection.clone() },
    uFogColor: { value: new THREE.Color('#b6796e') },
  };

  const oceanGeo = new THREE.PlaneGeometry(WORLD.oceanSize, WORLD.oceanSize, 108, 108);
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

  // Stylized Low-Poly Cloud Deck (high altitude over mainland combat)
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf6ebe0,
    emissive: COLORS.hex.sunsetCoral,
    emissiveIntensity: 0.08,
    roughness: 0.92,
    flatShading: true,
    transparent: true,
    opacity: 0.88,
  });

  const clouds = [];
  const puffGeo = new THREE.DodecahedronGeometry(1, 0);

  for (let i = 0; i < 28; i += 1) {
    const cluster = new THREE.Group();
    const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
    const radius = 180 + ((i * 89) % 720);
    const altitude = 158 + ((i * 31) % 80);

    const puffCount = 3 + (i % 3);
    for (let p = 0; p < puffCount; p += 1) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const scaleX = 12 + ((i * 7 + p * 5) % 12);
      const scaleY = 4.5 + ((i + p) % 3);
      const scaleZ = 10 + ((i * 3 + p * 4) % 9);
      puff.scale.set(scaleX, scaleY, scaleZ);
      puff.position.set(
        (p - (puffCount - 1) / 2) * 12,
        (p % 2) * 2.2,
        ((p * 7) % 5) - 2.5
      );
      puff.rotation.y = p * 0.8;
      cluster.add(puff);
    }

    cluster.position.set(Math.cos(angle) * radius, altitude, Math.sin(angle) * radius);
    cluster.userData.driftSpeed = 1.6 + (i % 4) * 0.5;
    cloudGroup.add(cluster);
    clouds.push(cluster);
  }
  scene.add(cloudGroup);

  function setAtmosphere(mode) {
    if (mode === 'hangar') {
      // Crisp War Thunder Lobby Alpine Daylight
      skyUniforms.uTopColor.value.set('#2c5885');
      skyUniforms.uMidColor.value.set('#7ca3c4');
      skyUniforms.uHorizonColor.value.set('#e6c298');
      skyUniforms.uSunColor.value.set('#ffdf9e');
      sunLight.color.setHex(0xffe4bd);
      sunLight.intensity = 2.6;
      hemiLight.color.setHex(0xb8dbf7);
      hemiLight.groundColor.setHex(0x3b4e3c);
      hemiLight.intensity = 1.4;
      oceanMesh.visible = false;
      cloudGroup.visible = true;
    } else {
      // Golden Dusk Mainland & Coastal Bay Combat
      skyUniforms.uTopColor.value.set('#142942');
      skyUniforms.uMidColor.value.set('#3d5472');
      skyUniforms.uHorizonColor.value.set('#e89468');
      skyUniforms.uSunColor.value.set('#ffd08a');
      sunLight.color.setHex(0xffc98b);
      sunLight.intensity = 2.45;
      hemiLight.color.setHex(0xffd4ae);
      hemiLight.groundColor.setHex(0x283e54);
      hemiLight.intensity = 1.35;
      oceanMesh.visible = true;
      cloudGroup.visible = true;
    }
  }

  function update(dt, elapsed, cameraPos) {
    oceanUniforms.uTime.value = elapsed;
    if (cameraPos) {
      skyMesh.position.copy(cameraPos);
    }
    for (const c of clouds) {
      c.position.x += c.userData.driftSpeed * dt;
      if (c.position.x > 960) c.position.x = -960;
    }
  }

  return {
    sunDirection,
    skyMesh,
    oceanMesh,
    cloudGroup,
    setAtmosphere,
    update,
  };
}
