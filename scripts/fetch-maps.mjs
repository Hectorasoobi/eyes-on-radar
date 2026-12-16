// One-time build asset fetcher for EYES ON RADAR:
// 1. Downloads real-world 2x2 AWS Open Data Terrarium elevation tiles and stitches them into
//    lossless 512x512 RGB PNGs in public/maps/.
// 2. Downloads lightweight 1K CC0 PBR textures from Poly Haven API and downscales them to
//    512x512 JPGs in public/textures/terrain/ via ffmpeg.
//
// Usage: node scripts/fetch-maps.mjs

import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MAPS_DIR = path.join(ROOT, 'public', 'maps');
const TERRAIN_TEX_DIR = path.join(ROOT, 'public', 'textures', 'terrain');
const TMP_DIR = path.join(ROOT, '.tmp_fetch');

// --- CRC32 Table for Lossless PNG Encoding ---
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgb(width, height, rgbBuffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colorType 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rawRow = y * (stride + 1);
    const srcRow = y * stride;
    raw[rawRow] = 1; // Filter Sub gives much better compression on terrain gradients
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 3 ? rgbBuffer[srcRow + i - 3] : 0;
      raw[rawRow + 1 + i] = (rgbBuffer[srcRow + i] - a) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function decodePngRgb(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i += 1) {
    if (buf[i] !== sig[i]) {
      throw new Error('Invalid PNG signature');
    }
  }

  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * bpp);

  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const rowOff = y * (stride + 1) + 1;
    const outOff = y * stride;
    for (let i = 0; i < stride; i += 1) {
      const x = raw[rowOff + i];
      const a = i >= bpp ? out[outOff + i - bpp] : 0;
      const b = y > 0 ? out[outOff - stride + i] : 0;
      const c = i >= bpp && y > 0 ? out[outOff - stride + i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paeth(a, b, c)) & 0xff;
      out[outOff + i] = val;
    }
  }

  return { width, height, bpp, data: out };
}

function latLonToGrid(lat, lon, z) {
  const n = Math.pow(2, z);
  const fx = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const fy =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {
    x0: Math.floor(fx - 0.5),
    y0: Math.floor(fy - 0.5),
  };
}

function terrariumMeters(r, g, b) {
  return r * 256 + g + b / 256 - 32768;
}

const MAP_SPECS = [
  {
    file: 'city_bosphorus.png',
    label: 'Istanbul Bosphorus Strait & Golden Horn',
    lat: 41.02,
    lon: 29.0,
    zoom: 12,
  },
  {
    file: 'fjord_narvik.png',
    label: 'Norwegian Fjord (Narvik Ofotfjord)',
    lat: 68.46,
    lon: 17.42,
    zoom: 11,
  },
  {
    file: 'pacific_island.png',
    label: 'Pacific Volcanic Atoll (Bora Bora)',
    lat: -16.5,
    lon: -151.74,
    zoom: 12,
  },
  {
    file: 'desert_canyon.png',
    label: 'Sinai Rocky Desert Canyons',
    lat: 28.42,
    lon: 33.8,
    zoom: 11,
  },
];

async function fetchTerrariumMaps() {
  console.log('--- Fetching AWS Open Data Terrarium 2x2 DEM grids ---');
  for (const spec of MAP_SPECS) {
    const { x0, y0 } = latLonToGrid(spec.lat, spec.lon, spec.zoom);
    const stitched = Buffer.alloc(512 * 512 * 3);

    for (let dy = 0; dy < 2; dy += 1) {
      for (let dx = 0; dx < 2; dx += 1) {
        const tx = x0 + dx;
        const ty = y0 + dy;
        const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${spec.zoom}/${tx}/${ty}.png`;
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Terrarium HTTP ${res.status} for ${url}`);
        }
        const tileBuf = Buffer.from(await res.arrayBuffer());
        const img = decodePngRgb(tileBuf);
        if (img.width !== 256 || img.height !== 256) {
          throw new Error(`Unexpected tile dimensions ${img.width}x${img.height} at ${url}`);
        }

        for (let py = 0; py < 256; py += 1) {
          const dstY = dy * 256 + py;
          for (let px = 0; px < 256; px += 1) {
            const dstX = dx * 256 + px;
            const sIdx = (py * 256 + px) * img.bpp;
            const dIdx = (dstY * 512 + dstX) * 3;
            stitched[dIdx] = img.data[sIdx];
            stitched[dIdx + 1] = img.data[sIdx + 1];
            stitched[dIdx + 2] = img.data[sIdx + 2];
          }
        }
      }
    }

    const outPath = path.join(MAPS_DIR, spec.file);
    const pngBytes = encodePngRgb(512, 512, stitched);
    await writeFile(outPath, pngBytes);

    // Round-trip decode verification
    const verifyBuf = await readFile(outPath);
    if (
      verifyBuf[0] !== 0x89 ||
      verifyBuf[1] !== 0x50 ||
      verifyBuf[2] !== 0x4e ||
      verifyBuf[3] !== 0x47
    ) {
      throw new Error(`PNG signature validation failed for ${outPath}`);
    }
    const decoded = decodePngRgb(verifyBuf);
    let minE = 1e9;
    let maxE = -1e9;
    let seaCount = 0;
    for (let i = 0; i < 512 * 512; i += 1) {
      const e = terrariumMeters(
        decoded.data[i * 3],
        decoded.data[i * 3 + 1],
        decoded.data[i * 3 + 2]
      );
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
      if (e <= 1.0) seaCount += 1;
    }

    const sampleAt = (wx, wz) => {
      const px = Math.min(511, Math.max(0, Math.round(((wx + 8000) / 16000) * 511)));
      const pz = Math.min(511, Math.max(0, Math.round(((wz + 8000) / 16000) * 511)));
      const idx = (pz * 512 + px) * 3;
      return terrariumMeters(decoded.data[idx], decoded.data[idx + 1], decoded.data[idx + 2]).toFixed(
        1
      );
    };

    const st = await stat(outPath);
    if (st.size < 50 * 1024) {
      throw new Error(`Heightmap suspiciously small: ${spec.file} (${st.size} bytes)`);
    }

    console.log(
      `[OK] ${spec.file} (${(st.size / 1024).toFixed(1)} KB) | tiles=${spec.zoom}/(${x0}..${x0 + 1},${y0}..${y0 + 1}) | elev=[${minE.toFixed(1)}m .. ${maxE.toFixed(1)}m] | sea=${((seaCount * 100) / 262144).toFixed(1)}% | rw(0,5500)=${sampleAt(0, 5500)}m | NW(-4500,-2200)=${sampleAt(-4500, -2200)}m | dock(-1750,1200)=${sampleAt(-1750, 1200)}m`
    );
  }
}

