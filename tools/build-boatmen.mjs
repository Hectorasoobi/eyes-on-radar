// The men in the lifeboats: real crew members in eight poses, read off in the running game as plain triangles with colours
// (skin baked, no bones, no textures). This gives them life vests, a blanket and a bandage and makes them light:
// a near one of about 1500 triangles and a far one of about 280.
//   node tools/build-boatmen.mjs men.json        men.json: [{ who, head, parts: [{ pos, col, zone, idx }] }]
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const men = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')),
  OUT = process.argv[3] ?? 'public/models/boatmen.glb'; // with a file name: the men side by side, to look at
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const bytes = (s) => new Uint8Array(Buffer.from(s, 'base64')),
  floats = (s) => new Float32Array(bytes(s).buffer);

// One surface, equal points joined, colours averaged.
function weld(P, C, Z, I) {
  const at = new Map(),
    to = [],
    p = [],
    c = [],
    z = [],
    n = [];
  for (let i = 0; i < P.length / 3; i++) {
    const k = [0, 1, 2].map((a) => Math.round(P[i * 3 + a] * 2500)).join();
    let j = at.get(k);
    if (j === undefined) {
      at.set(k, (j = n.length));
      p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      c.push(0, 0, 0);
      z.push(Z[i]);
      n.push(0);
    }
    for (let a = 0; a < 3; a++) c[j * 3 + a] += C[i * 3 + a];
    n[j]++;
    to.push(j);
  }
  n.forEach((q, j) => [0, 1, 2].forEach((a) => (c[j * 3 + a] /= q)));
  const x = [];
  for (let i = 0; i < I.length; i += 3) {
    const t = [to[I[i]], to[I[i + 1]], to[I[i + 2]]];
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) x.push(...t);
  }
  return { p, c, z, x };
}
function normals(p, x) {
  const n = new Float32Array(p.length);
  for (let i = 0; i < x.length; i += 3) {
    const [a, b, c] = [x[i] * 3, x[i + 1] * 3, x[i + 2] * 3],
      u = [0, 1, 2].map((k) => p[b + k] - p[a + k]),
      v = [0, 1, 2].map((k) => p[c + k] - p[a + k]),
      m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) n[q + k] += m[k];
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    for (let k = 0; k < 3; k++) n[i + k] /= l;
  }
  return n;
}
// Cloth over a part of the body: the same skin a few centimetres further out. Its edge lies on the body.
function over(s, want, thick, paint) {
  const n = normals(s.p, s.x),
    x = [];
  for (let i = 0; i < s.x.length; i += 3)
    if ([0, 1, 2].every((k) => want(s, s.x[i + k]))) x.push(s.x[i], s.x[i + 1], s.x[i + 2]);
  const uses = new Map(),
    side = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
  for (let i = 0; i < x.length; i += 3)
    for (const [a, b] of [
      [x[i], x[i + 1]],
      [x[i + 1], x[i + 2]],
      [x[i + 2], x[i]],
    ])
      uses.set(side(a, b), (uses.get(side(a, b)) ?? 0) + 1);
  const rim = new Set();
  for (const [k, q] of uses) if (q === 1) k.split('_').forEach((v) => rim.add(+v));
  const base = s.p.length / 3,
    to = new Map();
  for (const v of x)
    if (!to.has(v)) {
      to.set(v, base + to.size);
      const d = rim.has(v) ? 0.012 : thick;
      for (let k = 0; k < 3; k++) s.p.push(s.p[v * 3 + k] + n[v * 3 + k] * d);
      s.c.push(...paint(s.p[v * 3 + 1], rim.has(v)));
      s.z.push(8);
    }
  // what lies under it is never seen
  const hidden = new Set(x.filter((v) => !rim.has(v)));
  const keep = [];
  for (let i = 0; i < s.x.length; i += 3)
    if (![0, 1, 2].some((k) => hidden.has(s.x[i + k]))) keep.push(s.x[i], s.x[i + 1], s.x[i + 2]);
  s.x = keep.concat(x.map((v) => to.get(v)));
}
const doc = new Document(),
  buf = doc.createBuffer(),
  scene = doc.createScene();
let sum = 0;
men.forEach((m, i) => {
  const [, , , vest, more] = m.who,
    P = [],
    C = [],
    Z = [],
    I = [];
  for (const q of m.parts) {
    if (q.name === 'beard') continue; // loose hair, far too fine for a boat
    const base = P.length / 3;
    P.push(...floats(q.pos));
    C.push(...floats(q.col));
    Z.push(...bytes(q.zone));
    for (const v of new Uint32Array(bytes(q.idx).buffer)) I.push(base + v);
  }
  const s = weld(P, C, Z, I);
  if (more === 'blanket')
    over(
      s,
      (o, v) => o.z[v] & 3 && !(o.z[v] & 4),
      0.05,
      (y, rim) => (rim ? [0.06, 0.055, 0.05] : y > 0.9 && y < 0.94 ? [0.2, 0.03, 0.02] : [0.13, 0.125, 0.115]),
    );
  else if (vest) {
    const low = Math.min(...s.p.filter((_, k) => k % 3 === 1 && s.z[(k / 3) | 0] & 1));
    over(
      s,
      (o, v) => o.z[v] & 1,
      0.052,
      (y, rim) =>
        rim
          ? [0.1, 0.095, 0.075]
          : Math.abs(y - low - 0.16) < 0.022 || Math.abs(y - low - 0.31) < 0.02
            ? [0.09, 0.085, 0.07]
            : [0.3, 0.285, 0.21],
    );
  }
  if (more === 'band')
    over(
      s,
      (o, v) => o.z[v] & 4 && o.p[v * 3 + 1] > m.head[1] + 0.075,
      0.014,
      (y) => (y > m.head[1] + 0.13 ? [0.62, 0.6, 0.55] : [0.7, 0.68, 0.62]),
    );
  for (const [name, tris, err] of [
    ['near', 1500, 0.02],
    ['far', 280, 0.12],
  ]) {
    const pos = new Float32Array(s.p),
      [idx] = MeshoptSimplifier.simplify(new Uint32Array(s.x), pos, 3, tris * 3, err, ['Prune']),
      seen = new Map(),
      p = [],
      c = [],
      x = [];
    for (const v of idx) {
      if (!seen.has(v)) {
        seen.set(v, seen.size);
        p.push(s.p[v * 3], s.p[v * 3 + 1], s.p[v * 3 + 2]);
        c.push(s.c[v * 3], s.c[v * 3 + 1], s.c[v * 3 + 2]);
      }
      x.push(seen.get(v));
    }
    if (process.argv[3]) for (let k = 0; k < p.length; k += 3) p[k] += i * 1.1; // a row to look at
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf),
      prim = doc
        .createPrimitive()
        .setIndices(acc('SCALAR', new Uint16Array(x)))
        .setAttribute('POSITION', acc('VEC3', new Float32Array(p)))
        .setAttribute('NORMAL', acc('VEC3', normals(p, x)))
        .setAttribute('COLOR_0', acc('VEC3', new Float32Array(c.map((q) => Math.min(1, q)))));
    scene.addChild(doc.createNode(`${name}${i}`).setMesh(doc.createMesh(`${name}${i}`).addPrimitive(prim)));
    sum += x.length / 3;
    console.log(name + i, m.who.join(' '), x.length / 3, 'triangles', p.length / 3, 'points');
  }
});
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  .write(OUT, doc);
console.log(OUT, Math.round(fs.statSync(OUT).size / 1024), 'KB', sum, 'triangles');
