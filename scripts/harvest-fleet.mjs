// Automated 1935-1946 WWII Aircraft Fleet, 3D Cockpits & Audio Harvester (FlightGear FGAddon, GNU GPL v2+)
// Pulls ONLY from https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/
// Produces:
//   - public/models/<slug>.glb (Draco-compressed exterior models, nose strictly along -Z)
//   - public/models/cockpits/<slug>-cockpit.glb (separate Draco-compressed 3D cockpits aligned to exterior pivot)
//   - public/audio/*.mp3 (compact mono shared WW2 engine/weapon audio banks)
//   - src/data/fleetManifest.json (verified metadata, wingspans, stats, cockpit eye offsets, audio profiles)

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import {
  parseAc3d,
  flattenObjects,
  buildMeshPrimitives,
} from './harvest-fgaddon.mjs';

const FG = 'https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/';
const ROOT = process.cwd();
const OUT_MODELS = path.join(ROOT, 'public', 'models');
const OUT_COCKPITS = path.join(OUT_MODELS, 'cockpits');
const OUT_AUDIO = path.join(ROOT, 'public', 'audio');
const OUT_DATA = path.join(ROOT, 'src', 'data');
const MANIFEST_PATH = path.join(OUT_DATA, 'fleetManifest.json');
const TMP = path.join(ROOT, '.tmp_fleet');

const MAX_EXTERIOR_BYTES = 2.4 * 1024 * 1024;
const MAX_COCKPIT_BYTES = 1.1 * 1024 * 1024;
const MIN_EXTERIOR_TRIS = 120;
const MIN_COCKPIT_TRIS = 40;
const CONCURRENCY = 4;

fs.mkdirSync(OUT_MODELS, { recursive: true });
fs.mkdirSync(OUT_COCKPITS, { recursive: true });
fs.mkdirSync(OUT_AUDIO, { recursive: true });
fs.mkdirSync(OUT_DATA, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

// Regexes for clean mesh sorting
const INTERIOR_SKIP_EXT_RE =
  /(cockpit|pilot|panel|instrument|needle|gauge|seat|stick|pedal|switch|knob|lever|screw|placard|throttle|trim|compass|magneto|primer|gunsight|reflector|rgs|harness|oxygen|dial|bezel|hotspot|shadow|propdisc|propdisk|pdisk|blur|disc\b|disk\b|vol|flamme|flame|smoke|exhaust.?glow|light.?cone)/i;
const PROP_RE = /(prop|helice|blade|spinner|pale|airscrew)/i;
const PROP_SKIP_RE = /(propdisc|propdisk|pdisk|blur|disc\b|disk\b|cone.?blur|flamme|shadow)/i;
const GEAR_RE = /(wheel|gear|strut|tyre|tire|oleo|roue|uc[-_ ]|leg|tailwheel|train|amortic|jamb|fourche|skid|béquille)/i;
const GLASS_RE = /(canopy|glass|windscreen|windshield|hood|vitre|verre|transparent|dome|turret.?glass|nose.?glass)/i;
const TAIL_RE = /(rudder|vstab|fin|derive|tail|empennage|gouv|stabiliz|profondeur|depth|elevator)/i;
const PILOT_SKIP_COCKPIT_RE = /(pilot|head|helmet|body|pilote|tete|casque|copilote|gunner|crew|member|shadow|hotspot|light.?cone|propdisc|pdisk)/i;
const OPAQUE_GLASS_COCKPIT_RE = /(hdrintvitre|hdrvitre|vitre|glass|windscreen|windshield|verre|canopy.?glass)/i;

// --- Draco Encoder (WASM from local Three.js package) ---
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

// Preserves node.translation (CRITICAL for spinning multi-engine propeller pivots!)
function packDracoGlb(draco, { groups, texAssets, rootName = 'AircraftRoot' }) {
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
      if (!b.isGlass && b.texKey && texAssets.has(b.texKey)) usedTexKeys.add(b.texKey);
    }
  }

  const images = [];
  const textures = [];
  const texNameToIndex = new Map();
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  for (const texName of usedTexKeys) {
    const asset = texAssets.get(texName);
    const viewIdx = appendBuffer(asset.buf, undefined);
    const imgIdx = images.length;
    images.push({ bufferView: viewIdx, mimeType: asset.mime || 'image/png' });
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
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      if (!Number.isFinite(minX)) continue;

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
            pbrMetallicRoughness: { baseColorFactor: [0.18, 0.27, 0.34, 0.36], metallicFactor: 0.14, roughnessFactor: 0.22 },
            alphaMode: 'BLEND',
            doubleSided: true,
          });
        } else {
          const hasTex = b.texKey && texNameToIndex.has(b.texKey);
          const col = hasTex
            ? [1, 1, 1, 1]
            : [b.acMat.rgb[0], b.acMat.rgb[1], b.acMat.rgb[2], Math.max(0.18, 1 - b.acMat.trans)];
          materials.push({
            name: b.texKey || b.acMat.name || `mat_${matIndex}`,
            pbrMetallicRoughness: {
              baseColorFactor: col,
              metallicFactor: 0.12,
              roughnessFactor: 0.78,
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
      const nodeDef = { name: grp.name, mesh: meshes.length - 1 };
      if (grp.translation && (grp.translation[0] || grp.translation[1] || grp.translation[2])) {
        nodeDef.translation = grp.translation;
      }
      nodes.push(nodeDef);
      rootChildren.push(nodes.length - 1);
    }
  }

  const rootNodeIdx = nodes.length;
  nodes.push({ name: rootName, children: rootChildren });

  const gltfJson = {
    asset: { version: '2.0', generator: 'EyesOnRadar FGAddon Fleet Harvester' },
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

// --- Network & Directory Helpers (with short retry) ---
const dirCache = new Map();
async function fetchBufRetry(relPath, retries = 2) {
  const url = relPath.startsWith('http') ? relPath : `${FG}${relPath}`;
  let lastErr;
  for (let i = 0; i <= retries; i += 1) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 16000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      if (String(err.message).includes('404')) break;
    }
  }
  throw lastErr || new Error('fetch failed');
}

async function listDir(relPath) {
  const key = relPath.endsWith('/') ? relPath : `${relPath}/`;
  if (dirCache.has(key)) return dirCache.get(key);
  try {
    const buf = await fetchBufRetry(key, 1);
    const html = buf.toString('utf8');
    const items = [...html.matchAll(/href="([^"]+)"/g)]
      .map((m) => m[1])
      .filter((x) => !x.startsWith('..') && !x.startsWith('http') && !x.startsWith('/'));
    dirCache.set(key, items);
    return items;
  } catch {
    dirCache.set(key, []);
    return [];
  }
}

async function fetchTextSafe(relPath) {
  try {
    const buf = await fetchBufRetry(relPath, 1);
    const txt = buf.toString('utf8');
    if (txt.trimStart().startsWith('<html') || txt.trimStart().startsWith('<!DOCTYPE')) return '';
    return txt;
  } catch {
    return '';
  }
}

// --- Texture Converter (PNG/SGI/JPG -> compact 256px/512px PNG or JPEG) ---
let tmpSeq = 0;
function convertTexture(buf, rawName, maxDim = 256, forceJpgIfBig = true) {
  const id = `t_${++tmpSeq}`;
  const ext = path.extname(rawName).toLowerCase();
  const inExt = ext === '.rgb' || ext === '.rgba' || ext === '.sgi' ? '.sgi' : ext || '.png';
  const inPath = path.join(TMP, `${id}_in${inExt}`);
  const pngPath = path.join(TMP, `${id}_out.png`);
  const jpgPath = path.join(TMP, `${id}_out.jpg`);
  fs.writeFileSync(inPath, buf);
  try {
    execFileSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', inPath, '-vf', `scale='min(${maxDim},iw)':'min(${maxDim},ih)':flags=area`, '-frames:v', '1', pngPath],
      { stdio: 'ignore', timeout: 12000 }
    );
    const png = fs.readFileSync(pngPath);
    if (png.length < 100 || png[0] !== 0x89) return null;

    if (forceJpgIfBig && png.length > 90000) {
      // Check alpha usage via ffprobe pix_fmt; keep PNG if RGBA/pal8/ya8
      let hasAlpha = false;
      try {
        const fmt = execFileSync(
          'ffprobe',
          ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt', '-of', 'default=noprint_wrappers=1:nokey=1', pngPath],
          { encoding: 'utf8', timeout: 6000 }
        ).trim();
        hasAlpha = /rgba|bgra|argb|abgr|ya8|ya16|pal8/i.test(fmt);
      } catch {
        hasAlpha = false;
      }
      if (!hasAlpha) {
        execFileSync(
          'ffmpeg',
          ['-y', '-loglevel', 'error', '-i', pngPath, '-q:v', '4', jpgPath],
          { stdio: 'ignore', timeout: 8000 }
        );
        if (fs.existsSync(jpgPath)) {
          const jpg = fs.readFileSync(jpgPath);
          if (jpg.length > 512 && jpg.length < png.length * 0.85) {
            return { buf: jpg, mime: 'image/jpeg' };
          }
        }
      }
    }
    return { buf: png, mime: 'image/png' };
  } catch {
    return null;
  } finally {
    try { fs.rmSync(inPath, { force: true }); } catch {}
    try { fs.rmSync(pngPath, { force: true }); } catch {}
    try { fs.rmSync(jpgPath, { force: true }); } catch {}
  }
}

async function fetchTextureAsset(baseDir, texPath, { maxDim = 256, fallbackDirs = [] } = {}) {
  const clean = texPath.replace(/\\/g, '/').replace(/^\.\//, '');
  const baseName = path.posix.basename(clean);
  const stem = clean.replace(/\.[^.]+$/, '');
  const baseStem = baseName.replace(/\.[^.]+$/, '');
  const candidates = [];
  const dirs = [baseDir, ...fallbackDirs];
  for (const d of dirs) {
    const dir = d.replace(/\/+$/, '');
    if (d === baseDir) {
      candidates.push(`${dir}/${clean}`, `${dir}/${stem}.png`, `${dir}/${stem}.jpg`, `${dir}/${stem}.rgb`);
    }
    candidates.push(`${dir}/${baseName}`, `${dir}/${baseStem}.png`, `${dir}/${baseStem}.jpg`, `${dir}/${baseStem}.rgb`);
  }
  const seen = new Set();
  for (const c of candidates) {
    if (seen.has(c)) continue;
    seen.add(c);
    try {
      const buf = await fetchBufRetry(c, 0);
      if (buf.length < 100) continue;
      const head = buf.subarray(0, 16).toString('ascii');
      if (head.includes('<htm') || head.includes('<!DO')) continue;
      const conv = convertTexture(buf, c, maxDim, true);
      if (conv) return conv;
    } catch {
      // try next candidate
    }
  }
  return null;
}

// --- Geometry Math & Clustering ---
function objDiag(o) {
  let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
  for (const [x, y, z] of o.vertices) {
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (y < mny) mny = y; if (y > mxy) mxy = y;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  }
  return Math.hypot(mxx - mnx, mxy - mny, mxz - mnz);
}

function objCentroid(o) {
  let sx = 0, sy = 0, sz = 0;
  for (const [x, y, z] of o.vertices) { sx += x; sy += y; sz += z; }
  const n = o.vertices.length || 1;
  return [sx / n, sy / n, sz / n];
}

function countTris(objs) {
  let total = 0;
  for (const o of objs) {
    for (const s of o.surfaces) total += Math.max(0, s.refs.length - 2);
  }
  return total;
}

function isValidCoord(v) {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    Number.isFinite(v[0]) &&
    Number.isFinite(v[1]) &&
    Number.isFinite(v[2]) &&
    Math.abs(v[0]) <= 120 &&
    Math.abs(v[1]) <= 120 &&
    Math.abs(v[2]) <= 120
  );
}

