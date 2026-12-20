// "Mourning Tide" Atmospheric Filmic Render Pipeline (default: CINEMATIC)
// + Optional Retro PS1 Low-Res Render Pipeline (450p / 300p / 240p)
// with Reinhard-weighted FXAA, 7-tap ethereal bloom, radial god rays,
// 3-way painterly grading, shadow micro-dither, 24fps 35mm film grain & chromatic vignette.

import * as THREE from 'three';

export const PSX_SHARED_UNIFORMS = {
  uPsxSnapRes: { value: new THREE.Vector2(300, 210) },
  uPsxJitter: { value: 0.0 },
  uPsxMode: { value: 0.0 },
};

export const PSX_PRESETS = {
  cinematic: {
    key: 'cinematic',
    label: 'CINEMATIC',
    targetHeight: 0,
    colorSteps: 255.0,
    ditherStrength: 0.0,
    snapScale: 0,
  },
  ps1_450p: {
    key: 'ps1_450p',
    label: 'PS1 450p',
    targetHeight: 450,
    colorSteps: 48.0,
    ditherStrength: 0.55,
    snapScale: 0.96,
  },
  ps1_cinematic: {
    key: 'ps1_cinematic',
    label: 'PS1 300p',
    targetHeight: 300,
    colorSteps: 36.0,
    ditherStrength: 0.85,
    snapScale: 0.92,
  },
  ps1_classic: {
    key: 'ps1_classic',
    label: 'PS1 240p',
    targetHeight: 240,
    colorSteps: 28.0,
    ditherStrength: 1.0,
    snapScale: 0.72,
  },
};

const PRESET_ORDER = ['cinematic', 'ps1_450p', 'ps1_cinematic', 'ps1_classic'];

export function applyPsxMaterial(materialOrArray, { snap = true } = {}) {
  if (!materialOrArray) return materialOrArray;
  const mats = Array.isArray(materialOrArray) ? materialOrArray : [materialOrArray];

  for (const mat of mats) {
    if (!mat || mat.isSpriteMaterial || mat.isPointsMaterial) continue;
    if (mat.userData?._psxPatched) continue;
    mat.userData = mat.userData || {};
    mat.userData._psxPatched = true;

    if (!snap) continue;

    const prevOnBeforeCompile = mat.onBeforeCompile;
    const prevCacheKey =
      typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
    mat.customProgramCacheKey = () =>
      prevCacheKey ? `${prevCacheKey()}_psx_snap_v1` : 'psx_snap_v1';
    mat.onBeforeCompile = (shader, renderer) => {
      if (typeof prevOnBeforeCompile === 'function') {
        prevOnBeforeCompile.call(mat, shader, renderer);
      }
      shader.uniforms.uPsxSnapRes = PSX_SHARED_UNIFORMS.uPsxSnapRes;
      shader.uniforms.uPsxJitter = PSX_SHARED_UNIFORMS.uPsxJitter;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
uniform vec2 uPsxSnapRes;
uniform float uPsxJitter;`
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
if (uPsxJitter > 0.5 && gl_Position.w > 0.001) {
  vec2 psxGrid = max(vec2(64.0), uPsxSnapRes * 0.5);
  vec2 snapped = floor((gl_Position.xy / gl_Position.w) * psxGrid + 0.5) / psxGrid;
  gl_Position.xy = snapped * gl_Position.w;
}`
      );
    };
    mat.needsUpdate = true;
  }

  return materialOrArray;
}

