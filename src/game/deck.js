// The flight deck at work: aircraft in rows, the people who look after them, the gun with Ray in its seat. And what becomes of it all when the ship heels over.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from './game.js';
import { torpedoMesh } from './guests.js';
import { plane, insignia, WILDCAT, floats } from './planes.js';
import { kit } from '../ship/fleet.js';
import { air, V, shoot, foe, foes, bullets, kill } from './air.js';
import { SEA } from '../ship/outside.js';
import { blocks, roomAt } from '../ship/nav.js';
import { lamp } from './fx.js';
import { buildHatch, hatch } from './hatch.js';
const { audio, Y } = G,
  F = Y.F,
  C = (h) => new THREE.Color(h),
  clamp = THREE.MathUtils.clamp,
  rnd = (a = 1) => (Math.random() - 0.5) * 2 * a,
  UP = V(0, 1, 0),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  pick = (l) => l[Math.floor(Math.random() * l.length)],
  EDGE = -27.4; // where the planks end on the port side
export { EDGE };
// x, z, heading, and what happens to it later: slides, burns, hangs over the edge, or is simply gone
const ROW = [
  [-2.1, 13.8, 0.62, 'slide'],
  [-23.2, 13.4, -0.8, 'burn'],
  [-23.2, -9.6, -0.8, 'gone'],
  [-0.6, 35.5, 0.8, 'slide'],
  [-23.2, -20, -0.8, 'edge'],
  [-23.2, 34.6, -0.8, 'edge'],
  [-0.6, 46, 0.8, 'slide'],
  [-23.2, -30.4, -0.8, 'slide'],
  [-23.2, 45, -0.8, 'slide'],
  [-0.6, 56.5, 0.8, 'slide'],
  [-23.2, -40.8, -0.8, 'burn'],
  [-23.2, 55.4, -0.8, 'gone'],
  [-23.2, -51.2, -0.8, 'edge'],
];
const STEEL = C(0x59646b),
  GREY = C(0x7f8a90),
  DARK = C(0x1d2124),
  YEL = C(0xc9962a),
  RED = C(0x9c2a20),
  OLIVE = C(0x5a5d3c),
  BLACK = C(0x101214),
  WOOD = C(0x86694a),
  BRASS = C(0xa8843c);
const M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  S1 = V(1, 1, 1),
  NIL = V(1e-4, 1e-4, 1e-4),
  P = V(0, 0, 0),
  HALF = new THREE.Matrix4().makeRotationY(Math.PI),
  W = V(0, 0, 0);
let sets = [],
  planes = [],
  blob,
  gear,
  wreck,
  rag = null,
  drums,
  paint,
  wars = null;
export const deck = { ready: false, mode: 'off', loose: false };
G.deck = deck;
const local = (p, x, y, z) =>
  W.set(x, y, z)
    .applyEuler(E.set(0, p.h, 0))
    .add(P.set(p.x, F, p.z))
    .clone();
