// Procedural Nearest-Neighbor PS1 Texture & Checkerboard-Dithered Sprite Registry.
// Generates deterministic 1999-era riveted metal, coarse terrain, weathered wood planks,
// concrete slabs, starburst AA flak sprites, fireball/smoke puffs, and pixelates GLB textures.

import * as THREE from 'three';

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { repeat = true, isSprite = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isSprite) {
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
  } else {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat && !isSprite ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat && !isSprite ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildAircraftMetal() {
  const size = 64;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194501);

  for (let y = 0; y < size; y += 1) {
    const streak = (rng() - 0.5) * 10;
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      let v = 232 + streak + (rng() - 0.5) * 14;

      // Crisp 1px panel seams (32x32 quadrants)
      const onSeam = x === 0 || y === 0 || x === 32 || y === 32;
      if (onSeam) {
        v -= 42;
      }

      // Corner & seam rivet pixels
      const nearSeamX = x === 2 || x === 30 || x === 34 || x === 62;
      const nearSeamY = y === 2 || y === 30 || y === 34 || y === 62;
      if ((nearSeamX && y % 6 === 2) || (nearSeamY && x % 6 === 2)) {
        v -= 28;
      }

      // Subtle weathered highlight bevel next to seam
      if (x === 1 || y === 1 || x === 33 || y === 33) {
        v += 12;
      }

      const clamped = Math.max(155, Math.min(255, Math.round(v)));
      img.data[idx] = clamped;
      img.data[idx + 1] = clamped;
      img.data[idx + 2] = Math.min(255, clamped + 3);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildTerrainDetail() {
  const size = 64;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194408);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      // Macro organic soil clump modulation + crisp pixel speckle
      const clump =
        Math.sin(x * 0.25 + y * 0.19) * 12 + Math.cos(x * 0.16 - y * 0.31) * 10;
      const noise = (rng() - 0.5) * 34;
      const speck = rng() < 0.08 ? -26 : rng() > 0.94 ? 14 : 0;
      const base = Math.max(165, Math.min(255, Math.round(226 + clump + noise + speck)));
      img.data[idx] = base;
      img.data[idx + 1] = Math.min(255, base + 2);
      img.data[idx + 2] = Math.max(150, base - 6);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildConcreteApron() {
  const size = 64;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194307);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      let v = 216 + (rng() - 0.5) * 24;
      if (x === 0 || y === 0 || x === 32 || y === 32) {
        v -= 52;
      } else if (x === 1 || y === 1 || x === 33 || y === 33) {
        v += 10;
      }
      // Tire skid / oil specks
      if ((x > 10 && x < 24 && y > 18 && y < 23 && rng() < 0.6) || rng() < 0.03) {
        v -= 30;
      }
      const cl = Math.max(140, Math.min(252, Math.round(v)));
      img.data[idx] = cl;
      img.data[idx + 1] = cl;
      img.data[idx + 2] = Math.min(255, cl + 2);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildWoodPlanks() {
  const size = 64;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194211);

  for (let y = 0; y < size; y += 1) {
    const plankTone = (Math.floor(y / 16) % 2 === 0 ? 8 : -6) + (rng() - 0.5) * 10;
    const isSeam = y % 16 === 0;
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const grain = Math.sin(x * 0.22 + y * 0.9) * 10 + (rng() - 0.5) * 14;
      let v = 224 + plankTone + grain;
      if (isSeam || (x === 0 && (y >> 4) % 2 === 0) || (x === 32 && (y >> 4) % 2 === 1)) {
        v -= 64;
      }
      // Brass/iron plank nails near seams
      if ((y % 16 === 3 || y % 16 === 13) && (x === 3 || x === 35)) {
        v -= 48;
      }
      const r = Math.max(130, Math.min(255, Math.round(v + 6)));
      const g = Math.max(120, Math.min(252, Math.round(v - 2)));
      const b = Math.max(105, Math.min(245, Math.round(v - 14)));
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildTentCanvas() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194102);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const weave = (x + y) % 2 === 0 ? 10 : -10;
      const v = Math.max(165, Math.min(250, Math.round(220 + weave + (rng() - 0.5) * 16)));
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = Math.max(150, v - 8);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildMilitaryProp() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194509);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      let v = 228 + (rng() - 0.5) * 20;
      if (x === 0 || y === 0 || x === 16 || y === 16) v -= 36;
      if (x === 1 || y === 1) v += 14;
      if (rng() < 0.05) v -= 24;
      const cl = Math.max(155, Math.min(255, Math.round(v)));
      img.data[idx] = cl;
      img.data[idx + 1] = cl;
      img.data[idx + 2] = cl;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildFoliagePixel() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194312);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const needle = ((x * 3 + y * 5) % 4 === 0 ? 18 : -16) + (rng() - 0.5) * 28;
      const cl = Math.max(150, Math.min(255, Math.round(218 + needle)));
      img.data[idx] = cl;
      img.data[idx + 1] = Math.min(255, cl + 4);
      img.data[idx + 2] = Math.max(140, cl - 8);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