// Drop surfaces referencing corrupt/outlier vertices (>120m or NaN, e.g. P-51D wingFillet glitch)
function sanitizeOutlierVertices(objs) {
  let dropped = 0;
  for (const o of objs) {
    const valid = o.vertices.map((v) => isValidCoord(v));
    if (valid.every(Boolean)) continue;
    const before = o.surfaces.length;
    o.surfaces = o.surfaces.filter((s) => s.refs.every((r) => valid[r.vi]));
    dropped += before - o.surfaces.length;
    for (let i = 0; i < o.vertices.length; i += 1) {
      if (!valid[i]) o.vertices[i] = [0, 0, 0];
    }
  }
  return objs.filter((o) => o.surfaces.length > 0);
}

function computeMappedBounds(objs, mapCoord) {
  let minX = 1e9, minY = 1e9, minZ = 1e9;
  let maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  for (const o of objs) {
    for (const v of o.vertices) {
      if (!isValidCoord(v)) continue;
      const [x, y, z] = mapCoord(v);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
  }
  return {
    minX, minY, minZ, maxX, maxY, maxZ,
    span: Number.isFinite(maxX) ? maxX - minX : 0,
    height: Number.isFinite(maxY) ? maxY - minY : 0,
    length: Number.isFinite(maxZ) ? maxZ - minZ : 0,
  };
}

function detectMapCoord(all, noseDirOverride = null) {
  if (noseDirOverride === -1) return { mapCoord: ([x, y, z]) => [-z, y, x], noseIsNegX: true };
  if (noseDirOverride === 1) return { mapCoord: ([x, y, z]) => [z, y, -x], noseIsNegX: false };

  let minX = 1e9, maxX = -1e9;
  let tailSum = 0, tailN = 0;
  let propSum = 0, propN = 0;
  for (const o of all) {
    let cx = 0;
    for (const [x] of o.vertices) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      cx += x;
    }
    cx /= o.vertices.length || 1;
    const nm = o.name || '';
    if (TAIL_RE.test(nm)) { tailSum += cx; tailN += 1; }
    if (PROP_RE.test(nm) && !PROP_SKIP_RE.test(nm)) { propSum += cx; propN += 1; }
  }
  const mid = (minX + maxX) * 0.5;
  let noseIsNegX = true;
  if (tailN > 0) {
    noseIsNegX = (tailSum / tailN) > mid;
  } else if (propN > 0) {
    noseIsNegX = (propSum / propN) < mid;
  }
  return {
    noseIsNegX,
    mapCoord: noseIsNegX ? ([x, y, z]) => [-z, y, x] : ([x, y, z]) => [z, y, -x],
  };
}

// Separate spatial clusters for single-, twin-, and 4-engine propellers
function clusterPropellers(propObjs, mapCoord) {
  if (!propObjs.length) return [];
  const clusters = [];
  for (const o of propObjs) {
    const c = mapCoord(objCentroid(o));
    let matched = null;
    for (const cl of clusters) {
      if (Math.abs(c[0] - cl.cx) < 0.85 && Math.abs(c[2] - cl.cz) < 1.35) {
        matched = cl;
        break;
      }
    }
    if (matched) {
      matched.objs.push(o);
      const n = matched.objs.length;
      matched.cx = (matched.cx * (n - 1) + c[0]) / n;
      matched.cy = (matched.cy * (n - 1) + c[1]) / n;
      matched.cz = (matched.cz * (n - 1) + c[2]) / n;
    } else {
      clusters.push({ cx: c[0], cy: c[1], cz: c[2], objs: [o] });
    }
  }
  // Keep largest/most relevant clusters (up to 6 for BV-238!)
  clusters.sort((a, b) => a.cz - b.cz || a.cx - b.cx);
  return clusters.slice(0, 6);
}

// Shift AC3D object vertices by FlightGear XML <offsets> (dx_ac = x-m, dy_ac = z-m, dz_ac = -y-m)
function offsetAcObjects(objs, ox = 0, oy = 0, oz = 0, extraRollDeg = 0, extraPitchDeg = 0, extraHeadingDeg = 0) {
  if (!ox && !oy && !oz && !extraRollDeg && !extraPitchDeg && !extraHeadingDeg) return objs;
  const rx = (extraRollDeg * Math.PI) / 180;
  const ry = (-extraPitchDeg * Math.PI) / 180;
  const rz = (-extraHeadingDeg * Math.PI) / 180;
  const crx = Math.cos(rx), srx = Math.sin(rx);
  const cry = Math.cos(ry), sry = Math.sin(ry);
  const crz = Math.cos(rz), srz = Math.sin(rz);
  for (const o of objs) {
    o.vertices = o.vertices.map(([vx, vy, vz]) => {
      let x = vx, y = vy, z = vz;
      if (rx) { const ny = y * crx - z * srx; const nz = y * srx + z * crx; y = ny; z = nz; }
      if (ry) { const nx = x * cry + z * sry; const nz = -x * sry + z * cry; x = nx; z = nz; }
      if (rz) { const nx = x * crz - y * srz; const ny = x * srz + y * crz; x = nx; y = ny; }
      return [x + ox, y + oy, z + oz];
    });
  }
  return objs;
}

