// More of the ship: the galley behind the serving hatch, the cabin of four sailors, and what stands on and around the island.
import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V, rnd, roundRect } from './kit.mjs';
import { PASS } from '../../src/ship/plan.js';

const c = (h) => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2);
const WHITE = c(0xdedcd2),
  RED = c(0x9c2f22),
  GREY = c(0x7c858a),
  DARK = c(0x25282a),
  HULL = c(0x56656d),
  HULL2 = c(0x48565e),
  GLASS = c(0x8a9ca6);

const plates = (B, x, y, z, n) => {
  for (let i = 0; i < n; i++)
    B.lathe(
      [
        [0, 0.004],
        [0.07, 0.004],
        [0.112, 0.019],
        [0.114, 0.016],
        [0.075, 0],
        [0, 0],
      ].reverse(),
      x + (rnd() - 0.5) * 0.008,
      y + i * 0.011,
      z + (rnd() - 0.5) * 0.008,
      'enamel',
      { tint: WHITE, seg: 18 },
    );
};
const kettle = (B, x, y, z, r, h, food) => {
  B.lathe(
    [
      [0, 0],
      [r, 0],
      [r, h],
      [r + 0.012, h + 0.004],
      [r + 0.012, h + 0.014],
      [r - 0.006, h + 0.012],
      [r - 0.008, 0.02],
      [0, 0.02],
    ],
    x,
    y,
    z,
    'steel',
    { seg: 26 },
  );
  for (const s of [-1, 1]) B.torus(0.04, 0.008, x + s * (r + 0.02), y + h * 0.75, z, 'steel', { seg: 14 });
  if (food)
    B.lathe(
      [
        [r - 0.01, h * 0.8],
        [r * 0.7, h * 0.84],
        [0, h * 0.86],
      ],
      x,
      y,
      z,
      'enamel',
      { tint: food, seg: 20 },
    );
};
const sack = (B, x, y, z, s, tint, lean = 0) => {
  // a full sack: sagging belly, corners that stand out, the neck tied with string and a frill above it
  const N = 30,
    prof = [
      [0, 0.8],
      [0.012, 1],
      [0.1, 1.08],
      [0.22, 1.1],
      [0.34, 1.03],
      [0.45, 0.88],
      [0.52, 0.66],
      [0.565, 0.4],
      [0.585, 0.24],
      [0.6, 0.23],
      [0.635, 0.42],
      [0.67, 0.5],
    ],
    pos = [],
    idx = [];
  prof.forEach(([h, r], j) => {
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * 6.2832,
        q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))),
        square = 1 / (0.45 * q + 0.55),
        fold = 1 + (0.035 + 0.13 * Math.max(0, h - 0.42)) * Math.sin(a * 9 + h * 5) + 0.035 * Math.sin(a * 4 + h * 11);
      pos.push(
        Math.cos(a) * r * 0.235 * square * fold * s,
        (h + 0.018 * Math.sin(a * 3 + j)) * s,
        Math.sin(a) * r * 0.185 * square * fold * s,
      );
      if (j && i < N) {
        const k = j * (N + 1) + i,
          b = k - N - 1;
        idx.push(b, k, b + 1, b + 1, k, k + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.rotateZ(lean).translate(x, y, z);
  B.add(g, 'canvas', { tint });
  const t = new THREE.TorusGeometry(0.052 * s, 0.009 * s, 6, 16);
  t.rotateX(Math.PI / 2)
    .translate(0, 0.59 * s, 0)
    .rotateZ(lean)
    .translate(x, y, z);
  B.add(t, 'canvas', { tint: c(0x5c4326) });
};

// Cloth that hangs: an outline in metres, cut out and laid in folds that get deeper towards the hem.
const fold = (a, b, x) => {
  const k = Math.min(1, -b / 0.45);
  return (
    0.03 * k * Math.sin(a * 19 + x * 7) +
    0.014 * k * Math.sin(a * 41 - b * 6 + x * 3) +
    0.012 * Math.sin(b * 11 + x * 5)
  );
};
const hung = (B, pts, tint, { x, y, z, ry = 0, seed = x, amp = 1 }) => {
  const s = new THREE.Shape();
  pts.forEach(([a, b], i) => {
    // corners are cut with scissors, but washed often: take the points off
    const p = pts[(i + pts.length - 1) % pts.length],
      n = pts[(i + 1) % pts.length],
      near = (q) => {
        const d = Math.hypot(q[0] - a, q[1] - b),
          k = Math.min(0.022, d * 0.35) / d;
        return [a + (q[0] - a) * k, b + (q[1] - b) * k];
      },
      u = near(p),
      v = near(n);
    if (i) s.lineTo(...u);
    else s.moveTo(...u);
    s.quadraticCurveTo(a, b, ...v);
  });
  let g = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false, curveSegments: 4 });
  g = new TessellateModifier(0.05, 16).modify(g);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + amp * fold(P.getX(i), P.getY(i), seed));
  g.computeVertexNormals();
  g.rotateY(ry).translate(x, y, z);
  B.add(g, 'canvas', { tint });
};
const COAT = [
  [-0.07, 0],
  [-0.2, -0.05],
  [-0.265, -0.52],
  [-0.185, -0.54],
  [-0.165, -0.2],
  [-0.175, -0.7],
  [0.175, -0.7],
  [0.165, -0.2],
  [0.185, -0.54],
  [0.265, -0.52],
  [0.2, -0.05],
  [0.07, 0],
  [0, -0.13],
];
// a coat on a hook, with two rows of buttons and rings round the cuffs
const coat = (B, tint, o, rings = 0) => {
  const { x, y, z, ry = 0, seed = x, amp = 0.4 } = o,
    m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z),
    P = { matrix: m };
  hung(B, COAT, tint, { ...o, amp });
  for (const s of [-0.05, 0.05])
    for (const h of [-0.24, -0.35, -0.46]) {
      const d = 0.005 + amp * fold(s, h, seed);
      B.cyl(V(s, h, d), V(s, h, d + 0.008), 0.0105, 'brass', { ...P, seg: 10 });
    }
  for (let i = 0; i < rings; i++)
    for (const s of [-1, 1]) {
      const h = -0.45 + i * 0.024;
      B.box(s * (0.2215 - i * 0.002), h, 0.004 + amp * fold(s * 0.22, h, seed), 0.074, 0.011, 0.014, 'brass', {
        ...P,
        r: 0.002,
        rot: [0, 0, s * 0.14],
      });
    }
  // the hook
  B.pipe(
    [
      [0, 0.1, -0.02],
      [0, 0.1, 0.03],
      [0, 0.02, 0.03],
      [0, -0.05, 0.0],
    ],
    0.005,
    'brass',
    { ...P, bend: 0.015, seg: 6 },
  );
};