function buildBaffleStripe() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(194905);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      let v = 224 + (rng() - 0.5) * 22;
      if (y === 0 || y === 16) v -= 40;
      // Subtle rust/soot flecks near bottom
      if (y > 22 && rng() < 0.22) v -= 32;
      const cl = Math.max(150, Math.min(255, Math.round(v)));
      img.data[idx] = cl;
      img.data[idx + 1] = cl - 2;
      img.data[idx + 2] = cl - 4;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { repeat: true });
}

// --- PS1 32x32 Checkerboard-Dithered VFX Sprites ---
function buildSpriteFireball() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(7711);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5 - size / 2) / (size / 2);
      const ny = (y + 0.5 - size / 2) / (size / 2);
      const ang = Math.atan2(ny, nx);
      const wobble = Math.sin(ang * 5.0) * 0.1 + Math.cos(ang * 3.0) * 0.08 + (rng() - 0.5) * 0.14;
      const d = Math.hypot(nx, ny) + wobble;

      if (d > 0.92) {
        img.data[idx + 3] = 0;
        continue;
      }
      // 45-degree PS1 checkerboard dither rim
      if (d > 0.66 && (x + y) % 2 === 1) {
        img.data[idx + 3] = 0;
        continue;
      }

      let r = 255;
      let g = 248;
      let b = 184;
      if (d > 0.25 && d <= 0.52) {
        r = 255;
        g = 176;
        b = 48;
      } else if (d > 0.52 && d <= 0.74) {
        r = 232;
        g = 82;
        b = 28;
      } else if (d > 0.74) {
        r = 120;
        g = 40;
        b = 28;
      }
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { isSprite: true });
}

function buildSpriteSmoke() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(8822);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5 - size / 2) / (size / 2);
      const ny = (y + 0.5 - size / 2) / (size / 2);
      const ang = Math.atan2(ny, nx);
      const wobble = Math.sin(ang * 4.0) * 0.12 + (rng() - 0.5) * 0.18;
      const d = Math.hypot(nx, ny) + wobble;

      if (d > 0.94) {
        img.data[idx + 3] = 0;
        continue;
      }
      if (d > 0.58 && (x + y) % 2 === 1) {
        img.data[idx + 3] = 0;
        continue;
      }

      const shade = Math.round(32 + (1 - Math.min(1, d)) * 44 + (ny < 0 ? 18 : -8));
      const cl = Math.max(22, Math.min(92, shade));
      img.data[idx] = cl;
      img.data[idx + 1] = cl;
      img.data[idx + 2] = Math.min(100, cl + 4);
      img.data[idx + 3] = d > 0.72 ? 210 : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { isSprite: true });
}