function parseXmlNum(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>\\s*([-+]?[\\d.eE+-]+)\\s*</${tag}>`, 'i'));
  return m ? Number(m[1]) : 0;
}

function parseXmlModels(xmlText) {
  const out = [];
  if (!xmlText) return out;
  const matches = xmlText.matchAll(/<model\b[^>]*>([\s\S]*?)<\/model>/gi);
  for (const m of matches) {
    const body = m[1];
    const pMatch = body.match(/<path[^>]*>([^<]+)<\/path>/i);
    if (!pMatch) continue;
    const modelPath = pMatch[1].trim().replace(/\\/g, '/');
    const offMatch = body.match(/<offsets>([\s\S]*?)<\/offsets>/i);
    const off = offMatch ? offMatch[1] : '';
    const xm = parseXmlNum(off, 'x-m');
    const ym = parseXmlNum(off, 'y-m');
    const zm = parseXmlNum(off, 'z-m');
    const roll = parseXmlNum(off, 'roll-deg');
    const pitch = parseXmlNum(off, 'pitch-deg');
    const hdg = parseXmlNum(off, 'heading-deg');
    out.push({ modelPath, xm, ym, zm, roll, pitch, hdg });
  }
  return out;
}

// --- XML Metadata & Cockpit Eye Extractor ---
async function extractAircraftXmlMeta(dirName, setFileHint = null) {
  const meta = {
    cockpitEyeRaw: null,
    xmlCruiseKmh: null,
    xmlMassKg: null,
    xmlCrew: null,
    xmlDescription: null,
    xmlAuthor: null,
  };
  const rootFiles = await listDir(`${dirName}/`);
  const setFile = setFileHint || rootFiles.find((f) => f.endsWith('-set.xml'));
  let combined = '';
  if (setFile) {
    const s = await fetchTextSafe(`${dirName}/${setFile}`);
    combined += `\n${s}`;
    const incMatches = [...s.matchAll(/include="([^"]+\.xml)"/gi)].slice(0, 6);
    for (const im of incMatches) {
      const incPath = im[1].replace(/^\//, '').replace(/^Aircraft\/[^/]+\//, '');
      if (/view|base|yasim|fdm/i.test(incPath)) {
        combined += `\n${await fetchTextSafe(`${dirName}/${incPath}`)}`;
      }
    }
  }
  const viewsXml = await fetchTextSafe(`${dirName}/Systems/views.xml`);
  if (viewsXml) combined += `\n${viewsXml}`;

  // Extract cockpit view n="0" (FlightGear: x-offset-m Right, y-offset-m Up, z-offset-m Back)
  const v0 = combined.match(/<view\s+[^>]*n="0"[^>]*>([\s\S]*?)<\/view>/i) ||
             combined.match(/<view\s+n="0"[^>]*>([\s\S]*?)<\/view>/i);
  if (v0) {
    const cfg = v0[1];
    const rx = parseXmlNum(cfg, 'x-offset-m');
    const ry = parseXmlNum(cfg, 'y-offset-m');
    const rz = parseXmlNum(cfg, 'z-offset-m');
    if (Number.isFinite(rx) && Number.isFinite(ry) && Number.isFinite(rz) && (Math.abs(ry) > 0.05 || Math.abs(rz) > 0.05)) {
      meta.cockpitEyeRaw = [rx, ry, rz];
    }
  }

  // Extract description/author
  const descM = combined.match(/<description[^>]*>([^<]{4,100})<\/description>/i);
  if (descM) meta.xmlDescription = descM[1].trim();
  const authM = combined.match(/<author[^>]*>([^<]{3,120})<\/author>/i);
  if (authM) meta.xmlAuthor = authM[1].trim();

  // Check YASim file for mass & cruise speed
  const sysFiles = await listDir(`${dirName}/Systems/`);
  const yasimName = sysFiles.find((f) => /yasim\.xml$/i.test(f)) || rootFiles.find((f) => /yasim\.xml$/i.test(f));
  if (yasimName) {
    const yXml = await fetchTextSafe(sysFiles.includes(yasimName) ? `${dirName}/Systems/${yasimName}` : `${dirName}/${yasimName}`);
    const massM = yXml.match(/<airplane[^>]*\bmass="([\d.]+)"/i);
    if (massM) meta.xmlMassKg = Math.round(Number(massM[1]) * 0.453592);
    const cruiseM = yXml.match(/<cruise[^>]*\bspeed="([\d.]+)"/i);
    if (cruiseM) meta.xmlCruiseKmh = Math.round(Number(cruiseM[1]) * 1.852);
  }
  return meta;
}

// --- Convert Single Exterior Aircraft ---
async function convertExterior(draco, spec, meta) {
  const outPath = path.join(OUT_MODELS, `${spec.slug}.glb`);
  const acDir = path.posix.dirname(spec.acPath);
  const acBuf = await fetchBufRetry(spec.acPath, 2);
  const acTxt = acBuf.toString('utf8');
  if (!acTxt.startsWith('AC3D')) throw new Error('not AC3D');
  const parsed = parseAc3d(acTxt);
  let all = flattenObjects(parsed.root).filter((o) => !INTERIOR_SKIP_EXT_RE.test(o.name || ''));

  // Optional extra AC3D parts (e.g. separate wings / prop.ac)
  for (const extra of spec.extraBody || []) {
    try {
      const exBuf = await fetchBufRetry(`${acDir}/${extra}`, 1);
      const exTxt = exBuf.toString('utf8');
      if (exTxt.startsWith('AC3D')) {
        const ep = parseAc3d(exTxt);
        all.push(...flattenObjects(ep.root).filter((o) => !INTERIOR_SKIP_EXT_RE.test(o.name || '')));
      }
    } catch {}
  }

  all = sanitizeOutlierVertices(all);
  const rawTris = countTris(all);
  if (rawTris < MIN_EXTERIOR_TRIS) throw new Error(`too few triangles (${rawTris})`);

  const { mapCoord } = detectMapCoord(all, spec.noseDir ?? null);
  const bounds = computeMappedBounds(all, mapCoord);
  if (!Number.isFinite(bounds.span) || bounds.span < 2 || bounds.length < 2) {
    throw new Error(`invalid bounds span=${bounds.span.toFixed(1)} len=${bounds.length.toFixed(1)}`);
  }

  // Texture resolution: pick main directory + Liveries/Textures + optional extraTexDirs fallback
  const fallbackDirs = [
    ...(spec.extraTexDirs || []),
    `${acDir}/Textures`,
    `${acDir}/Liveries`,
    `${spec.dir}/Models/Textures`,
  ];
  const texNames = [...new Set(all.map((o) => o.texture).filter(Boolean))];
  const texMaxDim = spec.roleClass === 'bomber' || spec.roleClass === 'patrol' ? 384 : 256;
  const texAssets = new Map();
  let referencedFaces = 0;
  let texturedFaces = 0;

  for (const t of texNames) {
    const key = path.posix.basename(t.replace(/\\/g, '/'));
    if (texAssets.has(key)) continue;
    const asset = await fetchTextureAsset(acDir, t, { maxDim: texMaxDim, fallbackDirs });
    if (asset) texAssets.set(key, asset);
  }

  // Quality gate: verify textured face coverage when model references textures
  for (const o of all) {
    if (!o.texture) continue;
    const k = path.posix.basename(o.texture.replace(/\\/g, '/'));
    const fCount = o.surfaces.length;
    referencedFaces += fCount;
    if (texAssets.has(k)) texturedFaces += fCount;
  }
  const texCoverage = referencedFaces > 0 ? texturedFaces / referencedFaces : 1.0;
  if (referencedFaces > 40 && texCoverage < 0.55) {
    throw new Error(`low texture coverage ${(texCoverage * 100).toFixed(0)}% (${texAssets.size}/${texNames.length} tex)`);
  }

  const resolveTex = (raw) => (raw && texAssets.has(raw) ? raw : '');
  const isGlassObj = (o) => GLASS_RE.test(o.name || '') && !o.texture;

  // Progressive pruning to guarantee lean Draco GLB budget
  const pruneSteps = [0, 0.04, 0.08, 0.14, 0.22, 0.35];
  for (const minDiag of pruneSteps) {
    const objs = all.filter((o) => minDiag === 0 || objDiag(o) >= minDiag);
    const propObjs = objs.filter((o) => PROP_RE.test(o.name || '') && !PROP_SKIP_RE.test(o.name || ''));
    const propSet = new Set(propObjs);
    const gearObjs = objs.filter((o) => !propSet.has(o) && GEAR_RE.test(o.name || ''));
    const gearSet = new Set(gearObjs);
    const bodyObjs = objs.filter((o) => !propSet.has(o) && !gearSet.has(o));

    const opts = { resolveTex, isGlassObj };
    const groups = [{ name: 'airframe', ...buildMeshPrimitives(bodyObjs, parsed.materials, mapCoord, { ...opts, centerPivot: false }) }];
    if (gearObjs.length) {
      groups.push({ name: 'gear', ...buildMeshPrimitives(gearObjs, parsed.materials, mapCoord, { ...opts, centerPivot: false }) });
    }
    const propClusters = clusterPropellers(propObjs, mapCoord);
    for (let i = 0; i < propClusters.length; i += 1) {
      const pb = buildMeshPrimitives(propClusters[i].objs, parsed.materials, mapCoord, { ...opts, centerPivot: true });
      groups.push({
        name: i === 0 ? 'propeller' : `propeller_${i}`,
        buckets: pb.buckets,
        translation: pb.pivotTranslation,
      });
    }

    const { buf, usedDraco } = packDracoGlb(draco, { groups, texAssets, rootName: 'AircraftRoot' });
    if (buf.length > 20480 && buf.length <= MAX_EXTERIOR_BYTES) {
      fs.writeFileSync(outPath, buf);
      return {
        bytes: buf.length,
        usedDraco,
        tris: countTris(objs),
        texCount: texAssets.size,
        texCoverage: Number(texCoverage.toFixed(2)),
        propCount: propClusters.length,
        hasGear: gearObjs.length > 0,
        spanM: Number(bounds.span.toFixed(2)),
        lengthM: Number(bounds.length.toFixed(2)),
        heightM: Number(bounds.height.toFixed(2)),
        prune: minDiag,
        mapCoord,
      };
    }
  }
  throw new Error('exceeds exterior Draco budget after pruning');
}

// --- Convert Separate 3D Cockpit GLB (aligned to exterior pivot, NO recentering!) ---
async function convertCockpit(draco, spec, mapCoord, forceExteriorAcMap = null) {
  const outPath = path.join(OUT_COCKPITS, `${spec.slug}-cockpit.glb`);
  const candidates = [
    `${spec.dir}/Models/Interior/interior.ac`,
    `${spec.dir}/Models/cockpit.ac`,
    `${spec.dir}/Models/FBcockpit.ac`,
    `${spec.dir}/Models/interiour.ac`,
    `${spec.dir}/Models/Interior/cockpit.ac`,
  ];

  let cockpitAcPath = null;
  let cockpitAcTxt = '';
  for (const c of candidates) {
    try {
      const buf = await fetchBufRetry(c, 0);
      const t = buf.toString('utf8');
      if (t.startsWith('AC3D')) {
        cockpitAcPath = c;
        cockpitAcTxt = t;
        break;
      }
    } catch {}
  }
  if (!cockpitAcPath) return null;

  const cockpitDir = path.posix.dirname(cockpitAcPath);
  const parsed = parseAc3d(cockpitAcTxt);
  let all = flattenObjects(parsed.root).filter((o) => {
    const nm = o.name || '';
    if (PILOT_SKIP_COCKPIT_RE.test(nm)) return false;
    return true;
  });

  // Track materials + texture origins per object so sub-panels keep their own dirs & materials
  const matList = [...parsed.materials];
  const texAssets = new Map();
  const objDirMap = new Map();
  for (const o of all) objDirMap.set(o, cockpitDir);

  // Pull Panel/all-panels.xml if Interior/interior.ac structure exists (Helijah standard)
  const panelXmlDir = `${cockpitDir}/Panel`;
  const allPanelsXml = await fetchTextSafe(`${panelXmlDir}/all-panels.xml`);
  if (allPanelsXml) {
    const subPanels = parseXmlModels(allPanelsXml).slice(0, 4);
    for (const sp of subPanels) {
      const spXmlPath = path.posix.normalize(`${panelXmlDir}/${sp.modelPath}`);
      const spDir = path.posix.dirname(spXmlPath);
      const spXml = await fetchTextSafe(spXmlPath);
      if (!spXml) continue;
      const acM = spXml.match(/<path[^>]*>([^<]+\.ac)<\/path>/i);
      if (!acM) continue;
      const spAcPath = path.posix.normalize(`${spDir}/${acM[1].trim()}`);
      try {
        const buf = await fetchBufRetry(spAcPath, 0);
        const txt = buf.toString('utf8');
        if (!txt.startsWith('AC3D')) continue;
        const p2 = parseAc3d(txt);
        const matOffset = matList.length;
        matList.push(...p2.materials);
        const objs2 = flattenObjects(p2.root).filter((o) => !PILOT_SKIP_COCKPIT_RE.test(o.name || ''));
        for (const o of objs2) {
          for (const s of o.surfaces) s.matIdx += matOffset;
          objDirMap.set(o, path.posix.dirname(spAcPath));
        }
        // FlightGear XML offset -> AC3D: (x-m, z-m, -y-m)
        offsetAcObjects(objs2, sp.xm, sp.zm, -sp.ym, sp.roll, sp.pitch, sp.hdg);
        all.push(...objs2);

        // Grab up to 4 lightweight dial instruments referenced directly inside main panel.xml
        if (/panel\.xml$/i.test(spXmlPath)) {
          const instRefs = parseXmlModels(spXml).filter((ir) => /\/(asi|alt|ai|tc|vsi|compass|rpm|man|hi|att)/i.test(ir.modelPath)).slice(0, 4);
          for (const ir of instRefs) {
            try {
              const iXmlPath = path.posix.normalize(`${spDir}/${ir.modelPath}`);
              const iDir = path.posix.dirname(iXmlPath);
              const iXml = await fetchTextSafe(iXmlPath);
              const iAcM = iXml.match(/<path[^>]*>([^<]+\.ac)<\/path>/i);
              if (!iAcM) continue;
              const iAcPath = path.posix.normalize(`${iDir}/${iAcM[1].trim()}`);
              const iBuf = await fetchBufRetry(iAcPath, 0);
              const iTxt = iBuf.toString('utf8');
              if (!iTxt.startsWith('AC3D')) continue;
              const ip = parseAc3d(iTxt);
              const iMatOff = matList.length;
              matList.push(...ip.materials);
              const iObjs = flattenObjects(ip.root).filter((o) => !/hotspot|glass|vitre|shadow/i.test(o.name || ''));
              for (const o of iObjs) {
                for (const s of o.surfaces) s.matIdx += iMatOff;
                objDirMap.set(o, path.posix.dirname(iAcPath));
              }
              offsetAcObjects(iObjs, ir.xm, ir.zm, -ir.ym, ir.roll, ir.pitch, ir.hdg);
              offsetAcObjects(iObjs, sp.xm, sp.zm, -sp.ym, sp.roll, sp.pitch, sp.hdg);
              all.push(...iObjs);
            } catch {}
          }
        }
      } catch {}
    }
  }

  const tris = countTris(all);
  if (tris < MIN_COCKPIT_TRIS) return null;

  const fallbackDirs = [
    ...(spec.extraTexDirs || []),
    `${spec.dir}/Models`,
    `${spec.dir}/Models/Textures`,
    `${cockpitDir}/Textures`,
  ];

  // Fetch cockpit textures (cap at 512px for crisp instrument faces, max 12 unique textures per cockpit)
  const texToDir = new Map();
  for (const o of all) {
    if (!o.texture) continue;
    const key = path.posix.basename(o.texture.replace(/\\/g, '/'));
    if (!texToDir.has(key)) texToDir.set(key, { rel: o.texture, dir: objDirMap.get(o) || cockpitDir });
  }
  const texKeys = [...texToDir.keys()].slice(0, 12);
  for (const key of texKeys) {
    const info = texToDir.get(key);
    const maxDim = /panel|inst|dial|asi|alt|compass|cockpit/i.test(key) ? 384 : 256;
    const asset = await fetchTextureAsset(info.dir, info.rel, { maxDim, fallbackDirs });
    if (asset) texAssets.set(key, asset);
  }

  const resolveTex = (raw) => (raw && texAssets.has(raw) ? raw : '');
  const isGlassObj = (o) => OPAQUE_GLASS_COCKPIT_RE.test(o.name || '');

  // Same exact coordinate transform as exterior so it nests inside exterior pivot millimeter-perfectly!
  const useMap = forceExteriorAcMap || mapCoord;
  for (const minDiag of [0, 0.03, 0.06, 0.12, 0.2]) {
    const objs = all.filter((o) => minDiag === 0 || objDiag(o) >= minDiag);
    const groups = [{
      name: 'cockpit_interior',
      ...buildMeshPrimitives(objs, matList, useMap, { resolveTex, isGlassObj, centerPivot: false }),
    }];
    const { buf, usedDraco } = packDracoGlb(draco, { groups, texAssets, rootName: 'CockpitRoot' });
    if (buf.length > 4096 && buf.length <= MAX_COCKPIT_BYTES) {
      fs.writeFileSync(outPath, buf);
      return {
        url: `./models/cockpits/${spec.slug}-cockpit.glb`,
        bytes: buf.length,
        usedDraco,
        tris: countTris(objs),
        texCount: texAssets.size,
        source: cockpitAcPath,
      };
    }
  }
  return null;
}

// --- Shared FGAddon Audio Banks ---
const AUDIO_JOBS = [
  { out: 'engine_heavy_bomber.mp3', candidates: ['B-17/Sounds/running.wav', 'Avro-Lancaster/Sounds/running.wav'], args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '64k'] },
  { out: 'engine_twin_radial.mp3', candidates: ['B-25/Sounds/R2600-running.wav', 'B-17/Sounds/runninghigh.wav'], args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '64k'] },
  { out: 'engine_allison_v12.mp3', candidates: ['Curtiss-P40/Sounds/running.wav', 'Lockheed-P38/Sounds/running.wav'], args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '64k'] },
  { out: 'engine_soviet_inline.mp3', candidates: ['IL-2/Sounds/running.wav', 'IL-2/Sounds/runningslow.wav'], args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '64k'] },
  { out: 'engine_jet_early.mp3', candidates: ['Gloster-Meteor/Sounds/running.wav', 'AR-234/Sounds/running-high.wav'], args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '64k'] },
  { out: 'engine_patrol_boat.mp3', candidates: ['PE-8/Sounds/running.wav', 'Avro-Lancaster/Sounds/propeller.wav'], args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '64k'] },
  { out: 'gun_heavy30.mp3', candidates: ['IL-2/Sounds/gunfire.wav', 'AR-234/Sounds/gunfire.wav', 'Gloster-Meteor/Sounds/gunfire.wav'], args: ['-t', '1.8', '-ac', '1', '-ar', '22050', '-b:a', '72k'] },
];

async function harvestAudioBanks() {
  const results = [];
  for (const j of AUDIO_JOBS) {
    const dst = path.join(OUT_AUDIO, j.out);
    if (fs.existsSync(dst) && fs.statSync(dst).size > 8000) {
      results.push({ file: j.out, bytes: fs.statSync(dst).size, cached: true });
      continue;
    }
    for (const c of j.candidates) {
      try {
        const buf = await fetchBufRetry(c, 1);
        if (buf.length < 10240 || buf.subarray(0, 4).toString('ascii') !== 'RIFF') continue;
        const tmpWav = path.join(TMP, `${j.out}.wav`);
        fs.writeFileSync(tmpWav, buf);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmpWav, ...j.args, dst], { stdio: 'ignore', timeout: 20000 });
        try { fs.rmSync(tmpWav, { force: true }); } catch {}
        const sz = fs.statSync(dst).size;
        console.log(`AUDIO OK  ${j.out.padEnd(26)} <- ${c} (${(sz / 1024).toFixed(0)} KB)`);
        results.push({ file: j.out, bytes: sz, source: c });
        break;
      } catch (err) {
        console.warn(`AUDIO ..  ${c}: ${err.message}`);
      }
    }
  }
  return results;
}

// --- Full 1935-1946 Fleet Roster (5 Nations, All Combat & Support Roles) ---
// existing: true -> keep existing public/models/<slug>.glb, still harvest 3D cockpit & manifest metadata!
const FLEET_SPECS = [
  // ======================== USA ========================
  { id: 'f4f_wildcat', slug: 'f4f-wildcat', name: 'F4F-4 Wildcat', designation: 'Grumman F4F-4 Wildcat', nation: 'USA', year: 1941, br: '2.7', rank: 1, col: 0, prev: null, role: 'Carrier Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial', unlocked: true, histMaxKmh: 531, histClimbMs: 11.4, histManeuver: 78, histFirepower: 72, massKg: 3610, maxDiveKmh: 680, thrustScale: 0.96, engine: 'P&W R-1830-86 Twin Wasp (1,200 hp)', armament: '6× 12.7mm M2 Browning', dir: 'F4F-Wildcat', acPath: 'F4F-Wildcat/Models/f4f.ac' },
  { id: 'p40_warhawk', slug: 'p40-warhawk', name: 'P-40E Warhawk', designation: 'Curtiss P-40E Kittyhawk', nation: 'USA', year: 1941, br: '2.7', rank: 1, col: 0, prev: null, role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'allison_v12', unlocked: false, rpCost: 160, histMaxKmh: 583, histClimbMs: 10.7, histManeuver: 74, histFirepower: 74, massKg: 3860, maxDiveKmh: 710, thrustScale: 0.98, engine: 'Allison V-1710-39 V12 (1,150 hp)', armament: '6× 12.7mm M2 Browning, 1× 500 lb Bomb', dir: 'Curtiss-P40', acPath: 'Curtiss-P40/Models/p40.ac' },
  { id: 'p39_airacobra', slug: 'p39-airacobra', name: 'P-39Q Airacobra', designation: 'Bell P-39Q Airacobra', nation: 'USA', year: 1942, br: '3.3', rank: 2, col: 0, prev: 'p40_warhawk', role: 'Interceptor', roleClass: 'fighter', gearType: 'tricycle', audioProfile: 'allison_v12', unlocked: false, rpCost: 220, histMaxKmh: 605, histClimbMs: 15.0, histManeuver: 76, histFirepower: 84, massKg: 3560, maxDiveKmh: 720, thrustScale: 1.0, engine: 'Allison V-1710-85 V12 (1,200 hp)', armament: '1× 37mm M4 Cannon, 4× 12.7mm M2', dir: 'Bell-P-39', acPath: 'Bell-P-39/Models/p39.ac' },
  { id: 'f6f_hellcat', slug: 'f6f-hellcat', name: 'F6F-5 Hellcat', designation: 'Grumman F6F-5 Hellcat', nation: 'USA', year: 1943, br: '3.3', rank: 2, col: 0, prev: 'f4f_wildcat', role: 'Carrier Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_heavy', unlocked: false, rpCost: 210, histMaxKmh: 612, histClimbMs: 17.8, histManeuver: 78, histFirepower: 84, massKg: 5714, maxDiveKmh: 760, thrustScale: 1.02, engine: 'P&W R-2800-10W Double Wasp (2,000 hp)', armament: '6× 12.7mm M2 Browning, 2× 1,000 lb Bombs', dir: 'F6F-Hellcat', acPath: 'F6F-Hellcat/Models/f6f.ac' },
  { id: 'f4u_corsair', slug: 'f4u-corsair', name: 'F4U-1D Corsair', designation: 'Vought F4U-1D Corsair', nation: 'USA', year: 1944, br: '3.7', rank: 2, col: 0, prev: null, role: 'Carrier Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_heavy', unlocked: true, existing: true, histMaxKmh: 718, histClimbMs: 15.0, histManeuver: 76, histFirepower: 88, massKg: 5300, maxDiveKmh: 780, thrustScale: 1.04, engine: 'P&W R-2800-8W Double Wasp (2,250 hp)', armament: '6× 12.7mm M2 Browning, 2× 1,000 lb Bombs', dir: 'F4U', acPath: 'F4U/Models/f4u.ac', extraBody: ['lwing.ac', 'rwing.ac'] },
  { id: 'p47_thunderbolt', slug: 'p47-thunderbolt', name: 'P-47D Thunderbolt', designation: 'Republic P-47D-30 Thunderbolt', nation: 'USA', year: 1944, br: '4.7', rank: 3, col: 0, prev: 'f4u_corsair', role: 'Fighter-Bomber', roleClass: 'heavy_fighter', gearType: 'taildragger', audioProfile: 'radial_heavy', unlocked: false, existing: true, rpCost: 280, histMaxKmh: 690, histClimbMs: 13.5, histManeuver: 66, histFirepower: 92, massKg: 7800, maxDiveKmh: 810, thrustScale: 1.06, engine: 'P&W R-2800-59 Double Wasp (2,300 hp)', armament: '8× 12.7mm M2 Browning, 2× 1,000 lb Bombs', dir: 'P47', acPath: 'P47/Models/p47d-30.ac' },
  { id: 'p51d_mustang', slug: 'p51d-mustang', name: 'P-51D Mustang', designation: 'North American P-51D-25-NA', nation: 'USA', year: 1944, br: '4.3', rank: 3, col: 0, prev: 'p39_airacobra', role: 'Escort Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'merlin', unlocked: false, rpCost: 300, histMaxKmh: 703, histClimbMs: 16.3, histManeuver: 82, histFirepower: 82, massKg: 4580, maxDiveKmh: 800, thrustScale: 1.04, engine: 'Packard V-1650-7 Merlin (1,720 hp)', armament: '6× 12.7mm M2 Browning, 2× 500 lb Bombs', dir: 'p51d', acPath: 'p51d/Models/P-51D-25NA.ac', extraBody: ['prop.ac'] },
  { id: 'p59_airacomet', slug: 'p59-airacomet', name: 'P-59A Airacomet', designation: 'Bell P-59A Airacomet', nation: 'USA', year: 1944, br: '5.3', rank: 4, col: 0, prev: 'p51d_mustang', role: 'Early Jet Fighter', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_early', unlocked: false, rpCost: 390, histMaxKmh: 665, histClimbMs: 15.0, histManeuver: 72, histFirepower: 82, massKg: 5000, maxDiveKmh: 790, thrustScale: 1.06, engine: '2× GE J31-GE-3 Turbojets', armament: '1× 37mm M4, 3× 12.7mm M2', dir: 'Bell-P-59', acPath: 'Bell-P-59/Models/p59.ac' },
  { id: 'f80_shooting_star', slug: 'f80-shooting-star', name: 'F-80C Shooting Star', designation: 'Lockheed P-80/F-80C (1945)', nation: 'USA', year: 1945, br: '7.0', rank: 4, col: 0, prev: 'p59_airacomet', role: 'Jet Fighter', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_early', unlocked: false, rpCost: 480, histMaxKmh: 933, histClimbMs: 22.0, histManeuver: 76, histFirepower: 84, massKg: 5700, maxDiveKmh: 890, thrustScale: 1.18, engine: 'Allison J33-A-23 Turbojet', armament: '6× 12.7mm M3 Browning', dir: 'F80C', acPath: 'F80C/Models/f80.ac' },
  { id: 'p38_lightning', slug: 'p38-lightning', name: 'P-38L Lightning', designation: 'Lockheed P-38L Lightning', nation: 'USA', year: 1944, br: '4.3', rank: 2, col: 1, prev: null, role: 'Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'tricycle', audioProfile: 'allison_v12', unlocked: false, rpCost: 260, histMaxKmh: 666, histClimbMs: 18.0, histManeuver: 72, histFirepower: 86, massKg: 7940, maxDiveKmh: 770, thrustScale: 1.04, engine: '2× Allison V-1710-111 (3,200 hp)', armament: '1× 20mm AN/M2, 4× 12.7mm M2, 2× 1,000 lb', dir: 'Lockheed-P38', acPath: 'Lockheed-P38/Models/p38.ac' },
  { id: 'f7f_tigercat', slug: 'f7f-tigercat', name: 'F7F-3 Tigercat', designation: 'Grumman F7F-3 Tigercat', nation: 'USA', year: 1945, br: '6.0', rank: 3, col: 1, prev: 'p38_lightning', role: 'Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'tricycle', audioProfile: 'twin_radial', unlocked: false, rpCost: 340, histMaxKmh: 700, histClimbMs: 22.9, histManeuver: 70, histFirepower: 96, massKg: 11600, maxDiveKmh: 790, thrustScale: 1.06, engine: '2× P&W R-2800-34W (4,200 hp)', armament: '4× 20mm AN/M2, 4× 12.7mm M2', dir: 'F7F-Tigercat', acPath: 'F7F-Tigercat/Models/f7f.ac' },
  { id: 'p61_black_widow', slug: 'p61-black-widow', name: 'P-61B Black Widow', designation: 'Northrop P-61B Black Widow', nation: 'USA', year: 1944, br: '4.0', rank: 3, col: 1, prev: 'p38_lightning', role: 'Night Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'tricycle', audioProfile: 'twin_radial', unlocked: false, rpCost: 320, histMaxKmh: 589, histClimbMs: 12.9, histManeuver: 62, histFirepower: 95, massKg: 13470, maxDiveKmh: 700, thrustScale: 0.96, engine: '2× P&W R-2800-65 (4,000 hp)', armament: '4× 20mm AN/M2, 4× 12.7mm Turret, 4× 1,000 lb', dir: 'Northrop-P61', acPath: 'Northrop-P61/Models/p61.ac' },
  { id: 'a26_invader', slug: 'a26-invader', name: 'A-26B Invader', designation: 'Douglas A-26B Invader', nation: 'USA', year: 1944, br: '5.0', rank: 4, col: 1, prev: 'p61_black_widow', role: 'Twin-Engine Attacker', roleClass: 'heavy_fighter', gearType: 'tricycle', audioProfile: 'twin_radial', unlocked: false, rpCost: 380, histMaxKmh: 571, histClimbMs: 11.2, histManeuver: 58, histFirepower: 96, massKg: 15875, maxDiveKmh: 660, thrustScale: 0.92, engine: '2× P&W R-2800-27 (4,000 hp)', armament: '10× 12.7mm M2, 4,000 lb Bomb Bay', dir: 'A-26-Invader', acPath: 'A-26-Invader/Models/a26.ac' },
  { id: 'tbd_devastator', slug: 'tbd-devastator', name: 'TBD-1 Devastator', designation: 'Douglas TBD-1 Devastator', nation: 'USA', year: 1937, br: '1.3', rank: 1, col: 2, prev: null, role: 'Torpedo Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'radial', unlocked: false, rpCost: 150, histMaxKmh: 332, histClimbMs: 3.7, histManeuver: 58, histFirepower: 68, massKg: 4620, maxDiveKmh: 480, thrustScale: 0.8, engine: 'P&W R-1830-64 (900 hp)', armament: '1× Mk 13 Torpedo / 2× 500 lb, 1× 7.62mm', dir: 'Douglas-TBD-Devastator', acPath: 'Douglas-TBD-Devastator/Models/tbd.ac' },
  { id: 'tbm_avenger', slug: 'tbm-avenger', name: 'TBM-3 Avenger', designation: 'Grumman/GM TBM-3 Avenger', nation: 'USA', year: 1943, br: '2.0', rank: 2, col: 2, prev: 'tbd_devastator', role: 'Torpedo Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'radial_heavy', unlocked: false, rpCost: 210, histMaxKmh: 444, histClimbMs: 10.5, histManeuver: 62, histFirepower: 76, massKg: 8115, maxDiveKmh: 560, thrustScale: 0.86, engine: 'Wright R-2600-20 (1,900 hp)', armament: '2× 12.7mm M2, 1× Torpedo / 4× 500 lb', dir: 'TBM-Avenger', acPath: 'TBM-Avenger/Models/avenger.ac' },
  { id: 'b25_mitchell', slug: 'b25-mitchell', name: 'B-25J Mitchell', designation: 'North American B-25J Mitchell', nation: 'USA', year: 1943, br: '3.7', rank: 2, col: 2, prev: null, role: 'Medium Bomber', roleClass: 'bomber', gearType: 'tricycle', audioProfile: 'twin_radial', unlocked: false, rpCost: 250, histMaxKmh: 438, histClimbMs: 4.0, histManeuver: 50, histFirepower: 88, massKg: 15875, maxDiveKmh: 540, thrustScale: 0.82, engine: '2× Wright R-2600-29 (3,400 hp)', armament: '12× 12.7mm M2, 3,000 lb Bombs', dir: 'B-25', acPath: 'B-25/Models/b25.ac' },
  { id: 'pby_catalina', slug: 'pby-catalina', name: 'PBY-5A Catalina', designation: 'Consolidated PBY-5A Catalina', nation: 'USA', year: 1941, br: '1.7', rank: 1, col: 2, prev: null, role: 'Maritime Patrol Boat', roleClass: 'patrol', gearType: 'seaplane', audioProfile: 'patrol_boat', unlocked: true, histMaxKmh: 314, histClimbMs: 5.1, histManeuver: 42, histFirepower: 68, massKg: 16066, maxDiveKmh: 430, thrustScale: 0.72, engine: '2× P&W R-1830-92 (2,400 hp)', armament: '3× 12.7mm Turrets, 4,000 lb / 2× Torpedoes', dir: 'PBY-Catalina', acPath: 'PBY-Catalina/Models/pby6Ssnmp.ac', extraTexDirs: ['PBY-Catalina/Models/Textures/texture-protcivil', 'PBY-Catalina/Models/Engines/Textures'] },
  { id: 'b17_fortress', slug: 'b17-fortress', name: 'B-17G Fortress', designation: 'Boeing B-17G Flying Fortress', nation: 'USA', year: 1943, br: '5.3', rank: 3, col: 2, prev: 'b25_mitchell', role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'heavy_bomber', unlocked: true, existing: true, histMaxKmh: 462, histClimbMs: 4.6, histManeuver: 36, histFirepower: 94, massKg: 29700, maxDiveKmh: 520, thrustScale: 0.76, engine: '4× Wright R-1820-97 Cyclone (4,800 hp)', armament: '13× 12.7mm M2, 8,000 lb Bomb Load', dir: 'B-17', acPath: 'B-17/Models/b17.ac' },
  { id: 'b24_liberator', slug: 'b24-liberator', name: 'B-24J Liberator', designation: 'Consolidated B-24J Liberator', nation: 'USA', year: 1944, br: '5.7', rank: 3, col: 2, prev: 'b25_mitchell', role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'tricycle', audioProfile: 'heavy_bomber', unlocked: false, rpCost: 340, histMaxKmh: 478, histClimbMs: 5.2, histManeuver: 38, histFirepower: 94, massKg: 29500, maxDiveKmh: 530, thrustScale: 0.78, engine: '4× P&W R-1830-65 (4,800 hp)', armament: '10× 12.7mm M2, 8,800 lb Bomb Load', dir: 'B-24-Liberator', acPath: 'B-24-Liberator/Models/b24.ac' },
  { id: 'b29_superfortress', slug: 'b29-superfortress', name: 'B-29 Superfortress', designation: 'Boeing B-29A Superfortress', nation: 'USA', year: 1944, br: '7.0', rank: 4, col: 2, prev: 'b17_fortress', role: 'Strategic Heavy Bomber', roleClass: 'bomber', gearType: 'tricycle', audioProfile: 'heavy_bomber', unlocked: false, rpCost: 480, histMaxKmh: 575, histClimbMs: 4.6, histManeuver: 34, histFirepower: 98, massKg: 54000, maxDiveKmh: 620, thrustScale: 0.8, engine: '4× Wright R-3350-23 (8,800 hp)', armament: '12× 12.7mm Remote Turrets, 20,000 lb Load', dir: 'b29', acPath: 'b29/Models/b29.ac' },

  // ======================== GERMANY ========================
  { id: 'bf109_g14', slug: 'bf109-g14', name: 'Bf 109 G-14', designation: 'Messerschmitt Bf 109 G-14', nation: 'Germany', year: 1944, br: '5.3', rank: 2, col: 0, prev: null, role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'db605', unlocked: true, existing: true, histMaxKmh: 668, histClimbMs: 21.0, histManeuver: 86, histFirepower: 72, massKg: 3150, maxDiveKmh: 790, thrustScale: 1.0, engine: 'Daimler-Benz DB 605AM (1,800 PS)', armament: '1× 20mm MG 151/20, 2× 13mm MG 131, 1× SC 250', dir: 'bf109', acPath: 'bf109/Models/bf109g14.ac' },
  { id: 'fw190_a8', slug: 'fw190-a8', name: 'Fw 190 A-8', designation: 'Focke-Wulf Fw 190 A-8', nation: 'Germany', year: 1944, br: '5.0', rank: 3, col: 0, prev: 'bf109_g14', role: 'Fighter-Bomber', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial', unlocked: true, existing: true, histMaxKmh: 652, histClimbMs: 15.0, histManeuver: 82, histFirepower: 90, massKg: 3900, maxDiveKmh: 780, thrustScale: 1.02, engine: 'BMW 801 D-2 Radial (1,700 PS)', armament: '4× 20mm MG 151/20, 2× 13mm MG 131, 1× SC 500', dir: 'fw190', acPath: 'fw190/Models/fw190a8.ac' },
  { id: 'me163_komet', slug: 'me163-komet', name: 'Me 163 B Komet', designation: 'Messerschmitt Me 163 B-1a', nation: 'Germany', year: 1944, br: '8.0', rank: 4, col: 0, prev: 'fw190_a8', role: 'Rocket Interceptor', roleClass: 'jet', gearType: 'taildragger', audioProfile: 'jet_me262', unlocked: false, rpCost: 460, histMaxKmh: 960, histClimbMs: 81.0, histManeuver: 84, histFirepower: 90, massKg: 4310, maxDiveKmh: 940, thrustScale: 1.25, engine: 'Walter HWK 109-509 Rocket', armament: '2× 30mm MK 108 Cannons', dir: 'me163', acPath: 'me163/Models/me163.ac' },
  { id: 'he162_salamander', slug: 'he162-salamander', name: 'He 162 A-2', designation: 'Heinkel He 162 A-2 Salamander', nation: 'Germany', year: 1945, br: '6.0', rank: 4, col: 0, prev: 'fw190_a8', role: 'Light Jet Fighter', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_early', unlocked: false, rpCost: 420, histMaxKmh: 840, histClimbMs: 23.4, histManeuver: 80, histFirepower: 84, massKg: 2805, maxDiveKmh: 860, thrustScale: 1.12, engine: 'BMW 003E-1 Turbojet', armament: '2× 20mm MG 151/20 Cannons', dir: 'He162', acPath: 'He162/Models/He162.ac' },
  { id: 'ho229_horten', slug: 'ho229-horten', name: 'Ho 229 V3', designation: 'Horten Ho IX / Go 229 (1945)', nation: 'Germany', year: 1945, br: '7.0', rank: 4, col: 0, prev: 'he162_salamander', role: 'Flying-Wing Jet', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_me262', unlocked: false, rpCost: 500, histMaxKmh: 977, histClimbMs: 22.0, histManeuver: 82, histFirepower: 94, massKg: 8100, maxDiveKmh: 910, thrustScale: 1.16, engine: '2× Junkers Jumo 004B Turbojets', armament: '2× 30mm MK 103 Cannons', dir: 'Horten-Ho-IX', acPath: 'Horten-Ho-IX/Models/ho-ix.ac' },
  { id: 'fw189_uhu', slug: 'fw189-uhu', name: 'Fw 189 A-1 Uhu', designation: 'Focke-Wulf Fw 189 A-1 Uhu', nation: 'Germany', year: 1941, br: '1.7', rank: 1, col: 1, prev: null, role: 'Tactical Recon', roleClass: 'patrol', gearType: 'taildragger', audioProfile: 'twin_radial', unlocked: false, rpCost: 160, histMaxKmh: 357, histClimbMs: 8.3, histManeuver: 62, histFirepower: 62, massKg: 3950, maxDiveKmh: 500, thrustScale: 0.84, engine: '2× Argus As 410 (930 PS)', armament: '4× 7.92mm MG 15/17, 4× 50 kg Bombs', dir: 'fw189', acPath: 'fw189/Models/fw189.ac' },
  { id: 'bf110_zerstorer', slug: 'bf110-zerstorer', name: 'Bf 110 G-2', designation: 'Messerschmitt Bf 110 G-2', nation: 'Germany', year: 1942, br: '3.7', rank: 2, col: 1, prev: 'fw189_uhu', role: 'Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'taildragger', audioProfile: 'db605', unlocked: false, rpCost: 230, histMaxKmh: 595, histClimbMs: 11.0, histManeuver: 60, histFirepower: 92, massKg: 9890, maxDiveKmh: 690, thrustScale: 0.94, engine: '2× DB 605B V12 (2,950 PS)', armament: '2× 30mm MK 108, 2× 20mm MG 151, 2× SC 500', dir: 'Messerschmitt-BF110', acPath: 'Messerschmitt-BF110/Models/bf110.ac' },
  { id: 'ta154_moskito', slug: 'ta154-moskito', name: 'Ta 154 A-1', designation: 'Focke-Wulf Ta 154 A-1 Moskito', nation: 'Germany', year: 1944, br: '4.3', rank: 2, col: 1, prev: 'bf110_zerstorer', role: 'Heavy Night Fighter', roleClass: 'heavy_fighter', gearType: 'tricycle', audioProfile: 'db605', unlocked: false, rpCost: 270, histMaxKmh: 650, histClimbMs: 15.0, histManeuver: 66, histFirepower: 94, massKg: 8930, maxDiveKmh: 740, thrustScale: 1.0, engine: '2× Jumo 211F V12 (2,680 PS)', armament: '2× 30mm MK 108, 2× 20mm MG 151', dir: 'Focke-Wulf-Ta.154', acPath: 'Focke-Wulf-Ta.154/Models/ta154.ac' },
  { id: 'do335_pfeil', slug: 'do335-pfeil', name: 'Do 335 A-0 Pfeil', designation: 'Dornier Do 335 A-0 Pfeil', nation: 'Germany', year: 1945, br: '4.3', rank: 3, col: 1, prev: 'bf110_zerstorer', role: 'Push-Pull Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'tricycle', audioProfile: 'do335', unlocked: false, existing: true, rpCost: 320, histMaxKmh: 763, histClimbMs: 18.5, histManeuver: 68, histFirepower: 94, massKg: 7400, maxDiveKmh: 820, thrustScale: 1.08, engine: '2× DB 603A (3,500 PS)', armament: '1× 30mm MK 103, 2× 20mm MG 151, 2× SC 250', dir: 'DO-335', acPath: 'DO-335/Models/do335.ac' },
  { id: 'me262_schwalbe', slug: 'me262-schwalbe', name: 'Me 262 A-1a', designation: 'Messerschmitt Me 262 A-1a', nation: 'Germany', year: 1944, br: '7.0', rank: 4, col: 1, prev: 'do335_pfeil', role: 'Twin-Jet Interceptor', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_me262', unlocked: false, existing: true, rpCost: 460, histMaxKmh: 870, histClimbMs: 20.0, histManeuver: 74, histFirepower: 98, massKg: 6400, maxDiveKmh: 890, thrustScale: 1.15, engine: '2× Junkers Jumo 004B Turbojets', armament: '4× 30mm MK 108, 2× SC 250', dir: 'ME-262', acPath: 'ME-262/Models/me262.ac' },
  { id: 'ju87_stuka', slug: 'ju87-stuka', name: 'Ju 87 B-2 Stuka', designation: 'Junkers Ju 87 B-2 Stuka', nation: 'Germany', year: 1941, br: '1.7', rank: 1, col: 2, prev: null, role: 'Dive Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'stuka', unlocked: true, existing: true, histMaxKmh: 390, histClimbMs: 8.5, histManeuver: 62, histFirepower: 76, massKg: 4250, maxDiveKmh: 600, thrustScale: 0.88, engine: 'Junkers Jumo 211Da V12 (1,200 PS)', armament: '2× 7.92mm MG 17, 1× SC 500 + 2× SC 50', dir: 'Ju-87', acPath: 'Ju-87/Models/ju87.ac' },
  { id: 'he111_heinkel', slug: 'he111-heinkel', name: 'He 111 H-6', designation: 'Heinkel He 111 H-6', nation: 'Germany', year: 1941, br: '2.7', rank: 2, col: 2, prev: 'ju87_stuka', role: 'Medium Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'twin_radial', unlocked: true, histMaxKmh: 435, histClimbMs: 4.5, histManeuver: 44, histFirepower: 82, massKg: 14000, maxDiveKmh: 520, thrustScale: 0.78, engine: '2× Jumo 211F V12 (2,680 PS)', armament: '6× MG 15/131, 2,000 kg Bombs', dir: 'Heinkel-He-111', acPath: 'Heinkel-He-111/Models/he111.ac' },
  { id: 'ju88_a4', slug: 'ju88-a4', name: 'Ju 88 A-4', designation: 'Junkers Ju 88 A-4', nation: 'Germany', year: 1941, br: '2.3', rank: 2, col: 2, prev: 'ju87_stuka', role: 'Dive / Medium Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'twin_radial', unlocked: false, rpCost: 220, histMaxKmh: 472, histClimbMs: 6.7, histManeuver: 52, histFirepower: 82, massKg: 14000, maxDiveKmh: 580, thrustScale: 0.82, engine: '2× Jumo 211J (2,820 PS)', armament: '4× MG 81/131, 2,400 kg Bombs', dir: 'Ju-88', acPath: 'Ju-88/Models/ju88a4.ac' },
  { id: 'fw200_condor', slug: 'fw200-condor', name: 'Fw 200 C-1 Condor', designation: 'Focke-Wulf Fw 200 C-1 Condor', nation: 'Germany', year: 1940, br: '2.0', rank: 2, col: 2, prev: null, role: 'Maritime Patrol Bomber', roleClass: 'patrol', gearType: 'taildragger', audioProfile: 'patrol_boat', unlocked: false, rpCost: 240, histMaxKmh: 360, histClimbMs: 3.3, histManeuver: 34, histFirepower: 80, massKg: 22700, maxDiveKmh: 470, thrustScale: 0.72, engine: '4× Bramo 323R-2 (4,800 PS)', armament: '1× 20mm, 5× 7.92mm, 2,100 kg Bombs', dir: 'Fw200', acPath: 'Fw200/Models/fw200.ac' },
  { id: 'do26_seaplane', slug: 'do26-seaplane', name: 'Do 26 D Seeadler', designation: 'Dornier Do 26 D Maritime Patrol', nation: 'Germany', year: 1940, br: '2.0', rank: 1, col: 2, prev: null, role: 'Maritime Flying Boat', roleClass: 'patrol', gearType: 'seaplane', audioProfile: 'patrol_boat', unlocked: false, rpCost: 200, histMaxKmh: 335, histClimbMs: 4.0, histManeuver: 38, histFirepower: 70, massKg: 22500, maxDiveKmh: 450, thrustScale: 0.72, engine: '4× Jumo 205D Diesel (3,520 PS)', armament: '1× 20mm MG 151, 3× 7.92mm', dir: 'DO-26', acPath: 'DO-26/Models/do26.ac' },
  { id: 'he177_greif', slug: 'he177-greif', name: 'He 177 A-5 Greif', designation: 'Heinkel He 177 A-5 Greif', nation: 'Germany', year: 1943, br: '6.0', rank: 3, col: 2, prev: 'he111_heinkel', role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'heavy_bomber', unlocked: false, rpCost: 340, histMaxKmh: 495, histClimbMs: 3.2, histManeuver: 36, histFirepower: 94, massKg: 31000, maxDiveKmh: 560, thrustScale: 0.78, engine: '2× DB 610 Coupled V24 (5,900 PS)', armament: '1× 20mm, 3× 13mm, 6,000 kg Bombs', dir: 'Heinkel-He-177', acPath: 'Heinkel-He-177/Models/he177.ac' },
  { id: 'bv238_seaplane', slug: 'bv238-seaplane', name: 'BV 238 V1', designation: 'Blohm & Voss BV 238 Flying Boat', nation: 'Germany', year: 1944, br: '3.7', rank: 3, col: 2, prev: 'do26_seaplane', role: 'Heavy Flying Boat', roleClass: 'patrol', gearType: 'seaplane', audioProfile: 'heavy_bomber', unlocked: false, rpCost: 350, histMaxKmh: 425, histClimbMs: 2.5, histManeuver: 28, histFirepower: 96, massKg: 90000, maxDiveKmh: 470, thrustScale: 0.68, engine: '6× DB 603G V12 (11,400 PS)', armament: '20× 13mm, 2× 20mm, 5,000 kg Bombs', dir: 'BV-238', acPath: 'BV-238/Models/bv238.ac' },
  { id: 'ar234_blitz', slug: 'ar234-blitz', name: 'Ar 234 B-2 Blitz', designation: 'Arado Ar 234 B-2 Blitz', nation: 'Germany', year: 1944, br: '6.3', rank: 4, col: 2, prev: 'he177_greif', role: 'Jet Recon Bomber', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_early', unlocked: false, rpCost: 450, histMaxKmh: 742, histClimbMs: 13.0, histManeuver: 60, histFirepower: 88, massKg: 9850, maxDiveKmh: 840, thrustScale: 1.08, engine: '2× Junkers Jumo 004B Turbojets', armament: '3× SC 500 Bombs (1,500 kg)', dir: 'AR-234', acPath: 'AR-234/Models/ar234.ac' },

  // ======================== GREAT BRITAIN ========================
  { id: 'gladiator_mk2', slug: 'gladiator-mk2', name: 'Gladiator Mk II', designation: 'Gloster Gladiator Mk II', nation: 'Great Britain', year: 1938, br: '1.0', rank: 1, col: 0, prev: null, role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_light', unlocked: false, rpCost: 130, histMaxKmh: 414, histClimbMs: 11.7, histManeuver: 94, histFirepower: 52, massKg: 2206, maxDiveKmh: 540, thrustScale: 0.9, engine: 'Bristol Mercury VIIIAS (830 hp)', armament: '4× 7.7mm Browning Mk II', dir: 'Gloster-Gladiator', acPath: 'Gloster-Gladiator/Models/gladiator.ac' },
  { id: 'hurricane_mk2', slug: 'hurricane-mk2', name: 'Hurricane Mk IIb', designation: 'Hawker Hurricane Mk IIb', nation: 'Great Britain', year: 1941, br: '2.3', rank: 1, col: 0, prev: null, role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'merlin', unlocked: true, existing: true, histMaxKmh: 550, histClimbMs: 13.0, histManeuver: 80, histFirepower: 78, massKg: 3400, maxDiveKmh: 690, thrustScale: 0.98, engine: 'Rolls-Royce Merlin XX V12 (1,185 hp)', armament: '12× 7.7mm Browning Mk II', dir: 'Hurricane', acPath: 'Hurricane/Models/hurricane-ver-27.ac' },
  { id: 'spitfire_mk9', slug: 'spitfire-mk9', name: 'Spitfire Mk IX', designation: 'Supermarine Spitfire Mk IX', nation: 'Great Britain', year: 1943, br: '4.3', rank: 2, col: 0, prev: 'hurricane_mk2', role: 'Interceptor', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'merlin', unlocked: true, existing: true, histMaxKmh: 657, histClimbMs: 16.5, histManeuver: 88, histFirepower: 74, massKg: 3400, maxDiveKmh: 780, thrustScale: 1.04, engine: 'Rolls-Royce Merlin 61 V12 (1,565 hp)', armament: '2× 20mm Hispano, 4× 7.7mm, 1× 500 lb', dir: 'spitfireIX', acPath: 'spitfireIX/Models/spitfire9.ac' },
  { id: 'tempest_mk5', slug: 'tempest-mk5', name: 'Tempest Mk V', designation: 'Hawker Tempest Mk V', nation: 'Great Britain', year: 1944, br: '5.7', rank: 3, col: 0, prev: 'spitfire_mk9', role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'merlin', unlocked: false, rpCost: 300, histMaxKmh: 700, histClimbMs: 23.9, histManeuver: 80, histFirepower: 92, massKg: 6190, maxDiveKmh: 810, thrustScale: 1.08, engine: 'Napier Sabre II H-24 (2,180 hp)', armament: '4× 20mm Hispano Mk V, 2× 500 lb', dir: 'Hawker-Tempest-V', acPath: 'Hawker-Tempest-V/Models/tempest.ac' },
  { id: 'meteor_f3', slug: 'meteor-f3', name: 'Meteor F Mk 3', designation: 'Gloster Meteor F.3 (1944)', nation: 'Great Britain', year: 1944, br: '7.0', rank: 4, col: 0, prev: 'tempest_mk5', role: 'Early Jet Fighter', roleClass: 'jet', gearType: 'tricycle', audioProfile: 'jet_early', unlocked: false, rpCost: 470, histMaxKmh: 793, histClimbMs: 20.3, histManeuver: 78, histFirepower: 92, massKg: 6260, maxDiveKmh: 870, thrustScale: 1.15, engine: '2× Rolls-Royce Derwent I Turbojets', armament: '4× 20mm Hispano Mk V', dir: 'Gloster-Meteor', acPath: 'Gloster-Meteor/Models/gloster-meteor.ac' },
  { id: 'whirlwind_mk1', slug: 'whirlwind-mk1', name: 'Whirlwind Mk I', designation: 'Westland Whirlwind Mk I', nation: 'Great Britain', year: 1940, br: '3.7', rank: 2, col: 1, prev: null, role: 'Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'taildragger', audioProfile: 'merlin', unlocked: false, rpCost: 220, histMaxKmh: 580, histClimbMs: 15.0, histManeuver: 68, histFirepower: 88, massKg: 4690, maxDiveKmh: 700, thrustScale: 0.98, engine: '2× Rolls-Royce Peregrine I (1,770 hp)', armament: '4× 20mm Hispano Mk I', dir: 'Westland-Whirlwind', acPath: 'Westland-Whirlwind/Models/whirlwind.ac' },
  { id: 'beaufighter_mk6', slug: 'beaufighter-mk6', name: 'Beaufighter Mk VIc', designation: 'Bristol Beaufighter Mk VIc', nation: 'Great Britain', year: 1942, br: '3.0', rank: 2, col: 1, prev: 'whirlwind_mk1', role: 'Strike Heavy Fighter', roleClass: 'heavy_fighter', gearType: 'taildragger', audioProfile: 'twin_radial', unlocked: false, rpCost: 250, histMaxKmh: 536, histClimbMs: 10.2, histManeuver: 58, histFirepower: 94, massKg: 9800, maxDiveKmh: 660, thrustScale: 0.92, engine: '2× Bristol Hercules VI (3,340 hp)', armament: '4× 20mm Hispano, 6× 7.7mm, 1× Torpedo', dir: 'beaufighter', acPath: 'beaufighter/Models/beaufighter.ac' },
  { id: 'mosquito_fb6', slug: 'mosquito-fb6', name: 'Mosquito FB Mk VI', designation: 'de Havilland Mosquito FB Mk VI', nation: 'Great Britain', year: 1943, br: '3.7', rank: 3, col: 1, prev: 'beaufighter_mk6', role: 'Fighter-Bomber', roleClass: 'heavy_fighter', gearType: 'taildragger', audioProfile: 'merlin', unlocked: false, rpCost: 300, histMaxKmh: 612, histClimbMs: 14.5, histManeuver: 68, histFirepower: 94, massKg: 10120, maxDiveKmh: 720, thrustScale: 1.0, engine: '2× Rolls-Royce Merlin 25 (3,270 hp)', armament: '4× 20mm Hispano, 4× 7.7mm, 4× 500 lb', dir: 'mosquito', acPath: 'mosquito/Models/mosquito.ac' },
  { id: 'short_empire', slug: 'short-empire', name: 'Short S.23 Empire', designation: 'Short S.23 Empire Flying Boat', nation: 'Great Britain', year: 1936, br: '1.3', rank: 1, col: 2, prev: null, role: 'Maritime Flying Boat', roleClass: 'patrol', gearType: 'seaplane', audioProfile: 'patrol_boat', unlocked: true, histMaxKmh: 322, histClimbMs: 3.9, histManeuver: 34, histFirepower: 46, massKg: 18370, maxDiveKmh: 420, thrustScale: 0.72, engine: '4× Bristol Pegasus Xc (3,680 hp)', armament: 'Reconnaissance Camera / 2× Depth Charges', dir: 'Short_Empire', acPath: 'Short_Empire/Models/Short_Empire.ac' },
  { id: 'stirling_mk1', slug: 'stirling-mk1', name: 'Stirling Mk I', designation: 'Short Stirling Mk I', nation: 'Great Britain', year: 1941, br: '4.3', rank: 2, col: 2, prev: null, role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'heavy_bomber', unlocked: false, rpCost: 260, histMaxKmh: 454, histClimbMs: 4.1, histManeuver: 34, histFirepower: 84, massKg: 31750, maxDiveKmh: 500, thrustScale: 0.74, engine: '4× Bristol Hercules XI (6,360 hp)', armament: '8× 7.7mm Turrets, 14,000 lb Bombs', dir: 'Short-Stirling', acPath: 'Short-Stirling/Models/stirling.ac' },
  { id: 'halifax_mk2', slug: 'halifax-mk2', name: 'Halifax Mk II', designation: 'Handley Page Halifax B Mk II', nation: 'Great Britain', year: 1942, br: '4.0', rank: 3, col: 2, prev: 'stirling_mk1', role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'heavy_bomber', unlocked: false, rpCost: 310, histMaxKmh: 454, histClimbMs: 3.8, histManeuver: 36, histFirepower: 86, massKg: 27200, maxDiveKmh: 510, thrustScale: 0.76, engine: '4× Rolls-Royce Merlin XX (5,120 hp)', armament: '9× 7.7mm Turrets, 13,000 lb Bombs', dir: 'Handley-Page-Halifax', acPath: 'Handley-Page-Halifax/Models/halifax.ac' },
  { id: 'lancaster_b1', slug: 'lancaster-b1', name: 'Lancaster B Mk I', designation: 'Avro Lancaster B Mk I', nation: 'Great Britain', year: 1942, br: '5.3', rank: 4, col: 2, prev: 'halifax_mk2', role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'heavy_bomber', unlocked: true, histMaxKmh: 462, histClimbMs: 4.2, histManeuver: 36, histFirepower: 90, massKg: 30800, maxDiveKmh: 520, thrustScale: 0.78, engine: '4× Rolls-Royce Merlin 24 (6,480 hp)', armament: '8× 7.7mm Turrets, 14,000 lb Bomb Load', dir: 'Avro-Lancaster', acPath: 'Avro-Lancaster/Models/lancaster.ac' },

  // ======================== JAPAN ========================
  { id: 'a6m2_zero', slug: 'a6m2-zero', name: 'A6M2 Zero', designation: 'Mitsubishi A6M2 Type 0 Mod 21', nation: 'Japan', year: 1941, br: '3.3', rank: 1, col: 0, prev: null, role: 'Carrier Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_light', unlocked: true, existing: true, histMaxKmh: 534, histClimbMs: 15.7, histManeuver: 96, histFirepower: 60, massKg: 2400, maxDiveKmh: 660, thrustScale: 0.98, engine: 'Nakajima Sakae 12 Radial (950 hp)', armament: '2× 20mm Type 99, 2× 7.7mm Type 97, 2× 60 kg', dir: 'A6M2', acPath: 'A6M2/Models/a6m2.ac' },
  { id: 'ki61_hien', slug: 'ki61-hien', name: 'Ki-61-I Hien', designation: 'Kawasaki Ki-61-I-Hei Hien', nation: 'Japan', year: 1943, br: '3.7', rank: 2, col: 0, prev: 'a6m2_zero', role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'db605', unlocked: false, rpCost: 220, histMaxKmh: 590, histClimbMs: 15.2, histManeuver: 84, histFirepower: 76, massKg: 3130, maxDiveKmh: 740, thrustScale: 1.0, engine: 'Kawasaki Ha-40 V12 (1,175 hp)', armament: '2× 20mm MG 151/20, 2× 12.7mm Ho-103', dir: 'Kawasaki-Ki-61-Hien', acPath: 'Kawasaki-Ki-61-Hien/Models/ki61.ac' },
  { id: 'j2m_raiden', slug: 'j2m-raiden', name: 'J2M3 Raiden', designation: 'Mitsubishi J2M3 Raiden "Jack"', nation: 'Japan', year: 1944, br: '4.7', rank: 3, col: 0, prev: 'ki61_hien', role: 'Interceptor', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_heavy', unlocked: false, rpCost: 290, histMaxKmh: 596, histClimbMs: 19.6, histManeuver: 78, histFirepower: 88, massKg: 3435, maxDiveKmh: 760, thrustScale: 1.04, engine: 'Mitsubishi MK4R-A Kasei 23a (1,800 hp)', armament: '4× 20mm Type 99 Mk 2 Cannons', dir: 'Mitsubishi-J2M', acPath: 'Mitsubishi-J2M/Models/j2m.ac' },
  { id: 'ki84_hayate', slug: 'ki84-hayate', name: 'Ki-84 Hayate', designation: 'Nakajima Ki-84-Ia Hayate "Frank"', nation: 'Japan', year: 1944, br: '4.7', rank: 3, col: 0, prev: 'ki61_hien', role: 'Army Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_light', unlocked: false, existing: true, rpCost: 300, histMaxKmh: 624, histClimbMs: 19.0, histManeuver: 84, histFirepower: 74, massKg: 3700, maxDiveKmh: 770, thrustScale: 1.04, engine: 'Nakajima Ha-45 Homare (1,900 hp)', armament: '2× 20mm Ho-5, 2× 12.7mm Ho-103, 2× 250 kg', dir: 'Ki-84', acPath: 'Ki-84/Models/ki-84.ac' },
  { id: 'j7w_shinden', slug: 'j7w-shinden', name: 'J7W1 Shinden', designation: 'Kyushu J7W1 Shinden (1945)', nation: 'Japan', year: 1945, br: '6.0', rank: 4, col: 0, prev: 'j2m_raiden', role: 'Canard Interceptor', roleClass: 'fighter', gearType: 'tricycle', noseDir: 1, audioProfile: 'radial_heavy', unlocked: false, rpCost: 420, histMaxKmh: 750, histClimbMs: 18.0, histManeuver: 76, histFirepower: 96, massKg: 4928, maxDiveKmh: 820, thrustScale: 1.08, engine: 'Mitsubishi MK9D 18-Cyl (2,130 hp)', armament: '4× 30mm Type 5 Cannons', dir: 'j7w', acPath: 'j7w/Models/j7w.ac' },
  { id: 'd3a_val', slug: 'd3a-val', name: 'D3A1 Val', designation: 'Aichi D3A1 Type 99 Dive Bomber', nation: 'Japan', year: 1940, br: '1.3', rank: 1, col: 2, prev: null, role: 'Dive Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'radial_light', unlocked: true, histMaxKmh: 387, histClimbMs: 8.6, histManeuver: 66, histFirepower: 68, massKg: 3650, maxDiveKmh: 550, thrustScale: 0.85, engine: 'Mitsubishi Kinsei 44 (1,075 hp)', armament: '2× 7.7mm Type 97, 1× 250 kg + 2× 60 kg', dir: 'Aichi-D3A', acPath: 'Aichi-D3A/Models/val.ac' },
  { id: 'b5n_kate', slug: 'b5n-kate', name: 'B5N2 Kate', designation: 'Nakajima B5N2 Type 97 Torpedo Bomber', nation: 'Japan', year: 1940, br: '1.7', rank: 2, col: 2, prev: 'd3a_val', role: 'Torpedo Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'radial_light', unlocked: false, rpCost: 200, histMaxKmh: 378, histClimbMs: 6.5, histManeuver: 58, histFirepower: 72, massKg: 4100, maxDiveKmh: 490, thrustScale: 0.82, engine: 'Nakajima Sakae 11 (1,000 hp)', armament: '1× Type 91 Torpedo / 800 kg Bomb', dir: 'Nakajima-B5N', acPath: 'Nakajima-B5N/Models/kate.ac' },
  { id: 'm6a_seiran', slug: 'm6a-seiran', name: 'M6A1 Seiran', designation: 'Aichi M6A1 Seiran Floatplane Bomber', nation: 'Japan', year: 1945, br: '2.7', rank: 3, col: 2, prev: 'b5n_kate', role: 'Maritime Strike Floatplane', roleClass: 'patrol', gearType: 'seaplane', audioProfile: 'db605', unlocked: false, rpCost: 270, histMaxKmh: 474, histClimbMs: 8.8, histManeuver: 62, histFirepower: 76, massKg: 4445, maxDiveKmh: 580, thrustScale: 0.86, engine: 'Aichi Atsuta 32 V12 (1,400 hp)', armament: '1× 13mm Type 2, 1× 800 kg / Torpedo', dir: 'Aichi-M6A', acPath: 'Aichi-M6A/Models/m6a1.ac' },

  // ======================== USSR (5th Nation!) ========================
  { id: 'i16_ishak', slug: 'i16-ishak', name: 'I-16 Type 24', designation: 'Polikarpov I-16 Type 24 Ishak', nation: 'USSR', year: 1939, br: '1.7', rank: 1, col: 0, prev: null, role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial_light', unlocked: true, histMaxKmh: 462, histClimbMs: 14.7, histManeuver: 90, histFirepower: 68, massKg: 1940, maxDiveKmh: 620, thrustScale: 0.96, engine: 'Shvetsov M-63 Radial (1,100 hp)', armament: '4× 7.62mm ShKAS, 2× 100 kg Bombs', dir: 'Polikarpov-I16', acPath: 'Polikarpov-I16/Models/i16.ac' },
  { id: 'mig3_interceptor', slug: 'mig3-interceptor', name: 'MiG-3', designation: 'Mikoyan-Gurevich MiG-3', nation: 'USSR', year: 1941, br: '2.3', rank: 1, col: 0, prev: 'i16_ishak', role: 'High-Alt Interceptor', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'soviet_inline', unlocked: false, rpCost: 170, histMaxKmh: 640, histClimbMs: 14.7, histManeuver: 76, histFirepower: 68, massKg: 3355, maxDiveKmh: 760, thrustScale: 1.0, engine: 'Mikulin AM-35A V12 (1,350 hp)', armament: '1× 12.7mm UBS, 2× 7.62mm ShKAS', dir: 'Mig-3', acPath: 'Mig-3/Models/mig3.ac' },
  { id: 'la5_fn', slug: 'la5-fn', name: 'La-5FN', designation: 'Lavochkin La-5FN', nation: 'USSR', year: 1943, br: '3.7', rank: 2, col: 0, prev: 'mig3_interceptor', role: 'Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'radial', unlocked: false, rpCost: 240, histMaxKmh: 648, histClimbMs: 19.6, histManeuver: 84, histFirepower: 84, massKg: 3265, maxDiveKmh: 760, thrustScale: 1.04, engine: 'Shvetsov ASh-82FN Radial (1,850 hp)', armament: '2× 20mm ShVAK Cannons', dir: 'La-5', acPath: 'La-5/Models/la5.ac' },
  { id: 'yak3_fighter', slug: 'yak3-fighter', name: 'Yak-3', designation: 'Yakovlev Yak-3', nation: 'USSR', year: 1944, br: '4.3', rank: 3, col: 0, prev: 'la5_fn', role: 'Air Superiority Fighter', roleClass: 'fighter', gearType: 'taildragger', audioProfile: 'soviet_inline', unlocked: false, rpCost: 300, histMaxKmh: 646, histClimbMs: 18.5, histManeuver: 90, histFirepower: 82, massKg: 2660, maxDiveKmh: 760, thrustScale: 1.05, engine: 'Klimov VK-105PF-2 V12 (1,290 hp)', armament: '1× 20mm ShVAK, 2× 12.7mm UBS', dir: 'yak3', acPath: 'yak3/Models/yak3.ac' },
  { id: 'il2_shturmovik', slug: 'il2-shturmovik', name: 'Il-2M3 Shturmovik', designation: 'Ilyushin Il-2M3 Shturmovik', nation: 'USSR', year: 1943, br: '3.0', rank: 2, col: 1, prev: null, role: 'Armored Attacker', roleClass: 'heavy_fighter', gearType: 'taildragger', audioProfile: 'soviet_inline', unlocked: true, histMaxKmh: 414, histClimbMs: 10.4, histManeuver: 60, histFirepower: 90, massKg: 6160, maxDiveKmh: 580, thrustScale: 0.9, engine: 'Mikulin AM-38F V12 (1,720 hp)', armament: '2× 23mm VYa-23, 2× 7.62mm, 600 kg Bombs', dir: 'IL-2', acPath: 'IL-2/Models/il2.ac' },
  { id: 'sb2_tupolev', slug: 'sb2-tupolev', name: 'SB-2M-103', designation: 'Tupolev SB-2bis-M103', nation: 'USSR', year: 1938, br: '1.7', rank: 1, col: 2, prev: null, role: 'Fast Medium Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'soviet_inline', unlocked: false, rpCost: 190, histMaxKmh: 450, histClimbMs: 8.1, histManeuver: 52, histFirepower: 72, massKg: 6380, maxDiveKmh: 540, thrustScale: 0.84, engine: '2× Klimov M-103 V12 (1,920 hp)', armament: '4× 7.62mm ShKAS, 600 kg Bombs', dir: 'Tu-SB2bis-M103', acPath: 'Tu-SB2bis-M103/Models/tu-sb.ac' },
  { id: 'pe8_heavy', slug: 'pe8-heavy', name: 'Pe-8 (TB-7)', designation: 'Petlyakov Pe-8 Heavy Bomber', nation: 'USSR', year: 1941, br: '4.3', rank: 3, col: 2, prev: 'sb2_tupolev', role: 'Heavy Bomber', roleClass: 'bomber', gearType: 'taildragger', audioProfile: 'heavy_bomber', unlocked: true, histMaxKmh: 443, histClimbMs: 5.9, histManeuver: 34, histFirepower: 94, massKg: 35000, maxDiveKmh: 510, thrustScale: 0.76, engine: '4× Mikulin AM-35A (5,400 hp)', armament: '2× 20mm, 2× 12.7mm, FAB-5000 / 4,000 kg', dir: 'PE-8', acPath: 'PE-8/Models/pe8.ac' },
];

// Visual targetSpan cap so 30–55m heavy bombers/flying boats look colossal on the apron without overflowing
function computeTargetSpan(realSpanM, roleClass) {
  if (!Number.isFinite(realSpanM) || realSpanM <= 0) {
    return roleClass === 'bomber' || roleClass === 'patrol' ? 26 : 11.8;
  }
  return Number(Math.min(35.0, Math.max(9.0, realSpanM)).toFixed(2));
}

async function processAircraft(draco, spec) {
  const meta = await extractAircraftXmlMeta(spec.dir);
  const extPath = path.join(OUT_MODELS, `${spec.slug}.glb`);
  let extInfo = null;
  let mapCoord = ([x, y, z]) => [-z, y, x];

  if (spec.existing && fs.existsSync(extPath)) {
    // Still read exterior AC only to confirm mapCoord for cockpit alignment
    try {
      const acBuf = await fetchBufRetry(spec.acPath, 1);
      const acTxt = acBuf.toString('utf8');
      if (acTxt.startsWith('AC3D')) {
        const acDir = path.posix.dirname(spec.acPath);
        const parsed = parseAc3d(acTxt);
        let all = flattenObjects(parsed.root).filter((o) => !INTERIOR_SKIP_EXT_RE.test(o.name || ''));
        for (const extra of spec.extraBody || []) {
          try {
            const exBuf = await fetchBufRetry(`${acDir}/${extra}`, 1);
            const exTxt = exBuf.toString('utf8');
            if (exTxt.startsWith('AC3D')) {
              const ep = parseAc3d(exTxt);
              all.push(...flattenObjects(ep.root).filter((o) => !INTERIOR_SKIP_EXT_RE.test(o.name || '')));
            }
          } catch {}
        }
        all = sanitizeOutlierVertices(all);
        const det = detectMapCoord(all, spec.noseDir ?? null);
        mapCoord = det.mapCoord;
        const b = computeMappedBounds(all, mapCoord);
        extInfo = {
          bytes: fs.statSync(extPath).size,
          existing: true,
          spanM: Number(b.span.toFixed(2)),
          lengthM: Number(b.length.toFixed(2)),
          heightM: Number(b.height.toFixed(2)),
          propCount: 1,
          hasGear: true,
        };
      }
    } catch {
      extInfo = { bytes: fs.statSync(extPath).size, existing: true, spanM: 12.0, lengthM: 9.5, heightM: 3.4, propCount: 1, hasGear: true };
    }
  } else {
    extInfo = await convertExterior(draco, spec, meta);
    mapCoord = extInfo.mapCoord;
  }

  let cockpitInfo = null;
  try {
    cockpitInfo = await convertCockpit(draco, spec, mapCoord);
  } catch (err) {
    console.warn(`  COCKPIT WARN ${spec.id}: ${err.message}`);
  }

  // Convert FGAddon view n="0" [x-right, y-up, z-back] into our exterior mapCoord convention (-Z forward)
  const cockpitEye = meta.cockpitEyeRaw || null;
  const realSpan = extInfo?.spanM || 12.0;

  return {
    id: spec.id,
    slug: spec.slug,
    name: spec.name,
    designation: spec.designation,
    nation: spec.nation,
    year: spec.year,
    br: spec.br,
    rank: spec.rank,
    col: spec.col,
    prev: spec.prev,
    role: spec.role,
    roleClass: spec.roleClass,
    gearType: spec.gearType,
    audioProfile: spec.audioProfile,
    unlockedByDefault: Boolean(spec.unlocked),
    rpCost: spec.rpCost || 0,
    existing: Boolean(spec.existing),
    histMaxKmh: spec.histMaxKmh,
    histClimbMs: spec.histClimbMs,
    histManeuver: spec.histManeuver,
    histFirepower: spec.histFirepower,
    massKg: spec.massKg || meta.xmlMassKg || 4000,
    maxDiveKmh: spec.maxDiveKmh || Math.round(spec.histMaxKmh * 1.18),
    thrustScale: spec.thrustScale || 1.0,
    engine: spec.engine,
    armament: spec.armament,
    url: `./models/${spec.slug}.glb`,
    targetSpan: computeTargetSpan(realSpan, spec.roleClass),
    realSpanM: realSpan,
    lengthM: extInfo?.lengthM || 10,
    heightM: extInfo?.heightM || 3.5,
    exteriorBytes: extInfo?.bytes || 0,
    propCount: extInfo?.propCount || 1,
    hasNativeGear: Boolean(extInfo?.hasGear),
    cockpitUrl: cockpitInfo ? cockpitInfo.url : null,
    cockpitBytes: cockpitInfo ? cockpitInfo.bytes : 0,
    cockpitTris: cockpitInfo ? cockpitInfo.tris : 0,
    cockpitEyeRaw: cockpitEye,
    fgSource: spec.dir,
    author: meta.xmlAuthor || 'FlightGear FGAddon Contributors',
  };
}

async function main() {
  const only = process.argv.slice(2);
  console.log('=== FGAddon 1935-1946 Fleet, 3D Cockpit & Audio Harvester ===\n');
  const draco = await getDracoEncoder();
  const audioResults = await harvestAudioBanks();

  // Preserve previous manifest entries when running partial filter
  let existingMap = new Map();
  if (only.length && fs.existsSync(MANIFEST_PATH)) {
    const prev = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    for (const a of prev.aircraft || []) existingMap.set(a.id, a);
  }

  const queue = FLEET_SPECS.filter((s) => !only.length || only.some((f) => s.id.includes(f) || s.slug.includes(f)));
  const results = [];
  let cursor = 0;

  async function worker() {
    while (cursor < queue.length) {
      const idx = cursor++;
      const spec = queue[idx];
      try {
        const entry = await processAircraft(draco, spec);
        results.push(entry);
        const extKb = (entry.exteriorBytes / 1024).toFixed(0);
        const ckTag = entry.cockpitUrl ? `CK:${(entry.cockpitBytes / 1024).toFixed(0)}KB` : 'CK:generic';
        const flagTag = { USA: 'US', Germany: 'DE', 'Great Britain': 'GB', Japan: 'JP', USSR: 'SU' }[entry.nation] || 'XX';
        console.log(
          `OK   [${idx + 1}/${queue.length}] ${flagTag} ${entry.id.padEnd(20)} ${entry.roleClass.padEnd(13)} ${extKb.padStart(4)}KB  ${ckTag.padEnd(10)} span:${entry.realSpanM}m props:${entry.propCount}`
        );
      } catch (err) {
        console.warn(`SKIP [${idx + 1}/${queue.length}] ${spec.id.padEnd(20)} (${spec.dir}): ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  for (const r of results) existingMap.set(r.id, r);
  const aircraft = FLEET_SPECS.map((s) => existingMap.get(s.id)).filter(Boolean);

  const byNation = {};
  const byRole = {};
  let realCockpits = 0;
  let totalExtBytes = 0;
  let totalCkBytes = 0;
  for (const a of aircraft) {
    byNation[a.nation] = (byNation[a.nation] || 0) + 1;
    byRole[a.roleClass] = (byRole[a.roleClass] || 0) + 1;
    if (a.cockpitUrl) realCockpits += 1;
    if (!a.existing) totalExtBytes += a.exteriorBytes;
    totalCkBytes += a.cockpitBytes;
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    totals: {
      aircraft: aircraft.length,
      byNation,
      byRole,
      realCockpits,
      genericCockpits: aircraft.length - realCockpits,
      newExteriorMB: Number((totalExtBytes / 1048576).toFixed(2)),
      cockpitsMB: Number((totalCkBytes / 1048576).toFixed(2)),
    },
    audioBanks: audioResults,
    aircraft,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

  console.log('\n=== HARVEST SUMMARY ===');
  console.log(`Total aircraft: ${aircraft.length} | Real 3D cockpits: ${realCockpits} | Generic fallback: ${aircraft.length - realCockpits}`);
  console.log('By Nation:', byNation);
  console.log('By Role:', byRole);
  console.log(`New exteriors: ${manifest.totals.newExteriorMB} MB | Cockpits: ${manifest.totals.cockpitsMB} MB`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(path.join(ROOT, '.tmp_fgaddon'), { recursive: true, force: true }); } catch {}
  });
