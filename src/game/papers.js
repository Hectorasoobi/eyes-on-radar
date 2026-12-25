// The loose sheets on the plotting table. They lie there until the ship is hit, fly up, and come down on the deck, where they stay.
import * as THREE from 'three';
import { G } from './game.js';
import { crewMaterial, crewUniforms, lightAt } from '../ship/crew.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  COUNT = 24,
  TOP = 0.937,
  TABLE = { x0: -2.24, x1: -0.16, z0: -9.96, z1: -8.74 };
// x, z, turn; the last ones are yellow notes
const SPOTS = [
    [-1.82, -8.9, 0.1],
    [-1.74, -8.88, -0.22],
    [-0.42, -9.72, 0.12],
    [-0.36, -9.42, -0.09],
    [-0.44, -9.1, 0.24],
    [-0.33, -8.92, -0.05],
  ],
  YELLOW = [5, 9, 14, 20];
let mesh = null,
  sheets = [],
  tick = null;
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  ONE = V(1, 1, 1),
  rnd = (a) => (Math.random() - 0.5) * 2 * a;

function build() {
  const u = crewUniforms();
  mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.21, 0.29).rotateX(-Math.PI / 2),
    crewMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }), u),
    COUNT,
  );
  for (let i = 0; i < COUNT; i++) mesh.setColorAt(i, new THREE.Color(YELLOW.includes(i) ? 0xc9b04e : 0xd9d2bd));
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  G.ship.world.add(mesh);
  G.ship.hide.add(mesh);
  mesh.userData.u = u;
}
const draw = () => {
  sheets.forEach((s, i) => mesh.setMatrixAt(i, M.compose(s.p, Q.setFromEuler(E.set(s.r.x, s.r.y, s.r.z)), ONE)));
  mesh.instanceMatrix.needsUpdate = true;
};
const stop = () => {
  if (tick) G.ticks.delete(tick);
  tick = null;
};

// The calm before: a few sheets on the table.
export function layPapers() {
  if (!mesh) build();
  stop();
  lightAt(mesh.userData.u, V(-1.2, 0, -8.9), 'command', G.ship);
  sheets = SPOTS.map(([x, z, turn], i) => ({
    p: V(x, TOP + i * 0.0007, z),
    v: V(0, 0, 0),
    r: V(0, turn, 0),
    w: V(0, 0, 0),
    still: true,
  }));
  mesh.count = sheets.length;
  draw();
}
// The hit: everything flies up and to port, flutters down and stays where it lands.
export function blowPapers() {
  if (!mesh) layPapers();
  stop();
  while (sheets.length < COUNT) sheets.push({ p: V(-1.2 + rnd(1.2), 1.0, -9 + rnd(1.7)), r: V(0, rnd(3), 0) });
  mesh.count = COUNT;
  for (const s of sheets)
    Object.assign(s, {
      v: V(-0.3 - 1.5 * Math.random(), 1.4 + 1.9 * Math.random(), rnd(0.8)),
      w: V(rnd(5), rnd(2), rnd(4)),
      still: false,
    });
  let t = 0;
  tick = (dt) => {
    t += dt;
    let moving = false;
    sheets.forEach((s, i) => {
      if (!s.still) {
        moving = true;
        fall(s, i, dt, t);
      }
    });
    draw();
    if (!moving) stop();
  };
  G.ticks.add(tick);
}
function fall(s, i, dt, t) {
  const { p, v, r, w } = s,
    was = p.y;
  v.y += (-1.35 - v.y) * Math.min(1, dt * 1.9);
  v.x *= Math.exp(-dt * 1.3);
  v.z *= Math.exp(-dt * 1.3);
  p.addScaledVector(v, dt);
  p.x += Math.sin(t * 4 + i) * dt * 0.35;
  p.x = Math.max(-5.0, p.x);
  r.addScaledVector(w, dt);
  const table = p.x > TABLE.x0 && p.x < TABLE.x1 && p.z > TABLE.z0 && p.z < TABLE.z1 && was >= TOP,
    floor = table ? TOP + i * 0.0007 : 0.012 + i * 0.0005;
  if (p.y <= floor) {
    p.y = floor;
    r.set(0, r.y, 0);
    s.still = true;
  }
}
// Straight to the end, for a scene that starts after the hit.
export function dropPapers() {
  blowPapers();
  for (let k = 0; k < 200 && tick; k++) tick(0.05);
}
