// Loads third-party props, trims triangles and returns world-ready pieces for the ship builder.
import * as THREE from 'three';
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import { relabel } from './relabel.mjs';
await MeshoptSimplifier.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const ph = (n) => ({
  src: `_incoming/ship/ph/${n}/${n}.gltf`,
  credit: ['Poly Haven', `https://polyhaven.com/a/${n}`, 'CC0 1.0', n],
});
const sf = (n, uid, t, by) => ({
  src: `_incoming/ship/sf/${n}.glb`,
  credit: [by + ' (Sketchfab)', `https://sketchfab.com/3d-models/${uid}`, 'CC BY 4.0', t],
});
const kit = (n) => ({
  src: `_incoming/models/sub/${n}.glb`,
  credit: [
    '3dassets.dev contributors (AI-generated)',
    'https://3dassets.dev/packs/submarine-interior-and-control-room',
    'CC0 1.0',
    n,
  ],
});
// s: scale (number or xyz). tris: budget. keep/drop: node-name filters. anchor: 'floor' or 'center' or 'back'.
export const PROPS = {
  desk: { ...ph('metal_office_desk'), s: [0.7, 0.96, 0.64], tris: 3000, tex: 1024 },
  desk2: { ...ph('metal_office_desk'), s: [0.95, 0.96, 0.72], tris: 3000, tex: 1024, as: 'desk' },
  chair: { ...ph('painted_wooden_chair_02'), s: 0.74, tris: 1300, tex: 512 },
  stool: { ...ph('metal_stool_02'), s: 1.05, tris: 2200, tex: 512 },
  lamp: { ...ph('industrial_wall_lamp'), s: 0.95, tris: 1500, tex: 512, anchor: 'back', err: 0.03 },
  crate: { ...ph('wooden_military_crate'), s: 0.95, tris: 4000, tex: 512 },
  crate2: { ...ph('old_military_crate'), s: 0.9, tris: 3500, tex: 512, keep: /_a$/ },
  suitcase: { ...ph('vintage_suitcase'), s: 0.85, tris: 3500, tex: 512, keep: /suitcase_02/ },
  radio: { ...ph('vintage_radio_transceiver'), s: 1, tris: 7000, err: 0.05, tex: 1024, drop: /antenna/ },
  scope: { ...ph('vintage_spacecraft_instrument'), s: 1.15, tris: 6000, tex: 1024 },
  powerbox: { ...ph('power_box_01'), s: 1, tris: 1600, err: 0.05, tex: 512, anchor: 'back' },
  toolbox: { ...ph('metal_toolbox'), s: 1, tris: 3500, tex: 512 },
  rack: { ...ph('worn_metal_rack'), s: [1, 1, 0.8], tris: 2500, tex: 512 },
  binocs: { ...ph('vintage_binocular'), s: 1, tris: 1500, err: 0.05, tex: 512 },
  compass: { ...ph('seadogs_compass'), s: 1.1, tris: 1600, err: 0.05, tex: 512 },
  books: { ...ph('book_encyclopedia_set_01'), s: 0.8, tris: 2500, err: 0.3, tex: 512, sloppy: /paper/ },
  notebook: { ...ph('binder_notebook'), s: 1, tris: 2500, tex: 512 },
  jug: { ...ph('jug_01'), s: 0.8, tris: 1500, tex: 256 },
  clockA: { ...ph('alarm_clock_01'), s: 1, tris: 3000, tex: 512 },
  frame: { ...ph('standing_picture_frame_01'), s: 0.9, tris: 900, tex: 256, drop: /xx/ },
  lifejacket: { ...ph('life_jacket'), s: 0.72, tris: 3500, tex: 512, anchor: 'back' },
  lifebuoy: { ...ph('lifebuoy'), s: 1, tris: 3000, tex: 512, anchor: 'back' },
  boots: { ...ph('rubber_boots'), s: 0.85, tris: 2500, tex: 512, keep: /boots_(l|r)$/ },
  lighter: { ...ph('vintage_lighter'), s: 1.25, tris: 1300, tex: 256, anchor: 'raw', drop: /hinge/ },
  lid: {
    ...ph('vintage_lighter'),
    s: 1.25,
    tris: 600,
    tex: 256,
    anchor: 'raw',
    keep: /hinge/,
    as: 'lighter',
    pose: (n) => n.setRotation([0, 0, 0, 1]) /* shut */,
  },
  bin: { ...ph('metal_trash_can'), s: 0.55, tris: 2500, tex: 512, keep: /(01|_a|can)$/ },
  clip: { ...ph('clipboard'), s: 1, tris: 1200, tex: 512 },
  ukulele: { ...ph('Ukulele_01'), s: 1.05, tris: 2600, tex: 512, anchor: 'back' },
  chess: { ...ph('chess_set'), s: 0.72, tris: 9000, err: 0.03, tex: 512, drop: /piece_pawn_white_04/ },
  pawn: { ...ph('chess_set'), s: 0.72, tris: 420, err: 0.03, tex: 512, keep: /piece_pawn_white_04/, as: 'chess' },
  baseball: { ...ph('baseball_01'), s: 0.95, tris: 900, err: 0.05, tex: 256 },
  bucket: { ...ph('wooden_bucket_01'), s: 0.95, tris: 1600, err: 0.03, tex: 512 },
  tools: { ...ph('stationery_supplies'), s: 1, tris: 1500, err: 0.05, tex: 256 },
  pads: { ...ph('office_notepads'), s: 1, tris: 600, tex: 256 },
  flashlight: { ...ph('signal_flashlight'), s: 1.1, tris: 1500, err: 0.05, tex: 256 },
  sconce: { ...ph('industrial_caged_sconce'), s: 0.8, tris: 2600, err: 0.05, tex: 512, keep: /_(a|mount|light)$/ },
  bowl: { ...ph('wooden_bowl_01'), s: 1, tris: 1400, err: 0.05, tex: 512 },
  apple: { ...ph('food_apple_01'), s: 1, tris: 500, err: 0.08, tex: 256 },
  cans: { ...ph('russian_food_cans_01'), s: 1, tris: 900, tex: 512 },
  potb: { ...ph('brass_pot_01'), s: 1, tris: 2000, tex: 512 },
  pan: { ...ph('brass_pan_01'), s: 1.1, tris: 1200, tex: 512 },
  extinguisher: { ...ph('korean_fire_extinguisher_01'), s: 0.9, tris: 2600, err: 0.05, tex: 512 },
  barrel: { ...ph('Barrel_01'), s: 0.95, tris: 1800, tex: 512 },
  ammo: { ...ph('ammo_box'), s: 1.1, tris: 1500, err: 0.05, tex: 512 },
  door: {
    ...sf('door', '153c7436da9b47e59f7539c1c54104f1', 'Bunker Door', 'Skotcher'),
    s: 0.0065,
    tris: 3600,
    err: 0.03,
    tex: 1024,
  },
  telegraph: {
    ...sf('telegraph', '375dde5c4b284663a0017f5d2951941f', "Ship's Telegraph Single Handled", 'stefan.andolf'),
    s: 0.95,
    tris: 4000,
    err: 0.03,
    tex: 1024,
  },
  helm: {
    ...sf('helm', '019353daa98b4bbd89a4b1339fcddf34', 'Ship Helm', 'sidouw'),
    s: 0.0064,
    tris: 4000,
    err: 0.03,
    tex: 1024,
  },
  r1155: {
    ...sf('r1155', '6b20bd220b624f0b863d759ac1e5ded8', '[XYZ_school]_course_work_draft', 'iraida'),
    s: 1.35,
    tris: 14000,
    err: 0.2,
    drop: /Shurup/,
    tex: 1024,
  },
  p305: {
    ...sf('p305', 'e673bee3f8e749938d9aafe813547f34', 'P-305 Soviet radio', 'everlastinggrey'),
    s: 0.0085,
    tris: 4500,
    err: 0.03,
    tex: 1024,
  },
  tornister: {
    ...sf('tornister', '6ab04bbde1624a0d8534b4db1b19f35c', 'Tornister E. b.', 'Kiiba'),
    s: 0.27,
    tris: 6000,
    tex: 1024,
  },
  switchboard: {
    ...sf('switchboard', '211586a07e2547c699f4853c9a397f7d', 'Electrical Switchboard', 'Marcin.Kwiatkowski'),
    s: 1.25,
    tris: 1900,
    tex: 1024,
    anchor: 'back',
  },
  phone: {
    ...sf('fieldphone', 'bccb73645bfa4925b76d4d52a5be3711', 'German Field Telephone', 'rayferric'),
    s: 0.95,
    tris: 2500,
    err: 0.05,
    tex: 512,
  },
  gauge: {
    ...sf('gauge', '95cf5b63b15549a2a173bb480577b6a9', 'Pressure gauge', 'takeboncog'),
    s: 0.064,
    tris: 1400,
    err: 0.05,
    tex: 512,
    anchor: 'back',
    pose: (n) => n.setRotation([0, 0, 0, 1]) /* the model comes tilted */,
  },
  banker: {
    ...sf('lamp', 'cecd36db0c90422cbd81c2a0c3ace4f0', 'Old Table Lamp V01', 'mar.cos.'),
    s: 1.1,
    tris: 1700,
    tex: 512,
  },
};
const cache = new Map();
// Splits off every connected part that lies inside the hand wheel's box.
function splitWheel(q) {
  const n = q.pos.length / 3,
    up = Array.from({ length: n }, (_, i) => i),
    f = (a) => {
      while (up[a] !== a) a = up[a] = up[up[a]];
      return a;
    },
    seen = new Map(),
    P = (i, k) => q.pos[i * 3 + k];
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((j) => Math.round(P(i, j) * 2000)).join();
    seen.has(k) ? (up[f(i)] = f(seen.get(k))) : seen.set(k, i);
  }
  for (let i = 0; i < q.idx.length; i += 3) {
    up[f(q.idx[i])] = f(q.idx[i + 1]);
    up[f(q.idx[i + 1])] = f(q.idx[i + 2]);
  }
  const lo = new Map(),
    hi = new Map();
  for (const v of q.idx) {
    const r = f(v),
      a = lo.get(r) ?? [9, 9, 9],
      b = hi.get(r) ?? [-9, -9, -9];
    for (let k = 0; k < 3; k++) {
      a[k] = Math.min(a[k], P(v, k));
      b[k] = Math.max(b[k], P(v, k));
    }
    lo.set(r, a);
    hi.set(r, b);
  }
  let ox = 1e9,
    oy = 1e9,
    oz = 0;
  {
    let z0 = 1e9,
      z1 = -1e9;
    for (let i = 0; i < n; i++) {
      ox = Math.min(ox, P(i, 0));
      oy = Math.min(oy, P(i, 1));
      z0 = Math.min(z0, P(i, 2));
      z1 = Math.max(z1, P(i, 2));
    }
    oz = (z0 + z1) / 2;
  }
  const cx = ox + 0.19;
  const isWheel = (r) => {
    const a = lo.get(r),
      b = hi.get(r);
    return (
      a[0] - cx > 0.045 &&
      Math.max(Math.abs((a[1] + b[1]) / 2 - oy - 0.841), Math.abs((a[2] + b[2]) / 2 - oz + 0.07)) < 0.15 &&
      b[1] - a[1] < 0.31 &&
      b[2] - a[2] < 0.31
    );
  };
  const cut = (w) => {
    const map = new Map(),
      out = { pos: [], nrm: [], uv: [], idx: [] };
    for (let i = 0; i < q.idx.length; i += 3) {
      if (isWheel(f(q.idx[i])) !== w) continue;
      for (let k = 0; k < 3; k++) {
        const v = q.idx[i + k];
        if (!map.has(v)) {
          map.set(v, map.size);
          for (let j = 0; j < 3; j++) {
            out.pos.push(P(v, j));
            out.nrm.push(q.nrm[v * 3 + j]);
          }
          out.uv.push(q.uv[v * 2], q.uv[v * 2 + 1]);
        }
        out.idx.push(map.get(v));
      }
    }
    return {
      ...q,
      pos: Float32Array.from(out.pos),
      nrm: Float32Array.from(out.nrm),
      uv: Float32Array.from(out.uv),
      idx: Uint32Array.from(out.idx),
      part: w ? 'wheel' : undefined,
    };
  };
  const w = cut(true);
  {
    // the other side of the door gets the same wheel, turned round
    const zc = oz - 0.07,
      xm = cx - 0.015,
      m = w.pos.length / 3,
      two = (a, f) => Float32Array.from([...a, ...f]),
      P2 = [],
      N2 = [];
    for (let i = 0; i < m; i++) {
      P2.push(2 * xm - w.pos[i * 3], w.pos[i * 3 + 1], 2 * zc - w.pos[i * 3 + 2]);
      N2.push(-w.nrm[i * 3], w.nrm[i * 3 + 1], -w.nrm[i * 3 + 2]);
    }
    w.pos = two(w.pos, P2);
    w.nrm = two(w.nrm, N2);
    w.uv = two(w.uv, w.uv);
    w.idx = Uint32Array.from([...w.idx, ...Array.from(w.idx, (v) => v + m)]);
  }
  console.log('wheel', w.idx.length / 3, 'tris');
  return w.idx.length ? [cut(false), w] : [q];
}
export async function loadProp(id) {
  if (cache.has(id)) return cache.get(id);
  const p = PROPS[id],
    doc = await io.read(p.src),
    root = doc.getRoot();
  await relabel(id, doc);
  for (const n of root.listNodes()) {
    const nm = n.getName();
    if (n.getMesh() && ((p.keep && !p.keep.test(nm)) || (p.drop && p.drop.test(nm)))) n.setMesh(null);
  }
  if (p.pose) root.listNodes().forEach(p.pose);
  for (const a of root.listAnimations()) a.dispose();
  const live = () => root.listNodes().filter((n) => n.getMesh());
  const count = () =>
    live()
      .flatMap((n) => n.getMesh().listPrimitives())
      .reduce((s, q) => s + (q.getIndices()?.getCount() ?? q.getAttribute('POSITION').getCount()) / 3, 0);
  const before = count();
  await doc.transform(dedup(), weld());
  if (before > p.tris)
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: p.tris / before, error: p.err || 0.012 }));
  const pieces = [],
    box = new THREE.Box3(),
    v = new THREE.Vector3(),
    S = [].concat(p.s).length === 3 ? p.s : [p.s, p.s, p.s];
  for (const n of live()) {
    const M = new THREE.Matrix4().fromArray(n.getWorldMatrix()),
      NM = new THREE.Matrix3().getNormalMatrix(M),
      flip = M.determinant() < 0;
    for (const q of n.getMesh().listPrimitives()) {
      if (q.getMode() !== 4) continue;
      let P = q.getAttribute('POSITION'),
        N = q.getAttribute('NORMAL'),
        U = q.getAttribute('TEXCOORD_0'),
        c = P.getCount(),
        pos = new Float32Array(c * 3),
        nrm = new Float32Array(c * 3),
        uv = new Float32Array(c * 2),
        e = [];
      for (let i = 0; i < c; i++) {
        v.fromArray(P.getElement(i, e)).applyMatrix4(M);
        v.x *= S[0];
        v.y *= S[1];
        v.z *= S[2];
        box.expandByPoint(v);
        v.toArray(pos, i * 3);
        if (N) v.fromArray(N.getElement(i, e)).applyMatrix3(NM);
        v.x /= S[0];
        v.y /= S[1];
        v.z /= S[2];
        v.normalize().toArray(nrm, i * 3);
        if (U) {
          U.getElement(i, e);
          uv[i * 2] = e[0];
          uv[i * 2 + 1] = e[1];
        }
      }
      let idx = q.getIndices()
        ? Uint32Array.from(q.getIndices().getArray())
        : Uint32Array.from({ length: c }, (_, i) => i);
      if (flip)
        for (let i = 0; i < idx.length; i += 3) {
          const t = idx[i];
          idx[i] = idx[i + 1];
          idx[i + 1] = t;
        }
      if (p.drop && p.drop.test(q.getMaterial()?.getName() || '') && idx.length < 1300) continue;
      if (p.sloppy && p.sloppy.test(q.getMaterial()?.getName() || '')) {
        idx = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, 150 * 3, 0.2)[0];
      }
      const m = q.getMaterial(),
        base = m?.getBaseColorFactor() || [1, 1, 1, 1];
      {
        const map = new Map(),
          P2 = [],
          N2 = [],
          U2 = [],
          I2 = new Uint32Array(idx.length);
        for (let i = 0; i < idx.length; i++) {
          const v = idx[i];
          let k = map.get(v);
          if (k === undefined) {
            k = map.size;
            map.set(v, k);
            P2.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
            N2.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
            U2.push(uv[v * 2], uv[v * 2 + 1]);
          }
          I2[i] = k;
        }
        pos = Float32Array.from(P2);
        nrm = Float32Array.from(N2);
        uv = Float32Array.from(U2);
        idx = I2;
      }
      pieces.push({
        pos,
        nrm,
        uv,
        idx,
        mat: `p:${p.as || id}:${m?.getName() || 'm'}`,
        base,
        material: m,
        glass:
          m?.getAlphaMode() === 'BLEND' ||
          /glass/i.test(m?.getName() || '') ||
          !!m?.getExtension('KHR_materials_transmission'),
        tex: p.tex,
      });
    }
  }
  if (id === 'door') pieces.splice(0, pieces.length, ...pieces.flatMap(splitWheel));
  const c = box.getCenter(new THREE.Vector3()),
    off =
      p.anchor === 'raw'
        ? [0, 0, 0]
        : p.anchor === 'back'
          ? [c.x, c.y, box.min.z]
          : p.anchor === 'center'
            ? c.toArray()
            : [c.x, box.min.y, c.z];
  for (const q of pieces)
    for (let i = 0; i < q.pos.length; i += 3) {
      q.pos[i] -= off[0];
      q.pos[i + 1] -= off[1];
      q.pos[i + 2] -= off[2];
    }
  const out = { pieces, size: box.getSize(new THREE.Vector3()).toArray(), tris: Math.round(count()) };
  cache.set(id, out);
  return out;
}