export async function galley({ B, at, put, sign, lampDown, speaker, valve }) {
  const [a0, a1] = PASS.a,
    [y0, y1] = PASS.y,
    mid = (a0 + a1) / 2,
    wide = a1 - a0,
    no = { solid: false };
  // the hatch itself, seen from the mess: steel frame, a sill with clean plates, the shutter rolled up above it
  at('mess');
  B.box(mid, y0 - 0.02, 18.43, wide + 0.2, 0.05, 0.42, 'steel', { r: 0.008, cell: 0.2 });
  B.box(mid, y1 + 0.03, 18.45, wide + 0.2, 0.07, 0.24, 'steel', { r: 0.006, cell: 0.3 });
  for (const x of [a0 - 0.04, a1 + 0.04, mid])
    B.box(x, (y0 + y1) / 2, 18.45, x === mid ? 0.05 : 0.08, y1 - y0 + 0.08, 0.24, 'steel', { r: 0.006, cell: 0.2 });
  at('galley');
  B.cyl(V(a0, y1 + 0.16, 18.62), V(a1, y1 + 0.16, 18.62), 0.09, 'galv', { seg: 18 });
  for (let i = 0; i < 3; i++) B.box(mid, y1 - 0.01 - i * 0.034, 18.56, wide - 0.02, 0.031, 0.012, 'galv', { r: 0 });
  plates(B, a0 + 0.24, y0 + 0.006, 18.45, 11);
  plates(B, a0 + 0.52, y0 + 0.006, 18.42, 8);
  plates(B, a1 - 0.25, y0 + 0.006, 18.44, 9);
  B.lathe(
    [
      [0.045, 0],
      [0.043, 0.02],
      [0.02, 0.04],
      [0.006, 0.043],
      [0.006, 0.055],
      [0, 0.056],
    ],
    mid + 0.32,
    y0 + 0.006,
    18.4,
    'brass',
    { seg: 20 },
  );

  const Z = 22.3,
    top = 0.88;
  // the range: three ovens, six plates, a hood that swallows half of the steam
  B.box(-4.6, 0.45, Z - 0.37, 2.72, 0.8, 0.66, 'black', { r: 0.012, cell: 0.16 });
  B.box(-4.6, top - 0.02, Z - 0.4, 2.8, 0.045, 0.76, 'steel', { r: 0.008, cell: 0.14 });
  B.pipe(
    [
      [-5.98, 0.8, Z - 0.74],
      [-5.98, 0.8, Z - 0.82],
      [-3.22, 0.8, Z - 0.82],
      [-3.22, 0.8, Z - 0.74],
    ],
    0.013,
    'brass',
    { bend: 0.03 },
  );
  for (let i = 0; i < 3; i++) {
    const x = -5.5 + i * 0.9;
    B.box(x, 0.42, Z - 0.71, 0.8, 0.52, 0.03, 'paint', { tint: c(0x34393b), r: 0.01, cell: 0.1 });
    B.box(x, 0.42, Z - 0.73, 0.52, 0.26, 0.012, 'black', { r: 0.02 });
    B.pipe(
      [
        [x - 0.28, 0.62, Z - 0.72],
        [x - 0.28, 0.62, Z - 0.77],
        [x + 0.28, 0.62, Z - 0.77],
        [x + 0.28, 0.62, Z - 0.72],
      ],
      0.01,
      'steel',
      { bend: 0.02 },
    );
    for (const s of [-0.22, 0.22]) {
      B.cyl(V(x + s, top, Z - 0.32), V(x + s, top + 0.012, Z - 0.32), 0.16, 'black', { seg: 24 });
      B.cyl(V(x + s, 0.745, Z - 0.7), V(x + s, 0.745, Z - 0.75), 0.022, 'black', { seg: 12, r2: 0.018 });
    }
  }
  B.box(-4.6, 1.36, Z - 0.012, 2.8, 0.92, 0.014, 'steel', { r: 0, cell: 0.16 });
  B.box(-4.6, 2.12, Z - 0.48, 2.96, 0.14, 0.94, 'galv', { r: 0.01, cell: 0.2 });
  B.box(-4.6, 2.3, Z - 0.42, 1.9, 0.26, 0.7, 'galv', { r: 0.03, cell: 0.2 });
  kettle(B, -5.72, top + 0.012, Z - 0.32, 0.19, 0.36, c(0x7a4a28));
  kettle(B, -5.26, top + 0.012, Z - 0.32, 0.15, 0.24, c(0xd9cdb0));
  kettle(B, -4.38, top + 0.012, Z - 0.32, 0.2, 0.4, c(0xb5712c));
  await put('potb', -3.92, top + 0.01, Z - 0.32, 0.5, no);
  await put('pan', -3.48, top + 0.02, Z - 0.34, 2.4, no);
  await put('pan', -4.82, top + 0.02, Z - 0.34, 0.9, { ...no, s: 0.9 });
  // ladles and pans on a rail
  B.pipe(
    [
      [-5.9, 1.78, Z - 0.03],
      [-5.9, 1.78, Z - 0.1],
      [-3.3, 1.78, Z - 0.1],
      [-3.3, 1.78, Z - 0.03],
    ],
    0.01,
    'steel',
    { bend: 0.03 },
  );
  for (let i = 0; i < 6; i++) {
    const x = -5.65 + i * 0.27,
      l = 0.3 + (i % 3) * 0.05;
    B.cyl(V(x, 1.77, Z - 0.1), V(x, 1.77 - l, Z - 0.1), 0.006, 'steel', { seg: 6 });
    if (i % 2) B.cyl(V(x, 1.77 - l, Z - 0.1), V(x, 1.7 - l, Z - 0.1), 0.045, 'steel', { seg: 14, r2: 0.03 });
    else B.box(x, 1.72 - l, Z - 0.1, 0.08, 0.12, 0.004, 'steel', { r: 0.002 });
  }
  for (const [x, s] of [
    [-3.85, 1],
    [-3.52, 0.85],
  ])
    await put('pan', x, 1.5, Z - 0.05, Math.PI, { rx: -Math.PI / 2 + 0.08, solid: false, s });

  // sink with a mountain of plates, taps, and the potatoes somebody has to peel
  B.box(-2.1, 0.66, Z - 0.36, 1.3, 0.44, 0.62, 'steel', { r: 0.02, cell: 0.14 });
  B.box(-2.1, 0.885, Z - 0.36, 1.12, 0.012, 0.46, 'black', { r: 0.01 });
  for (const x of [-2.66, -1.54]) B.cyl(V(x, 0, Z - 0.6), V(x, 0.45, Z - 0.6), 0.02, 'steel', { seg: 8 });
  B.pipe(
    [
      [-2.1, 1.12, Z],
      [-2.1, 1.12, Z - 0.1],
      [-2.1, 1.24, Z - 0.16],
      [-2.1, 1.2, Z - 0.34],
      [-2.1, 1.1, Z - 0.34],
    ],
    0.014,
    'brass',
    { bend: 0.05 },
  );
  for (const s of [-0.1, 0.1]) B.torus(0.028, 0.006, -2.1 + s, 1.12, Z - 0.05, 'brass', { seg: 14 });
  plates(B, -2.42, 0.9, Z - 0.35, 14);
  plates(B, -1.78, 0.9, Z - 0.3, 9);
  B.box(-2.1, 1.62, Z - 0.13, 1.3, 0.025, 0.26, 'wood', { r: 0.005 });
  for (let i = 0; i < 6; i++)
    B.lathe(
      [
        [0, 0],
        [0.035, 0],
        [0.04, 0.09],
        [0.036, 0.09],
        [0.032, 0.008],
        [0, 0.008],
      ],
      -2.62 + i * 0.13,
      1.634,
      Z - 0.13,
      'enamel',
      { tint: WHITE, seg: 14 },
    );
  await put('jug', -1.66, 1.634, Z - 0.13, 2, no);
  sack(B, -2.95, 0, Z - 0.4, 1.1, c(0xb39a6b), 0.12);
  sack(B, -1.45, 0, 20.9, 1.15, c(0xc9bfa2), -0.1);
  sack(B, -1.5, 0, 21.4, 1, c(0xb39a6b), 0.08);

  // shelves with tins on the other side, an ice box, flour
  await put('rack', -7.6, 0, Z - 0.28, Math.PI);
  await put('cans', -7.75, 1.02, Z - 0.28, 0.2, no);
  await put('potb', -7.3, 1.02, Z - 0.28, 2, no);
  await put('barrel', -8.2, 0, 19.0, 0.4);
  await put('crate', -6.7, 0, Z - 0.35, 0.06);
  await put('crate2', -6.72, 0.46, Z - 0.35, -0.1, no);
  B.box(-8.3, 0.9, 21.75, 0.6, 1.8, 0.95, 'enamel', { tint: WHITE, r: 0.03, cell: 0.2 });
  for (const y of [0.5, 1.35]) {
    B.box(-7.985, y, 21.75, 0.03, y > 1 ? 0.74 : 0.8, 0.84, 'enamel', { tint: WHITE, r: 0.012 });
    B.box(-7.95, y, 21.42, 0.03, 0.14, 0.03, 'brass', { r: 0.006 });
  }

  // the work table: bread, dough, a tray of real eggs
  B.box(-4.75, 0.9, 20.35, 2.7, 0.045, 0.86, 'steel', { r: 0.01, cell: 0.13 });
  for (const sx of [-1.25, 1.25])
    for (const sz of [-0.36, 0.36])
      B.cyl(V(-4.75 + sx, 0, 20.35 + sz), V(-4.75 + sx, 0.88, 20.35 + sz), 0.022, 'steel', { seg: 8 });
  B.box(-4.75, 0.3, 20.35, 2.5, 0.025, 0.74, 'steel', { r: 0.004, cell: 0.25 });
  kettle(B, -5.5, 0.315, 20.35, 0.2, 0.3);
  await put('bowl', -4.2, 0.315, 20.4, 0, no);
  B.box(-5.65, 0.935, 20.3, 0.62, 0.025, 0.42, 'wood', { r: 0.006 });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.CapsuleGeometry(0.062, 0.19, 6, 14);
    g.rotateX(Math.PI / 2)
      .scale(1.1, 0.85, 1)
      .translate(-5.86 + i * 0.14, 0.99, 20.3 + (i % 2) * 0.02);
    B.add(g, 'enamel', { tint: i === 2 ? c(0x8a5426) : c(0xa2682f) });
  }
  B.box(-5.3, 0.952, 20.42, 0.3, 0.004, 0.035, 'steel', { rot: [0, 0.4, 0], r: 0 });
  await put('bowl', -4.85, 0.922, 20.45, 1, { ...no, s: 1.1 });
  {
    const g = new THREE.SphereGeometry(0.11, 18, 10, 0, 6.29, 0, 1.6);
    g.scale(1.15, 0.6, 1).translate(-4.4, 0.922, 20.22);
    B.add(g, 'canvas', { tint: c(0xe8dcbc) });
    B.cyl(V(-4.72, 0.95, 20.08), V(-4.36, 0.95, 20.02), 0.028, 'wood', { seg: 14 });
  }
  B.box(-3.78, 0.93, 20.3, 0.44, 0.014, 0.34, 'canvas', { tint: c(0x9c8a68), r: 0.004 });
  for (let i = 0; i < 30; i++) {
    const g = new THREE.SphereGeometry(0.024, 9, 7);
    g.scale(1, 1.25, 1).translate(-3.955 + (i % 6) * 0.07, 0.957, 20.165 + Math.floor(i / 6) * 0.067);
    B.add(g, 'enamel', { tint: i % 7 ? c(0xe9ddc6) : c(0xc79a6c) });
  }
  sack(B, -5.93, 0.922, 20.52, 0.6, c(0xe4ddca), 0.05);

  for (const x of [-6.4, -3.2]) await lampDown(x, 2.39, 20.5);
  B.box(-7.35, 2.3, 20.4, 0.36, 0.22, 3.7, 'galv', { r: 0.01, cell: 0.4 });
  B.box(-4.6, 2.36, 21.35, 0.34, 0.2, 1.2, 'galv', { r: 0.01, cell: 0.3 });
  for (const [z, r, tint] of [
    [19.35, 0.045, WHITE],
    [19.55, 0.03, RED],
  ])
    B.pipe(
      [
        [-8.6, 2.3, z],
        [-1.05, 2.3, z],
      ],
      r,
      'paint',
      { tint, flange: 1.8 },
    );
  valve(-2.3, 2.26, 19.55, [0, -1, 0]);
  sign('clock', -2.85, 1.98, Z - 0.025, 0.31, 0.31, Math.PI);
  B.torus(0.165, 0.018, -2.85, 1.98, Z - 0.03, 'brass', { seg: 32 });
  speaker(-6.9, 2.05, Z - 0.02, Math.PI);
}

