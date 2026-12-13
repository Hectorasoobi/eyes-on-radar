// Self-contained FlightGear (GPLv2) AC3D (.ac + .png) -> glTF 2.0 Binary (.glb) converter
// Generates all 5 1940s Luftwaffe aircraft + SC250 bomb in public/models/.
// Zero external npm packages required (uses Node built-ins + Windows System.Drawing for 512px PNG resize).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_MODELS = path.join(ROOT, 'public', 'models');
const OUT_PROPS = path.join(OUT_MODELS, 'props');
const SCRATCH_DIR = path.join(
  'C:/Users/sarpg/.gemini/antigravity/brain/78633f95-6739-4ac2-9da3-1206f80e1ebf/scratch/fg_build'
);
fs.mkdirSync(OUT_MODELS, { recursive: true });
fs.mkdirSync(OUT_PROPS, { recursive: true });
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const textCache = new Map();
const bufCache = new Map();

async function fetchText(url) {
  if (textCache.has(url)) return textCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const txt = await res.text();
  textCache.set(url, txt);
  return txt;
}

async function fetchBuffer(url) {
  if (bufCache.has(url)) return bufCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  bufCache.set(url, buf);
  return buf;
}

function resizePngBatch(jobs) {
  if (jobs.length === 0) return;
  const psLines = [
    'Add-Type -AssemblyName System.Drawing',
    '$items = @(',
    ...jobs.map(
      ({ src, dst, maxDim }) =>
        `  @{ src='${src.replace(/'/g, "''")}'; dst='${dst.replace(/'/g, "''")}'; maxDim=${maxDim} }`
    ),
    ')',
    'foreach ($it in $items) {',
    '  $bmp = [System.Drawing.Bitmap]::FromFile($it.src)',
    '  $m = [Math]::Max($bmp.Width, $bmp.Height)',
    '  if ($m -gt $it.maxDim) {',
    '    $scale = $it.maxDim / $m',
    '    $nw = [Math]::Max(32, [int][Math]::Round($bmp.Width * $scale))',
    '    $nh = [Math]::Max(32, [int][Math]::Round($bmp.Height * $scale))',
    '    $out = New-Object System.Drawing.Bitmap($nw, $nh)',
    '    $g = [System.Drawing.Graphics]::FromImage($out)',
    '    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '    $g.DrawImage($bmp, 0, 0, $nw, $nh)',
    '    $g.Dispose()',
    '    $out.Save($it.dst, [System.Drawing.Imaging.ImageFormat]::Png)',
    '    $out.Dispose()',
    '  } else {',
    '    $bmp.Save($it.dst, [System.Drawing.Imaging.ImageFormat]::Png)',
    '  }',
    '  $bmp.Dispose()',
    '}',
  ];
  const psFile = path.join(SCRATCH_DIR, 'resize_tex.ps1');
  fs.writeFileSync(psFile, psLines.join('\r\n'), 'utf8');
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile], {
    stdio: 'inherit',
  });
}

