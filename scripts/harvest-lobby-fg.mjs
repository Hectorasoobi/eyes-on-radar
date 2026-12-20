// FlightGear Scenemodels & FGData Lobby Asset Harvester (GNU GPL v2+)
// Pulls authentic airbase buildings, vehicles, warship, coastal boat, textures & audio:
//   - https://scenery.flightgear.org/api/models/<id>/package  (.tar.gz)
//   - https://gitlab.com/flightgear/fgdata/-/raw/next/<path>
// Converts .ac -> optimized .glb (<= 380 KB each, 256px/512px PNG textures, zero broken/pink meshes),
// textures -> compact .jpg in public/textures/lobby/, audio -> compact mono .mp3 in public/audio/.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import {
  parseAc3d,
  flattenObjects,
  buildMeshPrimitives,
  packGlb,
} from './harvest-fgaddon.mjs';

const ROOT = process.cwd();
const OUT_MODELS = path.join(ROOT, 'public', 'models', 'lobby');
const OUT_TEXTURES = path.join(ROOT, 'public', 'textures', 'lobby');
const OUT_AUDIO = path.join(ROOT, 'public', 'audio');
const TMP = path.join(ROOT, '.tmp_fg_lobby');

fs.mkdirSync(OUT_MODELS, { recursive: true });
fs.mkdirSync(OUT_TEXTURES, { recursive: true });
fs.mkdirSync(OUT_AUDIO, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const FGDATA_RAW = 'https://gitlab.com/flightgear/fgdata/-/raw/next/';
const SCENERY_API = 'https://scenery.flightgear.org/api/models/';
const MAX_GLB_BYTES = 380 * 1024;
let dracoModPromise = null;

function getDracoEncoder() {
  if (!dracoModPromise) {
    const encPath = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf', 'draco_encoder.js');
    const code = fs.readFileSync(encPath, 'utf8');
    const ctx = {
      console, process, Buffer, setTimeout, clearTimeout,
      Uint8Array, Int8Array, Int16Array, Uint16Array, Int32Array, Uint32Array,
      Float32Array, Float64Array, ArrayBuffer, DataView, WebAssembly,
    };
    ctx.self = ctx;
    vm.runInNewContext(code, ctx);
    dracoModPromise = new Promise((resolve, reject) => {
      try {
        ctx.DracoEncoderModule().then((mod) => {
          delete mod.then;
          resolve(mod);
        });
      } catch (err) {
        reject(err);
      }
    });
  }
  return dracoModPromise;
}

function encodePrimitiveDraco(draco, posArr, normArr, uvArr, indicesList, vertCount) {
  const enc = new draco.Encoder();
  const builder = new draco.MeshBuilder();
  const mesh = new draco.Mesh();
  const outBuf = new draco.DracoInt8Array();
  try {
    const idx32 = new Uint32Array(indicesList);
    builder.AddFacesToMesh(mesh, indicesList.length / 3, idx32);
    const idPos = builder.AddFloatAttributeToMesh(mesh, draco.POSITION, vertCount, 3, posArr);
    const idNrm = builder.AddFloatAttributeToMesh(mesh, draco.NORMAL, vertCount, 3, normArr);
    const idUv = builder.AddFloatAttributeToMesh(mesh, draco.TEX_COORD, vertCount, 2, uvArr);
    if (idPos < 0 || idNrm < 0 || idUv < 0) return null;

    enc.SetAttributeQuantization(draco.POSITION, 12);
    enc.SetAttributeQuantization(draco.NORMAL, 10);
    enc.SetAttributeQuantization(draco.TEX_COORD, 10);
    enc.SetSpeedOptions(5, 5);
    const encodedSize = enc.EncodeMeshToDracoBuffer(mesh, outBuf);
    if (!encodedSize || encodedSize <= 0) return null;

    const bytes = Buffer.allocUnsafe(encodedSize);
    for (let i = 0; i < encodedSize; i += 1) {
      bytes[i] = outBuf.GetValue(i) & 0xff;
    }
    return { bytes, idPos, idNrm, idUv };
  } catch {
    return null;
  } finally {
    draco.destroy(outBuf);
    draco.destroy(mesh);
    draco.destroy(builder);
    draco.destroy(enc);
  }
}

function packDracoGlb(draco, { groups, texBuffers }) {
  const binChunks = [];
  let binByteOffset = 0;
  const bufferViews = [];
  const accessors = [];
  let usedDraco = false;

  function appendBuffer(rawBuf, target) {
    const pad = (4 - (binByteOffset % 4)) % 4;
    if (pad > 0) {
      binChunks.push(Buffer.alloc(pad));
      binByteOffset += pad;
    }
    const viewIdx = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: binByteOffset,
      byteLength: rawBuf.length,
      ...(target ? { target } : {}),
    });
    binChunks.push(rawBuf);
    binByteOffset += rawBuf.length;
    return viewIdx;
  }

  const usedTexKeys = new Set();
  for (const grp of groups) {
    for (const b of grp.buckets || []) {
      if (!b.isGlass && b.texKey && texBuffers.has(b.texKey)) usedTexKeys.add(b.texKey);
    }
  }

  const images = [];
  const textures = [];
  const texNameToIndex = new Map();
  const samplers = [{ magFilter: 9728, minFilter: 9728, wrapS: 10497, wrapT: 10497 }];
  for (const texName of usedTexKeys) {
    const viewIdx = appendBuffer(texBuffers.get(texName), undefined);
    const imgIdx = images.length;
    images.push({ bufferView: viewIdx, mimeType: 'image/png' });
    textures.push({ sampler: 0, source: imgIdx });
    texNameToIndex.set(texName, textures.length - 1);
  }

  const materials = [];
  const matCache = new Map();
  const meshes = [];
  const nodes = [];
  const rootChildren = [];

  for (const grp of groups) {
    if (!grp.buckets || grp.buckets.length === 0) continue;
    const primitives = [];

    for (const b of grp.buckets) {
      if (b.indices.length === 0) continue;
      const posArr = new Float32Array(b.positions);
      const normArr = new Float32Array(b.normals);
      const uvArr = new Float32Array(b.uvs);
      const useUint32 = b.vertOffset > 65535;
      const rawIdx = useUint32 ? new Uint32Array(b.indices) : new Uint16Array(b.indices);

      let minX = 1e9, minY = 1e9, minZ = 1e9;
      let maxX = -1e9, maxY = -1e9, maxZ = -1e9;
      for (let i = 0; i < b.vertOffset; i += 1) {
        const x = posArr[i * 3], y = posArr[i * 3 + 1], z = posArr[i * 3 + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }

      const rawTotal = posArr.byteLength + normArr.byteLength + uvArr.byteLength + rawIdx.byteLength;
      const dRes =
        draco && b.vertOffset >= 24 && b.indices.length >= 36
          ? encodePrimitiveDraco(draco, posArr, normArr, uvArr, b.indices, b.vertOffset)
          : null;

      let posAcc, normAcc, uvAcc, idxAcc, primExt;
      if (dRes && dRes.bytes.length < rawTotal * 0.92) {
        usedDraco = true;
        const dView = appendBuffer(dRes.bytes, undefined);
        posAcc = accessors.length;
        accessors.push({ componentType: 5126, count: b.vertOffset, type: 'VEC3', min: [minX, minY, minZ], max: [maxX, maxY, maxZ] });
        normAcc = accessors.length;
        accessors.push({ componentType: 5126, count: b.vertOffset, type: 'VEC3' });
        uvAcc = accessors.length;
        accessors.push({ componentType: 5126, count: b.vertOffset, type: 'VEC2' });
        idxAcc = accessors.length;
        accessors.push({ componentType: useUint32 ? 5125 : 5123, count: b.indices.length, type: 'SCALAR' });
        primExt = {
          KHR_draco_mesh_compression: {
            bufferView: dView,
            attributes: { POSITION: dRes.idPos, NORMAL: dRes.idNrm, TEXCOORD_0: dRes.idUv },
          },
        };
      } else {
        const posView = appendBuffer(Buffer.from(posArr.buffer), 34962);
        const normView = appendBuffer(Buffer.from(normArr.buffer), 34962);
        const uvView = appendBuffer(Buffer.from(uvArr.buffer), 34962);
        const idxView = appendBuffer(Buffer.from(rawIdx.buffer), 34963);
        posAcc = accessors.length;
        accessors.push({ bufferView: posView, componentType: 5126, count: b.vertOffset, type: 'VEC3', min: [minX, minY, minZ], max: [maxX, maxY, maxZ] });
        normAcc = accessors.length;
        accessors.push({ bufferView: normView, componentType: 5126, count: b.vertOffset, type: 'VEC3' });
        uvAcc = accessors.length;
        accessors.push({ bufferView: uvView, componentType: 5126, count: b.vertOffset, type: 'VEC2' });
        idxAcc = accessors.length;
        accessors.push({ bufferView: idxView, componentType: useUint32 ? 5125 : 5123, count: b.indices.length, type: 'SCALAR' });
      }

      const matSig = b.isGlass
        ? 'GLASS'
        : `${b.texKey}|${b.acMat.rgb.map((v) => v.toFixed(2)).join(',')}|${b.acMat.trans.toFixed(2)}`;
      let matIndex = matCache.get(matSig);
      if (matIndex === undefined) {
        matIndex = materials.length;
        if (b.isGlass) {
          materials.push({
            name: 'CanopyGlass',
            pbrMetallicRoughness: { baseColorFactor: [0.18, 0.27, 0.34, 0.45], metallicFactor: 0.12, roughnessFactor: 0.25 },
            alphaMode: 'BLEND',
            doubleSided: true,
          });
        } else {
          const hasTex = b.texKey && texNameToIndex.has(b.texKey);
          const col = hasTex
            ? [1, 1, 1, 1]
            : [b.acMat.rgb[0], b.acMat.rgb[1], b.acMat.rgb[2], Math.max(0.15, 1 - b.acMat.trans)];
          materials.push({
            name: b.texKey || b.acMat.name || `mat_${matIndex}`,
            pbrMetallicRoughness: {
              baseColorFactor: col,
              metallicFactor: 0.08,
              roughnessFactor: 0.88,
              ...(hasTex ? { baseColorTexture: { index: texNameToIndex.get(b.texKey) } } : {}),
            },
            ...(b.acMat.trans > 0.05 ? { alphaMode: 'BLEND' } : {}),
            doubleSided: true,
          });
        }
        matCache.set(matSig, matIndex);
      }

      primitives.push({
        attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc },
        indices: idxAcc,
        material: matIndex,
        ...(primExt ? { extensions: primExt } : {}),
      });
    }

    if (primitives.length > 0) {
      meshes.push({ name: grp.name, primitives });
      nodes.push({ name: grp.name, mesh: meshes.length - 1 });
      rootChildren.push(nodes.length - 1);
    }
  }

  const rootNodeIdx = nodes.length;
  nodes.push({ name: 'AirbaseAssetRoot', children: rootChildren });

  const gltfJson = {
    asset: { version: '2.0', generator: 'EyesOnRadar FlightGear Draco Harvester' },
    ...(usedDraco
      ? {
          extensionsUsed: ['KHR_draco_mesh_compression'],
          extensionsRequired: ['KHR_draco_mesh_compression'],
        }
      : {}),
    scene: 0,
    scenes: [{ nodes: [rootNodeIdx] }],
    nodes,
    meshes,
    materials,
    ...(textures.length ? { textures, images, samplers } : {}),
    accessors,
    bufferViews,
    buffers: [{ byteLength: binByteOffset }],
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltfJson), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binPad = (4 - (binByteOffset % 4)) % 4;
  if (binPad > 0) {
    binChunks.push(Buffer.alloc(binPad, 0x00));
    binByteOffset += binPad;
  }
  const binBuf = Buffer.concat(binChunks);
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);
  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4);
  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binBuf.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4);
  return { buf: Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]), usedDraco };
}

