// The jeep that tows things about on the flight deck, and its trailer with the most important cargo on board.
// Both have their nose towards -z and stand on y = 0; life.js drives them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadPacked } from '../core/loader.js';
import { plain } from './guests.js';
import { canvas, picture } from './sets.js';

export const WHEEL = 0.358; // its radius
const HUB = [0.578, 0.357, 1.018]; // the front wheels stand at -z, the hind ones at +z
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  S = new THREE.Vector3(1, 1, 1);
// roll: how far the wheel has turned; steer: which way it points; right: the same wheel seen from the other side
const wheelAt = (mesh, i, x, y, z, roll, steer, size = 1) => {
  const right = x > 0;
  E.set(right ? roll : -roll, steer + (right ? Math.PI : 0), 0);
  mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E), S.setScalar(size)));
};

// Planks with a stencil on them: the left half of the picture is the side of a crate, the right half is plain wood.
const planks = () =>
  canvas(1024, 512, (c) => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const board = (x, y, w, h) => {
      const l = 84 + rnd() * 30;
      c.fillStyle = `rgb(${l + 52},${l + 22},${l - 14})`;
      c.fillRect(x, y, w, h);
      for (let i = 0; i < 26; i++) {
        const u = rnd() * h;
        c.strokeStyle = `rgba(${rnd() < 0.5 ? '40,24,12' : '214,176,124'},${0.05 + rnd() * 0.16})`;
        c.lineWidth = 0.6 + rnd() * 1.8;
        c.beginPath();
        c.moveTo(x, y + u);
        c.bezierCurveTo(
          x + w * 0.3,
          y + u + rnd() * 9 - 4,
          x + w * 0.7,
          y + u + rnd() * 9 - 4,
          x + w,
          y + u + rnd() * 6 - 3,
        );
        c.stroke();
      }
      if (rnd() < 0.6) {
        const kx = x + rnd() * w,
          ky = y + h * (0.25 + rnd() * 0.5);
        c.fillStyle = 'rgba(48,26,12,.55)';
        c.beginPath();
        c.ellipse(kx, ky, 9, 5, 0, 0, 7);
        c.fill();
      }
      c.fillStyle = 'rgba(16,9,4,.85)';
      c.fillRect(x, y + h - 4, w, 4);
      c.fillStyle = 'rgba(238,204,150,.22)';
      c.fillRect(x, y, w, 2);
      for (const nx of [x + 26, x + w - 26])
        for (const ny of [y + h * 0.28, y + h * 0.72]) {
          c.fillStyle = '#241a13';
          c.beginPath();
          c.arc(nx, ny, 3.4, 0, 7);
          c.fill();
          c.fillStyle = 'rgba(120,62,24,.35)';
          c.fillRect(nx - 1.5, ny, 3, 16);
        }
    };
    for (let i = 0; i < 5; i++) for (const x of [0, 512]) board(x, i * 102.4, 512, 102.4);
    c.fillStyle = 'rgba(22,13,8,.86)';
    c.textAlign = 'center';
    c.font = '700 148px "Barlow Condensed", Arial';
    c.fillText('COFFEE', 256, 262);
    c.font = '600 58px "Barlow Condensed", Arial';
    c.fillText('TOP PRIORITY', 256, 346);
    c.font = '600 34px "Barlow Condensed", Arial';
    c.fillText('U.S.S. RESOLUTE   ·   THIS SIDE UP', 256, 446);
    // the stencil has bridges, and the paint has suffered
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(150,112,70,${rnd() * 0.5})`;
      c.fillRect(rnd() * 512, 120 + rnd() * 340, 1 + rnd() * 5, 1 + rnd() * 2);
    }
  });
// A box whose long sides carry the stencil (or none of them).
const wood = (w, h, d, x, y, z, text = false, turn = 0) => {
  const g = new THREE.BoxGeometry(w, h, d),
    u = g.attributes.uv;
  // faces in groups of four: +x -x +y -y +z -z
  for (let i = 0; i < u.count; i++) {
    const side = Math.floor(i / 4),
      label = text && (side < 2 || side > 3);
    u.setX(i, label ? u.getX(i) * 0.5 : 0.5 + u.getX(i) * 0.5);
    if (!text) u.setY(i, u.getY(i) * Math.min(1, Math.max(0.06, Math.min(h, d) * 1.6)));
  }
  return g.rotateY(turn).translate(x, y, z);
};
const crate = (w, h, d, x, y, z, turn) => {
  const b = 0.045,
    t = 0.022,
    list = [wood(w, h, d, 0, h / 2, 0, true)];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      list.push(wood(t, h, b, sx * (w / 2 + t / 2), h / 2, sz * (d / 2 - b / 2)));
      list.push(wood(b, h, t, sx * (w / 2 - b / 2), h / 2, sz * (d / 2 + t / 2)));
    }
  for (const sy of [b / 2, h - b / 2])
    for (const s of [-1, 1]) {
      list.push(wood(t, b, d + 2 * t, s * (w / 2 + t * 0.6), sy, 0));
      list.push(wood(w + 2 * t, b, t, 0, sy, s * (d / 2 + t * 0.6)));
    }
  return mergeGeometries(list).rotateY(turn).translate(x, y, z);
};

// The soft dark patch beneath: without it a car seems to float above the planks.
export function under(w, l, z = 0) {
  const c = document.createElement('canvas'),
    W = (c.width = 48),
    H = (c.height = 80),
    k = c.getContext('2d'),
    px = k.createImageData(W, H),
    soft = (t) => {
      const e = Math.min(1, (1 - Math.abs(t * 2 - 1)) / 0.45);
      return e * e * (3 - 2 * e);
    };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) px.data[(y * W + x) * 4 + 3] = 255 * soft((x + 0.5) / W) * soft((y + 0.5) / H);
  k.putImageData(px, 0, 0);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, 0.012, z),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      opacity: 0.74,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
  );
  m.renderOrder = 2;
  return m;
}
export async function buildJeep() {
  const file = await loadPacked('jeep'),
    part = {};
  file.scene.updateMatrixWorld(true);
  file.scene.traverse((o) => {
    if (o.isMesh) part[(o.name || o.parent.name).replace(/_.*/, '')] = plain(o);
  });
  const { map, bumps } = part.body;
  map.anisotropy = bumps.anisotropy = 4;
  const paint = new THREE.MeshStandardMaterial({ map, normalMap: bumps, roughness: 0.62, metalness: 0.12 }),
    solid = (g, m) => {
      const o = g.isInstancedMesh ? g : new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      return o;
    },
    jeep = new THREE.Group(),
    trailer = new THREE.Group(),
    wheels = solid(new THREE.InstancedMesh(part.wheel.geometry, paint, 4)),
    pair = solid(new THREE.InstancedMesh(part.wheel.geometry, paint, 2)),
    pane = new THREE.Mesh(
      part.glass.geometry,
      new THREE.MeshStandardMaterial({
        color: 0xbcd0cc,
        roughness: 0.06,
        metalness: 0,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
  wheels.frustumCulled = pair.frustumCulled = false;
  jeep.add(solid(part.body.geometry, paint), wheels, pane);
  // the headlights, for a dark afternoon
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff0cf }),
    lamps = new THREE.Group();
  for (const s of [-1, 1]) {
    const o = new THREE.Mesh(new THREE.CircleGeometry(0.062, 18), lamp);
    o.position.set(s * 0.455 + 0.002, 0.919, -1.215);
    o.rotation.y = Math.PI;
    lamps.add(o);
  }
  lamps.visible = false;
  jeep.add(lamps);
  // the trailer: its origin is the hitch, the axle lies 1.35 m behind it
  const boards = new THREE.MeshStandardMaterial({ map: picture(planks()), roughness: 0.88 }),
    iron = new THREE.MeshStandardMaterial({ color: 0x3d463a, roughness: 0.55, metalness: 0.35 }),
    bed = [];
  for (let i = 0; i < 7; i++) bed.push(wood(0.158, 0.03, 1.62, -0.5 + i * 0.1667, 0.475, 1.42));
  for (const s of [-1, 1]) {
    bed.push(wood(0.028, 0.14, 1.62, s * 0.59, 0.56, 1.42));
    bed.push(wood(1.18, 0.14, 0.028, 0, 0.56, 1.42 + s * 0.8));
  }
  const load = [
    crate(0.72, 0.46, 0.56, -0.12, 0.49, 1.02, 0.05),
    crate(0.72, 0.46, 0.56, 0.1, 0.49, 1.72, -0.07),
    crate(0.6, 0.4, 0.48, -0.02, 0.952, 1.38, 0.3),
  ];
  const frame = [
    new THREE.BoxGeometry(0.07, 0.07, 0.72).translate(0, 0.42, 0.34),
    new THREE.BoxGeometry(1.1, 0.06, 0.06).translate(0, 0.43, 0.66),
    new THREE.BoxGeometry(1.1, 0.06, 0.06).translate(0, 0.43, 2.18),
    new THREE.BoxGeometry(0.06, 0.06, 1.56).translate(-0.42, 0.43, 1.42),
    new THREE.BoxGeometry(0.06, 0.06, 1.56).translate(0.42, 0.43, 1.42),
    new THREE.CylinderGeometry(0.03, 0.03, 1.3, 12).rotateZ(Math.PI / 2).translate(0, 0.25, 1.42),
    new THREE.BoxGeometry(0.05, 0.2, 0.05).translate(-0.42, 0.33, 1.42),
    new THREE.BoxGeometry(0.05, 0.2, 0.05).translate(0.42, 0.33, 1.42),
    new THREE.TorusGeometry(0.05, 0.016, 8, 16).rotateX(Math.PI / 2).translate(0, 0.42, -0.04),
  ];
  trailer.add(solid(mergeGeometries([...bed, ...load]), boards), solid(mergeGeometries(frame), iron), pair);
  const shade = under(2.5, 4.3);
  jeep.add(shade);
  trailer.add(under(1.9, 2.4, 1.42));
  const far = { roll: 0, pull: 0 };
  return {
    jeep,
    trailer,
    lamps,
    shade,
    paint,
    // way: metres driven since the last picture; steer: the angle of the front wheels
    turn(way, steer = 0, pulled = way) {
      far.roll += way / WHEEL;
      far.pull += pulled / 0.25;
      [-1, 1].forEach((s, i) => {
        wheelAt(wheels, i, s * HUB[0], HUB[1], -HUB[2], far.roll, steer);
        wheelAt(wheels, i + 2, s * HUB[0], HUB[1], HUB[2], far.roll, 0);
        wheelAt(pair, i, s * 0.7, 0.25, 1.42, far.pull, 0, 0.25 / WHEEL);
      });
      wheels.instanceMatrix.needsUpdate = pair.instanceMatrix.needsUpdate = true;
    },
  };
}
