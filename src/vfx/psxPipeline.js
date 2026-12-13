// True Low-Res PS1 Render Pipeline + Ordered 4x4 Bayer Dither + Color Quantization
// + Global GTE Clip-Space Vertex Snapping injected cleanly into scene materials.

import * as THREE from 'three';

export const PSX_SHARED_UNIFORMS = {
  uPsxSnapRes: { value: new THREE.Vector2(300, 210) },
  uPsxJitter: { value: 1.0 },
};

export const PSX_PRESETS = {
  ps1_450p: {
    key: 'ps1_450p',
    label: 'PS1 450p',
    targetHeight: 450,
    colorSteps: 44.0,
    ditherStrength: 0.65,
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
  modern_hd: {
    key: 'modern_hd',
    label: 'HD',
    targetHeight: 0,
    colorSteps: 255.0,
    ditherStrength: 0.0,
    snapScale: 0,
  },
};

const PRESET_ORDER = ['ps1_450p', 'ps1_cinematic', 'ps1_classic', 'modern_hd'];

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
    mat.customProgramCacheKey = () => 'psx_snap_v1';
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

const POST_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uLowRes;
  uniform float uColorSteps;
  uniform float uDitherStrength;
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

  void main() {
    gl_FragColor = texture2D(tDiffuse, vUv);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    vec2 px = floor(vUv * uLowRes);
    float bayer = bayer4x4(px);

    vec3 col = gl_FragColor.rgb;
    col = clamp(col + (bayer * uDitherStrength) / uColorSteps, 0.0, 1.0);
    col = floor(col * uColorSteps + 0.5) / uColorSteps;

    // Gentle cinematic edge framing without scanlines
    vec2 vigUv = vUv - 0.5;
    float vig = 1.0 - dot(vigUv, vigUv) * 0.18;
    col *= clamp(vig, 0.86, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class PsxRenderPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.modeKey = 'ps1_450p';
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.jitterEnabled = !this.reducedMotion;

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

    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postUniforms = {
      tDiffuse: { value: this.psxTarget.texture },
      uLowRes: { value: new THREE.Vector2(this.lowWidth, this.lowHeight) },
      uColorSteps: { value: PSX_PRESETS.ps1_cinematic.colorSteps },
      uDitherStrength: { value: PSX_PRESETS.ps1_cinematic.ditherStrength },
    };

    const quadMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERTEX_SHADER,
      fragmentShader: POST_FRAGMENT_SHADER,
      uniforms: this.postUniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    this.postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat);
    this.postScene.add(this.postQuad);

    // Initialize shader uniforms with ps1_450p defaults before _applyPreset()
    this.postUniforms.uColorSteps.value = PSX_PRESETS.ps1_450p.colorSteps;
    this.postUniforms.uDitherStrength.value = PSX_PRESETS.ps1_450p.ditherStrength;

    this._applyPreset();
    this.resize(this.width, this.height);
  }

  _applyPreset() {
    const preset = PSX_PRESETS[this.modeKey] || PSX_PRESETS.ps1_450p;
    this.postUniforms.uColorSteps.value = preset.colorSteps;
    this.postUniforms.uDitherStrength.value = preset.ditherStrength;
    const activeJitter =
      this.modeKey !== 'modern_hd' && this.jitterEnabled && !this.reducedMotion ? 1.0 : 0.0;
    PSX_SHARED_UNIFORMS.uPsxJitter.value = activeJitter;
  }

  setMode(modeKey) {
    if (!PSX_PRESETS[modeKey]) return;
    this.modeKey = modeKey;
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
    return (PSX_PRESETS[this.modeKey] || PSX_PRESETS.ps1_450p).label;
  }

  resize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const preset = PSX_PRESETS[this.modeKey] || PSX_PRESETS.ps1_450p;

    if (this.modeKey === 'modern_hd') {
      const isMobile =
        window.matchMedia('(pointer: coarse)').matches || this.width < 860;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.0 : 1.5));
      this.renderer.setSize(this.width, this.height);
      PSX_SHARED_UNIFORMS.uPsxJitter.value = 0.0;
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
    this.postUniforms.uLowRes.value.set(lowW, lowH);
    PSX_SHARED_UNIFORMS.uPsxSnapRes.value.set(
      Math.max(120, Math.round(lowW * preset.snapScale)),
      Math.max(90, Math.round(lowH * preset.snapScale))
    );
    this._applyPreset();
  }

  render(scene, camera) {
    if (this.modeKey === 'modern_hd') {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    this.renderer.setRenderTarget(this.psxTarget);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}