// Parse AC3D hierarchy recursively, accumulating `loc` transforms
function parseAc3d(text) {
  const lines = text.split(/\r?\n/);
  let cursor = 0;

  const acMaterials = [];
  while (cursor < lines.length) {
    const line = lines[cursor].trim();
    if (line.startsWith('MATERIAL ')) {
      acMaterials.push(parseAcMaterial(line));
      cursor += 1;
    } else if (line.startsWith('OBJECT ')) {
      break;
    } else {
      cursor += 1;
    }
  }

  function nextLine() {
    while (cursor < lines.length) {
      const l = lines[cursor].trim();
      cursor += 1;
      if (l.length > 0) return l;
    }
    return null;
  }

  function parseObject(parentLoc = [0, 0, 0]) {
    const header = nextLine();
    if (!header || !header.startsWith('OBJECT ')) return null;
    const obj = {
      type: header.slice(7).trim(),
      name: '',
      texture: '',
      loc: [0, 0, 0],
      rot: null,
      vertices: [],
      surfaces: [],
      children: [],
    };

    while (cursor < lines.length) {
      const l = lines[cursor].trim();
      if (!l) {
        cursor += 1;
        continue;
      }

      if (l.startsWith('name ')) {
        cursor += 1;
        obj.name = l.slice(5).trim().replace(/^"|"$/g, '');
      } else if (l.startsWith('texture ')) {
        cursor += 1;
        obj.texture = l.slice(8).trim().replace(/^"|"$/g, '');
      } else if (l.startsWith('loc ')) {
        cursor += 1;
        obj.loc = l.slice(4).trim().split(/\s+/).map(Number);
      } else if (l.startsWith('rot ')) {
        cursor += 1;
        obj.rot = l.slice(4).trim().split(/\s+/).map(Number);
      } else if (l.startsWith('crease ') || l.startsWith('texrep ') || l.startsWith('texoff ') || l.startsWith('subdiv ') || l.startsWith('url ') || l.startsWith('hidden') || l.startsWith('locked') || l.startsWith('folded')) {
        cursor += 1;
      } else if (l.startsWith('data ')) {
        cursor += 1;
        // data byte count may precede arbitrary text lines
        const bytes = Number(l.slice(5).trim());
        let read = 0;
        while (cursor < lines.length && read < bytes) {
          read += lines[cursor].length + 1;
          cursor += 1;
        }
      } else if (l.startsWith('numvert ')) {
        cursor += 1;
        const count = Number(l.slice(8).trim());
        const wx = parentLoc[0] + obj.loc[0];
        const wy = parentLoc[1] + obj.loc[1];
        const wz = parentLoc[2] + obj.loc[2];
        for (let i = 0; i < count; i += 1) {
          const vl = lines[cursor]?.trim() || '0 0 0';
          cursor += 1;
          const [vx, vy, vz] = vl.split(/\s+/).map(Number);
          if (obj.rot) {
            const r = obj.rot;
            const rx = r[0] * vx + r[1] * vy + r[2] * vz;
            const ry = r[3] * vx + r[4] * vy + r[5] * vz;
            const rz = r[6] * vx + r[7] * vy + r[8] * vz;
            obj.vertices.push([rx + wx, ry + wy, rz + wz]);
          } else {
            obj.vertices.push([vx + wx, vy + wy, vz + wz]);
          }
        }
      } else if (l.startsWith('numsurf ')) {
        cursor += 1;
        const sc = Number(l.slice(8).trim());
        for (let s = 0; s < sc; s += 1) {
          let flags = 0;
          let matIdx = 0;
          const refs = [];
          while (cursor < lines.length) {
            const sl = lines[cursor].trim();
            if (!sl) {
              cursor += 1;
              continue;
            }
            if (sl.startsWith('SURF ')) {
              cursor += 1;
              flags = parseInt(sl.slice(5).trim(), 16);
            } else if (sl.startsWith('mat ')) {
              cursor += 1;
              matIdx = Number(sl.slice(4).trim());
            } else if (sl.startsWith('refs ')) {
              cursor += 1;
              const rc = Number(sl.slice(5).trim());
              for (let k = 0; k < rc; k += 1) {
                const rl = lines[cursor]?.trim() || '0 0 0';
                cursor += 1;
                const [vi, u, v] = rl.split(/\s+/).map(Number);
                refs.push({ vi, u: Number.isFinite(u) ? u : 0, v: Number.isFinite(v) ? v : 0 });
              }
              break;
            } else {
              break;
            }
          }
          // Skip polyline/closed-line surfaces (types 1 & 2) or <3 vertices
          const surfType = flags & 0x0f;
          if (surfType === 0 && refs.length >= 3) {
            obj.surfaces.push({ flags, matIdx, refs });
          }
        }
      } else if (l.startsWith('kids ')) {
        cursor += 1;
        const kc = Number(l.slice(5).trim());
        const childLoc = [
          parentLoc[0] + obj.loc[0],
          parentLoc[1] + obj.loc[1],
          parentLoc[2] + obj.loc[2],
        ];
        for (let k = 0; k < kc; k += 1) {
          const ch = parseObject(childLoc);
          if (ch) obj.children.push(ch);
        }
        break;
      } else {
        cursor += 1;
      }
    }
    return obj;
  }

  const root = parseObject([0, 0, 0]);
  return { materials: acMaterials, root };
}

