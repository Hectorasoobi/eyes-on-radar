// Per-vertex light bake. Groups: D daylight through windows, L lamps, R red battle lanterns, A ambient occlusion.
// Each vertex traces cosine-weighted rays once; the hits are reused for every bounce and every group.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { WINDOWS, LAMPS, REDS, SWITCHED, ROOMS, DOORS, SUN } from '../../src/ship/plan.js';
// Daylight reaches indoor points only through these openings; outdoor points see the whole sky.
const PORTALS = [
    ...WINDOWS.map((w) => ({ axis: w.axis, at: w.at, a: w.a, y: w.y.map((v) => v + ROOMS[w.room].y) })),
    ...DOORS.filter((d) => ROOMS[d.a].open || ROOMS[d.b].open).map((d) => ({
      axis: d.axis,
      at: d.at,
      a: [d.c - d.w / 2, d.c + d.w / 2],
      y: [d.y + d.sill, d.y + d.h],
    })),
  ],
  up = (l) => ({ ...l, p: [l.p[0], l.p[1] + ROOMS[l.room].y, l.p[2]] });
if (!isMainThread) {
  const { pos, idx, P, N, from, to, RAYS, SHADOW, seedBase, lights, wins, hits, sky, direct, ao, open, sun, S0 } =
    workerData;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  const pos3 = new Float32Array(pos),
    I = g.index.array,
    bvh = new MeshBVH(g, { indirect: true, maxLeafTris: 8 });
  const p = new Float32Array(P),
    n = new Float32Array(N),
    H = new Uint32Array(hits),
    SK = new Float32Array(sky),
    DR = new Float32Array(direct),
    AO = new Float32Array(ao),
    OP = new Uint8Array(open),
    SU = new Float32Array(sun),
    skyL = (y) => (y > -0.02 ? 1.25 - 0.45 * Math.max(0, y) : 0.42);
  const portal = () => {
    for (const W of wins) {
      const dn = W.axis === 'x' ? d.x : d.z;
      if (Math.abs(dn) < 1e-4) continue;
      const t = (W.at - (W.axis === 'x' ? o.x : o.z)) / dn;
      if (t <= 0) continue;
      const y = o.y + d.y * t,
        k = W.axis === 'x' ? o.z + d.z * t : o.x + d.x * t;
      if (y > W.y[0] && y < W.y[1] && k > W.a[0] && k < W.a[1]) return true;
    }
    return false;
  };
  const SUNS = [[0, 0, 0]];
  {
    const u = new THREE.Vector3(S0[2], 0, -S0[0]).normalize(),
      w = new THREE.Vector3(...S0).cross(u).normalize(),
      put = (r, a) =>
        SUNS.push(
          u
            .clone()
            .multiplyScalar(r * Math.cos(a))
            .addScaledVector(w, r * Math.sin(a))
            .toArray(),
        );
    for (let k = 0; k < 4; k++) put(0.028, k * 1.5708 + 0.4);
    for (let k = 0; k < 20; k++) put(0.028 * Math.sqrt((k + 0.5) / 20), k * 2.39996);
  }
  let s = 1 + seedBase;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647,
    ray = new THREE.Ray(),
    o = ray.origin,
    d = ray.direction,
    q = new THREE.Vector3();
  for (let v = from; v < to; v++) {
    const nx = n[v * 3],
      ny = n[v * 3 + 1],
      nz = n[v * 3 + 2];
    o.set(p[v * 3] + nx * 0.006, p[v * 3 + 1] + ny * 0.006, p[v * 3 + 2] + nz * 0.006);
    const sg = nz >= 0 ? 1 : -1,
      a = -1 / (sg + nz),
      b = nx * ny * a,
      t1 = [1 + sg * nx * nx * a, sg * b, -sg * nx],
      t2 = [b, sg + ny * ny * a, -ny];
    let S = 0,
      A = 0;
    const jx = rnd(),
      jy = rnd();
    for (let r = 0; r < RAYS; r++) {
      const u = (r + 0.5) / RAYS + jx,
        w = (r * 0.61803398875 + jy) % 1,
        uu = u % 1,
        rr = Math.sqrt(uu),
        ph = w * 6.2831853,
        cx = rr * Math.cos(ph),
        cy = rr * Math.sin(ph),
        cz = Math.sqrt(1 - uu);
      d.set(t1[0] * cx + t2[0] * cy + nx * cz, t1[1] * cx + t2[1] * cy + ny * cz, t1[2] * cx + t2[2] * cy + nz * cz);
      const h = bvh.raycastFirst(ray, THREE.DoubleSide);
      let id = 0xffffffff;
      if (h && h.distance < 60) {
        const f = h.faceIndex * 3;
        let best = 1e9;
        for (let k = 0; k < 3; k++) {
          const j = I[f + k],
            e =
              (pos3[j * 3] - h.point.x) ** 2 + (pos3[j * 3 + 1] - h.point.y) ** 2 + (pos3[j * 3 + 2] - h.point.z) ** 2;
          if (e < best) {
            best = e;
            id = j;
          }
        }
        A += Math.min(1, h.distance / 0.7);
        const bf = h.face ? h.face.normal.dot(d) > 0 : false;
        if (bf) id = 0xffffffff;
      } else {
        A += 1;
        if (OP[v] || portal()) S += skyL(d.y);
      }
      H[v * RAYS + r] = id;
    }
    SK[v] = (S / RAYS) * Math.PI;
    AO[v] = A / RAYS;
    {
      const c = nx * S0[0] + ny * S0[1] + nz * S0[2];
      let vis = 0;
      if (c > -0.05)
        // the same points of the sun for every vertex: an even edge of the shadow instead of a speckled one
        for (let k = 0; k < SUNS.length; k++) {
          const [x, y, z] = SUNS[k];
          d.set(S0[0] + x, S0[1] + y, S0[2] + z).normalize();
          if (!bvh.raycastFirst(ray, THREE.DoubleSide) && (OP[v] || portal())) vis++;
          if (k === 4 && (vis === 0 || vis === 5)) {
            vis = vis ? SUNS.length : 0;
            break;
          }
        }
      SU[v] = vis / SUNS.length;
    }
    for (let L = 0; L < 2; L++) {
      let E = 0;
      for (const l of lights[L]) {
        const dx = l.p[0] - o.x,
          dy = l.p[1] - o.y,
          dz = l.p[2] - o.z;
        if (dx * dx + dy * dy + dz * dz > 80 || dx * nx + dy * ny + dz * nz < -l.r) continue;
        let sum = 0,
          vis = 0,
          used = 0;
        for (let k = 0; k < SHADOW; k++) {
          if (k === 3 && (vis === 0 || vis === 3)) break;
          used++;
          const z = rnd() * 2 - 1,
            f = rnd() * 6.283,
            rq = Math.sqrt(1 - z * z) * l.r;
          q.set(dx + rq * Math.cos(f), dy + z * l.r, dz + rq * Math.sin(f));
          const D = q.length();
          d.copy(q).divideScalar(D);
          const c = d.x * nx + d.y * ny + d.z * nz;
          if (c <= 0) continue;
          const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, D - l.r - 0.09);
          if (!h) {
            vis++;
            sum += c / Math.max(0.05, D * D);
          }
        }
        E += (sum / used) * l.i;
      }
      DR[v * 2 + L] = E;
    }
  }
  parentPort.postMessage('done');
}
export async function bake(parts, { RAYS = 96, SHADOW = 8 } = {}) {
  const lit = parts.filter((p) => !p.noBake && !/^tex:(hull18|capt)$/.test(p.mat)), // letters of paint throw no shadow
    nv = parts.reduce((s, p) => s + p.pos.length / 3, 0),
    sh = (T, n) => new T(new SharedArrayBuffer(n * T.BYTES_PER_ELEMENT));
  let o = 0;
  for (const p of parts) {
    p.v0 = o;
    o += p.pos.length / 3;
  }
  const P = sh(Float32Array, nv * 3),
    N = sh(Float32Array, nv * 3),
    pos = sh(Float32Array, nv * 3),
    idx = sh(
      Uint32Array,
      lit.reduce((s, p) => s + p.idx.length, 0),
    ),
    alb = new Float32Array(nv);
  let q = 0;
  for (const p of parts) {
    pos.set(p.pos, p.v0 * 3);
    N.set(p.nrm, p.v0 * 3);
    const n = p.pos.length / 3,
      cen = new Float32Array(n * 3),
      cnt = new Uint16Array(n);
    for (let i = 0; i < p.idx.length; i += 3) {
      const [a, b, c] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
      for (const v of [a, b, c]) {
        cnt[v]++;
        for (let k = 0; k < 3; k++) cen[v * 3 + k] += (p.pos[a * 3 + k] + p.pos[b * 3 + k] + p.pos[c * 3 + k]) / 3;
      }
    }
    for (let v = 0; v < n; v++) {
      const w = p.prop ? 0.04 : 0.12;
      for (let k = 0; k < 3; k++)
        P[(p.v0 + v) * 3 + k] = p.pos[v * 3 + k] * (1 - w) + (cnt[v] ? cen[v * 3 + k] / cnt[v] : p.pos[v * 3 + k]) * w;
      const t = p.col;
      alb[p.v0 + v] = Math.min(
        0.82,
        p.prop ? 0.3 : (0.2126 * t[v * 3] + 0.7152 * t[v * 3 + 1] + 0.0722 * t[v * 3 + 2]) * 0.95,
      );
    }
  }
  for (const p of lit) for (let i = 0; i < p.idx.length; i++) idx[q++] = p.v0 + p.idx[i];
  const hits = sh(Uint32Array, nv * RAYS),
    sky = sh(Float32Array, nv),
    direct = sh(Float32Array, nv * 2),
    ao = sh(Float32Array, nv),
    T = Math.max(4, os.cpus().length - 4),
    jobs = T,
    lights = [
      LAMPS.map((l) => ({ ...up(l), r: 0.09 })),
      [
        ...REDS.filter((l) => l.room !== 'cabin').map((l) => ({ ...up(l), r: 0.06 })),
        ...SWITCHED.map((l) => ({ ...up(l), r: 0.09 })),
      ],
    ],
    open = sh(Uint8Array, nv),
    sun = sh(Float32Array, nv),
    sl = Math.hypot(...SUN),
    S0 = SUN.map((v) => v / sl),
    t0 = Date.now();
  for (const p of parts) if (p.open) open.fill(1, p.v0, p.v0 + p.pos.length / 3);
  await Promise.all(
    Array.from(
      { length: jobs },
      (_, j) =>
        new Promise((ok, no) => {
          const w = new Worker(fileURLToPath(import.meta.url), {
            workerData: {
              pos: pos.buffer,
              idx: idx.buffer,
              P: P.buffer,
              N: N.buffer,
              from: Math.floor((nv * j) / jobs),
              to: Math.floor((nv * (j + 1)) / jobs),
              RAYS,
              SHADOW,
              seedBase: j * 7919,
              lights,
              wins: PORTALS,
              open: open.buffer,
              sun: sun.buffer,
              S0,
              hits: hits.buffer,
              sky: sky.buffer,
              direct: direct.buffer,
              ao: ao.buffer,
            },
          });
          w.on('message', ok);
          w.on('error', no);
        }),
    ),
  );
  console.log(
    'traced',
    nv,
    'verts',
    ((nv * RAYS) / 1e6).toFixed(0) + 'M rays',
    ((Date.now() - t0) / 1000).toFixed(1) + 's',
  );
  const sunE = new Float32Array(nv);
  for (let v = 0; v < nv; v++)
    sunE[v] = sun[v] * Math.max(0, N[v * 3] * S0[0] + N[v * 3 + 1] * S0[1] + N[v * 3 + 2] * S0[2]) * 4.5;
  const out = [];
  for (const g of [0, 1, 2]) {
    const E0 = new Float32Array(nv);
    for (let v = 0; v < nv; v++) E0[v] = g === 0 ? sky[v] * (open[v] ? 1.05 : 2.2) : direct[v * 2 + g - 1];
    let E = E0.slice();
    for (let b = 0; b < 4; b++) {
      const X = new Float32Array(nv);
      for (let v = 0; v < nv; v++) {
        let s = 0;
        for (let r = 0; r < RAYS; r++) {
          const h = hits[v * RAYS + r];
          if (h !== 0xffffffff) s += (E[h] + (g === 0 ? sunE[h] : 0)) * alb[h];
        }
        X[v] = E0[v] + s / RAYS;
      }
      E = X;
    }
    out.push(E);
  }
  // Smooth noise across welded neighbours.
  const link = (p) => {
    const n = p.pos.length / 3,
      sum = new Float32Array(n),
      c = new Uint16Array(n);
    for (const E of [...out, ao]) {
      for (let it = 0; it < (p.prop ? 1 : 2); it++) {
        sum.fill(0);
        c.fill(0);
        for (let i = 0; i < p.idx.length; i += 3)
          for (let k = 0; k < 3; k++) {
            const a = p.idx[i + k],
              b = p.idx[i + ((k + 1) % 3)];
            sum[a] += E[p.v0 + b];
            c[a]++;
            sum[b] += E[p.v0 + a];
            c[b]++;
          }
        for (let v = 0; v < n; v++) if (c[v]) E[p.v0 + v] = E[p.v0 + v] * 0.5 + (sum[v] / c[v]) * 0.5;
      }
    }
  }; // Surfaces meet at shared points: give coincident vertices the same light so no seams show.
  const bins = new Map();
  for (const p of parts) {
    if (p.prop || p.noBake) continue;
    const n = p.pos.length / 3;
    for (let v = 0; v < n; v++) {
      const k =
        [0, 1, 2].map((j) => Math.round(p.pos[v * 3 + j] * 500)).join() +
        '|' +
        [0, 1, 2].map((j) => Math.round(p.nrm[v * 3 + j] * 3)).join();
      const b = bins.get(k);
      if (b) b.push(p.v0 + v);
      else bins.set(k, [p.v0 + v]);
    }
  }
  const shared = [...bins.values()].filter((b) => b.length > 1);
  const merge = () => {
    for (const E of [...out, ao])
      for (const b of shared) {
        let m = 0;
        for (const v of b) m += E[v];
        m /= b.length;
        for (const v of b) E[v] = m;
      }
  };
  for (let k = 0; k < 2; k++) {
    merge();
    parts.forEach(link);
  }
  merge();
  return { D: out[0], L: out[1], R: out[2], A: ao, S: sun };
}