// The point where a hand touches the skin of an aircraft: a ray from beside it, at height y and distance z along the fuselage.
const ray = new THREE.Raycaster();
const skin = (p, y, z) => {
  const a = local(p, 2.2, y, z),
    d = local(p, 0, y, z).sub(a).normalize();
  ray.set(a, d);
  let best = null;
  for (const m of p.set) {
    const h = ray.intersectObject(m, false).find((x) => x.instanceId === p.i);
    if (h && (!best || h.distance < best.distance)) best = h;
  }
  return best ? best.point.clone() : local(p, 0.6, y, z);
};
// Many aircraft, one draw call per material.
export async function instanced(id, list) {
  const src = await plane(id),
    by = new Map();
  src.root.updateMatrixWorld(true);
  src.o.updateMatrixWorld(true);
  const inv = src.root.matrixWorld.clone().invert();
  src.root.traverse((n) => {
    if (!n.isMesh || n === src.hub?.disc) return;
    const g = floats(n.geometry);
    for (const [k, s] of [
      ['normal', 3],
      ['uv', 2],
    ])
      if (!g.attributes[k])
        g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * s), s));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, n.matrixWorld));
    if (!by.has(n.material.name)) by.set(n.material.name, [n.material, []]);
    by.get(n.material.name)[1].push(g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]));
  });
  const meshes = [...by].map(([name, [m, gs]]) => {
    const o = new THREE.InstancedMesh(mergeGeometries(gs), m, list.length);
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    if (/Chasis|Alerones/.test(name)) insignia(o, o, WILDCAT);
    G.ship.sea.deck.add(o);
    return o;
  });
  list.forEach((p, i) => Object.assign(p, { set: meshes, i }));
}
function place(p) {
  M4.compose(P.set(p.x, F + p.y, p.z), Q.setFromEuler(E.set(p.rx, p.h + p.turn, p.rz)), p.on ? S1 : NIL).multiply(HALF);
  for (const m of p.set) {
    m.setMatrixAt(p.i, M4);
    m.instanceMatrix.needsUpdate = true;
  }
  M4.compose(
    P.set(p.x, F + 0.035, p.z),
    Q.setFromEuler(E.set(0, p.h + p.turn, 0)),
    p.on && p.y > -0.4 && p.x > EDGE + 1.5 ? S1 : NIL,
  );
  blob.setMatrixAt(p.n, M4);
  blob.instanceMatrix.needsUpdate = true;
}
const solid = (p, on) => {
  const k = ['a', 'b', 'c', 'd', 'e', 'f'];
  [
    [0, -2.6],
    [0, -0.6],
    [0, 1.6],
    [-2.4, -0.7],
    [2.4, -0.7],
    [0, 3.4],
  ].forEach(([x, z], j) => {
    const id = `row${p.n}${k[j]}`;
    if (!on) {
      blocks.delete(id);
      return;
    }
    const q = local(p, x, 0, z),
      r = j > 2 && j < 5 ? 1.5 : 0.75;
    blocks.set(id, [q.x - r, q.x + r, q.z - r, q.z + r, F, F + 2]);
  });
};
// ---- things that lie about on a working deck ----
function props() {
  const K = kit(),
    { box, cyl, rod, add } = K,
    A = planes[0],
    at = (f, p, h) => {
      const n = K.parts.length;
      f();
      const m = new THREE.Matrix4().makeRotationY(h).setPosition(p.x, p.y, p.z);
      for (const g of K.parts.slice(n)) g.applyMatrix4(m);
    };
  // a work stand with two steps next to the open engine
  at(
    () => {
      for (const x of [-0.5, 0.5])
        for (const z of [-0.36, 0.36]) rod([x * 1.12, 0, z * 1.15], [x, 0.66, z], 0.025, YEL);
      box(1.12, 0.05, 0.8, 0, 0.64, 0, WOOD);
      for (let i = 1; i < 3; i++) box(0.5, 0.035, 0.18, 0, 0.21 * i, 0.72 - i * 0.12, YEL);
      for (const x of [-0.27, 0.27]) rod([x, 0, 0.78], [x, 0.66, 0.4], 0.02, YEL);
      for (const x of [-0.5, 0.5]) rod([x, 0.66, 0.36], [x, 1.5, 0.36], 0.018, YEL);
      rod([-0.5, 1.5, 0.36], [0.5, 1.5, 0.36], 0.018, YEL);
    },
    local(A, 1.32, 0, -2.74),
    A.h - Math.PI / 2,
  );
  // tool chest, an engine panel on the planks, a few tools on a cloth
  at(
    () => {
      box(0.72, 0.34, 0.36, 0, 0, 0, RED);
      box(0.74, 0.03, 0.38, 0, 0.34, 0, C(0x7a2018));
      box(0.7, 0.3, 0.03, 0, 0.36, -0.2, RED, 0, -0.35);
      for (let i = 0; i < 5; i++) rod([-0.28 + i * 0.13, 0.385, -0.08], [-0.24 + i * 0.13, 0.385, 0.14], 0.012, GREY);
    },
    local(A, 2.3, 0, -1.6),
    A.h + 0.4,
  );
  at(
    () => {
      add(new THREE.CylinderGeometry(0.72, 0.72, 0.9, 20, 1, true, 0, 1.9), GREY, 0, 0.06, 0, Math.PI / 2 - 0.06, 0, 0);
      box(0.8, 0.008, 0.55, 1.05, 0.0, 0.1, C(0x6d6a5c));
      for (let i = 0; i < 6; i++)
        rod([0.76 + i * 0.12, 0.02, -0.05], [0.79 + i * 0.12, 0.02, 0.2 + (i % 3) * 0.04], 0.011, i % 2 ? GREY : STEEL);
    },
    local(A, 3.1, 0, -3.6),
    A.h - 0.3,
  );
  // chocks under every wheel
  for (const p of planes)
    for (const x of [-0.64, 0.64])
      for (const z of [-0.36, 0.36])
        at(
          () => {
            add(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 3).rotateZ(Math.PI / 2), YEL, 0, 0.065, 0);
          },
          local(p, x, 0, -2.28 + z),
          p.h,
        );
  // ammunition carts, belts, a fire cart, fuel hose
  for (const [x, z, h] of [
    [-19.2, 5.6, 0.5],
    [-18.9, -14.6, -0.4],
  ])
    at(
      () => {
        box(0.8, 0.06, 1.5, 0, 0.34, 0, STEEL);
        for (const s of [-0.45, 0.45])
          for (const t of [-0.45, 0.45])
            add(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 14).rotateZ(Math.PI / 2), BLACK, s, 0.17, t);
        for (let i = 0; i < 6; i++)
          box(0.34, 0.2, 0.36, i % 2 ? 0.19 : -0.19, 0.4, -0.45 + Math.floor(i / 2) * 0.42, OLIVE);
        for (let i = 0; i < 26; i++)
          add(
            new THREE.CylinderGeometry(0.012, 0.012, 0.13, 5).rotateZ(Math.PI / 2),
            BRASS,
            -0.05 + Math.sin(i * 0.5) * 0.06,
            0.62 + 0.02 * Math.cos(i * 0.9),
            -0.4 + i * 0.026,
          );
        rod([0, 0.36, -0.75], [0, 0.75, -1.35], 0.02, DARK);
      },
      V(x, F, z),
      h,
    );
  at(
    () => {
      cyl(0.2, 0.2, 1.05, -0.24, 0.16, 0, RED, 16);
      cyl(0.2, 0.2, 1.05, 0.24, 0.16, 0, RED, 16);
      for (const x of [-0.24, 0.24]) {
        add(new THREE.SphereGeometry(0.2, 14, 8), RED, x, 1.21, 0);
        cyl(0.04, 0.04, 0.14, x, 1.38, 0, BRASS, 8);
      }
      for (const x of [-0.42, 0.42])
        add(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 16).rotateZ(Math.PI / 2), BLACK, x, 0.2, 0.12);
      rod([-0.3, 0.3, 0.24], [-0.3, 1.45, 0.5], 0.02, DARK);
      rod([0.3, 0.3, 0.24], [0.3, 1.45, 0.5], 0.02, DARK);
      rod([-0.3, 1.45, 0.5], [0.3, 1.45, 0.5], 0.02, DARK);
    },
    V(-3.6, F, 3.0),
    0.5,
  );
  {
    const c = new THREE.CatmullRomCurve3([
      V(3.9, F + 0.05, 20.5),
      V(2.2, F + 0.04, 19.4),
      V(0.9, F + 0.04, 20.2),
      V(-0.2, F + 0.04, 18.9),
      local(A, 1.6, 0.04, 2.6),
      local(A, 1.1, 0.04, 0.9),
      local(A, 0.9, 0.7, 0.4),
      local(A, 0.75, 1.35, 0.2),
    ]);
    add(new THREE.TubeGeometry(c, 70, 0.038, 8), BLACK);
    add(new THREE.TorusGeometry(0.42, 0.04, 8, 26), BLACK, 3.7, F + 0.05, 21.2, Math.PI / 2);
    add(new THREE.TorusGeometry(0.36, 0.04, 8, 26), BLACK, 3.72, F + 0.13, 21.22, Math.PI / 2 + 0.05);
  }
  // the torpedo for the fighter waits on its trolley
  at(
    () => {
      box(0.5, 0.08, 2.6, 0, 0.34, 0, YEL);
      for (const x of [-0.34, 0.34])
        for (const z of [-0.9, 0.9])
          add(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16).rotateZ(Math.PI / 2), BLACK, x, 0.2, z);
      for (const z of [-0.8, 0.8]) box(0.6, 0.16, 0.1, 0, 0.42, z, STEEL);
      rod([0, 0.36, -1.3], [0, 0.85, -2.1], 0.022, DARK);
    },
    V(-16.4, F, 27.4),
    0.12,
  );
  return K.done()[0];
}
function debris() {
  const K = kit(),
    { box, rod, add } = K;
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x = -26 + r() * 30,
      z = i < 26 ? 4 + r() * 26 : -55 + r() * 112;
    if (Math.abs(x + 13) < 5.6 && z < 29) continue;
    if (r() < 0.6)
      box(
        0.2 + r() * 1.3,
        0.03,
        0.12 + r() * 0.35,
        x,
        F + 0.02 + r() * 0.05,
        z,
        r() < 0.5 ? WOOD : r() < 0.5 ? DARK : GREY,
        r() * 6,
        (r() - 0.5) * 0.2,
      );
    else
      rod(
        [x, F + 0.05, z],
        [x + (r() - 0.5) * 2, F + 0.08 + r() * 0.3, z + (r() - 0.5) * 2],
        0.03,
        r() < 0.5 ? DARK : GREY,
      );
  }
  return K.done()[0];
}
// Where a bomb went off: soot thrown out in rays, darkest in the middle, with a little ash around it.
function scorch(places) {
  const N = 256,
    c = document.createElement('canvas'),
    k = c.getContext('2d'),
    group = new THREE.Group();
  let s = 77;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  c.width = c.height = N;
  k.translate(N / 2, N / 2);
  k.lineCap = 'round';
  const spot = (R, stops) => {
    const g = k.createRadialGradient(0, 0, 0, 0, 0, R);
    for (const [at, a] of stops) g.addColorStop(at, `rgba(0,0,0,${a})`);
    return g;
  };
  for (let i = 0; i < 130; i++) {
    const a = r() * 6.283,
      R = N * (0.2 + 0.29 * r() ** 1.6);
    k.strokeStyle = spot(R, [
      [0, 0.4],
      [0.6, 0.26],
      [1, 0],
    ]);
    k.lineWidth = 3 + 15 * r();
    k.beginPath();
    k.moveTo(0, 0);
    k.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    k.stroke();
  }
  k.fillStyle = spot(N * 0.36, [
    [0, 0.94],
    [0.35, 0.82],
    [0.7, 0.34],
    [1, 0],
  ]);
  k.fillRect(-N / 2, -N / 2, N, N);
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283,
      R = N * (0.08 + 0.36 * r());
    k.fillStyle = r() < 0.7 ? 'rgba(0,0,0,.5)' : 'rgba(96,90,84,.3)';
    k.beginPath();
    k.arc(Math.cos(a) * R, Math.sin(a) * R, 0.5 + 1.5 * r(), 0, 7);
    k.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const soot = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  for (const [x, z, size, turn] of places) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), soot);
    m.position.set(x, F + 0.012, z);
    m.rotation.y = turn;
    m.renderOrder = 2;
    group.add(m);
  }
  return group;
}
// ---- twin 40 mm gun with a seat on each side ----
function twin40() {
  const root = new THREE.Group(),
    turn = new THREE.Group(),
    cradle = new THREE.Group(),
    mat = paint,
    mesh = (K, p) => {
      const m = new THREE.Mesh(K.done()[0], mat);
      m.castShadow = m.receiveShadow = true;
      p.add(m);
      return m;
    };
  root.add(turn);
  turn.add(cradle);
  {
    const K = kit(),
      { box, cyl, rod, add } = K;
    cyl(0.9, 0.86, 0.12, 0, 0.0, 0, STEEL, 32);
    cyl(0.95, 0.95, 0.05, 0, 0.12, 0, GREY, 32);
    cyl(0.42, 0.34, 0.34, 0, 0.17, 0, STEEL, 24);
    for (const s of [-1, 1]) {
      box(0.07, 0.72, 0.62, s * 0.36, 0.5, 0.02, STEEL);
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 20).rotateZ(Math.PI / 2), GREY, s * 0.38, 1.14, 0);
      rod([s * 0.36, 0.52, 0.3], [s * 0.36, 0.2, 0.62], 0.04, STEEL);
      // seat, foot rest, hand wheel, sight, shield
      rod([s * 0.5, 0.2, 0.42], [s * 0.8, 0.52, 0.5], 0.035, STEEL);
      box(0.4, 0.05, 0.36, s * 0.8, 0.53, 0.5, DARK);
      box(0.4, 0.34, 0.05, s * 0.8, 0.66, 0.71, DARK);
      rod([s * 0.8, 0.55, 0.68], [s * 0.8, 0.95, 0.72], 0.022, STEEL);
      box(0.46, 0.03, 0.2, s * 0.8, 0.13, -0.12, STEEL);
      rod([s * 0.42, 0.98, -0.12], [s * 0.72, 0.98, -0.05], 0.03, STEEL);
      box(0.16, 0.18, 0.16, s * 0.8, 0.88, -0.1, GREY);
      for (const w of [-0.15, 0.15]) {
        add(new THREE.TorusGeometry(0.1, 0.012, 8, 20), BLACK, s * 0.8 + w, 0.97, 0.02);
        rod([s * 0.8 + w, 0.97, 0.02], [s * 0.8 + w, 0.97, -0.08], 0.012, GREY);
        rod([s * 0.8 + w * 1.5, 0.97, 0.02], [s * 0.8 + w * 1.5, 0.97, 0.12], 0.014, BLACK);
      }
      box(0.62, 0.86, 0.025, s * 0.86, 0.32, -0.52, STEEL, 0, -0.16);
      box(0.62, 0.05, 0.03, s * 0.86, 1.17, -0.6, GREY, 0, -0.16);
      rod([s * 0.5, 1.2, -0.4], [s * 0.66, 1.52, -0.42], 0.014, GREY);
      for (const q of [0.055, 0.12, 0.185]) add(new THREE.TorusGeometry(q, 0.0045, 6, 28), BLACK, s * 0.8, 1.52, -0.42);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        rod(
          [s * 0.8 - Math.cos(a) * 0.185, 1.52 - Math.sin(a) * 0.185, -0.42],
          [s * 0.8 + Math.cos(a) * 0.185, 1.52 + Math.sin(a) * 0.185, -0.42],
          0.003,
          BLACK,
        );
      }
    }
    mesh(K, turn);
  }
  cradle.position.set(0, 1.14, 0);
  {
    const K = kit(),
      { box, cyl, rod } = K;
    box(0.5, 0.2, 1.0, 0, -0.2, 0.1, STEEL);
    for (const s of [-1, 1]) {
      box(0.17, 0.26, 0.78, s * 0.14, -0.08, 0.3, GREY);
      box(0.13, 0.2, 0.3, s * 0.14, -0.04, 0.82, STEEL);
      for (let i = 0; i < 4; i++) {
        cyl(0.022, 0.022, 0.2, s * 0.14, 0.18, 0.12 + i * 0.056, BRASS, 8);
        cyl(0.022, 0.006, 0.08, s * 0.14, 0.38, 0.12 + i * 0.056, DARK, 8);
      }
      box(0.15, 0.24, 0.03, s * 0.14, 0.18, 0.06, STEEL);
      box(0.15, 0.24, 0.03, s * 0.14, 0.18, 0.36, STEEL);
    }
    mesh(K, cradle);
  }
  const tubes = [-1, 1].map((s) => {
    const K = kit(),
      { rod, add } = K;
    rod([s * 0.14, 0.02, 0], [s * 0.14, 0.02, -0.75], 0.062, STEEL, 14);
    for (let i = 0; i < 9; i++)
      add(new THREE.TorusGeometry(0.062, 0.011, 6, 16), DARK, s * 0.14, 0.02, -0.12 - i * 0.07);
    rod([s * 0.14, 0.02, -0.7], [s * 0.14, 0.02, -2.15], 0.034, GREY, 12);
    add(new THREE.CylinderGeometry(0.036, 0.078, 0.2, 16, 1).rotateX(Math.PI / 2), DARK, s * 0.14, 0.02, -2.24);
    return mesh(K, cradle);
  });
  root.position.set(7.62, Y.B + 0.02, 15);
  G.ship.group.add(root);
  const g = {
    root,
    turn,
    cradle,
    tubes,
    yaw: -2.0,
    pitch: 0.3,
    wantYaw: -2.0,
    wantPitch: 0.3,
    kick: [0, 0],
    fire: false,
    next: 0,
    n: 0,
    who: null,
    rate: 0.9,
    at: (x, y, z) => turn.localToWorld(V(x, y, z)),
    muzzle: (i) => cradle.localToWorld(V((i ? 1 : -1) * 0.14, 0.02, -2.4)),
    dir: () => V(0, 0, -1).transformDirection(cradle.matrixWorld),
    // The gunner sits in the seat nearest to the walkway and turns with the gun.
    seat(p) {
      g.who = p;
      p.put(0, Y.B, 0, 0, 'sit');
      p.radius = 0.3;
      for (const [s, w] of [
        ['L', -0.225],
        ['R', 0.225],
      ])
        p.hold(s, () => g.at(0.8 + w, 0.98, 0.1), {
          dir: () => V(0, -0.1, -1).transformDirection(turn.matrixWorld),
          palm: () => V(0, -1, 0).transformDirection(turn.matrixWorld),
          pole: null,
          curl: 1.15,
        });
      g.sit();
    },
    sit() {
      const p = g.who;
      if (!p || p.hidden) return;
      turn.updateWorldMatrix(true, false);
      const q = g.at(0.8, 0, 0.46);
      p.position.set(q.x, Y.B + 0.02 + 0.1, q.z);
      p.root.rotation.y = g.yaw + Math.PI;
    },
    aim(p) {
      turn.updateWorldMatrix(true, false);
      const d = P.copy(p).sub(cradle.getWorldPosition(W));
      g.wantYaw = Math.atan2(-d.x, -d.z);
      g.wantPitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), 0.06, 1.4);
      return Math.abs(wrap(g.wantYaw - g.yaw)) + Math.abs(g.wantPitch - g.pitch);
    },
    update(dt) {
      const e = wrap(g.wantYaw - g.yaw),
        r = g.rate * dt;
      g.yaw += clamp(e, -r, r);
      g.pitch += clamp(g.wantPitch - g.pitch, -r * 0.7, r * 0.7);
      turn.rotation.y = g.yaw;
      cradle.rotation.x = g.pitch;
      g.kick = g.kick.map((k, i) => {
        const q = k * Math.exp(-dt * 11);
        tubes[i].position.z = q * 0.17;
        return q;
      });
      g.sit();
      if (g.fire && (g.next -= dt) < 0) {
        g.next = 0.13;
        const i = g.n++ % 2;
        g.kick[i] = 1;
        cradle.updateWorldMatrix(true, true);
        const m = g.muzzle(i),
          d = g.dir();
        d.x += rnd(0.012);
        d.y += rnd(0.012);
        d.z += rnd(0.012);
        shoot(m, d.normalize(), 560, false, 2.2);
        air.shots.at(-1).pal = true;
        G.fx.emit('flash', m, [0, 0, 0], { size: 1.5, jitter: 0.02 });
        G.fx.emit('puff', m, [d.x * 6, d.y * 6, d.z * 6], {
          n: 1,
          size: 0.5,
          a: 0.3,
          life: 0.7,
          color: [0.7, 0.68, 0.64],
        });
        const c = g.at(0.1, 1.0, 0.9);
        G.fx.emit('spark', c, [0, 1.5, 0], { n: 1, spread: 1.5 });
        const near = G.cam.position.distanceTo(m);
        if (near < 90) {
          const k = 1 / (1 + (near / 9) ** 1.4);
          audio.noise({ t: 0.16, f: 1300, f2: 180, q: 0.5, vol: 0.62 * k });
          audio.tone({ f: 128, f2: 42, t: 0.15, vol: 0.5 * k, type: 'triangle' });
          if (near < 8) G.shake(0.16);
          lamp(2, m, 2.6 * (i ? 1 : 0.7), [1, 0.72, 0.38]);
          setTimeout(() => lamp(2, m, 0), 45);
        }
      }
    },
  };
  return g;
}
export async function buildDeck() {
  const hi = G.quality === 'high',
    { ship } = G;
  paint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.28,
    envMap: ship.sea.env,
    envMapIntensity: 1.05,
  });
  deck.paint = paint;
  planes = ROW.slice(0, hi ? 13 : 8).map(([x, z, h, fate], n) => ({
    n,
    home: [x, z],
    h,
    fate,
    x,
    z,
    y: 0,
    rx: 0,
    rz: 0,
    turn: 0,
    on: true,
    v: 0,
    w: 0,
    fall: 0,
    wait: 1e9,
  }));
  {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.filter = 'blur(9px)';
    g.fillStyle = 'rgba(0,0,0,.78)';
    g.beginPath();
    g.ellipse(128, 128, 15, 84, 0, 0, 7);
    g.fill();
    g.beginPath();
    g.ellipse(128, 108, 108, 20, 0, 0, 7);
    g.fill();
    g.beginPath();
    g.ellipse(128, 200, 40, 9, 0, 0, 7);
    g.fill();
    blob = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(13.4, 11.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
      planes.length,
    );
    blob.frustumCulled = false;
    blob.renderOrder = 2;
    ship.sea.deck.add(blob);
  }
  if (hi) {
    await instanced('wildcat.hi', planes.slice(0, 1));
    await instanced('wildcat.lo', planes.slice(1));
  } else await instanced('wildcat.lo', planes);
  planes.forEach(place);
  const mesh = (g) => {
    const m = new THREE.Mesh(g, paint);
    m.castShadow = m.receiveShadow = true;
    ship.sea.deck.add(m);
    return m;
  };
  gear = mesh(props());
  wreck = mesh(debris());
  wreck.add(
    scorch([
      [-12.4, 13.2, 5.2, 0.4],
      [-21, 22, 6, 2.1],
    ]),
  );
  {
    const K = kit();
    for (let i = 0; i < 4; i++)
      K.box(
        0.022,
        0.1 + 0.03 * (i % 2),
        0.045,
        0,
        -0.06,
        -0.075 + i * 0.045,
        C(i % 2 ? 0xb9b09a : 0xcfc7b2),
        0,
        0.1 * (i - 1.5),
      );
    rag = mesh(K.done()[0]);
    rag.visible = false;
  }
  buildHatch();
  {
    const K = kit();
    K.add(new THREE.CylinderGeometry(0.29, 0.29, 0.86, 22).rotateX(Math.PI / 2), C(0x6c4a34));
    for (const z of [-0.43, -0.14, 0.14, 0.43])
      K.add(new THREE.TorusGeometry(0.292, 0.012, 6, 24), C(0x55392a), 0, 0, z);
    drums = new THREE.InstancedMesh(K.done()[0], paint, 7);
    drums.castShadow = drums.receiveShadow = true;
    drums.frustumCulled = false;
    ship.sea.deck.add(drums);
  }
  deck.gun = twin40();
  deck.torp = await torpedoMesh();
  deck.torp.position.set(-16.4, F + 0.7, 27.4);
  deck.torp.rotation.y = 0.12;
  ship.sea.deck.add(deck.torp);
  // a short one hangs between the wheels, its tail clear of the deck
  air.torp = await torpedoMesh(3.9);
  air.sling = () => {
    air.me.o.attach(air.torp);
    air.torp.position.set(0, -0.94, -0.75);
    air.torp.rotation.set(-0.12, 0, 0);
  };
  air.sling();
  air.torp.visible = false;
  {
    const K = kit();
    for (const z of [-0.62, 0.42]) K.box(0.07, 0.3, 0.1, 0, 0.27, z, DARK);
    air.torp.add(new THREE.Mesh(K.done()[0], paint));
  }
  await Promise.all(['art', 'nick', 'hal', 'gus'].slice(0, hi ? 4 : 2).map(G.who));
  deck.ready = true;
  deck.morning();
  return deck;
}
const barrel = [
  [3.95, 3.1],
  [3.9, 3.8],
  [3.3, 2.0],
  [3.95, 2.35],
  [3.95, 4.6],
  [-26.2, 23.2],
  [-26.3, 24.0],
].map(([x, z], i) => ({ x, z, i, a: 0, v: 0, y: 0, on: true, wait: 1e9 }));
const roll = (b, up) => {
  M4.compose(
    P.set(b.x, F + b.y + (up ? 0.43 : 0.3), b.z),
    up ? Q.setFromEuler(E.set(Math.PI / 2, 0, 0)) : Q.setFromEuler(E.set(0, b.h ?? 0, b.a, 'YXZ')),
    b.on ? S1 : NIL,
  );
  drums.setMatrixAt(b.i, M4);
  drums.instanceMatrix.needsUpdate = true;
};
// ---- the peaceful morning ----
deck.morning = () => {
  if (!deck.ready) return;
  land();
  deck.mode = 'morning';
  deck.loose = false;
  hatch(false);
  for (const p of planes) {
    [p.x, p.z] = p.home;
    Object.assign(p, { y: 0, rx: 0, rz: 0, turn: 0, on: true, v: 0, w: 0, fall: 0, wait: 1e9, done: false });
    solid(p, true);
    place(p);
  }
  for (const b of barrel) {
    Object.assign(b, { on: true, y: 0, v: 0, a: 0, wait: 1e9 });
    roll(b, true);
  }
  gear.visible = deck.torp.visible = true;
  wreck.visible = false;
  air.torp.visible = false;
  blocks.set('gun', [6.55, 8.7, 13.95, 16.1, Y.B, Y.B + 2]);
  const A = planes[0],
    p = G.people,
    g = deck.gun,
    head = (x, z) => Math.atan2(...((q) => [q.x, q.z])(V(x, 0, z).applyAxisAngle(UP, A.h)));
  Object.assign(g, { fire: false, wantYaw: -2.0, wantPitch: 0.24, rate: 0.35 });
  if (p.ray) {
    g.seat(p.ray);
    p.ray.look(null);
  }
  const inward = V(-1, 0, 0).applyAxisAngle(UP, A.h),
    nose = V(0, 0, -1).applyAxisAngle(UP, A.h);
  // Art on the stand tightens the fasteners of the engine cover: both hands on the metal.
  if (p.art) {
    const q = local(A, 1.2, 0, -2.74),
      hold = skin(A, 2.02, -2.5),
      work = skin(A, 1.86, -2.95),
      at = V(0, 0, 0);
    p.art.put(q.x, F + 0.69, q.z, head(-1, 0), 'work');
    p.art.inRoom = 'isl';
    p.art.notice = false;
    p.art
      .hold(
        'R',
        () => {
          const t = G.time * 4.6;
          return at
            .copy(work)
            .addScaledVector(nose, 0.022 * Math.cos(t))
            .addScaledVector(UP, 0.022 * Math.sin(t));
        },
        {
          dir: nose.clone().multiplyScalar(0.55).addScaledVector(UP, 0.35).addScaledVector(inward, 0.7).normalize(),
          palm: inward,
          curl: 0.75,
        },
      )
      .hold('L', hold, {
        dir: UP.clone().multiplyScalar(0.55).addScaledVector(inward, 0.6).normalize(),
        palm: inward,
        curl: 0.12,
      });
  }
  if (p.nick) {
    const q = local(A, 1.7, 0, -1.75);
    p.nick.put(q.x, F, q.z, head(-1, -0.35), 'crouch');
    p.nick.notice = true;
  }
  if (p.hal) {
    // Hal polishes the fuselage near the tail: the rag goes round in circles on the skin
    const Z = 2.75,
      ring = Array.from({ length: 12 }, (_, i) =>
        skin(A, 1.3 + 0.1 * Math.sin((i * Math.PI) / 6), Z + 0.17 * Math.cos((i * Math.PI) / 6)),
      ),
      lean = skin(A, 1.42, Z + 0.42),
      at = V(0, 0, 0),
      q = ring[0].clone().lerp(ring[6], 0.5).addScaledVector(inward, -0.46);
    p.hal.put(q.x, F, q.z, head(-1, 0), 'idle2');
    p.hal.notice = true;
    p.hal
      .hold(
        'R',
        () => {
          const t = (G.time * 0.62 * 12) % 12,
            i = Math.floor(t);
          at.lerpVectors(ring[i], ring[(i + 1) % 12], t - i);
          rag.position.copy(at).addScaledVector(inward, -0.012);
          rag.rotation.set(0, A.h, 0.3 * Math.sin(G.time));
          rag.visible = !p.hal.hidden && deck.mode === 'morning';
          return at;
        },
        { dir: UP.clone().multiplyScalar(0.8).addScaledVector(nose, 0.45).normalize(), palm: inward, curl: 0.2 },
      )
      .hold('L', lean, { dir: UP.clone().addScaledVector(nose, -0.3).normalize(), palm: inward, curl: 0.12 });
  }
  if (p.gus) {
    p.gus.put(-9.2, F, 31, Math.PI, 'idle2');
    const beat = () => {
      if (deck.mode !== 'morning' || p.gus.hidden) return;
      p.gus.go(
        Math.random() < 0.5
          ? [
              [-8.6, 24],
              [-7.6, 17],
              [-8.2, 9.5],
            ]
          : [
              [-9.4, 20],
              [-9, 30],
              [-7, 38],
            ],
        {
          speed: 1.25,
          clip: 'walk',
          end: pick(['look', 'think', 'idle2']),
          then: () => setTimeout(beat, 5000 + Math.random() * 5000),
        },
      );
    };
    setTimeout(beat, 2500);
  }
};
// ---- after the torpedoes ----
deck.escape = () => {
  if (!deck.ready) return;
  land();
  deck.mode = 'escape';
  hatch(true);
  rag.visible = gear.visible = deck.torp.visible = false;
  wreck.visible = true;
  air.torp.visible = true;
  for (const p of planes) {
    solid(p, false);
    [p.x, p.z] = p.home;
    Object.assign(p, {
      y: 0,
      rx: 0,
      rz: 0,
      turn: rnd(0.12),
      on: p.fate !== 'gone',
      v: 0,
      w: rnd(0.3),
      fall: 0,
      wait: 1e9,
      done: false,
    });
    if (p.fate === 'edge') {
      p.x = -26.0 - Math.random() * 0.7;
      p.turn = rnd(0.6);
      p.rz = 0.13;
      p.y = -0.15;
    }
    if (p.fate === 'burn') {
      p.turn = rnd(0.5);
      p.rz = 0.09;
      p.rx = -0.05;
    }
    if (p.fate === 'slide' && p.n !== 0) solid(p, true);
    place(p);
  }
  for (const b of barrel) {
    Object.assign(b, { on: true, y: 0, v: 0, a: 0, h: rnd(0.4), wait: 1e9 });
    if (b.x < -20) {
      b.on = false;
    }
    roll(b, false);
  }
  const p = G.people;
  for (const k of ['art', 'nick', 'hal', 'gus']) p[k]?.letGo();
  deck.gun.rate = 1.5;
  if (p.ray) {
    deck.gun.seat(p.ray);
    p.ray.brow = -1;
  }
};
// The first torpedo goes off right under a parked plane: it is thrown into the air like a toy and comes down in the sea.
let flung = null;
deck.fling = () => {
  const p = planes[2];
  if (!deck.ready || !p?.on) return;
  solid(p, false);
  let t = 0;
  flung = (dt) => {
    t += dt;
    p.y = 15.5 * t - 6.4 * t * t;
    p.x = p.home[0] - 1.2 * t - 1.6 * t * t;
    p.z = p.home[1] + 1.4 * t;
    p.rz = 1.35 * t + 0.25 * t * t;
    p.rx = -0.75 * t;
    p.turn = 0.6 * t;
    place(p);
    const at = V(p.x, F + p.y + 1.4, p.z);
    if (Math.random() < dt * 26) G.fx.emit('fire', at, [0, 1, 0], { size: 1.35, life: 0.7, jitter: 1.0 });
    if (Math.random() < dt * 20)
      G.fx.emit('black', at, [0, 1.5, 0], { size: 1.3, life: 0.6, a: 0.7, color: [0.05, 0.048, 0.045], jitter: 0.8 });
    if (Math.random() < dt * 60)
      G.fx.emit('spark', at, [0, 2, 0], { n: 2, spread: 7, size: 3, life: 1.4, jitter: 1.5 });
    if (F + p.y > SEA - 3) return;
    p.on = false;
    place(p);
    land();
  };
  G.ticks.add(flung);
};
const land = () => {
  if (flung) G.ticks.delete(flung);
  flung = null;
};
// The player has reached the deck: everything that is not tied down starts to go.
deck.release = () => {
  if (deck.loose || deck.mode !== 'escape') return;
  deck.loose = true;
  let t = 0.5;
  for (const p of planes)
    if (p.fate === 'slide') {
      p.wait = t;
      t += p.n === 0 ? 3.4 : 2.6 + Math.random() * 3;
    }
  barrel.forEach((b) => (b.wait = 0.3 + Math.random() * 7));
};
// We are rolling: what stands in our lane hurries over the edge, what would cross it stays where it is.
deck.clearWay = () => {
  for (const p of planes) {
    if (!p.on || p.done || p.fall || p.fate !== 'slide' || p.z > 20 || p.z < -70) continue;
    if (p.x > -3) {
      if (!p.v) p.wait = 1e9;
    } else if (p.x > -24.5) {
      p.wait = 0;
      p.v = Math.max(p.v, 5.5);
      if (p.z > -4) p.x = Math.min(p.x, -21.5);
    }
  }
};
const screech = (p, k = 1) =>
  audio.play('sfx/hull_creak', { vol: 0.9 * k, rate: 1.7 + Math.random() * 0.4, at: p, ref: 9, dur: 2.2 });
