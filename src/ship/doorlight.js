// The light on the ship was worked out with every door wide open. The two doors that fold back against the outer wall were black while they were shut,
// and so was the piece of wall they hide. A shut door gets the light of the wall beside it; while it swings, one light passes into the other.
import * as THREE from 'three';
const v = new THREE.Vector3(),
  n = new THREE.Vector3(),
  M = new THREE.Matrix4(),
  R = new THREE.Matrix3(),
  clamp = (t, a, b) => Math.max(a, Math.min(b, t)),
  smooth = (a, b, t) => ((t = clamp((t - a) / (b - a), 0, 1)), t * t * (3 - 2 * t));
// The bytes of a vertex attribute, interleaved or not: f(i) is the place of vertex i in the array.
const bytes = (a) =>
  a.isInterleavedBufferAttribute
    ? { data: a.data.array, at: (i) => i * a.data.stride + a.offset, touch: () => (a.data.needsUpdate = true) }
    : { data: a.array, at: (i) => i * a.itemSize, touch: () => (a.needsUpdate = true) };

export function shutLight(door, rooms) {
  const Z = door.axis === 'z',
    { hinge, open } = door.leaf,
    half = door.w / 2,
    along = () => (Z ? v.x : v.z) - door.c,
    deep = () => (Z ? v.z : v.x) - door.at,
    out = () => (Z ? n.z : n.x);
  // f(bytes, i) for every vertex, with its place in v and its direction in n
  const each = (list, place, f) => {
    for (const o of list ?? []) {
      const { position: P, normal: N, _light: L } = o.geometry.attributes;
      if (!L || !N) continue;
      const b = bytes(L),
        m = place(o);
      R.getNormalMatrix(m);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        n.fromBufferAttribute(N, i).applyMatrix3(R).normalize();
        f(b, i, o);
      }
    }
  };
  const still = (o) => o.matrixWorld,
    hung = (angle) => (o) => {
      o.updateMatrix();
      M.makeRotationY(angle).setPosition(door.group.position);
      if (o.parent === door.wheel) M.multiply(new THREE.Matrix4().makeTranslation(...door.wheel.position));
      return M.multiply(o.matrix).clone();
    };
  // The light of the wall beside the door at twelve heights, outside (1) and inside (-1).
  const wall = (list, side) => {
    const q = [];
    each(list, still, (b, i) => {
      const a = Math.abs(along()),
        y = v.y - door.y;
      if (out() * side < 0.9 || Math.abs(deep()) > 0.22 || a < half + 0.12 || a > half + 1.6 || y < 0.1 || y > 2.3)
        return;
      if (side > 0 && along() * hinge > 0) return; // there the open leaf throws its shadow
      const k = b.at(i);
      q.push([y, b.data[k], b.data[k + 1], b.data[k + 2], b.data[k + 3]]);
    });
    if (q.length < 6) return null;
    const rows = Array.from({ length: 12 }, (_, j) => {
      const s = [0, 0, 0, 0, 0];
      for (const p of q) {
        const w = Math.exp(-(((p[0] - j * 0.2) / 0.4) ** 2)) + 1e-6;
        s[4] += w;
        for (let c = 0; c < 4; c++) s[c] += p[c + 1] * w;
      }
      return s.slice(0, 4).map((x) => x / s[4]);
    });
    return (y, c) => {
      const f = clamp((y - door.y) / 0.2, 0, 10.999),
        j = Math.floor(f);
      return rows[j][c] + (rows[j + 1][c] - rows[j][c]) * (f - j);
    };
  };
  const outside = wall(rooms[door.b], 1),
    inside = wall(rooms[door.a], -1);
  if (!outside || !inside) return null;

  const leaf = [...(rooms['door:' + door.id] ?? []), ...(rooms['wheel:' + door.id] ?? [])],
    parts = new Map(),
    cells = new Map(),
    box = [1e9, -1e9, -1e9, -1e9];
  let near = 1e9,
    far = -1e9;
  each(leaf, hung(-open), () => {
    near = Math.min(near, deep());
    far = Math.max(far, deep());
  });
  // Small shadows round the bolts stay: how dark a point is next to its neighbours.
  const cell = () => {
    const o = out(),
      s = Math.abs(o) > 0.35 ? Math.sign(o) : deep() > (near + far) / 2 ? 1 : -1;
    return [s, Math.abs(o) > 0.35, `${s}${Math.floor(along() / 0.3)}:${Math.floor(v.y / 0.3)}`];
  };
  each(leaf, hung(-open), (b, i) => {
    const c = cells.get(cell()[2]) ?? cells.set(cell()[2], [0, 0]).get(cell()[2]);
    c[0] += b.data[b.at(i) + 3];
    c[1]++;
  });
  each(leaf, hung(-open), (b, i, o) => {
    let p = parts.get(o);
    if (!p) parts.set(o, (p = { b, wide: [], shut: [] }));
    const [side, flat, key] = cell(),
      c = cells.get(key),
      k = b.at(i),
      dim = clamp(b.data[k + 3] / (c[0] / c[1] || 1), 0.5, 1.15) * (flat ? 1 : 0.8);
    for (let j = 0; j < 4; j++) {
      const day = outside(v.y, j) * dim;
      p.wide.push(clamp(day, b.data[k + j], 255)); // folded back, its inner side looks at the sea; the middle is a single sheet of steel with one light for both sides
      p.shut.push(clamp(side > 0 ? day : inside(v.y, j) * dim, 0, 255));
    }
  });
  each(leaf, hung(0), () => {
    box[0] = Math.min(box[0], along());
    box[1] = Math.max(box[1], along());
    box[2] = Math.max(box[2], v.y);
    box[3] = Math.max(box[3], deep());
  });
  // the wall behind the open leaf
  if (door.leaf.stop)
    each(rooms[door.b], still, (b, i) => {
      const a = along();
      if (out() < 0.3 || deep() < -0.15 || deep() > box[3] || v.y < door.y - 0.1) return;
      const w = 1 - smooth(0.05, 0.45, Math.hypot(Math.max(box[0] - a, 0, a - box[1]), Math.max(v.y - box[2], 0)));
      if (w <= 0) return;
      const k = b.at(i);
      for (let j = 0; j < 4; j++) b.data[k + j] = Math.max(b.data[k + j], outside(v.y, j) * w);
      b.touch();
    });

  let was = -1;
  // e: 0 shut, 1 wide open
  return (e) => {
    if (Math.abs(e - was) < 1e-3) return;
    was = e;
    for (const { b, wide, shut } of parts.values()) {
      for (let i = 0; i < wide.length; i++) b.data[b.at(i >> 2) + (i & 3)] = shut[i] + (wide[i] - shut[i]) * e;
      b.touch();
    }
  };
}