// Minimal pure-JS POSIX TAR reader (handles ustar prefix + GNU LongName '././@LongLink')
function parseTar(tarBuf) {
  const files = new Map();
  let offset = 0;
  let longName = null;

  while (offset + 512 <= tarBuf.length) {
    const hdr = tarBuf.subarray(offset, offset + 512);
    if (hdr.every((b) => b === 0)) break;

    const readStr = (s, e) => {
      const slice = hdr.subarray(s, e);
      const nul = slice.indexOf(0);
      return slice.subarray(0, nul >= 0 ? nul : slice.length).toString('utf8').trim();
    };
    const rawName = readStr(0, 100);
    const sizeStr = readStr(124, 136).replace(/[^0-7]/g, '');
    const size = parseInt(sizeStr || '0', 8);
    const typeFlag = String.fromCharCode(hdr[156] || 0);
    const prefix = readStr(345, 500);
    offset += 512;

    const data = tarBuf.subarray(offset, offset + size);
    const padded = Math.ceil(size / 512) * 512;
    offset += padded;

    if (typeFlag === 'L') {
      longName = data.toString('utf8').replace(/\0+$/, '').trim();
      continue;
    }

    let fullName = longName || (prefix ? `${prefix}/${rawName}` : rawName);
    longName = null;
    fullName = fullName.replace(/^\.\//, '');

    if ((typeFlag === '0' || typeFlag === '\0') && size > 0) {
      files.set(fullName, Buffer.from(data));
    }
  }
  return files;
}

async function fetchBuf(url, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'EyesOnRadar/1.0 (MISY2213 Academic WebGL Project)' },
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      if (i < retries) await new Promise((r) => setTimeout(r, 700));
    }
  }
  throw lastErr;
}