function parseAcMaterial(line) {
  const nameMatch = line.match(/^MATERIAL\s+"([^"]*)"/);
  const rgbMatch = line.match(/\brgb\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)/);
  const transMatch = line.match(/\btrans\s+([\d.eE+-]+)/);
  return {
    name: nameMatch ? nameMatch[1] : 'mat',
    rgb: rgbMatch ? [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])] : [1, 1, 1],
    trans: transMatch ? Number(transMatch[1]) : 0,
  };
}

function flattenObjects(node, out = []) {
  if (!node) return out;
  if (node.type === 'poly' && node.vertices.length > 0 && node.surfaces.length > 0) {
    out.push(node);
  }
  for (const ch of node.children) flattenObjects(ch, out);
  return out;
}

// Builds geometry buffers split by (materialKey = textureName + "::" + matIdx) for a subset of objects
function buildMeshPrimitives(
  objects,
  acMaterials,
  mapCoord,
  { resolveTex, isGlassObj, centerPivot = false, hubObjs = null }
) {
  const buckets = new Map();

  for (const obj of objects) {
    const rawTex = obj.texture ? path.basename(obj.texture) : '';
    const texKey = resolveTex ? resolveTex(rawTex, obj) : rawTex;
    const forceGlass = isGlassObj ? isGlassObj(obj) : false;

    for (const surf of obj.surfaces) {
      const m = acMaterials[surf.matIdx] || { rgb: [1, 1, 1], trans: 0 };
      const isTransparent = forceGlass || m.trans > 0.05;
      const bucketKey = isTransparent ? 'GLASS_MAT' : `${texKey}::${surf.matIdx}`;

      if (!buckets.has(bucketKey)) {
        buckets.set(bucketKey, {
          texKey: isTransparent ? '' : texKey,
          acMat: m,
          isGlass: forceGlass,
          positions: [],
          normals: [],
          uvs: [],
          indices: [],
          vertOffset: 0,
        });
      }
      const b = buckets.get(bucketKey);

      const verts = [];
      for (const r of surf.refs) {
        const p = obj.vertices[r.vi];
        if (!p) continue;
        verts.push({ pos: mapCoord(p), u: r.u, v: 1.0 - r.v });
      }
      if (verts.length < 3) continue;

      // Compute face normal
      const v0 = verts[0].pos;
      const v1 = verts[1].pos;
      const v2 = verts[2].pos;
      const ax = v1[0] - v0[0];
      const ay = v1[1] - v0[1];
      const az = v1[2] - v0[2];
      const bx = v2[0] - v0[0];
      const by = v2[1] - v0[1];
      const bz = v2[2] - v0[2];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const base = b.vertOffset;
      for (const vt of verts) {
        b.positions.push(vt.pos[0], vt.pos[1], vt.pos[2]);
        b.normals.push(nx, ny, nz);
        b.uvs.push(vt.u, vt.v);
        b.vertOffset += 1;
      }
      for (let i = 1; i < verts.length - 1; i += 1) {
        b.indices.push(base, base + i, base + i + 1);
      }
    }
  }

  // Average shared vertex normals inside each bucket for clean curved fuselage shading
  for (const b of buckets.values()) {
    const spatial = new Map();
    for (let i = 0; i < b.vertOffset; i += 1) {
      const x = Math.round(b.positions[i * 3] * 1000);
      const y = Math.round(b.positions[i * 3 + 1] * 1000);
      const z = Math.round(b.positions[i * 3 + 2] * 1000);
      const k = `${x},${y},${z}`;
      let acc = spatial.get(k);
      if (!acc) {
        acc = [0, 0, 0, []];
        spatial.set(k, acc);
      }
      acc[0] += b.normals[i * 3];
      acc[1] += b.normals[i * 3 + 1];
      acc[2] += b.normals[i * 3 + 2];
      acc[3].push(i);
    }
    for (const [sx, sy, sz, list] of spatial.values()) {
      const len = Math.hypot(sx, sy, sz) || 1;
      const nx = sx / len;
      const ny = sy / len;
      const nz = sz / len;
      for (const i of list) {
        b.normals[i * 3] = nx;
        b.normals[i * 3 + 1] = ny;
        b.normals[i * 3 + 2] = nz;
      }
    }
  }

  let pivotTranslation = [0, 0, 0];
  if (centerPivot && buckets.size > 0) {
    let minZ = 1e9, maxZ = -1e9;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const b of buckets.values()) {
      for (let i = 0; i < b.vertOffset; i += 1) {
        const x = b.positions[i * 3];
        const y = b.positions[i * 3 + 1];
        const z = b.positions[i * 3 + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    let cx = (minX + maxX) * 0.5;
    let cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // For 3-blade/asymmetrical rotors, anchor spin X/Y strictly to the spinner hub center
    if (hubObjs && hubObjs.length > 0) {
      let hMinX = 1e9, hMaxX = -1e9, hMinY = 1e9, hMaxY = -1e9;
      for (const ho of hubObjs) {
        for (const v of ho.vertices) {
          const [hx, hy] = mapCoord(v);
          if (hx < hMinX) hMinX = hx; if (hx > hMaxX) hMaxX = hx;
          if (hy < hMinY) hMinY = hy; if (hy > hMaxY) hMaxY = hy;
        }
      }
      if (hMinX < hMaxX && hMinY < hMaxY) {
        cx = (hMinX + hMaxX) * 0.5;
        cy = (hMinY + hMaxY) * 0.5;
      }
    }

    pivotTranslation = [cx, cy, cz];
    for (const b of buckets.values()) {
      for (let i = 0; i < b.vertOffset; i += 1) {
        b.positions[i * 3] -= cx;
        b.positions[i * 3 + 1] -= cy;
        b.positions[i * 3 + 2] -= cz;
      }
    }
  }

  return { buckets: [...buckets.values()], pivotTranslation };
}

function packGlb({ groups, texBuffers }) {
  const binChunks = [];
  let binByteOffset = 0;
  const bufferViews = [];
  const accessors = [];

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

  // Embed ONLY PNG textures actually referenced by this GLB's materials
  const usedTexKeys = new Set();
  for (const grp of groups) {
    for (const b of grp.buckets || []) {
      if (!b.isGlass && b.texKey && texBuffers.has(b.texKey)) {
        usedTexKeys.add(b.texKey);
      }
    }
  }

  const images = [];
  const textures = [];
  const texNameToIndex = new Map();
  const samplers = [
    {
      magFilter: 9728, // NEAREST
      minFilter: 9728, // NEAREST
      wrapS: 10497,
      wrapT: 10497,
    },
  ];

  for (const texName of usedTexKeys) {
    const pngBuf = texBuffers.get(texName);
    const viewIdx = appendBuffer(pngBuf, undefined);
    const imgIdx = images.length;
    images.push({ bufferView: viewIdx, mimeType: 'image/png' });
    const tIdx = textures.length;
    textures.push({ sampler: 0, source: imgIdx });
    texNameToIndex.set(texName, tIdx);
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
      const idxArr = useUint32 ? new Uint32Array(b.indices) : new Uint16Array(b.indices);

      let minX = 1e9, minY = 1e9, minZ = 1e9;
      let maxX = -1e9, maxY = -1e9, maxZ = -1e9;
      for (let i = 0; i < b.vertOffset; i += 1) {
        const x = posArr[i * 3];
        const y = posArr[i * 3 + 1];
        const z = posArr[i * 3 + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }

      const posView = appendBuffer(Buffer.from(posArr.buffer), 34962);
      const normView = appendBuffer(Buffer.from(normArr.buffer), 34962);
      const uvView = appendBuffer(Buffer.from(uvArr.buffer), 34962);
      const idxView = appendBuffer(Buffer.from(idxArr.buffer), 34963);

      const posAcc = accessors.length;
      accessors.push({
        bufferView: posView,
        componentType: 5126,
        count: b.vertOffset,
        type: 'VEC3',
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
      });
      const normAcc = accessors.length;
      accessors.push({
        bufferView: normView,
        componentType: 5126,
        count: b.vertOffset,
        type: 'VEC3',
      });
      const uvAcc = accessors.length;
      accessors.push({
        bufferView: uvView,
        componentType: 5126,
        count: b.vertOffset,
        type: 'VEC2',
      });
      const idxAcc = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: useUint32 ? 5125 : 5123,
        count: b.indices.length,
        type: 'SCALAR',
      });

      // Resolve glTF Material
      const matSig = b.isGlass
        ? 'GLASS'
        : `${b.texKey}|${b.acMat.rgb.map((v) => v.toFixed(2)).join(',')}|${b.acMat.trans.toFixed(2)}`;
      let matIndex = matCache.get(matSig);
      if (matIndex === undefined) {
        matIndex = materials.length;
        if (b.isGlass) {
          materials.push({
            name: 'CanopyGlass',
            pbrMetallicRoughness: {
              baseColorFactor: [0.18, 0.27, 0.34, 0.45],
              metallicFactor: 0.12,
              roughnessFactor: 0.25,
            },
            alphaMode: 'BLEND',
            doubleSided: true,
          });
        } else {
          const hasTex = b.texKey && texNameToIndex.has(b.texKey);
          const col = hasTex
            ? [1, 1, 1, 1]
            : [b.acMat.rgb[0], b.acMat.rgb[1], b.acMat.rgb[2], Math.max(0.15, 1 - b.acMat.trans)];
          const matDef = {
            name: b.texKey || b.acMat.name || `mat_${matIndex}`,
            pbrMetallicRoughness: {
              baseColorFactor: col,
              metallicFactor: 0.08,
              roughnessFactor: 0.88,
              ...(hasTex ? { baseColorTexture: { index: texNameToIndex.get(b.texKey) } } : {}),
            },
            ...(b.acMat.trans > 0.05 ? { alphaMode: 'BLEND' } : {}),
            doubleSided: true,
          };
          materials.push(matDef);
        }
        matCache.set(matSig, matIndex);
      }

      primitives.push({
        attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc },
        indices: idxAcc,
        material: matIndex,
      });
    }

    if (primitives.length > 0) {
      const meshIdx = meshes.length;
      meshes.push({ name: grp.name, primitives });
      const nodeIdx = nodes.length;
      const nodeDef = { name: grp.name, mesh: meshIdx };
      if (grp.translation && (grp.translation[0] || grp.translation[1] || grp.translation[2])) {
        nodeDef.translation = grp.translation;
      }
      nodes.push(nodeDef);
      rootChildren.push(nodeIdx);
    }
  }

  const rootNodeIdx = nodes.length;
  nodes.push({ name: 'AircraftRoot', children: rootChildren });

  const gltfJson = {
    asset: { version: '2.0', generator: 'EyesOnRadar AC3D-to-GLB' },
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

  return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]);
}

