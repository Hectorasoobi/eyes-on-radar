// Builds public/models/ship-a.glz and ship-b.glz (gzipped glb): geometry, props and baked light. Usage: npm run ship [-- fast]
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { buildShip } from './ship/layout.mjs';
import { bake } from './ship/bake.mjs';
import { PROPS } from './ship/props.mjs';
await MeshoptEncoder.ready;
const fast = process.argv.includes('fast'),
  log = console.log;
console.log = (...a) => (/^(weld|dedup|simplify|prune)/.test(a[0]) ? 0 : log(...a));
const { parts, solids } = await buildShip(),
  E = await bake(parts, fast ? { RAYS: 24, SHADOW: 2 } : { RAYS: 64, SHADOW: 8 });
const stat = (a) => {
  const s = Float32Array.from(a).sort();
  return [0.1, 0.5, 0.9, 0.99].map((q) => s[Math.floor(q * s.length)].toFixed(2)).join(' ');
};
log('D', stat(E.D), '| L', stat(E.L), '| R', stat(E.R), '| A', stat(E.A));
// Two files: the rooms seen first, and everything above them, loaded while the player wakes up.
const FIRST = /^(cabin|corridor|fore|mess|berth|galley|vest|item:(?!chair)\w+|(door|frame|wheel):(cabin|berth|weather|pass))$/;
for (const [file, half] of [
  ['ship-a', parts.filter((p) => FIRST.test(p.room))],
  ['ship-b', parts.filter((p) => !FIRST.test(p.room))],
]) {
  const doc = new Document(),
    buf = doc.createBuffer(),
    scene = doc.createScene(),
    groups = new Map(),
    RANGE = 8;
  doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const p of half) {
    const k = p.room + '|' + p.mat;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const texCache = new Map(),
    mats = new Map();
  async function tex(t, size, kind) {
    if (!t) return null;
    const k = [t.getName() || t.getURI(), size, kind, t.getImage().length].join();
    if (!texCache.has(k)) {
      const s = sharp(Buffer.from(t.getImage())).resize(size, size, { fit: 'inside', withoutEnlargement: true });
      texCache.set(
        k,
        doc
          .createTexture(k.split(',')[0])
          .setMimeType('image/webp')
          .setImage(await s.webp({ quality: kind === 'n' ? 76 : 72 }).toBuffer()),
      );
    }
    return texCache.get(k);
  }
  async function material(name, p) {
    if (mats.has(name)) return mats.get(name);
    const m = doc.createMaterial(name);
    if (p.prop) {
      const s = p.prop.material,
        z = p.prop.tex;
      if (s) {
        m.setBaseColorFactor(s.getBaseColorFactor())
          .setRoughnessFactor(s.getRoughnessFactor())
          .setMetallicFactor(s.getMetallicFactor())
          .setEmissiveFactor(s.getEmissiveFactor());
        m.setBaseColorTexture(await tex(s.getBaseColorTexture(), z, 'c'));
        m.setNormalTexture(await tex(s.getNormalTexture(), z, 'n'));
        m.setMetallicRoughnessTexture(await tex(s.getMetallicRoughnessTexture(), z / 2, 'c'));
        if (/P-305/.test(name)) m.setBaseColorFactor([1, 1, 1, 1]);
        else if (p.prop.glass) m.setAlphaMode('BLEND');
        else if (/gauge:body/.test(name)) m.setMetallicFactor(0.35); // pure metal is black in a dim passage
      }
    }
    mats.set(name, m);
    return m;
  }
  let tv = 0,
    tt = 0;
  for (const [k, L] of groups) {
    const [room, mat] = k.split('|'),
      n = L.reduce((s, p) => s + p.pos.length / 3, 0),
      pos = new Float32Array(n * 3),
      nrm = new Float32Array(n * 3),
      uv = new Float32Array(n * 2),
      col = new Uint8Array(n * 4),
      light = new Uint8Array(n * 4),
      idx = [];
    let o = 0;
    tv += n;
    for (const p of L) {
      pos.set(p.pos, o * 3);
      nrm.set(p.nrm, o * 3);
      uv.set(
        p.uv.map((u) => Math.round(u * 2048) / 2048),
        o * 2,
      );
      const c = p.pos.length / 3;
      for (let v = 0; v < c; v++) {
        for (let j = 0; j < 3; j++) col[(o + v) * 4 + j] = Math.round(255 * Math.min(1, p.col[v * 3 + j]) ** (1 / 2));
        const q = p.v0 + v;
        col[(o + v) * 4 + 3] = Math.round(255 * E.S[q]);
        const e = (x) => Math.round(255 * Math.sqrt(Math.min(1, x / RANGE)));
        light[(o + v) * 4] = e(E.D[q]);
        light[(o + v) * 4 + 1] = e(E.L[q]);
        light[(o + v) * 4 + 2] = e(E.R[q]);
        light[(o + v) * 4 + 3] = Math.round(255 * Math.min(1, E.A[q]));
      }
      for (const i of p.idx) idx.push(o + i);
      o += c;
    }
    tt += idx.length / 3;
    const acc = (t, a, nz) => doc.createAccessor().setType(t).setArray(a).setNormalized(!!nz).setBuffer(buf),
      prim = doc
        .createPrimitive()
        .setMaterial(await material(mat, L[0]))
        .setIndices(acc('SCALAR', n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)))
        .setAttribute('POSITION', acc('VEC3', pos))
        .setAttribute('NORMAL', acc('VEC3', nrm))
        .setAttribute('_TINT', acc('VEC4', col, true))
        .setAttribute('_LIGHT', acc('VEC4', light, true));
    if (L[0].prop || /^(deck|wood|wool|canvas|tex:)/.test(mat)) prim.setAttribute('TEXCOORD_0', acc('VEC2', uv));
    scene.addChild(doc.createNode(k).setMesh(doc.createMesh(k).addPrimitive(prim)));
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 8 }));
  fs.mkdirSync('public/models', { recursive: true });
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const out = `public/models/${file}.glz`;
  fs.writeFileSync(out, zlib.gzipSync(Buffer.from(await io.writeBinary(doc)), { level: 9 }));
  log(
    file,
    (fs.statSync(out).size / 1e6).toFixed(1) + 'MB',
    'verts',
    tv,
    'tris',
    tt,
    'draws',
    groups.size,
    'textures',
    texCache.size,
    ([...texCache.values()].reduce((s, t) => s + t.getImage().length, 0) / 1e6).toFixed(1) + 'MB',
  );
}
fs.writeFileSync('src/ship/solids.json', JSON.stringify(solids));
fs.writeFileSync(
  'tools/ship/credits.json',
  JSON.stringify([
    ...new Map(
      Object.values(PROPS)
        .filter((p) =>
          parts.some(
            (q) => q.prop && q.mat.startsWith('p:' + (p.as || Object.keys(PROPS).find((k) => PROPS[k] === p)) + ':'),
          ),
        )
        .map((p) => [p.credit[1], p.credit]),
    ).values(),
  ]),
);