function convertImageToPng(buf, rawName, key, maxDim = 256) {
  if (!buf || buf.length < 128) return null;
  const ascii = buf.subarray(0, 16).toString('ascii');
  if (ascii.startsWith('<html') || ascii.startsWith('<!DOC') || ascii.startsWith('<?xml')) {
    return null;
  }
  const ext = path.extname(rawName).toLowerCase();
  const inExt = ext === '.rgb' || ext === '.rgba' || ext === '.sgi' ? '.sgi' : ext || '.png';
  const inPath = path.join(TMP, `${key}_in${inExt}`);
  const outPath = path.join(TMP, `${key}_out.png`);
  fs.writeFileSync(inPath, buf);
  try {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-i',
        inPath,
        '-vf',
        `scale='min(${maxDim},iw)':'min(${maxDim},ih)':flags=area`,
        '-frames:v',
        '1',
        outPath,
      ],
      { stdio: 'ignore' }
    );
    const out = fs.readFileSync(outPath);
    if (out.length < 128 || out[0] !== 0x89 || out[1] !== 0x50) return null;
    return out;
  } catch {
    return null;
  }
}

function convertImageToJpg(buf, rawName, dstPath, maxDim = 512, q = 5) {
  if (!buf || buf.length < 256) return false;
  const ext = path.extname(rawName).toLowerCase() || '.png';
  const inPath = path.join(TMP, `tex_${path.basename(dstPath)}${ext}`);
  fs.writeFileSync(inPath, buf);
  try {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-i',
        inPath,
        '-vf',
        `scale='min(${maxDim},iw)':'min(${maxDim},ih)':flags=lanczos`,
        '-q:v',
        String(q),
        '-frames:v',
        '1',
        dstPath,
      ],
      { stdio: 'ignore' }
    );
    return fs.existsSync(dstPath) && fs.statSync(dstPath).size > 2048;
  } catch {
    return false;
  }
}

