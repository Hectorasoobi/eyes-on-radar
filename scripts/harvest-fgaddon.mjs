// Self-contained FGAddon Harvester (GNU GPL v2+)
// Pulls ONLY from https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/
// 1. Converts weather + WW2 battle audio (.wav -> compact mono .mp3 via ffmpeg)
// 2. Downloads & resizes historical WW2 livery PNGs (max 256px for PS1 clarity)
// 3. Converts iconic Allied WW2 AC3D (.ac) aircraft into .glb in public/models/

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FG = 'https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/';
const ROOT = process.cwd();
const OUT_AUDIO = path.join(ROOT, 'public', 'audio');
const OUT_LIVERIES = path.join(ROOT, 'public', 'textures', 'liveries');
const OUT_MODELS = path.join(ROOT, 'public', 'models');
const TMP_DIR = path.join(ROOT, '.tmp_fgaddon');

fs.mkdirSync(OUT_AUDIO, { recursive: true });
fs.mkdirSync(OUT_LIVERIES, { recursive: true });
fs.mkdirSync(OUT_MODELS, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

export async function fetchBuffer(relPath) {
  const url = relPath.startsWith('http') ? relPath : `${FG}${relPath}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchFirstValidBuffer(candidates, validator) {
  let lastErr = null;
  for (const rel of candidates) {
    try {
      const buf = await fetchBuffer(rel);
      if (validator(buf)) return { rel, buf };
      lastErr = new Error(`Validation failed for ${rel} (${buf.length} bytes)`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('All candidates failed');
}

function isValidWav(buf) {
  return (
    buf &&
    buf.length > 10240 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  );
}

export function isValidPng(buf) {
  return (
    buf &&
    buf.length > 10240 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  );
}

export function resizePngBatch(jobs) {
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
    '  try {',
    '    $bmp = [System.Drawing.Bitmap]::FromFile($it.src)',
    '    $m = [Math]::Max($bmp.Width, $bmp.Height)',
    '    if ($m -gt $it.maxDim) {',
    '      $scale = $it.maxDim / $m',
    '      $nw = [Math]::Max(32, [int][Math]::Round($bmp.Width * $scale))',
    '      $nh = [Math]::Max(32, [int][Math]::Round($bmp.Height * $scale))',
    '      $out = New-Object System.Drawing.Bitmap($nw, $nh)',
    '      $g = [System.Drawing.Graphics]::FromImage($out)',
    '      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '      $g.DrawImage($bmp, 0, 0, $nw, $nh)',
    '      $g.Dispose()',
    '      $out.Save($it.dst, [System.Drawing.Imaging.ImageFormat]::Png)',
    '      $out.Dispose()',
    '    } else {',
    '      $bmp.Save($it.dst, [System.Drawing.Imaging.ImageFormat]::Png)',
    '    }',
    '    $bmp.Dispose()',
    '  } catch {',
    '    Write-Warning "Resize failed for $($it.src): $_"',
    '  }',
    '}',
  ];
  const psFile = path.join(TMP_DIR, 'resize_fg.ps1');
  fs.writeFileSync(psFile, psLines.join('\r\n'), 'utf8');
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile], {
    stdio: 'inherit',
  });
}

// --- AC3D Parser + GLB Packer (matching scripts/build-luftwaffe-models.mjs) ---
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

export function parseAc3d(text) {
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
      } else if (
        l.startsWith('crease ') ||
        l.startsWith('texrep ') ||
        l.startsWith('texoff ') ||
        l.startsWith('subdiv ') ||
        l.startsWith('url ') ||
        l.startsWith('hidden') ||
        l.startsWith('locked') ||
        l.startsWith('folded')
      ) {
        cursor += 1;
      } else if (l.startsWith('data ')) {
        cursor += 1;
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

export function flattenObjects(node, out = []) {
  if (!node) return out;
  if (node.type === 'poly' && node.vertices.length > 0 && node.surfaces.length > 0) {
    out.push(node);
  }
  for (const ch of node.children) flattenObjects(ch, out);
  return out;
}

export function buildMeshPrimitives(
  objects,
  acMaterials,
  mapCoord,
  { resolveTex, isGlassObj, centerPivot = false }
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
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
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

export function packGlb({ groups, texBuffers }) {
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
  const samplers = [{ magFilter: 9728, minFilter: 9728, wrapS: 10497, wrapT: 10497 }];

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
      accessors.push({ bufferView: normView, componentType: 5126, count: b.vertOffset, type: 'VEC3' });
      const uvAcc = accessors.length;
      accessors.push({ bufferView: uvView, componentType: 5126, count: b.vertOffset, type: 'VEC2' });
      const idxAcc = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: useUint32 ? 5125 : 5123,
        count: b.indices.length,
        type: 'SCALAR',
      });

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
    asset: { version: '2.0', generator: 'EyesOnRadar FGAddon Harvester' },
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

async function harvestAudio() {
  console.log('\n--- 1A. HARVESTING FGADDON AUDIO ---');
  const jobs = [
    {
      out: 'rain_storm.mp3',
      candidates: ['707/Sounds/rain.wav', 'B-17/Sounds/rain_canopy.wav', 'Avro-Lancaster/Sounds/rain_canopy.wav'],
      ffmpegArgs: ['-t', '8', '-ac', '1', '-ar', '22050', '-b:a', '72k', '-af', 'afade=t=in:st=0:d=0.15,afade=t=out:st=7.8:d=0.2'],
    },
    {
      out: 'thunder.mp3',
      candidates: ['f-14b/Sounds/aircraft-explode.wav', 'B-17/Sounds/rumble.wav'],
      ffmpegArgs: [
        '-ac', '1', '-ar', '22050', '-b:a', '80k',
        '-af', 'asetrate=22050*0.52,aresample=22050,lowpass=f=360,aecho=0.8:0.85:160|390:0.55|0.35,volume=1.5,atrim=0:3.6,afade=t=out:st=2.4:d=1.2',
      ],
    },
    {
      out: 'blizzard_wind.mp3',
      candidates: ['Douglas-Dc3/Sounds/Vent.wav', 'DR400/Sounds/DR400-wind.wav'],
      ffmpegArgs: ['-t', '8', '-ac', '1', '-ar', '22050', '-b:a', '64k', '-af', 'highpass=f=120,afade=t=in:st=0:d=0.15,afade=t=out:st=7.8:d=0.2'],
    },
    {
      out: 'bomber_drone.mp3',
      candidates: ['B-17/Sounds/running.wav', 'Avro-Lancaster/Sounds/running.wav'],
      ffmpegArgs: ['-t', '7', '-ac', '1', '-ar', '22050', '-b:a', '72k', '-af', 'lowpass=f=900,afade=t=in:st=0:d=0.12,afade=t=out:st=6.8:d=0.2'],
    },
    {
      out: 'gun_spitfire.mp3',
      candidates: ['Spitfire/Sounds/gunfire_1.wav', 'Hurricane/Sounds/gunfire_1.wav'],
      ffmpegArgs: ['-t', '1.2', '-ac', '1', '-ar', '22050', '-b:a', '80k'],
    },
    {
      out: 'gun_b17.mp3',
      candidates: ['B-17/Sounds/gunfire.wav', 'Avro-Lancaster/Sounds/gunfire.wav'],
      ffmpegArgs: ['-t', '1.2', '-ac', '1', '-ar', '22050', '-b:a', '80k'],
    },
  ];

  const results = [];
  for (const j of jobs) {
    try {
      const { rel, buf } = await fetchFirstValidBuffer(j.candidates, isValidWav);
      const rawWav = path.join(TMP_DIR, `${j.out}.wav`);
      const outMp3 = path.join(OUT_AUDIO, j.out);
      fs.writeFileSync(rawWav, buf);
      execFileSync('ffmpeg', ['-y', '-i', rawWav, ...j.ffmpegArgs, outMp3], { stdio: 'ignore' });
      const stat = fs.statSync(outMp3);
      if (stat.size < 4096) throw new Error(`Output ${j.out} too small (${stat.size})`);
      results.push({ file: j.out, src: rel, bytes: stat.size });
      console.log(`OK AUDIO ${j.out.padEnd(20)} <- ${rel} (${(stat.size / 1024).toFixed(1)} KB)`);
    } catch (err) {
      console.warn(`SKIP AUDIO ${j.out}: ${err.message}`);
    }
  }
  return results;
}

async function harvestLiveries() {
  console.log('\n--- 1B. HARVESTING FGADDON LIVERY PNGS ---');
  const items = [
    { out: 'bf109_jg53.png', src: 'bf109/Models/Liveries/bf109g2.png' },
    { out: 'bf109_trop.png', src: 'bf109/Models/Liveries/bf109g3.png' },
    { out: 'fw190_jg2.png', src: 'fw190/Models/Liveries/fw190-1b.png' },
    { out: 'fw190_winter.png', src: 'fw190/Models/Liveries/fw190-1d.png' },
    { out: 'ju87_trop.png', src: 'Ju-87/Models/Liveries/2048x2048/S2+HU.png' },
    { out: 'me262_kg54.png', src: 'ME-262/Models/Liveries/2048x2048/KG54.png' },
    { out: 'b17_memphis.png', src: 'B-17/Models/Liveries/2048x2048/Memphis-Belle.png' },
    { out: 'b17_398bg.png', src: 'B-17/Models/Liveries/2048x2048/398bg.png' },
  ];

  const resizeJobs = [];
  const fetched = [];
  for (const it of items) {
    try {
      const buf = await fetchBuffer(it.src);
      if (!isValidPng(buf)) throw new Error('Invalid PNG');
      const rawPath = path.join(TMP_DIR, `raw_liv_${it.out}`);
      const dstPath = path.join(OUT_LIVERIES, it.out);
      fs.writeFileSync(rawPath, buf);
      resizeJobs.push({ src: rawPath, dst: dstPath, maxDim: 256 });
      fetched.push({ ...it, dstPath });
    } catch (err) {
      console.warn(`SKIP LIVERY ${it.out}: ${err.message}`);
    }
  }

  resizePngBatch(resizeJobs);
  const results = [];
  for (const f of fetched) {
    if (fs.existsSync(f.dstPath)) {
      const sz = fs.statSync(f.dstPath).size;
      if (sz > 2048) {
        results.push({ file: f.out, src: f.src, bytes: sz });
        console.log(`OK LIVERY ${f.out.padEnd(20)} <- ${f.src} (${(sz / 1024).toFixed(1)} KB)`);
      }
    }
  }
  return results;
}

async function harvestAlliedModels() {
  console.log('\n--- 1C. CONVERTING ALLIED FGADDON .AC -> .GLB ---');
  const texSources = {
    b17_main: 'B-17/Models/Liveries/2048x2048/Memphis-Belle.png',
    p51_def: 'p51d/Models/default.png',
    p51_fus: 'p51d/Models/fus-texture.png',
    spit_0: 'Spitfire/Models/spitfire-tx-00.png',
    spit_1: 'Spitfire/Models/spitfire-tx-01.png',
    spit_2: 'Spitfire/Models/spitfire-tx-02.png',
    spit_3: 'Spitfire/Models/spitfire-tx-03.png',
  };

  const resizeJobs = [];
  const texPaths = new Map();
  for (const [key, rel] of Object.entries(texSources)) {
    try {
      const buf = await fetchBuffer(rel);
      if (!isValidPng(buf)) continue;
      const rawPath = path.join(TMP_DIR, `raw_m_${key}.png`);
      const dstPath = path.join(TMP_DIR, `opt_m_${key}.png`);
      fs.writeFileSync(rawPath, buf);
      resizeJobs.push({ src: rawPath, dst: dstPath, maxDim: 256 });
      texPaths.set(key, dstPath);
    } catch {
      // Optional texture miss is safe
    }
  }
  resizePngBatch(resizeJobs);

  const texBuffers = new Map();
  for (const [k, p] of texPaths.entries()) {
    if (fs.existsSync(p)) texBuffers.set(k, fs.readFileSync(p));
  }

  const specs = [
    {
      outFile: 'b17-fortress.glb',
      acRel: 'B-17/Models/b17.ac',
      excludeNames: (n) => /(propblur|propdisc|shadow|light)/i.test(n),
      isProp: (n) => /(helice|prop|bol)/i.test(n),
      isGear: (n) => /(roue|wheel|gear|train|porte)/i.test(n),
      isGlassObj: (o) => /(vitre|glass|verriere|canopy)/i.test(o.name) && !o.texture,
      noseDetector: (n) => /(helice|prop|bol|nose)/i.test(n),
      resolveTex: (raw) => (raw && texBuffers.has('b17_main') ? 'b17_main' : ''),
    },
    {
      outFile: 'p51d-mustang.glb',
      acRel: 'p51d/Models/P-51D-25NA.ac',
      excludeNames: (n) => /(propblur|propdisc|blur|shadow)/i.test(n),
      isProp: (n) => /(prop|spinner|blade)/i.test(n),
      isGear: (n) => /(wheel|gear|strut|door|tyre|tire)/i.test(n),
      isGlassObj: (o) => /(canopy|glass|windscreen)/i.test(o.name) && !o.texture,
      noseDetector: (n) => /(prop|spinner|nose)/i.test(n),
      resolveTex: (raw) => {
        if (!raw) return '';
        if (/fus/i.test(raw) && texBuffers.has('p51_fus')) return 'p51_fus';
        if (texBuffers.has('p51_def')) return 'p51_def';
        return '';
      },
    },
    {
      outFile: 'spitfire-mk2.glb',
      acRel: 'Spitfire/Models/spitfireIIa.ac',
      excludeNames: (n) => /(propblur|propdisc|disc|shadow)/i.test(n),
      isProp: (n) => /(prop|spinner|blade)/i.test(n),
      isGear: (n) => /(uc|wheel|gear|strut|door)/i.test(n),
      isGlassObj: (o) => /(canopy|glass|hood|windscreen)/i.test(o.name) && !o.texture,
      noseDetector: (n) => /(prop|spinner|nose)/i.test(n),
      resolveTex: (raw) => {
        if (!raw) return '';
        if (/01/i.test(raw) && texBuffers.has('spit_1')) return 'spit_1';
        if (/02/i.test(raw) && texBuffers.has('spit_2')) return 'spit_2';
        if (/03/i.test(raw) && texBuffers.has('spit_3')) return 'spit_3';
        if (texBuffers.has('spit_0')) return 'spit_0';
        return '';
      },
    },
  ];

  const results = [];
  for (const cfg of specs) {
    const outPath = path.join(OUT_MODELS, cfg.outFile);
    try {
      const acBuf = await fetchBuffer(cfg.acRel);
      const acTxt = acBuf.toString('utf8');
      if (!acTxt.includes('AC3D')) throw new Error('Not a valid AC3D file');
      const parsed = parseAc3d(acTxt);
      const combined = flattenObjects(parsed.root).filter((o) => !cfg.excludeNames(o.name));
      if (combined.length === 0) throw new Error('No polygon geometry parsed');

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
      const mapCoord = noseIsNegX ? ([x, y, z]) => [-z, y, x] : ([x, y, z]) => [z, y, -x];

      const propObjs = combined.filter((o) => cfg.isProp(o.name));
      const gearObjs = combined.filter((o) => !cfg.isProp(o.name) && cfg.isGear(o.name));
      const bodyObjs = combined.filter((o) => !cfg.isProp(o.name) && !cfg.isGear(o.name));

      const opts = { resolveTex: cfg.resolveTex, isGlassObj: cfg.isGlassObj };
      const groups = [{ name: 'airframe', ...buildMeshPrimitives(bodyObjs, parsed.materials, mapCoord, { ...opts, centerPivot: false }) }];
      if (gearObjs.length > 0) {
        groups.push({ name: 'gear', ...buildMeshPrimitives(gearObjs, parsed.materials, mapCoord, { ...opts, centerPivot: false }) });
      }
      if (propObjs.length > 0) {
        const pb = buildMeshPrimitives(propObjs, parsed.materials, mapCoord, { ...opts, centerPivot: true });
        groups.push({ name: 'propeller', buckets: pb.buckets, translation: pb.pivotTranslation });
      }

      const glbBuf = packGlb({ groups, texBuffers });
      if (glbBuf.length < 20480 || glbBuf.length > 2621440) {
        throw new Error(`GLB size out of bounds (${(glbBuf.length / 1024).toFixed(1)} KB)`);
      }
      fs.writeFileSync(outPath, glbBuf);
      results.push({ file: cfg.outFile, src: cfg.acRel, bytes: glbBuf.length });
      console.log(`OK MODEL ${cfg.outFile.padEnd(20)} <- ${cfg.acRel} (${(glbBuf.length / 1024).toFixed(1)} KB)`);
    } catch (err) {
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
      console.warn(`SKIP MODEL ${cfg.outFile}: ${err.message}`);
    }
  }
  return results;
}

async function main() {
  try {
    const audio = await harvestAudio();
    const liveries = await harvestLiveries();
    const models = await harvestAlliedModels();
    console.log('\n=== FGADDON HARVEST SUMMARY ===');
    console.log(`Audio: ${audio.length}/6, Liveries: ${liveries.length}/8, Models: ${models.length}/3`);
  } finally {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