const POLYHAVEN_SPECS = [
  { asset: 'cliff_side', mapKey: 'Diffuse', outFile: 'cliff_diff.jpg' },
  { asset: 'cliff_side', mapKey: 'nor_gl', outFile: 'cliff_nor.jpg' },
  { asset: 'aerial_grass_rock', mapKey: 'Diffuse', outFile: 'grass_diff.jpg' },
  { asset: 'aerial_grass_rock', mapKey: 'nor_gl', outFile: 'grass_nor.jpg' },
  { asset: 'aerial_sand', mapKey: 'Diffuse', outFile: 'sand_diff.jpg' },
  { asset: 'aerial_sand', mapKey: 'nor_gl', outFile: 'sand_nor.jpg' },
  { asset: 'snow_02', mapKey: 'Diffuse', outFile: 'snow_diff.jpg' },
  { asset: 'snow_02', mapKey: 'nor_gl', outFile: 'snow_nor.jpg' },
  { asset: 'red_brick', mapKey: 'Diffuse', outFile: 'brick_diff.jpg' },
  { asset: 'concrete_floor_02', mapKey: 'Diffuse', outFile: 'concrete_diff.jpg' },
];

async function fetchPolyHavenTextures() {
  console.log('\n--- Fetching Poly Haven CC0 1K Terrain Textures -> 512x512 ---');
  const filesCache = new Map();

  for (const spec of POLYHAVEN_SPECS) {
    let meta = filesCache.get(spec.asset);
    if (!meta) {
      const apiRes = await fetch(`https://api.polyhaven.com/files/${spec.asset}`, {
        headers: { 'User-Agent': 'EyesOnRadar/1.0' },
      });
      if (!apiRes.ok) {
        throw new Error(`Poly Haven API HTTP ${apiRes.status} for ${spec.asset}`);
      }
      meta = await apiRes.json();
      filesCache.set(spec.asset, meta);
    }

    const url = meta?.[spec.mapKey]?.['1k']?.jpg?.url;
    if (!url) {
      throw new Error(`Missing 1k jpg URL for ${spec.asset}.${spec.mapKey}`);
    }

    const res = await fetch(url, { headers: { 'User-Agent': 'EyesOnRadar/1.0' } });
    if (!res.ok) {
      throw new Error(`Download HTTP ${res.status} for ${url}`);
    }
    const rawBuf = Buffer.from(await res.arrayBuffer());
    const tmpIn = path.join(TMP_DIR, `raw_${spec.outFile}`);
    const outPath = path.join(TERRAIN_TEX_DIR, spec.outFile);
    await writeFile(tmpIn, rawBuf);

    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-i',
      tmpIn,
      '-vf',
      'scale=512:512',
      '-q:v',
      '4',
      outPath,
    ]);

    const outBytes = await readFile(outPath);
    if (outBytes[0] !== 0xff || outBytes[1] !== 0xd8 || outBytes[2] !== 0xff || outBytes.length < 10240) {
      throw new Error(`Invalid JPEG output for ${spec.outFile} (${outBytes.length} bytes)`);
    }
    console.log(
      `[OK] ${spec.outFile} (${(outBytes.length / 1024).toFixed(1)} KB) <- ${spec.asset}/${spec.mapKey} (CC0)`
    );
  }
}

async function main() {
  await mkdir(MAPS_DIR, { recursive: true });
  await mkdir(TERRAIN_TEX_DIR, { recursive: true });
  await mkdir(TMP_DIR, { recursive: true });

  try {
    await fetchTerrariumMaps();
    await fetchPolyHavenTextures();
    console.log('\nAll AWS Terrarium heightmaps and Poly Haven CC0 terrain textures fetched and validated.');
  } finally {
    await rm(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('fetch-maps failed:', err);
  process.exit(1);
});