async function prepareTextures(texSources) {
  const resizeJobs = [];
  const outFiles = new Map();

  for (const [key, { url, maxDim = 512 }] of Object.entries(texSources)) {
    const rawPath = path.join(SCRATCH_DIR, `raw_${key}.png`);
    const dstPath = path.join(SCRATCH_DIR, `opt_${key}.png`);
    const buf = await fetchBuffer(url);
    fs.writeFileSync(rawPath, buf);
    resizeJobs.push({ src: rawPath, dst: dstPath, maxDim });
    outFiles.set(key, dstPath);
  }

  resizePngBatch(resizeJobs);

  const result = new Map();
  for (const [key, dstPath] of outFiles.entries()) {
    result.set(key, fs.readFileSync(dstPath));
  }
  return result;
}

function createAircraftBuilder(cfg) {
  return async () => {
    const acTxt = await fetchText(cfg.acUrl);
    const parsed = parseAc3d(acTxt);
    const allObjs = flattenObjects(parsed.root);

    let extraObjs = [];
    if (cfg.extraAc) {
      const extraTxt = await fetchText(cfg.extraAc.url);
      const extraParsed = parseAc3d(extraTxt);
      const rawExtra = flattenObjects(extraParsed.root).filter((o) =>
        cfg.extraAc.includeNames.has(o.name)
      );
      const [ox, oy, oz] = cfg.extraAc.offset;
      for (const o of rawExtra) {
        extraObjs.push({
          ...o,
          vertices: o.vertices.map(([x, y, z]) => [x + ox, y + oy, z + oz]),
          surfaces: o.surfaces.map((s) => ({ ...s, matIdx: 0 })),
        });
      }
    }

    const combined = [...allObjs.filter((o) => !cfg.excludeNames?.(o.name)), ...extraObjs];

    // Determine nose orientation in AC3D X axis so nose ALWAYS maps strictly to -Z in glTF!
    let allMinX = 1e9, allMaxX = -1e9;
    let noseXSum = 0, noseCount = 0;
    for (const o of combined) {
      let cx = 0;
      for (const [x] of o.vertices) {
        if (x < allMinX) allMinX = x;
        if (x > allMaxX) allMaxX = x;
        cx += x;
      }
      cx /= o.vertices.length || 1;
      if (cfg.noseDetector(o.name)) {
        noseXSum += cx;
        noseCount += 1;
      }
    }
    const midX = (allMinX + allMaxX) * 0.5;
    const noseAvgX = noseCount > 0 ? noseXSum / noseCount : allMinX;
    const noseIsNegX = noseAvgX < midX;

    // +Y remains +Y; both mappings preserve right-handed det = +1!
    const mapCoord = noseIsNegX
      ? ([x, y, z]) => [-z, y, x]
      : ([x, y, z]) => [z, y, -x];

    const propObjs = combined.filter((o) => cfg.isProp?.(o.name));
    const propRearObjs = combined.filter((o) => cfg.isPropRear?.(o.name));
    const gearObjs = combined.filter(
      (o) => !cfg.isProp?.(o.name) && !cfg.isPropRear?.(o.name) && cfg.isGear?.(o.name)
    );
    const bodyObjs = combined.filter(
      (o) =>
        !cfg.isProp?.(o.name) &&
        !cfg.isPropRear?.(o.name) &&
        !cfg.isGear?.(o.name)
    );

    const buildOpts = {
      resolveTex: cfg.resolveTex,
      isGlassObj: cfg.isGlassObj,
    };

    const groups = [];
    const bodyBuilt = buildMeshPrimitives(bodyObjs, parsed.materials, mapCoord, {
      ...buildOpts,
      centerPivot: false,
    });
    groups.push({ name: 'airframe', ...bodyBuilt });

    if (gearObjs.length > 0) {
      const gearBuilt = buildMeshPrimitives(gearObjs, parsed.materials, mapCoord, {
        ...buildOpts,
        centerPivot: false,
      });
      groups.push({ name: 'gear', ...gearBuilt });
    }
    if (propObjs.length > 0) {
      const hubObjs = cfg.isSpinnerHub ? combined.filter((o) => cfg.isSpinnerHub(o.name)) : null;
      const propBuilt = buildMeshPrimitives(propObjs, parsed.materials, mapCoord, {
        ...buildOpts,
        centerPivot: true,
        hubObjs,
      });
      groups.push({
        name: 'propeller',
        buckets: propBuilt.buckets,
        translation: propBuilt.pivotTranslation,
      });
    }
    if (propRearObjs.length > 0) {
      const hubRearObjs = cfg.isSpinnerHubRear
        ? combined.filter((o) => cfg.isSpinnerHubRear(o.name))
        : null;
      const propRearBuilt = buildMeshPrimitives(propRearObjs, parsed.materials, mapCoord, {
        ...buildOpts,
        centerPivot: true,
        hubObjs: hubRearObjs,
      });
      groups.push({
        name: 'propeller_rear',
        buckets: propRearBuilt.buckets,
        translation: propRearBuilt.pivotTranslation,
      });
    }

    const glbBuf = packGlb({ groups, texBuffers: cfg.texBuffers });
    const outPath = path.join(OUT_MODELS, cfg.outFile);
    fs.writeFileSync(outPath, glbBuf);

    // Log sanity bounds in glTF coordinates
    let minZ = 1e9, maxZ = -1e9, minX = 1e9, maxX = -1e9;
    for (const o of bodyObjs) {
      for (const v of o.vertices) {
        const [gx, , gz] = mapCoord(v);
        if (gz < minZ) minZ = gz;
        if (gz > maxZ) maxZ = gz;
        if (gx < minX) minX = gx;
        if (gx > maxX) maxX = gx;
      }
    }
    console.log(
      `BUILT ${cfg.outFile.padEnd(20)} | ${Math.round(glbBuf.length / 1024)}KB | nose:${noseIsNegX ? '-X' : '+X'} | X:[${minX.toFixed(2)}..${maxX.toFixed(2)}] Z:[${minZ.toFixed(2)}..${maxZ.toFixed(2)}]`
    );
  };
}

