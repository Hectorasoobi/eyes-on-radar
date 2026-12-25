// Geometry kit: every surface is subdivided so light can be baked per vertex.
import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 11;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export class Builder {
  constructor() {
    this.parts = [];
    this.room = 'corridor';
    this.oy = 0;
    this.open = false;
  } // oy: height of the room being built
  // geo: BufferGeometry in world space. mat: runtime material name. tint: rgb multiplier. uv: 'box' projects in metres.
  add(geo, mat, { tint = [1, 1, 1], uv = 'box', matrix, albedo = 0.6 } = {}) {
    let g = geo;
    if (matrix) {
      g = geo.clone().applyMatrix4(matrix);
    }
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const n = g.attributes.position.count,
      P = g.attributes.position,
      N = g.attributes.normal,
      U = new Float32Array(n * 2);
    if (uv === 'box')
      for (let i = 0; i < n; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i),
          ax = Math.abs(N.getX(i)),
          ay = Math.abs(N.getY(i)),
          az = Math.abs(N.getZ(i));
        if (ay >= ax && ay >= az) {
          U[i * 2] = x;
          U[i * 2 + 1] = z;
        } else if (ax >= az) {
          U[i * 2] = z;
          U[i * 2 + 1] = y;
        } else {
          U[i * 2] = x;
          U[i * 2 + 1] = y;
        }
      }
    else if (g.attributes.uv) U.set(g.attributes.uv.array);
    const C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) C.set(tint, i * 3);
    const pos = Float32Array.from(P.array);
    if (this.oy) for (let i = 1; i < pos.length; i += 3) pos[i] += this.oy;
    this.parts.push({
      room: this.room,
      open: this.open,
      mat,
      albedo,
      pos,
      nrm: Float32Array.from(N.array),
      uv: U,
      col: C,
      idx: Uint32Array.from(g.index.array),
    });
    return this;
  }
  // Flat grid: corner o, edges u and v (vectors); normal = u x v.
  quad(o, u, v, mat, opt = {}) {
    const cell = opt.cell || 0.15,
      nu = Math.max(1, Math.round(u.length() / cell)),
      nv = Math.max(1, Math.round(v.length() / cell)),
      n = u.clone().cross(v).normalize(),
      pos = [],
      nrm = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const p = o
          .clone()
          .addScaledVector(u, i / nu)
          .addScaledVector(v, j / nv);
        pos.push(p.x, p.y, p.z);
        nrm.push(n.x, n.y, n.z);
        uv.push(i / nu, j / nv);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i,
          b = a + 1,
          c = a + nu + 1,
          d = c + 1;
        if ((i + j) & 1) idx.push(a, b, d, a, d, c);
        else idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return this.add(g, mat, opt);
  }
  // Flat rectangle with rectangular holes. axis: normal axis, at: position, dir: normal sign, U/V: ranges, holes: [u0,u1,v0,v1]. U,V = (z,y) for x, (x,y) for z, (x,z) for y.
  sheet(axis, at, dir, U, V2, holes, mat, opt = {}) {
    const cut = (r, i) =>
        [...new Set([...r, ...holes.flatMap((h) => [h[i], h[i + 1]])])]
          .filter((v) => v >= r[0] - 1e-6 && v <= r[1] + 1e-6)
          .sort((a, b) => a - b),
      A = cut(U, 0),
      C = cut(V2, 2);
    for (let i = 0; i + 1 < A.length; i++)
      for (let j = 0; j + 1 < C.length; j++) {
        const a = (A[i] + A[i + 1]) / 2,
          b = (C[j] + C[j + 1]) / 2,
          w = A[i + 1] - A[i],
          h = C[j + 1] - C[j];
        if (w < 1e-4 || h < 1e-4 || holes.some((q) => a > q[0] && a < q[1] && b > q[2] && b < q[3])) continue;
        const o = typeof opt === 'function' ? opt(a, b) : opt;
        if (axis === 'x')
          this.quad(dir > 0 ? V(at, C[j], A[i + 1]) : V(at, C[j], A[i]), V(0, 0, dir > 0 ? -w : w), V(0, h, 0), mat, o);
        else if (axis === 'z')
          this.quad(dir > 0 ? V(A[i], C[j], at) : V(A[i + 1], C[j], at), V(dir > 0 ? w : -w, 0, 0), V(0, h, 0), mat, o);
        else this.quad(V(A[i], at, C[j]), dir > 0 ? V(0, 0, h) : V(w, 0, 0), dir > 0 ? V(w, 0, 0) : V(0, 0, h), mat, o);
      }
    return this;
  }
  lathe(pts, x, y, z, mat, opt = {}) {
    const g = new THREE.LatheGeometry(
      pts.map((p) => new THREE.Vector2(...p)),
      opt.seg || 20,
    );
    if (opt.rot)
      g.rotateX(opt.rot[0])
        .rotateY(opt.rot[1] || 0)
        .rotateZ(opt.rot[2] || 0);
    g.translate(x, y, z);
    return this.add(g, mat, opt);
  }
  torus(R, r, x, y, z, mat, opt = {}) {
    const g = new THREE.TorusGeometry(R, r, opt.sides || 8, opt.seg || 28, opt.arc || 6.2832);
    if (opt.rot)
      g.rotateX(opt.rot[0])
        .rotateY(opt.rot[1] || 0)
        .rotateZ(opt.rot[2] || 0);
    g.translate(x, y, z);
    return this.add(g, mat, opt);
  }
  box(cx, cy, cz, w, h, d, mat, opt = {}) {
    const cell = opt.cell || 0.2,
      r = opt.r ?? 0.008,
      s = (x) => Math.max(1, Math.min(40, Math.round(x / cell)));
    const g =
      r && Math.min(w, h, d) > r * 3
        ? bevelBox(w, h, d, r, s(w), s(h), s(d))
        : new THREE.BoxGeometry(w, h, d, s(w), s(h), s(d));
    const m = new THREE.Matrix4();
    if (opt.rot) m.makeRotationFromEuler(new THREE.Euler(...opt.rot));
    m.setPosition(cx, cy, cz);
    return this.add(g, mat, { ...opt, matrix: opt.matrix ? opt.matrix.clone().multiply(m) : m });
  }
  cyl(a, b, r, mat, opt = {}) {
    const d = b.clone().sub(a),
      L = d.length(),
      g = new THREE.CylinderGeometry(opt.r2 ?? r, r, L, opt.seg || 14, Math.max(1, Math.round(L / 0.2)), !!opt.open),
      m = new THREE.Matrix4().compose(
        a.clone().lerp(b, 0.5),
        new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()),
        V(1, 1, 1),
      );
    return this.add(g, mat, { ...opt, matrix: opt.matrix ? opt.matrix.clone().multiply(m) : m });
  }
  // Pipe along points with rounded elbows. Flanges are added every `flange` metres.
  pipe(pts, r, mat, opt = {}) {
    const P = pts.map((p) => V(...p)),
      k = opt.bend ?? r * 2.6,
      path = [];
    P.forEach((p, i) => {
      if (!i || i === P.length - 1) return path.push(p);
      const a = p.clone().add(
          P[i - 1]
            .clone()
            .sub(p)
            .setLength(Math.min(k, P[i - 1].distanceTo(p) * 0.45)),
        ),
        b = p.clone().add(
          P[i + 1]
            .clone()
            .sub(p)
            .setLength(Math.min(k, P[i + 1].distanceTo(p) * 0.45)),
        );
      for (let t = 0; t <= 5; t++) {
        const s = t / 5;
        path.push(
          a
            .clone()
            .multiplyScalar((1 - s) ** 2)
            .addScaledVector(p, 2 * s * (1 - s))
            .addScaledVector(b, s * s),
        );
      }
    });
    const out = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const n = Math.ceil(path[i].distanceTo(path[i - 1]) / 0.22);
      for (let j = 1; j <= n; j++) out.push(path[i - 1].clone().lerp(path[i], j / n));
    }
    const seg = opt.seg || (r > 0.03 ? 12 : 7),
      pos = [],
      nrm = [],
      uv = [],
      idx = [];
    let N = null,
      L = 0;
    out.forEach((p, i) => {
      const T = (out[i + 1] || p)
        .clone()
        .sub(out[i - 1] || p)
        .normalize();
      if (!N) N = Math.abs(T.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      N = N.clone()
        .sub(T.clone().multiplyScalar(N.dot(T)))
        .normalize();
      const B = T.clone().cross(N);
      if (i) L += p.distanceTo(out[i - 1]);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2,
          n = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        nrm.push(n.x, n.y, n.z);
        uv.push((s / seg) * r * 6.28, L);
      }
    });
    for (let i = 0; i < out.length - 1; i++)
      for (let s = 0; s < seg; s++) {
        const a = i * (seg + 1) + s,
          b = a + 1,
          c = a + seg + 1,
          d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.add(g, mat, { ...opt, uv: 'own' });
    if (opt.flange)
      for (let i = 1; i < P.length; i++) {
        const L2 = P[i].distanceTo(P[i - 1]),
          dir = P[i]
            .clone()
            .sub(P[i - 1])
            .normalize();
        for (let t = opt.flange * 0.5; t < L2 - 0.1; t += opt.flange) {
          const c = P[i - 1].clone().addScaledVector(dir, t);
          this.cyl(c.clone().addScaledVector(dir, -0.022), c.clone().addScaledVector(dir, -0.002), r * 1.65, mat, opt);
          this.cyl(c.clone().addScaledVector(dir, 0.002), c.clone().addScaledVector(dir, 0.022), r * 1.65, mat, opt);
        }
      }
    return this;
  }
  rivet(p, n, mat, opt = {}) {
    const r = opt.r || 0.011,
      a = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0),
      b = a.clone().cross(n),
      pos = [p.x + n.x * r * 0.6, p.y + n.y * r * 0.6, p.z + n.z * r * 0.6],
      nrm = [n.x, n.y, n.z],
      idx = [];
    for (let i = 0; i < 6; i++) {
      const t = i * 1.0472,
        d = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, -Math.sin(t));
      pos.push(p.x + d.x * r, p.y + d.y * r, p.z + d.z * r);
      d.addScaledVector(n, 0.35).normalize();
      nrm.push(d.x, d.y, d.z);
      idx.push(0, 1 + ((i + 1) % 6), 1 + i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return this.add(g, mat, opt);
  }
  shape(shape, depth, matrix, mat, opt = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: opt.curve || 8,
    });
    let t = new TessellateModifier(0.13, 5).modify(g);
    t.deleteAttribute('uv');
    t = mergeVertices(t, 1e-4);
    return this.add(t, mat, { ...opt, matrix });
  }
}

