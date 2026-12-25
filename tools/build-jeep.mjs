// The jeep on the flight deck: body, one wheel, windscreen. Usage: node tools/build-jeep.mjs
// (source: _incoming/models/jeep/scene.gltf, "Willy Jeep" by Ranger_08, see CREDITS.md)
import { atlas, box, newFile, pack, place, read, thin } from './model-lib.mjs';
const { add, write } = newFile(),
  g = await read('jeep'),
  SIZE = 2048;
const [paint, relief] = await atlas(
  g,
  {
    Jeep: [0, 0, 1024],
    Tyre: [1024, 0, 512],
    Seats: [1536, 0, 512],
    Wheel: [1024, 512, 512],
    Tools: [1536, 512, 512],
    Panel: [0, 1024, 512],
    SpareTyre: [512, 1024, 512],
    SideHeadlights: [1024, 1024, 256],
    Headlight: [1280, 1024, 256],
  },
  SIZE,
  true,
);
// 3.33 m long, nose towards -z, the origin on the planks halfway between the axles
const scale = 3.33 / 9.71;
place(g, (v) => v, [0.045, -0.07, 0.7], scale);
const some = (f) => ({ ...g, i: g.i.filter((_, k) => f(g.of[Math.floor(k / 3)], g.m[Math.floor(k / 3)])) }),
  rolls = (of) => /^(Front|Rear)_/.test(of);
const body = thin(pack(some((of, m) => !rolls(of) && !/Glass/.test(m))), 17000, 0.012);
await add('body', body, paint, SIZE, 86, relief);
// one wheel, the front one on the left; its hub becomes the origin
const wheel = some((of) => /^Front_LH/.test(of)),
  b = box(wheel),
  hub = [0, 1, 2].map((k) => (b.lo[k] + b.hi[k]) / 2);
console.log('hub', hub.map((x) => x.toFixed(3)).join(' '), 'radius', ((b.hi[1] - b.lo[1]) / 2).toFixed(3));
const w = pack(wheel);
for (let v = 0; v < w.p.length; v++) w.p[v] -= hub[v % 3];
await add('wheel', thin(w, 1500, 0.02), paint, SIZE, 86, relief);
const glass = pack(some((of, m) => m === 'Glass'));
await add('glass', glass, paint, SIZE, 86);
await write('jeep');
