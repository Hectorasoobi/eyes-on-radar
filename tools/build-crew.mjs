// Converts Microsoft Rocketbox avatars and motion clips (MIT) to compact GLB: 1942 navy clothes, caps and helmets. Usage: npm run crew [-- clips | name ...]
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
console.warn = () => {};
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { weld, meshopt, resample, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const IN = '_incoming/crew/f',
  OUT = 'public/models/crew',
  only = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const CHAMBRAY = [108, 121, 138],
  CHAMBRAY2 = [126, 136, 148],
  DENIM = [40, 46, 62],
  KHAKI = [178, 162, 126],
  KHAKI2 = [154, 138, 104],
  WHITE = [212, 208, 198],
  HBT = [94, 99, 84],
  DECKBLUE = [66, 78, 98],
  BLACK = [40, 36, 34],
  BROWN = [86, 58, 38];
// plain: a print that is covered, with cloth from back (rows of the same picture).
// arm: where bare skin starts on the sleeves (texture height), left and right. drop: loose modern things left out (a hospital badge, pens).
// strap: a steel watch band turned into leather [box, rows]. keep: a box left in its own colours.
// clean: spots covered with cloth from next to them [x, y, half width, half height, dx, dy]. ribbons: a name tag turned into ribbon bars.
export const WHO = {
  commander: { src: 'Pilot_Male_01', ribbons: [0.4085, 0.4865, 0.9715, 1] },
  officer: { src: 'Pilot_Male_03' },
  helmsman: { src: 'Police_Male_05' },
  navigator: { src: 'Pilot_Male_02', ribbons: [0.4085, 0.4865, 0.9715, 1] },
  sailor: { src: 'Wood_Male_01', old: true },
  sinan: { src: 'Male_Adult_08', shirt: KHAKI, pants: KHAKI2, shoes: BROWN, arm: [0.73, 0.73] },
  joe: {
    src: 'Male_Adult_06',
    shirt: CHAMBRAY,
    pants: DENIM,
    shoes: BLACK,
    arm: [0.712, 0.848],
    hat: 'dixie',
    clean: [[0.608, 0.819, 0.014, 0.014, -0.045, 0]],
  },
  eddie: {
    src: 'Male_Adult_16',
    shirt: WHITE,
    pants: DENIM,
    shoes: BLACK,
    arm: [0.572, 0.572],
    plain: [0.415, 0.585, 0.525, 0.745],
    back: [0.13, 0.345],
    clean: [[0.5, 0.434, 0.016, 0.014, 0.034, 0]],
    strap: [
      0.478,
      0.612,
      0.87,
      0.97,
      [
        [0.8895, 0.907],
        [0.9155, 0.9325],
      ],
    ],
    keep: [0.374, 0.612, 0.87, 0.97],
  },
  frank: { src: 'Male_Adult_14', shirt: CHAMBRAY2, pants: DENIM, shoes: BLACK, arm: [0.842, 0.842] },
  pete: { src: 'Male_Adult_02', shirt: CHAMBRAY, pants: DENIM, shoes: BLACK, arm: [0.833, 0.833], hat: 'dixie' },
  bill: {
    src: 'Security_Male_01',
    shirt: KHAKI,
    pants: KHAKI2,
    shoes: BLACK,
    arm: [0.84, 0.84],
    clean: [
      [0.1543, 0.523, 0.0275, 0.0275, 0, 0.068],
      [0.8565, 0.522, 0.0275, 0.0275, 0, 0.068],
      [0.569, 0.4604, 0.0125, 0.0085, 0, -0.021],
      [0.5475, 0.4604, 0.0115, 0.0085, 0.008, -0.021],
    ],
  },
  george: {
    src: 'Medical_Male_01',
    shirt: WHITE,
    pants: WHITE,
    shoes: BLACK,
    arm: [0.842, 0.842],
    hat: 'cook',
    drop: [0.45, 0.6, 0.9, 0.95],
  },
  ray: { src: 'Construction_Male_02', shirt: HBT, pants: HBT, shoes: BLACK, arm: [0.83, 0.83], hat: 'steel' },
  mike: {
    src: 'Construction_Male_05',
    shirt: DECKBLUE,
    pants: DECKBLUE,
    shoes: BLACK,
    arm: [0.83, 0.83],
    hat: 'cloth',
  },
};
export const CLIPS = {
  idle: 'm_idle_neutral_01',
  idle2: 'm_idle_neutral_03',
  breathe: 'm_idle_breathe_01',
  wait: 'm_idle_waiting_01',
  nervous: 'm_idle_nervous_01',
  look: 'm_idle_look_around_01',
  stretch: 'm_idle_stretch_arms_01',
  yawn: 'm_idle_yawn_01',
  talk: 'm_gestic_talk_neutral_01',
  talk2: 'm_gestic_talk_relaxed_02',
  talk3: 'm_gestic_talk_self_assured_01',
  point: 'm_gestic_talk_right_01',
  excited: 'm_gestic_talk_excited_01',
  angry: 'm_gestic_talk_angry_01',
  nod: 'm_gestic_listen_accept_01',
  laugh: 'm_gestic_laugh_low',
  think: 'm_gestic_thoughtful_01',
  wave: 'm_wave_01',
  cheer: 'm_cheer_01',
  walk: 'm_walk_neutral',
  stroll: 'm_walk_slow_01',
  hurry: 'm_walk_fast_01',
  run: 'm_run_fast_01',
  jog: 'm_run_neutral',
  limp: 'm_run_injured',
  work: 'm_work_table',
  workmid: 'm_work_mid',
  crouch: 'm_crouch_idle',
  papers: 'm_documents_idle',
  newspaper: 'm_newspaper_hand_idle',
  drink: 'm_drink_drinking',
  mug: 'm_drink_idle',
  door: 'm_try_door_outwards',
  sit: 'm_sit_chair_idle_neutral_01',
  sit2: 'm_sit_chair_idle_relaxed_01',
  standup: 'm_sit_stand_up_chair_01',
  table: 'm_sit_table_idle_neutral_01',
  table2: 'm_sit_table_idle_relaxed_01',
  tablelook: 'm_sit_table_idle_look_around',
  shrug: 'm_sit_table_gestic_shrug_01',
  tablethink: 'm_sit_table_gestic_thoughtful',
};
const load = (f) => {
  const b = fs.readFileSync(`${IN}/${f}`),
    g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  g.updateMatrixWorld(true);
  return g;
};
const skip = /Nub|Footsteps|MotionExtraction/;
const png = (f) =>
  sharp(execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1e9 }));
