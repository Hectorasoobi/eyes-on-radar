// The other ships: destroyers that screen the carrier and the enemy line in the fog. All of them are built here, nothing is downloaded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SEA, SKYLIB } from './outside.js';
const C = (h) => new THREE.Color(h),
  clamp = THREE.MathUtils.clamp,
  mix = THREE.MathUtils.lerp,
  NAVY = C(0x3b4a5f),
  HAZE = C(0x8f9aa1),
  DECK = C(0x434f5b),
  DARK = C(0x23282d),
  BOOT = C(0x14171a),
  WOOD = C(0x7d6a4d),
  RAFT = C(0x9c8f73),
  GLASS = C(0x0e141a),
  IJN = C(0x6a7176),
  IJD = C(0x3b3f43),
  LINO = C(0x6b4a3a);
// ---- a small building kit: every part goes into one list and carries its colour ----
export function kit() {
  const parts = [],
    lines = [],
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  const add = (g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    g = g.index ? g.toNonIndexed() : g;
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    const n = g.attributes.position.count,
      c = new Float32Array(n * 3),
      N = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      /* a little shade under things and on the sides, as if light came from the sky */ const k =
        0.82 + 0.18 * clamp(N.getY(i) * 0.7 + 0.5, 0, 1);
      c[i * 3] = col.r * k;
      c[i * 3 + 1] = col.g * k;
      c[i * 3 + 2] = col.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv|color)$/.test(k)) g.deleteAttribute(k);
    parts.push(g);
    return g;
  };
  const box = (w, h, d, x, y, z, col = HAZE, ry = 0, rx = 0) =>
      add(new THREE.BoxGeometry(w, h, d), col, x, y + h / 2, z, rx, ry),
    cyl = (r0, r1, h, x, y, z, col = HAZE, seg = 14) =>
      add(new THREE.CylinderGeometry(r1, r0, h, seg), col, x, y + h / 2, z),
    rod = (a, b, r, col = HAZE, seg = 6) => {
      const A = new THREE.Vector3(...a),
        B = new THREE.Vector3(...b),
        d = B.clone().sub(A),
        L = d.length(),
        g = new THREE.CylinderGeometry(r, r, L, seg);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      return add(g, col, ...A.add(B).multiplyScalar(0.5).toArray());
    };
  // a house with cut-off front corners, walls first, then a deck on top that sticks out a little
  const house = (w, h, d, x, y, z, col = HAZE, cut = 0, top = DECK) => {
    const s = new THREE.Shape(),
      a = w / 2,
      b = d / 2;
    s.moveTo(-a, -b);
    s.lineTo(a, -b);
    s.lineTo(a, b - cut);
    s.lineTo(a - cut, b);
    s.lineTo(-a + cut, b);
    s.lineTo(-a, b - cut);
    s.closePath();
    add(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), col, x, y, z);
    const t = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    add(t, top, x, y + h + 0.02, z);
  };
  const tub = (r, h, x, y, z, col = HAZE) => {
    add(new THREE.CylinderGeometry(r, r, h, 16, 1, true), col, x, y + h / 2, z);
    add(new THREE.CylinderGeometry(r - 0.06, r - 0.06, h, 16, 1, true).scale(-1, 1, 1), col, x, y + h / 2, z);
    cyl(r, r, 0.12, x, y - 0.06, z, DECK, 16);
  };
  const line = (...p) => {
    for (let i = 1; i < p.length; i++) lines.push(...p[i - 1], ...p[i]);
  };
  // hull: half beam at the deck and at the water, height of the deck, all along the ship (0 = bow, 1 = stern)
  const hull = ({ L, deck, water, high, rake, low, upper, split, n = 46, rows = 9, boot = 0.5 }) => {
    const P = [],
      K = [],
      I = [],
      z0 = -L / 2,
      D = -2.8,
      at = (t, y, s) => {
        const H = high(t),
          w = y <= 0 ? water(t) * (1 - 0.22 * (y / D) ** 2) : mix(water(t), deck(t), Math.pow(y / H, 1.25));
        return [s * w, y, z0 + L * t - rake * (y / H) * Math.max(0, 1 - t * 9) ** 2];
      };
    for (const s of [-1, 1]) {
      const base = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) ** 1.35;
        const H = high(t),
          ys = [D, -0.2, boot, boot + 0.02];
        for (let j = 1; j <= rows - 4; j++) ys.push(mix(boot, split, j / (rows - 4)));
        ys.push(split + 0.02, H);
        for (const y0 of ys) {
          const y = Math.min(y0, H);
          P.push(...at(t, y, s));
          const c = y0 <= boot ? BOOT : y0 <= split ? low : upper;
          K.push(c.r * 0.9, c.g * 0.9, c.b * 0.9);
        }
      }
      const R = rows + 2;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < R - 1; j++) {
          const a = base + i * R + j,
            b = a + R;
          s > 0 ? I.push(a, a + 1, b, b, a + 1, b + 1) : I.push(a, b, a + 1, b, b + 1, a + 1);
        }
    }
    {
      const base = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) ** 1.35;
        for (const s of [-1, 1]) {
          P.push(...at(t, high(t), s));
          K.push(DECK.r, DECK.g, DECK.b);
        }
      }
      for (let i = 0; i < n; i++) {
        const a = base + i * 2;
        I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const c = P.length / 3;
      for (const s of [-1, 1])
        for (const y of [D, high(1)]) {
          P.push(...at(1, y, s));
          K.push(low.r * 0.8, low.g * 0.8, low.b * 0.8);
        }
      I.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    const uv = [];
    for (let i = 0; i < P.length; i += 3) uv.push(P[i + 2] / 26, P[i + 1] / 9);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    parts.push(g.toNonIndexed());
    for (const s of [-1, 1])
      for (const h of [0.5, 1.0]) {
        const p = [];
        for (let i = 0; i <= 30; i++) {
          const t = 0.02 + 0.97 * (i / 30),
            a = at(t, high(t), s * 0.97);
          p.push([a[0], a[1] + h, a[2]]);
        }
        line(...p);
      }
    for (const s of [-1, 1])
      for (let i = 0; i <= 52; i++) {
        const t = 0.02 + 0.97 * (i / 52),
          a = at(t, high(t), s * 0.97);
        line(a, [a[0], a[1] + 1.0, a[2]]);
      }
    return at;
  };
  return {
    add,
    box,
    cyl,
    rod,
    house,
    tub,
    line,
    hull,
    parts,
    lines,
    done() {
      const g = mergeGeometries(
        parts.map((p) => {
          if (!p.attributes.uv)
            p.setAttribute(
              'uv',
              new THREE.Float32BufferAttribute(new Float32Array(p.attributes.position.count * 2), 2),
            );
          return p;
        }),
      );
      g.computeBoundingSphere();
      const l = new THREE.BufferGeometry();
      l.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
      return [g, l];
    },
  };
}
// ---- a 2100-ton destroyer in navy blue and haze grey ----
function destroyer(num = '572') {
  const k = kit(),
    { box, cyl, rod, house, tub, line, add } = k,
    L = 114.8,
    high = (t) => 3.05 + 3.7 * Math.max(0, 1 - t / 0.56) ** 1.7 + 0.25 * Math.max(0, (t - 0.8) / 0.2),
    at = k.hull({
      L,
      rake: 3.4,
      high,
      deck: (t) =>
        (t < 0.4
          ? 6.05 * (1 - (1 - t / 0.4) ** 2.2)
          : 6.05 - 1.5 * clamp((t - 0.62) / 0.38, 0, 1) ** 2 - 2.2 * clamp((t - 0.965) / 0.035, 0, 1) ** 2) + 0.05,
      water: (t) =>
        (t < 0.47
          ? 5.85 * (1 - (1 - t / 0.47) ** 1.75)
          : 5.85 - 2.0 * clamp((t - 0.6) / 0.4, 0, 1) ** 2 - 1.6 * clamp((t - 0.965) / 0.035, 0, 1) ** 2) + 0.03,
      low: NAVY,
      upper: HAZE,
      split: 3.0,
    }),
    Hz = (z) => high((z + L / 2) / L),
    S = [-1, 1];
  for (const s of S)
    for (let i = 0; i < 26; i++) {
      const z = -44 + i * 3.6;
      if (z > 44) break;
      const a = at((z + L / 2) / L, Math.min(Hz(z) - 1.1, 2.2 + (z < -20 ? 1.6 : 0)), s);
      cyl(0.17, 0.17, 0.05, 0, 0, 0, GLASS, 8)
        .rotateZ(Math.PI / 2)
        .translate(a[0] + s * 0.03, a[1], a[2]);
    } // portholes
  // anchors, chain, breakwater, hatches
  for (const s of S) {
    const a = at(0.055, 5.0, s);
    box(0.35, 1.5, 0.9, a[0] + s * 0.12, a[1] - 0.8, a[2], DARK);
    rod([s * 0.75, Hz(-50) + 0.12, -50], [s * 0.6, Hz(-45) + 0.12, -45], 0.1, DARK);
    box(2.6, 0.75, 0.1, s * 1.35, Hz(-44.4), -44.4, HAZE, s * 0.35);
  }
  cyl(0.5, 0.45, 0.9, 0.75, Hz(-46), -46, DARK);
  cyl(0.5, 0.45, 0.9, -0.75, Hz(-46), -46, DARK);
  rod([0, Hz(-56.5), -56.6], [0, Hz(-56.5) + 3.4, -58.2], 0.05);
  // forward house and bridge
  const y0 = Hz(-22) - 0.5;
  house(8.0, 2.7, 19, 0, y0, -25.5, HAZE, 0);
  house(7.0, 2.5, 11, 0, y0 + 2.7, -21.5, HAZE, 0);
  house(6.6, 2.45, 7.6, 0, y0 + 5.2, -21.8, HAZE, 0);
  for (const s of S) {
    box(2.0, 0.12, 3.4, s * 4.1, y0 + 5.2, -22.2, DECK);
    box(0.08, 1.0, 3.4, s * 5.05, y0 + 5.3, -22.2);
    box(2.0, 1.0, 0.08, s * 4.1, y0 + 5.3, -23.9);
  }
  box(6.64, 0.62, 7.64, 0, y0 + 6.55, -21.8, GLASS);
  for (let i = -3; i <= 3; i++) box(0.16, 0.66, 0.06, i * 0.95, y0 + 6.53, -25.65);
  for (const s of S) for (let i = 0; i < 5; i++) box(0.06, 0.66, 0.16, s * 3.34, y0 + 6.53, -25 + i * 1.6);
  house(5.6, 1.1, 6.2, 0, y0 + 7.67, -21.6, HAZE, 0);
  box(5.7, 0.95, 0.08, 0, y0 + 8.7, -24.7);
  for (const s of S) box(0.08, 0.95, 5, s * 2.8, y0 + 8.7, -22.2);
  // director with its rangefinder ears and radar on top
  cyl(1.3, 1.2, 2.2, 0, y0 + 8.7, -19.6);
  box(3.1, 1.9, 3.5, 0, y0 + 10.9, -19.6);
  cyl(0.32, 0.32, 5.2, 0, 0, 0)
    .rotateZ(Math.PI / 2)
    .translate(2.6, y0 + 12.1, -19.6 + 0);
  box(2.6, 1.3, 0.14, 0, y0 + 12.9, -20.2, HAZE, 0, -0.25);
  // mast with yards, a mattress radar and signal halyards
  const my = y0 + 5.2,
    mt = my + 23;
  rod([0, my, -15.6], [0, mt, -15], 0.2);
  rod([-1.6, my, -13.2], [0, mt - 9, -15.2], 0.13);
  rod([1.6, my, -13.2], [0, mt - 9, -15.2], 0.13);
  rod([-4.4, mt - 7, -15.2], [4.4, mt - 7, -15.2], 0.1);
  rod([-2.4, mt - 3.6, -15.1], [2.4, mt - 3.6, -15.1], 0.07);
  box(0.9, 0.12, 0.9, 0, mt - 8.8, -15.2, DARK);
  for (let i = -4; i <= 4; i++) {
    rod([i * 0.55, mt - 1.7, -15.6], [i * 0.55, mt + 0.6, -15.6], 0.035, DARK, 4);
  }
  for (let j = 0; j < 4; j++) rod([-2.2, mt - 1.6 + j * 0.7, -15.6], [2.2, mt - 1.6 + j * 0.7, -15.6], 0.035, DARK, 4);
  cyl(0.7, 0.7, 0.16, 0, mt + 0.8, -15, DARK);
  for (const s of S)
    for (const w of [2.6, 3.6, 4.3]) line([s * w, mt - 7, -15.2], [s * (w * 0.4 + 2.2), y0 + 5.4, -16.5]);
  line([0, mt, -15], [0, 17, 3], [0, 9, 40], [0, 4.4, 56]);
  line([0, mt, -15], [0, Hz(-56) + 3.2, -58]);
  {
    const c = [0xb2262b, 0xe8e4d8, 0x2b4a8a, 0xd9b53a, 0xe8e4d8];
    for (let i = 0; i < 5; i++) box(0.04, 0.75, 1.0, 3.2, mt - 8.6 - i * 1.15, -15.4 - i * 0.1, C(c[i]));
  }
  // midships: funnels, torpedo tubes, boats, rafts, light guns
  const d1 = Hz(0);
  house(5.2, 2.5, 31, 0, d1, 0.5, HAZE, 0);
  for (const [z, h] of [
    [-10.6, 8.2],
    [4.2, 7.6],
  ]) {
    add(new THREE.CylinderGeometry(1.28, 1.42, h, 22).scale(1, 1, 1.75), HAZE, 0, d1 + 2.5 + h / 2, z, 0.045);
    add(
      new THREE.CylinderGeometry(1.36, 1.36, 0.9, 22).scale(1, 1, 1.75),
      DARK,
      0,
      d1 + 2.5 + h - 0.35,
      z + 0.18,
      0.045,
    );
    add(
      new THREE.CylinderGeometry(1.15, 1.15, 0.06, 22).scale(1, 1, 1.75),
      C(0x050505),
      0,
      d1 + 2.55 + h,
      z + 0.2,
      0.045,
    );
    rod([0, d1 + 2.5, z - 2.7], [0, d1 + 2.6 + h, z - 2.45], 0.12);
    rod([-0.35, d1 + 2.5, z + 2.8], [-0.35, d1 + 1.6 + h, z + 2.7], 0.09);
    for (const s of S) {
      box(0.4, 1.9, 2.6, s * 1.75, d1 + 4.4, z, RAFT, 0, 0);
      tub(1.5, 1.1, s * 3.6, d1 + 2.5, z + (z < 0 ? 5.4 : -5.8));
      cyl(0.12, 0.09, 1.1, s * 3.6, d1 + 2.5, z + (z < 0 ? 5.4 : -5.8), DARK);
      rod([s * 3.6, d1 + 3.7, z + (z < 0 ? 5.4 : -5.8)], [s * 5.1, d1 + 4.6, z + (z < 0 ? 5.2 : -6)], 0.05, DARK);
    }
  }
  for (const [z, a] of [
    [-3.4, 0.0],
    [11.4, 0.0],
  ]) {
    cyl(1.5, 1.5, 0.5, 0, d1 + 2.5, z, DARK);
    for (let i = -2; i <= 2; i++) rod([i * 0.72, d1 + 3.5, z - 3.9], [i * 0.72, d1 + 3.5, z + 3.9], 0.31, HAZE, 10);
    box(3.9, 0.5, 1.5, 0, d1 + 3.55, z + 0.6, HAZE);
  }
  add(new THREE.SphereGeometry(1, 12, 8).scale(1.0, 0.75, 3.9), HAZE, 4.7, d1 + 3.0, -12.4);
  add(new THREE.SphereGeometry(1, 12, 8).scale(1.0, 0.75, 3.6), HAZE, -4.7, d1 + 3.0, -12.4);
  for (const s of S)
    for (const z of [-14.8, -10]) {
      rod([s * 3.9, d1, z], [s * 4.3, d1 + 4.4, z], 0.09);
      rod([s * 4.3, d1 + 4.4, z], [s * 5.3, d1 + 4.6, z], 0.08);
    }
  // after house with a second mast, twin guns in tubs, racks of depth charges on the stern
  house(5.6, 2.5, 22, 0, d1, 27.5, HAZE, 0);
  house(3.6, 1.9, 6, 0, d1 + 2.5, 24, HAZE, 0);
  rod([0, d1 + 4.4, 22.6], [0, d1 + 12.5, 22.9], 0.11);
  rod([-1.6, d1 + 10.4, 22.8], [1.6, d1 + 10.4, 22.8], 0.05);
  for (const [x, y, z] of [
    [0, d1 + 4.4, 25.4],
    [-3.4, d1 + 2.5, 19.2],
    [3.4, d1 + 2.5, 19.2],
  ]) {
    tub(1.9, 1.15, x, y, z);
    cyl(0.5, 0.4, 1.1, x, y, z, DARK);
    for (const s of S) rod([x + s * 0.16, y + 1.45, z], [x + s * 0.16, y + 2.3, z + 2.5], 0.07, DARK);
  }
  for (const s of S) {
    for (let i = 0; i < 7; i++)
      cyl(0.3, 0.3, 0.75, 0, 0, 0, DARK, 10)
        .rotateZ(Math.PI / 2)
        .translate(s * 2.4 + 0.37, Hz(51) + 0.55, 48.5 + i * 0.8);
    box(1.1, 0.12, 6.4, s * 2.4, Hz(51) + 0.05, 51, DARK);
  }
  rod([0, Hz(56), 56.6], [0, Hz(56) + 3.6, 57.6], 0.05);
  for (const s of S)
    for (let i = 0; i < 5; i++)
      box(
        0.05,
        1.8,
        0.75,
        s * (i < 2 ? 4.02 : 2.82),
        i < 2 ? y0 + 0.15 : d1 + 0.12,
        [-30, -20, -6, 22, 34][i],
        C(0x59646c),
      );
  for (let i = 0; i < 16; i++) {
    const x = (i % 2 ? 1 : -1) * (3.4 + (i % 3) * 0.5),
      z = -8 + i * 3.1;
    if (Math.abs(x) < 4.5) cyl(0.22, 0.32, 0.9, x, d1, z, HAZE, 8);
  }
  const [g, l] = k.done(),
    guns = [
      [-41, Hz(-41), 0],
      [-33.2, y0 + 2.7, 0],
      [16.6, d1 + 2.5, Math.PI],
      [33.6, d1 + 2.5, Math.PI],
      [42.4, Hz(42.4), Math.PI],
    ];
  return {
    g,
    l,
    guns,
    L: L / 2,
    num,
    bow: at,
    aa: [
      [0, d1 + 6, 25.4],
      [-3.4, d1 + 4, 19.2],
      [3.4, d1 + 4, 19.2],
      [3.6, d1 + 4, -5.2],
      [-3.6, d1 + 4, -5.2],
    ],
    tops: [
      [0, d1 + 11, -10.4],
      [0, d1 + 10.4, 4.4],
    ],
  };
}
const turret5 = () => {
  const k = kit(),
    s = new THREE.Shape();
  s.moveTo(-1.35, -2.1);
  s.lineTo(1.35, -2.1);
  s.lineTo(1.35, 1.0);
  s.lineTo(0.8, 1.6);
  s.lineTo(-0.8, 1.6);
  s.lineTo(-1.35, 1.0);
  s.closePath();
  k.add(
    new THREE.ExtrudeGeometry(s, {
      depth: 2.2,
      bevelEnabled: true,
      bevelSize: 0.16,
      bevelThickness: 0.16,
      bevelSegments: 2,
    }).rotateX(-Math.PI / 2),
    HAZE,
    0,
    0.5,
    0,
  );
  k.cyl(1.7, 1.7, 0.4, 0, 0, 0, DARK, 18);
  k.rod([0, 1.75, -1.4], [0, 2.45, -6.9], 0.13, HAZE, 10);
  k.rod([0, 1.75, -1.4], [0, 1.95, -2.9], 0.22, HAZE, 10);
  return k.done()[0];
};
// ---- silhouettes for the fog: a cruiser with a stacked bridge and raked funnels, and a battleship ----
function enemy(big) {
  const k = kit(),
    { box, cyl, rod, house, line, add } = k,
    L = big ? 214 : 186,
    B = big ? 15 : 9.4,
    F = big ? 7.2 : 5.6,
    high = (t) => F + (big ? 3.4 : 3.6) * Math.max(0, 1 - t / 0.42) ** 1.8;
  k.hull({
    L,
    rake: big ? 7 : 9,
    high,
    deck: (t) => B * (t < 0.38 ? 1 - (1 - t / 0.38) ** 2 : 1 - 0.45 * clamp((t - 0.66) / 0.34, 0, 1) ** 2) + 0.05,
    water: (t) =>
      B * 0.96 * (t < 0.46 ? 1 - (1 - t / 0.46) ** 1.7 : 1 - 0.55 * clamp((t - 0.62) / 0.38, 0, 1) ** 2) + 0.03,
    low: IJN,
    upper: IJN,
    split: 3,
    boot: 0.7,
  });
  const Hz = (z) => high((z + L / 2) / L),
    sc = big ? 1.55 : 1,
    T = big
      ? [
          [-66, 0],
          [-50, 4.4],
          [48, 4.2],
          [66, 0],
        ]
      : [
          [-62, 0],
          [-51, 2.8],
          [-40, 0],
          [50, 2.6],
          [62, 0],
        ];
  for (const [z, up] of T) {
    const f = z < 0 ? -1 : 1,
      y = Hz(z) + up;
    if (up) cyl(3.6 * sc, 3.5 * sc, up, 0, Hz(z), z, IJN, 20);
    box(6.2 * sc, 2.3 * sc, 8 * sc, 0, y, z - f * 0.8, IJN);
    add(new THREE.CylinderGeometry(2.6 * sc, 3.1 * sc, 2.3 * sc, 14), IJN, 0, y + 1.15 * sc, z + f * 2.4 * sc);
    for (const s of [-1, 1])
      rod(
        [s * 1.15 * sc, y + 1.35 * sc, z + f * 3.5 * sc],
        [s * 1.15 * sc, y + 2.0 * sc, z + f * 13 * sc],
        0.3 * sc,
        IJD,
        8,
      );
  }
  const y = Hz(-24);
  house(B * 1.35, 3.2, 74, 0, y - 0.6, 2, IJN, 0, LINO);
  const top = big ? 7 : 5,
    S = [-1, 1];
  for (let i = 0; i < top; i++) {
    const w = (big ? 11 : 9) - i * (big ? 0.75 : 0.95),
      h = big ? 4.0 : 3.1,
      yy = y + 2.6 + i * h;
    house(w, h * 0.78, w * 1.05, 0, yy, -26 + i * 0.7, IJN, 0);
    box(w + 1.7, 0.22, w * 1.05 + 1.6, 0, yy + h * 0.78, -26 + i * 0.7, IJD);
    box(w + 0.06, h * 0.26, w * 1.05 + 0.06, 0, yy + h * 0.42, -26 + i * 0.7, GLASS);
  }
  const yt = y + 2.6 + top * (big ? 4 : 3.1);
  cyl(0.5, 0.4, 6.5, 0, yt, -22, IJD);
  rod([-5.4, yt + 0.6, -24], [5.4, yt + 0.6, -24], 0.42, IJN, 8);
  rod([-4, y, -12], [0, yt + 7, -18], 0.35, IJD);
  rod([4, y, -12], [0, yt + 7, -18], 0.35, IJD);
  rod([-6, yt + 3.6, -19], [6, yt + 3.6, -19], 0.14, IJD);
  for (const [z, r, h] of big
    ? [
        [0, 4.2, 13],
        [15, 3.6, 12],
      ]
    : [
        [-4, 3.4, 13],
        [10, 2.5, 11.5],
      ]) {
    add(new THREE.CylinderGeometry(r * 0.82, r, h, 20).scale(0.8, 1, 1.25), IJN, 0, y + 2.4 + h / 2, z + 1.4, 0.22);
    add(
      new THREE.CylinderGeometry(r * 0.86, r * 0.86, 1.4, 20).scale(0.8, 1, 1.25),
      IJD,
      0,
      y + 1.9 + h,
      z + 2.75,
      0.22,
    );
  }
  house(8 * sc, 4, 12, 0, y + 2.4, 28, IJN, 0);
  house(5.6 * sc, 3.4, 7, 0, y + 6.4, 28, IJN, 0);
  rod([0, y + 9, 24], [0, y + 30, 26], 0.32, IJD);
  rod([-3, y + 3, 32], [0, y + 22, 26], 0.22, IJD);
  rod([3, y + 3, 32], [0, y + 22, 26], 0.22, IJD);
  rod([-5, y + 20, 26], [5, y + 20, 26], 0.12, IJD);
  line([0, yt + 7, -18], [0, y + 30, 26], [0, Hz(80) + 4, L / 2 - 4]);
  for (const s of S)
    for (let i = 0; i < 6; i++) {
      box(2.2, 1.8, 2.6, s * (B * 0.8), y + 0.4, -14 + i * 7.4, IJN);
      rod([s * B * 0.86, y + 1.6, -14 + i * 7.4], [s * (B + 1.6), y + 3.0, -15 + i * 7.4], 0.12, IJD);
    }
  const [g, l] = k.done();
  return { g, l, L: L / 2, guns: T.map(([z, up]) => [0, Hz(z) + up + 2 * sc, z + (z < 0 ? -13 : 13) * sc]) };
}
const plates = () => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, 1024, 256);
  for (let r = 0; r < 6; r++)
    for (let i = 0; i < 9; i++) {
      const v = 214 + Math.random() * 32;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(i * 114 + (r % 2) * 57 - 57, r * 43, 113, 42);
      g.strokeStyle = 'rgba(30,36,42,.34)';
      g.strokeRect(i * 114 + (r % 2) * 57 - 57, r * 43, 114, 43);
    }
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 1024,
      y = Math.random() * 200,
      h = 20 + Math.random() * 90,
      q = g.createLinearGradient(0, y, 0, y + h);
    q.addColorStop(0, `rgba(${Math.random() < 0.6 ? '128,70,36' : '54,58,60'},${0.1 + Math.random() * 0.24})`);
    q.addColorStop(1, 'rgba(110,70,44,0)');
    g.fillStyle = q;
    g.fillRect(x, y, 1.5 + Math.random() * 5, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
// The white water a fast ship pushes up at her stem and throws aside, fading into the same haze as everything else.
function bowWave(model, U, rot, skyU) {
  const P = [],
    T = [],
    I = [],
    N = 22,
    long = Math.min(70, model.L * 0.62),
    top = model.L > 80 ? 5.2 : 3.4,
    beam = model.L > 100 ? 15 : model.L > 80 ? 9.4 : 5.6;
  for (const side of [-1, 1])
    for (let i = 0; i <= N; i++) {
      const k = i / N,
        z = -model.L + 1.5 + long * k,
        hull = beam * (1 - (1 - Math.min(1, k * 1.15)) ** 1.9),
        base = P.length / 3; // k runs from the stem aft
      const crest = top * (0.35 + 0.65 * Math.sin(Math.min(1, k * 3.2) * Math.PI * 0.5)) * Math.exp(-k * 2.1),
        out = 1.2 + 11 * k;
      P.push(
        side * (hull * 0.96),
        crest,
        z,
        side * (hull + out * 0.45),
        crest * 0.72 + 0.3,
        z + 1.5,
        side * (hull + out),
        -0.4,
        z + 4,
      );
      T.push(k, 0, k, 0.5, k, 1);
      if (i < N)
        for (const j of [0, 1]) I.push(base + j, base + j + 1, base + j + 3, base + j + 1, base + j + 4, base + j + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  g.setIndex(I);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        fS: U.sky,
        fF: U.fog,
        fD: U.sun,
        fT: U.time,
        fM: U.murk,
        fN: U.near,
        fR: rot,
        ...skyU,
        power: { value: 1 },
        off: { value: Math.random() * 9 },
      },
      vertexShader:
        'uniform mat3 fR;uniform float power;varying vec2 u;varying vec3 vSea;void main(){u=uv;vec3 p=position;p.y*=.35+.65*power;vec4 e=modelViewMatrix*vec4(p,1.);vSea=fR*(inverse(viewMatrix)*vec4(e.xyz,0.)).xyz;gl_Position=projectionMatrix*e;}',
      fragmentShader: `uniform sampler2D fS;uniform vec3 fF,fD;uniform float fT,fM,fN,power,off;varying vec2 u;varying vec3 vSea;${SKYLIB}
      void main(){float x=u.x*9.-fT*1.7+off,n=sn2(vec2(x,u.y*3.))*.5+sn2(vec2(x*2.7,u.y*8.-fT*.8))*.32+sn2(vec2(x*6.,u.y*19.))*.18;
        float a=smoothstep(.30,.62,n+.42*(1.-u.x)-.30*u.y)*smoothstep(1.,.35,u.x)*smoothstep(1.,.75,u.y)*(.35+.65*power);
        float D=length(vSea);vec3 d=vSea/D;d.y=max(d.y,.012);vec3 c=vec3(.80,.84,.86)*(.7+.45*n)*(1.-.58*gloom+flash);
        gl_FragColor=vec4(mix(c,skyColor(fS,normalize(d),fF,fD,fT,fM),1.-exp(-pow(D*fN,1.35))),a*.95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  m.renderOrder = 2;
  return m;
}
export function makeFleet(sea) {
  const U = sea.u,
    rot = { value: new THREE.Matrix3() },
    group = new THREE.Group();
  sea.group.add(group);
  // Everything out there fades into exactly the haze the sea fades into.
  const hazy = (m) => {
    m.fog = false;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        fS: U.sky,
        fF: U.fog,
        fD: U.sun,
        fT: U.time,
        fM: U.murk,
        fN: U.near,
        fR: rot,
        ...sea.skyU,
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSea;uniform mat3 fR;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvSea=fR*(inverse(viewMatrix)*vec4(mvPosition.xyz,0.)).xyz;',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vSea;uniform sampler2D fS;uniform vec3 fF,fD;uniform float fT,fM,fN;${SKYLIB}`,
        )
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\n{float D=length(vSea);vec3 n=vSea/D;n.y=max(n.y,.012);gl_FragColor.rgb=mix(gl_FragColor.rgb,skyColor(fS,normalize(n),fF,fD,fT,fM),1.-exp(-pow(D*fN,1.35)));}',
        );
    };
    m.customProgramCacheKey = () => 'hazy';
    return m;
  };
  const paint = hazy(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: plates(),
        roughness: 0.62,
        metalness: 0.05,
        envMap: sea.env,
        envMapIntensity: 1.0,
        side: THREE.DoubleSide,
      }),
    ),
    wire = hazy(new THREE.LineBasicMaterial({ color: 0x20262b, transparent: true, opacity: 0.36 })),
    dd = destroyer(),
    tg = turret5(),
    ca = enemy(false),
    bb = enemy(true);
  const numbers = (n) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const g = c.getContext('2d');
      g.font = 'bold 118px Arial';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(12,14,18,.9)';
      g.fillText(n, 134, 110);
      g.fillStyle = '#e9ebe6';
      g.fillText(n, 128, 106);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return hazy(
        new THREE.MeshStandardMaterial({
          map: t,
          transparent: true,
          depthWrite: false,
          roughness: 0.7,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          side: 2,
        }),
      );
    },
    flag = (() => {
      const c = document.createElement('canvas');
      c.width = 190;
      c.height = 100;
      const g = c.getContext('2d');
      for (let i = 0; i < 13; i++) {
        g.fillStyle = i % 2 ? '#e9e5da' : '#a5272f';
        g.fillRect(0, (i * 100) / 13, 190, 8);
      }
      g.fillStyle = '#25345c';
      g.fillRect(0, 0, 76, 54);
      g.fillStyle = '#e9e5da';
      for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) g.fillRect(4 + x * 9, 4 + y * 8.4, 3, 3);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      const m = hazy(new THREE.MeshStandardMaterial({ map: t, side: 2, roughness: 0.9 }));
      return m;
    })(),
    cloth = new THREE.PlaneGeometry(3.4, 1.8, 14, 1).rotateY(Math.PI / 2).translate(0, 0, 1.7);
  const ship = (o, x, z, yaw = 0) => {
    const g = new THREE.Group();
    g.position.set(x, SEA, z);
    g.rotation.order = 'YXZ';
    g.rotation.y = yaw;
    const m = new THREE.Mesh(o.g, paint);
    g.add(m, new THREE.LineSegments(o.l, wire));
    group.add(g);
    return Object.assign(g, { L: o.L, home: new THREE.Vector3(x, SEA, z), ph: Math.random() * 9, model: o });
  };
  // x: starboard, z: astern. Far enough to look right, near enough to see the paint.
  const names = ['572', '441', '519', '608'],
    escorts = [
      [205, -205],
      [262, 92],
      [-226, -150],
      [-300, 150],
    ].map(([x, z], i) => {
      const s = ship(dd, x, z);
      s.turrets = new THREE.InstancedMesh(tg, paint, dd.guns.length);
      s.turrets.frustumCulled = false;
      s.add(s.turrets);
      s.aim = dd.guns.map((q) => [q[2], 0]);
      const nm = numbers(names[i]),
        pg = new THREE.PlaneGeometry(7, 3.5, 8, 1);
      for (const sd of [-1, 1]) {
        const g = pg.clone(),
          P = g.attributes.position;
        for (let j = 0; j < P.count; j++) {
          const zz = -45 - sd * P.getX(j) * -1 * -1,
            y = 4.4 + P.getY(j) * 0.8,
            a = dd.bow((zz + 57.4) / 114.8, Math.min(y, 5.8), sd);
          P.setXYZ(j, a[0] + sd * 0.05, y, a[2]);
        }
        g.computeVertexNormals();
        s.add(new THREE.Mesh(g, nm));
      }
      s.flag = new THREE.Mesh(cloth, flag);
      s.flag.position.set(0, 14.2, 23);
      s.add(s.flag);
      s.name = 'escort' + i;
      return s;
    });
  const foes = [
      [bb, 0],
      [ca, 1],
      [ca, 2],
      [dd, 3],
      [ca, 4],
      [dd, 5],
      [bb, 6],
      [dd, 7],
      [ca, 8],
      [dd, 9],
    ].map(([o]) => {
      const s = ship(o, 0, -3000);
      s.visible = false;
      if (o === dd) {
        s.turrets = new THREE.InstancedMesh(tg, paint, dd.guns.length);
        s.turrets.frustumCulled = false;
        s.add(s.turrets);
        s.aim = dd.guns.map((q) => [q[2], 0]);
      }
      return s;
    }),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    one = new THREE.Vector3(1, 1, 1),
    P = new THREE.Vector3();
  const setTurrets = (s) => {
    s.model.guns.forEach(([z, y], i) => {
      M.compose(P.set(0, y, z), Q.setFromEuler(E.set(0, s.aim[i][0], 0)), one);
      s.turrets.setMatrixAt(i, M);
    });
    s.turrets.instanceMatrix.needsUpdate = true;
  };
  for (const s of [...escorts, ...foes]) if (s.turrets) setTurrets(s);
  // In good weather they keep their distance; when the fog comes they close up around the carrier. The port beam stays free: that is where the torpedoes run.
  const FORM = {
    day: [
      [205, -205],
      [262, 92],
      [-226, -150],
      [-300, 150],
    ],
    fight: [
      [150, -175],
      [185, 95],
      [-104, 118],
      [-205, 205],
    ],
  };
  for (const s of foes) {
    s.foam = bowWave(s.model, U, rot, sea.skyU);
    s.add(s.foam);
  }
  // The lifeboats of the Resolute, full of men, on the way to the destroyers.
  const boatG = (() => {
    const P = [],
      C = [],
      N = 9,
      put = (a, b, c, col) => {
        for (const v of [a, b, c]) {
          P.push(...v);
          C.push(...col);
        }
      },
      quad = (a, b, c, d, col) => {
        put(a, b, c, col);
        put(a, c, d, col);
      },
      W = (t) => 1.25 * Math.max(0.04, 1 - Math.abs(2 * t - 1) ** 2.6),
      hull = [0.3, 0.33, 0.35],
      rim = [0.55, 0.56, 0.55],
      floor = [0.2, 0.17, 0.13];
    for (let i = 0; i < N; i++) {
      const a = i / N,
        b = (i + 1) / N,
        za = (a - 0.5) * 8,
        zb = (b - 0.5) * 8,
        ya = 0.75 + 0.35 * Math.abs(2 * a - 1) ** 2,
        yb = 0.75 + 0.35 * Math.abs(2 * b - 1) ** 2;
      for (const s of [-1, 1]) {
        quad([s * W(a), ya, za], [s * W(b), yb, zb], [s * W(b) * 0.55, -0.3, zb], [s * W(a) * 0.55, -0.3, za], hull);
        quad([s * W(a), ya, za], [s * W(b), yb, zb], [s * W(b) * 0.88, yb, zb], [s * W(a) * 0.88, ya, za], rim);
      }
      quad([-W(a) * 0.8, 0.25, za], [W(a) * 0.8, 0.25, za], [W(b) * 0.8, 0.25, zb], [-W(b) * 0.8, 0.25, zb], floor);
    }
    const man = (x, z, col) => {
      for (const [k, [dx, dz]] of [
        [0, [0.24, 0]],
        [1, [0, 0.2]],
      ]) {
        quad(
          [x - dx, 0.4, z - dz],
          [x + dx, 0.4, z + dz],
          [x + dx * 0.8, 1.15, z + dz * 0.8],
          [x - dx * 0.8, 1.15, z - dz * 0.8],
          col,
        );
        quad(
          [x - dx * 0.5, 1.15, z - dz * 0.5],
          [x + dx * 0.5, 1.15, z + dz * 0.5],
          [x + dx * 0.5, 1.45, z + dz * 0.5],
          [x - dx * 0.5, 1.45, z - dz * 0.5],
          k ? [0.62, 0.45, 0.35] : [0.6, 0.62, 0.63],
        );
      }
    };
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) man(s * 0.52, -2.7 + i * 1.05 + s * 0.15, i % 3 ? [0.62, 0.2, 0.06] : [0.3, 0.36, 0.44]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  })();
  const rafts = new THREE.InstancedMesh(
      boatG,
      hazy(
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMap: sea.env, side: THREE.DoubleSide }),
      ),
      14,
    ),
    spots = [];
  rafts.frustumCulled = false;
  rafts.visible = false;
  group.add(rafts);
  const row = (t) => {
    spots.forEach((s, i) => {
      M.compose(
        P.set(s[0], SEA + 0.1 + 0.22 * Math.sin(t * 0.9 + i * 2), s[1]),
        Q.setFromEuler(E.set(0.05 * Math.sin(t * 1.1 + i), s[2], 0.06 * Math.sin(t * 0.8 + i * 3))),
        one,
      );
      rafts.setMatrixAt(i, M);
    });
    rafts.instanceMatrix.needsUpdate = true;
  };
  return {
    rafts,
    boats(p) {
      rafts.visible = !!p;
      if (!p) return;
      spots.length = 0;
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          d = 70 + i * 13;
        spots.push([p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, a]);
      }
    },
    form(n) {
      escorts.forEach((s, i) => {
        [s.home.x, s.home.z] = FORM[n][i];
        s.sunk = false;
        s.lean = 0;
        s.visible = true;
        s.position.set(s.home.x, SEA, s.home.z);
        s.gun = null;
      });
    },
    group,
    escorts,
    foes,
    dd,
    ca,
    bb,
    hazy,
    paint,
    setTurrets,
    moving: 1,
    update(t, dt) {
      if (rafts.visible) row(t);
      rot.value.setFromMatrix4(sea.group.matrixWorld).transpose();
      for (const s of [...escorts, ...foes])
        if (s.visible) {
          const k = s.ph,
            big = s.L > 80 ? 0.4 : 1;
          s.position.y = SEA + 0.35 * big * Math.sin(t * 0.62 + k);
          s.rotation.x = 0.011 * big * Math.sin(t * 0.7 + k * 2);
          s.rotation.z = (s.lean ?? 0) + 0.026 * big * Math.sin(t * 0.52 + k * 3);
        }
      escorts.forEach((s, i) => {
        if (!s.sunk) {
          s.position.x = s.home.x + 5 * Math.sin(t * 0.021 + s.ph);
          s.position.z = s.home.z + 9 * Math.sin(t * 0.027 + s.ph * 2);
        }
        s.flag.rotation.y = 0.22 * Math.sin(t * 3.1 + s.ph);
        s.flag.scale.x = 1;
        U.esc.value[i].set(
          s.position.x,
          s.position.z,
          57,
          group.visible && s.visible && !sea.big?.visible ? Math.min(1, 0.25 + sea.mood.speed / 10) : 0,
        );
      });
    },
  };
}
