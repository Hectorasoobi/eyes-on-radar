// Sunset Vintage 1940s sky dome (custom GLSL), glowing sun disc,
// animated faceted low-poly ocean, and drifting stylized cloud clusters.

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

    // Three-stop Sunset Vintage gradient (Coral horizon -> Dusk Indigo -> Deep Atlantic Navy)
    vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(-0.02, 0.24, h));
    sky = mix(sky, uTopColor, smoothstep(0.18, 0.78, h));

    // Warm sunset glow around the sun
    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
    sky += uSunColor * pow(sunAmt, 10.0) * 0.45;
    sky += vec3(1.0, 0.88, 0.65) * smoothstep(0.9965, 0.9985, sunAmt) * 1.4;

    // Horizon warm band
    float horizonGlow = pow(1.0 - abs(dir.y), 7.5) * (0.3 + 0.7 * pow(sunAmt, 2.0));
    sky += uHorizonColor * horizonGlow * 0.25;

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

    // Multi-wave low-poly ocean displacement
    float w1 = sin(wp.x * 0.032 + uTime * 1.15) * cos(wp.z * 0.026 + uTime * 0.85) * 1.35;
    float w2 = sin((wp.x * 0.065 - wp.z * 0.055) + uTime * 1.65) * 0.55;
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
    // Compute crisp flat-shaded facet normal via screen-space derivatives (low-poly water!)
    vec3 fdx = dFdx(vWorldPos);
    vec3 fdy = dFdy(vWorldPos);
    vec3 normal = normalize(cross(fdx, fdy));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 sunDir = normalize(uSunDir);

    // Base water depth + crest tint
    float crest = smoothstep(-1.2, 1.5, vWaveHeight);
    vec3 color = mix(uDeepColor, uMidColor, crest * 0.85);
    color = mix(color, uCrestColor, smoothstep(0.95, 1.7, vWaveHeight) * 0.32);

    // Sunset diffuse + crisp specular shimmer on polygonal facets
    float diff = max(dot(normal, sunDir), 0.0);
    color += uSunColor * diff * 0.16;

    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 42.0);
    color += uSunColor * spec * 1.15;

    // Subtle Fresnel sky reflection near horizon
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
    color = mix(color, uFogColor, fresnel * 0.38);

    // Distance atmospheric fade to horizon
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(480.0, 1480.0, dist);
    color = mix(color, uFogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyAndOcean(scene) {
  const sunDirection = new THREE.Vector3(-0.65, 0.24, -0.72).normalize();

  // Warm sunset directional light + lifted twilight hemisphere light for crisp low-poly facets
  const sunLight = new THREE.DirectionalLight(COLORS.hex.amberGold, 2.4);
  sunLight.position.copy(sunDirection).multiplyScalar(400);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xffd6b3, 0x263f5c, 1.45);
  scene.add(hemiLight);

  // Back-quarter fill light so player aircraft & ships pop cleanly from chase camera
  const fillLight = new THREE.DirectionalLight(0x88b4d8, 0.85);
  fillLight.position.set(180, 120, 260);
  scene.add(fillLight);

  // Sky Dome (matches share-card.jpg & hangar-poster.jpg Sunset Vintage palette!)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#0d1b2a') },
    uMidColor: { value: new THREE.Color('#273957') },
    uHorizonColor: { value: new THREE.Color('#f28b66') },
    uSunColor: { value: new THREE.Color('#ffd08a') },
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

  // Faceted Low-Poly Ocean
  const oceanUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color('#0f233a') },
    uMidColor: { value: new THREE.Color('#1d3d5e') },
    uCrestColor: { value: new THREE.Color('#5a86ad') },
    uSunColor: { value: new THREE.Color('#ffd08a') },
    uSunDir: { value: sunDirection.clone() },
    uFogColor: { value: new THREE.Color('#b56e65') },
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
  scene.add(oceanMesh);

  // Stylized Low-Poly Cloud Deck
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: COLORS.hex.cloudWarm,
    emissive: COLORS.hex.sunsetCoral,
    emissiveIntensity: 0.14,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.88,
  });

  const clouds = [];
  const puffGeo = new THREE.DodecahedronGeometry(1, 0);

  for (let i = 0; i < 28; i += 1) {
    const cluster = new THREE.Group();
    const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
    const radius = 140 + ((i * 73) % 520);
    const altitude = 92 + ((i * 29) % 72);

    const puffCount = 3 + (i % 3);
    for (let p = 0; p < puffCount; p += 1) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const scaleX = 11 + ((i * 7 + p * 5) % 10);
      const scaleY = 4.2 + ((i + p) % 3);
      const scaleZ = 9 + ((i * 3 + p * 4) % 8);
      puff.scale.set(scaleX, scaleY, scaleZ);
      puff.position.set(
        (p - (puffCount - 1) / 2) * 11,
        (p % 2) * 2.2,
        ((p * 7) % 5) - 2.5
      );
      puff.rotation.y = p * 0.8;
      cluster.add(puff);
    }

    cluster.position.set(Math.cos(angle) * radius, altitude, Math.sin(angle) * radius);
    cluster.userData.driftSpeed = 1.4 + (i % 4) * 0.5;
    cloudGroup.add(cluster);
    clouds.push(cluster);
  }
  scene.add(cloudGroup);

  function update(dt, elapsed, cameraPos) {
    oceanUniforms.uTime.value = elapsed;
    if (cameraPos) {
      skyMesh.position.copy(cameraPos);
    }
    for (const c of clouds) {
      c.position.x += c.userData.driftSpeed * dt;
      if (c.position.x > 760) c.position.x = -760;
    }
  }

  return {
    sunDirection,
    skyMesh,
    oceanMesh,
    cloudGroup,
    update,
  };
}
