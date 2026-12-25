// Builds the whole ship: cabin, passageways, mess deck, ladders, side walkway, island and command center in one connected piece.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, V, rnd, roundRect } from './kit.mjs';
import { loadProp } from './props.mjs';
import { galley, berth, tower, watch, home } from './more.mjs';
import { ROOMS, DOORS, SHUT, WINDOWS, REDS, LADDERS, HATCHES, LAMPS, ITEMS, PASS, Y } from '../../src/ship/plan.js';
const c = (h) => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2);
export const LOOK = {
  cabin: { up: c(0xd8d3c0), low: c(0x8b9484), deck: c(0x8a4a3c), ceil: c(0xe6e3d8), trim: c(0xc9c4b0) },
  corridor: { up: c(0xd5d8cd), low: c(0x74847d), deck: c(0x7d463b), ceil: c(0xe4e5de), trim: c(0xc4c9be) },
  fore: { up: c(0xd5d8cd), low: c(0x74847d), deck: c(0x7d463b), ceil: c(0xe4e5de), trim: c(0xc4c9be) },
  mess: { up: c(0xdcd8c6), low: c(0x7f8f86), deck: c(0x6d6a5c), ceil: c(0xe8e6dc), trim: c(0xc8c8b8) },
  vest: { up: c(0xc9cfc8), low: c(0x6a7a78), deck: c(0x4f5a5e), ceil: c(0xdadcd6), trim: c(0xb6beb6) },
  pass: { up: c(0xc6cbc2), low: c(0x6f7a72), deck: c(0x575d5c), ceil: c(0xd6d8d0), trim: c(0xb4bab0) },
  lobby: { up: c(0xa9b7ac), low: c(0x566a60), deck: c(0x50595d), ceil: c(0xc4cdc4), trim: c(0x8fa297) },
  command: { up: c(0x93a79a), low: c(0x4f6259), deck: c(0x566066), ceil: c(0xb9c4ba), trim: c(0x7f9488) },
  berth: { up: c(0xcfd2c4), low: c(0x6d7f79), deck: c(0x5f6a66), ceil: c(0xe2e3da), trim: c(0xbfc4b8) },
  galley: { up: c(0xe3e2d8), low: c(0xb9c4bd), deck: c(0x744134), ceil: c(0xebe9e0), trim: c(0xced0c4) },
};
const WHITE = c(0xdedcd2),
  RED = c(0x9c2f22),
  GREY = c(0x7c858a),
  DARK = c(0x25282a),
  BRASS = [1, 1, 1],
  ONE = [1, 1, 1],
  HULL = c(0x56656d),
  HULL2 = c(0x48565e),
  DECKG = c(0x3d484e);