function sliding(dt) {
  for (const p of planes) {
    if (!p.on || p.done) continue;
    if ((p.wait -= dt) > 0) continue;
    if (!p.v) {
      solid(p, false);
      screech(V(p.x, F, p.z));
      p.v = 0.05;
    }
    if (!p.fall) {
      p.v += dt * (1.15 + G.ship.list * 6);
      p.x -= p.v * dt;
      p.turn += p.w * dt * Math.min(1, p.v * 0.4);
      p.rz = 0.03 * Math.sin(G.time * 11 + p.n);
      if (Math.random() < dt * 22)
        G.fx.emit('spark', V(p.x + rnd(1), F + 0.06, p.z + rnd(2)), [2.2, 1.3, 0], { n: 3, spread: 1.7 });
      if (Math.random() < dt * 6)
        G.fx.emit('puff', V(p.x + 1, F + 0.1, p.z + rnd(2)), [0.6, 0.5, 0], {
          size: 0.7,
          a: 0.28,
          color: [0.4, 0.38, 0.36],
        });
      if (p.x < EDGE - 0.2) {
        p.fall = 0.01;
        audio.play('sfx/hull_groan_2', { vol: 0.5, rate: 1.7, at: V(EDGE, F, p.z), ref: 10 });
      }
    } else {
      p.fall += dt;
      p.x -= p.v * 0.7 * dt;
      p.y -= p.fall * 9 * dt;
      p.rz = Math.min(1.5, p.rz + dt * (0.5 + p.fall));
      if (F + p.y < SEA) {
        p.on = false;
        p.done = true;
        const q = V(p.x, SEA + 0.4, p.z);
        for (let i = 0; i < 12; i++)
          G.fx.emit('spray', q, [rnd(5), 7 + Math.random() * 10, rnd(5)], {
            n: 2,
            size: 2.6,
            life: 1.4,
            a: 0.8,
            color: [0.85, 0.9, 0.92],
            jitter: 2,
          });
        audio.play('sfx/splash', { vol: 0.8, at: q, ref: 24 });
      }
    }
    place(p);
  }
  for (const b of barrel) {
    if (!b.on || (b.wait -= dt) > 0) continue;
    b.v += dt * (b.y < 0 ? 0.2 : 1.5);
    b.x -= b.v * dt;
    b.a += (b.v * dt) / 0.29;
    if (b.x < EDGE - 0.2) {
      b.fall = (b.fall ?? 0) + dt;
      b.y -= b.fall * 9 * dt;
      if (F + b.y < SEA) b.on = false;
    } else if (Math.random() < dt * 1.4) audio.noise({ t: 0.09, f: 320, f2: 160, vol: 0.12 });
    roll(b, false);
  }
}
// ---- enemy aircraft over the ship, for as long as we are on foot ----
const raid = { on: false, wait: [0, 2.4, 5.2, 9], hits: 0 };
deck.raid = raid;
const pass = (i) => {
  const a = -Math.PI / 2 + rnd(2.2),
    d = V(Math.sin(a) * -1, 0, Math.cos(a)),
    to = V(-10 + rnd(12), 0, rnd(26)),
    y = 62 + Math.random() * 60;
  const start = to
    .clone()
    .addScaledVector(d, -900)
    .setY(F + y);
  const f = foe(i, start, d, { kind: 'free', speed: 96 + Math.random() * 16, unseen: true, fires: false, weave: 0 });
  f.goal = start.clone().addScaledVector(d, 9000);
  f.goal.y -= 380;
  f.to = to;
  f.dirIn = d;
  f.flown = -900;
  f.said = false;
  f.life = 2 + Math.floor(Math.random() * 2);
  f.gunT = 0;
  f.hp = 100;
};
deck.attack = (on = true) => {
  raid.on = on;
  raid.wait = [0.2, 2.6, 5.4, 9];
  if (!on)
    for (const z of air.zeros) {
      if (!z.dead) {
        z.o.visible = false;
      }
    }
  if (!on) air.foes.length = 0;
};
function raiding(dt) {
  if (raid.on)
    air.zeros.forEach((f, i) => {
      const live = air.foes.includes(f);
      if (!live) {
        if ((raid.wait[i] -= dt) < 0) {
          raid.wait[i] = 3 + Math.random() * 4;
          pass(i);
        }
        return;
      }
      if (f.dead) return;
      f.flown = V(0, 0, 0).subVectors(f.pos, f.to).dot(f.dirIn);
      if (f.flown > 850) {
        air.foes.splice(air.foes.indexOf(f), 1);
        f.o.visible = false;
        raid.wait[i] = 1.5 + Math.random() * 4;
        return;
      }
      if (!f.said && f.flown > -190) {
        f.said = true;
        audio.play('sfx/enemy_flyby', { vol: 1.15, at: f.pos, ref: 60, rate: 0.92 + Math.random() * 0.2 });
        G.shake(0.35);
      }
      if (f.flown < -110 && f.flown > -520 && (f.gunT -= dt) < 0) {
        f.gunT = 0.075;
        const o = f.o.localToWorld(V(rnd(1) > 0 ? 1.6 : -1.6, 0, -2.4)),
          k = (f.flown + 520) / 410,
          t = V(f.to.x, F, f.to.z)
            .addScaledVector(f.dirIn, -46 + 92 * k)
            .add(V(rnd(2.5), 0, rnd(2.5)));
        shoot(o, t.sub(o).normalize(), 520, true, 2);
        air.shots.at(-1).miss = true;
        G.fx.emit('flash', o, [0, 0, 0], { size: 1.4, jitter: 0 });
        if (Math.random() < 0.2)
          audio.play('sfx/guns', { vol: 0.5, at: f.pos, ref: 60, dur: 0.3, offset: 0.2, rate: 0.86 });
      }
    });
  if (raid.on || air.foes.length) foes(dt);
  bullets(dt);
}
// ---- the gun: looks around in the morning, fights later ----
function gunner(dt) {
  const g = deck.gun,
    r = g.who;
  if (deck.mode === 'morning') {
    const d = r && G.player.pos.distanceTo(r.position);
    if (d < 8 && Math.abs(G.player.pos.y - Y.B) < 1.5) {
      g.wantYaw = -2.62;
      g.wantPitch = 0.2;
    } else {
      g.wantYaw = -1.75 + 0.5 * Math.sin(G.time * 0.21);
      g.wantPitch = 0.3 + 0.12 * Math.sin(G.time * 0.33);
    }
  } else if (deck.mode === 'escape') {
    let best = null,
      bd = 760;
    for (const f of air.foes)
      if (!f.dead) {
        const d = f.pos.distanceTo(g.root.position);
        if (d < bd && f.pos.x > -260) {
          bd = d;
          best = f;
        }
      }
    if (best) {
      P.copy(best.pos).addScaledVector(best.fwd, (best.speed * bd) / 560);
      const e = g.aim(P.clone());
      g.fire = e < 0.2 && bd < 620;
      if (g.fire && bd < 330 && Math.random() < dt * 0.55 && raid.on) {
        best.life--;
        best.hp = 45;
        if (best.life <= 0) {
          kill(best, 'ray');
          raid.hits++;
        }
      }
    } else {
      g.fire = false;
      g.wantPitch = 0.6;
    }
  }
  g.update(dt);
}
// ---- the battle between the ships ----
const war = (deck.war = { on: false, t: 0, enemy: 1 });
const boomAt = (p, v, r = 1) => {
  const d = G.cam.position.distanceTo(p);
  if (d < 2600)
    audio.play(Math.random() < 0.5 ? 'sfx/bomb_sand_1' : 'sfx/bomb_sand_2', {
      vol: (v * 0.6) / (1 + d / 500),
      rate: 0.7 * r + Math.random() * 0.2,
      delay: Math.min(3, d / 420),
      cut: 260 + 90000 / (d + 60), // only the rolling is left of guns that far away
    });
};
export const column = (p, s = 1) => {
  for (let i = 0; i < 9; i++)
    G.fx.emit(
      'spray',
      V(p.x + rnd(2.5 * s), SEA + 1, p.z + rnd(2.5 * s)),
      [rnd(3), (13 + Math.random() * 15) * s, rnd(3)],
      { n: 2, size: 4.4 * s, life: 1.9, a: 0.75, color: [0.84, 0.88, 0.9], jitter: 1.5 },
    );
};
function fighting(dt) {
  if (!war.on) return;
  const { fleet } = G.ship,
    foesOn = fleet.foes.filter((s) => s.visible),
    bear = (s, p) => wrap(Math.atan2(-(p.x - s.position.x), -(p.z - s.position.z)) - s.rotation.y);
  fleet.group.updateWorldMatrix(true, false);
  for (const s of [...fleet.escorts, ...foesOn]) {
    const mine = s.name?.startsWith('escort');
    if (s.sunk || !s.visible) continue;
    s.gun ??= { t: 1 + Math.random() * 5, aa: Math.random() * 3, to: null };
    const g = s.gun;
    if (!g.to || !g.to.visible || Math.random() < dt * 0.05)
      g.to = mine ? pick(foesOn) : pick([...fleet.escorts, null]);
    const goal = g.to?.position ?? P.set(-300, 0, -200);
    if (s.turrets) {
      let moved = false;
      const b = bear(s, goal);
      s.aim.forEach((a) => {
        const e = clamp(wrap(b - a[0]), -0.4 * dt, 0.4 * dt);
        if (Math.abs(e) > 1e-4) {
          a[0] += e;
          moved = true;
        }
      });
      if (moved) fleet.setTurrets(s);
    }
    if ((g.t -= dt) < 0) {
      g.t = (mine ? 3.2 : 4) + Math.random() * 5;
      s.updateWorldMatrix(true, false);
      const guns = s.model.guns,
        n = Math.min(guns.length, 2 + Math.floor(Math.random() * 2));
      for (let j = 0; j < n; j++) {
        const i = Math.floor(Math.random() * guns.length),
          [z, y] = guns[i],
          a = s.aim ? s.aim[i][0] : 0,
          big = s.L > 80;
        const m =
          s.model.guns[i].length === 3 && s.turrets
            ? V(-Math.sin(a) * 7.4, y + 2.4, z - Math.cos(a) * 7.4)
            : V(s.model.guns[i][0] || 0, s.model.guns[i][1], s.model.guns[i][2]);
        const w = s.localToWorld(m);
        setTimeout(() => {
          if (!war.on) return;
          G.fx.emit('flash', w, [0, 0, 0], { size: big ? 22 : 11, jitter: 0, life: 1.7 });
          G.fx.emit('puff', w, [rnd(3), 2, rnd(3)], {
            n: 3,
            size: big ? 9 : 5,
            a: 0.4,
            life: 2.6,
            color: [0.56, 0.52, 0.5],
            jitter: 2,
          });
          if (!j) boomAt(w, big ? 1.1 : 0.8, big ? 0.8 : 1.15);
        }, j * 190);
      }
      const tgt = g.to ? g.to.position : V(-60, 0, rnd(90));
      setTimeout(
        () => war.on && column(V(tgt.x + rnd(26) + (rnd() > 0 ? 24 : -24), 0, tgt.z + rnd(60)), s.L > 80 ? 1.5 : 1.1),
        1500,
      );
    }
    // light guns against aircraft
    if (mine && (g.aa -= dt) < 0) {
      let best = null,
        bd = 900;
      for (const f of air.foes)
        if (!f.dead) {
          const d = f.pos.distanceTo(s.getWorldPosition(W));
          if (d < bd) {
            bd = d;
            best = f;
          }
        }
      if (!best || air.shots.length > 90) {
        g.aa = 0.5;
        continue;
      }
      g.burst = (g.burst ?? 0) - 1;
      if (g.burst < 0) {
        g.burst = 9;
        g.aa = 0.9 + Math.random() * 1.4;
        g.gun = pick(s.model.aa);
        continue;
      }
      g.aa = 0.1;
      const o = s.localToWorld(V(...g.gun));
      P.copy(best.pos)
        .addScaledVector(best.fwd, (best.speed * bd) / 640)
        .add(V(rnd(bd * 0.03), rnd(bd * 0.03), rnd(bd * 0.03)));
      shoot(o, P.clone().sub(o).normalize(), 640, false, 1.7);
      air.shots.at(-1).pal = true;
      if (Math.random() < 0.16 && bd < 700) {
        const p = best.pos.clone().add(V(rnd(38), rnd(26), rnd(38))),
          now = G.scene;
        setTimeout(() => G.scene === now && flak(p), 500);
      }
    }
  }
}
export function flak(p, k = 1) {
  G.fx.emit('flash', p, [0, 0, 0], { size: 3.4 * k, jitter: 0 });
  G.fx.emit('black', p, [0, 0.6, 0], {
    n: 5,
    size: 2.6 * k,
    spread: 1.6,
    life: 1.9,
    a: 0.62,
    color: [0.09, 0.085, 0.08],
    jitter: 1.6,
  });
  const d = G.cam.position.distanceTo(p);
  audio.play('sfx/explosion_air', {
    vol: 0.5 * k,
    at: p,
    ref: 60,
    rate: 1.25 + Math.random() * 0.3,
    delay: Math.min(1.5, d / 700),
  });
}
// Warships come out of the fog, on the bearings that were just marked and in between. They come bows on, straight at us.
// Bearing from the port beam (0) round to dead ahead (90), and how far off they stop closing fast.
const FOES = [
    [15, 300],
    [40, 268],
    [70, 262],
    [27, 365],
    [55, 345],
    [84, 330],
    [3, 380],
    [48, 440],
    [76, 420],
    [62, 480],
  ],
  RUN = 230;