// Box with rounded edges, shaded smooth, so highlights catch the corners.
export function bevelBox(w, h, d, r, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.BoxGeometry(w, h, d, sx + 2, sy + 2, sz + 2),
    P = g.attributes.position,
    N = g.attributes.normal,
    half = [w / 2, h / 2, d / 2],
    seg = [sx, sy, sz],
    p = [0, 0, 0];
  for (let i = 0; i < P.count; i++) {
    p[0] = P.getX(i);
    p[1] = P.getY(i);
    p[2] = P.getZ(i);
    const c = [0, 0, 0],
      q = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const n = seg[k] + 2,
        t = Math.round((p[k] / (2 * half[k]) + 0.5) * n),
        inner = half[k] - r;
      c[k] = t === 0 ? -inner : t === n ? inner : -inner + ((t - 1) / (n - 2 || 1)) * 2 * inner;
      q[k] = t === 0 ? -1 : t === n ? 1 : 0;
    }
    const L = Math.hypot(...q),
      fn = [N.getX(i), N.getY(i), N.getZ(i)],
      edge = q.filter((v) => v).length > 1,
      m = edge ? q.map((v) => v / L) : fn;
    P.setXYZ(i, c[0] + m[0] * r, c[1] + m[1] * r, c[2] + m[2] * r);
    N.setXYZ(i, ...m);
  }
  return g;
}
export function roundRect(w, h, r, y0 = 0) {
  const s = new THREE.Shape(),
    x = w / 2,
    a = y0,
    b = y0 + h;
  s.moveTo(-x + r, a);
  s.lineTo(x - r, a);
  s.quadraticCurveTo(x, a, x, a + r);
  s.lineTo(x, b - r);
  s.quadraticCurveTo(x, b, x - r, b);
  s.lineTo(-x + r, b);
  s.quadraticCurveTo(-x, b, -x, b - r);
  s.lineTo(-x, a + r);
  s.quadraticCurveTo(-x, a, -x + r, a);
  return s;
}
