// The whaleboats of the Resolute, full of the men who got off her. The men are real crew members, read off in their poses
// (tools/build-boatmen.mjs); the boats are built here: planks one over the other, benches, oars and her name on the bow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spawn } from '../core/loader.js';
import { canvas } from './sets.js';
import { floats } from './planes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const L = 4.1; // half her length; z points to the bow, y = 0 is the water
const sheer = (u) => 0.64 + 0.44 * Math.abs(u) ** 2.2,
  keel = (u) => -0.34 + 0.5 * Math.abs(u) ** 5,
  beam = (u) => 1.16 * Math.max(0, 1 - Math.abs(u) ** 2.5) ** 0.75;
// A point of the side: u from stern (-1) to bow (1), s from the rim (0) down to the keel (1).
const skin = (u, s, side, out = 0) =>
  V(
    side * (beam(u) * Math.max(0, 1 - s ** 2.6) ** 0.62 + out),
    sheer(u) + (keel(u) - sheer(u)) * s,
    u * L - Math.sign(u) * Math.abs(u) ** 6 * s * 0.5,
  );
const GREY = [0.27, 0.3, 0.315],
  DARK = [0.05, 0.045, 0.042],
  WOOD = [0.21, 0.145, 0.085],
  RIM = [0.3, 0.2, 0.11],
  WET = [0.1, 0.075, 0.05];