// Four sailors live here. Nobody has tidied up for the visit.
export async function berth({ B, at, put, solid, sign, lampDown, speaker, bunk, locker, mug }) {
  at('berth');
  const no = { solid: false },
    x0 = -4.36,
    x1 = -2.34;
  for (const [z0, z1] of [
    [4.46, 5.25],
    [7.55, 8.34],
  ]) {
    const tube = (a, b) => B.pipe([a, b], 0.021, 'paint', { tint: c(0xb9bdb6), seg: 9 });
    for (const x of [x0, x1]) for (const z of [z0, z1]) tube([x, 0, z], [x, 2.42, z]);
    for (const y of [0.42, 1.42]) {
      for (const z of [z0, z1]) tube([x0, y, z], [x1, y, z]);
      for (const x of [x0, x1]) tube([x, y, z0], [x, y, z1]);
      bunk(B, (x0 + x1) / 2, y + 0.02, (z0 + z1) / 2, x1 - x0 - 0.06, z1 - z0 - 0.05, true);
    }
    solid(x0, x1, z0, z1);
  }
  // table, benches, a hand of cards that has been going on since Pearl Harbor
  const tx = -3.05,
    tz = 6.4;
  B.box(tx, 0.745, tz, 1.05, 0.035, 0.74, 'enamel', { tint: c(0x93a294), r: 0.01, cell: 0.12 });
  B.box(tx, 0.722, tz, 1.07, 0.02, 0.76, 'steel', { r: 0.004, cell: 0.3 });
  for (const s of [-0.4, 0.4]) B.box(tx + s, 0.36, tz, 0.05, 0.72, 0.46, 'paint', { tint: GREY, r: 0.008 });
  for (const s of [-1, 1]) {
    B.box(tx, 0.445, tz + s * 0.68, 1.0, 0.035, 0.28, 'wood', { r: 0.01, cell: 0.14 });
    for (const k of [-0.4, 0.4])
      B.box(tx + k, 0.21, tz + s * 0.68, 0.04, 0.42, 0.22, 'paint', { tint: GREY, r: 0.005 });
  }
  solid(tx - 0.53, tx + 0.53, tz - 0.83, tz + 0.83);
  const card = (x, z, a, tint, y = 0) =>
    B.box(x, 0.7645 + y, z, 0.058, 0.0012, 0.088, 'enamel', { rot: [0, a, 0], tint, r: 0 });
  for (let i = 0; i < 5; i++) card(tx - 0.12 + i * 0.066, tz - 0.02 + (i % 2) * 0.01, 0.05 * (i - 2), WHITE);
  for (let i = 0; i < 9; i++) card(tx + 0.36, tz + 0.05, 0.2 + i * 0.05, i === 8 ? c(0x8f2f2a) : WHITE, i * 0.0013);
  for (const [x, z, a] of [
    [-0.36, 0.2, 0.4],
    [-0.31, 0.18, 0.7],
    [0.02, -0.27, 0.1],
    [0.07, -0.28, 0.35],
    [0.12, -0.25, 0.6],
  ])
    card(tx + x, tz + z, a, c(0x2f4a7c), 0.001 + a * 0.002);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      r = 0.02 + i * 0.0045;
    B.cyl(
      V(tx + 0.12 + Math.cos(a) * r, 0.764 + (i % 3) * 0.0022, tz + 0.2 + Math.sin(a) * r),
      V(tx + 0.12 + Math.cos(a) * r, 0.767 + (i % 3) * 0.0022, tz + 0.2 + Math.sin(a) * r),
      0.012,
      i % 3 ? 'steel' : 'copper',
      { seg: 10 },
    );
  }
  mug(tx - 0.42, 0.763, tz - 0.24);
  mug(tx + 0.42, 0.763, tz + 0.27);
  B.lathe(
    [
      [0, 0.004],
      [0.05, 0.004],
      [0.058, 0.026],
      [0.063, 0.026],
      [0.055, 0],
      [0, 0],
    ].reverse(),
    tx - 0.14,
    0.763,
    tz + 0.25,
    'brass',
    { seg: 18 },
  );
  for (let i = 0; i < 4; i++)
    B.cyl(
      V(tx - 0.14 + Math.cos(i * 1.7) * 0.02, 0.772, tz + 0.25 + Math.sin(i * 1.7) * 0.02),
      V(tx - 0.14 + Math.cos(i * 1.7) * 0.055, 0.782, tz + 0.25 + Math.sin(i * 1.7) * 0.055),
      0.004,
      'paper',
      { seg: 6 },
    );

  // lockers, a sea chest, boots that were not put away
  for (let i = 0; i < 3; i++) locker(B, -4.2, 0, 5.72 + i * 0.44, i, Math.PI / 2);
  solid(-4.45, -3.96, 5.48, 6.84);
  await put('suitcase', -4.18, 1.9, 5.95, Math.PI / 2, no);
  await put('crate', -1.42, 0, 8.02, Math.PI / 2 + 0.05);
  await put('books', -1.4, 0.46, 8.0, 2.8, no);
  await put('boots', -2.0, 0, 7.35, 0.6, no);
  await put('boots', -2.75, 0, 5.46, 3.3, no);
  await put('bin', -1.32, 0, 4.72, 1);
  await put('ukulele', -1.08, 1.45, 7.75, -Math.PI / 2, { rz: -0.15, solid: false });
  sign('poster1', -1.062, 1.5, 5.28, 0.6, 0.85, -Math.PI / 2);
  sign('calendar', -1.062, 1.62, 7.25, 0.3, 0.42, -Math.PI / 2);
  speaker(-1.07, 2.02, 6.95, -Math.PI / 2);
  await lampDown(-2.6, 2.31, 6.2, Math.PI / 2);
  // dartboard on the lockers' side: three darts, none of them in the board
  {
    const m = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-4.44, 1.2, 7.18),
      P = { matrix: m };
    [0.2, 0.175, 0.14, 0.135, 0.09, 0.085, 0.03, 0.013].forEach((r, i) =>
      B.cyl(V(0, 0.38, 0), V(0, 0.38, 0.018 + i * 0.0012), r, 'paint', {
        ...P,
        seg: 26,
        tint: [DARK, c(0xd8ceb0), RED, c(0xd8ceb0), c(0x2f6b4a), c(0xd8ceb0), c(0x2f6b4a), RED][i],
      }),
    );
  }
  // the washing line
  const y = 2.06,
    line = [
      [-4.4, y, 5.36],
      [-2.7, y - 0.05, 5.36],
      [-1.07, y, 5.36],
    ];
  B.pipe(line, 0.004, 'canvas', { tint: c(0xcfc6a8), seg: 5 });
  const cloth = (pts, x, tint) => {
    hung(B, pts, tint, { x, y: y - 0.045, z: 5.355 });
    for (const q of [pts[0][0] * 0.8, -pts[0][0] * 0.8])
      B.box(x + q, y - 0.035, 5.36, 0.012, 0.05, 0.02, 'wood', { r: 0.002 });
  };
  const shirt = [
      [-0.12, 0],
      [-0.3, -0.12],
      [-0.23, -0.25],
      [-0.17, -0.2],
      [-0.18, -0.6],
      [0.18, -0.6],
      [0.17, -0.2],
      [0.23, -0.25],
      [0.3, -0.12],
      [0.12, 0],
      [0.06, -0.05],
      [-0.06, -0.05],
    ],
    shorts = [
      [-0.19, 0],
      [-0.24, -0.34],
      [-0.03, -0.35],
      [0, -0.17],
      [0.03, -0.35],
      [0.24, -0.34],
      [0.19, 0],
    ],
    sock = [
      [-0.045, 0],
      [-0.045, -0.24],
      [-0.03, -0.3],
      [0.1, -0.3],
      [0.115, -0.24],
      [0.05, -0.2],
      [0.045, 0],
    ];
  cloth(shirt, -3.95, c(0xe4e0d2));
  cloth(sock, -3.52, c(0x5b6b86));
  cloth(sock, -3.36, c(0x8a4a3c));
  cloth(shorts, -2.98, c(0xe9e4d6));
  for (const [a, b] of [
    [-0.13, -0.1],
    [0.02, -0.08],
    [0.14, -0.14],
    [-0.15, -0.24],
    [0.15, -0.27],
    [-0.06, -0.17],
  ]) {
    const h = new THREE.Shape();
    h.moveTo(0, -0.022)
      .bezierCurveTo(-0.045, 0.012, -0.018, 0.034, 0, 0.012)
      .bezierCurveTo(0.018, 0.034, 0.045, 0.012, 0, -0.022);
    const g = new THREE.ShapeGeometry(h, 6);
    g.scale(1.25, 1.25, 1).translate(a, b, 0);
    for (const s of [1, -1]) {
      const q = g.clone(),
        P = q.attributes.position;
      for (let i = 0; i < P.count; i++) P.setZ(i, fold(P.getX(i), P.getY(i), -2.98) + (s > 0 ? 0.0085 : -0.0035));
      if (s < 0) {
        q.index.array.reverse();
        q.attributes.normal.array.forEach((v, i, l) => (l[i] = -v));
      }
      q.translate(-2.98, y - 0.045, 5.355);
      B.add(q, 'canvas', { tint: c(0xb3231d) });
    }
  } // somebody's grandmother has sent the ones with the hearts
  cloth(shirt, -2.3, c(0x7d8fa3));
  cloth(sock, -1.8, c(0xe4e0d2));
  B.pipe(
    [
      [-4.3, 2.26, 4.4],
      [-4.3, 2.26, 8.4],
    ],
    0.045,
    'paint',
    { tint: WHITE, flange: 1.7 },
  );
  B.pipe(
    [
      [-1.4, 2.28, 4.4],
      [-1.4, 2.28, 8.4],
    ],
    0.03,
    'paint',
    { tint: RED, flange: 2 },
  );
}

