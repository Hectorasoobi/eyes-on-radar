// The enemy carrier and the jungle plants, made small. Usage: node tools/build-extra.mjs [carrier] [plants]
import fs from 'node:fs';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import {
  getBounds,
  dedup,
  prune,
  weld,
  simplify,
  meshopt,
  joinPrimitives,
  transformPrimitive,
  dequantize,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }),
  only = process.argv.slice(2);
const count = (d) =>
  d
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
const JOBS = [
  // length 227.5 m; the waterline lies where the red paint begins
  {
    n: 'carrier',
    src: 'fleet/soryu',
    scale: 227.5 / 8960.25,
    keep: 0.42,
    err: 0.0012,
    size: 1024,
    part: () => 'hull',
    move: () => [0, 0, 0],
  },
  {
    n: 'plants',
    src: 'fleet/plants',
    scale: 1,
    keep: 0.55,
    err: 0.02,
    size: 512,
    skip: /BG_01/,
    part: (n) => {
      const m = n.match(/(Palm_B08\d|Banana_B09\w?|Fern_B05\d|Monstera_B07\d)/);
      return m ? m[1].toLowerCase() : n;
    },
    move: (b) => [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2],
  },
];
for (const J of JOBS) {
  if (only.length && !only.includes(J.n)) continue;
  const d = await io.read(`_incoming/${J.src}.glb`);
  await d.transform(dedup(), dequantize(), weld());
  const root = d.getRoot(),
    scene = root.listScenes()[0],
    before = count(d),
    by = new Map(),
    parts = new Map();
  for (const n of root.listNodes()) {
    const m = n.getMesh();
    if (!m) continue;
    const name = n.getName(),
      M = n.getWorldMatrix();
    for (const p of m.listPrimitives()) {
      const mat = p.getMaterial();
      if (J.skip?.test(mat.getName())) continue;
      const c = p.clone();
      for (const s of c.listSemantics()) c.setAttribute(s, p.getAttribute(s).clone());
      c.setIndices(p.getIndices().clone());
      transformPrimitive(
        c,
        M.map((v, i) => (i % 4 < 3 ? v * J.scale : v)),
      );
      for (const s of c.listSemantics()) if (/TEXCOORD_[1-9]|COLOR|TANGENT/.test(s)) c.setAttribute(s, null);
      const id = J.part(name) + '|' + mat.getName();
      (by.get(id) ?? by.set(id, []).get(id)).push(c);
    }
  }
  for (const n of root.listNodes()) n.dispose();
  for (const [id, prims] of by) {
    const [part] = id.split('|');
    if (!parts.has(part)) {
      const mesh = d.createMesh(part);
      scene.addChild(d.createNode(part).setMesh(mesh));
      parts.set(part, mesh);
    }
    parts.get(part).addPrimitive(prims.length > 1 ? joinPrimitives(prims) : prims[0]);
  }
  for (const m of root.listMaterials()) {
    m.setNormalTexture(null)
      .setOcclusionTexture(null)
      .setMetallicRoughnessTexture(null)
      .setEmissiveTexture(null)
      .setMetallicFactor(0)
      .setRoughnessFactor(0.75);
    if (J.n === 'plants') m.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
    else m.setAlphaMode('OPAQUE');
  }
  d.createExtension(EXTTextureWebP).setRequired(true);
  await d.transform(prune(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: J.keep, error: J.err }), prune());
  for (const n of root.listNodes()) {
    const m = n.getMesh();
    if (!m) continue;
    const [x, y, z] = J.move(getBounds(n));
    for (const p of m.listPrimitives()) transformPrimitive(p, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  }
  for (const t of root.listTextures())
    t.setImage(
      await sharp(Buffer.from(t.getImage()))
        .resize(J.size, J.size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78, alphaQuality: 80 })
        .toBuffer(),
    ).setMimeType('image/webp');
  await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = `public/models/${J.n}.glz`,
    raw = Buffer.from(await io.writeBinary(d));
  fs.writeFileSync(out, zlib.gzipSync(raw, { level: 9 }));
  const b = getBounds(scene);
  console.log(
    J.n,
    before | 0,
    '->',
    count(d) | 0,
    'tris',
    (fs.statSync(out).size / 1e6).toFixed(2) + ' MB',
    [...parts.keys()].join(' '),
    root.listMaterials().length + ' materials',
    root.listTextures().length + ' textures',
    b.min.map((v) => v.toFixed(2)).join(','),
    b.max.map((v) => v.toFixed(2)).join(','),
  );
}
