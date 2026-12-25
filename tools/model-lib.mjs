// Makes downloaded models small: read them, move and turn them, thin them out, put their pictures into one, write one file.
// Used by build-guests.mjs and build-jeep.mjs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, dequantize, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// Every triangle of the model as { p, n, u, m }: places in the world, normals, texture places, material name.
export async function read(name) {
  const d = await io.read(`_incoming/models/${name}/scene.gltf`);
  await d.transform(dequantize(), weld());
  const out = { p: [], n: [], u: [], i: [], m: [], of: [], tex: new Map() },
    a = [0, 0, 0],
    b = [0, 0];
  for (const node of d.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getSkin() ? null : node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION'),
        N = prim.getAttribute('NORMAL'),
        U = prim.getAttribute('TEXCOORD_0'),
        I = prim.getIndices(),
        mat = prim.getMaterial(),
        base = out.p.length / 3;
      if (!out.tex.has(mat.getName()))
        out.tex.set(mat.getName(), {
          img: mat.getBaseColorTexture()?.getImage(),
          bumps: mat.getNormalTexture()?.getImage(),
          file: path.basename(mat.getBaseColorTexture()?.getURI() ?? '').replace(/_baseColor.*/, ''),
        });
      for (let v = 0; v < P.getCount(); v++) {
        P.getElement(v, a);
        out.p.push(...(M ? point(M, a, 1) : a));
        N.getElement(v, a);
        out.n.push(...unit(M ? point(M, a, 0) : a));
        if (U) U.getElement(v, b);
        out.u.push(...(U ? b : [0, 0]));
      }
      for (let k = 0; k < I.getCount(); k += 3) {
        out.i.push(base + I.getScalar(k), base + I.getScalar(k + 1), base + I.getScalar(k + 2));
        out.m.push(mat.getName());
        out.of.push(node.getName());
      }
    }
  }
  return out;
}
const point = (M, [x, y, z], w) => [0, 1, 2].map((k) => M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k] * w),
  unit = (v) => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
export const box = (g) => {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const v of g.i)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], g.p[v * 3 + k]);
      hi[k] = Math.max(hi[k], g.p[v * 3 + k]);
    }
  return { lo, hi };
};
// Move and turn everything: f gets a place and gives the new one (turns only; the same f without the shift does the normals).
export const place = (g, f, shift = [0, 0, 0], scale = 1) => {
  for (let v = 0; v < g.p.length; v += 3) {
    const q = f([g.p[v], g.p[v + 1], g.p[v + 2]]);
    for (let k = 0; k < 3; k++) g.p[v + k] = (q[k] + shift[k]) * scale;
    g.n.splice(v, 3, ...f([g.n[v], g.n[v + 1], g.n[v + 2]]));
  }
};
// Only the vertices that are still used, one per place and texture place.
export function pack(g) {
  const seen = new Map(),
    p = [],
    n = [],
    u = [],
    i = [];
  for (const v of g.i) {
    const at = [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]],
      uv = [g.u[v * 2], g.u[v * 2 + 1]],
      key = [...at.map((x) => Math.round(x * 2e4)), ...uv.map((x) => Math.round(x * 4096))].join();
    let w = seen.get(key);
    if (w === undefined) {
      seen.set(key, (w = p.length / 3));
      p.push(...at);
      u.push(...uv);
      n.push(0, 0, 0);
    }
    for (let k = 0; k < 3; k++) n[w * 3 + k] += g.n[v * 3 + k];
    i.push(w);
  }
  return { p: new Float32Array(p), n: new Float32Array(n), u: new Float32Array(u), i: new Uint32Array(i) };
}
export function thin(q, triangles, error) {
  const attr = new Float32Array((q.p.length / 3) * 2);
  attr.set(q.u);
  const [i, e] = MeshoptSimplifier.simplifyWithAttributes(
    q.i,
    q.p,
    3,
    attr,
    2,
    [0.6, 0.6],
    null,
    triangles * 3,
    error,
    ['Permissive'],
  );
  return { ...q, i, e };
}
// Several pictures become one: every picture gets a tile, and the texture places of its materials move into that tile.
// With relief = true the relief pictures (normal maps) are laid out in the same way: the answer is then [colours, relief].
export async function atlas(g, tiles, size, relief = false) {
  const parts = [],
    bumps = [],
    range = {},
    name = (m) => g.tex.get(m).file;
  g.m.forEach((m, t) => {
    const r = (range[m] ??= [1e9, -1e9, 1e9, -1e9]);
    for (let k = 0; k < 3; k++) {
      const v = g.i[t * 3 + k] * 2;
      r[0] = Math.min(r[0], g.u[v]);
      r[1] = Math.max(r[1], g.u[v]);
      r[2] = Math.min(r[2], g.u[v + 1]);
      r[3] = Math.max(r[3], g.u[v + 1]);
    }
  });
  for (const [file, [x, y, w, change = (p) => p]] of Object.entries(tiles)) {
    const { img, bumps: nor } = [...g.tex.values()].find((t) => t.file === file);
    if (relief && nor)
      bumps.push({
        input: await sharp(nor).resize(w, w, { fit: 'fill' }).removeAlpha().png().toBuffer(),
        left: x,
        top: y,
      });
    parts.push({
      input: await change(sharp(img).resize(w, w, { fit: 'fill' }).removeAlpha())
        .png()
        .toBuffer(),
      left: x,
      top: y,
    });
  }
  const done = new Set();
  g.m.forEach((m, t) => {
    if (!tiles[name(m)]) return; // glass has no picture
    const [x, y, w] = tiles[name(m)],
      r = range[m];
    for (let k = 0; k < 3; k++) {
      const v = g.i[t * 3 + k];
      if (done.has(v)) continue;
      done.add(v);
      for (const [a, o] of [
        [0, x],
        [1, y],
      ]) {
        const f = g.u[v * 2 + a] - Math.floor((r[a * 2] + r[a * 2 + 1]) / 2);
        g.u[v * 2 + a] = (o + 1.5 + Math.min(1, Math.max(0, f)) * (w - 3)) / size;
      }
    }
  });
  const sheet = (background, list) =>
    sharp({ create: { width: size, height: size, channels: 3, background } })
      .composite(list)
      .png()
      .toBuffer();
  return relief ? [await sheet('#40382f', parts), await sheet('#8080ff', bumps)] : sheet('#40382f', parts);
}