export async function buildShip() {
  const B = new Builder(),
    solids = [],
    { x: CX, z: CZ } = ROOMS.command;
  const at = (room, oy = ROOMS[room].y) => {
    B.room = room;
    B.oy = oy;
    B.open = !!ROOMS[room].open;
  };
  const solid = (x0, x1, z0, z1, y0 = 0, y1 = y0 + 1.9) =>
    solids.push([x0, x1, z0, z1, y0 + B.oy, y1 + B.oy].map((v) => +v.toFixed(3)));
  async function put(id, x, y, z, ry = 0, { rx = 0, rz = 0, s = 1, solid: sol, tint = ONE, matrix } = {}) {
    const p = await loadProp(id),
      m = matrix
        ? matrix.clone()
        : new THREE.Matrix4().compose(
            V(x, y, z),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
            V(s, s, s),
          ),
      v = V();
    m.premultiply(new THREE.Matrix4().makeTranslation(0, B.oy, 0));
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (const q of p.pieces) {
      const pos = new Float32Array(q.pos.length),
        nrm = new Float32Array(q.pos.length),
        col = new Float32Array(q.pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        v.fromArray(q.pos, i).applyMatrix4(m).toArray(pos, i);
        v.fromArray(q.nrm, i).applyMatrix3(nm).normalize().toArray(nrm, i);
        col.set(tint, i);
      }
      B.parts.push({
        room: q.part && B.room.startsWith('door:') ? q.part + B.room.slice(4) : B.room,
        open: B.open,
        mat: q.mat,
        prop: q,
        albedo: 0.35,
        pos,
        nrm,
        uv: q.uv,
        col,
        idx: q.idx,
        noBake: q.glass,
      });
    }
    if (sol !== false && !matrix && y < 0.6 && p.size[1] * s > 0.3) {
      const a = Math.abs(Math.cos(ry)),
        b = Math.abs(Math.sin(ry)),
        hx = ((p.size[0] * a + p.size[2] * b) * s) / 2,
        hz = ((p.size[0] * b + p.size[2] * a) * s) / 2;
      if (sol || hx > 0.12) solid(x - hx, x + hx, z - hz, z + hz);
    }
    return p;
  }
  // ---- walls, decks, overheads ----
  const holes = (room, axis, pos) => [
    ...DOORS.filter((d) => d.axis === axis && Math.abs(d.at - pos) < 0.14 && (d.a === room || d.b === room)).map(
      (d) => {
        const y = d.y - ROOMS[room].y;
        return [d.c - d.w / 2, d.c + d.w / 2, y, y + d.h + 0.02];
      },
    ),
    ...WINDOWS.filter((w) => w.room === room && w.axis === axis && Math.abs(w.at - pos) < 0.02).map((w) => [
      w.a[0],
      w.a[1],
      w.y[0],
      w.y[1],
    ]),
    ...(PASS.rooms.includes(room) && PASS.axis === axis && Math.abs(PASS.at - pos) < 0.1
      ? [[...PASS.a, ...PASS.y]]
      : []),
  ];
  // Wall stretches kept free of frames because something hangs there: [axis, at, from, to].
  const CLEAR = {
    fore: [],
    command: [
      ['z', -5.1, -5.15, -1.35],
      ['z', -5.1, 1.1, 3.4],
      ['x', 1.1, -9.2, -7.4],
      ['x', 3.4, -8.8, -5.3],
      ['z', -9.2, 1.1, 3.4],
    ],
    cabin: [
      ['z', 3.0, 1.45, 2.75],
      ['z', 7.4, 2.3, 4.45],
      ['x', 1.05, 3.1, 3.7],
      ['x', 1.05, 6.4, 7.2],
    ],
    corridor: [
      ['x', 0.95, 11.7, 12.5],
      ['x', 0.95, 13.2, 14.9],
      ['x', -0.95, 7.5, 8.9],
      ['x', -0.95, 2.6, 3.9],
      ['x', 0.95, 5.4, 6.3],
    ],
    mess: [
      ['z', 18.4, -7.4, -1.6],
      ['x', -9.4, 10.6, 16.6],
      ['z', 9.0, -7.6, -2.6],
    ],
    vest: [
      ['z', 25.2, -0.3, 1.9],
      ['z', 25.2, 2.9, 4.2],
    ],
    pass: [],
    berth: [
      ['x', -4.45, 5.5, 7.5],
      ['x', -1.05, 6.8, 8.3],
    ],
    galley: [
      ['z', 22.3, -6.2, -1.3],
      ['z', 18.5, -6.6, -2.6],
    ],
    lobby: [
      ['x', -1.9, -3.2, -1.9],
      ['x', 2.9, -2.6, -0.4],
      ['z', 1.0, 1.0, 2.6],
    ],
  };
  const RIBS = [];
  function wall(room, axis, pos, n, a0, a1, h, L, { cell = 0.13, step = 0.92, rivets = true } = {}) {
    const H = holes(room, axis, pos).filter((q) => q[1] > a0 && q[0] < a1),
      clear = CLEAR[room] || [];
    B.sheet(axis, pos, n, [a0, a1], [0, 1.05], H, 'paint', { tint: L.low, cell });
    B.sheet(axis, pos, n, [a0, a1], [1.05, h], H, 'paint', { tint: L.up, cell });
    for (let a = a0 + 0.42; a < a1 - 0.1; a += step) {
      if (
        H.some((q) => a > q[0] - 0.13 && a < q[1] + 0.13) ||
        clear.some((k) => k[0] === axis && Math.abs(k[1] - pos) < 0.02 && a > k[2] && a < k[3])
      )
        continue;
      if (
        SHUT.some((d) => d.room === room && d.axis === axis && Math.abs(d.at - pos) < 0.02 && Math.abs(d.c - a) < 0.7)
      )
        continue;
      RIBS.push([room, axis, pos, a]);
      const P = (d, y) => (axis === 'x' ? V(pos + n * d, y, a) : V(a, y, pos + n * d));
      const web = P(0.035, h / 2),
        fl = P(0.073, h / 2);
      B.box(web.x, web.y, web.z, axis === 'x' ? 0.07 : 0.012, h, axis === 'x' ? 0.012 : 0.07, 'paint', {
        tint: L.trim,
        r: 0,
        cell: 0.2,
      });
      B.box(fl.x, fl.y, fl.z, axis === 'x' ? 0.01 : 0.065, h, axis === 'x' ? 0.065 : 0.01, 'paint', {
        tint: L.trim,
        r: 0.003,
        cell: 0.2,
      });
      if (rivets)
        for (let y = 0.1; y < h; y += 0.17)
          for (const s of [-0.02, 0.02]) {
            const p = P(0.079, y);
            if (axis === 'x') p.z += s;
            else p.x += s;
            B.rivet(p, axis === 'x' ? V(n, 0, 0) : V(0, 0, n), 'paint', { tint: L.trim, r: 0.008 });
          }
    }
    const segs = H.filter((q) => q[2] < 0.1).reduce(
      (S, q) =>
        S.flatMap(([a, b]) =>
          q[1] <= a || q[0] >= b
            ? [[a, b]]
            : [
                [a, q[0] - 0.08],
                [q[1] + 0.08, b],
              ].filter(([m, k]) => k - m > 0.05),
        ),
      [[a0, a1]],
    );
    for (const [a, b] of segs) {
      const m = (a + b) / 2,
        l = b - a;
      axis === 'x'
        ? B.box(pos + n * 0.012, 0.055, m, 0.024, 0.11, l, 'paint', { tint: DARK, r: 0.004 })
        : B.box(m, 0.055, pos + n * 0.012, l, 0.11, 0.024, 'paint', { tint: DARK, r: 0.004 });
    }
  }
  for (const [name, R] of Object.entries(ROOMS)) {
    if (R.open) continue;
    at(name);
    const L = LOOK[name],
      [x0, x1] = R.x,
      [z0, z1] = R.z,
      h = R.h,
      up = HATCHES.filter((q) => q.lo === name),
      dn = HATCHES.filter((q) => q.hi === name),
      rect = (q) => [...q.x, ...q.z],
      rough =
        name === 'pass' || name === 'fore'
          ? { cell: 0.2, step: 1.38, rivets: false }
          : name === 'mess' || name === 'lobby' || name === 'galley'
            ? { cell: 0.17 }
            : {},
      fc = /mess|pass|fore/.test(name) ? 0.18 : 0.15;
    B.sheet('y', 0, 1, R.x, R.z, dn.map(rect), /command|lobby|pass|vest/.test(name) ? 'deckgrip' : 'deck', {
      tint: L.deck,
      cell: fc,
    });
    B.sheet('y', h, -1, R.x, R.z, up.map(rect), 'paint', { tint: L.ceil, cell: fc + 0.01 });
    wall(name, 'x', x0, 1, z0, z1, h, L, rough);
    wall(name, 'x', x1, -1, z0, z1, h, L, rough);
    wall(name, 'z', z0, 1, x0, x1, h, L, rough);
    wall(name, 'z', z1, -1, x0, x1, h, L, rough);
    const dep = /command|mess|galley/.test(name) ? 0.16 : 0.1;
    for (let z = z0 + 0.42; z < z1; z += /pass|fore/.test(name) ? 1.38 : 0.92) {
      const cut = up.find((q) => z > q.z[0] - 0.06 && z < q.z[1] + 0.06);
      for (const [a, b] of cut
        ? [
            [x0, cut.x[0] - 0.03],
            [cut.x[1] + 0.03, x1],
          ]
        : [[x0, x1]]) {
        B.box((a + b) / 2, h - dep / 2, z, b - a, dep, 0.014, 'paint', { tint: L.ceil, r: 0, cell: 0.2 });
        B.box((a + b) / 2, h - dep, z, b - a, 0.012, 0.07, 'paint', { tint: L.ceil, r: 0.003, cell: 0.2 });
      }
    }
  }
  // Hatch trunks between decks, with a raised lip above.
  for (const q of HATCHES) {
    const lo = ROOMS[q.lo],
      y0 = lo.y + lo.h,
      y1 = q.y,
      L = LOOK[q.lo];
    at(q.hi, 0);
    const o = { tint: L.trim, cell: 0.2 };
    B.sheet('x', q.x[0], 1, q.z, [y0, y1], [], 'paint', o);
    B.sheet('x', q.x[1], -1, q.z, [y0, y1], [], 'paint', o);
    B.sheet('z', q.z[0], 1, q.x, [y0, y1], [], 'paint', o);
    B.sheet('z', q.z[1], -1, q.x, [y0, y1], [], 'paint', o);
    const mz = (q.z[0] + q.z[1]) / 2,
      lz = q.z[1] - q.z[0],
      mx = (q.x[0] + q.x[1]) / 2,
      lx = q.x[1] - q.x[0],
      head = LADDERS.find((l) => l.hi === q.hi && Math.abs(l.x - mx) < 0.2 && l.y1 === q.y),
      dir = Math.sign(head.z1 - head.z0),
      far = dir > 0 ? q.z[0] : q.z[1];
    for (const s of [0, 1])
      B.box(q.x[s] + (s ? 0.02 : -0.02), y1 + 0.06, mz, 0.04, 0.13, lz + 0.06, 'paint', {
        tint: c(0xc9a227),
        r: 0.006,
      });
    B.box(mx, y1 + 0.06, far - dir * 0.02, lx + 0.06, 0.13, 0.04, 'paint', { tint: c(0xc9a227), r: 0.006 });
    railing(
      [
        [q.x[0] - 0.03, y1, head.z1 - dir * 0.05],
        [q.x[0] - 0.03, y1, far - dir * 0.03],
        [q.x[1] + 0.03, y1, far - dir * 0.03],
        [q.x[1] + 0.03, y1, head.z1 - dir * 0.05],
      ],
      { solidW: 0.02 },
    );
  }
  // ---- open doorways: rounded steel coaming ----
  for (const d of DOORS) {
    const inner = ROOMS[d.b].open || d.a === 'command' || d.id === 'cabin' || d.id === 'pass' ? d.a : d.b;
    at(inner, d.y);
    if (d.sill) B.room = 'frame:' + d.id;
    B.open = !!(ROOMS[d.a].open || ROOMS[d.b].open);
    const trim = LOOK[inner].trim;
    if (!d.sill) {
      const D = 0.24,
        j = 0.09,
        bx = (u, y, a, h, b, mat, o) =>
          d.axis === 'x' ? B.box(d.at, y, d.c + u, a, h, b, mat, o) : B.box(d.c + u, y, d.at, b, h, a, mat, o);
      for (const s of [-1, 1]) {
        bx(s * (d.w / 2 + j / 2 - 0.02), d.h / 2, D, d.h, j, 'paint', { tint: trim, r: 0.012, cell: 0.16 });
        for (const t of [0, 1])
          bx(s * (d.w / 2 - 0.07 + t * 0.045), d.h - 0.02 - t * 0.09, 0.012, 0.1, 0.14 - t * 0.08, 'paint', {
            tint: trim,
            r: 0,
          });
      }
      bx(0, d.h + 0.05, D, 0.12, d.w + j * 2 - 0.04, 'paint', { tint: trim, r: 0.012, cell: 0.16 });
      bx(0, 0.004, D, 0.01, d.w, 'steel', { r: 0, cell: 0.3 });
      continue;
    }
    const s = roundRect(d.w + 0.26, d.h + 0.13, 0.2, 0);
    s.holes.push(roundRect(d.w - 0.04, d.h - d.sill - 0.02, 0.2, d.sill));
    const dep = 0.2,
      m = new THREE.Matrix4();
    if (d.axis === 'x') m.makeRotationY(Math.PI / 2).setPosition(d.at - dep / 2, 0, d.c);
    else m.makeTranslation(d.c, 0, d.at - dep / 2);
    B.shape(s, dep, m, 'paint', { tint: trim, curve: 6 });
    const rim = roundRect(d.w + 0.03, d.h - d.sill + 0.05, 0.21, d.sill - 0.035);
    rim.holes.push(roundRect(d.w - 0.045, d.h - d.sill - 0.025, 0.2, d.sill + 0.002));
    const m2 = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.022));
    B.shape(rim, dep + 0.044, m2, 'paint', { tint: c(0x9aa39a), curve: 6 });
    const tr = d.axis === 'x' ? [0.23, 0.006, d.w - 0.2] : [d.w - 0.2, 0.006, 0.23];
    B.box(d.axis === 'x' ? d.at : d.c, d.sill + 0.003, d.axis === 'x' ? d.c : d.at, ...tr, 'brass', { r: 0 });
  }
  // Door leaves hang on a hinge and are baked wide open; the game swings them. See LEAVES in plan.js for the hinge data.
  for (const d of DOORS) {
    if (!d.leaf) continue;
    const { hinge: h, into: k, open } = d.leaf;
    at(k > 0 ? d.b : d.a, d.y);
    B.room = 'door:' + d.id;
    const face = d.axis === 'x' ? (k > 0 ? 0 : Math.PI) : k > 0 ? -Math.PI / 2 : Math.PI / 2,
      closed = new THREE.Matrix4()
        .makeRotationY(face)
        .setPosition(d.axis === 'x' ? d.at + k * 0.17 : d.c, 0.1, d.axis === 'x' ? d.c : d.at + k * 0.17),
      H =
        d.axis === 'x'
          ? V(d.at + k * 0.12, 0, d.c + h * (d.w / 2 + 0.06))
          : V(d.c + h * (d.w / 2 + 0.06), 0, d.at + k * 0.12);
    await put('door', 0, 0, 0, 0, {
      matrix: new THREE.Matrix4()
        .makeTranslation(H.x, 0, H.z)
        .multiply(new THREE.Matrix4().makeRotationY(open))
        .multiply(new THREE.Matrix4().makeTranslation(-H.x, 0, -H.z))
        .multiply(closed),
    });
  }
  for (const d of SHUT) {
    at(d.room);
    if (d.axis === 'x') await put('door', d.at + d.face * 0.1, 0.12, d.c, d.face > 0 ? 0 : Math.PI, { solid: false });
    else await put('door', d.c, 0.12, d.at + d.face * 0.1, (-Math.PI / 2) * d.face, { solid: false });
  }
  // Things that stay objects of their own in the game.
  const item = async (id, f) => {
    const r = B.room;
    B.room = 'item:' + id;
    await f(ITEMS[id].p);
    B.room = r;
  };

  // ---- shared fittings ----
  const lampDown = async (x, y, z, ry = 0) => {
    await put('lamp', x, y, z, ry, { rx: Math.PI / 2, solid: false });
  };
  const speaker = (x, y, z, ry) => {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    B.box(0, 0, 0.06, 0.3, 0.3, 0.12, 'paint', { tint: GREY, matrix: m, r: 0.014, cell: 0.1 });
    for (const r of [0.115, 0.088, 0.06, 0.032]) {
      const g = new THREE.TorusGeometry(r, 0.0065, 6, 28);
      g.translate(0, 0, 0.123);
      B.add(g, 'steel', { matrix: m, tint: DARK });
    }
    B.cyl(V(0, 0, 0.115), V(0, 0, 0.122), 0.122, 'black', { matrix: m, seg: 24 });
    B.pipe(
      [
        [0, 0.15, 0.05],
        [0, 0.32, 0.05],
      ],
      0.012,
      'steel',
      { matrix: m },
    );
  };
  const lantern = (p) => {
    const [x, y, z] = p;
    B.box(x, y + 0.085, z, 0.13, 0.05, 0.13, 'paint', { tint: RED, r: 0.01, cell: 0.07 });
    B.cyl(V(x, y - 0.07, z), V(x, y + 0.06, z), 0.05, 'redglass', { seg: 14 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      B.pipe(
        [
          [x + Math.cos(a) * 0.058, y + 0.06, z + Math.sin(a) * 0.058],
          [x + Math.cos(a) * 0.058, y - 0.05, z + Math.sin(a) * 0.058],
          [x, y - 0.09, z],
        ],
        0.004,
        'steel',
        { seg: 5, bend: 0.03 },
      );
    }
    B.cyl(V(x, y + 0.11, z), V(x, y + 0.3, z), 0.012, 'steel');
  };
  const sign = (tex, x, y, z, w, h, ry) => {
    const u = V(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(w),
      axis = Math.abs(Math.sin(ry)) > 0.9 ? 'x' : 'z',
      [off, along] = axis === 'x' ? [x, z] : [z, x];
    for (const [room, ax, pos, a] of RIBS)
      if (room === B.room && ax === axis && Math.abs(pos - off) < 0.07 && Math.abs(a - along) < w / 2 + 0.03)
        console.warn(`the sign ${tex} in ${room} is crossed by the frame at ${a.toFixed(2)}`);
    B.quad(V(x, y - h / 2, z).addScaledVector(u, -0.5), u, V(0, h, 0), 'tex:' + tex, { uv: 'own', cell: 0.3 });
  };
  const valve = (x, y, z, axis, r = 0.075, tint = RED) => {
    const n = V(...axis),
      q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n),
      m = new THREE.Matrix4().compose(V(x, y, z), q, V(1, 1, 1)),
      g = new THREE.TorusGeometry(r, 0.009, 8, 24);
    g.translate(0, 0, 0.09);
    B.add(g, 'paint', { matrix: m, tint });
    for (const a of [0, 1.047, 2.094])
      B.box(0, 0, 0.09, r * 2, 0.012, 0.008, 'paint', { rot: [0, 0, a], matrix: m, tint, r: 0 });
    B.cyl(V(0, 0, 0), V(0, 0, 0.1), 0.011, 'steel', { matrix: m });
    B.cyl(V(0, 0, -0.02), V(0, 0, 0.04), 0.03, 'steel', { matrix: m });
  };
  const bundle = (pts, n, r, mat, tint) => {
    const v = pts.find((p, k) => k && Math.hypot(p[0] - pts[k - 1][0], p[2] - pts[k - 1][2]) > 0.05),
      onZ = !v && [CZ[1], ROOMS.lobby.z[0], ROOMS.vest.z[1]].some((z) => Math.abs(pts[0][2] - z) < 0.15);
    let ld = null;
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * r * 2.3;
      B.pipe(
        pts.map(([x, y, z], k) => {
          const a = pts[k + 1] || pts[k],
            b = pts[k - 1] || pts[k],
            h0 = Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.02,
            dx = h0 ? a[0] - b[0] : ld ? ld[0] : onZ ? 1 : 0,
            dz = h0 ? a[2] - b[2] : ld ? ld[1] : onZ ? 0 : 1,
            l = Math.hypot(dx, dz) || 1;
          if (h0) ld = [dx, dz];
          const s = h0 || ld ? [dz / l, -dx / l] : [dx / l, dz / l];
          return [x + s[0] * o, y + Math.sin(i * 7.3) * r * 0.4, z + s[1] * o];
        }),
        r,
        mat,
        { tint: tint || (i % 4 === 1 ? c(0x5a5f58) : DARK), seg: 6 },
      );
    }
  };
  // Guard rail along points [x, y, z] (y = deck). Posts every metre, three rails.
  function railing(pts, { h = 0.95, tint = c(0xb9bdb6), solidW = 0.04, post = 1.0, chain = false } = {}) {
    for (let i = 1; i < pts.length; i++) {
      const a = V(...pts[i - 1]),
        b = V(...pts[i]),
        d = b.clone().sub(a),
        l = d.length(),
        n = Math.max(1, Math.round(l / post));
      for (const y of [h, h * 0.62, h * 0.3])
        B.pipe(
          [
            [a.x, a.y + y, a.z],
            [b.x, b.y + y, b.z],
          ],
          y === h ? 0.02 : chain ? 0.008 : 0.013,
          'paint',
          { tint, seg: 7 },
        );
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const p = a.clone().addScaledVector(d, k / n);
        B.cyl(p, p.clone().setY(p.y + h), 0.02, 'paint', { tint, seg: 8 });
        B.cyl(p, p.clone().setY(p.y + 0.02), 0.045, 'paint', { tint, seg: 8 });
      }
      solids.push(
        [
          Math.min(a.x, b.x) - solidW,
          Math.max(a.x, b.x) + solidW,
          Math.min(a.z, b.z) - solidW,
          Math.max(a.z, b.z) + solidW,
          a.y + B.oy,
          a.y + B.oy + 1.2,
        ].map((v) => +v.toFixed(3)),
      );
    }
  }
  // Steep ship's ladder: channel stringers, grip treads, pipe rails. Absolute heights.
  function shipLadder({ x, w, z0, z1, y0, y1 }, tint = c(0x6a7478)) {
    const dy = y1 - y0,
      dz = z1 - z0,
      dir = Math.sign(dz),
      L = Math.hypot(dy, dz),
      a = Math.atan2(dz, dy),
      n = Math.round(dy / 0.235);
    for (const s of [-1, 1]) {
      const px = x + s * (w / 2 + 0.015);
      B.box(px, (y0 + y1) / 2, (z0 + z1) / 2, 0.025, L + 0.08, 0.17, 'paint', {
        tint,
        rot: [a, 0, 0],
        r: 0.004,
        cell: 0.2,
      });
      B.pipe(
        [
          [px, y0 + 0.02, z0 - dir * 0.12],
          [px, y0 + 0.86, z0 - dir * 0.12],
          [px, y1 + 0.93, z1 - dir * 0.06],
          [px, y1 + 0.93, z1 + dir * 0.5],
          [px, y1, z1 + dir * 0.5],
        ],
        0.019,
        'steel',
        { bend: 0.12 },
      );
      for (const t of [0.33, 0.66])
        B.cyl(V(px, y0 + dy * t, z0 + dz * t), V(px, y0 + dy * t + 0.9, z0 + dz * t), 0.013, 'steel', { seg: 8 });
    }
    for (let i = 1; i < n; i++) {
      const t = i / n;
      B.box(x, y0 + dy * t, z0 + dz * t, w, 0.028, 0.2, 'deckgrip', { tint: c(0x565f63), r: 0.005, cell: 0.18 });
      B.box(x, y0 + dy * t + 0.004, z0 + dz * t - dir * 0.095, w, 0.034, 0.016, 'brass', { r: 0.003, cell: 0.3 });
    }
  }
  for (const l of LADDERS) {
    at(l.lo, 0);
    B.open = l.lo === 'side';
    shipLadder(l, l.lo === 'side' ? HULL2 : undefined);
  }
  for (const r of REDS) {
    at(r.room);
    lantern(r.p);
  }

  const mug = (x, y, z, tint = WHITE) => {
    B.lathe(
      [
        [0, 0],
        [0.034, 0],
        [0.038, 0.006],
        [0.038, 0.085],
        [0.035, 0.085],
        [0.034, 0.008],
        [0, 0.008],
      ],
      x,
      y,
      z,
      'enamel',
      { tint, seg: 14 },
    );
    const g = new THREE.TorusGeometry(0.024, 0.005, 6, 12, 3.3);
    g.rotateZ(-1.6).translate(0.037, 0.044, 0);
    g.rotateY(x * 40).translate(x, y, z);
    B.add(g, 'enamel', { tint });
  };
  // ---- cabin ----
  at('cabin');
  {
    const x0 = 2.34,
      x1 = 4.36,
      z0 = 6.55,
      z1 = 7.34,
      tube = (a, b) => B.pipe([a, b], 0.021, 'paint', { tint: c(0xb9bdb6), seg: 10 });
    for (const x of [x0, x1]) for (const z of [z0, z1]) tube([x, 0, z], [x, 2.42, z]);
    for (const y of [0.42, 1.42]) {
      for (const z of [z0, z1]) tube([x0, y, z], [x1, y, z]);
      for (const x of [x0, x1]) tube([x, y, z0], [x, y, z1]);
      tube([x0, y + 0.3, z0], [x0, y + 0.3, z1]);
      bunk(B, (x0 + x1) / 2, y + 0.02, (z0 + z1) / 2, x1 - x0 - 0.06, z1 - z0 - 0.05, y > 1);
    }
    B.pipe(
      [
        [2.62, 0.42, 6.53],
        [2.62, 1.42, 6.53],
      ],
      0.014,
      'steel',
      {},
    );
    B.pipe(
      [
        [2.9, 0.42, 6.53],
        [2.9, 1.42, 6.53],
      ],
      0.014,
      'steel',
      {},
    );
    for (const y of [0.68, 0.93, 1.18])
      B.pipe(
        [
          [2.62, y, 6.53],
          [2.9, y, 6.53],
        ],
        0.012,
        'steel',
        {},
      );
    solid(x0, x1, z0, z1);
  }
  await put('desk', 4.12, 0, 5.3, -Math.PI / 2);
  await put('chair', 3.5, 0, 5.18, Math.PI / 2 + 0.35);
  const dt = 0.765;
  await put('banker', 4.2, dt, 4.84, -Math.PI / 2 - 0.3, { solid: false });
  B.room = 'item:frame';
  await put('frame', 4.26, dt, 5.72, Math.PI - 0.3, { solid: false });
  {
    // Slip a photo into the frame: lay it on the frame's largest forward-facing panel.
    const f = await loadProp('frame'),
      T = [];
    for (const q of f.pieces)
      for (let i = 0; i < q.idx.length; i += 3) {
        const [a, b, d] = [0, 1, 2].map((k) => V().fromArray(q.pos, q.idx[i + k] * 3)),
          n = b.clone().sub(a).cross(d.clone().sub(a)),
          area = n.length() / 2;
        if (n.x > area * 1.6) T.push({ area, n: n.normalize(), a, b, d });
      }
    T.sort((p, q) => q.area - p.area);
    const top = T.filter((q) => q.area > T[0].area * 0.6 && q.n.dot(T[0].n) > 0.995),
      box = new THREE.Box3();
    top.forEach((q) => [q.a, q.b, q.d].forEach((p) => box.expandByPoint(p)));
    const n = top[0].n,
      up = V(0, 1, 0).addScaledVector(n, -n.y).normalize(),
      right = up.clone().cross(n),
      mid = box.getCenter(V()).addScaledVector(n, 0.0015),
      h = Math.min(0.17, (box.max.y - box.min.y) * 0.98),
      w = h * 0.8,
      m = new THREE.Matrix4().makeRotationY(Math.PI - 0.3).setPosition(4.26, dt, 5.72);
    console.log(
      'photo',
      h.toFixed(3),
      mid
        .toArray()
        .map((v) => v.toFixed(3))
        .join(),
    );
    const g = new THREE.PlaneGeometry(w, h, 2, 2);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, n).setPosition(mid));
    B.add(g, 'tex:family', { matrix: m, uv: 'own' });
  }
  B.room = 'cabin';
  await put('books', 4.32, dt, 5.12, -Math.PI / 2, { solid: false });
  await put('compass', 3.98, dt, 5.62, -1.1, { solid: false });
  await item('lighter', () => put('lighter', 3.92, dt + 0.0357, 5.0, 0.6, { solid: false }));
  await item('lid', (p) => put('lid', 3.92, dt + 0.0357, 5.0, 0.6, { solid: false }));
  await put('jug', 4.28, dt, 5.92, -2.4, { solid: false });
  for (const [x, z, r, y] of [
    [4.05, 5.34, -1.74, 0],
    [4.0, 5.3, -1.42, 0.002],
  ]) {
    const m = new THREE.Matrix4().makeRotationY(r).setPosition(x, dt + 0.003 + y, z),
      g = new THREE.PlaneGeometry(0.2, 0.28, 2, 3);
    g.rotateX(-Math.PI / 2);
    B.add(g, y ? 'tex:letter' : 'paper', { matrix: m, uv: 'own' });
  }
  for (let i = 0; i < 3; i++) locker(B, 3.18 + i * 0.44, 0, 3.24, i);
  solid(2.95, 4.3, 3.0, 3.5);
  await put('crate', 1.72, 0, 7.08, 0.04);
  await put('suitcase', 3.1, 0, 6.98, 0.1, { rx: 0, solid: false });
  await put('boots', 3.75, 0, 6.72, 2.9, { solid: false });
  await put('lifejacket', 1.09, 1.5, 6.3, Math.PI / 2, { solid: false });
  B.pipe(
    [
      [1.05, 1.86, 6.3],
      [1.13, 1.86, 6.3],
      [1.13, 1.9, 6.3],
    ],
    0.008,
    'brass',
    { bend: 0.02 },
  );
  speaker(2.2, 2.0, 3.02, 0);
  sign('photo', 2.42, 1.42, 3.012, 0.44, 0.31, 0);
  sign('calendar', 1.7, 1.5, 3.012, 0.3, 0.42, 0);
  await lampDown(2.75, 2.31, 5.3, Math.PI / 2);
  B.pipe(
    [
      [4.28, 2.24, 3.0],
      [4.28, 2.24, 7.4],
    ],
    0.05,
    'paint',
    { tint: WHITE, flange: 1.6 },
  );
  B.pipe(
    [
      [4.13, 2.28, 3.0],
      [4.13, 2.28, 7.4],
    ],
    0.028,
    'paint',
    { tint: WHITE, flange: 2.2 },
  );
  B.pipe(
    [
      [1.6, 2.26, 3.0],
      [1.6, 2.26, 7.4],
    ],
    0.035,
    'paint',
    { tint: RED, flange: 2 },
  );
  valve(1.6, 2.22, 4.6, [0, -1, 0]);
  bundle(
    [
      [2.2, 2.29, 3.0],
      [2.2, 2.29, 7.4],
    ],
    5,
    0.011,
    'cable',
  );
  B.pipe(
    [
      [2.75, 2.36, 5.1],
      [2.75, 2.36, 3.0],
    ],
    0.011,
    'steel',
  );
  // wash corner, keepsakes, Sinan's paper air force
  B.box(1.075, 1.55, 3.4, 0.03, 0.5, 0.36, 'steel', { r: 0.008 });
  B.quad(V(1.0915, 1.325, 3.56), V(0, 0, -0.32), V(0, 0.45, 0), 'mirror', { cell: 0.2 });
  B.box(1.13, 1.23, 3.4, 0.15, 0.014, 0.4, 'steel', { r: 0.004 });
  B.lathe(
    [
      [0, -0.11],
      [0.09, -0.1],
      [0.155, -0.03],
      [0.165, 0],
      [0.2, 0.004],
      [0.2, -0.03],
      [0.17, -0.05],
      [0.1, -0.13],
      [0, -0.14],
    ].reverse(),
    1.28,
    0.86,
    3.4,
    'enamel',
    { tint: WHITE, seg: 28 },
  );
  B.box(1.1, 0.83, 3.4, 0.1, 0.16, 0.44, 'enamel', { tint: WHITE, r: 0.02 });
  for (const s of [-0.09, 0.09]) {
    B.pipe(
      [
        [1.1, 0.9, 3.4 + s],
        [1.1, 0.96, 3.4 + s],
        [1.19, 0.96, 3.4 + s * 0.8],
      ],
      0.009,
      'brass',
    );
    B.cyl(V(1.1, 0.96, 3.4 + s), V(1.1, 0.985, 3.4 + s), 0.018, 'brass', { seg: 8 });
  }
  B.pipe(
    [
      [1.28, 0.74, 3.4],
      [1.28, 0.48, 3.4],
      [1.05, 0.44, 3.4],
    ],
    0.018,
    'steel',
  );
  mug(1.12, 1.24, 3.29);
  solid(1.05, 1.42, 3.12, 3.62);
  B.box(1.075, 1.02, 3.1, 0.03, 0.46, 0.17, 'canvas', { tint: c(0xd6d0bd), r: 0.01 });
  await put('ukulele', 1.06, 1.42, 6.86, Math.PI / 2, { rz: 0.1, solid: false });
  await put('chess', 1.62, 0.44, 7.08, 0.12, { solid: false });
  await item('pawn', (p) => put('pawn', ...p, 0.12, { solid: false }));
  await item('ball', () => put('baseball', 4.02, dt, 5.86, 0, { solid: false }));
  B.box(1.056, 1.32, 5.0, 0.014, 0.12, 0.08, 'brass', { r: 0.003 });
  for (const s of [-0.045, 0.045]) B.cyl(V(1.06, 1.32 + s, 5.0), V(1.066, 1.32 + s, 5.0), 0.005, 'steel', { seg: 6 });
  await item('lever', () => B.cyl(V(1.062, 1.32, 5.0), V(1.094, 1.298, 5.0), 0.0065, 'black', { seg: 10, r2: 0.0085 }));
  B.pipe(
    [
      [1.07, 1.38, 5.0],
      [1.07, 2.33, 5.0],
      [1.5, 2.36, 5.0],
      [2.75, 2.36, 5.0],
      [2.75, 2.36, 5.2],
    ],
    0.009,
    'steel',
  );
  await put('clockA', 4.27, dt, 5.42, -Math.PI / 2 + 0.25, { solid: false });
  await put('binocs', 3.2, 1.9, 3.2, 0.6, { solid: false });
  B.box(3.35, 0.008, 5.95, 1.35, 0.014, 0.62, 'wool', { tint: c(0x33495c), r: 0.004, cell: 0.08 });
  for (const s of [-0.56, -0.48, 0.48, 0.56])
    B.box(3.35 + s, 0.016, 5.95, 0.035, 0.004, 0.6, 'wool', { tint: c(0xc8bda0), r: 0, cell: 0.1 });
  for (const [x, y, z, r, p] of [
    [2.0, 1.86, 6.0, 0.5, 0.25],
    [2.55, 1.98, 5.9, 2.2, -0.15],
    [1.75, 2.02, 5.35, 3.9, 0.1],
  ]) {
    const m = new THREE.Matrix4().compose(
        V(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(p, r, 0.1, 'YXZ')),
        V(1, 1, 1),
      ),
      g = new THREE.BufferGeometry(),
      P = [
        [0, 0, -0.13],
        [-0.085, 0.012, 0.1],
        [-0.012, 0, 0.1],
        [0, 0, -0.13],
        [0.012, 0, 0.1],
        [0.085, 0.012, 0.1],
        [0, 0, -0.13],
        [-0.012, 0, 0.1],
        [0, -0.045, 0.1],
        [0, 0, -0.13],
        [0, -0.045, 0.1],
        [0.012, 0, 0.1],
      ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
    g.computeVertexNormals();
    B.add(g, 'paper', { matrix: m });
    B.cyl(V(x, y, z), V(x, 2.42, z), 0.0012, 'black', { seg: 4 });
  }

  // ---- main passageway (deck A) ----
  {
    at('corridor');
    const z0 = 1.6,
      z1 = 22.9;
    B.pipe(
      [
        [-0.8, 2.24, z0],
        [-0.8, 2.24, z1],
      ],
      0.062,
      'paint',
      { tint: WHITE, flange: 1.84 },
    );
    B.pipe(
      [
        [-0.64, 2.27, z0],
        [-0.64, 2.27, z1],
      ],
      0.034,
      'paint',
      { tint: WHITE, flange: 2.3 },
    );
    B.pipe(
      [
        [-0.56, 2.28, z0],
        [-0.56, 2.28, z1],
      ],
      0.02,
      'copper',
      { flange: 2.76 },
    );
    B.pipe(
      [
        [-0.87, 2.24, 3.3],
        [-0.88, 2.1, 3.3],
        [-0.88, 1.15, 3.3],
      ],
      0.034,
      'paint',
      { tint: RED },
    );
    valve(-0.88, 1.25, 3.3, [1, 0, 0], 0.085);
    B.cyl(V(-0.88, 1.05, 3.3), V(-0.88, 1.17, 3.3), 0.05, 'brass');
    hose(B, -0.86, 1.3, 2.75);
    bundle(
      [
        [0.42, 2.3, z0],
        [0.42, 2.3, 19.6],
      ],
      9,
      0.0125,
      'cable',
    );
    B.box(0.42, 2.32, 19.68, 0.34, 0.12, 0.2, 'galv', { r: 0.008 });
    for (let z = z0 + 0.42; z < 19.6; z += 0.92) {
      B.box(0.42, 2.275, z, 0.3, 0.006, 0.03, 'steel', { r: 0 });
      B.box(-0.68, 2.165, z, 0.42, 0.008, 0.03, 'steel', { r: 0 });
    }
    B.box(0.78, 2.25, (z0 + z1) / 2, 0.27, 0.2, z1 - z0 - 0.1, 'galv', { r: 0.01, cell: 0.5 });
    for (let z = z0 + 0.6; z < z1; z += 1.38) B.box(0.78, 2.25, z, 0.31, 0.24, 0.03, 'galv', { r: 0.004 });
    for (const z of [6.4, 12.4, 18.6]) {
      B.box(0.63, 2.25, z, 0.012, 0.15, 0.42, 'black', { r: 0 });
      for (let i = -4; i < 5; i++)
        B.box(0.622, 2.25, z + i * 0.045, 0.012, 0.15, 0.006, 'steel', { r: 0, rot: [0, 0.6, 0] });
    }
    for (const l of LAMPS) if (l.room === 'corridor') await lampDown(0, 2.31, l.p[2]);
    await put('powerbox', 0.95, 1.45, 5.85, -Math.PI / 2, { solid: false });
    bundle(
      [
        [0.9, 2.2, 5.85],
        [0.9, 1.7, 5.85],
      ],
      3,
      0.012,
      'cable',
    );
    await put('phone', 0.86, 1.2, 12.1, -Math.PI / 2, { solid: false });
    B.box(0.88, 1.19, 12.1, 0.2, 0.02, 0.36, 'steel', {});
    await put('lifebuoy', 0.95, 1.4, 19.35, -Math.PI / 2, { solid: false, s: 0.8 });
    await put('crate2', 0.66, 0, 7.4, Math.PI / 2 + 0.05);
    await put('crate2', 0.68, 0.275, 7.35, Math.PI / 2 - 0.1, { solid: false });
    await put('toolbox', -0.72, 0, 13.35, 1.4);
    await put('extinguisher', -0.78, 0, 13.95, 1.2, { solid: true });
    for (const z of [2.02, 18.0]) await put('gauge', -0.95, 1.62, z, Math.PI / 2, { solid: false });
    speaker(-0.93, 1.95, 13.0, Math.PI / 2);
    speaker(0.93, 1.92, 8.25, -Math.PI / 2);
    sign('sign_cabin', 0.944, 1.72, 3.35, 0.34, 0.17, -Math.PI / 2);
    sign('sign_fire', -0.944, 1.72, 3.7, 0.34, 0.17, Math.PI / 2);
    sign('sign_frame', 0.944, 1.75, 10.55, 0.26, 0.26, -Math.PI / 2);
    sign('sign_mess', -0.944, 1.62, 9.75, 0.4, 0.2, Math.PI / 2);
    sign('sign_mess2', -0.944, 1.62, 13.6, 0.46, 0.23, Math.PI / 2);
    sign('board', 0.942, 1.52, 14.05, 1.45, 0.92, -Math.PI / 2);
    for (const [y, h] of [
      [1.99, 0.03],
      [1.05, 0.03],
    ])
      B.box(0.935, y, 14.05, 0.025, h, 1.5, 'wood', { r: 0.004 });
    for (const z of [13.31, 14.79]) B.box(0.935, 1.52, z, 0.025, 0.95, 0.03, 'wood', { r: 0.004 });
    sign('poster1', -0.944, 1.5, 8.2, 0.62, 0.88, Math.PI / 2);
    sign('sign_up', 0, 2.03, 20.02, 0.62, 0.2, Math.PI);
    B.box(0, 2.03, 20.035, 0.64, 0.22, 0.012, 'steel', { r: 0.003 });
    for (const s of [-0.25, 0.25]) B.cyl(V(s, 2.13, 20.035), V(s, 2.42, 20.035), 0.006, 'steel', { seg: 5 });
  }

  // ---- the same passageway towards the bow: a man is mopping it, so it is closed off with a chain ----
  {
    at('fore');
    const z0 = -17.5,
      z1 = 1.5,
      trim = LOOK.fore.trim,
      no = { solid: false };
    B.pipe(
      [
        [-0.8, 2.24, z0],
        [-0.8, 2.24, z1],
      ],
      0.062,
      'paint',
      { tint: WHITE, flange: 2.3 },
    );
    B.pipe(
      [
        [-0.64, 2.27, z0],
        [-0.64, 2.27, z1],
      ],
      0.034,
      'paint',
      { tint: WHITE, flange: 2.8 },
    );
    B.pipe(
      [
        [-0.56, 2.28, z0],
        [-0.56, 2.28, z1],
      ],
      0.02,
      'copper',
      { flange: 3.4 },
    );
    bundle(
      [
        [0.42, 2.3, z0],
        [0.42, 2.3, z1],
      ],
      7,
      0.014,
      'cable',
    );
    B.box(0.78, 2.25, (z0 + z1) / 2, 0.27, 0.2, z1 - z0, 'galv', { r: 0.01, cell: 0.7 });
    for (let z = z0 + 0.6; z < z1; z += 1.84) B.box(0.78, 2.25, z, 0.31, 0.24, 0.03, 'galv', { r: 0.004 });
    for (const l of LAMPS) if (l.room === 'fore') await lampDown(0, 2.31, l.p[2]);
    for (const z of [-3.6, -7.8, -12.3]) {
      for (const s of [-1, 1]) {
        B.box(s * 0.875, 1.21, z, 0.15, 2.42, 0.1, 'paint', { tint: trim, r: 0.008, cell: 0.2 });
        B.box(s * 0.795, 1.04, z, 0.012, 2.08, 0.16, 'paint', { tint: trim, r: 0.003, cell: 0.24 });
      }
      B.box(0, 2.24, z, 1.62, 0.36, 0.1, 'paint', { tint: trim, r: 0.008, cell: 0.2 });
      B.box(0, 2.055, z, 1.6, 0.012, 0.16, 'paint', { tint: trim, r: 0.003, cell: 0.24 });
      B.box(0, 0.03, z, 1.7, 0.06, 0.08, 'steel', { r: 0.006, cell: 0.3 });
    }
    hose(B, -0.86, 1.3, -4.7);
    await put('extinguisher', -0.78, 0, -5.6, 1.2, no);
    await put('crate2', 0.66, 0, -8.6, 1.6, no);
    await put('crate2', 0.68, 0.275, -8.55, 1.5, no);
    await put('barrel', -0.62, 0, -13.2, 0.4, no);
    await put('powerbox', 0.95, 1.45, -2.6, -Math.PI / 2, no);
    await put('lifebuoy', 0.95, 1.4, -10.9, -Math.PI / 2, { ...no, s: 0.8 });
    await put('gauge', -0.95, 1.62, -0.9, Math.PI / 2, no);
    sign('sign_fire', -0.944, 1.72, -5.35, 0.34, 0.17, Math.PI / 2);
    sign('poster2', 0.944, 1.5, -0.06, 0.6, 0.86, -Math.PI / 2);
    speaker(-0.93, 1.95, -7.0, Math.PI / 2);
    await put('bucket', 0.52, 0, -1.0, 0.6, no);
    {
      const cz = 0.42,
        H = 0.88,
        N = 46;
      for (const s of [-1, 1]) {
        B.cyl(V(s * 0.95, H, cz), V(s * 0.905, H, cz), 0.009, 'steel', { seg: 8 });
        B.torus(0.018, 0.004, s * 0.895, H, cz, 'steel', { seg: 12, rot: [Math.PI / 2] });
      }
      for (let i = 0; i < N; i++) {
        const x = -0.88 + (1.76 * (i + 0.5)) / N,
          y = H - 0.17 * (1 - (x / 0.88) ** 2),
          a = Math.atan((0.34 * x) / 0.7744),
          g = new THREE.TorusGeometry(0.0135, 0.0036, 5, 9);
        g.scale(1.75, 1, 1);
        if (i % 2) g.rotateX(Math.PI / 2);
        g.rotateZ(a);
        g.translate(x, y, cz);
        B.add(g, 'galv');
      }
      B.box(0, 0.575, cz, 0.5, 0.26, 0.012, 'paint', { tint: c(0xc9a227), r: 0.004 });
      sign('sign_wet', 0, 0.575, cz + 0.0075, 0.48, 0.24, 0);
      for (const s of [-0.2, 0.2])
        B.cyl(V(s, 0.7, cz), V(s, H - 0.17 * (1 - (s / 0.88) ** 2), cz), 0.004, 'steel', { seg: 5 });
      solid(-0.95, 0.95, cz - 0.04, cz + 0.04, 0, 1);
    }
  }

  // ---- mess deck ----
  {
    at('mess');
    const seats = [];
    const setting = (x, y, z, ry, full = true) => {
      const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z),
        P = { matrix: m };
      B.box(0, 0.008, 0, 0.38, 0.014, 0.27, 'steel', { ...P, r: 0.004 });
      B.lathe(
        [
          [0, 0.005],
          [0.075, 0.006],
          [0.1, 0.02],
          [0.103, 0.02],
          [0.08, 0.0],
          [0, 0],
        ],
        -0.05,
        0.016,
        0,
        'enamel',
        { ...P, tint: WHITE, seg: 20 },
      );
      if (full) {
        B.lathe(
          [
            [0.052, 0],
            [0.05, 0.006],
            [0.03, 0.02],
            [0, 0.022],
          ],
          -0.065,
          0.02,
          0.015,
          'enamel',
          { ...P, tint: c(0xe2b93c), seg: 9 },
        );
        B.box(-0.01, 0.026, -0.03, 0.07, 0.012, 0.05, 'enamel', {
          ...P,
          tint: c(0x9a6a35),
          r: 0.004,
          rot: [0, 0.4, 0],
        });
      }
      B.box(0.13, 0.02, 0.0, 0.016, 0.003, 0.17, 'steel', { ...P, r: 0 });
    };
    const table = (x, z, n) => {
      B.box(x, 0.745, z, 2.7, 0.035, 0.78, 'enamel', { tint: c(0x9fae9f), r: 0.01, cell: 0.14 });
      B.box(x, 0.722, z, 2.72, 0.02, 0.8, 'steel', { r: 0.004, cell: 0.4 });
      for (const s of [-0.95, 0.95]) {
        B.box(x + s, 0.36, z, 0.05, 0.72, 0.5, 'paint', { tint: GREY, r: 0.008 });
        B.box(x + s, 0.02, z, 0.1, 0.04, 0.62, 'paint', { tint: GREY });
      }
      for (const s of [-1, 1]) {
        B.box(x, 0.445, z + s * 0.68, 2.55, 0.035, 0.29, 'wood', { r: 0.01, cell: 0.16 });
        for (const k of [-0.95, 0.95]) {
          B.pipe(
            [
              [x + k, 0, z + s * 0.57],
              [x + k, 0.42, z + s * 0.6],
            ],
            0.018,
            'steel',
          );
          B.pipe(
            [
              [x + k, 0, z + s * 0.79],
              [x + k, 0.42, z + s * 0.76],
            ],
            0.018,
            'steel',
          );
          B.box(x + k, 0.2, z + s * 0.68, 0.02, 0.02, 0.2, 'steel', { r: 0 });
        }
      }
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1])
          if (rnd() < n) {
            const px = x - 0.98 + i * 0.65;
            setting(px, 0.762, z + s * 0.22, s > 0 ? 0 : Math.PI, rnd() < 0.8);
            mug(px + 0.2, 0.762, z + s * 0.12);
          }
      B.box(x, 0.8, z, 0.11, 0.07, 0.09, 'steel', { r: 0.01 });
      for (const s of [-0.09, 0.09])
        B.cyl(V(x + s, 0.762, z), V(x + s, 0.86, z), 0.02, 'enamel', { tint: s < 0 ? WHITE : c(0x3a3230), seg: 10 });
      solid(x - 1.36, x + 1.36, z - 0.84, z + 0.84);
    };
    table(-3.15, 11.4, 0.8);
    table(-6.85, 11.4, 0.7);
    table(-3.15, 14.4, 0.75);
    table(-6.85, 14.4, 0.6);
    await put('bowl', -3.7, 0.762, 11.4, 0, { solid: false, s: 0.8 });
    for (const [a, b, y] of [
      [0.05, 0.02, 0],
      [-0.06, 0.03, 0],
      [0, -0.06, 0],
      [0.01, 0.01, 0.055],
    ])
      await put('apple', -3.7 + a, 0.79 + y, 11.4 + b, a * 40, { solid: false, s: 0.8 });
    await put('cans', -7.3, 0.762, 14.42, 0.3, { solid: false });
    for (const l of LAMPS)
      if (l.room === 'mess') {
        if (l.p[1] < 2.1) shadeLamp(B, l.p[0], l.p[1], l.p[2], 2.5);
        else await lampDown(l.p[0], 2.39, l.p[2]);
      }
    for (const z of [11.4, 14.4]) {
      B.cyl(V(-5, 0, z), V(-5, 2.5, z), 0.055, 'paint', { tint: WHITE, seg: 16 });
      B.cyl(V(-5, 0, z), V(-5, 0.03, z), 0.13, 'paint', { tint: GREY, seg: 16 });
      B.cyl(V(-5, 0.95, z), V(-5, 1.05, z), 0.058, 'paint', { tint: RED, seg: 16 });
      solid(-5.08, -4.92, z - 0.08, z + 0.08);
    }
    // serving line
    B.box(-4.5, 0.44, 17.3, 5.0, 0.84, 0.62, 'paint', { tint: c(0x8d9a94), r: 0.01, cell: 0.18 });
    B.box(-4.5, 0.9, 17.28, 5.1, 0.05, 0.74, 'steel', { r: 0.01, cell: 0.2 });
    for (const y of [0.93, 0.93])
      for (const z of [16.72, 16.8])
        B.pipe(
          [
            [-7.0, y - 0.04, z],
            [-2.0, y - 0.04, z],
          ],
          0.012,
          'steel',
        );
    for (let i = 0; i < 5; i++)
      B.box(-6.5 + i, 0.45, 16.985, 0.92, 0.66, 0.012, 'paint', { tint: c(0x9caaa3), r: 0.004 });
    solid(-7.1, -1.95, 16.85, 17.66);
    const pot = (x, z, r, h, food) => {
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
        0.925,
        z,
        'steel',
        { seg: 26 },
      );
      for (const s of [-1, 1]) B.torus(0.04, 0.007, x + s * (r + 0.02), 0.925 + h * 0.75, z, 'steel', { seg: 14 });
      if (food)
        B.lathe(
          [
            [r - 0.01, h * 0.78],
            [r * 0.7, h * 0.83],
            [0, h * 0.86],
          ],
          x,
          0.925,
          z,
          'enamel',
          { tint: food, seg: 20 },
        );
    };
    pot(-5.0, 17.35, 0.18, 0.2, c(0xe0b83e));
    pot(-4.5, 17.38, 0.16, 0.24, c(0x7a4a28));
    pot(-5.5, 17.36, 0.17, 0.17, c(0xd9cdb0));
    B.pipe(
      [
        [-4.95, 1.05, 17.35],
        [-4.82, 1.42, 17.2],
      ],
      0.007,
      'steel',
    );
    {
      const x = -3.2,
        z = 17.36;
      B.lathe(
        [
          [0, 0],
          [0.17, 0],
          [0.17, 0.03],
          [0.15, 0.05],
          [0.15, 0.5],
          [0.16, 0.51],
          [0.12, 0.57],
          [0.03, 0.6],
          [0.03, 0.62],
          [0, 0.62],
        ],
        x,
        0.925,
        z,
        'steel',
        { seg: 30 },
      );
      B.pipe(
        [
          [x, 1.11, z - 0.14],
          [x, 1.11, z - 0.22],
          [x, 1.065, z - 0.22],
        ],
        0.012,
        'brass',
      );
      B.box(x, 1.135, z - 0.2, 0.012, 0.04, 0.05, 'black', { r: 0.003 });
      B.box(x, 0.929, z - 0.22, 0.16, 0.008, 0.13, 'steel', { r: 0.002 });
      for (const s of [-0.13, 0, 0.13]) mug(x + s + 0.35, 0.925, z - 0.05 + s * 0.2);
    }
    for (let i = 0; i < 7; i++)
      B.box(-6.6, 0.935 + i * 0.013, 17.3, 0.38, 0.011, 0.28, 'steel', { r: 0.003, rot: [0, (i % 3) * 0.02, 0] });
    await put('potb', -2.4, 0.925, 17.4, 0.4, { solid: false });
    await put('jug', -2.75, 0.925, 17.45, 1.2, { solid: false });
    B.box(-4.6, 2.16, 17.95, 3.2, 0.3, 0.8, 'galv', { r: 0.015, cell: 0.25 });
    B.box(-4.6, 2.0, 17.95, 3.3, 0.04, 0.9, 'galv', { r: 0.01, cell: 0.4 });
    sign('menu', -7.3, 1.56, 18.385, 1.3, 0.73, Math.PI);
    for (const y of [1.94, 1.18]) B.box(-7.3, y, 18.375, 1.36, 0.035, 0.03, 'wood', { r: 0.004 });
    await put('rack', -8.4, 0, 18.1, Math.PI);
    await put('potb', -8.55, 1.02, 18.1, 1, { solid: false });
    await put('pan', -2.2, 1.55, 18.36, Math.PI, { rx: -Math.PI / 2 + 0.1, solid: false });
    await put('pan', -2.6, 1.5, 18.36, Math.PI, { rx: -Math.PI / 2 + 0.1, solid: false, s: 0.8 });
    // bulkheads
    sign('poster2', -9.39, 1.52, 12.4, 0.8, 1.14, Math.PI / 2);
    sign('poster1', -9.39, 1.52, 14.8, 0.8, 1.14, Math.PI / 2);
    await put('bin', -1.75, 0, 9.35, 0.4);
    await put('bin', -2.2, 0, 9.32, 2);
    B.box(-5.1, 1.32, 9.16, 1.5, 0.03, 0.3, 'wood', { r: 0.006 });
    await put('radio', -5.3, 1.335, 9.2, 0, { solid: false });
    await put('books', -4.65, 1.335, 9.15, 0, { solid: false });
    sign('clock', -3.2, 1.95, 9.03, 0.31, 0.31, 0);
    B.torus(0.165, 0.018, -3.2, 1.95, 9.03, 'brass', { seg: 36 });
    await put('crate', -8.7, 0, 9.4, 0);
    await put('crate2', -8.55, 0.44, 9.4, 0.2, { solid: false });
    await put('barrel', -9.0, 0, 16.2, 0);
    await put('barrel', -9.02, 0, 16.85, 1);
    speaker(-9.38, 2.05, 13.6, Math.PI / 2);
    B.pipe(
      [
        [-9.4, 2.3, 10.1],
        [-1.05, 2.3, 10.1],
      ],
      0.05,
      'paint',
      { tint: WHITE, flange: 1.8 },
    );
    B.pipe(
      [
        [-9.4, 2.32, 9.9],
        [-1.05, 2.32, 9.9],
      ],
      0.03,
      'paint',
      { tint: RED, flange: 2.4 },
    );
    B.pipe(
      [
        [-8.9, 2.28, 9.0],
        [-8.9, 2.28, 18.4],
      ],
      0.07,
      'paint',
      { tint: WHITE, flange: 1.9 },
    );
    bundle(
      [
        [-1.6, 2.3, 9.0],
        [-1.6, 2.3, 18.4],
      ],
      6,
      0.0125,
      'cable',
    );
    bundle(
      [
        [-9.4, 2.3, 12.9],
        [-1.05, 2.3, 12.9],
      ],
      5,
      0.0125,
      'cable',
    );
    B.box(-5, 2.3, 13.6, 0.36, 0.22, 9.2, 'galv', { r: 0.01, cell: 0.5 });
    for (let z = 9.6; z < 18; z += 1.38) B.box(-5, 2.3, z, 0.4, 0.26, 0.03, 'galv', { r: 0.004 });
  }

  // ---- vestibule (deck B) ----
  {
    at('vest');
    for (const l of LAMPS) if (l.room === 'vest') await lampDown(l.p[0], 2.31, l.p[2]);
    B.pipe(
      [
        [-0.05, 1.86, 25.12],
        [1.75, 1.86, 25.12],
      ],
      0.014,
      'steel',
    );
    for (const x of [0.15, 0.6, 1.05, 1.5]) await put('lifejacket', x, 1.45, 25.16, Math.PI, { solid: false });
    for (let i = 0; i < 2; i++) locker(B, 3.32 + i * 0.44, 0, 24.96, i + 1, Math.PI);
    solid(3.1, 4.0, 24.7, 25.2);
    hose(B, -0.86, 1.25, 24.2);
    await put('extinguisher', -0.72, 0, 23.4, 1.6, { solid: true });
    await put('crate2', 4.1, 0, 20.1, 0.1);
    await put('crate2', 4.08, 0.275, 20.12, -0.08, { solid: false });
    await put('toolbox', 4.15, 0.55, 20.1, 0.2, { solid: false });
    await put('barrel', 1.0, 0, 20.05, 0);
    await put('barrel', 0.98, 0, 20.72, 2);
    B.pipe(
      [
        [-0.8, 0, 19.78],
        [-0.8, 2.42, 19.78],
      ],
      0.062,
      'paint',
      { tint: WHITE, flange: 1.2 },
    );
    B.pipe(
      [
        [-0.62, 0, 19.75],
        [-0.62, 2.42, 19.75],
      ],
      0.034,
      'paint',
      { tint: RED, flange: 1.4 },
    );
    valve(-0.62, 1.2, 19.79, [0, 0, 1], 0.085);
    B.pipe(
      [
        [-0.95, 2.24, 24.8],
        [4.5, 2.24, 24.8],
      ],
      0.05,
      'paint',
      { tint: WHITE, flange: 1.7 },
    );
    bundle(
      [
        [0.8, 2.3, 19.6],
        [0.8, 2.3, 25.2],
      ],
      7,
      0.0125,
      'cable',
    );
    B.box(3.6, 2.25, 22.4, 0.3, 0.2, 5.5, 'galv', { r: 0.01, cell: 0.5 });
    sign('sign_weather', 4.494, 1.72, 22.32, 0.44, 0.22, -Math.PI / 2);
    sign('sign_dc', 3.61, 1.7, 19.606, 0.44, 0.22, 0);
    speaker(4.48, 1.95, 21.6, -Math.PI / 2);
    await put('gauge', -0.95, 1.6, 21.2, Math.PI / 2, { solid: false });
    await put('powerbox', 1.55, 1.5, 19.6, 0, { solid: false });
  }

  // ---- damage control passage: only seen after the hit, so it is already wrecked ----
  {
    at('pass');
    const z0 = -3.6,
      z1 = 19.5;
    B.pipe(
      [
        [1.4, 2.22, z0],
        [1.4, 2.22, 6.6],
      ],
      0.062,
      'paint',
      { tint: WHITE, flange: 2.4 },
    );
    B.pipe(
      [
        [1.4, 2.22, 6.9],
        [1.44, 1.9, 7.5],
        [1.55, 1.05, 8.4],
      ],
      0.062,
      'paint',
      { tint: WHITE },
    );
    B.pipe(
      [
        [1.4, 2.22, 9.6],
        [1.4, 2.22, z1],
      ],
      0.062,
      'paint',
      { tint: WHITE, flange: 2.4 },
    );
    B.pipe(
      [
        [1.56, 2.27, z0],
        [1.56, 2.27, z1],
      ],
      0.034,
      'paint',
      { tint: RED, flange: 2.6 },
    );
    bundle(
      [
        [2.7, 2.3, z0],
        [2.7, 2.3, 11.2],
        [2.6, 1.7, 11.8],
        [2.35, 0.9, 12.0],
      ],
      7,
      0.013,
      'cable',
    );
    bundle(
      [
        [2.7, 2.3, 13.6],
        [2.7, 2.3, z1],
      ],
      7,
      0.013,
      'cable',
    );
    B.box(3.0, 2.2, 3.2, 0.27, 0.26, 13.4, 'galv', { r: 0.01, cell: 0.7 });
    B.box(3.0, 2.2, 16.2, 0.27, 0.26, 6.4, 'galv', { r: 0.01, cell: 0.7 });
    for (const l of LAMPS) if (l.room === 'pass') await lampDown(l.p[0], 2.31, l.p[2]);
    hose(B, 1.34, 1.3, 1.6);
    await put('powerbox', 3.15, 1.45, 6.4, -Math.PI / 2, { solid: false });
    await put('gauge', 1.25, 1.6, 8.9, Math.PI / 2, { solid: false });
    speaker(3.13, 1.95, 12.6, -Math.PI / 2);
    sign('sign_dc', 1.256, 1.7, 17.98, 0.44, 0.22, Math.PI / 2);
    await put('extinguisher', 2.95, 0, 17.9, -1.4, { solid: true });
    // jump: a fallen duct and beam. duck: a collapsed frame.
    B.box(2.2, 0.2, 7.9, 1.95, 0.3, 0.36, 'galv', { rot: [0.12, 0.16, 0.05], r: 0.012, cell: 0.12 });
    B.box(2.1, 0.12, 8.35, 1.8, 0.14, 0.09, 'paint', { tint: LOOK.pass.trim, rot: [0.2, -0.22, 0.03], r: 0.004 });
    await put('crate2', 2.85, 0, 8.7, 0.7, { rz: 0.24, solid: false });
    B.box(2.15, 1.62, 13.0, 2.1, 0.16, 0.1, 'paint', { tint: LOOK.pass.trim, rot: [0, 0.12, -0.24], r: 0.004 });
    B.box(2.25, 1.75, 13.25, 2.0, 0.26, 0.3, 'galv', { rot: [0.3, 0.1, -0.2], r: 0.01, cell: 0.14 });
    B.pipe(
      [
        [1.3, 2.2, 12.6],
        [1.7, 1.75, 12.9],
        [3.1, 1.32, 13.1],
      ],
      0.05,
      'paint',
      { tint: RED },
    );
    bundle(
      [
        [1.5, 2.3, 13.1],
        [1.62, 1.6, 13.05],
        [1.85, 1.32, 13.0],
      ],
      4,
      0.012,
      'cable',
    );
    for (let i = 0; i < 34; i++) {
      const z = 3 + rnd() * 15,
        k = rnd();
      B.box(1.4 + rnd() * 1.6, 0.012, z, 0.06 + k * 0.22, 0.012, 0.05 + rnd() * 0.16, k > 0.6 ? 'galv' : 'paint', {
        tint: k > 0.6 ? ONE : LOOK.pass.trim,
        rot: [0, rnd() * 3, rnd() * 0.2],
        r: 0,
      });
    }
    await put('barrel', 2.85, 0.3, 3.4, 0.4, { rx: Math.PI / 2, solid: true });
  }

  // ---- island lobby: flight deck level, with the command landing above ----
  {
    at('lobby', 0);
    const F = Y.F;
    B.box(0.5, -0.05, -4.25, 4.8, 0.09, 1.4, 'paint', { tint: LOOK.lobby.trim, r: 0.004, cell: 0.18 });
    B.sheet('y', 0.001, 1, [-1.9, 2.9], [-4.95, -3.55], [], 'deckgrip', { tint: LOOK.lobby.deck, cell: 0.15 });
    B.box(0.5, -0.05, -3.545, 4.8, 0.13, 0.03, 'paint', { tint: c(0xc9a227), r: 0.004, cell: 0.3 });
    for (const z of [-3.9, -4.6])
      B.box(0.5, -0.17, z, 4.8, 0.16, 0.05, 'paint', { tint: LOOK.lobby.trim, r: 0.004, cell: 0.25 });
    railing([
      [-1.88, 0, -3.57],
      [-0.52, 0, -3.57],
    ]);
    railing([
      [0.52, 0, -3.57],
      [2.88, 0, -3.57],
    ]);
    at('lobby');
    shadeLamp(B, -1.1, 2.35, -0.2, 5.95);
    await lampDown(1.5, 5.84, -4.2);
    await lampDown(2.3, 3.2, -4.2);
    hose(B, -1.82, 1.25, -2.5);
    valve(-1.83, 1.5, -3.0, [1, 0, 0]);
    await put('extinguisher', -1.62, 0, 0.55, 1, { solid: true });
    await put('powerbox', 2.9, 1.5, -0.8, -Math.PI / 2, { solid: false });
    bundle(
      [
        [2.85, 5.9, -0.8],
        [2.85, 1.75, -0.8],
      ],
      5,
      0.013,
      'cable',
    );
    await put('phone', 2.8, 1.2, -1.9, -Math.PI / 2, { solid: false });
    B.box(2.82, 1.19, -1.9, 0.2, 0.02, 0.36, 'steel', {});
    for (const [x, r, t] of [
      [-1.72, 0.062, WHITE],
      [-1.52, 0.034, RED],
    ])
      B.pipe(
        [
          [x, 0, -4.8],
          [x, 5.95, -4.8],
        ],
        r,
        'paint',
        { tint: t, flange: 1.7 },
      );
    B.pipe(
      [
        [2.75, 0, 0.85],
        [2.75, 5.95, 0.85],
      ],
      0.05,
      'paint',
      { tint: WHITE, flange: 1.9 },
    );
    B.box(-1.6, 5.7, -1.9, 0.3, 0.26, 5.6, 'galv', { r: 0.01, cell: 0.6 });
    sign('sign_flight', 1.35, 1.7, 0.994, 0.5, 0.25, Math.PI);
    sign('sign_lobby', 0.95, 5.08, -4.944, 0.5, 0.25, 0);
    sign('sign_command', -0.95, 5.08, -4.944, 0.3, 0.3, 0);
    sign('sign_cmd2', -1.894, 1.72, -0.39, 0.44, 0.22, Math.PI / 2);
    speaker(2.88, 2.2, 0.2, -Math.PI / 2);
    await put('gauge', -1.9, 4.9, -4.2, Math.PI / 2, { solid: false });
    await put('crate2', -1.45, 0, -4.4, Math.PI / 2);
  }

  // ---- side walkway (deck B, open air) ----
  {
    at('side');
    const z0 = 5.2,
      z1 = 26.2,
      xo = 6.42,
      top = Y.F - Y.B,
      wall = (a, b, y0, y1, H2, cell) => B.sheet('x', 4.6, 1, [a, b], [y0, y1], H2, 'paint', { tint: HULL, cell });
    const dh = [[23.225, 24.175, 0, 2.02]];
    wall(4, 28, -0.2, top, dh, 0.26);
    wall(-8, 4, -8.4, top, [], 0.8);
    wall(28, 38, -8.4, top, [], 0.8);
    wall(4, 28, -8.4, -0.2, [[5.05, 5.55, -1.47, -0.97]], 0.6);
    for (const [y, a, b] of [
      [-6.4, -8, 38],
      [-4.0, -8, 38],
      [-1.6, -8, 38],
      [0.95, -8, 23.14], // not across the open door
      [0.95, 24.26, 38],
    ])
      B.box(4.606, y, (a + b) / 2, 0.016, 0.045, b - a, 'paint', { tint: HULL2, r: 0, cell: 1.2 });
    for (let z = 5.8; z < 27; z += 1.84) {
      if (Math.abs(z - 23.7) < 0.9) continue;
      B.box(4.63, top / 2, z, 0.06, top, 0.012, 'paint', { tint: HULL2, r: 0, cell: 0.35 });
      B.box(4.66, top / 2, z, 0.012, top, 0.075, 'paint', { tint: HULL2, r: 0, cell: 0.35 });
      for (let y = 0.15; y < top; y += 0.24)
        B.rivet(V(4.667, y, z + 0.02), V(1, 0, 0), 'paint', { tint: HULL2, r: 0.011 });
    }
    B.sheet('y', 0, 1, [4.6, xo], [z0, z1], [], 'deckgrip', { tint: DECKG, cell: 0.24 });
    B.sheet('y', -0.09, -1, [4.6, xo], [z0, z1], [], 'paint', { tint: HULL2, cell: 0.8 });
    B.box(xo, -0.07, (z0 + z1) / 2, 0.05, 0.2, z1 - z0, 'paint', { tint: HULL2, r: 0.006, cell: 0.5 });
    for (const z of [z0, z1])
      B.box((4.6 + xo) / 2, -0.07, z, xo - 4.6, 0.2, 0.05, 'paint', { tint: HULL2, r: 0.006, cell: 0.5 });
    for (let z = 6; z < 26.2; z += 2.5) {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(1.7, 0);
      s.lineTo(1.7, -0.12);
      s.lineTo(0.1, -1.1);
      s.lineTo(0, -1.1);
      B.shape(s, 0.02, new THREE.Matrix4().makeTranslation(4.6, -0.09, z), 'paint', { tint: HULL2 });
    }
    // flight deck edge overhead, landing, rails
    B.box(4.5, top - 0.28, 15, 0.24, 0.6, 46, 'paint', { tint: HULL2, r: 0.01, cell: 0.5 });
    const lz = 7.72;
    B.sheet('y', top, 1, [4.6, xo], [z0, lz], [], 'deckgrip', { tint: DECKG, cell: 0.24 });
    B.sheet('y', top - 0.09, -1, [4.6, xo], [z0, lz], [], 'paint', { tint: HULL2, cell: 0.4 });
    B.box((4.6 + xo) / 2, top - 0.05, lz, xo - 4.6, 0.12, 0.03, 'paint', { tint: c(0xc9a227), r: 0.004 });
    B.box(xo, top - 0.05, (z0 + lz) / 2, 0.04, 0.14, lz - z0, 'paint', { tint: HULL2 });
    for (const z of [z0 + 0.1, lz - 0.1])
      B.pipe(
        [
          [xo - 0.05, 0, z],
          [xo - 0.05, top, z],
        ],
        0.035,
        'paint',
        { tint: HULL2 },
      );
    const R = { tint: c(0x8d999e), chain: true },
      x = xo - 0.06;
    railing(
      [
        [x, 0, 12.85],
        [x, 0, z0 + 0.05],
        [4.66, 0, z0 + 0.05],
      ],
      R,
    );
    railing(
      [
        [x, 0, 17.15],
        [x, 0, z1 - 0.05],
        [4.66, 0, z1 - 0.05],
      ],
      R,
    );
    railing(
      [
        [5.88, top, lz],
        [x, top, lz],
        [x, top, z0 + 0.05],
        [4.66, top, z0 + 0.05],
      ],
      R,
    );
    railing(
      [
        [4.66, top, lz],
        [4.82, top, lz],
      ],
      { ...R, post: 0.2 },
    );
    // 20 mm gun platform
    B.sheet('y', 0, 1, [xo, 8.7], [12.9, 17.1], [], 'deckgrip', { tint: DECKG, cell: 0.24 });
    B.sheet('y', -0.09, -1, [xo, 8.7], [12.9, 17.1], [], 'paint', { tint: HULL2, cell: 0.7 });
    for (const [a, b, w, d] of [
      [7.55, 12.92, 2.3, 0.03],
      [7.55, 17.08, 2.3, 0.03],
      [8.7, 15, 0.03, 4.2],
    ]) {
      B.box(a, 0.48, b, w, 1.0, d, 'paint', { tint: HULL, r: 0.005, cell: 0.2 });
      B.box(a, 0.99, b, w + 0.03, 0.03, d + 0.03, 'paint', { tint: HULL2, r: 0.005, cell: 0.4 });
    }
    solid(6.4, 8.8, 12.8, 13.05);
    solid(6.4, 8.8, 16.95, 17.2);
    solid(8.55, 8.8, 12.9, 17.1);
    B.lathe(
      [
        [0, 0.05],
        [0.86, 0.05],
        [0.9, 0.04],
        [0.92, 0],
      ],
      7.62,
      0,
      15,
      'paint',
      { tint: HULL2, seg: 40 },
    );
    solid(6.95, 8.35, 14.3, 15.7);
    B.box(6.9, 0.32, 16.62, 0.8, 0.64, 0.5, 'paint', { tint: HULL2, r: 0.012 });
    B.box(6.9, 0.65, 16.62, 0.84, 0.03, 0.54, 'paint', { tint: HULL, r: 0.008 });
    sign('sign_gun', 6.9, 0.38, 16.365, 0.42, 0.21, Math.PI);
    solid(6.5, 7.3, 16.35, 16.9);
    await put('ammo', 6.75, 0.665, 16.65, 0.3, { solid: false });
    await put('ammo', 7.05, 0.665, 16.6, 1.4, { solid: false });
    await put('ammo', 7.3, 0, 13.4, 0.8, { solid: false });
    // hull fittings
    raft(B, 4.8, 1.35, 20.3);
    await put('lifebuoy', x, 0.62, 19.0, -Math.PI / 2, { solid: false, s: 0.8 });
    await put('lifebuoy', x, 0.62, 10.9, -Math.PI / 2, { solid: false, s: 0.8 });
    hose(B, 4.72, 1.25, 11.3);
    B.pipe(
      [
        [4.7, 2.35, 5.3],
        [4.7, 2.35, 26.1],
      ],
      0.045,
      'paint',
      { tint: HULL, flange: 3.2 },
    );
    bundle(
      [
        [4.68, 2.55, 5.3],
        [4.68, 2.55, 26.1],
      ],
      4,
      0.014,
      'cable',
      HULL2,
    );
    for (const z of [9.4, 13.5, 18.2, 22.3]) {
      B.pipe(
        [
          [4.62, 2.15, z],
          [4.78, 2.15, z],
          [4.78, 2.06, z],
        ],
        0.013,
        'steel',
      );
      B.lathe(
        [
          [0.02, 0.05],
          [0.09, 0],
          [0.1, -0.01],
          [0.085, 0],
          [0.015, 0.04],
        ],
        4.78,
        2.02,
        z,
        'enamel',
        { tint: HULL2, seg: 16 },
      );
    }
    const vent = (px, pz, h) => {
      B.cyl(V(px, 0, pz), V(px, h, pz), 0.11, 'paint', { tint: HULL, seg: 16 });
      B.lathe(
        [
          [0.1, 0],
          [0.24, 0.02],
          [0.23, 0.07],
          [0.14, 0.14],
          [0, 0.17],
        ],
        px,
        h,
        pz,
        'paint',
        { tint: HULL, seg: 22 },
      );
      solid(px - 0.12, px + 0.12, pz - 0.12, pz + 0.12);
    };
    vent(4.85, 17.6, 0.62);
    vent(4.85, 25.6, 0.7);
    for (const z of [25.3, 25.75]) {
      B.lathe(
        [
          [0, 0],
          [0.13, 0],
          [0.12, 0.05],
          [0.1, 0.32],
          [0.15, 0.36],
          [0.15, 0.4],
          [0, 0.42],
        ],
        5.9,
        0.03,
        z,
        'steel',
        { tint: ONE, seg: 20 },
      );
    }
    B.box(5.9, 0.02, 25.52, 0.42, 0.04, 0.9, 'steel', { r: 0.008 });
    solid(5.7, 6.1, 25.1, 25.95);
    B.box(6.1, 0.26, 9.15, 0.42, 0.52, 0.8, 'paint', { tint: HULL, r: 0.015 });
    solid(5.85, 6.4, 8.7, 9.6);
    sign('sign_smoke', 4.612, 1.62, 14.6, 0.5, 0.25, Math.PI / 2);
    sign('sign_flight', 4.612, 1.62, 10.6, 0.5, 0.25, Math.PI / 2);
    speaker(4.62, 1.95, 16.4, Math.PI / 2);
  }

  // Radar room: a dark closet with its own walls inside the command center.
  async function radarRoom() {
    const RX = 1.1,
      T = 0.07,
      RZ = -9.2,
      X1 = 3.4,
      Z1 = -5.1,
      D = { up: c(0x5b6a66), low: c(0x36423f), trim: c(0x4d5b57) },
      no = { solid: false };
    wall('command', 'x', RX, -1, RZ - T, Z1, 2.72, LOOK.command);
    wall('command', 'x', RX + T, 1, RZ, Z1, 2.72, D);
    wall('command', 'z', RZ - T, -1, RX, X1, 2.72, LOOK.command);
    wall('command', 'z', RZ, 1, RX + T, X1, 2.72, D);
    wall('command', 'x', X1 - 0.012, -1, RZ, Z1, 2.72, D, { step: 9 });
    wall('command', 'z', Z1 - 0.012, -1, RX + T, X1, 2.72, D, { step: 9 });
    solid(RX - 0.03, RX + T + 0.03, RZ - T, -7.25);
    solid(RX - 0.03, RX + T + 0.03, -6.25, Z1);
    solid(RX, X1, RZ - T - 0.03, RZ + 0.03);
    B.sheet('y', 2.44, -1, [RX + T, X1], [RZ, Z1], [], 'paint', { tint: c(0x2b3331), cell: 0.25 });
    B.sheet('y', 0.006, 1, [RX + T, X1], [RZ, Z1], [], 'deck', { tint: c(0x24292b), cell: 0.2 });
    // equipment racks along the starboard wall
    const rack = (x, z, k) => {
      const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x, 0, z),
        P = { matrix: m },
        t2 = c(0x59666a);
      B.box(0, 0.96, 0, 0.6, 1.92, 0.5, 'paint', { ...P, tint: c(0x3f4a4d), r: 0.01 });
      B.box(0, 0.04, 0.01, 0.62, 0.08, 0.52, 'paint', { ...P, tint: DARK });
      let y = 0.16;
      for (const [h, kind] of k) {
        const cy = y + h / 2;
        B.box(0, cy, 0.254, 0.56, h - 0.018, 0.016, 'paint', { ...P, tint: t2, r: 0.004 });
        for (const sx of [-0.262, 0.262])
          for (const sy of [-1, 1])
            B.cyl(V(sx, cy + sy * (h / 2 - 0.026), 0.262), V(sx, cy + sy * (h / 2 - 0.026), 0.267), 0.006, 'steel', {
              ...P,
              seg: 6,
            });
        for (const s of [-0.235, 0.235])
          B.pipe(
            [
              [s, cy - h * 0.26, 0.262],
              [s, cy - h * 0.26, 0.29],
              [s, cy + h * 0.26, 0.29],
              [s, cy + h * 0.26, 0.262],
            ],
            0.0065,
            'steel',
            { ...P, seg: 6, bend: 0.012 },
          );
        if (kind === 'dials')
          for (const s of [-0.145, 0, 0.145]) {
            B.cyl(V(s, cy, 0.262), V(s, cy, 0.284), 0.066, 'black', { ...P, seg: 24 });
            const d = new THREE.CircleGeometry(0.056, 24);
            d.translate(s, cy, 0.2855);
            B.add(d, 'tex:dial', { ...P, uv: 'own' });
          }
        if (kind === 'knobs')
          for (let i = 0; i < 8; i++) {
            const px = -0.15 + (i % 4) * 0.1,
              py = cy + (i < 4 ? 0.045 : -0.055);
            B.cyl(V(px, py, 0.262), V(px, py, 0.292), 0.021, 'black', { ...P, seg: 14, r2: 0.018 });
            B.cyl(V(px, py, 0.262), V(px, py, 0.266), 0.03, 'steel', { ...P, seg: 16 });
          }
        if (kind === 'lamps')
          for (let i = 0; i < 10; i++) {
            const px = -0.16 + (i % 5) * 0.08,
              py = cy + (i < 5 ? 0.03 : -0.03);
            B.cyl(V(px, py, 0.262), V(px, py, 0.274), 0.009, (i * 7) % 3 ? 'lampgreen' : 'lampred', { ...P, seg: 10 });
          }
        if (kind === 'vent')
          for (let i = 0; i < 6; i++)
            B.box(0, cy - h * 0.3 + (i * h * 0.6) / 5, 0.266, 0.36, 0.012, 0.012, 'paint', {
              ...P,
              tint: DARK,
              rot: [0.6, 0, 0],
              r: 0,
            });
        y += h;
      }
    };
    rack(3.13, -7.12, [
      [0.34, 'vent'],
      [0.3, 'knobs'],
      [0.24, 'dials'],
      [0.2, 'lamps'],
      [0.3, 'knobs'],
      [0.3, 'dials'],
    ]);
    rack(3.13, -6.5, [
      [0.42, 'vent'],
      [0.24, 'dials'],
      [0.32, 'knobs'],
      [0.24, 'dials'],
      [0.2, 'lamps'],
      [0.26, 'vent'],
    ]);
    rack(3.13, -5.88, [
      [0.3, 'vent'],
      [0.32, 'knobs'],
      [0.2, 'lamps'],
      [0.32, 'knobs'],
      [0.24, 'dials'],
      [0.3, 'dials'],
    ]);
    solid(2.86, 3.4, -7.44, -5.56);
    bundle(
      [
        [3.2, 2.4, -7.1],
        [3.2, 1.95, -7.1],
      ],
      5,
      0.014,
      'cable',
    );
    bundle(
      [
        [3.2, 2.4, -6.5],
        [3.2, 1.95, -6.5],
      ],
      5,
      0.014,
      'cable',
    );
    bundle(
      [
        [1.3, 2.38, RZ],
        [1.3, 2.38, Z1],
      ],
      6,
      0.0125,
      'cable',
    );
    // plotting board, a shelf with the operator's things, curtain, signs
    sign('plot', 2.12, 1.52, RZ + 0.03, 1.16, 1.16, 0);
    B.box(2.12, 1.52, RZ + 0.015, 1.24, 1.24, 0.022, 'black', { r: 0.004 });
    B.box(2.12, 0.9, RZ + 0.07, 1.2, 0.02, 0.12, 'wood', { r: 0.004 });
    await put('tools', 1.75, 0.912, RZ + 0.075, 0.3, no);
    await put('chair', 1.62, 0, -5.55, Math.PI + 0.3);
    B.box(2.2, 1.3, Z1 - 0.13, 1.0, 0.024, 0.24, 'wood', { r: 0.005 });
    await put('books', 1.95, 1.315, Z1 - 0.14, Math.PI, no);
    await put('tornister', 2.45, 1.315, Z1 - 0.14, Math.PI, { ...no, s: 0.8 });
    mug(2.72, 1.314, Z1 - 0.13);
    const cloth = (flip) => {
      const g = new THREE.PlaneGeometry(0.34, 1.88, 40, 8),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const u = P.getX(i) / 0.34 + 0.5,
          v = 0.5 - P.getY(i) / 1.88;
        P.setZ(i, Math.sin(u * 27 + v * 0.8) * (0.022 + 0.016 * v));
        P.setX(i, P.getX(i) * (1 - 0.12 * Math.sin(v * 3.1)));
      }
      g.computeVertexNormals();
      if (flip) {
        const I = g.index.array;
        for (let i = 0; i < I.length; i += 3) {
          const t = I[i];
          I[i] = I[i + 1];
          I[i + 1] = t;
        }
        const N = g.attributes.normal.array;
        for (let i = 0; i < N.length; i++) N[i] = -N[i];
      }
      g.rotateY(Math.PI / 2).translate(RX + T + 0.09, 1.07, -7.38);
      B.add(g, 'wool', { tint: c(0x46543c) });
    };
    cloth(false);
    cloth(true);
    B.pipe(
      [
        [RX + T + 0.09, 2.03, -7.6],
        [RX + T + 0.09, 2.03, -6.1],
      ],
      0.011,
      'brass',
    );
    for (let i = 0; i < 7; i++) B.torus(0.018, 0.003, RX + T + 0.09, 2.022, -7.53 + i * 0.05, 'brass', { seg: 12 });
    sign('sign_radar', RX - 0.014, 2.3, -6.75, 0.46, 0.23, -Math.PI / 2);
    B.box(RX - 0.006, 2.3, -6.75, 0.012, 0.25, 0.48, 'steel', { r: 0.003 });
    B.cyl(V(RX - 0.03, 2.3, -6.4), V(RX - 0.075, 2.3, -6.4), 0.03, 'lampred', { seg: 14 });
    B.cyl(V(RX, 2.3, -6.4), V(RX - 0.035, 2.3, -6.4), 0.042, 'black', { seg: 16 });
    speaker(RX + T + 0.005, 2.05, -8.3, Math.PI / 2);
  }
  const shutDoor = (x, y, z, k, n) => {
    const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x, y, z),
      P = { matrix: m };
    B.box(0, 1.1, 0.02, 0.86, 1.86, 0.05, 'paint', { ...P, tint: HULL2, r: 0.02, cell: 0.2 });
    B.box(0, 1.1, 0.055, 0.7, 1.68, 0.03, 'paint', { ...P, tint: HULL, r: 0.012, cell: 0.2 });
    B.torus(0.12, 0.012, 0, 1.12, 0.12, 'steel', { ...P, seg: 22 });
    for (const a of [0, 1.05, 2.1])
      B.cyl(
        V(Math.cos(a) * 0.12, 1.12 + Math.sin(a) * 0.12, 0.12),
        V(-Math.cos(a) * 0.12, 1.12 - Math.sin(a) * 0.12, 0.12),
        0.007,
        'steel',
        { ...P, seg: 6 },
      );
    for (const s of [-1, 1])
      for (const h of [0.5, 1.1, 1.7]) B.box(s * 0.36, h, 0.08, 0.05, 0.14, 0.03, 'steel', { ...P, r: 0.004 });
  };
  // ---- island, seen from outside ----
  {
    at('isl', 0);
    const F = Y.F,
      S = (axis, p, dir, U, H2, hs = [], t = HULL, cell = 0.42) => {
        B.sheet(axis, p, dir, U, H2, hs, 'paint', { tint: t, cell });
      },
      wz = WINDOWS.filter((w) => w.room === 'command' && w.axis === 'z').map((w) => [w.a[0], w.a[1], w.y[0], w.y[1]]),
      wx = WINDOWS.filter((w) => w.room === 'command' && w.axis === 'x').map((w) => [w.a[0], w.a[1], w.y[0], w.y[1]]);
    S('z', 1.16, 1, [-2.1, 3.1], [F, 2.75], [[-0.5, 0.5, F, F + 2.07]], HULL, 0.26);
    S('x', -2.1, -1, [-4.9, 1.16], [F, 2.75], [], HULL, 0.32);
    S('x', 3.1, 1, [-4.9, 1.16], [F, 2.75], [], HULL, 0.32);
    S('z', -4.9, 1, [-5.6, -2.1], [0, 2.92]);
    S('z', -4.9, 1, [3.1, 3.6], [0, 2.92]);
    S('z', -4.9, 1, [-5, -2.1], [F, 0]);
    S('z', -4.9, 1, [3.1, 3.6], [F, 0]);
    S('x', -5.6, -1, [-13, -4.9], [-0.1, 2.92], wx, HULL, 0.34);
    S('z', -13, -1, [-5.6, 3.6], [-0.1, 2.92], wz, HULL, 0.34);
    S('x', 3.6, 1, [-13, -4.9], [-0.1, 2.92]);
    S('x', -5.0, -1, [-12.6, -4.9], [F, -0.1]);
    S('z', -12.6, -1, [-5.0, 3.6], [F, -0.1]);
    S('x', 3.6, 1, [-12.6, -4.9], [F, -0.1]);
    S('y', -0.1, -1, [-5.6, -4.99], [-13, -4.9]);
    S('y', -0.1, -1, [-4.99, 3.6], [-13, -12.59]); // the overhanging floor of the command center, seen from the flight deck
    B.box(-1, 2.99, -9.05, 9.7, 0.12, 8.9, 'paint', { tint: HULL2, r: 0.01, cell: 0.8 });
    B.box(0.5, 2.82, -1.9, 5.5, 0.12, 6.4, 'paint', { tint: HULL2, r: 0.01, cell: 0.8 });
    B.box(-1, -0.06, -13.5, 11.2, 0.1, 1.0, 'deckgrip', { tint: DECKG, r: 0, cell: 0.5 });
    B.box(-6.1, -0.06, -9.2, 1.0, 0.1, 8.6, 'deckgrip', { tint: DECKG, r: 0, cell: 0.5 });
    railing(
      [
        [4.5, 0, -13.05],
        [4.5, 0, -13.95],
        [-6.55, 0, -13.95],
        [-6.55, 0, -4.95],
        [-5.65, 0, -4.95],
      ],
      { tint: HULL, chain: true, post: 1.6 },
    );
    railing(
      [
        [-5.8, 3.05, -4.7],
        [-5.8, 3.05, -13.4],
        [3.75, 3.05, -13.4],
        [3.75, 3.05, -4.7],
      ],
      { tint: HULL, chain: true, post: 1.6 },
    );
    for (const y of [-1.2, 0.95]) {
      B.box(0.5, y, 1.166, 5.2, 0.05, 0.016, 'paint', { tint: HULL2, r: 0, cell: 0.8 });
      B.box(3.106, y, -1.9, 0.016, 0.05, 6, 'paint', { tint: HULL2, r: 0, cell: 0.8 });
    }
    B.sheet('x', 3.116, 1, [-3.9, -0.4], [-0.6, 1.7], [], 'tex:hull18', { uv: 'own', cell: 0.4 });
    B.pipe(
      [
        [3.2, F, 0.8],
        [3.2, 2.8, 0.8],
      ],
      0.04,
      'paint',
      { tint: HULL2 },
    );
    for (const z of [-11.9, -7.95]) {
      raft(B, -5.22, F + 1.75, z, -1);
    }
    sign('hull18', -5.012, F + 1.75, -6.3, 1.7, 1.15, -Math.PI / 2);
    shutDoor(-2.115, F, -2.6, 1);
    shutDoor(-5.015, F, -9.8, 1, true);
    for (const [x, y] of [
      [-1.5, F + 2.5],
      [2.5, F + 2.5],
    ]) {
      B.box(x, y, 1.24, 0.1, 0.06, 0.16, 'paint', { tint: HULL2 });
      B.lathe(
        [
          [0.02, 0.06],
          [0.12, 0],
          [0.13, -0.02],
          [0.1, 0],
          [0.015, 0.05],
        ],
        x,
        y - 0.05,
        1.36,
        'enamel',
        { tint: HULL2, seg: 16 },
      );
    }
    hose(B, 1.35, F + 1.2, 1.32, Math.PI / 2);
    B.box(2.35, F + 0.4, 1.42, 0.9, 0.8, 0.45, 'paint', { tint: HULL2, r: 0.015 });
    B.pipe(
      [
        [-1.95, F, 1.24],
        [-1.95, 2.9, 1.24],
        [-1.95, 2.9, -4.6],
      ],
      0.05,
      'paint',
      { tint: HULL2 },
    );
    solid(1.9, 2.8, 1.16, 1.68, F, F + 0.9);
    {
      const col = [0xb5302a, 0xe8e2cf, 0x2a4f8a, 0xd9b13b, 0xe8e2cf, 0xb5302a, 0x2f6b4a, 0x2a4f8a, 0xd9b13b];
      const a = V(-0.5 - 2.3, 15.2, -6.4),
        b = V(-3.6, 5.7, -5.7);
      B.cyl(a, b, 0.006, 'black', { seg: 4 });
      col.forEach((h, i) => {
        const p = a.clone().lerp(b, 0.12 + i * 0.075),
          w = 0.62,
          H = 0.46;
        const g = new THREE.PlaneGeometry(w, H, 5, 3),
          P = g.attributes.position;
        for (let j = 0; j < P.count; j++) {
          const x = P.getX(j) + w / 2;
          P.setXYZ(j, x, P.getY(j), Math.sin(x * 9 + i) * 0.05 * (x / w));
        }
        g.computeVertexNormals();
        g.rotateY(-Math.PI / 2 - 0.25);
        g.translate(p.x, p.y, p.z);
        B.add(g, 'enamel', { tint: c(h) });
        if (i % 3 === 0) {
          const q = new THREE.PlaneGeometry(w * 0.34, H, 2, 1);
          q.translate(w * 0.5, 0, 0.012);
          q.rotateY(-Math.PI / 2 - 0.25);
          q.translate(p.x, p.y, p.z);
        }
      });
    }
    // bridge top: pilot house, director, funnel, mast
    S('x', -3.8, -1, [-11.6, -5.6], [3.05, 5.5]);
    S('x', 2.8, 1, [-11.6, -5.6], [3.05, 5.5]);
    S('z', -11.6, -1, [-3.8, 2.8], [3.05, 5.5]);
    S('z', -5.6, 1, [-3.8, 2.8], [3.05, 5.5]);
    for (const [q, x, z, w, d] of [
      [0, -0.5, -11.63, 5.6, 0.04],
      [1, -3.83, -8.6, 0.04, 5],
      [1, 2.83, -8.6, 0.04, 5],
    ])
      B.box(x, 4.6, z, w, 0.6, d, 'black', { r: 0, cell: 1 });
    B.box(-0.5, 5.56, -8.6, 7.4, 0.12, 6.6, 'paint', { tint: HULL2, cell: 0.8 });
    B.lathe(
      [
        [1.15, 0],
        [1.15, 0.9],
        [1.35, 1.0],
        [1.35, 1.9],
        [1.1, 2.1],
        [0, 2.15],
      ],
      -0.5,
      5.6,
      -9.4,
      'paint',
      { tint: HULL, seg: 26 },
    );
    B.box(-0.5, 7.0, -9.4, 4.2, 0.26, 0.3, 'paint', { tint: HULL2, r: 0.01 });
    {
      const oval = (r, y0, y1, tint, seg, open) => {
        const g = new THREE.CylinderGeometry(1, 1, y1 - y0, 40, seg, !!open);
        g.scale(1.15 * r, 1, 1.55 * r);
        g.translate(0.6, (y0 + y1) / 2, -1.9);
        B.add(g, 'paint', { tint });
      };
      oval(1, 2.86, 11.2, HULL, 14, true);
      oval(1.09, 10.5, 11.5, DARK, 2);
      oval(1.16, 2.86, 3.15, HULL2, 1);
      for (const y of [4.7, 6.9, 9.1]) oval(1.035, y, y + 0.07, HULL2, 1);
      for (let k = 0; k < 12; k++) {
        const y = 3.4 + k * 0.55;
        B.pipe(
          [
            [0.42, y, -0.36],
            [0.42, y, -0.27],
            [0.78, y, -0.27],
            [0.78, y, -0.36],
          ],
          0.012,
          'steel',
        );
      }
      B.pipe(
        [
          [1.2, 2.9, -0.55],
          [1.2, 11.9, -0.62],
        ],
        0.07,
        'paint',
        { tint: HULL2 },
      );
      B.pipe(
        [
          [1.42, 2.9, -0.8],
          [1.42, 11.5, -0.85],
        ],
        0.045,
        'paint',
        { tint: HULL2 },
      );
    }
    const leg = (a, b, r) => B.cyl(V(...a), V(...b), r, 'paint', { tint: HULL2, seg: 12, r2: r * 0.7 });
    leg([-0.5, 5.6, -6.4], [-0.5, 19, -6.4], 0.2);
    leg([-2.2, 5.6, -5.8], [-0.5, 13, -6.4], 0.13);
    leg([1.2, 5.6, -5.8], [-0.5, 13, -6.4], 0.13);
    B.box(-0.5, 13.1, -6.4, 2.2, 0.1, 2.0, 'paint', { tint: HULL2, cell: 0.8 });
    railing(
      [
        [-1.55, 13.15, -7.35],
        [0.55, 13.15, -7.35],
        [0.55, 13.15, -5.45],
        [-1.55, 13.15, -5.45],
        [-1.55, 13.15, -7.35],
      ],
      { tint: HULL2, chain: true },
    );
    for (const [y, w] of [
      [15.2, 5],
      [17.4, 3.4],
    ])
      B.cyl(V(-0.5 - w / 2, y, -6.4), V(-0.5 + w / 2, y, -6.4), 0.05, 'paint', { tint: HULL2, seg: 8 });
  }

  // ---- command center ----
  at('command');
  const X0 = -5.4,
    X1 = 3.4,
    Z0 = -12.8,
    Z1 = -5.1;
  chartTable(B, -1.2, -9.35, 2.2, 1.35);
  solid(-2.35, -0.05, -10.05, -8.65);
  await put('binocs', -0.42, 0.955, -9.75, 0.7, { solid: false });
  await put('jug', -2.1, 0.95, -8.85, 1, { solid: false, s: 0.8 });
  shadeLamp(B, -1.2, 1.98, -9.35, 2.72);
  await put('helm', -0.55, 0, -11.75, 0);
  await put('telegraph', 0.75, 0, -11.75, Math.PI - 0.12, { solid: true });
  await put('telegraph', 1.2, 0, -11.75, Math.PI + 0.12, { solid: true });
  B.box((X0 + X1) / 2, 1.05, Z0 + 0.17, X1 - X0, 0.045, 0.34, 'wood', { r: 0.012, cell: 0.16 });
  B.box(X0 + 0.17, 1.05, (Z0 + 0.34 - 7.0) / 2, 0.34, 0.045, -7.0 - Z0 - 0.34, 'wood', { r: 0.012, cell: 0.16 });
  solid(X0, X1, Z0, Z0 + 0.36);
  solid(X0, X0 + 0.36, Z0, -7.0);
  await put('binocs', 2.2, 1.075, -12.6, 2.6, { solid: false });
  await put('compass', -3.6, 1.075, -12.58, 0.4, { solid: false });
  await put('clip', -2.4, 1.075, -12.6, 0.3, { solid: false });
  await put('notebook', -5.2, 1.075, -9.5, 1.4, { solid: false });
  radarConsole(B, 2.98, 0, -8.15);
  solid(2.5, 3.4, -8.75, -7.55);
  await put('stool', 2.12, 0, -8.76, 0.4); // beside the screen, so that there is room to look at it
  await radarRoom();
  await put('desk2', 3.02, 0, -10.35, -Math.PI / 2);
  await put('r1155', 3.12, 0.76, -10.88, -Math.PI / 2, { solid: false });
  await put('radio', 3.05, 0.76, -10.2, -Math.PI / 2 + 0.1, { solid: false });
  await put('scope', 3.12, 1.105, -10.87, -Math.PI / 2, { solid: false });
  await put('p305', 3.14, 0.76, -9.62, -Math.PI / 2, { solid: false });
  await put('stool', 2.2, 0, -10.3, 1);
  await put('tornister', 3.14, 1.13, -9.62, -Math.PI / 2, { solid: false });
  await put('switchboard', -1.75, 1.35, Z1, Math.PI, { solid: false });
  knife(B, -2.55, 1.42, Z1);
  await put('powerbox', -3.2, 1.5, Z1, Math.PI, { solid: false });
  bundle(
    [
      [-1.75, 2.6, Z1 - 0.05],
      [-1.75, 1.85, Z1 - 0.05],
    ],
    6,
    0.013,
    'cable',
  );
  bundle(
    [
      [-2.55, 2.6, Z1 - 0.05],
      [-2.55, 1.75, Z1 - 0.05],
    ],
    3,
    0.015,
    'cable',
  );
  sign('status', -4.35, 1.62, Z1 - 0.022, 1.25, 0.9, Math.PI);
  for (const [x, y, w, h] of [
    [-4.35, 2.09, 1.31, 0.04],
    [-4.35, 1.15, 1.31, 0.04],
    [-5.0, 1.62, 0.04, 0.98],
    [-3.7, 1.62, 0.04, 0.98],
  ])
    B.box(x, y, Z1 - 0.02, w, h, 0.04, 'wood', { r: 0.004 });
  sign('chartwall', 1.086, 1.66, -8.38, 1.52, 1.11, -Math.PI / 2);
  for (const y of [1.09, 2.23]) B.box(1.08, y, -8.38, 0.03, 0.035, 1.6, 'wood', { r: 0.004 });
  for (const z of [-9.16, -7.6]) B.box(1.08, 1.66, z, 0.03, 1.17, 0.035, 'wood', { r: 0.004 });
  // over the front windows: a clock and a row of repeaters
  {
    const z = Z0 + 0.05,
      dial = (x, y, r, tex) => {
        B.cyl(V(x, y, Z0), V(x, y, z), r * 1.12, 'brass', { seg: 30 });
        const t = new THREE.TorusGeometry(r * 1.06, r * 0.11, 8, 32);
        t.translate(x, y, z);
        B.add(t, 'brass');
        const d = new THREE.CircleGeometry(r, 30);
        d.translate(x, y, z + 0.004);
        B.add(d, 'tex:' + tex, { uv: 'own' });
      };
    dial(-1.68, 2.33, 0.15, 'clock');
    for (const x of [-4.46, -4.1, -3.16, -2.8, -0.56, -0.2, 0.74, 1.1, 2.05, 2.4]) dial(x, 2.31, 0.098, 'dial');
  }
  // captain's chair, voice pipes, helmsman's grating, chart rolls
  {
    const m = new THREE.Matrix4().makeRotationY(-0.12).setPosition(-3.75, 0, -11.5),
      P = { matrix: m },
      L = { ...P, tint: c(0x55301f) };
    B.add(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.27, 0],
          [0.26, 0.03],
          [0.06, 0.08],
          [0.05, 0.62],
          [0.13, 0.68],
          [0, 0.68],
        ].map((p) => new THREE.Vector2(...p)),
        26,
      ),
      'paint',
      { ...P, tint: GREY },
    );
    // padded leather in rolls on a steel frame, and on the back whose chair it is. All of it but the foot turns in the game.
    const still = B.room;
    B.room = 'item:chair';
    B.box(0, 0.735, 0.03, 0.54, 0.1, 0.48, 'canvas', { ...L, r: 0.045, cell: 0.05 });
    B.box(0, 0.75, -0.225, 0.55, 0.12, 0.11, 'canvas', { ...L, r: 0.054, cell: 0.04 });
    {
      const K = {
        ...P,
        matrix: m.clone().multiply(new THREE.Matrix4().makeRotationX(0.13).setPosition(0, 0.8, 0.27)),
      };
      for (let i = 0; i < 4; i++)
        B.box(0, 0.085 + i * 0.15, 0, 0.5, 0.146, 0.1, 'canvas', { ...K, tint: L.tint, r: 0.049, cell: 0.04 });
      B.box(0, 0.7, 0.004, 0.3, 0.12, 0.085, 'canvas', { ...K, tint: L.tint, r: 0.04, cell: 0.04 });
      B.box(0, 0.32, 0.054, 0.5, 0.62, 0.014, 'paint', { ...K, tint: c(0x1b2420), r: 0.006, cell: 0.1 });
      B.pipe(
        [
          [-0.265, -0.06, 0.05],
          [-0.265, 0.66, 0.05],
          [0.265, 0.66, 0.05],
          [0.265, -0.06, 0.05],
        ],
        0.014,
        'steel',
        { ...K, bend: 0.09, seg: 10 },
      );
      for (const s of [-0.1, 0.1])
        B.cyl(V(s, 0.62, 0.045), V(s, 0.72, 0.03), 0.008, 'steel', { ...K, seg: 8 });
      B.add(new THREE.PlaneGeometry(0.4, 0.15).translate(0, 0.44, 0.0625), 'tex:capt', { ...K, uv: 'own' });
      for (const x of [-0.22, 0.22])
        for (const y of [0.05, 0.32, 0.59]) B.rivet(V(x, y, 0.062), V(0, 0, 1), 'brass', { ...K, r: 0.008 });
    }
    for (const s of [-1, 1]) {
      B.box(s * 0.31, 1.0, 0.02, 0.07, 0.045, 0.46, 'wood', { ...P, r: 0.012 });
      B.pipe(
        [
          [s * 0.31, 0.98, -0.16],
          [s * 0.31, 0.72, -0.12],
          [s * 0.2, 0.67, -0.1],
        ],
        0.012,
        'steel',
        P,
      );
      B.pipe(
        [
          [s * 0.31, 0.98, 0.2],
          [s * 0.31, 0.72, 0.2],
          [s * 0.2, 0.67, 0.18],
        ],
        0.012,
        'steel',
        P,
      );
    }
    B.torus(0.25, 0.012, 0, 0.3, 0, 'steel', { ...P, rot: [Math.PI / 2] });
    for (const a of [0, 2.09, 4.19])
      B.cyl(V(0, 0.3, 0), V(Math.cos(a) * 0.25, 0.3, Math.sin(a) * 0.25), 0.009, 'steel', P);
    B.room = still;
    solid(-4.08, -3.42, -11.82, -11.18);
  }
  for (let i = 0; i < 3; i++) {
    const x = -1.42 + i * 0.15,
      h = 1.32 + (i % 2) * 0.09,
      z = -12.36;
    B.pipe(
      [
        [x, 0, z],
        [x, h, z],
        [x, h + 0.1, z + 0.09],
      ],
      0.021,
      'brass',
      { bend: 0.06, seg: 12 },
    );
    const g = new THREE.LatheGeometry(
      [
        [0.021, 0],
        [0.024, 0.03],
        [0.05, 0.075],
        [0.056, 0.078],
        [0.05, 0.07],
        [0.018, 0.02],
        [0, 0.015],
      ].map((p) => new THREE.Vector2(...p)),
      20,
    );
    g.rotateX(0.75).translate(x, h + 0.1, z + 0.085);
    B.add(g, 'brass');
    for (const y of [0.25, 0.9]) B.box(x, y, z, 0.07, 0.03, 0.055, 'steel', { r: 0.004 });
  }
  for (let i = 0; i < 9; i++)
    B.box(-0.55, 0.013, -11.86 + i * 0.115, 1.5, 0.022, 0.075, 'wood', { r: 0.004, cell: 0.2 });
  for (const s of [-0.62, 0, 0.62]) B.box(-0.55 + s, 0.006, -11.4, 0.05, 0.012, 1.0, 'wood', { r: 0 });
  await put('bin', 0.24, 0, -9.82, 0.4, { solid: false, s: 0.8 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05,
      r = i ? 0.07 : 0;
    B.cyl(
      V(0.24 + Math.cos(a) * r * 0.7, 0.05, -9.82 + Math.sin(a) * r * 0.7),
      V(0.24 + Math.cos(a) * r * 1.5, 0.62 + (i % 3) * 0.08, -9.82 + Math.sin(a) * r * 1.5),
      0.026,
      'paper',
      { seg: 12 },
    );
  }
  solid(0.1, 0.38, -9.96, -9.68);
  // flag locker: pigeonholes with rolled signal flags
  {
    const x0 = X0,
      z0 = -6.92,
      z1 = -5.42,
      w = 0.4,
      hh = 1.34,
      nz = 7,
      ny = 5,
      col = [0xb5302a, 0xe8e2cf, 0x2a4f8a, 0xd9b13b, 0x2f6b4a, 0x1d2022];
    B.box(x0 + 0.02, hh / 2 + 0.06, (z0 + z1) / 2, 0.03, hh, z1 - z0, 'wood', { r: 0, cell: 0.25 });
    for (let i = 0; i <= nz; i++)
      B.box(x0 + w / 2, hh / 2 + 0.06, z0 + ((z1 - z0) * i) / nz, w, hh, 0.018, 'wood', { r: 0.003, cell: 0.25 });
    for (let j = 0; j <= ny; j++)
      B.box(x0 + w / 2, 0.07 + (hh * j) / ny, (z0 + z1) / 2, w, 0.018, z1 - z0, 'wood', { r: 0.003, cell: 0.25 });
    for (let i = 0; i < nz; i++)
      for (let j = 0; j < ny; j++) {
        if (rnd() < 0.12) continue;
        const z = z0 + ((z1 - z0) * (i + 0.5)) / nz,
          y = 0.07 + (hh * j) / ny + 0.075,
          q = Math.floor(rnd() * col.length),
          q2 = (q + 1 + Math.floor(rnd() * 3)) % col.length,
          e = 0.3 + rnd() * 0.09;
        B.cyl(V(x0 + 0.05, y, z), V(x0 + e, y, z), 0.06, 'canvas', { tint: c(col[q]), seg: 12 });
        B.cyl(V(x0 + e, y, z), V(x0 + e + 0.012, y, z), 0.038, 'canvas', { tint: c(col[q2]), seg: 10 });
      }
    solid(X0, X0 + 0.44, z0, z1);
    await put('binocs', X0 + 0.2, 1.43, -6.5, 1.2, { solid: false });
    await put('flashlight', X0 + 0.18, 1.43, -6.0, 1.9, { solid: false });
  }
  // low chart drawers under the wall map, hooks by the door
  {
    const x = 0.93,
      z = -8.38,
      t = c(0x5a6b62);
    B.box(x, 0.45, z, 0.3, 0.86, 1.56, 'paint', { tint: t, r: 0.01 });
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) {
        B.box(x - 0.155, 0.13 + i * 0.13, z + s * 0.385, 0.016, 0.112, 0.74, 'paint', { tint: c(0x66786e), r: 0.004 });
        B.box(x - 0.168, 0.13 + i * 0.13, z + s * 0.385, 0.012, 0.014, 0.11, 'brass', { r: 0.003 });
      }
    B.box(x - 0.005, 0.895, z, 0.33, 0.03, 1.6, 'wood', { r: 0.008 });
    solid(0.76, 1.1, -9.2, -7.58);
    await put('phone', 0.94, 0.912, -7.85, -Math.PI / 2, { solid: false });
    await put('books', 0.95, 0.912, -8.95, -Math.PI / 2, { solid: false });
    await put('clip', 0.9, 0.912, -8.35, -1.2, { solid: false });
    for (const [x, z, r] of [
      [0.915, -8.63, 0.12],
      [0.93, -8.58, -0.1],
      [0.92, -8.66, 0.03],
    ])
      B.box(x, 0.9125 + Math.abs(r) * 0.02, z, 0.21, 0.002, 0.29, 'paper', { rot: [0, r, 0], r: 0 });
  }
  for (const x of [0.72, 0.98]) await put('lifejacket', x, 1.42, Z1 - 0.03, Math.PI, { solid: false, s: 0.92 });
  B.pipe(
    [
      [0.58, 1.8, Z1 - 0.05],
      [1.09, 1.8, Z1 - 0.05],
    ],
    0.012,
    'brass',
  );
  B.pipe(
    [
      [-4.7, 2.2, -11.05],
      [0.95, 2.2, -11.05],
    ],
    0.016,
    'brass',
  );
  for (const x of [-4.4, -2.5, -0.6, 0.8])
    B.pipe(
      [
        [x, 2.2, -11.05],
        [x, 2.62, -11.05],
      ],
      0.011,
      'brass',
    );
  await put('tools', -2.12, 0.95, -9.85, 0.5, { solid: false });
  /* the loose sheets on the table are drawn by the game (mission1b.js): they fly up when the ship is hit */ mug(
    -2.0,
    0.955,
    -9.65,
  );
  mug(-5.18, 1.075, -8.3);
  mug(0.5, 1.075, -12.62);

  speaker(-0.95, 2.3, Z1 - 0.01, Math.PI);
  speaker(3.38, 2.35, -11.9, -Math.PI / 2);
  await lampDown(-2.9, 2.54, -7.4);
  await lampDown(-0.25, 2.54, -6.6);
  await lampDown(2.2, 2.5, -5.9);
  await lampDown(2.25, 2.3, -8.85);
  await lampDown(1.9, 2.54, -10.1);
  await lampDown(-4.15, 2.54, -10.2, Math.PI / 2);
  for (const z of [-6.6, -7.05]) await put('gauge', X0, 1.7, z, Math.PI / 2, { solid: false, s: 1.5 });
  B.pipe(
    [
      [X0, 2.5, -6.0],
      [X1, 2.5, -6.0],
    ],
    0.06,
    'paint',
    { tint: WHITE, flange: 1.8 },
  );
  B.pipe(
    [
      [X0, 2.52, -6.2],
      [X1, 2.52, -6.2],
    ],
    0.032,
    'paint',
    { tint: WHITE, flange: 2.4 },
  );
  bundle(
    [
      [X0, 2.5, -8.0],
      [2.9, 2.5, -8.0],
      [3.2, 2.5, -8.15],
      [3.2, 1.75, -8.15],
    ],
    7,
    0.0125,
    'cable',
  );
  bundle(
    [
      [-1.75, 2.5, -8.0],
      [-1.75, 2.5, -5.2],
    ],
    6,
    0.0125,
    'cable',
  );
  B.box(-3.9, 2.52, -9.4, 0.4, 0.24, 6.6, 'galv', { r: 0.01 });
  for (let z = -12.4; z < -6.2; z += 1.38) B.box(-3.9, 2.52, z, 0.44, 0.28, 0.03, 'galv', { r: 0.004 });
  B.pipe(
    [
      [2.5, 2.54, Z0],
      [2.5, 2.54, Z1],
    ],
    0.045,
    'paint',
    { tint: RED, flange: 1.9 },
  );

  // ---- windows ----
  for (const w of WINDOWS) {
    at(w.room);
    const cx = (w.a[0] + w.a[1]) / 2,
      W = w.a[1] - w.a[0],
      H = w.y[1] - w.y[0],
      cy = (w.y[0] + w.y[1]) / 2,
      m = new THREE.Matrix4();
    if (w.axis === 'x') m.makeRotationY(w.face > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(w.at, cy, cx);
    else m.makeRotationY(w.face > 0 ? 0 : Math.PI).setPosition(cx, cy, w.at); // local +z points into the room
    if (w.round) {
      {
        const g = new THREE.RingGeometry(0.21, 0.4, 48, 5);
        g.translate(0, 0, 0.014);
        B.add(g, 'paint', { matrix: m, tint: LOOK[w.room].up });
        const t = new THREE.TorusGeometry(0.4, 0.014, 8, 48);
        B.add(t, 'paint', { matrix: m, tint: LOOK[w.room].up });
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * 6.283;
          B.rivet(V(w.at - 0.014, cy + Math.sin(a) * 0.365, cx + Math.cos(a) * 0.365), V(-1, 0, 0), 'paint', {
            tint: LOOK[w.room].up,
            r: 0.011,
          });
        }
      }
      B.shape(ringOf(0.268, 0.205, 40), 0.055, m, 'brass');
      const tube = new THREE.CylinderGeometry(0.21, 0.21, 0.3, 36, 2, true);
      tube.rotateX(Math.PI / 2);
      tube.translate(0, 0, -0.14);
      tube.index.array.reverse();
      tube.attributes.normal.array.forEach((v, i, a) => (a[i] = -v));
      B.add(tube, 'paint', { matrix: m, tint: WHITE });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + 0.2;
        B.cyl(
          V(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.05),
          V(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.07),
          0.012,
          'brass',
          { matrix: m, seg: 6 },
        );
      }
      B.box(-0.27, 0, 0.045, 0.05, 0.12, 0.05, 'brass', { matrix: m });
      B.cyl(V(0.265, -0.05, 0.06), V(0.265, 0.05, 0.06), 0.016, 'brass', { matrix: m });
      const g = new THREE.CircleGeometry(0.21, 36);
      g.translate(0, 0, 0.01);
      B.add(g, 'glass', { matrix: m });
      B.parts.at(-1).noBake = true;
    } else {
      const s = roundRect(W + 0.12, H + 0.12, 0.09, -H / 2 - 0.06);
      s.holes.push(roundRect(W - 0.05, H - 0.05, 0.08, -H / 2 + 0.025));
      B.shape(s, 0.03, m, 'paint', { tint: c(0x73877b), curve: 6 });
      const s2 = roundRect(W + 0.01, H + 0.01, 0.09, -H / 2 - 0.005);
      s2.holes.push(roundRect(W - 0.1, H - 0.1, 0.07, -H / 2 + 0.05));
      B.shape(s2, 0.045, m, 'paint', { tint: c(0x5d6f64), curve: 6 });
      {
        const s4 = roundRect(W - 0.085, H - 0.085, 0.075, -H / 2 + 0.0425);
        s4.holes.push(roundRect(W - 0.115, H - 0.115, 0.065, -H / 2 + 0.0575));
        B.shape(s4, 0.05, m, 'brass', { curve: 8 });
      }
      const s3 = roundRect(W + 0.02, H + 0.02, 0.02, -H / 2 - 0.01);
      s3.holes.push(roundRect(W - 0.02, H - 0.02, 0.06, -H / 2 + 0.01));
      B.shape(s3, 0.2, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.2)), 'paint', {
        tint: GREY,
        curve: 6,
      });
      for (const [px, py] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [0, 1],
        [0, -1],
        [-1, 0],
        [1, 0],
      ])
        B.cyl(
          V(px * (W / 2 + 0.03), py * (H / 2 + 0.03), 0.03),
          V(px * (W / 2 + 0.03), py * (H / 2 + 0.03), 0.042),
          0.011,
          'steel',
          { matrix: m, seg: 6 },
        );
      const g = new THREE.PlaneGeometry(W - 0.06, H - 0.06);
      g.translate(0, 0, 0.02);
      B.add(g, 'glass', { matrix: m });
      B.parts.at(-1).noBake = true;
    }
  }
  const kit = { B, at, put, solid, sign, mug, speaker, valve, bundle, lampDown, hose, bunk, locker, oerlikon, F: Y.F };
  await galley(kit);
  await berth(kit);
  await tower(kit);
  await watch(kit);
  await home(kit);
  return { parts: B.parts, solids };
}