async function buildAll() {
  console.log('Downloading & optimizing 1940s Luftwaffe textures...');
  const texBuffers = await prepareTextures({
    bf109_camo: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/bf109/master/Models/Liveries/bf109g-1.png',
      maxDim: 512,
    },
    bf109_vdm: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/bf109/master/Models/VDM.png',
      maxDim: 256,
    },
    fw190_camo: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/fw190/master/Models/fw190-1.png',
      maxDim: 512,
    },
    fw190_misc: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/fw190/master/Models/misc.png',
      maxDim: 256,
    },
    fw190_metal: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/fw190/master/Models/metal.png',
      maxDim: 256,
    },
    fw190_panels: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/fw190/master/Models/panels.png',
      maxDim: 256,
    },
    ju87_camo: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/Ju-87/master/Models/Liveries/1024x1024/S7-BH.png',
      maxDim: 512,
    },
    do335_camo: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/DO-335/master/Models/Liveries/1024x1024/Do335.png',
      maxDim: 512,
    },
    me262_camo: {
      url: 'https://raw.githubusercontent.com/FGMEMBERS/ME-262/master/Models/texture.png',
      maxDim: 512,
    },
  });

  const builders = [
    createAircraftBuilder({
      outFile: 'bf109-g14.glb',
      acUrl: 'https://raw.githubusercontent.com/FGMEMBERS/bf109/master/Models/bf109g14.ac',
      extraAc: {
        url: 'https://raw.githubusercontent.com/FGMEMBERS/bf109/master/Models/vdm.ac',
        includeNames: new Set(['Prop1', 'Prop2', 'Prop3']),
        offset: [-4.2, 0.04185, 0.0],
      },
      texBuffers,
      noseDetector: (n) => /prophub/i.test(n),
      excludeNames: (n) => /^(Circle\.006|Plane)$/i.test(n),
      isProp: (n) => /^Prop[123]$/i.test(n),
      isSpinnerHub: (n) => /^prophub$/i.test(n),
      isGear: (n) => /(gear|wheel)/i.test(n),
      isGlassObj: (o) => /(glass|canopyglass)/i.test(o.name) && !o.texture,
      resolveTex: (raw) => (raw === 'VDM.png' ? 'bf109_vdm' : raw ? 'bf109_camo' : ''),
    }),

    createAircraftBuilder({
      outFile: 'fw190-a8.glb',
      acUrl: 'https://raw.githubusercontent.com/FGMEMBERS/fw190/master/Models/fw190a8.ac',
      texBuffers,
      noseDetector: (n) => /^(prophub|Prop|enginefront)$/i.test(n),
      excludeNames: (n) => /^Cube\.007$/i.test(n),
      isProp: (n) => /^(Prop|prophub)$/i.test(n),
      isSpinnerHub: (n) => /^prophub$/i.test(n),
      isGear: (n) => /(gear|wheel|stopwheel)/i.test(n),
      isGlassObj: (o) => /(glass|canopyglass)/i.test(o.name) && !o.texture,
      resolveTex: (raw) => {
        if (raw === 'fw190-1.png') return 'fw190_camo';
        if (raw === 'misc.png') return 'fw190_misc';
        if (raw === 'panels.png') return 'fw190_panels';
        if (raw === 'metal.png' || raw === 'metalshader.png') return 'fw190_metal';
        return '';
      },
    }),

    createAircraftBuilder({
      outFile: 'ju87-stuka.glb',
      acUrl: 'https://raw.githubusercontent.com/FGMEMBERS/Ju-87/master/Models/ju87.ac',
      texBuffers,
      noseDetector: (n) => /^(bol|helice)$/i.test(n),
      excludeNames: (n) => /(propblur|propdisc)/i.test(n),
      isProp: (n) => /^(helice|bol)$/i.test(n),
      isSpinnerHub: (n) => /^bol$/i.test(n),
      isGear: () => false, // Fixed spatted landing gear stays down in flight!
      isGlassObj: (o) => /(verrieretransp|vitres)/i.test(o.name),
      resolveTex: (raw) => (raw ? 'ju87_camo' : ''),
    }),

    createAircraftBuilder({
      outFile: 'do335-pfeil.glb',
      acUrl: 'https://raw.githubusercontent.com/FGMEMBERS/DO-335/master/Models/do335.ac',
      texBuffers,
      noseDetector: (n) => /^(bolA|heliceA|entreeAV)$/i.test(n),
      excludeNames: (n) => /(propblur|propdisc)/i.test(n),
      isProp: (n) => /^(heliceA|bolA)$/i.test(n),
      isSpinnerHub: (n) => /^bolA$/i.test(n),
      isPropRear: (n) => /^(heliceB|bolB)$/i.test(n),
      isSpinnerHubRear: (n) => /^bolB$/i.test(n),
      isGear: (n) => /(roue|axe|porte|articule)/i.test(n),
      isGlassObj: (o) => /(verriere2|vitres)/i.test(o.name),
      resolveTex: (raw) => (raw ? 'do335_camo' : ''),
    }),

    createAircraftBuilder({
      outFile: 'me262-schwalbe.glb',
      acUrl: 'https://raw.githubusercontent.com/FGMEMBERS/ME-262/master/Models/me262.ac',
      texBuffers,
      noseDetector: (n) => /^roueA$/i.test(n),
      excludeNames: () => false,
      isProp: () => false,
      isGear: (n) => /(roue|axe|porte)/i.test(n),
      isGlassObj: (o) => /^verriere/i.test(o.name) && !o.texture,
      resolveTex: (raw) => (raw ? 'me262_camo' : ''),
    }),

    // SC250 WWII German Bomb prop
    async () => {
      const txt = await fetchText(
        'https://raw.githubusercontent.com/FGMEMBERS/bf109/master/Models/sc250.ac'
      );
      const parsed = parseAc3d(txt);
      const objs = flattenObjects(parsed.root);
      const built = buildMeshPrimitives(
        objs,
        parsed.materials,
        ([x, y, z]) => [-z, y, x],
        {}
      );
      const glbBuf = packGlb({
        groups: [{ name: 'sc250', ...built }],
        texBuffers: new Map(),
      });
      fs.writeFileSync(path.join(OUT_PROPS, 'sc250-bomb.glb'), glbBuf);
      console.log(`BUILT props/sc250-bomb.glb | ${Math.round(glbBuf.length / 1024)}KB`);
    },
  ];

  for (const run of builders) {
    await run();
  }
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
