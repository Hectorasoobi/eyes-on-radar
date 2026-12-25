// Longer hair: thin ribbons that grow from the scalp in locks and follow combed guide lines.
// Used by face.js (face.hair = 1: a wolf cut with a middle part, 2: short wavy hair that shows under a cap). Works in the rest pose of the model: metres, +z is where the face looks.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  { smoothstep: ss, lerp, clamp } = THREE.MathUtils,
  PI = Math.PI;
// Six locks side by side, drawn hair by hair: 0-2 full ones, 3-4 loose ones, 5 a few single hairs. Each one ends in thin wisps of different length.
let sheet = null;
function locks() {
  if (sheet) return sheet;
  const W = 1024,
    H = 512,
    N = 6,
    cw = W / N,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.lineCap = 'round';
  for (let k = 0; k < N; k++) {
    const x0 = k * cw + 8,
      w = cw - 16,
      loose = k === 5 ? 2 : k > 2 ? 1 : 0,
      m = [6, 5, 5][loose],
      open = [0.76, 0.56, 0.02][loose],
      wisp = Array.from({ length: m }, (_, j) => ({
        u: (j + 0.5) / m,
        e: lerp((j + 0.5) / m, 0.5, [0.42, 0.3, 0.1][loose]) + (rnd() - 0.5) * 0.12,
        L: lerp([0.84, 0.74, 0.6][loose], 1, rnd()),
        v: 0.82 + rnd() * 0.4,
      }));
    for (let i = 0, n = [132, 90, 15][loose]; i < n; i++) {
      const b = i < [48, 30, 0][loose],
        q = wisp[i % m],
        o = b ? ((Math.floor(i / m) + 0.5) / ((n * [0.364, 0.334, 1][loose]) / m)) * 2 - 1 : rnd() * 2 - 1,
        L = q.L * (b ? 0.86 + rnd() * 0.08 : 0.88 + rnd() * 0.12),
        v = (b ? 0.5 + rnd() * 0.2 : 0.7 + rnd() ** 2 * 1.1) * q.v,
        th = b ? (cw / [48, 30, 1][loose]) * 1.9 : 1.6 + rnd() * 1.9,
        wob = (rnd() - 0.5) * 9,
        at = (f) =>
          clamp(lerp(q.u, q.e, f ** 3) + ((o * 0.56) / m) * (1 - 0.95 * ss(f, open, 1)), 0.01, 0.99) * w +
          x0 +
          Math.sin(f * 5 + i) * wob * f * 0.4;
      let px = at(0),
        py = -4;
      g.strokeStyle = `rgb(${Math.min(255, 118 * v) | 0},${Math.min(255, 111 * v) | 0},${Math.min(255, 106 * v) | 0})`;
      for (let j = 1; j <= 16; j++) {
        const f = j / 16,
          x = at(f),
          y = f * L * H;
        g.lineWidth = Math.max(0.8, th * (1 - 0.85 * ss(f, open, 1)));
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(x, y);
        g.stroke();
        px = x;
        py = y;
      }
    }
  }
  sheet = new THREE.CanvasTexture(c);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 8;
  return sheet;
}