function strip(rows, colour, turn) {
  // rows: lists of points of equal length; the surface between them
  const P = [],
    C = [],
    I = [],
    n = rows[0].length;
  rows.forEach((r, j) =>
    r.forEach((p, i) => {
      P.push(p.x, p.y, p.z);
      C.push(...(typeof colour === 'function' ? colour(p, j) : colour));
      if (j && i) {
        const a = (j - 1) * n + i - 1,
          b = a + 1,
          c = a + n,
          d = c + 1;
        I.push(...(turn ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    }),
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const tint = (g, c) => {
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
};
const box = (w, h, d, x, y, z, c, turn) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (turn) g.rotateX(turn);
  return tint(g.translate(x, y, z), c);
};
function hull(fine) {
  const N = fine ? 26 : 9,
    K = fine ? 7 : 2,
    U = Array.from({ length: N + 1 }, (_, i) => -1 + (2 * i) / N),
    l = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < K; k++) {
      const a = k / K,
        b = (k + 1) / K;
      l.push(
        strip(
          [U.map((u) => skin(u, a, side)), U.map((u) => skin(u, b, side, k < K - 1 ? 0.016 : 0))],
          (p) => (p.y < 0.1 ? DARK : k === 0 ? [0.13, 0.15, 0.165] : GREY),
          side > 0,
        ),
      );
    }
    const inner = fine ? [0.02, 0.3, 0.6, 0.85] : [0.02, 0.8];
    l.push(
      strip(
        inner.map((s) => U.map((u) => skin(u, s, side, -0.035))),
        (p) => (p.y < 0.05 ? WET : WOOD),
        side < 0,
      ),
    );
    // the rim
    const r = (o, y) => U.map((u) => skin(u, 0, side, o).setY(sheer(u) + y));
    l.push(strip([r(0.035, -0.05), r(0.04, 0.025), r(-0.05, 0.025), r(-0.05, -0.05)], RIM, side < 0));
  }
  // the boards under the feet lie above the water line, so that the sea never shows through
  const board = (u) => Math.max(0.17, keel(u) + 0.12),
    low = (u) => Math.min(1, Math.max(0, (sheer(u) - board(u)) / (sheer(u) - keel(u))));
  l.push(
    strip(
      [-1, 1].map((side) => U.map((u) => skin(u, low(u), side, -0.02).setY(board(u)))),
      WET,
      false,
    ),
  );
  for (const u of [-0.7, -0.37, 0.01, 0.39, 0.72]) l.push(box(beam(u) * 1.9, 0.045, 0.24, 0, 0.45, u * L, RIM));
  // stem and stern follow the slant of the planks
  for (const s of [-1, 1]) l.push(box(0.08, 1.16, 0.12, 0, 0.64, s * (L - 0.24), RIM, s * 0.49));
  l.push(box(0.05, 0.9, 0.4, 0, 0.3, -L + 0.14, GREY, -0.49), box(0.045, 0.045, 1.2, 0, 1.16, -L + 0.42, RIM));
  return mergeGeometries(l.map((g) => g.toNonIndexed()));
}
function oar() {
  const loom = tint(new THREE.CylinderGeometry(0.032, 0.027, 3.0, 7).rotateZ(Math.PI / 2).translate(0.48, 0, 0), RIM),
    blade = tint(new THREE.BoxGeometry(0.85, 0.03, 0.17).translate(2.35, 0, 0), RIM);
  return mergeGeometries([loom.toNonIndexed(), blade.toNonIndexed()]);
}
// her name, on both sides of the bow
function lettering() {
  const cv = canvas(512, 96, (g, w, h) => {
    g.fillStyle = 'rgba(235,235,225,.92)';
    g.font = '600 62px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.letterSpacing = '9px';
    g.fillText('USS RESOLUTE', w / 2, h / 2 + 3);
  });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const l = [];
  for (const side of [-1, 1]) {
    const P = [],
      T = [],
      I = [];
    for (let i = 0; i <= 8; i++)
      for (const s of [0.2, 0.46]) {
        const k = i / 8,
          p = skin(0.36 + 0.42 * k, s, side, 0.024);
        P.push(p.x, p.y, p.z);
        T.push(side > 0 ? 1 - k : k, s < 0.3 ? 1 : 0);
        if (i && s > 0.3) {
          const d = i * 2 + 1;
          I.push(...(side > 0 ? [d - 3, d - 2, d - 1, d - 1, d - 2, d] : [d - 3, d - 1, d - 2, d - 1, d, d - 2]));
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    l.push(g);
  }
  return new THREE.Mesh(
    mergeGeometries(l),
    new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      roughness: 0.8,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
}

// Who sits where: [pose, x, z, turn]. The rowers look at the stern, the others where they are going.
const ROW = [-1.42, 0.12, 1.66], // the benches of the rowers
  CREW = [
    [4, 0.05, -3.25, 0],
    [5, 0.02, 3.05, 0.1],
    [0, -0.44, ROW[0], Math.PI],
    [1, 0.44, ROW[0], Math.PI],
    [2, 0.46, ROW[1], Math.PI],
    [3, -0.46, ROW[1], Math.PI],
    [1, -0.42, ROW[2], Math.PI],
    [0, 0.42, ROW[2], Math.PI],
    [6, -0.32, -2.55, 0.35],
    [7, 0.34, -2.5, -0.3],
  ],
  SEAT = 0.45,
  FLOOR = 0.0;
let men = null;
const poses = async () => {
  if (men) return men;
  const { root } = await spawn('boatmen'),
    m = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = floats(o.geometry).applyMatrix4(o.matrixWorld);
    if (!g.attributes.color) {
      const c = o.geometry.attributes.color,
        a = new Float32Array(c.count * 3);
      for (let i = 0; i < c.count; i++) a.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    m.set(o.name, g);
  });
  return (men = m);
};
let made = null;
// n: how many men; skip: poses that living people take over
export async function whaleboat(n = CREW.length, skip = []) {
  const set = await poses();
  made ??= {
    hull: hull(true),
    oar: oar(),
    paint: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      side: THREE.DoubleSide,
      envMapIntensity: 0.8,
    }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.75 }),
  };
  const boat = new THREE.Group(),
    rowers = [],
    others = [];
  boat.add(new THREE.Mesh(made.hull, made.paint), lettering());
  const oars = new THREE.InstancedMesh(made.oar, made.paint, 6);
  oars.frustumCulled = false;
  boat.add(oars);
  CREW.slice(0, n).forEach(([pose, x, z, turn], i) => {
    if (skip.includes(pose)) return;
    const hip = new THREE.Group(),
      man = new THREE.Mesh(set.get('near' + pose), made.cloth);
    man.position.y = -SEAT;
    hip.position.set(x, FLOOR + SEAT, z);
    hip.rotation.set(0, turn, 0, 'YXZ');
    hip.scale.setScalar(0.97 + 0.06 * ((i * 0.37) % 1));
    hip.add(man);
    boat.add(hip);
    (turn === Math.PI ? rowers : others).push(hip);
  });
  const q = new THREE.Quaternion(),
    e = new THREE.Euler(0, 0, 0, 'YZX'),
    m = new THREE.Matrix4(),
    p = V(),
    one = V(1, 1, 1);
  // One stroke is 2 pi: the blades go through the water in the first half and over it in the second.
  boat.userData.row = (f) => {
    let k = 0;
    for (const z of ROW)
      for (const side of [-1, 1]) {
        const w = f - Math.abs(z) * 0.04,
          b = Math.cos(w),
          dip = Math.sin(w);
        e.set(0, (side < 0 ? Math.PI : 0) - side * 0.46 * b, -0.27 + (dip < 0 ? -dip * 0.2 : -dip * 0.05));
        p.set(side * (beam(z / L) + 0.02), sheer(z / L) + 0.07, z - 0.42);
        oars.setMatrixAt(k++, m.compose(p, q.setFromEuler(e), one));
      }
    oars.instanceMatrix.needsUpdate = true;
    rowers.forEach((h, i) => (h.rotation.x = 0.03 + 0.21 * Math.cos(f - 0.1 - (i % 3) * 0.05)));
    others.forEach((h, i) => (h.rotation.z = 0.035 * Math.sin(f * 0.5 + i * 2)));
  };
  boat.userData.row(0);
  return boat;
}
// The same boat as one light piece, to be seen from the air.
export async function boatload() {
  const set = await poses(),
    l = [hull(false)],
    o = oar();
  for (const z of ROW)
    for (const side of [-1, 1])
      l.push(
        o
          .clone()
          .rotateZ(-0.27)
          .rotateY(side < 0 ? Math.PI : 0)
          .translate(side * beam(z / L), sheer(z / L) + 0.07, z - 0.42),
      );
  for (const [pose, x, z, turn] of CREW)
    l.push(
      set
        .get('far' + pose)
        .clone()
        .rotateY(turn)
        .translate(x, FLOOR, z)
        .toNonIndexed(),
    );
  return mergeGeometries(
    l.map((g) => {
      const c = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(c.attributes)) if (!/^(position|normal|color)$/.test(k)) c.deleteAttribute(k);
      return c;
    }),
  );
}
