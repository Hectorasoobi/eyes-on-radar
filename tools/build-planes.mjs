// The two detailed fighters, cut into named moving parts. Usage: node tools/build-planes.mjs
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import {
  getBounds,
  dedup,
  prune,
  weld,
  simplify,
  textureCompress,
  meshopt,
  joinPrimitives,
  transformPrimitive,
  dequantize,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const num = (n) => +(n.match(/^Object_(\d+)$/)?.[1] ?? -1);
export const PLANES = [
  {
    n: 'spitfire',
    src: 'spitfire2',
    span: 11.23,
    tex: [[1024, 2048], 512],
    keep: [1, 0.24],
    err: [0, 0.02],
    part(name, mat, b) {
      const k = num(name);
      if ([150, 160].includes(k)) return 'prop';
      if (
        [200, 242, 198, 236, 204, 240, 206, 208, 210].includes(k) ||
        (mat === 'Plane' && b.max[1] < -0.62 && Math.abs(b.min[0]) < 1.1 && b.min[2] > 1.3)
      )
        return 'gear';
      if (k === 184) return 'elevator';
      if (k === 214 || k === 216) return 'rudder';
      if ([70, 72, 74, 76, 78].includes(k)) return 'stick';
      if ([172, 228, 230, 232, 174].includes(k) && mat === 'GLASS') return 'canopy';
      return mat === 'Cabin' ? 'cockpit' : mat === 'GLASS' ? 'canopy' : 'body';
    },
  },
  {
    n: 'wildcat',
    src: 'wildcat',
    span: 11.58,
    tex: [[1024, 2048], 512],
    keep: [0.5, 0.075],
    err: [0.006, 0.04],
    part(name) {
      if (/^Helice/.test(name)) return 'prop';
      if (/^Puerta_cabina/.test(name)) return 'canopy';
      if (/^Timon_(Der|Izq)/.test(name)) return 'elevator';
      if (/^Timon_Prof/.test(name)) return 'rudder';
      if (/^Aleron/.test(name)) return 'aileron';
      if (/^(polySurface|Base_tren|Rueda|Tren)/i.test(name) && !/trasera/.test(name)) return 'gear';
      return 'body';
    },
  },
];
const count = (d) =>
  d
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
for (const P of PLANES)
  for (const [q, lod] of [
    ['hi', 0],
    ['lo', 1],
  ]) {
    const d = await io.read(`_incoming/sketchfab/${P.src}.glb`);
    await d.transform(dedup(), dequantize(), weld());
    const root = d.getRoot(),
      scene = root.listScenes()[0],
      all = getBounds(scene),
      k = P.span / (all.max[0] - all.min[0]),
      by = new Map(),
      before = count(d);
    for (const n of root.listNodes()) {
      const m = n.getMesh();
      if (!m) continue;
      const b = getBounds(n),
        M = n.getWorldMatrix();
      for (const p of m.listPrimitives()) {
        const mat = p.getMaterial(),
          part = P.part(n.getName(), mat.getName(), b);
        if (lod && /cockpit|stick/.test(part) && P.n === 'spitfire' && b.max[1] < 0.1) continue;
        const c = p.clone();
        for (const s of c.listSemantics()) c.setAttribute(s, p.getAttribute(s).clone());
        c.setIndices(p.getIndices().clone());
        transformPrimitive(
          c,
          M.map((v, i) => (i % 4 < 3 ? v * k : v)),
        );
        for (const s of c.listSemantics()) if (/TEXCOORD_[1-9]|COLOR|TANGENT/.test(s)) c.setAttribute(s, null);
        const id = part + '|' + mat.getName();
        (by.get(id) ?? by.set(id, []).get(id)).push(c);
      }
    }
    for (const n of root.listNodes()) n.dispose();
    const parts = new Map();
    for (const [id, prims] of by) {
      const [part] = id.split('|');
      if (!parts.has(part)) {
        const mesh = d.createMesh(part),
          node = d.createNode(part).setMesh(mesh);
        scene.addChild(node);
        parts.set(part, mesh);
      }
      parts.get(part).addPrimitive(prims.length > 1 ? joinPrimitives(prims) : prims[0]);
    }
    for (const m of root.listMaterials())
      if (!/GLASS|Cabina_MAT|glass|vidrio/i.test(m.getName())) m.setAlphaMode('OPAQUE');
    d.createExtension(EXTTextureWebP).setRequired(true);
    await d.transform(
      prune(),
      weld(),
      ...(P.keep[lod] < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: P.keep[lod], error: P.err[lod] })] : []),
      prune(),
    );
    const body = P.n === 'spitfire' ? /^Plane$/ : /Chasis/;
    for (const t of root.listTextures()) {
      const big = root
          .listMaterials()
          .some(
            (m) =>
              body.test(m.getName()) && [m.getBaseColorTexture(), ...(lod ? [] : [m.getNormalTexture()])].includes(t),
          ),
        size = lod ? (big ? 1024 : 256) : big ? P.tex[0][1] : P.tex[0][0];
      t.setImage(
        await sharp(Buffer.from(t.getImage()))
          .resize(size, size, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer(),
      ).setMimeType('image/webp');
    }
    // parts turn about their own hinge: keep it in extras
    for (const n of root.listNodes()) {
      if (!n.getMesh()) continue;
      const b = getBounds(n);
      n.setExtras({ min: b.min, max: b.max });
    }
    await d.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const out = `public/models/${P.n}.${q}.glb`;
    await io.write(out, d);
    const bb = getBounds(scene);
    console.log(
      P.n,
      q,
      before | 0,
      '->',
      count(d) | 0,
      'tris',
      (fs.statSync(out).size / 1e6).toFixed(2) + 'MB',
      [...parts.keys()].join(' '),
      bb.min.map((v) => v.toFixed(2)).join(','),
      bb.max.map((v) => v.toFixed(2)).join(','),
    );
  }