function objDiag(o) {
  let mnx = Infinity, mny = Infinity, mnz = Infinity;
  let mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
  for (const [x, y, z] of o.vertices) {
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (y < mny) mny = y; if (y > mxy) mxy = y;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  }
  return Math.hypot(mxx - mnx, mxy - mny, mxz - mnz);
}

function computeGlbBounds(glbBuf) {
  const jsonLen = glbBuf.readUInt32LE(12);
  const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  let verts = 0;
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      const a = gltf.accessors[p.attributes.POSITION];
      if (!a) continue;
      verts += a.count;
      for (let i = 0; i < 3; i += 1) {
        if (a.min && a.min[i] < mn[i]) mn[i] = a.min[i];
        if (a.max && a.max[i] > mx[i]) mx[i] = a.max[i];
      }
    }
  }
  return {
    verts,
    min: mn,
    max: mx,
    size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]],
  };
}

// Clamps untextured albedo so AC3D flat materials never blow out white under HDR bloom
function clampMaterials(acMaterials) {
  return acMaterials.map((m) => {
    const [r, g, b] = m.rgb || [0.5, 0.5, 0.5];
    const maxC = Math.max(r, g, b);
    const scale = maxC > 0.8 ? 0.8 / maxC : 1.0;
    return {
      ...m,
      rgb: [r * scale, g * scale, b * scale],
    };
  });
}

// Detect which cardinal face of an open hangar is missing (open doors) by surface-area centroid vs bbox
function detectOpenSide(objs, mapCoord) {
  let mnx = Infinity, mny = Infinity, mnz = Infinity;
  let mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
  const tris = [];
  for (const o of objs) {
    const pts = o.vertices.map(mapCoord);
    for (const p of pts) {
      if (p[0] < mnx) mnx = p[0]; if (p[0] > mxx) mxx = p[0];
      if (p[1] < mny) mny = p[1]; if (p[1] > mxy) mxy = p[1];
      if (p[2] < mnz) mnz = p[2]; if (p[2] > mxz) mxz = p[2];
    }
    for (const s of o.surfaces) {
      if (s.refs.length < 3) continue;
      const p0 = pts[s.refs[0].vi];
      const p1 = pts[s.refs[1].vi];
      const p2 = pts[s.refs[2].vi];
      if (!p0 || !p1 || !p2) continue;
      const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
      const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
      const area = 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
      const cx = (p0[0] + p1[0] + p2[0]) / 3;
      const cz = (p0[2] + p1[2] + p2[2]) / 3;
      tris.push({ cx, cz, area });
    }
  }
  const dx = mxx - mnx, dz = mxz - mnz;
  const band = { negZ: 0, posZ: 0, negX: 0, posX: 0 };
  for (const t of tris) {
    if (t.cz < mnz + dz * 0.12) band.negZ += t.area;
    if (t.cz > mxz - dz * 0.12) band.posZ += t.area;
    if (t.cx < mnx + dx * 0.12) band.negX += t.area;
    if (t.cx > mxx - dx * 0.12) band.posX += t.area;
  }
  return Object.entries(band).sort((a, b) => a[1] - b[1])[0][0] + ` (areas: ${Object.entries(band).map(([k, v]) => `${k}=${Math.round(v)}`).join(',')})`;
}