// How far the head (and the collar) reaches from the middle of the head in every direction: a table, so hair can lie on it. Every triangle is written into the cells it covers.
function reach(list, C, lid = false) {
  const A = 128,
    B = 72,
    T = new Float32Array((A + 1) * (B + 1)),
    a = V(0, 0, 0),
    b = V(0, 0, 0),
    c = V(0, 0, 0),
    n = V(0, 0, 0),
    q = V(0, 0, 0),
    e = V(0, 0, 0),
    h = V(0, 0, 0),
    D = [];
  for (let j = 0; j <= B; j++)
    for (let i = 0; i <= A; i++) {
      const th = (j / B) * PI,
        ph = (i / A) * 2 * PI - PI;
      D.push(V(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)));
    }
  const out = (u, v) => e.subVectors(v, u).cross(h.subVectors(q, u)).dot(n);
  for (const { P, I, ok } of list)
    for (let t = 0; t < I.length; t += 3) {
      a.fromArray(P, I[t] * 3);
      b.fromArray(P, I[t + 1] * 3);
      c.fromArray(P, I[t + 2] * 3);
      if (ok && !(ok(a) && ok(b) && ok(c))) continue;
      a.sub(C);
      b.sub(C);
      c.sub(C);
      let j0 = 9e9,
        j1 = -1,
        i0 = 9e9,
        i1 = -9e9,
        ph0 = null;
      for (const v of [a, b, c]) {
        const j = (Math.acos(clamp(v.y / (v.length() || 1), -1, 1)) / PI) * B;
        let ph = Math.atan2(v.x, v.z);
        if (ph0 === null) ph0 = ph;
        else {
          while (ph - ph0 > PI) ph -= 2 * PI;
          while (ph - ph0 < -PI) ph += 2 * PI;
        }
        const i = ((ph + PI) / 2 / PI) * A;
        j0 = Math.min(j0, j);
        j1 = Math.max(j1, j);
        i0 = Math.min(i0, i);
        i1 = Math.max(i1, i);
      }
      n.crossVectors(e.subVectors(b, a), h.subVectors(c, a));
      const k = n.dot(a),
        m = -0.02 * n.lengthSq(),
        y = k / (n.y || 1e-20);
      q.set(0, y, 0);
      if (j0 < 1 || j1 > B - 1 || (out(a, b) >= m && out(b, c) >= m && out(c, a) >= m)) {
        i0 = 0;
        i1 = A - 1;
        if (y > 0) j0 = 0;
        else j1 = B;
      } /* the axis goes through this triangle */
      for (let j = Math.max(0, Math.floor(j0)); j <= Math.min(B, Math.ceil(j1)); j++)
        for (let i = Math.floor(i0); i <= Math.ceil(i1); i++) {
          const o = j * (A + 1) + (((i % A) + A) % A),
            d = D[o],
            den = n.dot(d);
          if (Math.abs(den) < 1e-12) continue;
          const r = k / den;
          if (r <= T[o] || r > 0.6) continue;
          q.copy(d).multiplyScalar(r);
          if (out(a, b) >= m && out(b, c) >= m && out(c, a) >= m) T[o] = r;
        }
    }
  // cracks in the model and the steps around the ears: every cell reaches almost as far as its neighbours
  const S = T.slice();
  for (let j = 0; j <= B; j++) {
    for (let i = 0; i < A; i++) {
      let m = 0;
      for (const [x, y] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-2, 0],
        [2, 0],
      ])
        m = Math.max(m, S[clamp(j + y, 0, B) * (A + 1) + ((i + x + A) % A)] * (x * x > 1 ? 0.95 : 0.98));
      T[j * (A + 1) + i] = Math.max(S[j * (A + 1) + i], m);
    }
    T[j * (A + 1) + A] = T[j * (A + 1)];
  }
  // under a cap: the head goes on upwards like a tube
  if (lid)
    for (let i = 0; i <= A; i++) {
      let w = 0.08;
      for (let j = 46; j >= 0; j--) {
        const o = j * (A + 1) + i,
          h = Math.sin((j / B) * PI);
        if (T[o] < 0.06 || j < 38) T[o] = Math.min(0.13, w / Math.max(0.3, h));
        else w = T[o] * h;
      }
    }
  return (d) => {
    const th = (Math.acos(clamp(d.y, -1, 1)) / PI) * B,
      ph = (Math.atan2(d.x, d.z) / (2 * PI) + 0.5) * A,
      j = Math.min(B - 1, Math.floor(th)),
      i = Math.min(A - 1, Math.floor(ph)),
      f = th - j,
      h = ph - i,
      o = j * (A + 1) + i;
    return lerp(lerp(T[o], T[o + 1], h), lerp(T[o + A + 1], T[o + A + 2], h), f);
  };
}

// The hairline: how far down from the top of the head hair grows, for every direction (0 = face, pi = neck).
const middle = (k) => V(0, k.eye.y + 0.032, k.eye.z - 0.085),
  line = (a) =>
    a < 1.2
      ? lerp(1.17, 1.22, ss(a, 0.3, 0.75)) + 0.33 * ss(a, 0.8, 1.2)
      : a < 1.75
        ? lerp(1.55, 1.62, ss(a, 1.2, 1.75))
        : lerp(1.62, 2.2, ss(a, 1.75, 2.05)) + 0.22 * ss(a, 2.05, 2.6);