const POST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BLOOM_EXTRACT_H_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  varying vec2 vUv;

  vec3 sanitizeHdr(vec3 c) {
    float r = (c.r > 0.0 && c.r < 64.0) ? c.r : (c.r >= 64.0 ? 64.0 : 0.0);
    float g = (c.g > 0.0 && c.g < 64.0) ? c.g : (c.g >= 64.0 ? 64.0 : 0.0);
    float b = (c.b > 0.0 && c.b < 64.0) ? c.b : (c.b >= 64.0 ? 64.0 : 0.0);
    return vec3(r, g, b);
  }

  vec3 sampleBright(vec2 uv) {
    vec3 c = sanitizeHdr(texture2D(tDiffuse, uv).rgb);
    float lum = max(c.r, max(c.g, c.b));
    float soft = clamp((lum - uThreshold + 0.22) / 0.44, 0.0, 1.0);
    float contrib = min(max(lum - uThreshold, 0.0) + soft * soft * 0.11, 2.0);
    return lum > 0.001 ? c * (contrib / lum) : vec3(0.0);
  }

  void main() {
    vec2 stepUv = vec2(uTexelSize.x, 0.0);
    vec3 sum = sampleBright(vUv) * 0.22;
    sum += (sampleBright(vUv - stepUv * 1.5) + sampleBright(vUv + stepUv * 1.5)) * 0.19;
    sum += (sampleBright(vUv - stepUv * 3.2) + sampleBright(vUv + stepUv * 3.2)) * 0.13;
    sum += (sampleBright(vUv - stepUv * 5.0) + sampleBright(vUv + stepUv * 5.0)) * 0.07;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const BLOOM_BLUR_V_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    vec2 stepUv = vec2(0.0, uTexelSize.y);
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.22;
    sum += (texture2D(tDiffuse, vUv - stepUv * 1.5).rgb + texture2D(tDiffuse, vUv + stepUv * 1.5).rgb) * 0.19;
    sum += (texture2D(tDiffuse, vUv - stepUv * 3.2).rgb + texture2D(tDiffuse, vUv + stepUv * 3.2).rgb) * 0.13;
    sum += (texture2D(tDiffuse, vUv - stepUv * 5.0).rgb + texture2D(tDiffuse, vUv + stepUv * 5.0).rgb) * 0.07;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const GODRAY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uSunScreenPos;
  uniform float uSunVisible;
  uniform float uGodRayStrength;
  uniform vec3 uRayColor;
  uniform float uAspect;
  varying vec2 vUv;

  vec3 sanitizeHdr(vec3 c) {
    float r = (c.r > 0.0 && c.r < 64.0) ? c.r : (c.r >= 64.0 ? 64.0 : 0.0);
    float g = (c.g > 0.0 && c.g < 64.0) ? c.g : (c.g >= 64.0 ? 64.0 : 0.0);
    float b = (c.b > 0.0 && c.b < 64.0) ? c.b : (c.b >= 64.0 ? 64.0 : 0.0);
    return vec3(r, g, b);
  }

  void main() {
    if (uSunVisible <= 0.005 || uGodRayStrength <= 0.005) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    vec2 delta = (vUv - uSunScreenPos) * (0.94 / 32.0);
    vec2 uv = vUv;
    float decay = 1.0;
    vec3 accum = vec3(0.0);

    for (int i = 0; i < 32; i++) {
      uv -= delta;
      vec3 s = sanitizeHdr(texture2D(tDiffuse, clamp(uv, 0.002, 0.998)).rgb);
      float lum = max(s.r, max(s.g, s.b));
      float mask = smoothstep(0.46, 1.25, lum);
      accum += s * mask * decay * 0.048;
      decay *= 0.948;
    }

    float radialDist = length((vUv - uSunScreenPos) * vec2(uAspect, 1.0));
    float falloff = exp(-radialDist * 0.95);
    vec3 rays = accum * uRayColor * uGodRayStrength * uSunVisible * falloff;
    gl_FragColor = vec4(min(rays, vec3(2.6)), 1.0);
  }
`;

const POST_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform sampler2D tGodRays;
  uniform vec2 uLowRes;
  uniform vec2 uInvRes;
  uniform vec2 uScreenRes;
  uniform float uTime;
  uniform float uColorSteps;
  uniform float uDitherStrength;
  uniform float uBloomStrength;
  uniform float uGodRayIntensity;
  uniform float uLightningFlash;
  uniform float uGradeSat;
  uniform float uGradeContrast;
  uniform vec3 uShadowTint;
  uniform vec3 uMidTint;
  uniform vec3 uHighlightTint;
  uniform float uGrainStrength;
  uniform float uMicroDither;
  uniform float uChromaticStrength;
  uniform float uVignetteStrength;
  uniform vec3 uVignetteTint;
  uniform float uSunGlareBoost;
  uniform float uApplyPsx;
  uniform vec2 uSunScreenPos;
  uniform float uSunVisible;
  uniform float uAspect;
  varying vec2 vUv;

  float bayer4x4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int index = y * 4 + x;
    if (index == 0) return -0.46875;
    if (index == 1) return 0.03125;
    if (index == 2) return -0.34375;
    if (index == 3) return 0.15625;
    if (index == 4) return 0.28125;
    if (index == 5) return -0.21875;
    if (index == 6) return 0.40625;
    if (index == 7) return -0.09375;
    if (index == 8) return -0.28125;
    if (index == 9) return 0.21875;
    if (index == 10) return -0.40625;
    if (index == 11) return 0.09375;
    if (index == 12) return 0.46875;
    if (index == 13) return -0.03125;
    if (index == 14) return 0.34375;
    return -0.15625;
  }

  vec3 sanitizeHdr(vec3 c) {
    float r = (c.r > 0.0 && c.r < 64.0) ? c.r : (c.r >= 64.0 ? 64.0 : 0.0);
    float g = (c.g > 0.0 && c.g < 64.0) ? c.g : (c.g >= 64.0 ? 64.0 : 0.0);
    float b = (c.b > 0.0 && c.b < 64.0) ? c.b : (c.b >= 64.0 ? 64.0 : 0.0);
    return vec3(r, g, b);
  }

  float perceptualLuma(vec3 c) {
    vec3 tm = c / (1.0 + max(c.r, max(c.g, c.b)));
    return dot(tm, vec3(0.299, 0.587, 0.114));
  }

  vec3 sampleFxaa(sampler2D tex, vec2 uv, vec2 invRes) {
    vec3 rgbM  = sanitizeHdr(texture2D(tex, uv).rgb);
    vec3 rgbNW = sanitizeHdr(texture2D(tex, uv + vec2(-1.0, -1.0) * invRes).rgb);
    vec3 rgbNE = sanitizeHdr(texture2D(tex, uv + vec2( 1.0, -1.0) * invRes).rgb);
    vec3 rgbSW = sanitizeHdr(texture2D(tex, uv + vec2(-1.0,  1.0) * invRes).rgb);
    vec3 rgbSE = sanitizeHdr(texture2D(tex, uv + vec2( 1.0,  1.0) * invRes).rgb);

    float lumaM  = perceptualLuma(rgbM);
    float lumaNW = perceptualLuma(rgbNW);
    float lumaNE = perceptualLuma(rgbNE);
    float lumaSW = perceptualLuma(rgbSW);
    float lumaSE = perceptualLuma(rgbSE);

    float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
    float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
    float range = lumaMax - lumaMin;
    if (range < 0.032) return rgbM;

    vec2 dir;
    dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
    dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));
    float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
    float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2(-5.5), vec2(5.5)) * invRes;

    vec3 rgbA = 0.5 * (
      sanitizeHdr(texture2D(tex, uv + dir * (1.0 / 3.0 - 0.5)).rgb) +
      sanitizeHdr(texture2D(tex, uv + dir * (2.0 / 3.0 - 0.5)).rgb)
    );
    vec3 rgbB = rgbA * 0.5 + 0.25 * (
      sanitizeHdr(texture2D(tex, uv - dir * 0.5).rgb) +
      sanitizeHdr(texture2D(tex, uv + dir * 0.5).rgb)
    );

    float lumaB = perceptualLuma(rgbB);
    return (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
  }

  float filmGrainHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z) - 0.5;
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float r2 = dot(centered, centered);

    vec3 baseHdr;
    if (uApplyPsx < 0.5) {
      baseHdr = sampleFxaa(tDiffuse, vUv, uInvRes);
      if (uChromaticStrength > 0.00001 && r2 > 0.02) {
        vec2 caOffset = centered * (uChromaticStrength * r2);
        float cR = sanitizeHdr(texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).rgb).r;
        float cB = sanitizeHdr(texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).rgb).b;
        float edgeMask = smoothstep(0.03, 0.34, r2);
        baseHdr.r = mix(baseHdr.r, cR, edgeMask * 0.65);
        baseHdr.b = mix(baseHdr.b, cB, edgeMask * 0.65);
      }
    } else {
      baseHdr = sanitizeHdr(texture2D(tDiffuse, vUv).rgb);
    }

    vec3 hdr = baseHdr
      + sanitizeHdr(texture2D(tBloom, vUv).rgb) * uBloomStrength
      + sanitizeHdr(texture2D(tGodRays, vUv).rgb) * uGodRayIntensity
      + vec3(0.72, 0.85, 1.12) * uLightningFlash;
    gl_FragColor = vec4(hdr, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    vec3 col = gl_FragColor.rgb;
    float gl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(gl), col, uGradeSat);
    col = mix(col, smoothstep(vec3(0.0), vec3(1.0), col), uGradeContrast);

    if (uApplyPsx < 0.5) {
      // Painterly 3-way color grading (deep moody shadows -> warm bronze mids -> glowing highlights)
      float shW = 1.0 - smoothstep(0.06, 0.44, gl);
      float hiW = smoothstep(0.46, 0.92, gl);
      float midW = max(0.0, 1.0 - shW - hiW);
      col *= uShadowTint * shW + uMidTint * midW + uHighlightTint * hiW;
      // Subtle lifted film toe so deep silhouettes stay rich and painterly, never crushed black
      col = max(col - 0.008, 0.0) * 1.02 + uShadowTint * 0.012;
    } else {
      col *= mix(uShadowTint, uHighlightTint, smoothstep(0.14, 0.78, gl));
      col = max(col - 0.014, 0.0) * 1.015;
    }

    if (uSunVisible > 0.001) {
      vec2 sd = (vUv - uSunScreenPos) * vec2(uAspect, 1.0);
      float r = length(sd);
      float glare = exp(-r * 7.5) * 0.30 + exp(-r * 2.0) * 0.24 + exp(-abs(sd.y) * 48.0) * exp(-abs(sd.x) * 2.4) * 0.22;
      col += vec3(1.0, 0.78, 0.46) * glare * uSunVisible * uSunGlareBoost;
      col = mix(col, col * vec3(1.05, 0.98, 0.90) + vec3(0.032, 0.018, 0.0), uSunVisible * 0.34 * min(1.0, uSunGlareBoost));
    }
    col = clamp(col, 0.0, 1.0);

    if (uApplyPsx > 0.5) {
      vec2 px = floor(vUv * uLowRes);
      float bayer = bayer4x4(px);
      col = clamp(col + (bayer * uDitherStrength) / uColorSteps, 0.0, 1.0);
      col = floor(col * uColorSteps + 0.5) / uColorSteps;

      float vig = 1.0 - r2 * 0.18;
      col *= clamp(vig, 0.86, 1.0);
    } else {
      float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Delicate shadow-weighted Bayer micro-dither (eliminates banding + adds tactile print texture)
      float shadowMask = smoothstep(0.64, 0.08, postLuma);
      float dither = bayer4x4(gl_FragCoord.xy) * uMicroDither * shadowMask;
      col += dither;

      // Animated 35mm cinema film grain (24 fps cadence, stronger in dark shadows, clean in highlights)
      float frame = floor(uTime * 24.0);
      float grain = filmGrainHash(gl_FragCoord.xy + vec2(frame * 17.3, frame * 43.7));
      float grainAmp = mix(uGrainStrength, uGrainStrength * 0.22, smoothstep(0.06, 0.72, postLuma));
      col += grain * grainAmp;

      // Gentle chromatic vignette framing edges into moody slate/indigo tone
      vec2 vigUv = centered * vec2(1.12, 1.0);
      float vigAmt = clamp(dot(vigUv, vigUv) * uVignetteStrength, 0.0, 0.34);
      col = mix(col, col * uVignetteTint, vigAmt);
      col *= 1.0 - vigAmt * 0.55;
      col = clamp(col, 0.0, 1.0);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class PsxRenderPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.modeKey = 'cinematic';
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.jitterEnabled = !this.reducedMotion;
    this.bloomStrength = 0.42;
    this.godRayActive = 0.95;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.lowWidth = 720;
    this.lowHeight = 450;

    const rtType = renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.psxTarget = new THREE.WebGLRenderTarget(this.lowWidth, this.lowHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      type: rtType,
      depthBuffer: true,
    });

    this.hdTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      type: rtType,
      depthBuffer: true,
    });

    this.bloomTargetA = new THREE.WebGLRenderTarget(180, 112, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      type: rtType,
      depthBuffer: false,
    });
    this.bloomTargetB = new THREE.WebGLRenderTarget(180, 112, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      type: rtType,
      depthBuffer: false,
    });
    this.godRayTarget = new THREE.WebGLRenderTarget(180, 112, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      type: rtType,
      depthBuffer: false,
    });

    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    this.bloomExtractScene = new THREE.Scene();
    this.bloomExtractUniforms = {
      tDiffuse: { value: this.psxTarget.texture },
      uTexelSize: { value: new THREE.Vector2(1 / 180, 1 / 112) },
      uThreshold: { value: 1.15 },
    };
    this.bloomExtractScene.add(
      new THREE.Mesh(
        quadGeo,
        new THREE.ShaderMaterial({
          vertexShader: POST_VERTEX_SHADER,
          fragmentShader: BLOOM_EXTRACT_H_SHADER,
          uniforms: this.bloomExtractUniforms,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );

    this.bloomBlurScene = new THREE.Scene();
    this.bloomBlurUniforms = {
      tDiffuse: { value: this.bloomTargetA.texture },
      uTexelSize: { value: new THREE.Vector2(1 / 180, 1 / 112) },
    };
    this.bloomBlurScene.add(
      new THREE.Mesh(
        quadGeo,
        new THREE.ShaderMaterial({
          vertexShader: POST_VERTEX_SHADER,
          fragmentShader: BLOOM_BLUR_V_SHADER,
          uniforms: this.bloomBlurUniforms,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );

    this.godRayScene = new THREE.Scene();
    this.godRayUniforms = {
      tDiffuse: { value: this.psxTarget.texture },
      uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
      uSunVisible: { value: 0 },
      uGodRayStrength: { value: 1.65 },
      uRayColor: { value: new THREE.Color(1.0, 0.78, 0.42) },
      uAspect: { value: 1 },
    };
    this.godRayScene.add(
      new THREE.Mesh(
        quadGeo,
        new THREE.ShaderMaterial({
          vertexShader: POST_VERTEX_SHADER,
          fragmentShader: GODRAY_FRAGMENT_SHADER,
          uniforms: this.godRayUniforms,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );

    this.postScene = new THREE.Scene();
    this.postUniforms = {
      tDiffuse: { value: this.hdTarget.texture },
      tBloom: { value: this.bloomTargetB.texture },
      tGodRays: { value: this.godRayTarget.texture },
      uLowRes: { value: new THREE.Vector2(this.lowWidth, this.lowHeight) },
      uInvRes: { value: new THREE.Vector2(1 / Math.max(1, this.width), 1 / Math.max(1, this.height)) },
      uScreenRes: { value: new THREE.Vector2(this.width, this.height) },
      uTime: { value: 0.0 },
      uColorSteps: { value: PSX_PRESETS.cinematic.colorSteps },
      uDitherStrength: { value: PSX_PRESETS.cinematic.ditherStrength },
      uBloomStrength: { value: this.bloomStrength },
      uGodRayIntensity: { value: 0.0 },
      uLightningFlash: { value: 0.0 },
      uGradeSat: { value: 1.14 },
      uGradeContrast: { value: 0.28 },
      uShadowTint: { value: new THREE.Vector3(0.76, 0.84, 1.04) },
      uMidTint: { value: new THREE.Vector3(1.02, 0.97, 0.92) },
      uHighlightTint: { value: new THREE.Vector3(1.16, 0.93, 0.76) },
      uGrainStrength: { value: 0.036 },
      uMicroDither: { value: 0.022 },
      uChromaticStrength: { value: 0.0014 },
      uVignetteStrength: { value: 0.42 },
      uVignetteTint: { value: new THREE.Vector3(0.28, 0.34, 0.46) },
      uSunGlareBoost: { value: 1.2 },
      uApplyPsx: { value: 0.0 },
      uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
      uSunVisible: { value: 0 },
      uAspect: { value: 1 },
    };

    const quadMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERTEX_SHADER,
      fragmentShader: POST_FRAGMENT_SHADER,
      uniforms: this.postUniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    this.postQuad = new THREE.Mesh(quadGeo, quadMat);
    this.postScene.add(this.postQuad);

    this._applyPreset();
    this.resize(this.width, this.height);
  }

  setBloomStrength(strength) {
    this.bloomStrength = Math.max(0, Math.min(0.85, strength));
    this.postUniforms.uBloomStrength.value = this.bloomStrength;
  }

  setSunGlare(x, y, vis) {
    const v = Math.max(0, Math.min(1, vis));
    this.postUniforms.uSunScreenPos.value.set(x, y);
    this.postUniforms.uSunVisible.value = v;
    this.godRayUniforms.uSunScreenPos.value.set(x, y);
    this.godRayUniforms.uSunVisible.value = v;
  }

  setLightningFlash(intensity) {
    this.postUniforms.uLightningFlash.value = Math.max(0, Math.min(1.4, intensity));
  }

  setWeatherPreset(weather = 'sunny') {
    if (weather === 'rainy') {
      this.setBloomStrength(0.48);
      this.godRayActive = 0.0;
      this.postUniforms.uGradeSat.value = 0.86;
      this.postUniforms.uGradeContrast.value = 0.26;
      this.postUniforms.uShadowTint.value.set(0.72, 0.84, 1.08);
      this.postUniforms.uMidTint.value.set(0.88, 0.94, 1.04);
      this.postUniforms.uHighlightTint.value.set(0.92, 0.98, 1.08);
      this.postUniforms.uVignetteTint.value.set(0.22, 0.30, 0.44);
      this.postUniforms.uSunGlareBoost.value = 0.20;
    } else if (weather === 'foggy') {
      this.setBloomStrength(0.30);
      this.godRayActive = 0.22;
      this.godRayUniforms.uGodRayStrength.value = 0.72;
      this.postUniforms.uGradeSat.value = 0.70;
      this.postUniforms.uGradeContrast.value = 0.15;
      this.postUniforms.uShadowTint.value.set(0.84, 0.92, 0.92);
      this.postUniforms.uMidTint.value.set(0.94, 0.99, 0.97);
      this.postUniforms.uHighlightTint.value.set(0.99, 1.02, 0.96);
      this.postUniforms.uVignetteTint.value.set(0.34, 0.42, 0.42);
      this.postUniforms.uSunGlareBoost.value = 0.36;
    } else if (weather === 'snowy') {
      this.setBloomStrength(0.36);
      this.godRayActive = 0.20;
      this.godRayUniforms.uGodRayStrength.value = 0.68;
      this.postUniforms.uGradeSat.value = 0.84;
      this.postUniforms.uGradeContrast.value = 0.22;
      this.postUniforms.uShadowTint.value.set(0.78, 0.88, 1.07);
      this.postUniforms.uMidTint.value.set(0.94, 0.98, 1.04);
      this.postUniforms.uHighlightTint.value.set(1.0, 1.03, 1.08);
      this.postUniforms.uVignetteTint.value.set(0.30, 0.38, 0.50);
      this.postUniforms.uSunGlareBoost.value = 0.36;
    } else {
      this.setBloomStrength(0.42);
      this.godRayActive = 0.95;
      this.godRayUniforms.uGodRayStrength.value = 1.45;
      this.postUniforms.uGradeSat.value = 1.14;
      this.postUniforms.uGradeContrast.value = 0.28;
      this.postUniforms.uShadowTint.value.set(0.76, 0.84, 1.04);
      this.postUniforms.uMidTint.value.set(1.02, 0.97, 0.92);
      this.postUniforms.uHighlightTint.value.set(1.16, 0.93, 0.76);
      this.postUniforms.uVignetteTint.value.set(0.28, 0.34, 0.46);
      this.postUniforms.uSunGlareBoost.value = 1.2;
    }
  }

  _applyPreset() {
    const preset = PSX_PRESETS[this.modeKey] || PSX_PRESETS.cinematic;
    const isCinematic = this.modeKey === 'cinematic';
    this.postUniforms.uColorSteps.value = preset.colorSteps;
    this.postUniforms.uDitherStrength.value = preset.ditherStrength;
    this.postUniforms.uApplyPsx.value = isCinematic ? 0.0 : 1.0;
    this.bloomExtractUniforms.uThreshold.value = isCinematic ? 0.86 : 1.12;
    PSX_SHARED_UNIFORMS.uPsxMode.value = isCinematic ? 0.0 : 1.0;
    const activeJitter =
      !isCinematic && this.jitterEnabled && !this.reducedMotion ? 1.0 : 0.0;
    PSX_SHARED_UNIFORMS.uPsxJitter.value = activeJitter;
    if (this.renderer?.domElement) {
      this.renderer.domElement.classList.toggle('is-ps1-mode', !isCinematic);
    }
  }

  setMode(modeKey) {
    const resolved = modeKey === 'modern_hd' ? 'cinematic' : modeKey;
    if (!PSX_PRESETS[resolved]) return;
    this.modeKey = resolved;
    this._applyPreset();
    this.resize(this.width, this.height);
  }

  cycleMode() {
    const idx = PRESET_ORDER.indexOf(this.modeKey);
    const next = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
    this.setMode(next);
    return next;
  }

  setJitterEnabled(enabled) {
    this.jitterEnabled = Boolean(enabled);
    this._applyPreset();
  }

  getModeLabel() {
    return (PSX_PRESETS[this.modeKey] || PSX_PRESETS.cinematic).label;
  }

  resize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.postUniforms.uAspect.value = this.width / this.height;
    this.godRayUniforms.uAspect.value = this.width / this.height;
    const preset = PSX_PRESETS[this.modeKey] || PSX_PRESETS.cinematic;

    if (this.modeKey === 'cinematic') {
      const isMobile =
        window.matchMedia('(pointer: coarse)').matches || this.width < 860;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(this.width, this.height);

      const hdW = Math.max(160, Math.round(this.width * dpr));
      const hdH = Math.max(90, Math.round(this.height * dpr));
      this.hdTarget.setSize(hdW, hdH);
      this.postUniforms.uInvRes.value.set(1 / hdW, 1 / hdH);
      this.postUniforms.uScreenRes.value.set(hdW, hdH);

      const bw = Math.max(220, Math.min(480, Math.round(hdW * 0.33)));
      const bh = Math.max(124, Math.min(270, Math.round(hdH * 0.33)));
      this.bloomTargetA.setSize(bw, bh);
      this.bloomTargetB.setSize(bw, bh);
      this.godRayTarget.setSize(bw, bh);
      this.bloomExtractUniforms.uTexelSize.value.set(1 / bw, 1 / bh);
      this.bloomBlurUniforms.uTexelSize.value.set(1 / bw, 1 / bh);
      this.bloomExtractUniforms.tDiffuse.value = this.hdTarget.texture;
      this.godRayUniforms.tDiffuse.value = this.hdTarget.texture;
      this.postUniforms.tDiffuse.value = this.hdTarget.texture;
      this._applyPreset();
      return;
    }

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height);

    const aspect = this.width / this.height;
    const lowH = preset.targetHeight;
    const lowW = Math.max(160, Math.round(lowH * aspect));
    this.lowWidth = lowW;
    this.lowHeight = lowH;

    this.psxTarget.setSize(lowW, lowH);
    this.postUniforms.uInvRes.value.set(1 / lowW, 1 / lowH);
    this.postUniforms.uScreenRes.value.set(lowW, lowH);
    const bw = Math.max(80, Math.round(lowW * 0.35));
    const bh = Math.max(60, Math.round(lowH * 0.35));
    this.bloomTargetA.setSize(bw, bh);
    this.bloomTargetB.setSize(bw, bh);
    this.godRayTarget.setSize(bw, bh);
    this.bloomExtractUniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    this.bloomBlurUniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    this.bloomExtractUniforms.tDiffuse.value = this.psxTarget.texture;
    this.godRayUniforms.tDiffuse.value = this.psxTarget.texture;
    this.postUniforms.tDiffuse.value = this.psxTarget.texture;

    this.postUniforms.uLowRes.value.set(lowW, lowH);
    PSX_SHARED_UNIFORMS.uPsxSnapRes.value.set(
      Math.max(120, Math.round(lowW * preset.snapScale)),
      Math.max(90, Math.round(lowH * preset.snapScale))
    );
    this._applyPreset();
  }

  render(scene, camera, elapsed = 0) {
    this.postUniforms.uTime.value = elapsed;
    const activeTarget = this.modeKey === 'cinematic' ? this.hdTarget : this.psxTarget;

    this.renderer.setRenderTarget(activeTarget);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    if (this.bloomStrength > 0.01) {
      this.renderer.setRenderTarget(this.bloomTargetA);
      this.renderer.render(this.bloomExtractScene, this.postCam);

      this.renderer.setRenderTarget(this.bloomTargetB);
      this.renderer.render(this.bloomBlurScene, this.postCam);
    }

    if (this.godRayActive > 0.01 && this.godRayUniforms.uSunVisible.value > 0.01) {
      this.renderer.setRenderTarget(this.godRayTarget);
      this.renderer.render(this.godRayScene, this.postCam);
      this.postUniforms.uGodRayIntensity.value = this.godRayActive;
    } else {
      this.postUniforms.uGodRayIntensity.value = 0.0;
    }

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}