// One file for the game: add() as many things as needed, then write() it to public/models/<name>.glz.
export function newFile() {
  const out = new Document();
  out.createBuffer();
  out.createExtension(EXTTextureWebP).setRequired(true);
  const scene = out.createScene();
  const add = async (name, q, image, size, quality = 82, bumps = null) => {
    const A = (array, type) =>
      out.createAccessor().setType(type).setArray(array).setBuffer(out.getRoot().listBuffers()[0]);
    const t = out
        .createTexture(name)
        .setImage(await sharp(image).resize(size, size, { fit: 'fill' }).removeAlpha().webp({ quality }).toBuffer())
        .setMimeType('image/webp'),
      m = out.createMaterial(name).setBaseColorTexture(t).setRoughnessFactor(0.8).setMetallicFactor(0);
    for (let v = 0; v < q.n.length; v += 3) {
      const l = Math.hypot(q.n[v], q.n[v + 1], q.n[v + 2]) || 1;
      for (let k = 0; k < 3; k++) q.n[v + k] /= l;
    }
    const prim = out
      .createPrimitive()
      .setAttribute('POSITION', A(q.p, 'VEC3'))
      .setAttribute('NORMAL', A(q.n, 'VEC3'))
      .setAttribute('TEXCOORD_0', A(q.u, 'VEC2'))
      .setIndices(A(q.i, 'SCALAR'))
      .setMaterial(m);
    if (bumps) {
      const b = await sharp(bumps)
        .resize(size >> 1, size >> 1)
        .removeAlpha()
        .webp({ quality: 93 })
        .toBuffer();
      m.setNormalTexture(
        out
          .createTexture(name + '-relief')
          .setImage(b)
          .setMimeType('image/webp'),
      );
      console.log(name, 'relief', (b.length / 1024).toFixed(0), 'KB');
    }
    scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim)));
    console.log(
      name,
      q.i.length / 3,
      'triangles',
      `error ${(q.e ?? 0).toFixed(4)}`,
      `${(t.getImage().length / 1024).toFixed(0)} KB picture`,
    );
  };
  const write = async (file) => {
    await out.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const glb = await io.writeBinary(out),
      zip = zlib.gzipSync(glb, { level: 9 });
    fs.writeFileSync(`public/models/${file}.glz`, zip);
    fs.writeFileSync(`_incoming/models/${file}.glb`, glb); // for a look at it
    console.log(`public/models/${file}.glz`, (zip.length / 1e6).toFixed(2), 'MB');
  };
  return { add, write };
}