export const above = (x, y, z, k) => {
  const C = middle(k);
  x -= C.x;
  y -= C.y;
  z -= C.z;
  const r = Math.hypot(x, y, z),
    th = Math.acos(clamp(y / r, -1, 1)),
    l = line(Math.abs(Math.atan2(x, z)));
  return 1 - ss(th, l - 0.04, l + 0.01);
};

// The guide locks of one side, from the root to the tip, in centimetres: to the side, up from the eyes, forward.
const WOLF = [
  // from the middle part: the curtain on the forehead, over the temple, over the ear, behind it, down the back
  [
    0.3, 8.2, 11.2, 0.9, 10.0, 12.7, 2.0, 9.8, 13.6, 3.2, 7.7, 13.6, 4.3, 5.2, 12.9, 5.7, 3.4, 11.5, 7.6, 2.6, 9.6, 9.4,
    2.4, 7.8,
  ],
  [
    0.4, 9.3, 10.5, 1.6, 11.8, 12.1, 3.8, 11.7, 12.9, 5.8, 9.3, 12.4, 7.1, 6.4, 10.9, 8.5, 4.0, 8.8, 10.0, 2.4, 6.6,
    11.2, 1.9, 4.8,
  ],
  [
    0.4, 10.7, 8.4, 2.1, 13.4, 9.6, 5.0, 13.2, 10.0, 7.7, 10.9, 9.0, 9.4, 7.6, 7.0, 10.3, 4.4, 4.8, 10.8, 1.8, 2.8,
    11.8, 0.6, 1.4,
  ],
  [
    0.4, 11.7, 5.4, 2.4, 14.4, 5.9, 5.8, 14.1, 5.5, 8.9, 11.6, 3.9, 10.7, 7.9, 1.9, 11.2, 4.2, 0.0, 11.1, 1.2, -1.6,
    11.9, -0.4, -2.6,
  ],
  [
    0.4, 12.0, 2.4, 2.0, 14.8, 1.2, 5.0, 14.4, -1.2, 8.2, 11.7, -3.8, 10.0, 7.4, -5.6, 10.2, 2.8, -6.4, 9.7, -0.8, -6.6,
    10.4, -2.8, -7.2,
  ],
  [
    0.3, 11.9, 0.0, 1.4, 14.5, -2.0, 3.4, 13.9, -5.4, 5.8, 10.9, -8.4, 7.6, 6.2, -9.8, 8.0, 1.2, -9.8, 7.7, -3.2, -9.0,
    8.4, -5.8, -9.4,
  ],
  [
    0.2, 11.3, -2.2, 0.7, 13.8, -4.6, 1.8, 12.3, -8.6, 3.0, 8.3, -11.2, 3.9, 3.4, -11.9, 4.2, -1.6, -11.1, 4.2, -5.8,
    -9.9, 4.9, -8.4, -10.3,
  ],
  [
    0.1, 10.1, -4.6, 0.2, 12.0, -7.4, 0.5, 9.2, -10.9, 0.7, 4.4, -12.2, 0.8, -0.6, -11.7, 0.8, -5.0, -10.3, 1.0, -8.2,
    -9.8, 1.6, -9.8, -10.4,
  ],
  // from the side of the head: temple, above the ear, behind it, the back
  [5.4, 8.6, 7.6, 7.0, 9.7, 8.8, 8.8, 7.6, 8.3, 9.6, 4.4, 6.9, 9.9, 1.4, 5.4, 10.1, -1.2, 4.2, 11.4, -2.2, 3.4],
  [6.6, 8.0, 3.5, 8.6, 9.3, 3.8, 10.4, 6.6, 2.8, 10.9, 2.8, 1.2, 10.6, -0.6, -0.2, 10.5, -2.8, -1.2, 11.6, -3.8, -1.9],
  [6.4, 8.0, -2.4, 8.3, 8.9, -4.0, 9.9, 5.6, -5.8, 9.8, 1.0, -6.6, 9.1, -2.8, -6.8, 8.9, -5.4, -6.8, 9.6, -7.0, -7.2],
  [4.4, 5.5, -6.4, 5.7, 6.3, -8.6, 6.8, 2.8, -10.0, 6.9, -1.8, -9.8, 6.4, -5.8, -9.0, 6.5, -8.2, -8.9, 7.2, -9.4, -9.3],
  [
    0.8, 4.0, -8.0, 0.9, 4.7, -10.6, 1.2, 1.0, -11.5, 1.3, -3.8, -10.4, 1.3, -7.2, -9.4, 1.6, -9.2, -9.5, 2.2, -10.2,
    -10.2,
  ],
  // low down: in front of the ear, over it, behind it, the neck
  [6.1, 6.2, 7.8, 7.3, 6.5, 8.6, 8.3, 4.7, 8.0, 8.8, 2.0, 7.0, 9.1, -0.7, 6.1, 9.2, -2.6, 5.6, 10.3, -3.6, 5.2],
  [7.6, 5.4, 2.6, 9.3, 6.1, 3.0, 10.4, 3.7, 2.2, 10.6, 0.4, 1.0, 10.3, -2.2, 0.0, 10.4, -3.9, -0.8, 11.5, -4.7, -1.3],
  [7.2, 3.0, -3.4, 9.0, 3.1, -4.6, 9.7, -0.4, -5.6, 9.2, -4.2, -6.0, 8.7, -6.8, -6.0, 8.9, -8.4, -6.1, 9.6, -9.2, -6.5],
  [6.4, -0.8, -4.4, 8.0, -1.0, -5.6, 9.0, -3.7, -6.1, 8.7, -6.6, -6.1, 8.8, -8.6, -6.2, 9.8, -9.4, -6.6],
  [5.2, -0.6, -6.4, 6.6, -1.1, -8.0, 7.2, -4.7, -8.3, 6.7, -7.8, -7.9, 6.9, -9.4, -8.0, 7.6, -10.2, -8.5],
  [1.2, -1.6, -7.9, 1.4, -2.6, -9.6, 1.6, -5.8, -9.7, 1.6, -8.4, -9.0, 1.9, -9.8, -9.3, 2.5, -10.5, -10.0],
];
// Short hair under a cap: temple, over the ear, behind it, the back, the neck.
const SHORT = [
  [6.7, 3.2, 8.0, 7.2, 2.6, 8.2, 7.6, 1.9, 8.0, 7.8, 1.1, 7.6, 7.9, 0.5, 7.2],
  [7.6, 3.2, 5.0, 8.2, 2.6, 5.0, 8.5, 1.8, 4.8, 8.5, 0.9, 4.5, 8.5, 0.2, 4.2],
  [8.1, 3.2, 1.5, 8.8, 2.7, 1.4, 9.1, 2.2, 1.1, 9.3, 1.7, 0.8, 9.5, 1.3, 0.5],
  [7.9, 3.1, -2.4, 8.6, 2.3, -2.9, 8.8, 1.1, -3.4, 8.7, -0.2, -3.8, 8.7, -1.3, -4.1],
  [6.2, 2.7, -5.6, 6.9, 1.7, -6.5, 7.1, 0.2, -6.9, 6.9, -1.4, -6.9, 6.9, -2.6, -6.9],
  [3.4, 2.4, -7.8, 3.8, 1.4, -8.8, 3.9, -0.4, -9.1, 3.8, -2.2, -8.8, 3.8, -3.5, -8.5],
  [0.4, 2.4, -8.4, 0.5, 1.3, -9.4, 0.6, -0.6, -9.6, 0.6, -2.6, -9.2, 0.7, -3.9, -8.9],
  [6.2, -0.6, -5.6, 6.7, -1.5, -6.1, 6.6, -2.8, -6.1, 6.4, -3.9, -5.9, 6.4, -4.6, -5.8],
  [2.4, -1.2, -7.8, 2.7, -2.2, -8.2, 2.7, -3.7, -7.9, 2.6, -4.8, -7.4, 2.7, -5.5, -7.2],
];
// The hair on the crown, behind the part: it closes the gap between the two sides.
const CROWN = [
  0.0, 11.9, 1.6, 0.1, 13.3, 0.4, 0.2, 14.0, -1.8, 0.3, 13.1, -5.4, 0.4, 9.8, -9.4, 0.4, 5.2, -11.6, 0.4, 0.6, -11.8,
];
// In front of the ear, one side.
const BURN = [7.0, 4.8, 6.8, 7.7, 3.3, 6.9, 8.0, 1.6, 6.6, 8.0, -0.1, 6.2, 7.9, -1.7, 5.9];
// A few loose strands that fall over the forehead to the brows (these are not mirrored).
const FRINGE = [
  [0.6, 8.4, 11.2, 1.8, 9.6, 13.0, 3.1, 8.0, 13.9, 3.7, 5.6, 13.8, 3.3, 3.5, 13.7, 2.2, 2.4, 13.8],
  [0.7, 8.6, 11.1, 2.2, 10.0, 12.9, 3.8, 8.4, 13.8, 4.5, 5.6, 13.4, 4.5, 3.2, 13.0, 3.9, 1.6, 13.0],
  [-0.6, 8.6, 11.1, -2.0, 10.2, 12.8, -3.5, 8.6, 13.7, -4.2, 5.8, 13.5, -4.1, 3.4, 13.2, -3.5, 1.4, 13.1],
  [-0.7, 8.4, 11.2, -2.3, 9.8, 13.0, -4.0, 7.8, 13.6, -4.9, 5.0, 13.0, -5.0, 2.9, 12.5, -4.4, 1.2, 12.5],
];

