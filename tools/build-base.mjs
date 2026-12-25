// Things for the island base: a jeep, a 40 mm gun, sandbags, crates, drums, and trees, all made small. Usage: node tools/build-base.mjs
// Trees keep only a few of their leaves, each a little bigger, so a crown looks the same from a distance with a hundredth of the triangles.
import fs from 'node:fs';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  simplify,
  meshopt,
  dequantize,
  transformPrimitive,
  simplifyPrimitive,
  weldPrimitive,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const PH = (n) => `_incoming/ship/ph/${n}/${n}.gltf`,
  FL = (n) => `_incoming/fleet/${n}.glb`;
// tris: what a part may keep. leaves: how many leaves stay and how much bigger they get. paint: one colour instead of textures. tex: materials that keep their picture.
const ITEMS = [
  {
    id: 'jeep',
    src: FL('jeep'),
    fit: [0, 3.36],
    axis: 'x',
    tris: 9500,
    err: 0.02,
    tex: /^body$/,
    size: 512,
    skip: /windshield|glass/i,
  },
  { id: 'gun', src: FL('bofors'), fit: [0, 4.4], axis: 'x', tris: 4200, err: 0.03, paint: [0.13, 0.14, 0.085] },
  {
    id: 'sandbags',
    src: FL('sandbags'),
    fit: [0, 4.2],
    axis: 'x',
    tris: 1100,
    err: 0.3,
    soft: true,
    paint: [0.4, 0.31, 0.17],
  },
  { id: 'crate', src: PH('old_military_crate'), only: /(crate|lid)_a$/, tris: 700, err: 0.02, size: 512, tex: /./ },
  { id: 'drum', src: PH('Barrel_01'), tris: 360, err: 0.02, size: 256, tex: /./ },
  { id: 'tree1', src: PH('island_tree_01'), tris: 900, err: 0.03, leaves: [3800, 5.0], size: 512, tex: /./ },
  { id: 'tree2', src: PH('island_tree_02'), tris: 800, err: 0.03, leaves: [3400, 4.8], size: 512, tex: /./ },
  { id: 'tree3', src: PH('island_tree_03'), tris: 700, err: 0.03, leaves: [3000, 5.0], size: 512, tex: /./ },
];
const out = new Document(),
  buf = out.createBuffer(),
  scene = out.createScene('base');
