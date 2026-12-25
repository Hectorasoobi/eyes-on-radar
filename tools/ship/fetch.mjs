// Downloads CC0 props from Poly Haven into _incoming/ship/ph. Usage: node tools/ship/fetch.mjs chess_set ammo_box
import fs from 'node:fs';
import path from 'node:path';
const H = { headers: { 'user-agent': 'asset-fetch' } },
  OUT = '_incoming/ship/ph';
const get = async (u, f) => {
  if (fs.existsSync(f)) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  for (let i = 0; i < 4; i++)
    try {
      const r = await fetch(u, { ...H, signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw Error(r.status);
      return fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      if (i === 3) throw e;
    }
};
await Promise.all(
  process.argv.slice(2).map(async (id) => {
    try {
      const j = await (await fetch('https://api.polyhaven.com/files/' + id, H)).json(),
        g = j.gltf['1k'].gltf;
      await get(g.url, `${OUT}/${id}/${id}.gltf`);
      await Promise.all(Object.entries(g.include).map(([p, q]) => get(q.url, `${OUT}/${id}/${p}`)));
      const d = JSON.parse(fs.readFileSync(`${OUT}/${id}/${id}.gltf`));
      let t = 0;
      for (const m of d.meshes)
        for (const p of m.primitives) t += d.accessors[p.indices ?? p.attributes.POSITION].count / 3;
      const box = d.meshes.flatMap((m) => m.primitives).map((p) => d.accessors[p.attributes.POSITION]);
      const lo = [0, 1, 2].map((k) => Math.min(...box.map((a) => a.min[k]))),
        hi = [0, 1, 2].map((k) => Math.max(...box.map((a) => a.max[k])));
      console.log(
        id,
        Math.round(t),
        'tris',
        hi.map((v, k) => (v - lo[k]).toFixed(2)).join('x'),
        d.nodes.length,
        'nodes',
        d.nodes
          .slice(0, 6)
          .map((n) => n.name)
          .join(','),
      );
    } catch (e) {
      console.log('FAIL', id, e.message);
    }
  }),
);