// ---- the island from outside: guns, lights, aerials and everything else a warship carries on her bridge ----
export async function tower({ B, at, put, solid, oerlikon, F, hose }) {
  const P1 = { tint: HULL, r: 0.01, cell: 0.45 },
    P2 = { tint: HULL2, r: 0.01, cell: 0.45 };
  at('isl', 0);
  // flight control: a glazed balcony over the deck, from where the take-offs and landings are directed
  {
    const x = -5.45,
      z = -8.5,
      w = 3.3,
      d = 3.6,
      y = 3.5;
    B.box(x, y, z, w, 0.14, d, 'paint', P2);
    B.box(x - w / 2 + 0.04, y + 0.46, z, 0.08, 0.8, d, 'paint', P1);
    for (const s of [-1, 1]) B.box(x, y + 0.46, z + s * (d / 2 - 0.04), w, 0.8, 0.08, 'paint', P1);
    B.box(x - w / 2 + 0.07, y + 1.2, z, 0.03, 0.72, d - 0.1, 'mirror', { tint: GLASS, r: 0, cell: 0.6 });
    for (const s of [-1, 1])
      B.box(x, y + 1.2, z + s * (d / 2 - 0.07), w - 0.1, 0.72, 0.03, 'mirror', { tint: GLASS, r: 0, cell: 0.6 });
    for (let i = 0; i <= 5; i++)
      B.box(x - w / 2 + 0.05, y + 1.2, z - d / 2 + 0.04 + (i * (d - 0.08)) / 5, 0.08, 0.76, 0.07, 'paint', P1);
    for (let i = 1; i <= 4; i++)
      for (const s of [-1, 1])
        B.box(x - w / 2 + (i * w) / 4 - 0.4, y + 1.2, z + s * (d / 2 - 0.05), 0.07, 0.76, 0.08, 'paint', P1);
    B.box(x - 0.08, y + 1.64, z, w + 0.4, 0.13, d + 0.36, 'paint', P2);
    for (const s of [-1.4, 0, 1.4])
      B.cyl(V(x - w / 2 + 0.25, y - 0.05, z + s), V(-5.62, 1.95, z + s), 0.06, 'paint', { tint: HULL2, seg: 10 });
    // two loudspeakers that can be heard at the bow, and a lamp for the deck
    for (const s of [-1.1, 1.1]) horn(B, x - w / 2 - 0.05, y + 2.0, z + s, -Math.PI / 2 + s * 0.5);
    lampBox(B, x - w / 2 + 0.05, y - 0.22, z - 1.2);
    lampBox(B, x - w / 2 + 0.05, y - 0.22, z + 1.2);
  }
  // a coaming runs round the foot of the walls: rain and foam stay out
  for (const [x, z, w, d] of [
    [0.5, 1.2, 5.3, 0.09],
    [-2.14, -1.87, 0.09, 6.1],
    [3.14, -1.87, 0.09, 6.1],
    [-3.55, -4.86, 2.95, 0.09],
    [-5.04, -8.75, 0.09, 7.8],
    [3.64, -8.75, 0.09, 7.8],
    [-0.7, -12.64, 8.7, 0.09],
  ]) {
    const door = z === 1.2 ? 0.62 : 0; // not across the doorway
    if (!door) B.box(x, F + 0.075, z, w, 0.2, d, 'paint', { tint: DARK, r: 0.01, cell: 0.4 });
    else
      for (const [a, b] of [
        [-2.18, -door],
        [door, 3.18],
      ])
        B.box((a + b) / 2, F + 0.075, z, b - a, 0.2, d, 'paint', { tint: DARK, r: 0.01, cell: 0.4 });
  }
  // three light guns in round shields
  for (const [x, y, z, ry] of [
    [-4.72, 3.06, -12.4, Math.PI * 0.8],
    [2.66, 3.06, -12.4, Math.PI * 0.3],
    [-1.15, 2.89, 0.12, -Math.PI * 0.72],
  ]) {
    for (const [r, flip] of [
      [1.05, false],
      [1.02, true],
    ]) {
      const g = new THREE.CylinderGeometry(r, r, 0.98, 34, 3, true);
      if (flip) {
        g.index.array.reverse();
        g.attributes.normal.array.forEach((v, i, a) => (a[i] = -v));
      }
      g.translate(x, y + 0.49, z);
      B.add(g, 'paint', { tint: HULL });
    }
    B.torus(1.035, 0.03, x, y + 0.98, z, 'paint', { tint: HULL2, seg: 40, rot: [Math.PI / 2, 0, 0] });
    B.oy = y;
    oerlikon(B, x, z, ry);
    B.oy = 0;
  }
  // searchlights on both sides of the funnel
  for (const [x, z, yaw, pitch] of [
    [-1.15, -2.7, 2.5, -0.15],
    [2.25, -3.2, -2.6, -0.1],
  ]) {
    const y = 6.4,
      side = Math.sign(x - 0.6);
    B.box(x + side * 0.12, y, z, 1.15, 0.08, 1.15, 'paint', P2);
    for (const s of [-0.4, 0.4])
      B.cyl(V(x + side * 0.4, y, z + s), V(0.6 + side * 1.05, y - 1.0, z + s * 0.6), 0.04, 'paint', {
        tint: HULL2,
        seg: 8,
      });
    const m = new THREE.Matrix4().compose(
        V(x + side * 0.12, y + 0.86, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')),
        V(1, 1, 1),
      ),
      P = { matrix: m };
    B.cyl(V(x + side * 0.12, y, z), V(x + side * 0.12, y + 0.36, z), 0.12, 'paint', { tint: HULL2, seg: 14 });
    B.cyl(V(0, 0, -0.3), V(0, 0, 0.32), 0.44, 'paint', { ...P, tint: HULL2, seg: 28 });
    B.cyl(V(0, 0, -0.42), V(0, 0, -0.3), 0.26, 'paint', { ...P, tint: HULL2, seg: 20, r2: 0.44 });
    const rim = new THREE.TorusGeometry(0.44, 0.03, 8, 32);
    rim.translate(0, 0, 0.32);
    B.add(rim, 'steel', P);
    const face = new THREE.CircleGeometry(0.42, 30);
    face.translate(0, 0, 0.325);
    B.add(face, 'mirror', { ...P, tint: c(0x9fb0b8) });
    for (const s of [-1, 1]) {
      B.box(s * 0.5, -0.16, 0, 0.05, 0.56, 0.12, 'paint', { ...P, tint: HULL2, r: 0.01 });
      B.cyl(V(s * 0.44, 0, 0), V(s * 0.56, 0, 0), 0.05, 'steel', { ...P, seg: 12 });
    }
  }
  // the dish of the gun director looks forward
  {
    const g = new THREE.LatheGeometry(
      [
        [0.05, 0],
        [0.3, 0.05],
        [0.55, 0.16],
        [0.74, 0.32],
        [0.76, 0.32],
        [0.56, 0.13],
        [0.3, 0.02],
        [0.05, -0.03],
      ].map((p) => new THREE.Vector2(...p)),
      30,
    );
    g.rotateX(-Math.PI / 2).translate(-0.5, 8.35, -9.75);
    B.add(g, 'steel', {});
    B.box(-0.5, 8.0, -9.45, 0.5, 0.55, 0.45, 'paint', P2);
    for (const a of [0.5, 2.6, 4.7])
      B.cyl(V(-0.5 + Math.cos(a) * 0.6, 8.35 + Math.sin(a) * 0.6, -9.98), V(-0.5, 8.35, -10.5), 0.012, 'steel', {
        seg: 6,
      });
    B.cyl(V(-0.5, 8.35, -10.42), V(-0.5, 8.35, -10.58), 0.05, 'steel', { seg: 12 });
  }
  // ladders up the walls
  const rungs = (x, z, y0, y1, nx, nz) => {
    for (const s of [-0.2, 0.2]) {
      const dx = nz * s,
        dz = nx * s;
      B.pipe(
        [
          [x + dx, y0, z + dz],
          [x + nx * 0.14 + dx, y0 + 0.1, z + nz * 0.14 + dz],
          [x + nx * 0.14 + dx, y1 + 0.35, z + nz * 0.14 + dz],
          [x + dx, y1 + 0.35, z + dz],
        ],
        0.017,
        'paint',
        { tint: HULL2, seg: 7, bend: 0.05 },
      );
    }
    for (let y = y0 + 0.3; y < y1 + 0.2; y += 0.3)
      B.cyl(
        V(x + nx * 0.14 + nz * 0.2, y, z + nz * 0.14 + nx * 0.2),
        V(x + nx * 0.14 - nz * 0.2, y, z + nz * 0.14 - nx * 0.2),
        0.011,
        'steel',
        { seg: 6 },
      );
  };
  rungs(-2.1, -0.75, F + 0.25, 2.8, -1, 0);
  rungs(-3.8, -6.1, 3.06, 5.5, -1, 0);
  rungs(1.6, 1.16, F + 2.6, 2.8, 0, 1);
  // portholes with a drip edge above
  const porthole = (x, y, z, nx, nz) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(nx, 0, nz)),
      m = new THREE.Matrix4().compose(V(x, y, z), q, V(1, 1, 1));
    const ring = new THREE.TorusGeometry(0.2, 0.032, 8, 30);
    ring.translate(0, 0, 0.02);
    B.add(ring, 'brass', { matrix: m });
    const g = new THREE.CircleGeometry(0.19, 28);
    g.translate(0, 0, 0.012);
    B.add(g, 'mirror', { matrix: m, tint: GLASS });
    const lip = new THREE.TorusGeometry(0.27, 0.014, 6, 20, 2.2);
    lip.rotateZ(Math.PI / 2 - 1.1).translate(0, 0, 0.03);
    B.add(lip, 'paint', { matrix: m, tint: HULL2 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      B.cyl(
        V(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.04),
        V(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.06),
        0.012,
        'brass',
        {
          matrix: m,
          seg: 6,
        },
      );
    }
  };
  for (const z of [-4.1, -2.6, 0.35]) porthole(-2.1, F + 4.55, z, -1, 0);
  for (const x of [-1.2, 0.35, 2.5]) porthole(x, F + 4.55, 1.16, 0, 1);
  for (const z of [-11.6, -7.0]) porthole(-5.0, F + 2.75, z, -1, 0);
  // air intakes with slats
  const louver = (x, y, z, w, h, axis) => {
    const flat = axis === 'x';
    B.box(x, y, z, flat ? 0.2 : w, h, flat ? w : 0.2, 'paint', P2);
    const n = Math.round(h / 0.09);
    for (let i = 0; i < n; i++) {
      const yy = y - h / 2 + 0.06 + (i * (h - 0.1)) / (n - 1);
      if (flat) B.box(x - 0.11, yy, z, 0.03, 0.05, w - 0.1, 'paint', { tint: DARK, r: 0, rot: [0, 0, -0.7] });
      else B.box(x, yy, z + 0.11, w - 0.1, 0.05, 0.03, 'paint', { tint: DARK, r: 0, rot: [0.7, 0, 0] });
    }
  };
  louver(-2.2, F + 3.1, -3.9, 0.95, 0.7, 'x');
  louver(-2.2, F + 3.1, -1.8, 0.7, 0.5, 'x');
  louver(1.6 - 2.9, F + 3.25, 1.27, 0.9, 0.6, 'z');
  louver(-5.1, F + 0.75, -5.4, 0.7, 0.9, 'x');
  // mushrooms that let the ship breathe
  for (const [x, y, z, r] of [
    [2.4, 2.88, 0.4, 0.26],
    [2.55, 2.88, -0.75, 0.2],
    [-1.75, 2.88, -4.2, 0.24],
    [2.3, 5.62, -6.3, 0.22],
    [-2.9, 5.62, -6.4, 0.2],
    [1.6, 5.62, -10.9, 0.24],
  ])
    B.lathe(
      [
        [r * 0.55, 0],
        [r * 0.55, r * 1.9],
        [r * 1.05, r * 1.75],
        [r * 1.1, r * 1.95],
        [r * 0.8, r * 2.5],
        [0, r * 2.7],
      ],
      x,
      y,
      z,
      'paint',
      { tint: HULL2, seg: 18 },
    );
  // conduits and cable trays that somebody has painted over a dozen times
  const run = (pts, r = 0.03) => B.pipe(pts, r, 'paint', { tint: HULL2, bend: 0.06, seg: 7 });
  run([
    [-2.14, F, 0.75],
    [-2.14, F + 3.9, 0.75],
    [-2.14, F + 3.9, -4.6],
  ]);
  run(
    [
      [-2.15, F, 0.6],
      [-2.15, F + 3.75, 0.6],
      [-2.15, F + 3.75, -4.7],
    ],
    0.022,
  );
  run([
    [-5.04, F, -9.0],
    [-5.04, F + 2.95, -9.0],
    [-5.04, F + 2.95, -12.5],
  ]);
  run(
    [
      [-3.84, 3.06, -11.2],
      [-3.84, 5.3, -11.2],
      [-3.84, 5.3, -5.7],
    ],
    0.024,
  );
  for (const [x, y, z] of [
    [-2.16, F + 1.45, -3.75],
    [-2.16, F + 1.5, 0.62],
    [-5.06, F + 1.5, -10.75],
  ]) {
    B.box(x, y, z, 0.1, 0.4, 0.3, 'paint', P2);
    B.box(x - 0.055, y, z, 0.012, 0.34, 0.24, 'paint', { tint: HULL, r: 0.004 });
  }
  // big signal lamps and a compass repeater on the bridge wings
  for (const [x, yaw] of [
    [-6.15, -2.2],
    [4.1, 2.4],
  ]) {
    B.cyl(V(x, 0, -13.55), V(x, 1.02, -13.55), 0.05, 'paint', { tint: HULL2, seg: 12 });
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 1.24, -13.55),
      P = { matrix: m };
    B.cyl(V(0, 0, -0.18), V(0, 0, 0.16), 0.2, 'paint', { ...P, tint: HULL2, seg: 20 });
    for (let i = -3; i < 4; i++)
      B.box(0, i * 0.05, 0.17, 0.36 * Math.sqrt(1 - (i / 4.4) ** 2), 0.044, 0.008, 'steel', {
        ...P,
        r: 0,
        rot: [0.3, 0, 0],
      });
    B.box(0.24, 0.02, 0, 0.03, 0.2, 0.03, 'steel', { ...P, r: 0.004 });
  }
  B.cyl(V(-6.15, 0, -5.9), V(-6.15, 1.05, -5.9), 0.09, 'paint', { tint: HULL2, seg: 14, r2: 0.07 });
  B.cyl(V(-6.15, 1.05, -5.9), V(-6.15, 1.16, -5.9), 0.17, 'brass', { seg: 22 });
  // yards, stays, wire aerials
  for (const [y, w] of [
    [14.4, 3.4],
    [16.3, 2.4],
  ])
    B.cyl(V(-0.5, y, -6.4 - w / 2), V(-0.5, y, -6.4 + w / 2), 0.04, 'paint', { tint: HULL2, seg: 8 });
  const wire = (a, b, sag = 0.3) => {
    const A = V(...a),
      D = V(...b),
      pts = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8,
        p = A.clone().lerp(D, k);
      pts.push([p.x, p.y - sag * 4 * k * (1 - k), p.z]);
    }
    B.pipe(pts, 0.008, 'black', { seg: 4 });
  };
  wire([-3.0, 15.2, -6.4], [-6.2, 1.0, -5.1]);
  wire([-2.4, 15.2, -6.4], [-5.7, 4.0, -12.9]);
  wire([2.0, 15.2, -6.4], [3.7, 4.0, -12.9]);
  wire([2.0, 15.2, -6.4], [3.6, 4.0, -4.9]);
  wire([-0.5, 17.4, -6.4], [0.6, 11.6, -0.8], 0.4);
  wire([-0.5, 18.6, -6.4], [-0.6, 7.8, -9.4], 0.3);
  for (const x of [-1.4, 0.4])
    B.cyl(V(x, 13.15, -5.6), V(x, 15.6, -5.5), 0.014, 'paint', { tint: HULL2, seg: 6, r2: 0.006 });
  // the grating on top of the funnel, a steam whistle and a siren
  for (let i = -4; i < 5; i++) {
    const x = i * 0.24,
      l = 1.55 * Math.sqrt(Math.max(0, 1 - (x / 1.15) ** 2));
    if (l > 0.2) B.cyl(V(0.6 + x, 11.52, -1.9 - l), V(0.6 + x, 11.52, -1.9 + l), 0.018, 'steel', { seg: 6 });
  }
  B.box(0.6, 9.7, -3.6, 0.5, 0.06, 0.4, 'paint', P2);
  B.cyl(V(0.5, 9.7, -3.62), V(0.5, 10.25, -3.62), 0.05, 'brass', { seg: 14 });
  B.cyl(V(0.7, 9.7, -3.62), V(0.7, 10.05, -3.62), 0.08, 'brass', { seg: 14 });

  // the crane that lifts boats and broken planes
  {
    const x = 3.35,
      z = 3.05,
      y = 5.4;
    B.cyl(V(x, F, z), V(x, F + 0.3, z), 0.55, 'paint', { tint: HULL2, seg: 24 });
    B.cyl(V(x, F, z), V(x, y, z), 0.27, 'paint', { tint: HULL, seg: 20, r2: 0.2 });
    B.box(x, F + 1.17, z - 0.42, 0.7, 1.75, 0.5, 'paint', P2);
    for (const s of [-0.15, 0.15]) B.torus(0.16, 0.014, x + s, F + 1.6, z - 0.7, 'steel', { seg: 18 });
    // the heel of the jib: two plates on the column and a pin
    for (const s of [-0.13, 0.13]) B.box(x + s, F + 2.7, z + 0.29, 0.03, 0.3, 0.36, 'paint', P2);
    B.cyl(V(x - 0.18, F + 2.7, z + 0.38), V(x + 0.18, F + 2.7, z + 0.38), 0.045, 'steel', { seg: 14 });
    const a = V(x, F + 2.7, z + 0.38),
      b = V(x + 0.35, 5.0, z + 10.2),
      dir = b.clone().sub(a),
      up = V(0, 1, 0),
      side = V().crossVectors(dir, up).normalize(),
      hi = V().crossVectors(side, dir).normalize(),
      n = 13,
      corner = (k, i) => {
        const w = 0.3 * (1 - 0.55 * k) * (0.28 + 0.72 * Math.min(1, k * n));
        return a
          .clone()
          .addScaledVector(dir, k)
          .addScaledVector(side, (i & 1 ? 1 : -1) * w)
          .addScaledVector(hi, (i & 2 ? 1 : -1) * w);
      };
    const Y = { tint: c(0x9a7a24), seg: 6 };
    for (let i = 0; i < 4; i++) {
      B.cyl(corner(0, i), corner(1 / n, i), 0.032, 'paint', { ...Y, seg: 7 });
      B.cyl(corner(1 / n, i), corner(1, i), 0.032, 'paint', { ...Y, seg: 7 });
    }
    for (let k = 0; k < n; k++)
      for (const [i, j] of [
        [0, 1],
        [1, 3],
        [3, 2],
        [2, 0],
      ])
        B.cyl(corner(k / n, i), corner((k + 1) / n, j), 0.016, 'paint', Y);
    for (const s of [-0.12, 0.12]) B.cyl(V(x + s, y, z), b.clone().add(V(s, 0.25, 0)), 0.012, 'black', { seg: 5 });
    B.cyl(V(x, y - 0.1, z), V(x, y + 0.22, z), 0.3, 'paint', { tint: HULL2, seg: 18 });
    B.cyl(b.clone().add(V(0, -0.1, 0)), b.clone().add(V(0, -3.1, 0)), 0.012, 'black', { seg: 5 });
    B.box(b.x, b.y - 3.25, b.z, 0.2, 0.3, 0.14, 'paint', { tint: c(0x9a7a24), r: 0.02 });
    B.torus(0.1, 0.022, b.x, b.y - 3.5, b.z, 'steel', { seg: 18 });
    solid(x - 0.55, x + 0.55, z - 0.7, z + 0.5, F, F + 1.9);
  }
  // what the deck crew keeps along the wall
  B.oy = F;
  await put('ammo', -2.45, 0, -3.9, 0.1);
  await put('ammo', -2.47, 0.2, -3.86, -0.08, { solid: false });
  await put('ammo', -2.45, 0, -4.3, 0);
  await put('barrel', -5.45, 0, -7.3, 0.6);
  await put('toolbox', -5.4, 0, -8.7, 1.5);
  await put('extinguisher', -2.3, 0, -1.45, -1.4);
  hose(B, -2.16, 1.25, -4.55, 0);
  B.oy = 0;
}
function horn(B, x, y, z, yaw) {
  const g = new THREE.LatheGeometry(
    [
      [0.05, -0.25],
      [0.055, 0],
      [0.1, 0.14],
      [0.2, 0.28],
      [0.26, 0.34],
      [0.245, 0.34],
      [0.18, 0.27],
      [0.08, 0.13],
      [0.02, 0],
    ].map((p) => new THREE.Vector2(...p)),
    24,
  );
  g.rotateX(Math.PI / 2)
    .rotateY(yaw)
    .translate(x, y, z);
  B.add(g, 'paint', { tint: HULL2 });
  B.cyl(V(x, y - 0.32, z), V(x, y - 0.03, z), 0.025, 'paint', { tint: HULL2, seg: 8 });
}
function lampBox(B, x, y, z) {
  B.lathe(
    [
      [0.02, 0.1],
      [0.16, 0],
      [0.17, -0.03],
      [0.13, 0],
      [0.015, 0.08],
    ],
    x,
    y,
    z,
    'enamel',
    { tint: HULL2, seg: 18 },
  );
  const b = new THREE.SphereGeometry(0.045, 12, 8);
  b.translate(x, y + 0.02, z);
  B.add(b, 'bulb');
  B.parts.at(-1).noBake = true;
}