export function wolfCut(pos, index, k, f, hi = true, body = null) {
  let seed = 5;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    sp = (a) => (rnd() - 0.5) * 2 * a,
    C = middle(k),
    ey = k.eye.y;
  const short = f.hair === 2,
    rim = ey + 0.027,
    list = [{ P: pos, I: index, ok: short ? (v) => v.y < rim && !(v.z > 0.1 && v.y > ey + 0.01) : null }];
  /* a cap belongs to the head: nothing lies on it or on its peak */ if (body)
    list.push({ P: body.P, I: body.I, ok: (v) => v.y > ey - 0.2 && Math.abs(v.x) < 0.13 });
  const R = reach(list, C, short),
    SEG = short ? 5 : hi ? 11 : 7,
    M = 8;
  const bow = (g) => {
      const p = [];
      for (let i = 0; i < g.length; i += 3) p.push(V(g[i] / 100, ey + g[i + 1] / 100, g[i + 2] / 100));
      return new THREE.CatmullRomCurve3(p, false, 'centripetal');
    },
    G = (short ? SHORT : WOLF).map((g) => {
      const c = bow(g),
        q = c.getSpacedPoints(M - 1);
      return { root: q[0].clone().sub(C).normalize(), d: q.map((v) => v.clone().sub(q[0])) };
    });
  const P = [],
    N = [],
    U = [],
    A = [],
    K = [],
    B = [],
    I = [];
  let strips = 0;
  const len0 = 1 + 0.3 * (f.hairL ?? 0);
  // One lock. d: where it grows, L: its layer (0 on the skin, 1 outside), n: its strips. o.curve: a line of its own instead of the guides.
  const lock = (d, L, n, o = {}) => {
    const s = d.x >= 0 ? 1 : -1,
      amp = (o.amp ?? 1) * lerp(0.5, 1, L) * (0.75 + rnd() * 0.6),
      lam = (o.lam ?? 0.11) * (0.75 + rnd() * 0.55),
      ph = d.z * 4 + d.y * 3 + s * 0.6 + sp(2.7),
      tone = (0.62 + 0.42 * L) * (0.76 + rnd() * 0.48);
    let curve = o.curve;
    if (!curve) {
      const m = V(Math.abs(d.x), d.y, d.z),
        w = G.map((g) => 1 / (m.angleTo(g.root) ** 2 + 0.012) ** 2),
        W = w.reduce((a, b) => a + b, 0),
        root = d
          .clone()
          .multiplyScalar((short ? R(at(Math.max(1.7, Math.acos(d.y)), Math.atan2(d.x, d.z))) : R(d)) - 0.003)
          .add(C),
        q = new THREE.Quaternion().setFromAxisAngle(d, sp(o.twist ?? 0.24)),
        long = len0 * (o.len ?? 1) * lerp(0.8, 1.09, L) * (1 + sp(0.09)),
        way = [];
      for (let i = 0; i < M; i++) {
        const v = V(0, 0, 0);
        G.forEach((g, j) => v.addScaledVector(g.d[i], w[j] / W));
        v.x *= s;
        way.push(v.multiplyScalar(long).applyQuaternion(q).add(root));
      }
      curve = new THREE.CatmullRomCurve3(way, false, 'centripetal');
    }
    let end = 1;
    const pt = V(0, 0, 0),
      tan = V(0, 0, 0),
      out = V(0, 0, 0),
      side = V(0, 0, 0),
      last = V(s, 0, 0),
      qv = V(0, 0, 0),
      v = V(0, 0, 0),
      total = curve.getLength(),
      low0 = ey - (short ? 0.062 : 0.101) - rnd() * 0.008;
    end = o.end ?? 1 - rnd() ** 1.9 * 0.34 * L;
    while (end > 0.5 && curve.getPoint(end, pt).y < low0) end -= 0.03;
    /* it ends above the collar */ curve.getPoint(end, pt);
    const flick =
        (o.flick ?? 1) *
        (0.35 + 0.8 * rnd()) *
        lerp(0.5, 1, L) *
        (1 + 0.8 * ss(Math.abs(pt.x), 0.07, 0.1)) *
        (1 - 0.65 * ss(pt.z, 0.075, 0.105)),
      kick = sp(0.6);
    for (let e = 0; e < n; e++) {
      const u0 = n > 1 ? (e / (n - 1)) * 2 - 1 : 0,
        col = o.col ?? (e === 0 || rnd() < 0.45 ? Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 2)),
        cut = end * (1 - rnd() * (e ? 0.17 : 0.05)),
        turn = rnd() < 0.5 ? -1 : 1,
        away = sp(0.9),
        wide = (o.w ?? lerp(0.0078, 0.0056, L)) * (hi ? 1 : 1.5) * (0.85 + rnd() * 0.4),
        roll = u0 * -0.55 + sp(0.3),
        dph = sp(0.4),
        up = (1 - Math.abs(u0)) * (short ? 0.0014 : 0.0026) * L + sp(0.0014),
        base = P.length / 3;
      strips++;
      for (let i = 0; i <= SEG; i++) {
        const t = (i / SEG) * cut;
        curve.getPoint(t, pt);
        curve.getTangent(t, tan);
        out.subVectors(pt, C).normalize();
        side.crossVectors(tan, out);
        if (side.lengthSq() < 0.04) side.copy(last);
        side.normalize();
        last.copy(side);
        const wa = ss(t, 0.15, 0.65) * amp * (1 + 0.7 * t * t),
          a = ((t * total) / lam) * 2 * PI + ph + dph + away * t * t;
        pt.addScaledVector(side, Math.sin(a) * 0.0105 * wa + u0 * wide * 1.2 * (1 - 0.35 * t ** 1.6)).addScaledVector(
          out,
          Math.cos(a) * 0.0052 * wa * L + up,
        );
        {
          const z = ss(t / cut, 0.52, 1) ** 1.6 * flick;
          pt.addScaledVector(out, z * 0.0135).addScaledVector(side, z * kick * 0.018);
          pt.y += z * 0.0125;
        }
        /* the face stays free: nothing hangs in front of the eyes */ if (!o.curve && pt.z > 0.08 && t > 0.15) {
          const y = (pt.y - ey) * 100,
            free = (y < 1 ? lerp(8.0, 5.4, ss(y, -2, 1)) : lerp(5.4, 1.9, ss(y, 1, 8.4))) / 100,
            x = pt.x * s;
          pt.x =
            s *
            lerp(
              x,
              (x + free + Math.hypot(x - free, 0.005)) / 2,
              ss(t, 0.15, 0.4) * ss(pt.z, 0.08, 0.092) * (1 - ss(y, 8, 9.8)),
            );
        }
        // lie on the head: the deeper the layer, the closer
        out.subVectors(pt, C);
        let r = out.length();
        out.divideScalar(r);
        const far = R(out);
        if (far > 0.05) {
          const top = far + (short ? 0.006 : 0.031) * (0.8 + 0.2 * L);
          if (r > top) r = top + (r - top) * (o.curve ? 0.6 : lerp(0.35, 0.78, ss(t / cut, 0.6, 0.95)));
          r = Math.max(
            far + (short ? lerp(0.001, 0.0042, L) : lerp(0.0015, 0.007, L)) * ss(t, 0, o.rise ?? 0.12),
            far + (r - far) * lerp(short ? 0.34 : 0.46, 1, L),
          );
          pt.copy(out).multiplyScalar(r).add(C);
        }
        const ww =
          wide *
          lerp(o.root ?? 0.35, 1, ss(t, 0, 0.14)) *
          (0.8 + 0.45 * Math.sin(Math.min(1, t * 1.6) * PI * 0.5) - 0.5 * t * t);
        qv.copy(side)
          .multiplyScalar(Math.cos(roll))
          .addScaledVector(out, Math.sin(roll) * (0.4 + 0.6 * t));
        const c = tone * lerp(0.3, 1, ss(t, 0, 0.35)) * (1 - 0.16 * Math.abs(u0));
        for (const x of [-1, 1]) {
          v.copy(pt)
            .addScaledVector(qv, ww * x)
            .sub(C);
          const rr = v.length(),
            lim = R(v.divideScalar(rr)) + 0.0012;
          v.multiplyScalar(rr < lim && lim > 0.05 && t > 0.02 ? lim : rr).add(C);
          P.push(v.x, v.y, v.z);
          v.copy(side)
            .multiplyScalar((x * 0.34 + u0 * 0.38) * lerp(0.35, 1, ss(t, 0.05, 0.45)))
            .add(out)
            .normalize();
          N.push(v.x, v.y, v.z);
          U.push((col + 0.5 + x * turn * 0.47) / 6, 1 - (i / SEG) * 0.985);
          A.push(tan.x, tan.y, tan.z);
          K.push(c, c, c);
          B.push(t * t);
        }
        if (i < SEG) {
          const q = base + i * 2;
          I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        }
      }
    }
  };
  const at = (th, ph) => V(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)),
    many = (a, b) => (hi ? a : b);
  if (short)
    for (let i = 0, n = many(180, 84); i < n; i++) {
      const a = lerp(0.72, PI, ((i * 0.569840291 + 0.3) % 1) ** 1.15),
        low = a < 1.15 ? 1.76 : a < 1.9 ? 1.66 : lerp(1.75, 2.28, ss(a, 1.9, 2.5)),
        u = ((i * 0.754877666) % 1) ** 1.3;
      lock(at(lerp(1.56, low, u), i % 2 ? a : -a), clamp(lerp(1, 0.15, u) + sp(0.15), 0, 1), 2, {
        w: 0.0046,
        lam: 0.05,
        amp: 0.55,
        flick: 0.12,
        root: 0.6,
        len: lerp(1.04, 0.95, ss(a, 1.5, 2.1)),
      });
    }
  else {
    // the whole head, evenly, from the skin outwards
    for (let i = 0, n = many(202, 90); i < n; i++) {
      const u = (i * 0.754877666 + 0.3) % 1,
        ph = (((i * 0.569840291 + 0.7) % 1) * 2 - 1) * PI;
      lock(
        at(Math.max(0.05, line(Math.abs(ph)) * Math.sqrt(u) * 0.985), ph),
        clamp(lerp(1.05, 0.4, Math.sqrt(u) ** 1.6) + sp(0.24), 0, 1),
        3,
        {
          rise: lerp(0.1, 0.32, u),
          lam: lerp(0.11, 0.09, ss(Math.abs(ph), 1.6, 2.4)),
          amp: lerp(1, 1.3, ss(Math.abs(ph), 1.6, 2.4)),
        },
      );
    }
    // both sides of the part, from the forehead to the crown
    for (let i = 0, n = many(54, 24); i < n; i++) {
      const y = lerp(1.12, -0.5, (i + rnd() * 1.6 - 0.3) / n);
      lock(
        V((i % 2 ? 1 : -1) * (0.01 + rnd() * 0.08), Math.cos(y), Math.sin(y)).normalize(),
        i % 4 < 2 ? 0.85 + rnd() * 0.15 : 0.5 + rnd() * 0.3,
        3,
        { root: y > 0.95 ? 0.35 : 0.85, w: 0.0072 },
      );
    }
    // the curtain and its loose strands
    for (let i = 0, n = many(30, 14); i < n; i++)
      lock(at(lerp(1.15, 0.88, rnd()), (i % 2 ? 1 : -1) * (0.03 + rnd() * 0.5)), 0.5 + rnd() * 0.5, 3);
    for (const x of [-1.9, -1.1, -0.4, 0.4, 1.1, 1.9]) {
      const c = bow(CROWN.map((q, i) => q + (i % 3 ? (i % 3 === 1 ? -0.14 * x * x : 0) : x * (1 + i * 0.05))));
      lock(c.points[0].clone().sub(C).normalize(), 0.95, 2, { curve: c, end: 0.8 + rnd() * 0.2, root: 0.8, w: 0.0085 });
    }
    for (const s of [1, -1])
      for (const z of [-1.2, -0.45, 0.3, 1.05]) {
        const c = bow(BURN.map((q, i) => (i % 3 ? q + (i % 3 === 2 ? z * (1 - i * 0.03) : 0) : q * s)));
        lock(c.points[0].clone().sub(C).normalize(), 0.35, 2, {
          curve: c,
          w: 0.0042,
          amp: 0.5,
          end: 0.72 + rnd() * 0.28,
          flick: 0.15,
        });
      }
    for (const g of FRINGE) {
      const c = bow(g);
      lock(c.points[0].clone().sub(C).normalize(), 1, 2, {
        curve: c,
        w: 0.0046,
        amp: 0.35,
        end: 1,
        flick: 0,
        col: Math.floor(rnd() * 3),
      });
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, z] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['uv', U, 2],
    ['along', A, 3],
    ['color', K, 3],
    ['bend', B, 1],
  ])
    g.setAttribute(name, new THREE.Float32BufferAttribute(a, z));
  g.setIndex(I);
  g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({
    map: locks(),
    vertexColors: true,
    alphaTest: 0.42,
    side: 2,
    roughness: 0.62,
    color: new THREE.Color().setRGB(
      (f.hairR ?? 46) / 255,
      (f.hairG ?? 38) / 255,
      (f.hairB ?? 34) / 255,
      THREE.SRGBColorSpace,
    ),
  });
  m.color.multiplyScalar(4.2);
  m.name = 'hair';
  m.userData.strand = true;
  m.alphaToCoverage = hi;
  const o = new THREE.Mesh(g, m);
  o.name = 'hair';
  o.frustumCulled = false;
  o.userData.strips = strips;
  return o;
}
// Goes into the crew shader: the long soft shine of combed hair, the sun behind it, and the sway at the ends.
export const STRAND = {
  vs: (s) =>
    s
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 along;attribute float bend;uniform vec3 uSway;varying vec3 vAlong;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed+=uSway*bend;vAlong=normalMatrix*along;',
      ),
  fs: (s) =>
    s
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vAlong;vec2 shine(vec3 T,vec3 L,vec3 V,vec3 N){vec3 h=normalize(L+V);float a=dot(T,h),b=sqrt(max(0.,1.-a*a)),f=smoothstep(-.1,.5,dot(N,L));return vec2(pow(b,150.),pow(b,22.))*f;}',
      )
      // between the hairs the picture is empty (black): seen from far away that must not make the hairs darker
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb/=max(sampledDiffuseColor.a,.25);')
      // a ribbon catches the light like the whole head of hair does, whichever of its sides we see
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;',
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{vec3 T=normalize(vAlong+geometryNormal*(diffuseColor.g*2.2-.12)),kd=normalize((viewMatrix*vec4(uKey,0.)).xyz),wd=normalize((viewMatrix*vec4(uWin,0.)).xyz),Lm=uLamp*uAmb.g*uPow.y,Rd=uRed*uAmb.b*uPow.z,W=uDay*uAmb.r*uPow.x;vec2 a=shine(T,kd,geometryViewDir,geometryNormal),b=shine(T,wd,geometryViewDir,geometryNormal),c=shine(T,normalize(vec3(.45,.4,1.)),geometryViewDir,geometryNormal);
reflectedLight.directSpecular*=.12;reflectedLight.indirectSpecular*=.25;float q=.35+diffuseColor.g*9.;reflectedLight.directSpecular+=((Lm+Rd*.5)*(a.x*.13+a.y*.06)+W*(b.x*.07+b.y*.03)+(Lm*.75+W*.38+Rd*.3)*(c.x*.09+c.y*.085)*vec3(1.,.84,.7))*q;
#if NUM_DIR_LIGHTS>0
vec3 sd=directionalLights[0].direction;float t=pow(clamp(-dot(geometryViewDir,sd),0.,1.),4.)*pow(1.-abs(dot(geometryNormal,geometryViewDir)),2.5);reflectedLight.directDiffuse+=directionalLights[0].color*uSunK*min(1.,uAmb.r)*t*vec3(.02,.0105,.0058);
#endif
}`,
      ),
};
