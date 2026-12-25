// Makes the blanket animation of the first scene. Runs once in the browser (see bake.mjs), slowly and with a fine mesh, and writes
// public/models/blanket.glz. The game itself only plays the result back: no physics at run time, the same on every computer.
window.BAKE = async ({ nx = 37, ny = 48, w = 1.34, h = 1.74, fps = 30, end = 4.9, sub = 4, iter = 16 } = {}) => {
  const W = G.wake,
    body = W.body,
    F = G.Y.A,
    BED = F + 0.545,
    V = G.cam.position.constructor,
    bone = (n, o = new V()) => body.bone[n].getWorldPosition(o),
    n = nx * ny,
    id = (i, j) => j * nx + i;
  const P = new Float64Array(n * 3),
    O = new Float64Array(n * 3),
    dx = w / (nx - 1),
    dy = h / (ny - 1),
    L = [];
  const link = (a, b, l, k) => L.push([a * 3, b * 3, l, k]);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const D = Math.hypot(dx, dy);
      if (i + 1 < nx) link(id(i, j), id(i + 1, j), dx, 1);
      if (j + 1 < ny) link(id(i, j), id(i, j + 1), dy, 1);
      if (i + 1 < nx && j + 1 < ny) {
        link(id(i, j), id(i + 1, j + 1), D, 0.45);
        link(id(i + 1, j), id(i, j + 1), D, 0.45);
      }
      for (const [s, k] of [
        [2, 0.22],
        [4, 0.1],
      ]) {
        if (i + s < nx) link(id(i, j), id(i + s, j), dx * s, -k);
        if (j + s < ny) link(id(i, j), id(i, j + s), dy * s, -k);
      }
    } // negative: only resists folding, not stretching
  // --- what the cloth lies on: capsules around the bones, as thick as the clothes really are ---
  const CAP = [];
  for (const s of ['L', 'R'])
    CAP.push(
      [`${s}_Thigh`, `${s}_Calf`, [`${s}_Thigh`]],
      [`${s}_Calf`, `${s}_Foot`, [`${s}_Calf`]],
      [`${s}_Foot`, `${s}_Toe0`, [`${s}_Foot`, `${s}_Toe0`]],
      [`${s}_Thigh`, `${s}_UpperArm`, ['Spine', 'Spine1', 'Spine2', 'Pelvis', `${s}_Clavicle`]],
      [`${s}_UpperArm`, `${s}_Forearm`, [`${s}_UpperArm`]],
      [`${s}_Forearm`, `${s}_Hand`, [`${s}_Forearm`]],
    );
  CAP.push(['Pelvis', 'Neck', ['Spine', 'Spine1', 'Spine2', 'Pelvis']]);
  const seg = (p, a, b) => {
    const d = b.clone().sub(a),
      t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / (d.lengthSq() || 1)));
    return p.distanceTo(a.clone().addScaledVector(d, t));
  };
  W.pose(0);
  body.root.updateMatrixWorld(true);
  const by = new Map();
  body.root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry.attributes,
      p = new V();
    for (let i = 0; i < g.position.count; i++) {
      let m = 0,
        b = 0;
      for (let k = 0; k < 4; k++) {
        const x = g.skinWeight.getComponent(i, k);
        if (x > m) {
          m = x;
          b = g.skinIndex.getComponent(i, k);
        }
      }
      const name = o.skeleton.bones[b].name.replace('Bip01_', '');
      o.getVertexPosition(i, p);
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(p.clone().applyMatrix4(o.matrixWorld));
    }
  });
  const R = CAP.map(([a, b, names]) => {
    const A = bone(a),
      B = bone(b),
      d = [];
    for (const k of names)
      for (const p of by.get(k) ?? []) {
        let q = seg(p, A, B);
        if (names.length > 3)
          for (const [a2, b2, n2] of CAP) if (n2.length > 3) q = Math.min(q, seg(p, bone(a2), bone(b2)));
        d.push(q);
      }
    d.sort((x, y) => x - y);
    const top = { Thigh: 0.1, Calf: 0.072, Foot: 0.062, UpperArm: 0.06, Forearm: 0.05 }[names[0].slice(2)] ?? 0.13;
    return Math.min(top, d[Math.floor(d.length * 0.9)] ?? 0.05) + 0.012;
  });
  const fixed = [
    [2.34, F, 6.55, 2.34, F + 2.4, 6.55, 0.03],
    [4.36, F, 6.55, 4.36, F + 2.4, 6.55, 0.03],
    [2.34, F + 0.42, 6.55, 4.36, F + 0.42, 6.55, 0.03],
    [2.34, F + 0.72, 6.55, 2.34, F + 0.72, 7.34, 0.03],
    [2.62, F + 0.42, 6.53, 2.62, F + 1.42, 6.53, 0.024],
    [2.9, F + 0.42, 6.53, 2.9, F + 1.42, 6.53, 0.024],
    ...[0.68, 0.93, 1.18].map((y) => [2.62, F + y, 6.53, 2.9, F + y, 6.53, 0.022]),
  ];
  let caps = [],
    prev = [];
  const scan = () => {
    prev = caps;
    caps = [
      ...CAP.map(([a, b], i) => {
        const A = bone(a),
          B = bone(b);
        return [A.x, A.y, A.z, B.x, B.y, B.z, R[i]];
      }),
      ...fixed,
    ];
  };
  const bed = { x0: 2.37, x1: 4.34, z0: 6.565, z1: 7.4, y: BED + 0.012 },
    floor = F + 0.022,
    wall = 7.36,
    pin = new Map();
  const collide = (mu) => {
    for (let k = 0; k < n * 3; k += 3) {
      let x = P[k],
        y = P[k + 1],
        z = P[k + 2],
        hit = 0;
      for (const c of caps) {
        const bx = c[3] - c[0],
          by2 = c[4] - c[1],
          bz = c[5] - c[2];
        let t = ((x - c[0]) * bx + (y - c[1]) * by2 + (z - c[2]) * bz) / (bx * bx + by2 * by2 + bz * bz || 1);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const X = x - c[0] - bx * t,
          Y = y - c[1] - by2 * t,
          Z = z - c[2] - bz * t,
          d = Math.sqrt(X * X + Y * Y + Z * Z) || 1e-6;
        if (d < c[6]) {
          const f = c[6] / d;
          x = c[0] + bx * t + X * f;
          y = c[1] + by2 * t + Y * f;
          z = c[2] + bz * t + Z * f;
          hit = mu;
        }
      }
      if (x > bed.x0 - 0.012 && x < bed.x1 && z > bed.z0 - 0.012 && y < bed.y && y > bed.y - 0.17) {
        const dz = z - (bed.z0 - 0.012),
          dX = x - (bed.x0 - 0.012),
          up = bed.y - y;
        if (up <= dz && up <= dX) y = bed.y;
        else if (dz < dX) z = bed.z0 - 0.012;
        else x = bed.x0 - 0.012;
        hit = mu * 1.1;
      }
      if (z > wall) z = wall;
      if (y < floor) {
        y = floor;
        hit = mu * 1.3;
      }
      if (hit) {
        O[k] += (x - O[k]) * hit;
        O[k + 2] += (z - O[k + 2]) * hit;
      }
      P[k] = x;
      P[k + 1] = y;
      P[k + 2] = z;
    }
  };
  // The blanket is thick: two parts of it never come closer than 2 cm.
  const T = 0.021,
    self = () => {
      const S = T,
        H = new Map(),
        key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
      for (let i = 0; i < n; i++) {
        const k = key(Math.floor(P[i * 3] / S), Math.floor(P[i * 3 + 1] / S), Math.floor(P[i * 3 + 2] / S));
        let c = H.get(k);
        if (!c) H.set(k, (c = []));
        c.push(i);
      }
      for (let i = 0; i < n; i++) {
        const a = i * 3,
          X = Math.floor(P[a] / S),
          Y = Math.floor(P[a + 1] / S),
          Z = Math.floor(P[a + 2] / S),
          ia = i % nx,
          ja = (i / nx) | 0;
        for (let u = -1; u < 2; u++)
          for (let v = -1; v < 2; v++)
            for (let q = -1; q < 2; q++) {
              const c = H.get(key(X + u, Y + v, Z + q));
              if (c)
                for (const m of c) {
                  if (m <= i || (Math.abs((m % nx) - ia) < 3 && Math.abs(((m / nx) | 0) - ja) < 3)) continue;
                  const b = m * 3,
                    ex = P[b] - P[a],
                    ey = P[b + 1] - P[a + 1],
                    ez = P[b + 2] - P[a + 2],
                    d = Math.sqrt(ex * ex + ey * ey + ez * ez);
                  if (d < T && d > 1e-6) {
                    const f = ((T - d) / d) * 0.42;
                    P[a] -= ex * f;
                    P[a + 1] -= ey * f;
                    P[a + 2] -= ez * f;
                    P[b] += ex * f;
                    P[b + 1] += ey * f;
                    P[b + 2] += ez * f;
                  }
                }
            }
      }
    };
  const step = (dt, damp, mu) => {
    const g = -9.8 * dt * dt,
      cap = 3.2 * dt;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      for (let j = 0; j < 3; j++) {
        const v = (P[k + j] - O[k + j]) * damp;
        O[k + j] = P[k + j];
        P[k + j] += Math.max(-cap, Math.min(cap, v));
      }
      P[k + 1] += g;
    }
    for (let it = 0; it < iter; it++) {
      for (const [a, b, l, k] of L) {
        const X = P[b] - P[a],
          Y = P[b + 1] - P[a + 1],
          Z = P[b + 2] - P[a + 2],
          d = Math.sqrt(X * X + Y * Y + Z * Z) || 1e-6;
        if (k < 0 && d > l) continue;
        const f = ((d - l) / d) * 0.5 * Math.abs(k);
        P[a] += X * f;
        P[a + 1] += Y * f;
        P[a + 2] += Z * f;
        P[b] -= X * f;
        P[b + 1] -= Y * f;
        P[b + 2] -= Z * f;
      }
      for (const [i, p] of pin) {
        P[i * 3] = p[0];
        P[i * 3 + 1] = p[1];
        P[i * 3 + 2] = p[2];
      }
      if (it % 4 === 3) {
        self();
        collide(mu / (iter / 4));
      }
    }
  };
  // Lay it over the sleeper: from the chest to the feet, hanging over the open side of the bunk.
  const x0 = 4.0,
    z0 = 6.24;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = id(i, j) * 3;
      O[k] = P[k] = x0 - dy * j;
      O[k + 1] = P[k + 1] = BED + 0.36 + Math.sin(i * 0.5 + j * 0.31) * 0.004;
      O[k + 2] = P[k + 2] = z0 + dx * i * 0.84;
    }
  W.pose(0);
  scan();
  const dt = 1 / (60 * sub);
  const tuck = () => {
    for (let j = 0; j < ny; j++) {
      pin.set(id(nx - 1, j), [x0 - dy * j, BED + 0.014, 7.352]);
      pin.set(id(nx - 2, j), [x0 - dy * j, BED + 0.014, 7.318]);
    }
  };
  tuck();
  for (let i = 0; i < 150 * sub; i++) {
    step(dt, 0.985, 1.1);
    if (i % 200 === 0) await new Promise((r) => setTimeout(r));
  }
  // The fist closes around the nearest piece of the hem.
  const hand = new V(),
    grab = [];
  W.pose(0.6);
  bone('R_Hand', hand);
  const grip = () => {
    const f = bone('R_Finger2'),
      H = bone('R_Hand');
    return H.lerp(f, 0.95);
  };
  let best = 9,
    bi = 0;
  {
    const g = grip();
    for (let i = 0; i < nx; i++) {
      const k = id(i, 0) * 3,
        d = Math.hypot(P[k] - g.x, P[k + 1] - g.y, P[k + 2] - g.z);
      if (d < best) {
        best = d;
        bi = i;
      }
    }
  }
  for (let j = 0; j < 3; j++) for (let q = -2; q < 3; q++) grab.push([Math.max(0, Math.min(nx - 1, bi + q)), j, q]);
  const frames = [],
    from = new Map(),
    N = Math.round(end * fps);
  const save = () => frames.push(Float32Array.from(P));
  save();
  const info = { grip: +best.toFixed(3), radii: R.map((r) => +r.toFixed(3)).join(' ') };
  for (let f = 1; f <= N; f++) {
    for (let s = 0; s < 2 * sub; s++) {
      const t = (f - 1 + (s + 1) / (2 * sub)) / fps;
      W.pose(t);
      scan();
      pin.clear();
      if (t < W.GRAB[0] + 0.15) tuck();
      if (t > W.GRAB[0] && t < W.GRAB[1]) {
        const g = grip(),
          k = Math.min(1, (t - W.GRAB[0]) / 0.12);
        for (const [i, j, q] of grab) {
          const m = id(i, j),
            a = m * 3;
          if (!from.has(m)) from.set(m, [P[a], P[a + 1], P[a + 2]]);
          const o = from.get(m),
            to = [g.x - 0.018 * j, g.y - 0.004 - 0.016 * j, g.z + q * 0.015];
          pin.set(
            m,
            o.map((v, e) => v + (to[e] - v) * k),
          );
        }
      }
      step(dt, t > 3.6 ? 0.975 : 0.992, t < W.GRAB[1] ? 0.5 : 0.9);
    }
    save();
    if (f % 4 === 0) await new Promise((r) => setTimeout(r));
  }
  // Smooth in time (removes the tremble of the solver), then pack: whole tenths of a millimetre, as differences between frames.
  const M = frames.length,
    out = frames.map((f, i) => {
      if (i === 0 || i === M - 1) return f;
      const a = frames[i - 1],
        b = frames[i + 1],
        q = new Float32Array(f.length);
      for (let k = 0; k < f.length; k++) q[k] = f[k] * 0.5 + (a[k] + b[k]) * 0.25;
      return q;
    });
  const o = [3.2, F, 6.8],
    data = new Int16Array(4 + M * n * 3);
  data.set([nx, ny, fps, M]);
  let last = new Int32Array(n * 3);
  out.forEach((f, i) => {
    for (let c = 0; c < 3; c++)
      for (let k = 0; k < n; k++) {
        const v = Math.round((f[k * 3 + c] - o[c]) * 5000);
        data[4 + i * n * 3 + c * n + k] = v - last[k * 3 + c];
        last[k * 3 + c] = v;
      }
  });
  const raw = new Uint8Array(data.buffer),
    split = new Uint8Array(raw.length);
  for (let i = 0, H = raw.length / 2; i < H; i++) {
    split[i] = raw[i * 2];
    split[H + i] = raw[i * 2 + 1];
  }
  let s = '';
  for (let i = 0; i < split.length; i += 8192) s += String.fromCharCode(...split.subarray(i, i + 8192));
  info.frames = M;
  info.raw = raw.length;
  return JSON.stringify({ info, data: btoa(s) });
};