function skeleton(doc, group, scene) {
  const map = new Map(),
    top = group.children.find((o) => o.isBone),
    hold = doc.createNode('root');
  scene.addChild(hold);
  const go = (b, parent) => {
    if (skip.test(b.name)) return;
    const n = doc
      .createNode(b.name)
      .setTranslation(b.position.clone().multiplyScalar(0.01).toArray())
      .setRotation(b.quaternion.toArray());
    parent.addChild(n);
    map.set(b.name, n);
    b.children.filter((c) => c.isBone).forEach((c) => go(c, n));
  };
  go(top, hold);
  return map;
}
const want = (n) => !only.length || only.includes(n);
if (want('clips')) {
  const doc = new Document(),
    buf = doc.createBuffer(),
    scene = doc.createScene();
  let nodes;
  for (const [name, f] of Object.entries(CLIPS)) {
    const g = load(f + '.max.fbx');
    nodes ??= skeleton(doc, g, scene);
    const clip = g.animations[0],
      a = doc.createAnimation(name);
    for (const t of clip.tracks) {
      const [bone, prop] = t.name.split('.');
      const n = nodes.get(bone);
      if (
        !n ||
        prop === 'scale' ||
        (prop === 'position' && !/^Bip01(_Pelvis)?$/.test(bone)) ||
        /Finger[0-4][12]$|Toe|Eye|Jaw|Mouth|Lip|Brow|Cheek|Tongue|Lid|Masseter|Caninus|Nose/i.test(bone)
      )
        continue;
      const k = prop === 'position' ? 3 : 4,
        step = 2,
        T = [],
        VV = [];
      for (let i = 0; i < t.times.length; i += step) {
        T.push(t.times[i]);
        for (let j = 0; j < k; j++) VV.push(prop === 'position' ? t.values[i * k + j] * 0.01 : t.values[i * k + j]);
      }
      if (prop === 'position' && /^(walk|stroll|hurry|run|jog|limp)$/.test(name))
        for (const ax of [0, 2]) {
          for (let i = ax; i < VV.length; i += 3) if (bone === 'Bip01') VV[i] = 0;
        } // walk in place
      const s = doc
        .createAnimationSampler()
        .setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array(T)).setBuffer(buf))
        .setOutput(
          doc
            .createAccessor()
            .setType(k === 3 ? 'VEC3' : 'VEC4')
            .setArray(new Float32Array(VV))
            .setBuffer(buf),
        );
      a.addSampler(s).addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(n)
          .setTargetPath(prop === 'position' ? 'translation' : 'rotation')
          .setSampler(s),
      );
    }
  }
  await doc.transform(resample({ tolerance: 0.0008 }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(`${OUT}/clips.glb`, doc);
  console.log('clips', Object.keys(CLIPS).length, Math.round(fs.statSync(`${OUT}/clips.glb`).size / 1024) + 'KB');
}
// Repaint the clothes: every avatar shares one texture layout (legs in the top corners, torso in the middle, sleeves below the legs).
function zones(size, tris) {
  // tris: [zone, u0, v0, u1, v1, u2, v2]
  let map = new Uint8Array(size * size);
  for (const [z, ...t] of tris) {
    const p = t.map((x) => x * size),
      x0 = Math.max(0, Math.floor(Math.min(p[0], p[2], p[4]))),
      x1 = Math.min(size - 1, Math.ceil(Math.max(p[0], p[2], p[4]))),
      y0 = Math.max(0, Math.floor(Math.min(p[1], p[3], p[5]))),
      y1 = Math.min(size - 1, Math.ceil(Math.max(p[1], p[3], p[5]))),
      e = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax),
      A = e(p[0], p[1], p[2], p[3], p[4], p[5]);
    if (Math.abs(A) < 1e-9) continue;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const w0 = e(p[2], p[3], p[4], p[5], x + 0.5, y + 0.5) / A,
          w1 = e(p[4], p[5], p[0], p[1], x + 0.5, y + 0.5) / A;
        if (w0 > -0.02 && w1 > -0.02 && w0 + w1 < 1.02) map[y * size + x] = z;
      }
  }
  for (let it = 0; it < 7; it++) {
    const o = map.slice();
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        if (!map[i]) o[i] = map[i - 1] || map[i + 1] || map[i - size] || map[i + size];
      }
    map = o;
  }
  return map;
}
async function repaint(s, W, tris) {
  const { data: d, info: q } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true }),
    w = q.width,
    h = q.height,
    map = zones(w, tris),
    NAME = [null, 'pants', 'shoes', 'shirt', 'arm', null],
    zone = (i) => {
      const z = NAME[map[i]];
      if (z !== 'arm') return z;
      return Math.floor(i / w) / h < W.arm[i % w < w / 2 ? 0 : 1] ? 'shirt' : null;
    },
    sum = {},
    n = {},
    L = (k) => d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11;
  for (let i = 0; i < w * h; i++) {
    const l = L(i * 3),
      z = l < 9 ? null : zone(i);
    if (z) {
      sum[z] = (sum[z] || 0) + l;
      n[z] = (n[z] || 0) + 1;
    }
  }
  /* the print on the chest is covered with cloth from the back of the same shirt, folds and all (the picture runs front, collar, back) */ const o =
      Buffer.from(d),
    Lo = (x, y) => {
      const k = (Math.round(y * h) * w + Math.round(x * w)) * 3;
      return o[k] * 0.3 + o[k + 1] * 0.59 + o[k + 2] * 0.11;
    },
    back = (y) => W.back[0] + ((W.plain[3] - y) / (W.plain[3] - W.plain[2])) * (W.back[1] - W.back[0]);
  let patch = 1;
  if (W.plain) {
    const [x0, x1, y0, y1] = W.plain;
    let a = 0,
      b = 0;
    for (let t = 0; t < 1; t += 0.01) {
      for (const x of [x0 - 0.012, x1 + 0.012]) a += Lo(x, y0 + (y1 - y0) * t);
      for (const y of [y0 - 0.012, y1 + 0.012]) a += Lo(x0 + (x1 - x0) * t, y);
      for (const x of [0.2, 0.4, 0.6, 0.8]) b += Lo(x0 + (x1 - x0) * x, back(y0 + (y1 - y0) * t));
    }
    patch = a / b;
  }
  for (let i = 0; i < w * h; i++) {
    const z = zone(i);
    if (!z) continue;
    const k = i * 3,
      avg = sum[z] / n[z],
      x = (i % w) / w,
      y = Math.floor(i / w) / h;
    if (W.keep && x > W.keep[0] && x < W.keep[1] && y > W.keep[2] && y < W.keep[3]) continue;
    let l = L(k);
    if (W.plain) {
      const [x0, x1, y0, y1] = W.plain,
        e = (Math.min(x - x0, x1 - x, y - y0, y1 - y) + 0.022) / 0.032;
      if (e > 0) l += (Lo(x, back(y)) * patch - l) * Math.min(1, e);
    }
    const t = W[z],
      r = Math.min(1.5, Math.pow(Math.max(l, 3) / avg, z === 'pants' ? 0.62 : 0.85));
    for (let c = 0; c < 3; c++) d[k + c] = Math.min(255, t[c] * r);
  }
  return sharp(d, { raw: { width: w, height: h, channels: 3 } });
}
// Small repairs on the body texture before anything else.
async function touch(s, W) {
  const { data: d, info: q } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true }),
    w = q.width,
    h = q.height,
    o = Buffer.from(d);
  for (const [cx, cy, rx, ry, dx, dy] of W.clean ?? [])
    for (let y = Math.floor((cy - ry * 1.5) * h); y < (cy + ry * 1.5) * h; y++)
      for (let x = Math.floor((cx - rx * 1.5) * w); x < (cx + rx * 1.5) * w; x++) {
        const ex = Math.abs(x / w - cx) / rx,
          ey = Math.abs(y / h - cy) / ry,
          r = rx === ry ? Math.hypot(ex, ey) : Math.max(ex, ey),
          k = Math.max(0, Math.min(1, (1.3 - r) / 0.28));
        if (!k) continue;
        const i = (y * w + x) * 3,
          j = (Math.round(y + dy * h) * w + Math.round(x + dx * w)) * 3;
        for (let c = 0; c < 3; c++) d[i + c] = o[i + c] + (o[j + c] - o[i + c]) * k;
      }
  if (W.strap) {
    const [x0, x1, y0, y1, rows] = W.strap;
    for (let y = Math.floor(y0 * h); y < y1 * h; y++)
      for (let x = Math.floor(x0 * w); x < x1 * w; x++) {
        let g = 0.92 + 0.08 * Math.sin(x * 0.9 + Math.sin(y * 1.7) * 2) + (Math.random() - 0.5) * 0.08,
          st = 0;
        for (const [a, b] of rows) {
          const t = (y / h - a) / (b - a);
          if (t < -0.1 || t > 1.1) continue;
          const e = Math.min(t, 1 - t);
          g *= e < 0.1 ? 0.6 : 1;
          if (e > 0.13 && e < 0.21 && ((x * 1024) / w) % 7 < 4.4) st = 1;
        }
        const i = (y * w + x) * 3,
          c0 = st ? [188, 164, 118] : [104, 68, 42];
        for (let c = 0; c < 3; c++) d[i + c] = c0[c] * g;
      }
  }
  if (W.ribbons) {
    const [x0, x1, y0, y1] = W.ribbons,
      N = [22, 28, 52],
      Y = [196, 158, 58],
      R = [142, 34, 34],
      S = [212, 206, 190],
      G = [58, 92, 58],
      B = [44, 74, 124],
      M = [98, 26, 34],
      BARS = [
        [N, N, N, S, S, N, N, N],
        [Y, B, S, R, Y, Y, R, S, B, Y],
        [B, B, Y, R, R, Y, B, B],
        [R, Y, Y, Y, Y, Y, Y, R],
        [M, M, R, Y, G, B, G, Y, R, M, M],
        [M, M, M, S, M, M, M],
      ];
    for (let y = Math.floor(y0 * h); y < Math.min(h, y1 * h); y++)
      for (let x = Math.floor(x0 * w); x < x1 * w; x++) {
        const u = ((x / w - x0) / (x1 - x0)) * 3,
          t = ((y / h - y0) / (y1 - y0)) * 2,
          a = u % 1,
          b = t % 1,
          bar = BARS[Math.min(1, Math.floor(t)) * 3 + Math.min(2, Math.floor(u))],
          c0 =
            a < 0.04 || a > 0.96 || b < 0.1 || b > 0.9
              ? [14, 14, 16]
              : bar[Math.min(bar.length - 1, Math.floor(((a - 0.04) / 0.92) * bar.length))],
          g = 0.9 + 0.1 * Math.sin(y * 2.1 + x);
        for (let c = 0; c < 3; c++) d[(y * w + x) * 3 + c] = c0[c] * g;
      }
  }
  return sharp(d, { raw: { width: w, height: h, channels: 3 } });
}
const oldSailor = (head) => async (s) => {
  const { data: d, info: q } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < q.width * q.height; i++) {
    const x = (i % q.width) / q.width,
      y = Math.floor(i / q.width) / q.height,
      k = i * 3,
      l = (d[k] + d[k + 1] + d[k + 2]) / 3;
    if (head) {
      if ((y < 0.235 && (x < 0.34 || x > 0.64) && l > 22 && d[k] - d[k + 2] < 90) || (y > 0.71 && x > 0.19 && l > 22))
        for (let j = 0; j < 3; j++) d[k + j] = Math.min(255, l * 1.45 + [14, 12, 6][j]);
    } else {
      const jean = y < 0.437 && (x < 0.31 || x > 0.69),
        brown = d[k] > d[k + 2] * 1.35;
      if (jean && !brown) {
        d[k] = l * 0.36;
        d[k + 1] = l * 0.43;
        d[k + 2] = l * 0.6;
      } else if (jean || (brown && y > 0.88 && l < 95 && x > 0.55 && x < 0.95)) {
        for (let j = 0; j < 3; j++) d[k + j] = l * 0.3;
      } else if (!brown) {
        d[k] *= 0.74;
        d[k + 1] *= 0.84;
        d[k + 2] *= 0.98;
      }
    }
  }
  if (head)
    for (const [x0, x1, dx] of [
      [0.19, 0.258, 0.08],
      [0.912, 1, -0.1],
    ])
      for (let y = Math.floor(0.872 * q.height); y < q.height; y++)
        for (let x = Math.floor(x0 * q.width); x < x1 * q.width; x++) {
          const e = Math.min(1, (y / q.height - 0.872) / 0.02, (dx > 0 ? x1 - x / q.width : x / q.width - x0) / 0.012),
            a = (y * q.width + x) * 3,
            b = (y * q.width + Math.round(x + dx * q.width)) * 3;
          for (let j = 0; j < 3; j++) d[a + j] += (d[b + j] - d[a + j]) * Math.max(0, e);
        }
  /* a modern strap opening at the back of the cap */ return sharp(d, {
    raw: { width: q.width, height: q.height, channels: 3 },
  });
};
// Headgear, shaped around the actual skull. a, b: half width and depth at the brow; y0: hat line; zc: centre
function headgear(kind, { a, b, y0, zc, top }) {
  const out = [],
    put = (g, color, rough = 0.85, tilt = 0) => {
      const m = new THREE.Matrix4().makeRotationX(tilt);
      m.setPosition(0, y0, zc);
      g.applyMatrix4(m);
      g.computeVertexNormals();
      if (g.userData.ring) {
        const n = g.attributes.normal,
          r = g.userData.ring,
          e = n.count - r,
          A = new THREE.Vector3(),
          B = new THREE.Vector3();
        for (let i = 0; i < r; i++) {
          A.fromBufferAttribute(n, i)
            .add(B.fromBufferAttribute(n, e + i))
            .normalize();
          n.setXYZ(i, A.x, A.y, A.z);
          n.setXYZ(e + i, A.x, A.y, A.z);
        }
      }
      out.push({ g, color, rough });
    },
    lathe = (p, seg = 40) => {
      const g = new THREE.LatheGeometry(
        p.map((q) => new THREE.Vector2(...q)),
        seg,
      );
      g.scale(a, 1, b);
      g.userData.ring = p.length;
      return g;
    },
    H = top - y0;
  if (kind === 'dixie')
    put(
      lathe([
        [0.99, 0.012],
        [1.05, 0],
        [1.13, 0.012],
        [1.2, 0.05],
        [1.22, 0.066],
        [1.18, 0.068],
        [1.12, 0.045],
        [1.06, 0.03],
        [1.05, H * 0.75],
        [0.96, H + 0.012],
        [0.7, H + 0.026],
        [0, H + 0.03],
      ]),
      [0.86, 0.85, 0.8],
      0.9,
      0.12,
    );
  if (kind === 'cook')
    put(
      lathe([
        [1.0, -0.004],
        [1.05, 0],
        [1.055, 0.05],
        [1.07, 0.052],
        [1.1, 0.075],
        [1.09, H + 0.015],
        [0.95, H + 0.04],
        [0.5, H + 0.045],
        [0, H + 0.04],
      ]),
      [0.9, 0.89, 0.86],
      0.95,
      0.03,
    );
  if (kind === 'steel') {
    const T = H + 0.058,
      dome = Array.from({ length: 13 }, (_, i) => {
        const t = ((i / 12) * Math.PI) / 2;
        return [1.25 * Math.cos(t) ** 0.82, -0.014 + (T + 0.014) * Math.sin(t) ** 0.9];
      });
    const g = lathe([[1.17, -0.033], [1.33, -0.04], [1.345, -0.034], [1.285, -0.024], ...dome]),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) < -0.012) {
        const f = Math.max(0, p.getZ(i) / b - 0.75);
        p.setZ(i, p.getZ(i) + f * 0.028);
        p.setY(i, p.getY(i) + f * 0.006);
      }
    put(g, [0.17, 0.2, 0.21], 0.55, -0.045); // round shell, small lip, a hint of a visor in front
    const s = new THREE.TorusGeometry(1.03, 0.006, 6, 40, Math.PI);
    s.scale(a, 0.13, 1);
    s.rotateX(Math.PI);
    s.translate(0, -0.03, 0.012);
    put(s, [0.3, 0.25, 0.16]);
  }
  if (kind === 'cloth') {
    const nu = 56,
      nv = 22,
      P = [],
      I = [];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const f = (i / nu) * 6.2832,
          front = Math.cos(f),
          t = THREE.MathUtils.smoothstep(front, 0.12, 0.62),
          low = 2.42 * (1 - t) + 1.5 * t,
          e = (j / nv) * low;
        const y = Math.cos(e),
          r = Math.sin(Math.min(e, 1.75));
        P.push(Math.sin(f) * r * a * 1.12, y * (y > 0 ? H + 0.03 : 0.125), front * r * b * 1.09);
        if (i < nu && j < nv) {
          const k = i * (nv + 1) + j;
          I.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    put(g, [0.075, 0.1, 0.16], 0.95);
    for (const x of [-1, 1]) {
      const r = new THREE.TorusGeometry(0.029, 0.007, 10, 26);
      r.scale(1.12, 0.92, 1);
      r.rotateX(-0.45);
      r.rotateY(x * 0.24);
      r.translate(x * 0.036, 0.052, b * 1.03);
      put(r, [0.09, 0.075, 0.06], 0.5);
      const l = new THREE.SphereGeometry(0.028, 18, 8, 0, 6.2832, 0, 0.7);
      l.rotateX(Math.PI / 2);
      l.scale(1.1, 0.9, 0.5);
      l.rotateX(-0.45);
      l.rotateY(x * 0.24);
      l.translate(x * 0.036, 0.047, b * 1.0);
      put(l, [0.05, 0.08, 0.07], 0.06);
    }
    const t = new THREE.TorusGeometry(1, 0.011, 6, 48);
    t.rotateX(Math.PI / 2);
    t.scale(a * 1.14, 1.4, b * 1.1);
    t.rotateX(-0.1);
    t.translate(0, 0.05, 0);
    put(t, [0.07, 0.06, 0.05]);
  }
  return out;
}
for (const [name, W] of Object.entries(WHO)) {
  if (!want(name)) continue;
  const g = load(W.src + '.fbx'),
    doc = new Document(),
    buf = doc.createBuffer(),
    scene = doc.createScene(),
    nodes = skeleton(doc, g, scene);
  doc.createExtension(EXTTextureWebP).setRequired(true);
  let mesh;
  g.traverse((o) => {
    if (o.isSkinnedMesh && !mesh) mesh = o;
  });
  const geo = mesh.geometry,
    P = geo.attributes.position,
    N = geo.attributes.normal,
    U = geo.attributes.uv,
    SI = geo.attributes.skinIndex,
    SW = geo.attributes.skinWeight,
    B = mesh.skeleton.bones,
    keep = B.map((b, i) => [b, i]).filter(([b]) => nodes.has(b.name)),
    remap = new Map(keep.map(([, i], k) => [i, k])),
    v = new THREE.Vector3(),
    NM = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix),
    headBone = keep.findIndex(([b]) => b.name === 'Bip01_Head');
  const skin = doc.createSkin();
  keep.forEach(([b]) => skin.addJoint(nodes.get(b.name)));
  const ibm = new Float32Array(keep.length * 16);
  keep.forEach(([, i], k) => {
    const m = mesh.skeleton.boneInverses[i].clone();
    m.elements[12] *= 0.01;
    m.elements[13] *= 0.01;
    m.elements[14] *= 0.01;
    m.toArray(ibm, k * 16);
  });
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
  const M = doc.createMesh(name),
    mats = [].concat(mesh.material),
    groups = geo.groups.length ? geo.groups : [{ start: 0, count: P.count, materialIndex: 0 }],
    acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  let tris = 0;
  const ids = mats.map((_, mi) => {
      const id = [];
      for (const q of groups) if (q.materialIndex === mi) for (let i = q.start; i < q.start + q.count; i++) id.push(i);
      return id;
    }),
    wp = (i) => v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix).multiplyScalar(0.01);
  // skull measurements at the brow
  let hat = null;
  if (W.hat) {
    const hi = mats.findIndex((m) => /head/.test(m.name)),
      brow = nodes.get('Bip01_MMiddleEyebrow').getWorldTranslation()[1];
    let top = 0,
      a = 0,
      z0 = 9,
      z1 = -9;
    for (const i of ids[hi]) {
      wp(i);
      if (v.y > top) top = v.y;
      if (Math.abs(v.y - brow - 0.03) < 0.02) {
        a = Math.max(a, Math.abs(v.x));
        z0 = Math.min(z0, v.z);
        z1 = Math.max(z1, v.z);
      }
    }
    const curly = /02|06|Medical/.test(W.src);
    a = Math.min(a, curly ? 0.087 : 0.084);
    const dz = Math.min((z1 - z0) / 2, 0.108);
    hat = {
      a,
      b: dz,
      y0: brow + (W.hat === 'steel' ? 0.045 : W.hat === 'cloth' ? 0.004 : 0.036),
      zc: z1 - dz,
      top: Math.min(top, brow + 0.125),
    };
  }
  const partTris = (id) => {
    const out = [];
    for (let k = 0; k < id.length; k += 3) {
      const w = {};
      let u = [],
        cx = 0,
        cy = 0;
      for (let j = 0; j < 3; j++) {
        const i = id[k + j];
        u.push(U.getX(i), 1 - U.getY(i));
        cx += U.getX(i) / 3;
        cy += (1 - U.getY(i)) / 3;
        for (let c = 0; c < 4; c++) {
          const b = B[SI.getComponent(i, c)]?.name;
          if (b) w[b] = (w[b] || 0) + SW.getComponent(i, c);
        }
      }
      const b = Object.entries(w).sort((p, q) => q[1] - p[1])[0][0],
        side = cx < 0.31 || cx > 0.69;
      const z =
        /Spine|Neck|Clav/.test(b) && cy < 0.27 && cx > 0.25 && cx < 0.335
          ? 5
          : /Foot|Toe/.test(b)
            ? 2
            : side && cy < 0.44
              ? 1
              : /Calf/.test(b)
                ? 2
                : /Hand|Finger|Forearm|UpperArm/.test(b) && side
                  ? 4
                  : 3;
      out.push([z, ...u]);
    }
    return out;
  };
  for (let mi = 0; mi < mats.length; mi++) {
    const gone = (k) =>
        [0, 1, 2].every((j) => {
          const i = ids[mi][k + j],
            x = U.getX(i),
            y = 1 - U.getY(i);
          return x > W.drop[0] && x < W.drop[1] && y > W.drop[2] && y < W.drop[3];
        }),
      id = W.drop && /body/.test(mats[mi].name) ? ids[mi].filter((_, k) => !gone(k - (k % 3))) : ids[mi],
      base = mats[mi].name;
    if (!id.length || (W.hat && /helmet/.test(base)) || /equipment/.test(base)) continue;
    const head = /head/.test(base),
      hair = /opacity/.test(base);
    if (hair && W.hat) continue;
    tris += id.length / 3;
    const n = id.length,
      pos = new Float32Array(n * 3),
      nrm = new Float32Array(n * 3),
      uv = new Float32Array(n * 2),
      jt = new Uint8Array(n * 4),
      wt = new Float32Array(n * 4);
    id.forEach((i, k) => {
      wp(i);
      if (hat && head && v.y > hat.y0 - 0.02) {
        const lim = 0.985,
          r = Math.hypot(v.x / hat.a, (v.z - hat.zc) / hat.b);
        if (v.y > hat.y0 && r > lim) {
          v.x *= lim / r;
          v.z = hat.zc + ((v.z - hat.zc) * lim) / r;
        }
        v.y = Math.min(v.y, hat.top);
      }
      v.toArray(pos, k * 3);
      v.fromBufferAttribute(N, i)
        .applyMatrix3(NM)
        .normalize()
        .toArray(nrm, k * 3);
      uv[k * 2] = U.getX(i);
      uv[k * 2 + 1] = 1 - U.getY(i);
      let s = 0;
      for (let c = 0; c < 4; c++) {
        const j = remap.get(SI.getComponent(i, c));
        const w = j === undefined ? 0 : SW.getComponent(i, c);
        jt[k * 4 + c] = w ? j : 0;
        wt[k * 4 + c] = w;
        s += w;
      }
      for (let c = 0; c < 4; c++) wt[k * 4 + c] /= s || 1;
    });
    const m = doc.createMaterial(base).setRoughnessFactor(1).setMetallicFactor(0);
    const tex = async (suffix, w, fn) => {
      const f = `${IN}/${base}_${suffix}.tga`;
      if (!fs.existsSync(f)) {
        console.log('missing', f);
        return null;
      }
      let s = png(f).resize(w, w);
      if (suffix === 'color' && !head && (W.clean || W.ribbons || W.strap)) s = await touch(s, W);
      if (fn) s = await fn(s);
      return doc
        .createTexture(base + '_' + suffix)
        .setMimeType('image/webp')
        .setImage(await s.webp({ quality: suffix === 'normal' ? 86 : 84, alphaQuality: 90 }).toBuffer());
    };
    if (hair) {
      m.setBaseColorTexture(await tex('color', 512))
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.35)
        .setDoubleSided(true)
        .setRoughnessFactor(0.7);
    } else {
      m.setBaseColorTexture(
        await tex(
          'color',
          1024,
          W.old ? oldSailor(head) : head || !W.shirt ? (s) => s.removeAlpha() : (s) => repaint(s, W, partTris(id)),
        ),
      );
      m.setNormalTexture(
        await tex('normal', 1024, async (s) => {
          if (!W.strap || head) return s.removeAlpha();
          const { data: d, info: q } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true }),
            [x0, x1, y0, y1] = W.strap;
          for (let y = Math.floor(y0 * q.height); y < y1 * q.height; y++)
            for (let x = Math.floor(x0 * q.width); x < x1 * q.width; x++) d.set([128, 128, 255], (y * q.width + x) * 3);
          return sharp(d, { raw: { width: q.width, height: q.height, channels: 3 } });
        }),
      );
      m.setMetallicRoughnessTexture(
        await tex('specular', 512, async (s) => {
          const { data, info } = await s.removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true }),
            o = Buffer.alloc(info.width * info.height * 3);
          for (let i = 0; i < info.width * info.height; i++) {
            const g0 = data[i * info.channels] / 255;
            o[i * 3] = 255;
            o[i * 3 + 1] = Math.round(255 * (head ? 0.74 - g0 * 0.42 : 0.92 - g0 * 0.5));
            o[i * 3 + 2] = 0;
          }
          return sharp(o, { raw: { width: info.width, height: info.height, channels: 3 } });
        }),
      );
    }
    M.addPrimitive(
      doc
        .createPrimitive()
        .setMaterial(m)
        .setAttribute('POSITION', acc('VEC3', pos))
        .setAttribute('NORMAL', acc('VEC3', nrm))
        .setAttribute('TEXCOORD_0', acc('VEC2', uv))
        .setAttribute('JOINTS_0', acc('VEC4', jt))
        .setAttribute('WEIGHTS_0', acc('VEC4', wt)),
    );
  }
  if (hat)
    for (const { g: h, color, rough } of headgear(W.hat, hat)) {
      const p = h.attributes.position,
        n = p.count,
        jt = new Uint8Array(n * 4),
        wt = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        jt[i * 4] = headBone;
        wt[i * 4] = 1;
      }
      const pr = doc
        .createPrimitive()
        .setMaterial(
          doc
            .createMaterial('hat')
            .setBaseColorFactor([...color, 1])
            .setRoughnessFactor(rough)
            .setMetallicFactor(0)
            .setDoubleSided(true),
        )
        .setAttribute('POSITION', acc('VEC3', new Float32Array(p.array)))
        .setAttribute('NORMAL', acc('VEC3', new Float32Array(h.attributes.normal.array)))
        .setAttribute('JOINTS_0', acc('VEC4', jt))
        .setAttribute('WEIGHTS_0', acc('VEC4', wt));
      if (h.index) pr.setIndices(acc('SCALAR', new Uint16Array(h.index.array)));
      M.addPrimitive(pr);
      tris += (h.index?.count ?? n) / 3;
    }
  scene.addChild(doc.createNode(name).setMesh(M).setSkin(skin));
  await doc.transform(
    dedup(),
    weld(),
    prune({ keepLeaves: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const f = `${OUT}/${name}.glb`;
  await io.write(f, doc);
  console.log(
    name,
    tris | 0,
    'tris',
    Math.round(fs.statSync(f).size / 1024) + 'KB',
    mats.map((m) => m.name).join(),
    hat ? JSON.stringify(Object.fromEntries(Object.entries(hat).map(([k, x]) => [k, +x.toFixed(3)]))) : '',
  );
}