function convertImageToAlphaPng(buf, rawName, dstPath, cropTopHalf = false, outW = 512, outH = 256) {
  if (!buf || buf.length < 256) return false;
  const ext = path.extname(rawName).toLowerCase() || '.png';
  const inPath = path.join(TMP, `alpha_${path.basename(dstPath)}${ext}`);
  fs.writeFileSync(inPath, buf);
  try {
    const vf = cropTopHalf
      ? `crop=iw:ih/2:0:0,scale=${outW}:${outH}:flags=area`
      : `scale=${outW}:${outH}:flags=area`;
    execFileSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', inPath, '-vf', vf, '-pix_fmt', 'rgba', '-frames:v', '1', dstPath],
      { stdio: 'ignore' }
    );
    return fs.existsSync(dstPath) && fs.statSync(dstPath).size > 2048;
  } catch {
    return false;
  }
}

const SKIP_OBJ_RE = /(shadow|smoke|lamp_shine|halo|glow|flash|lightcone|glass_reflection|text_label|volume|lightmap|^(green|white)light)/i;

function convertPackageToGlb(files, spec, draco = null) {
  const acEntry = [...files.entries()].find(([name]) =>
    spec.acHint
      ? name.toLowerCase().endsWith(spec.acHint.toLowerCase())
      : name.toLowerCase().endsWith('.ac')
  );
  if (!acEntry) throw new Error('No .ac file found in package');

  const acTxt = acEntry[1].toString('utf8');
  if (!acTxt.includes('AC3D')) throw new Error('Invalid AC3D header');
  const parsed = parseAc3d(acTxt);
  const materials = clampMaterials(parsed.materials);
  const allObjs = flattenObjects(parsed.root).filter(
    (o) => !SKIP_OBJ_RE.test(o.name || '') && (!spec.maxObjDiag || objDiag(o) <= spec.maxObjDiag)
  );
  if (allObjs.length === 0) throw new Error('No polygon geometry parsed');

  // Index available texture files case-insensitively by basename
  const fileByLower = new Map();
  for (const [fn, buf] of files.entries()) {
    fileByLower.set(path.posix.basename(fn).toLowerCase(), { fn, buf });
  }

  const maxTex = spec.maxTex || 256;
  const texBuffers = new Map();
  const texAlias = new Map();
  let ti = 0;
  for (const o of allObjs) {
    if (!o.texture) continue;
    const base = path.posix.basename(o.texture.replace(/\\/g, '/'));
    const lower = base.toLowerCase();
    if (texAlias.has(lower)) continue;
    texAlias.set(lower, '');

    const stem = lower.replace(/\.[^.]+$/, '');
    const match =
      fileByLower.get(lower) ||
      fileByLower.get(`${stem}.png`) ||
      fileByLower.get(`${stem}.rgb`) ||
      fileByLower.get(`${stem}.jpg`);
    if (match && match.buf.length > 512) {
      const png = convertImageToPng(match.buf, match.fn, `${spec.out}_${ti++}`, maxTex);
      if (png) {
        texBuffers.set(lower, png);
        texAlias.set(lower, lower);
      }
    }
  }

  // AC3D in FlightGear uses Y-up right-handed; keep clean Y-up mapping
  const mapCoord = ([x, y, z]) => [x, y, z];
  const resolveTex = (raw) => {
    if (!raw) return '';
    return texAlias.get(raw.toLowerCase()) || '';
  };
  const isGlassObj = (o) => /(glass|window|glazing|vitre|windscreen|windshield)/i.test(o.name || '') && !o.texture;

  const diagThresholds = [0, 0.08, 0.16, 0.3, 0.55, 0.9];
  for (const minDiag of diagThresholds) {
    const filtered = allObjs.filter((o) => minDiag === 0 || objDiag(o) >= minDiag);
    if (filtered.length === 0) continue;

    // Optional texture downscale fallback if package is still too big
    const built = buildMeshPrimitives(filtered, materials, mapCoord, {
      resolveTex,
      isGlassObj,
      centerPivot: false,
    });
    const packed = draco
      ? packDracoGlb(draco, { groups: [{ name: spec.out.replace('.glb', ''), buckets: built.buckets }], texBuffers })
      : {
          buf: packGlb({ groups: [{ name: spec.out.replace('.glb', ''), buckets: built.buckets }], texBuffers }),
          usedDraco: false,
        };
    const glbBuf = packed.buf;

    const maxBytes = spec.maxBytes || MAX_GLB_BYTES;
    if (glbBuf.length >= 256 && glbBuf.readUInt32LE(0) === 0x46546c67 && glbBuf.length <= maxBytes) {
      const bounds = computeGlbBounds(glbBuf);
      if (bounds.verts > 0 && bounds.size.every((s) => Number.isFinite(s) && s >= 0)) {
        const outPath = path.join(OUT_MODELS, spec.out);
        fs.writeFileSync(outPath, glbBuf);
        const openInfo = spec.detectOpen ? ` | open=${detectOpenSide(filtered, mapCoord)}` : '';
        return {
          bytes: glbBuf.length,
          verts: bounds.verts,
          tex: texBuffers.size,
          draco: packed.usedDraco,
          size: bounds.size.map((v) => +v.toFixed(1)),
          prune: minDiag,
          extra: openInfo,
        };
      }
    }
  }
  throw new Error(`Exceeded ${Math.round((spec.maxBytes || MAX_GLB_BYTES) / 1024)} KB budget after pruning`);
}