// ---- the radar room and the command center get the things that make people stay for a whole watch ----
export async function watch({ B, at, put, sign, mug, bundle }) {
  const no = { solid: false };
  at('command');
  // a shelf of receivers along the wall of the radar room
  const X = 1.17;
  B.box(X + 0.15, 1.13, -8.35, 0.3, 0.02, 1.45, 'steel', { r: 0.004 });
  for (const z of [-8.95, -7.75]) B.box(X + 0.1, 1.05, z, 0.2, 0.14, 0.02, 'steel', { r: 0.003 });
  await put('r1155', X + 0.17, 1.142, -8.78, Math.PI / 2, { ...no, s: 0.82 });
  await put('scope', X + 0.16, 1.142, -8.28, Math.PI / 2, { ...no, s: 0.85 });
  await put('p305', X + 0.15, 1.142, -7.88, Math.PI / 2, { ...no, s: 0.85 });
  bundle(
    [
      [X + 0.04, 2.38, -8.6],
      [X + 0.04, 1.6, -8.6],
    ],
    5,
    0.011,
    'cable',
  );
  await put('powerbox', X, 1.55, -5.75, Math.PI / 2, no);
  await put('gauge', X, 1.72, -5.35, Math.PI / 2, { ...no, s: 1.2 });
  // headphones on their hooks
  const phones = (x, y, z, nx) => {
    const a = new THREE.TorusGeometry(0.085, 0.006, 6, 22, Math.PI);
    a.rotateY(Math.PI / 2).translate(x + nx * 0.05, y, z);
    B.add(a, 'steel');
    for (const s of [-1, 1])
      B.cyl(V(x + nx * 0.05, y - 0.02, z + s * 0.062), V(x + nx * 0.05, y - 0.02, z + s * 0.098), 0.036, 'black', {
        seg: 16,
      });
    B.cyl(V(x, y + 0.075, z), V(x + nx * 0.08, y + 0.085, z), 0.006, 'brass', { seg: 6 });
    B.pipe(
      [
        [x + nx * 0.05, y - 0.05, z + 0.08],
        [x + nx * 0.06, y - 0.24, z + 0.05],
        [x + nx * 0.03, y - 0.42, z - 0.02],
      ],
      0.004,
      'black',
      { seg: 5, bend: 0.06 },
    );
  };
  phones(X, 1.62, -6.05, 1);
  phones(3.388, 1.62, -5.32, -1);
  sign('chart', 2.2, 1.88, -5.125, 0.72, 0.5, Math.PI);
  mug(X + 0.12, 1.142, -7.72);
  // command center: a compass repeater by the window, an ashtray, headphones, more to read
  {
    const x = 2.62,
      z = -11.75;
    B.lathe(
      [
        [0, 0],
        [0.2, 0],
        [0.2, 0.03],
        [0.08, 0.1],
        [0.065, 0.85],
        [0.15, 0.95],
        [0.19, 1.02],
        [0.19, 1.1],
        [0.17, 1.1],
        [0.16, 1.07],
        [0, 1.07],
      ],
      x,
      0,
      z,
      'paint',
      { tint: c(0x5a6b62), seg: 26 },
    );
    B.torus(0.18, 0.012, x, 1.1, z, 'brass', { seg: 34, rot: [Math.PI / 2, 0, 0] });
    const d = new THREE.CircleGeometry(0.158, 34);
    d.rotateX(-Math.PI / 2).translate(x, 1.082, z);
    B.add(d, 'tex:dial', { uv: 'own' });
    B.box(x, 1.13, z, 0.34, 0.012, 0.03, 'brass', { r: 0.002, rot: [0, 0.5, 0] });
  }
  // under the windows: cabinets, switch panels, a heater. Nothing on a warship leaves a wall empty.
  const low = (x, z, ry, w, kind) => {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z),
      P = { matrix: m },
      t = c(0x56685e),
      t2 = c(0x687b70);
    B.box(0, 0.51, 0.13, w, 0.82, 0.26, 'paint', { ...P, tint: t, r: 0.012 });
    B.box(0, 0.05, 0.12, w - 0.04, 0.1, 0.23, 'paint', { ...P, tint: DARK });
    if (kind === 'doors')
      for (const s of [-1, 1]) {
        B.box((s * w) / 4, 0.52, 0.266, w / 2 - 0.03, 0.74, 0.014, 'paint', { ...P, tint: t2, r: 0.006 });
        B.box(s * 0.05, 0.56, 0.283, 0.016, 0.12, 0.02, 'brass', { ...P, r: 0.004 });
        for (const q of [0.24, 0.8])
          B.cyl(V(s * (w / 2 - 0.02), q - 0.035, 0.272), V(s * (w / 2 - 0.02), q + 0.035, 0.272), 0.008, 'steel', {
            ...P,
            seg: 8,
          });
      }
    if (kind === 'dials') {
      B.box(0, 0.52, 0.266, w - 0.05, 0.74, 0.014, 'paint', { ...P, tint: t2, r: 0.006 });
      for (const s of [-1, 0, 1]) {
        B.cyl(V(s * w * 0.29, 0.72, 0.272), V(s * w * 0.29, 0.72, 0.292), 0.088, 'black', { ...P, seg: 26 });
        const d = new THREE.CircleGeometry(0.076, 26);
        d.translate(s * w * 0.29, 0.72, 0.2935);
        B.add(d, 'tex:dial', { ...P, uv: 'own' });
      }
      for (let i = 0; i < 6; i++) {
        const px = (i - 2.5) * w * 0.14;
        B.cyl(V(px, 0.5, 0.272), V(px, 0.5, 0.3), 0.02, 'black', { ...P, seg: 14, r2: 0.017 });
        B.cyl(V(px, 0.58, 0.272), V(px, 0.58, 0.282), 0.008, i % 3 ? 'lampgreen' : 'lampred', { ...P, seg: 10 });
        B.box(px, 0.34, 0.285, 0.022, 0.07, 0.03, 'copper', { ...P, r: 0.004, rot: [i % 2 ? 0.5 : -0.5, 0, 0] });
      }
      B.box(0, 0.34, 0.274, w - 0.16, 0.14, 0.006, 'black', { ...P, r: 0 });
    }
    if (kind === 'heat') {
      B.box(0, 0.52, 0.258, w - 0.1, 0.68, 0.01, 'black', { ...P, r: 0 });
      for (let i = 0; i < 13; i++)
        B.box(-w / 2 + 0.09 + (i * (w - 0.18)) / 12, 0.52, 0.272, 0.03, 0.68, 0.03, 'steel', {
          ...P,
          r: 0.01,
          cell: 0.2,
        });
      B.pipe(
        [
          [w / 2 + 0.05, 0.02, 0.12],
          [w / 2 + 0.05, 0.26, 0.12],
          [w / 2 - 0.05, 0.26, 0.12],
        ],
        0.017,
        'copper',
        { ...P, bend: 0.04 },
      );
      B.torus(0.032, 0.006, w / 2 + 0.05, 0.2, 0.15, 'brass', { ...P, seg: 14 });
    }
    // the cables go up into the shelf
    for (const s of [-0.3, 0.3])
      B.pipe(
        [
          [s * w, 0.9, 0.06],
          [s * w, 1.04, 0.06],
        ],
        0.014,
        'black',
        { ...P, seg: 7 },
      );
  };
  for (const [x, w, k] of [
    [-4.55, 0.95, 'doors'],
    [-3.45, 0.95, 'dials'],
    [-2.32, 0.95, 'heat'],
    [0.05, 0.75, 'doors'],
    [1.55, 0.95, 'dials'],
    [2.75, 0.95, 'heat'],
  ])
    low(x, -12.8, 0, w, k);
  for (const [z, w, k] of [
    [-11.55, 1.0, 'dials'],
    [-10.35, 1.0, 'doors'],
    [-9.15, 1.0, 'heat'],
    [-7.95, 1.0, 'doors'],
  ])
    low(-5.4, z, Math.PI / 2, w, k);
  phones(-5.4, 1.62, -7.35, 1);
  phones(-0.93, 1.55, -5.1 - 0.0, 0);
  for (const [x, y, z, r] of [
    [-3.1, 1.076, -12.6, 0.3],
    [-1.3, 1.076, -12.62, -0.2],
    [1.7, 1.076, -12.6, 0.1],
  ])
    for (let i = 0; i < 3; i++)
      B.box(x + i * 0.02, y + i * 0.0022, z + i * 0.012, 0.21, 0.002, 0.28, 'paper', {
        rot: [0, r + i * 0.12, 0],
        r: 0,
      });
  await put('flashlight', -4.4, 1.075, -12.6, 0.5, no);
  await put('pads', -0.2, 1.075, -12.6, 0.2, no);
  await put('tools', -5.22, 1.075, -10.8, 1.4, no);
  B.lathe(
    [
      [0, 0.004],
      [0.06, 0.004],
      [0.07, 0.03],
      [0.076, 0.03],
      [0.066, 0],
      [0, 0],
    ].reverse(),
    -5.2,
    1.075,
    -11.7,
    'brass',
    { seg: 20 },
  );
  await put('extinguisher', 0.42, 0, -5.42, 3.0, { solid: true });
  void roundRect;
}