const ringOf = (R, r, n, cx = 0) => {
  const p = (q, d) =>
      Array.from(
        { length: n },
        (_, i) => new THREE.Vector2(cx + Math.cos((d * i * 6.28318) / n) * q, Math.sin((d * i * 6.28318) / n) * q),
      ),
    s = new THREE.Shape(p(R, 1));
  s.holes.push(new THREE.Path(p(r, -1)));
  return s;
};
function bunk(B, x, y, z, w, d, upper) {
  const wool = c(upper ? 0x5d6370 : 0x3d4a5e),
    sheet = c(0xd9d5c8);
  const soft = (cx, cy, cz, W, H, D, r, sag, seed) => {
    const nx = Math.ceil(W / 0.03),
      nz = Math.ceil(D / 0.03),
      g = new THREE.BoxGeometry(W, H, D, nx, 1, nz),
      P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      let px = P.getX(i),
        py = P.getY(i),
        pz = P.getZ(i);
      const ex = Math.max(0, Math.abs(px) - (W / 2 - r)) / r,
        ez = Math.max(0, Math.abs(pz) - (D / 2 - r)) / r,
        k = Math.min(1, Math.hypot(ex, ez));
      const dome = Math.sqrt(Math.max(0, 1 - k * k));
      py = py > 0 ? py * (0.12 + 0.88 * dome) : py;
      const wx = px + cx,
        wz = pz + cz,
        n =
          Math.sin(wx * 9 + seed) * Math.sin(wz * 11 + seed * 2) * 0.006 +
          Math.sin(wx * 23 + wz * 17 + seed) * 0.0025 +
          Math.sin(wx * 5 - wz * 14 + seed * 3) * 0.005;
      if (py > 0) py += n * sag;
      P.setXYZ(i, px, py, pz);
    }
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const w2 = mergeVertices(g, 1e-4);
    w2.computeVertexNormals();
    w2.translate(cx, cy, cz);
    return w2;
  };
  B.add(soft(x, y + 0.05, z, w, 0.11, d, 0.05, 0.15, 1), 'canvas', { tint: upper ? c(0xb9b39f) : sheet }); // mattress; the player's blanket is cloth simulated in the game
  if (upper)
    B.add(soft(x - 0.2, y + 0.128, z, w - 0.42, 0.05, d + 0.02, 0.035, upper ? 0.6 : 1.1, 4), 'wool', { tint: wool });
  if (upper)
    B.add(soft(x + 0.4, y + 0.152, z, 0.3, 0.034, d + 0.034, 0.02, upper ? 0.6 : 1.1, 4), 'canvas', { tint: sheet }); // folded sheet
  B.add(soft(x + w / 2 - 0.22, y + 0.17, z, 0.38, 0.13, d * 0.72, 0.12, 1.2, 9), 'canvas', { tint: sheet });
  if (upper)
    B.add(soft(x - w / 2 + 0.3, y + 0.18, z, 0.42, 0.1, d * 0.6, 0.05, 1.6, 12), 'wool', { tint: c(0x6b4438) });
}
function locker(B, x, y, z, i, ry = 0) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z),
    t = c(0x7f8b86),
    k = c(0x8b9792);
  B.box(0, 0.95, 0, 0.43, 1.9, 0.46, 'paint', { tint: t, matrix: m, r: 0.008 });
  B.box(0, 0.98, 0.236, 0.385, 1.74, 0.018, 'paint', { tint: k, matrix: m, r: 0.006 });
  for (const y0 of [1.6, 0.25])
    for (let j = 0; j < 6; j++)
      B.box(0, y0 + j * 0.03, 0.247, 0.2, 0.012, 0.012, 'paint', {
        tint: j % 2 ? k : t,
        matrix: m,
        rot: [0.6, 0, 0],
        r: 0,
      });
  B.box(0.15, 1.0, 0.252, 0.022, 0.13, 0.016, 'steel', { matrix: m });
  B.box(0.15, 1.0, 0.27, 0.014, 0.09, 0.02, 'steel', { matrix: m });
  B.box(-0.02, 1.42, 0.248, 0.11, 0.045, 0.004, 'brass', { matrix: m, r: 0 });
  for (const yy of [0.4, 0.98, 1.6])
    B.cyl(V(-0.198, yy - 0.04, 0.245), V(-0.198, yy + 0.04, 0.245), 0.008, 'steel', { matrix: m });
}
function hose(B, x, y, z) {
  // folded fire hose on a rack
  B.box(x - 0.05, y, z, 0.05, 0.62, 0.42, 'paint', { tint: c(0x9c2f22), r: 0.01 });
  for (let i = 0; i < 8; i++) {
    const zz = z - 0.16 + i * 0.046,
      s = i % 2 ? 0.02 : 0;
    B.pipe(
      [
        [x + 0.02, y + 0.24 - s, zz],
        [x + 0.02, y - 0.3 + s, zz],
      ],
      0.021,
      'canvas',
      { tint: c(0xb5a988), seg: 8 },
    );
  }
  B.pipe(
    [
      [x + 0.02, y + 0.27, z - 0.19],
      [x + 0.02, y + 0.27, z + 0.19],
    ],
    0.014,
    'steel',
  );
  B.cyl(V(x + 0.03, y - 0.3, z + 0.2), V(x + 0.03, y - 0.52, z + 0.2), 0.026, 'brass', { r2: 0.014 });
}
function chartTable(B, x, z, w, d) {
  const y = 0.93,
    t = c(0x5a6b62);
  B.box(x, 0.46, z, w - 0.3, 0.8, d - 0.3, 'paint', { tint: t, r: 0.012 });
  B.box(x, 0.04, z, w - 0.42, 0.08, d - 0.42, 'paint', { tint: c(0x25282a) });
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      for (const k of [-1, 1]) {
        B.box(
          x + k * (w - 0.3) * 0.245,
          0.2 + i * 0.18,
          z + s * (d / 2 - 0.145),
          (w - 0.3) * 0.46,
          0.155,
          0.02,
          'paint',
          { tint: c(0x66786e), r: 0.006 },
        );
        B.box(x + k * (w - 0.3) * 0.245, 0.2 + i * 0.18, z + s * (d / 2 - 0.125), 0.13, 0.018, 0.02, 'brass', {
          r: 0.004,
        });
      }
  B.box(x, y - 0.03, z, w, 0.05, d, 'wood', { r: 0.012 });
  for (const [cx, cz, W, D] of [
    [x, z - d / 2 + 0.02, w, 0.04],
    [x, z + d / 2 - 0.02, w, 0.04],
    [x - w / 2 + 0.02, z, 0.04, d],
    [x + w / 2 - 0.02, z, 0.04, d],
  ])
    B.box(cx, y + 0.004, cz, W, 0.03, D, 'wood', { r: 0.008 });
  B.quad(V(x - w / 2 + 0.05, y + 0.001, z + d / 2 - 0.05), V(w - 0.1, 0, 0), V(0, 0, -(d - 0.1)), 'tex:chart', {
    uv: 'own',
    cell: 0.12,
  });
  // plotting tools
  B.box(x + 0.35, y + 0.008, z + 0.3, 0.55, 0.008, 0.045, 'brass', { rot: [0, 0.35, 0], r: 0.002 });
  for (const [px, pz, a] of [
    [-0.6, 0.42, 0.5],
    [-0.52, 0.45, 0.8],
  ])
    B.cyl(
      V(x + px, y + 0.008, z + pz),
      V(x + px + Math.cos(a) * 0.17, y + 0.008, z + pz + Math.sin(a) * 0.17),
      0.0045,
      'wood',
      { seg: 6 },
    );
  for (let i = 0; i < 7; i++) {
    const px = x - 0.2 + rnd() * 0.5,
      pz = z - 0.35 + rnd() * 0.4;
    B.box(px, y + 0.012, pz, 0.05, 0.018, 0.016, 'paint', {
      tint: i < 4 ? c(0x2c4f7c) : c(0x9c2f22),
      rot: [0, rnd() * 3, 0],
      r: 0.004,
    });
  }
}
function shadeLamp(B, x, y, z, top) {
  const pts = [
      [0.03, 0.17],
      [0.045, 0.15],
      [0.07, 0.12],
      [0.19, 0.02],
      [0.2, 0],
    ].map((p) => new THREE.Vector2(...p)),
    g = new THREE.LatheGeometry(pts, 32);
  g.translate(x, y, z);
  B.add(g, 'enamel', { tint: c(0x2f4a3e) });
  const h = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p.x - 0.004, p.y - 0.002)).reverse(), 32);
  h.translate(x, y, z);
  B.add(h, 'enamel', { tint: c(0xe8e4d6) });
  B.pipe(
    [
      [x, y + 0.17, z],
      [x, top, z],
    ],
    0.008,
    'black',
  );
  const b = new THREE.SphereGeometry(0.035, 16, 10);
  b.translate(x, y + 0.045, z);
  B.add(b, 'bulb');
  B.parts.at(-1).noBake = true;
}
function knife(B, x, y, z) {
  B.box(x, y, z - 0.025, 0.42, 0.56, 0.05, 'black', { r: 0.008 });
  for (const s of [-0.1, 0, 0.1]) {
    for (const q of [-0.14, 0.12]) {
      B.box(x + s, y + q, z - 0.07, 0.035, 0.06, 0.05, 'copper', { r: 0.004 });
    }
  }
  for (const [a, b] of [
    [-0.18, -0.24],
    [0.18, -0.24],
    [-0.18, 0.24],
    [0.18, 0.24],
  ])
    B.cyl(V(x + a, y + b, z - 0.05), V(x + a, y + b, z - 0.06), 0.012, 'brass', { seg: 6 });
}
// Free-standing radar set: sloped desk, big round tube, gauges, knobs. The screen itself is drawn at runtime.
function radarConsole(B, x, y, z) {
  const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x, y, z),
    t = c(0x5c6a68),
    t2 = c(0x6d7b78),
    k = c(0x1d2021),
    P = { matrix: m };
  const side = new THREE.Shape();
  [
    [-0.4, 0],
    [0.4, 0],
    [0.4, 0.78],
    [0.16, 0.95],
    [0.02, 1.52],
    [-0.4, 1.62],
  ].forEach(([a, b], i) => (i ? side.lineTo(a, b) : side.moveTo(a, b)));
  const g = new THREE.ExtrudeGeometry(side, {
    depth: 1.1,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(0.55, 0, 0);
  B.add(g, 'paint', { ...P, tint: t });
  // face of the scope panel: from (0.16,0.95) to (0.02,1.52)
  const a = Math.atan2(0.14, 0.57),
    f = m.clone().multiply(new THREE.Matrix4().makeRotationX(-a).setPosition(0, 1.235, 0.09 + 0.015)),
    Q = { matrix: f };
  B.box(0, 0, 0.004, 1.04, 0.54, 0.02, 'paint', { ...Q, tint: t2, r: 0.006 });
  const ring = ringOf(0.245, 0.198, 44, -0.17);
  B.shape(ring, 0.045, f, 'black', { curve: 40 });
  for (let i = 0; i < 8; i++) {
    const q = (i / 8) * 6.283;
    B.cyl(
      V(-0.17 + Math.cos(q) * 0.222, Math.sin(q) * 0.222, 0.05),
      V(-0.17 + Math.cos(q) * 0.222, Math.sin(q) * 0.222, 0.06),
      0.009,
      'steel',
      { ...Q, seg: 6 },
    );
  }
  for (const [px, py] of [
    [0.2, 0.15],
    [0.36, 0.15],
  ]) {
    B.cyl(V(px, py, 0.01), V(px, py, 0.035), 0.066, 'black', { ...Q, seg: 28 });
    const d = new THREE.CircleGeometry(0.056, 28);
    d.translate(px, py, 0.0365);
    B.add(d, 'tex:dial', { ...Q, uv: 'own' });
  }
  for (let i = 0; i < 6; i++) {
    const px = 0.17 + (i % 3) * 0.12,
      py = 0.01 - Math.floor(i / 3) * 0.12;
    B.cyl(V(px, py, 0.012), V(px, py, 0.045), 0.026, 'black', { ...Q, seg: 18, r2: 0.022 });
    B.cyl(V(px, py, 0.012), V(px, py, 0.018), 0.036, 'steel', { ...Q, seg: 20 });
    B.box(px, py + 0.012, 0.046, 0.004, 0.018, 0.003, 'paper', { ...Q, r: 0 });
  }
  for (let i = 0; i < 5; i++) {
    B.cyl(V(0.14 + i * 0.07, -0.21, 0.012), V(0.14 + i * 0.07, -0.21, 0.03), 0.011, i % 2 ? 'lampred' : 'lampgreen', {
      ...Q,
      seg: 12,
    });
  }
  // sloped desk with hand wheel
  const b2 = Math.atan2(0.17, 0.24),
    e = m
      .clone()
      .multiply(new THREE.Matrix4().makeRotationX(-(Math.PI / 2 - b2)).setPosition(0, 0.865 + 0.012, 0.28 + 0.01)),
    E = { matrix: e };
  B.box(0, 0, 0.004, 1.0, 0.26, 0.012, 'paint', { ...E, tint: t2 });
  for (let i = 0; i < 4; i++) {
    B.cyl(V(-0.38 + i * 0.1, 0.03, 0.01), V(-0.38 + i * 0.1, 0.03, 0.03), 0.013, 'steel', { ...E, seg: 10 });
    B.cyl(V(-0.38 + i * 0.1, 0.03, 0.03), V(-0.38 + i * 0.1, 0.045, 0.062), 0.006, 'steel', { ...E, seg: 8 });
  }
  const w = new THREE.TorusGeometry(0.085, 0.009, 8, 28);
  w.translate(0.25, 0, 0.055);
  B.add(w, 'steel', E);
  B.cyl(V(0.25, 0, 0.01), V(0.25, 0, 0.06), 0.014, 'steel', E);
  for (const q of [0, 1.571]) B.box(0.25, 0, 0.055, 0.17, 0.01, 0.008, 'steel', { ...E, rot: [0, 0, q], r: 0 });
  B.cyl(V(0.32, 0.03, 0.055), V(0.32, 0.03, 0.1), 0.011, 'black', E);
  for (let i = 0; i < 9; i++)
    B.box(0, 0.2 + i * 0.045, 0.413, 0.6, 0.016, 0.012, 'paint', { ...P, tint: k, rot: [0.5, 0, 0], r: 0 });
  B.box(0, 0.04, 0.02, 1.06, 0.08, 0.86, 'paint', { ...P, tint: k });
}
function raft(B, x, y, z, dir = 1) {
  // Carley float lashed to the hull
  const m = new THREE.Matrix4().makeRotationY((dir * Math.PI) / 2).setPosition(x, y, z),
    g = new THREE.TorusGeometry(0.55, 0.115, 12, 44);
  g.scale(1.75, 1, 1);
  B.add(g, 'canvas', { matrix: m, tint: c(0x5d686c) });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283,
      t = new THREE.TorusGeometry(0.124, 0.011, 5, 14);
    t.rotateY(Math.PI / 2).rotateZ(Math.atan2(Math.cos(a), -Math.sin(a) * 1.75));
    t.translate(Math.cos(a) * 0.9625, Math.sin(a) * 0.55, 0);
    B.add(t, 'canvas', { matrix: m, tint: c(0xb5a988) });
  }
  for (let i = -4; i < 5; i++)
    B.box(i * 0.2, 0, 0, 0.09, 0.9 * Math.sqrt(1 - (i / 6) ** 2), 0.02, 'wood', { matrix: m, r: 0.003 });
  for (const s of [-0.2, 0.2]) B.box(0, s, 0.018, 1.8, 0.07, 0.02, 'wood', { matrix: m, r: 0.003 });
  for (const s of [-0.8, 0.8]) B.box(s, -0.05, -0.15, 0.06, 1.5, 0.05, 'steel', { matrix: m, r: 0.004 });
}
function oerlikon(B, x, z, ry) {
  // 20 mm gun, trained outboard and up
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z),
    P = { matrix: m, tint: c(0x48565e) };
  B.add(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.34, 0],
        [0.33, 0.04],
        [0.17, 0.3],
        [0.12, 0.95],
        [0.16, 1.0],
        [0.16, 1.1],
        [0, 1.1],
      ].map((p) => new THREE.Vector2(...p)),
      24,
    ),
    'paint',
    P,
  );
  for (const s of [-0.13, 0.13]) B.box(0, 1.25, s, 0.14, 0.34, 0.03, 'paint', { ...P, r: 0.006 });
  const e = m.clone().multiply(new THREE.Matrix4().makeRotationZ(0.42).setPosition(0, 1.36, 0)),
    Q = { matrix: e };
  B.box(-0.12, 0, 0, 0.78, 0.13, 0.12, 'black', { ...Q, r: 0.01 });
  B.cyl(V(0.26, 0, 0), V(0.62, 0, 0), 0.052, 'steel', { ...Q, seg: 14 });
  for (let i = 0; i < 12; i++) {
    const t = new THREE.TorusGeometry(0.056, 0.007, 5, 14);
    t.rotateY(Math.PI / 2).translate(0.28 + i * 0.028, 0, 0);
    B.add(t, 'steel', Q);
  }
  B.cyl(V(0.6, 0, 0), V(1.75, 0, 0), 0.026, 'black', { ...Q, r2: 0.019 });
  B.cyl(V(1.72, 0, 0), V(1.86, 0, 0), 0.024, 'black', { ...Q, r2: 0.036 });
  B.cyl(V(-0.02, 0.21, -0.09), V(-0.02, 0.21, 0.09), 0.19, 'black', { ...Q, seg: 24 });
  B.cyl(V(-0.02, 0.21, 0.09), V(-0.02, 0.21, 0.1), 0.06, 'steel', { ...Q, seg: 14 });
  for (const s of [-1, 1]) {
    B.pipe(
      [
        [-0.45, 0, s * 0.05],
        [-0.62, 0, s * 0.2],
        [-0.72, 0.06, s * 0.22],
        [-0.86, -0.08, s * 0.22],
      ],
      0.016,
      'steel',
      Q,
    );
    B.box(-0.84, -0.03, s * 0.22, 0.05, 0.16, 0.09, 'canvas', { ...Q, tint: c(0x4a4338), r: 0.015 });
    B.box(0.3, 0.2, s * 0.32, 0.018, 0.72, 0.42, 'paint', { ...Q, tint: c(0x56656d), r: 0.004, rot: [0, s * 0.12, 0] });
  }
  B.torus(0.05, 0.004, 0.32, 0.36, 0, 'steel', { ...Q, rot: [0, Math.PI / 2] });
  B.pipe(
    [
      [-0.5, -0.02, 0],
      [-0.58, -0.12, 0],
    ],
    0.014,
    'black',
    Q,
  );
}