const SCENERY_JOBS = [
  // Airbase Buildings & Structures
  { id: 904, out: 'fg-open-hangar.glb', maxTex: 512, detectOpen: true },
  { id: 174, out: 'fg-raf-tower.glb', maxTex: 256 },
  { id: 1496, out: 'fg-control-tower.glb', maxTex: 256, fallbackId: 6911 },
  { id: 5, out: 'fg-ctype-hangar.glb', maxTex: 256, detectOpen: true },
  { id: 851, out: 'fg-ammo-bunker.glb', maxTex: 256 },
  { id: 7645, out: 'fg-guardroom.glb', maxTex: 256 },
  { id: 217, out: 'fg-beacon-tower.glb', maxTex: 256, maxBytes: 420 * 1024 },
  { id: 8828, out: 'fg-radar-array.glb', maxTex: 256 },
  { id: 8924, out: 'fg-radar-lirs.glb', maxTex: 256 },
  { id: 3341, out: 'fg-atc-antenna.glb', maxTex: 256 },
  { id: 907, out: 'fg-revetment.glb', maxTex: 256 },
  // Apron Vehicles & Base Props
  { id: 721, out: 'fg-tow-tractor.glb', maxTex: 256 },
  { id: 1144, out: 'fg-gpu-cart.glb', maxTex: 256 },
  { id: 2056, out: 'fg-crashtender.glb', maxTex: 256 },
  { id: 1953, out: 'fg-mil-truck.glb', maxTex: 256, maxBytes: 420 * 1024 },
  { id: 5004, out: 'fg-fuel-tanks.glb', maxTex: 256 },
  { id: 4597, out: 'fg-fuel-depot.glb', maxTex: 256 },
  { id: 2514, out: 'fg-fence.glb', maxTex: 256 },
  // Maritime Warship & Coastal Boat
  { id: 4041, out: 'fg-destroyer-kidd.glb', maxTex: 256, maxBytes: 760 * 1024 },
  { id: 754, out: 'fg-patrol-lcm6.glb', maxTex: 256 },
  // Rear & General Lobby Buildings / Coastal Landmarks
  { id: 2916, out: 'fg-water-tower.glb', maxTex: 256 },
  { id: 2845, out: 'fg-barracks.glb', maxTex: 256, maxBytes: 420 * 1024 },
  { id: 772, out: 'fg-medium-hangar.glb', maxTex: 256 },
  { id: 5059, out: 'fg-hangar-small.glb', maxTex: 256 },
  { id: 3232, out: 'fg-european-barn.glb', maxTex: 256 },
  { id: 8812, out: 'fg-coastal-house1.glb', maxTex: 256 },
  { id: 8813, out: 'fg-coastal-house2.glb', maxTex: 256 },
  { id: 1737, out: 'fg-lighthouse.glb', maxTex: 256, maxObjDiag: 60 },
];