deck.enemies = (on, t = 0) =>
  G.ship.fleet.foes.forEach((s, i) => {
    s.visible = on;
    if (!on) return;
    const [bearing, d] = FOES[i],
      a = ((90 - bearing) * Math.PI) / 180,
      x = -Math.sin(a),
      z = -Math.cos(a);
    s.to = [x * d, z * d];
    s.from = [x * (d + RUN), z * (d + RUN)];
    s.rotation.y = a + Math.PI; // the bow is at -z
    Object.assign(s, { k: t ? 0 : 1, late: t ? i * 0.45 : 0, time: t || 1, power: 0.55 });
    [s.position.x, s.position.z] = t ? s.from : s.to;
  });
const closing = (dt) => {
  for (const s of G.ship.fleet.foes)
    if (s.visible) {
      if (s.k < 1 && (s.late -= dt) <= 0) {
        s.k = Math.min(1, s.k + dt / s.time);
        const e = 1 - (1 - s.k) ** 2;
        s.position.x = s.from[0] + (s.to[0] - s.from[0]) * e;
        s.position.z = s.from[1] + (s.to[1] - s.from[1]) * e;
      }
      s.foam.material.uniforms.power.value = 0.5 + 0.5 * (1 - s.k); // the bow wave falls together when they slow down
    }
};
export function deckTick(dt) {
  if (!deck.ready) return;
  const fly = air.mode === 'fly' || air.mode === 'gone';
  closing(dt);
  fighting(dt);
  if (fly) return;
  gunner(dt);
  if (deck.mode === 'escape') {
    if (deck.loose) sliding(dt);
    raiding(dt);
  }
  if (deck.mode === 'morning' && G.people.art && !G.people.art.hidden) {
    const p = G.people.art.position,
      d = G.cam.position.distanceTo(p);
    if (d < 16 && Math.sin(G.time * 0.7) > -0.3 && (deck.tick = (deck.tick ?? 0) - dt) < 0) {
      deck.tick = 0.6;
      audio.noise({ t: 0.05, f: 3600, q: 3, vol: 0.05 / (1 + d / 6) });
    }
  }
}
deck.off = () => {
  deck.mode = 'off';
  deck.loose = false;
  war.on = false;
  deck.attack(false);
  for (const p of planes) solid(p, false);
  blocks.delete('gun');
  if (deck.gun) {
    deck.gun.fire = false;
    deck.gun.who = null;
  }
  if (G.ship.fleet) for (const s of G.ship.fleet.foes) s.visible = false;
};