out.createExtension(EXTTextureWebP).setRequired(true);
const report = [];
const average = async (mat) => {
  const f = mat.getBaseColorFactor(),
    t = mat.getBaseColorTexture();
  if (!t) return f.slice(0, 3);
  const s = await sharp(Buffer.from(t.getImage())).removeAlpha().stats();
  return s.channels.slice(0, 3).map((c, i) => (c.mean / 255) ** 2.2 * f[i]);
};
for (const J of ITEMS) {
  const d = await io.read(J.src),
    root = d.getRoot();
  await d.transform(dequantize());
  const prims = [];
  let nodes = root.listNodes().filter((n) => n.getMesh());
  if (J.only) nodes = nodes.filter((n) => J.only.test(n.getName()));
  for (const n of nodes)
    for (const p of n.getMesh().listPrimitives()) {
      const m = p.getMaterial();
      if (J.skip?.test(m?.getName() ?? '')) continue;
      const M = n.getWorldMatrix(),
        P = p.getAttribute('POSITION'),
        N = p.getAttribute('NORMAL'),
        U = p.getAttribute('TEXCOORD_0'),
        I = p.getIndices(),
        nv = P.getCount(),
        pos = new Float32Array(nv * 3),
        nor = new Float32Array(nv * 3),
        uv = new Float32Array(nv * 2),
        a = [];
      for (let i = 0; i < nv; i++) {
        P.getElement(i, a);
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = M[k] * a[0] + M[4 + k] * a[1] + M[8 + k] * a[2] + M[12 + k];
        if (N) {
          N.getElement(i, a);
          const q = [0, 1, 2].map((k) => M[k] * a[0] + M[4 + k] * a[1] + M[8 + k] * a[2]),
            l = Math.hypot(...q) || 1;
          for (let k = 0; k < 3; k++) nor[i * 3 + k] = q[k] / l;
        }
        if (U) {
          U.getElement(i, a);
          uv[i * 2] = a[0];
          uv[i * 2 + 1] = a[1];
        }
      }
      const idx = I ? Uint32Array.from(I.getArray()) : Uint32Array.from({ length: nv }, (_, i) => i);
      prims.push({ mat: m, name: m?.getName() ?? '', pos, nor, uv, idx });
    }
  // size and place: feet on the ground, middle over the origin
  const box = () => {
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const p of prims)
      for (const i of p.idx)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], p.pos[i * 3 + k]);
          hi[k] = Math.max(hi[k], p.pos[i * 3 + k]);
        }
    return [lo, hi];
  };
  let [lo, hi] = box();
  const s = J.fit ? J.fit[1] / Math.max(hi[0] - lo[0], hi[2] - lo[2]) : 1,
    before = prims.reduce((n, p) => n + p.idx.length / 3, 0);
  for (const p of prims)
    for (let i = 0; i < p.pos.length; i += 3) {
      p.pos[i] = (p.pos[i] - (J.leaves ? 0 : (lo[0] + hi[0]) / 2)) * s;
      p.pos[i + 1] = (p.pos[i + 1] - lo[1]) * s;
      p.pos[i + 2] = (p.pos[i + 2] - (J.leaves ? 0 : (lo[2] + hi[2]) / 2)) * s;
    }
  const mesh = out.createMesh(J.id),
    solid = prims.filter((p) => !(J.leaves && /leaves/.test(p.name))),
    total = solid.reduce((n, p) => n + p.idx.length / 3, 0);
  scene.addChild(out.createNode(J.id).setMesh(mesh));
  let after = 0;
  const groups = new Map();
  const attr = (arr, type) => out.createAccessor().setArray(arr).setType(type).setBuffer(buf),
    material = async (p, leaf) => {
      const q = out
          .createMaterial(J.id + (leaf ? '_leaves' : '_' + p.name))
          .setRoughnessFactor(leaf ? 0.7 : 0.85)
          .setMetallicFactor(0),
        t = p.mat?.getBaseColorTexture();
      if (t)
        q.setBaseColorTexture(
          out
            .createTexture(q.getName())
            .setImage(
              await sharp(Buffer.from(t.getImage()))
                .resize(J.size, J.size, { fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 78, alphaQuality: 85 })
                .toBuffer(),
            )
            .setMimeType('image/webp'),
        );
      if (leaf) q.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
      return q;
    };
  for (const p of solid) {
    // solid parts: fewer triangles
    let q = out.createPrimitive().setAttribute('POSITION', attr(p.pos, 'VEC3')).setIndices(attr(p.idx, 'SCALAR'));
    if (!J.soft) q.setAttribute('NORMAL', attr(p.nor, 'VEC3'));
    const keepTex = !J.paint && J.tex?.test(p.name) && p.mat?.getBaseColorTexture();
    if (keepTex) q.setAttribute('TEXCOORD_0', attr(p.uv, 'VEC2'));
    weldPrimitive(q, { overwrite: true });
    const ratio = Math.min(1, J.tris / total);
    q = simplifyPrimitive(q, { simplifier: MeshoptSimplifier, ratio, error: J.err });
    const n = q.getIndices().getCount() / 3;
    if (!n) continue;
    after += n;
    if (J.soft) {
      const a = q.getAttribute('POSITION').getArray(),
        ix = q.getIndices().getArray(),
        m = new Float32Array(a.length);
      for (let i = 0; i < ix.length; i += 3) {
        const [A, B, C] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3],
          u = [0, 1, 2].map((k) => a[B + k] - a[A + k]),
          v = [0, 1, 2].map((k) => a[C + k] - a[A + k]),
          c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for (const V of [A, B, C]) for (let k = 0; k < 3; k++) m[V + k] += c[k];
      }
      for (let i = 0; i < m.length; i += 3) {
        const l = Math.hypot(m[i], m[i + 1], m[i + 2]) || 1;
        for (let k = 0; k < 3; k++) m[i + k] /= l;
      }
      q.setAttribute('NORMAL', attr(m, 'VEC3'));
    }
    if (keepTex) {
      q.setMaterial(await material(p));
      mesh.addPrimitive(q);
    } else {
      const c = J.paint ?? (await average(p.mat)),
        k = q.getAttribute('POSITION').getCount(),
        col = new Float32Array(k * 3);
      for (let i = 0; i < k; i++) col.set(c, i * 3);
      (groups.get('flat') ?? groups.set('flat', []).get('flat')).push({ q, col });
    }
  }
  if (groups.size) {
    const l = groups.get('flat'),
      P = [],
      N = [],
      C = [],
      I = [];
    let o = 0;
    for (const { q, col } of l) {
      const a = q.getAttribute('POSITION').getArray(),
        n = q.getAttribute('NORMAL').getArray(),
        i = q.getIndices().getArray();
      P.push(...a);
      N.push(...n);
      C.push(...col);
      for (const v of i) I.push(v + o);
      o += a.length / 3;
      q.dispose();
    }
    mesh.addPrimitive(
      out
        .createPrimitive()
        .setAttribute('POSITION', attr(new Float32Array(P), 'VEC3'))
        .setAttribute('NORMAL', attr(new Float32Array(N), 'VEC3'))
        .setAttribute('COLOR_0', attr(new Float32Array(C), 'VEC3'))
        .setIndices(attr(new Uint32Array(I), 'SCALAR'))
        .setMaterial(
          out
            .createMaterial(J.id + '_flat')
            .setRoughnessFactor(0.75)
            .setMetallicFactor(0),
        ),
    );
  }
  for (const p of prims.filter((x) => J.leaves && /leaves/.test(x.name))) {
    // leaves: a handful, bigger, with normals that point out of the crown
    const n = p.pos.length / 3,
      up = new Int32Array(n).map((_, i) => i),
      find = (i) => {
        while (up[i] !== i) {
          up[i] = up[up[i]];
          i = up[i];
        }
        return i;
      };
    for (let i = 0; i < p.idx.length; i += 3) {
      const a = find(p.idx[i]);
      up[find(p.idx[i + 1])] = a;
      up[find(p.idx[i + 2])] = a;
    }
    const leaf = new Map();
    for (let i = 0; i < p.idx.length; i += 3) {
      const r = find(p.idx[i]);
      (leaf.get(r) ?? leaf.set(r, []).get(r)).push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
    }
    const all = [...leaf.values()],
      [want, big] = J.leaves,
      chance = Math.min(1, want / all.length),
      P = [],
      N = [],
      U = [],
      I = [];
    const mid = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[k] += p.pos[i * 3 + k] / n;
    for (let t of all) {
      if (rnd() > chance) continue;
      {
        /* a leaf is a little curved sheet: its four corners are enough */ let u0 = 9,
          u1 = -9,
          v0 = 9,
          v1 = -9;
        for (const v of t) {
          u0 = Math.min(u0, p.uv[v * 2]);
          u1 = Math.max(u1, p.uv[v * 2]);
          v0 = Math.min(v0, p.uv[v * 2 + 1]);
          v1 = Math.max(v1, p.uv[v * 2 + 1]);
        }
        const pick = (a, b) =>
            t.reduce(
              (m, v) =>
                (p.uv[v * 2] - a) ** 2 + (p.uv[v * 2 + 1] - b) ** 2 <
                (p.uv[m * 2] - a) ** 2 + (p.uv[m * 2 + 1] - b) ** 2
                  ? v
                  : m,
              t[0],
            ),
          [A, B, C, D] = [pick(u0, v0), pick(u1, v0), pick(u1, v1), pick(u0, v1)];
        t = [A, B, C, A, C, D];
      }
      const seen = new Map(),
        c = [0, 0, 0];
      for (const v of t)
        if (!seen.has(v)) {
          seen.set(v, P.length / 3 + seen.size);
          for (let k = 0; k < 3; k++) c[k] += p.pos[v * 3 + k];
        }
      for (let k = 0; k < 3; k++) c[k] /= seen.size;
      const o = [c[0] - mid[0], (c[1] - mid[1]) * 1.2 + 0.5, c[2] - mid[2]],
        ol = Math.hypot(...o) || 1;
      for (const v of seen.keys()) {
        for (let k = 0; k < 3; k++) {
          P.push(c[k] + (p.pos[v * 3 + k] - c[k]) * big);
          N.push(o[k] / ol);
        }
        U.push(p.uv[v * 2], p.uv[v * 2 + 1]);
      }
      for (const v of t) I.push(seen.get(v));
    }
    let q = out
      .createPrimitive()
      .setAttribute('POSITION', attr(new Float32Array(P), 'VEC3'))
      .setAttribute('NORMAL', attr(new Float32Array(N), 'VEC3'))
      .setAttribute('TEXCOORD_0', attr(new Float32Array(U), 'VEC2'))
      .setIndices(attr(new Uint32Array(I), 'SCALAR'))
      .setMaterial(await material(p, true));
    after += I.length / 3;
    report.push(
      `   ${J.id}: ${all.length} leaves of ${(p.idx.length / 3 / all.length).toFixed(1)} triangles, kept ${(I.length / 3) | 0} triangles`,
    );
    mesh.addPrimitive(q);
  }
  [lo, hi] = box();
  report.push(
    `${J.id} ${before | 0} -> ${after | 0} tris, ${mesh.listPrimitives().length} parts, ${hi.map((v, i) => (v - lo[i]).toFixed(2)).join(' x ')}`,
  );
}
await out.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const raw = Buffer.from(await io.writeBinary(out));
fs.writeFileSync('public/models/base.glz', zlib.gzipSync(raw, { level: 9 }));
console.log(report.join('\n'));
console.log((fs.statSync('public/models/base.glz').size / 1e6).toFixed(2) + ' MB');