const FGDATA_MODEL_JOBS = [
  {
    out: 'fg-coastal-pier.glb',
    ac: 'Models/Maritime/Misc/pier_50m.ac',
    textures: ['Models/Maritime/Misc/generic_pier.png'],
    maxTex: 256,
  },
  {
    out: 'fg-escort-psc9.glb',
    ac: 'Models/Maritime/Military/PSC9.ac',
    textures: [
      'Models/Maritime/Military/HeloPaint.png',
      'Models/Maritime/Military/flag-US.png',
      'Models/Maritime/Military/y-r-warning-stripes.png',
    ],
    maxTex: 256,
    maxBytes: 520 * 1024,
  },
  {
    out: 'fg-humvee-util.glb',
    ac: 'Models/Military/humvee-pickup-odrab-low-poly.ac',
    textures: ['Models/Military/humvee-pickup-odrab-lowres.png'],
    maxTex: 256,
  },
];

const TEXTURE_JOBS = [
  { out: 'fg_apron_concrete.jpg', src: 'Textures/Runway/pa_tiedown.png', maxDim: 512, q: 5 },
  { out: 'fg_runway_tarmac.jpg', src: 'Textures/Runway/pa_taxiway.png', maxDim: 512, q: 5 },
  { out: 'fg_hero_pad.jpg', src: 'Textures/Runway/pa_tiedown.png', maxDim: 512, q: 5 },
  { out: 'fg_concrete_slab.jpg', src: 'Textures/Runway/pc_tiedown.png', maxDim: 512, q: 5 },
  { out: 'fg_airfield_grass.jpg', src: 'Textures/Terrain/airport-grass-summer.png', maxDim: 256, q: 6 },
  { out: 'fg_cliff_rock.jpg', src: 'Textures/Terrain/california-rock.png', maxDim: 256, q: 6 },
  { out: 'fg_trees_conifer.png', src: 'Textures/Trees/coniferous.png', kind: 'alpha', cropTopHalf: true, outW: 512, outH: 256 },
  { out: 'fg_trees_mixed.png', src: 'Textures/Trees/mixed.png', kind: 'alpha', cropTopHalf: true, outW: 512, outH: 256 },
];

const AUDIO_JOBS = [
  {
    out: 'sea_waves.mp3',
    candidates: ['Sounds/wave.wav'],
    args: ['-t', '8', '-ac', '1', '-ar', '22050', '-b:a', '64k', '-af', 'afade=t=in:st=0:d=0.4,afade=t=out:st=7.5:d=0.5'],
  },
  {
    out: 'flyby_formation.mp3',
    candidates: ['Sounds/prop.wav', 'Sounds/engine-prop.wav', 'Sounds/exhaust_loop.wav'],
    args: [
      '-t', '4.5', '-ac', '1', '-ar', '22050', '-b:a', '64k',
      '-af', 'lowpass=f=1200,afade=t=in:st=0:d=1.6,afade=t=out:st=2.8:d=1.7',
    ],
  },
];

const ONLY_NEW = process.argv.includes('--only-new');

async function runSceneryJobs(draco) {
  console.log('\n--- 1. SCENEMODELS PACKAGES (.tar.gz -> Draco .glb) ---');
  const results = [];
  for (const job of SCENERY_JOBS) {
    const outPath = path.join(OUT_MODELS, job.out);
    if (ONLY_NEW && fs.existsSync(outPath)) {
      const sz = fs.statSync(outPath).size;
      results.push({ ...job, bytes: sz, skipped: true });
      continue;
    }
    const ids = job.fallbackId ? [job.id, job.fallbackId] : [job.id];
    let ok = false;
    for (const id of ids) {
      try {
        const gzBuf = await fetchBuf(`${SCENERY_API}${id}/package`);
        const tarBuf = zlib.gunzipSync(gzBuf);
        const files = parseTar(tarBuf);
        const r = convertPackageToGlb(files, job, draco);
        console.log(
          `OK   ${job.out.padEnd(24)} #${String(id).padEnd(4)} ${(r.bytes / 1024).toFixed(0).padStart(3)} KB | ${r.draco ? 'DRACO' : 'RAW  '} | verts ${String(r.verts).padStart(5)} | tex ${r.tex} | size ${r.size.join('x')} | p=${r.prune}${r.extra}`
        );
        results.push({ ...job, id, ...r });
        ok = true;
        break;
      } catch (err) {
        console.warn(`TRY  ${job.out.padEnd(24)} #${id}: ${err.message}`);
      }
    }
    if (!ok) console.warn(`SKIP ${job.out.padEnd(24)} (all IDs failed)`);
  }
  return results;
}

