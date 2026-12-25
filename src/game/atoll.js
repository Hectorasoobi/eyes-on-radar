// More land on the horizon: high green islands behind the airfield, a few low ones with a ring of sand, and a flock of gulls that knows the way.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from './game.js';
import { feathers } from './life.js';
import { guests } from './guests.js';
import { matte } from './airfield.js';

const clamp = THREE.MathUtils.clamp,
  smooth = THREE.MathUtils.smoothstep,
  V = (x, y, z) => new THREE.Vector3(x, y, z);

// In the axes of our island (the strip runs along z, you arrive from +z): x, z, half width, half depth, height, and a number that makes each one different.
const LANDS = [
  [-2300, -3500, 1150, 820, 560, 3],
  [1700, -3900, 1500, 900, 760, 8],
  [-500, -6900, 2400, 1200, 1050, 21],
  [4500, -2500, 950, 700, 360, 13],
  [-5000, -1400, 1050, 820, 460, 5],
  [1180, 430, 135, 100, 30, 31],
  [1395, 120, 75, 62, 19, 37],
  [-1560, 1050, 190, 130, 46, 41],
  [800, 1500, 95, 68, 18, 47],
  [1900, -900, 260, 190, 88, 53],
];

// One island: rings of points from the summit down into the water, with ridges and gullies that run towards the coast.
function land([cx, cz, rx, rz, H, s], fbm, rings, turns) {
  const at = [],
    col = [],
    index = [],
    c = new THREE.Color(),
    low = H < 100;
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= turns; i++) {
      const a = ((i % turns) / turns) * Math.PI * 2,
        r = (j / rings) ** 0.85 * 1.06,
        R = 1 + 0.15 * Math.sin(a * 2 + s) + 0.1 * Math.sin(a * 3 + s * 2) + 0.05 * Math.sin(a * 7 + s),
        x = Math.cos(a) * rx * R * r,
        z = Math.sin(a) * rz * R * r,
        k = Math.max(0, 1 - r * r),
        f = 4.2 / rx,
        n = fbm(x * f + s, z * f + s * 3),
        ridge = 1 - Math.abs(2 * n - 1),
        fine = fbm(x * f * 4.1 + s, z * f * 4.1),
        beach = 1 - smooth(r, 0.9, 1.03);
      const y = r > 1 ? -14 * (r - 1) * 16 : H * k ** 1.3 * (0.26 + 0.66 * ridge * ridge + 0.24 * fine) + 2.6 * beach;
      at.push(cx + x, y, cz + z);
      // sand at the edge, then forest; bare rock only where it is high and broken
      const g = 0.62 + 0.75 * fine;
      c.setRGB(0.075 * g, 0.135 * g, 0.04 * g);
      if (y > H * 0.45) c.lerp(new THREE.Color(0.17, 0.165, 0.13), clamp((0.55 - ridge) * 1.6 + (y / H - 0.6), 0, 0.7));
      c.lerp(new THREE.Color(0.78, 0.7, 0.52), low ? 1 - smooth(y, 2.2, 4.6) : 1 - smooth(y, 2.6, 7));
      col.push(c.r, c.g, c.b);
    }
  const w = turns + 1;
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < turns; i++) {
      const p = j * w + i;
      if (j) index.push(p, p + 1, p + w + 1);
      index.push(p, p + w + 1, p + w);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function archipelago(fbm, hi) {
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.55 });
  matte(green);
  const m = new THREE.Mesh(mergeGeometries(LANDS.map((l) => land(l, fbm, hi ? 30 : 16, hi ? 72 : 36))), green);
  m.frustumCulled = false;
  return m;
}

// ---- gulls in a wedge ----
// They come out of the fog ahead, a little to the left; for a while we fly along with them, then they stay behind.
let flock = null;
export async function buildFlock(n = 13) {
  const { geometry, map } = (await guests()).gull,
    o = new THREE.InstancedMesh(geometry, feathers(map), n),
    p = V(0, 0, 0),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(0, 0, 0, 'YXZ'),
    m = new THREE.Matrix4(),
    size = V(2.7, 2.7, 2.7),
    lead = V(0, 0, 0),
    way = V(0, 0, -1);
  o.frustumCulled = false;
  o.visible = false;
  G.ship.world.add(o);
  let speed = 60,
    t = 0;
  flock = {
    o,
    lead,
    start(me) {
      way.copy(me.fwd).setY(0).normalize();
      speed = me.speed - 6.5;
      lead
        .copy(me.pos)
        .addScaledVector(way, 88)
        .add(V(way.z * 15, 7, -way.x * 15));
      t = 0;
      o.visible = true;
    },
    update(dt) {
      if (!o.visible) return;
      t += dt;
      if (G.life?.time) G.life.time.value = G.time;
      lead.addScaledVector(way, speed * dt);
      e.set(0, Math.atan2(-way.x, -way.z), 0);
      const turn = e.y;
      for (let i = 0; i < n; i++) {
        const k = Math.ceil(i / 2),
          side = i % 2 ? 1 : -1,
          back = k * 3.6 + 0.8 * Math.sin(t * 0.7 + i),
          out = side * k * 3.3 + 0.6 * Math.sin(t * 0.5 + i * 2);
        p.set(
          lead.x - way.x * back - way.z * out,
          lead.y + 0.7 * Math.sin(t * 0.9 + i * 1.7) + k * 0.12,
          lead.z - way.z * back + way.x * out,
        );
        e.set(0.05 * Math.sin(t + i), turn, 0.12 * Math.sin(t * 0.8 + i));
        o.setMatrixAt(i, m.compose(p, q.setFromEuler(e), size));
      }
      o.instanceMatrix.needsUpdate = true;
      if (t > 40) o.visible = false;
    },
    hide() {
      o.visible = false;
    },
  };
  return flock;
}
export const birds = () => flock;