function buildSpriteFlak() {
  // Iconic jagged black starburst flak burst (0:10, 0:29, 1:54 in PS1 trailer)
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(9933);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5 - size / 2) / (size / 2);
      const ny = (y + 0.5 - size / 2) / (size / 2);
      const d = Math.hypot(nx, ny);
      const ang = Math.atan2(ny, nx);

      // Sharp radial starburst spikes + dense irregular core
      const spike = Math.pow(Math.abs(Math.sin(ang * 4.5 + 0.4)), 4.0) * 0.42;
      const cutoff = 0.42 + spike + (rng() - 0.5) * 0.14;
      if (d > cutoff) {
        img.data[idx + 3] = 0;
        continue;
      }
      if (d > cutoff * 0.72 && (x + y) % 2 === 1) {
        img.data[idx + 3] = 0;
        continue;
      }
      const v = d < 0.24 ? 24 : 42;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v + 6;
      img.data[idx + 3] = 245;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { isSprite: true });
}

function buildSpriteWaterSpray() {
  const size = 32;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = createRng(6644);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5 - size / 2) / (size / 2);
      const ny = (y + 0.5 - size / 2) / (size / 2);
      // Tall columnar splash silhouette
      const d = Math.hypot(nx * 1.45, ny * 0.85) + (rng() - 0.5) * 0.16;
      if (d > 0.9) {
        img.data[idx + 3] = 0;
        continue;
      }
      if (d > 0.52 && (x + y) % 2 === 1) {
        img.data[idx + 3] = 0;
        continue;
      }
      const bright = d < 0.48;
      img.data[idx] = bright ? 240 : 185;
      img.data[idx + 1] = bright ? 248 : 222;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { isSprite: true });
}

function buildSpriteTracer() {
  const size = 16;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const manhattan = Math.abs(x + 0.5 - size / 2) + Math.abs(y + 0.5 - size / 2);
      if (manhattan > 6.5) {
        img.data[idx + 3] = 0;
        continue;
      }
      const core = manhattan <= 3.0;
      img.data[idx] = 255;
      img.data[idx + 1] = core ? 255 : 210;
      img.data[idx + 2] = core ? 225 : 110;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { isSprite: true });
}

let cachedRegistry = null;

export function getPsxTextures() {
  if (cachedRegistry) return cachedRegistry;
  cachedRegistry = {
    aircraftMetal: buildAircraftMetal(),
    terrainDetail: buildTerrainDetail(),
    concreteApron: buildConcreteApron(),
    woodPlanks: buildWoodPlanks(),
    tentCanvas: buildTentCanvas(),
    militaryProp: buildMilitaryProp(),
    foliagePixel: buildFoliagePixel(),
    baffleStripe: buildBaffleStripe(),
    spriteFireball: buildSpriteFireball(),
    spriteSmoke: buildSpriteSmoke(),
    spriteFlak: buildSpriteFlak(),
    spriteWaterSpray: buildSpriteWaterSpray(),
    spriteTracer: buildSpriteTracer(),
  };
  return cachedRegistry;
}

// Downscales an existing GLB embedded texture into a nearest-neighbor quantized PS1 bitmap
export function pixelateExistingTexture(srcTex, maxDim = 112) {
  if (!srcTex || !srcTex.image || !srcTex.image.width || !srcTex.image.height) {
    return srcTex;
  }

  const srcW = srcTex.image.width;
  const srcH = srcTex.image.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcTex.image, 0, 0, w, h);

  // Quantize RGB into 5-bit PlayStation 1 color buckets
  try {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.min(255, Math.round(d[i] / 8) * 8);
      d[i + 1] = Math.min(255, Math.round(d[i + 1] / 8) * 8);
      d[i + 2] = Math.min(255, Math.round(d[i + 2] / 8) * 8);
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    // Tainted canvas fallback: keep pixelated image as-is
  }

  const out = new THREE.CanvasTexture(canvas);
  out.wrapS = srcTex.wrapS;
  out.wrapT = srcTex.wrapT;
  out.flipY = srcTex.flipY;
  out.repeat.copy(srcTex.repeat);
  out.offset.copy(srcTex.offset);
  out.minFilter = THREE.NearestFilter;
  out.magFilter = THREE.NearestFilter;
  out.generateMipmaps = false;
  out.colorSpace = THREE.SRGBColorSpace;
  out.needsUpdate = true;
  return out;
}