async function runFgDataModelJobs(draco) {
  console.log('\n--- 2. FGDATA MODELS (.ac -> Draco .glb) ---');
  const results = [];
  for (const job of FGDATA_MODEL_JOBS) {
    try {
      const files = new Map();
      const acBuf = await fetchBuf(`${FGDATA_RAW}${job.ac}`);
      files.set(path.posix.basename(job.ac), acBuf);
      const texSet = new Set(job.textures || []);
      const baseDir = path.posix.dirname(job.ac);
      const acTxt = acBuf.toString('utf8');
      for (const m of acTxt.matchAll(/^texture\s+"([^"]+)"/gm)) {
        const rel = m[1].replace(/\\/g, '/');
        if (rel && !rel.startsWith('/')) texSet.add(`${baseDir}/${path.posix.basename(rel)}`);
      }
      for (const tex of texSet) {
        try {
          const tb = await fetchBuf(`${FGDATA_RAW}${tex}`);
          files.set(path.posix.basename(tex), tb);
        } catch {
          // optional
        }
      }
      const r = convertPackageToGlb(files, job, draco);
      console.log(
        `OK   ${job.out.padEnd(24)} FGData ${(r.bytes / 1024).toFixed(0).padStart(3)} KB | ${r.draco ? 'DRACO' : 'RAW  '} | verts ${String(r.verts).padStart(5)} | tex ${r.tex} | size ${r.size.join('x')}`
      );
      results.push({ ...job, ...r });
    } catch (err) {
      console.warn(`SKIP ${job.out.padEnd(24)}: ${err.message}`);
    }
  }
  return results;
}

async function runTextureJobs() {
  console.log('\n--- 3. FGDATA TEXTURES (-> public/textures/lobby/) ---');
  const results = [];
  for (const job of TEXTURE_JOBS) {
    try {
      const buf = await fetchBuf(`${FGDATA_RAW}${job.src}`);
      const dst = path.join(OUT_TEXTURES, job.out);
      const ok = job.kind === 'alpha'
        ? convertImageToAlphaPng(buf, job.src, dst, job.cropTopHalf, job.outW, job.outH)
        : convertImageToJpg(buf, job.src, dst, job.maxDim, job.q);
      if (ok) {
        const kb = (fs.statSync(dst).size / 1024).toFixed(1);
        console.log(`OK   ${job.out.padEnd(24)} <- ${job.src} (${kb} KB)`);
        results.push(job);
      } else {
        console.warn(`SKIP ${job.out}: conversion failed`);
      }
    } catch (err) {
      console.warn(`SKIP ${job.out}: ${err.message}`);
    }
  }
  return results;
}

async function runAudioJobs() {
  console.log('\n--- 4. FGDATA AUDIO (-> public/audio/) ---');
  const results = [];
  for (const job of AUDIO_JOBS) {
    let ok = false;
    for (const rel of job.candidates) {
      try {
        const buf = await fetchBuf(`${FGDATA_RAW}${rel}`);
        if (buf.length < 10240 || buf.subarray(0, 4).toString('ascii') !== 'RIFF') continue;
        const raw = path.join(TMP, `${job.out}.wav`);
        const dst = path.join(OUT_AUDIO, job.out);
        fs.writeFileSync(raw, buf);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, ...job.args, dst], { stdio: 'ignore' });
        const sz = fs.statSync(dst).size;
        if (sz > 4096) {
          console.log(`OK   ${job.out.padEnd(24)} <- ${rel} (${(sz / 1024).toFixed(1)} KB)`);
          results.push({ ...job, src: rel, bytes: sz });
          ok = true;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!ok) console.warn(`SKIP ${job.out}`);
  }
  return results;
}

async function main() {
  try {
    const draco = await getDracoEncoder();
    const sc = await runSceneryJobs(draco);
    if (ONLY_NEW) {
      const fresh = sc.filter((x) => !x.skipped);
      console.log(`\n=== ONLY-NEW SUMMARY: ${fresh.length} harvested (${(fresh.reduce((s, x) => s + x.bytes, 0) / 1024).toFixed(0)} KB) ===`);
      return;
    }
    const fm = await runFgDataModelJobs(draco);
    const tx = await runTextureJobs();
    const au = await runAudioJobs();
    const totalGlbKb = [...sc, ...fm].reduce((s, x) => s + x.bytes, 0) / 1024;
    console.log('\n=== FLIGHTGEAR LOBBY HARVEST SUMMARY ===');
    console.log(`Scenemodels: ${sc.length}/${SCENERY_JOBS.length}, FGData Models: ${fm.length}/${FGDATA_MODEL_JOBS.length}, Total GLB: ${totalGlbKb.toFixed(0)} KB`);
    console.log(`Textures: ${tx.length}/${TEXTURE_JOBS.length}, Audio: ${au.length}/${AUDIO_JOBS.length}`);
  } finally {
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.rmSync(path.join(ROOT, '.tmp_fgaddon'), { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
