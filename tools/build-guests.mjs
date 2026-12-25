// The things that came late: the ship's cat, the flying helmet, the torpedo, a mackerel and a gull, made small and put
// into one file. Usage: node tools/build-guests.mjs   (sources: _incoming/models/<name>/scene.gltf, see CREDITS.md)
import sharp from 'sharp';
import { atlas, box, newFile, pack, place, read, thin } from './model-lib.mjs';
const { add, write } = newFile();

// ---- the cat: a scan of a real one, without the cloth she lies on ----
{
  const g = await read('cat1'),
    picture = [...g.tex.values()][0].img,
    S = 512,
    { data } = await sharp(picture)
      .resize(S, S, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  const colour = (v) => {
    const x = Math.min(S - 1, Math.max(0, Math.floor(g.u[v * 2] * S))),
      y = Math.min(S - 1, Math.max(0, Math.floor(g.u[v * 2 + 1] * S))),
      o = (y * S + x) * 3;
    return [data[o], data[o + 1], data[o + 2]];
  };
  const { lo, hi } = box(g),
    keep = [];
  for (let t = 0; t < g.i.length; t += 3) {
    const v = [g.i[t], g.i[t + 1], g.i[t + 2]],
      c = [0, 1, 2].map((k) => v.reduce((s, w) => s + colour(w)[k], 0) / 3),
      high = v.reduce((s, w) => s + g.p[w * 3 + 1], 0) / 3 - lo[1],
      cloth = c[0] + c[1] + c[2] < 400 && (c[2] - c[0] > 4 || (c[2] > c[1] + 6 && high < 0.09)); // blue cloth and a purple string, not her white paws
    if (!(cloth && high < 0.12)) keep.push(...v);
  }
  g.i = keep;
  // the largest piece is the cat; crumbs of cloth go
  const q0 = pack(g),
    root = Int32Array.from({ length: q0.p.length / 3 }, (_, k) => k),
    at = new Map(),
    top = (x) => {
      while (root[x] !== x) x = root[x] = root[root[x]];
      return x;
    };
  for (let v = 0; v < root.length; v++) {
    const key = [0, 1, 2].map((k) => Math.round(q0.p[v * 3 + k] * 2e4)).join();
    if (at.has(key)) root[top(v)] = top(at.get(key));
    else at.set(key, v);
  }
  for (let t = 0; t < q0.i.length; t += 3) {
    root[top(q0.i[t + 1])] = top(q0.i[t]);
    root[top(q0.i[t + 2])] = top(q0.i[t]);
  }
  const count = new Map();
  for (const v of q0.i) count.set(top(v), (count.get(top(v)) ?? 0) + 1);
  const [cat] = [...count].sort((a, b) => b[1] - a[1])[0],
    h = { p: [...q0.p], n: [...q0.n], u: [...q0.u], i: [...q0.i].filter((v, k, a) => top(a[k - (k % 3)]) === cat) };
  const b = box(h),
    long = Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]);
  place(h, (v) => v, [-(b.lo[0] + b.hi[0]) / 2, -b.lo[1], -(b.lo[2] + b.hi[2]) / 2], 0.47 / long);
  await add('cat', thin(pack(h), 9000, 0.012), picture, 1024, 80);
}
// ---- the helmet of a fighter pilot of the Royal Air Force, with goggles and mask ----
{
  const g = await read('raf');
  const picture = await atlas(
    g,
    {
      MainHelmetLeather: [0, 0, 512],
      Default: [512, 0, 512],
      MaskInner: [0, 512, 512],
      blinn7: [512, 512, 256],
      blinn9: [768, 512, 256],
      Goggle: [512, 768, 256, (p) => p.modulate({ brightness: 0.42 }).tint({ r: 96, g: 112, b: 108 })],
      Wires: [768, 768, 256],
    },
    1024,
  );
  const b = box(g);
  place(g, (v) => v, [-(b.lo[0] + b.hi[0]) / 2, 0, 0], 1);
  // the leather cap is 25 cm high, its top at 12 cm; the goggles look towards -z
  const cap = box({ p: g.p, i: g.i.filter((v, k) => g.m[Math.floor(k / 3)] === 'MainHelmetLeather') }),
    mid = [0, 1, 2].map((k) => (cap.lo[k] + cap.hi[k]) / 2),
    s = 0.25 / (cap.hi[1] - cap.lo[1]);
  console.log('cap', cap, 'scale', s);
  place(g, ([x, y, z]) => [-x, y, -z], [mid[0], 0.12 / s - cap.hi[1], mid[2]], s);
  await add('helmet', thin(pack(g), 15000, 0.01), picture, 1024, 80);
}
// ---- the torpedo: 18 inches thick, nose towards -z ----
{
  const g = await read('torp'),
    picture = [...g.tex.values()][0].img,
    b = box(g);
  const c = [0, 1, 2].map((k) => (b.lo[k] + b.hi[k]) / 2);
  place(g, ([x, y, z]) => [z, y, -x], [-c[2], -c[1], c[0]], 1);
  console.log('torpedo box', box(g));
  await add('torpedo', pack(g), picture, 1024, 80);
}
// ---- the mackerel: 1 long, nose towards -z ----
{
  const g = await read('fish'),
    picture = [...g.tex.values()][0].img;
  console.log('fish box', box(g));
  const b = box(g),
    size = b.hi.map((v, k) => v - b.lo[k]),
    a = size.indexOf(Math.max(...size)),
    flat = size.indexOf(Math.min(...size)),
    up = 3 - a - flat;
  const c = [0, 1, 2].map((k) => (b.lo[k] + b.hi[k]) / 2);
  place(
    g,
    (v) => v,
    c.map((x) => -x),
    1 / size[a],
  );
  place(g, (v) => [-v[flat], v[up], -v[a]]);
  await add('fish', thin(pack(g), 1600, 0.02), picture, 512, 84);
}
// ---- the gull: beak towards -z, wing tips about 1.4 apart when they are stretched out ----
{
  const g = await read('gull'),
    picture = [...g.tex.values()][0].img;
  console.log('gull box', box(g));
  place(g, ([x, y, z]) => [-z, y, x], [0, 0, 0], 1.38 / 15.93);
  await add('gull', thin(pack(g), 1500, 0.02), picture, 512, 84);
}

await write('guests');