// ---- what two friends have put up in their cabin, and the long wall of the mess ----
export async function home({ B, at, sign, solid }) {
  at('cabin');
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.13, 0, 0, -0.13, 0, 0.58, 0, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0.5], 2));
    g.setIndex([0, 1, 2]);
    g.rotateZ(-0.05).translate(1.45, 1.96, 3.014);
    B.add(g, 'tex:pennant', { uv: 'own' });
  }
  sign('spotter', 1.062, 1.46, 5.69, 0.58, 0.81, Math.PI / 2);
  // snapshots pinned to the wall beside the bunk, each a quarter of one sheet
  for (const [i, x, y, r] of [
    [0, 3.72, 1.12, 0.05],
    [1, 3.53, 1.15, -0.06],
    [2, 3.35, 1.1, 0.04],
    [3, 3.54, 0.97, 0.09],
  ]) {
    const w = 0.158,
      g = new THREE.PlaneGeometry(w, w),
      uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setXY(k, (uv.getX(k) + (i % 2)) / 2, (uv.getY(k) + 1 - (i >> 1)) / 2);
    g.rotateZ(r)
      .rotateY(Math.PI)
      .translate(x, y, 7.386 - i * 0.0006);
    B.add(g, 'tex:snaps', { uv: 'own' });
    B.cyl(V(x, y + w * 0.43, 7.386), V(x, y + w * 0.43, 7.374), 0.005, 'paint', {
      seg: 8,
      tint: i % 2 ? RED : c(0x2f6b4a),
    });
  }
  // the best uniform waits on the locker
  coat(B, c(0x2b3a58), { x: 3.62, y: 1.72, z: 3.51 }, 2);
  // curtains at the porthole
  B.pipe(
    [
      [4.385, 1.99, 4.68],
      [4.385, 1.99, 5.92],
    ],
    0.008,
    'brass',
    { seg: 8 },
  );
  for (const z of [4.68, 5.92])
    B.cyl(V(4.385, 1.99, z - 0.012), V(4.385, 1.99, z + 0.012), 0.016, 'brass', { seg: 10 });
  for (const z of [4.95, 5.65]) B.box(4.418, 1.99, z, 0.064, 0.014, 0.014, 'brass', { r: 0.003 });
  for (const zc of [4.81, 5.79]) {
    const nu = 30,
      nv = 16,
      pos = [],
      idx = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const t = j / nv,
          q = i / nu - 0.5,
          tie = 1 - 0.5 * Math.exp(-(((t - 0.62) / 0.16) ** 2));
        pos.push(4.382 + 0.017 * Math.sin(q * 34 + t * 1.6) * (0.55 + 0.45 * t), 1.986 - t * 0.7, zc + q * 0.21 * tie);
        if (i < nu && j < nv) {
          const k = j * (nu + 1) + i;
          idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
        }
      }
    for (const back of [false, true]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(back ? [...idx].reverse() : idx);
      g.computeVertexNormals();
      B.add(g, 'canvas', { tint: c(0x7189a0) });
    }
    B.box(4.382, 1.986 - 0.62 * 0.7, zc, 0.05, 0.026, 0.118, 'canvas', { tint: c(0xd8cba6), r: 0.01 });
  }
  // a sea bag beside the lockers, a cap and spare blankets on top of them
  B.lathe(
    [
      [0, 0],
      [0.132, 0.002],
      [0.154, 0.035],
      [0.149, 0.28],
      [0.158, 0.5],
      [0.146, 0.67],
      [0.085, 0.75],
      [0.034, 0.775],
      [0.038, 0.792],
      [0.072, 0.83],
      [0.02, 0.81],
    ],
    2.73,
    0,
    3.2,
    'canvas',
    { tint: c(0x3d4a5c), seg: 26 },
  );
  B.torus(0.037, 0.007, 2.73, 0.782, 3.2, 'canvas', { rot: [Math.PI / 2, 0, 0], seg: 16, tint: c(0xd8cba6) });
  solid(2.56, 2.9, 3.02, 3.37);
  const [hx, hy, hz] = [3.62, 1.9, 3.26];
  B.lathe(
    [
      [0.1, 0.004],
      [0.106, 0.046],
      [0.15, 0.078],
      [0.152, 0.09],
      [0.08, 0.11],
      [0, 0.114],
    ],
    hx,
    hy,
    hz,
    'canvas',
    { tint: c(0xe9e5d8), seg: 30 },
  );
  B.cyl(V(hx, hy, hz), V(hx, hy + 0.043, hz), 0.1085, 'canvas', { tint: c(0x1c2436), seg: 30 });
  {
    const g = new THREE.RingGeometry(0.075, 0.155, 24, 2, Math.PI * 1.12, Math.PI * 0.76);
    g.rotateX(-Math.PI / 2 + 0.3).translate(hx, hy + 0.034, hz + 0.018);
    B.add(g, 'black', {});
  }
  B.cyl(V(hx, hy + 0.05, hz + 0.105), V(hx, hy + 0.056, hz + 0.128), 0.016, 'brass', { seg: 12 });
  [c(0x5c6248), c(0x6f7a86), c(0x5c6248)].forEach((tint, i) =>
    B.box(4.05, 1.928 + i * 0.05, 3.25, 0.37 - i * 0.012, 0.047, 0.4, 'wool', { tint, r: 0.02, cell: 0.09 }),
  );

  at('mess');
  sign('icecream', -9.388, 1.58, 11.14, 0.96, 0.64, Math.PI / 2);
  B.box(-9.38, 1.8, 13.6, 0.03, 0.1, 1.36, 'wood', { r: 0.006 });
  coat(B, c(0x232c40), { x: -9.31, y: 1.72, z: 13.16, ry: Math.PI / 2 });
  coat(B, c(0xc4932c), { x: -9.31, y: 1.72, z: 13.68, ry: Math.PI / 2, seed: 2.3 });
  B.lathe(
    [
      [0.088, 0.0],
      [0.1, 0.052],
      [0.094, 0.052],
      [0.084, 0.012],
      [0.07, 0.07],
      [0, 0.082],
    ],
    -9.29,
    1.76,
    14.1,
    'canvas',
    { tint: c(0xe9e5d8), seg: 24 },
  );
  B.pipe(
    [
      [-9.38, 1.79, 14.1],
      [-9.24, 1.79, 14.1],
    ],
    0.006,
    'brass',
    { seg: 6 },
  );
}
