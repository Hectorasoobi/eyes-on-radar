// The player's own body on foot: legs that walk, hands that turn door wheels, hold a mug and hold on to ladders.
import * as THREE from 'three';
import { G } from './game.js';
import { crewMaterial, crewUniforms, lightAt } from '../ship/crew.js';
import { onLadder } from '../ship/nav.js';
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  V = (a) => (Array.isArray(a) ? v3(...a) : a.clone()),
  get = (f) => (typeof f === 'function' ? f() : f),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  damp = (r, dt) => 1 - Math.exp(-r * dt),
  UP = v3(0, 1, 0),
  X = v3(1, 0, 0);
const H = { L: { k: 0 }, R: { k: 0 } },
  last = v3(1e9),
  rail = { L: null, R: null };
let speed = 0,
  lean = 0,
  ladK = 0,
  yaw = 0,
  tick = 0,
  room = '',
  shown = false;
const err = (G.reachErr = { L: 0, R: 0 });
G.hands = H;
G.stoop = 0; // how far the player bends forward, 0 to 1
// ---- the captain's mug ----
const cup = {
  group: null,
  u: null,
  pos: v3(0, -99, 0),
  yaw: 0,
  tilt: 0,
  level: 0,
  held: false,
  k: 0,
  handle: v3(),
  coffee: null,
  stream: null,
  hot: 0,
};
G.mug = cup;
export function makeMug() {
  const g = (cup.group = new THREE.Group()),
    u = (cup.u = crewUniforms()),
    cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#ece6d6';
  c.fillRect(0, 0, 1024, 256);
  c.fillStyle = '#23406e';
  c.fillRect(0, 22, 1024, 9);
  c.fillRect(0, 226, 1024, 7);
  c.font = '700 74px "Barlow Condensed", Arial';
  c.textAlign = 'center';
  for (const x of [0, 512, 1024]) {
    c.fillText('C A P T A I N', x, 134);
    c.font = '600 40px "Barlow Condensed", Arial';
    c.fillText('HANDS OFF', x, 190);
    c.font = '700 74px "Barlow Condensed", Arial';
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = (o) => crewMaterial(new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0, ...o }), u),
    white = mat({ color: 0xece6d6 }),
    add = (geo, m) => {
      const o = new THREE.Mesh(geo, m);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
      return o;
    };
  add(new THREE.CylinderGeometry(0.043, 0.041, 0.09, 40, 1, true).translate(0, 0.049, 0), mat({ map }));
  add(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.036, 0],
        [0.041, 0.004],
      ].map((p) => new THREE.Vector2(...p)),
      32,
    ),
    white,
  );
  add(
    new THREE.LatheGeometry(
      [
        [0.043, 0.094],
        [0.0425, 0.0965],
        [0.04, 0.0965],
        [0.0385, 0.092],
        [0.037, 0.012],
        [0, 0.009],
      ].map((p) => new THREE.Vector2(...p)),
      32,
    ),
    white,
  );
  add(
    new THREE.TorusGeometry(0.024, 0.0055, 10, 22, Math.PI * 1.25)
      .scale(1, 1.22, 1)
      .rotateZ(-Math.PI * 0.625)
      .translate(0.045, 0.05, 0),
    white,
  );
  const q = (cup.coffee = add(
    new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    mat({ color: 0x24110a, roughness: 0.08 }),
  ));
  q.visible = false;
  const s = (cup.stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0028, 1, 8),
    mat({ color: 0x3a1c10, roughness: 0.1 }),
  ));
  s.visible = false;
  G.ship.world.add(g, s);
  g.visible = false;
  g.traverse((o) => {
    if (o.isMesh) o.material.envMap = G.ship.envs.mess;
  });
  s.material.envMap = G.ship.envs.mess;
}
const place = (dt) => {
  const g = cup.group;
  if (!g) return;
  const on = cup.pos.y > -50;
  g.visible = on;
  if (!on) {
    cup.stream.visible = false;
    return;
  }
  g.position.copy(cup.pos);
  g.rotation.set(0, cup.yaw, 0);
  if (cup.tilt) g.rotateX(cup.tilt);
  cup.handle.set(0.07, 0.05, 0).applyEuler(g.rotation).add(cup.pos);
  const y = 0.012 + 0.074 * cup.level;
  cup.coffee.visible = cup.level > 0.02;
  cup.coffee.position.y = y;
  cup.coffee.scale.setScalar(0.0365 + 0.0017 * cup.level);
  if (cup.stream.visible) {
    const top = cup.streamTop,
      h = top - cup.pos.y - y;
    cup.stream.scale.set(1, h, 1);
    cup.stream.position.set(cup.pos.x, top - h / 2, cup.pos.z);
  }
  if (cup.level > 0.2 && (cup.hot -= dt) < 0 && G.fx) {
    cup.hot = 0.16;
    G.fx.emit('puff', v3(cup.pos.x, cup.pos.y + 0.1, cup.pos.z), v3(0, 0.16, 0), {
      n: 1,
      size: 0.05,
      spread: 0.02,
      a: 0.1,
      color: 0xf2efe8,
      life: 1.1,
    });
  }
};
// ---- the body ----
const P = {}; // the pose of this frame
G.bodyTick = (dt) => {
  const b = G.body,
    p = G.player;
  if (!b || b.root.parent !== G.ship.world) return;
  /* in the plane air.js poses the body */ if (cup.group && (tick -= dt) < 0 && cup.pos.y > -50)
    lightAt(cup.u, cup.held ? p.pos : cup.pos.clone().setY(cup.pos.y - 1), G.ship.room, G.ship);
  if (G.control?.body) {
    place(dt);
    return;
  }
  const busy = H.L.k > 0.002 || H.R.k > 0.002,
    on = !G.noBody && (busy || cup.held || !G.control || !!G.control.legs);
  const d = Math.hypot(p.pos.x - last.x, p.pos.z - last.z);
  last.copy(p.pos);
  speed += ((d > 0.6 ? 0 : Math.min(5, d / Math.max(dt, 1e-4))) - speed) * damp(9, dt);
  if (!p.free && speed > 0.1) p.phase += dt * speed * 3.1;
  lean += (G.stoop - lean) * damp(5.5, dt);
  p.stoop = lean;
  if (on !== shown) {
    shown = on;
    b.root.visible = on;
    tick = 0;
  }
  if (!on) {
    place(dt);
    return;
  }
  if (tick <= 0) {
    tick = 0.18;
    const r = G.ship.flight ? 'isl' : p.room || G.ship.room;
    lightAt(b.u, p.pos, r, G.ship);
    if (r !== room) {
      room = r;
      const e = G.ship.envs[r];
      b.root.traverse((o) => {
        if (o.isMesh && o.material.envMap !== e) {
          o.material.envMap = e;
          o.material.needsUpdate = true;
        }
      });
    }
  }
  yaw = Math.abs(wrap(p.yaw - yaw)) > 1.2 ? p.yaw : yaw + wrap(p.yaw - yaw) * damp(14, dt);
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    lad = onLadder(p.pos.x, p.pos.z, p.pos.y),
    ph = p.phase,
    go = Math.min(1, speed / 0.9);
  ladK += ((lad && !G.control ? 1 : 0) - ladK) * damp(7, dt);
  const A = go * Math.min(0.62, 0.22 + 0.13 * speed) * (1 - ladK * 0.35),
    cs = Math.cos(ph),
    sn = Math.sin(ph),
    duck = p.duck,
    back = 0.14 + 0.19 * lean,
    up = ladK * go;
  Object.assign(P, b.pose, {
    x: p.pos.x + sy * back,
    y: p.y + 0.885 - (1.66 - p.eye) + p.air - 0.02 * go,
    z: p.pos.z + cy * back,
    yaw: yaw + Math.PI,
    lean: -0.03 - 0.03 * speed * 0.4,
    hipL: 0.03 + A * cs + duck * 1.25 + up * 0.5 * Math.max(0, -sn),
    hipR: 0.03 - A * cs + duck * 1.25 + up * 0.5 * Math.max(0, sn),
    kneeL: 0.05 + go * (0.95 + up * 0.5) * Math.max(0, -sn) + duck * 2.45,
    kneeR: 0.05 + go * (0.95 + up * 0.5) * Math.max(0, sn) + duck * 2.45,
    bend: 0.03 + lean * 0.62,
    spread: 0.035,
    neck: 0,
    toe: 0,
  });
  if (p.air > 0.02) {
    P.hipL += 0.35;
    P.kneeL += 0.6;
    P.hipR += 0.1;
    P.kneeR += 0.4;
  }
  G.control?.pose?.(P);
  /* a scene may pose the body itself */ b.apply(P);
  b.bone.Neck.scale.setScalar(0.001);
  b.turn('L_UpperArm', X, A * 0.75 * cs);
  b.turn('R_UpperArm', X, -A * 0.75 * cs);
  b.turn('L_Forearm', X, -0.18 - 0.3 * go * Math.max(0, -cs));
  b.turn('R_Forearm', X, -0.18 - 0.3 * go * Math.max(0, cs));
  // the mug in the right hand, in front of the chest
  if (cup.held) {
    cup.k = Math.min(1, cup.k + dt * 1.6);
    const e = cup.k * cup.k * (3 - 2 * cup.k),
      wob = go * 0.012,
      sp = Math.sin(p.pitch) * 0.1,
      T = v3(
        p.pos.x - sy * (0.37 - Math.max(0, -sp)) + cy * (0.15 + Math.cos(ph) * wob),
        p.y + p.eye - 0.31 + Math.abs(Math.sin(ph)) * wob + sp * 0.4,
        p.pos.z - cy * (0.37 - Math.max(0, -sp)) - sy * (0.15 + Math.cos(ph) * wob),
      );
    if (cup.from) cup.pos.lerpVectors(cup.from, T, e);
    else cup.pos.copy(T);
    if (cup.k >= 1) cup.from = null;
    cup.yaw = cup.yaw0 + wrap(yaw - 0.35 - cup.yaw0) * e;
    cup.tilt = 0;
  }
  place(dt);
  if (cup.held || cup.grip) {
    const h = H.R;
    if (cup.held) h.k = 1;
    h.at = cup.handle;
    h.dir = v3(-sy * 0.86 - cy * 0.42, 0.16, -cy * 0.86 + sy * 0.42);
    h.palm = v3(-cy * 0.9 + sy * 0.4, 0, sy * 0.9 + cy * 0.4);
    h.pole = v3(cy * 0.55 + sy * 0.2, -1, -sy * 0.55 + cy * 0.2);
    h.curl = 1.05;
    h.wrist = false;
  }
  // hand over hand along the rails of a ladder
  for (const s of ['L', 'R']) {
    const h = H[s],
      side = s === 'L' ? -1 : 1;
    if (lad && ladK > 0.05 && h.k <= (h.rail ? 1 : 0.002) && !(s === 'R' && (cup.held || cup.grip))) {
      const dz = lad.z1 - lad.z0,
        dy = lad.y1 - lad.y0,
        S = Math.hypot(dz, dy),
        t = ((p.pos.z - lad.z0) / dz) * S,
        f = Math.round((t + 0.8 + (s === 'L' ? 0 : 0.24)) / 0.48) * 0.48 - (s === 'L' ? 0 : 0.24),
        k = Math.min(1.06, f / S),
        T = v3(lad.x + Math.sign(cy * side || 1) * (lad.w / 2 - 0.015), lad.y0 + dy * k + 0.84, lad.z0 + dz * k);
      rail[s] = rail[s] && rail[s].distanceTo(T) < 1.4 ? rail[s].lerp(T, damp(13, dt)) : T;
      const along = v3(0, dy, dz).normalize();
      Object.assign(h, {
        rail: true,
        k: ladK,
        at: rail[s],
        dir: along
          .clone()
          .multiplyScalar(0.35)
          .add(v3(-sy, 0, -cy))
          .normalize(),
        palm: v3(0, -1, 0),
        pole: v3(cy * side, -0.6, -sy * side),
        curl: 0.95,
        wrist: false,
      });
    } else if (h.rail) {
      h.k = Math.min(h.k, ladK);
      if (h.k < 0.03 || !lad) {
        h.k *= 0.7;
        if (h.k < 0.03) {
          h.k = 0;
          h.rail = false;
          rail[s] = null;
        }
      }
    }
  }
  for (const s of ['L', 'R']) {
    const h = H[s];
    if (h.k < 0.003 || !h.at) continue;
    const at = V(get(h.at)),
      dir = get(h.dir)?.clone().normalize() ?? null,
      palm = get(h.palm)?.clone().normalize() ?? null,
      W = dir && !h.wrist ? b.grip(at, dir, palm) : at;
    err[s] =
      b
        .reach(s, W, {
          stretch: 1.32,
          dir,
          palm,
          pole: get(h.pole) ?? v3(cy * (s === 'R' ? 0.7 : -0.7), -1, -sy * (s === 'R' ? 0.7 : -0.7)),
          curl: (h.curl ?? 1) * Math.min(1, h.k * 1.25),
          k: h.k,
        })
        .distanceTo(W) *
      (h.k > 0.99);
  }
};
G.resetHands = () => {
  for (const s of ['L', 'R']) H[s] = { k: 0 };
  G.stoop = 0;
  lean = 0;
  G.busy = false;
  G.noBody = false;
  Object.assign(cup, { held: false, grip: false, k: 0, from: null, level: 0, tilt: 0 });
  cup.pos.set(0, -99, 0);
  if (cup.stream) cup.stream.visible = false;
};
// ---- little scenes with the hands ----
G.handTo = (c, s, o, time = 0.42) => {
  const h = H[s],
    k0 = h.rail ? 0 : h.k;
  Object.assign(h, { dir: null, palm: null, pole: null, curl: 1, wrist: false, rail: false }, o);
  return c.tween(time, (x) => (h.k = k0 + (1 - k0) * x));
};
G.handOff = (c, s, time = 0.4) => {
  const h = H[s],
    k0 = h.k;
  return c.tween(time, (x) => (h.k = k0 * (1 - x)));
};
// Move the player and turn his eyes: x, z where he stands, look: a point to look at, or yaw and pitch.
G.pose = (c, { x, z, yaw: y, pitch, look }, time = 0.5) => {
  const p = G.player,
    a = { x: p.pos.x, z: p.pos.z, y: p.yaw, p: p.pitch },
    X1 = x ?? a.x,
    Z1 = z ?? a.z;
  if (look) {
    const L = V(look);
    y = Math.atan2(X1 - L.x, Z1 - L.z);
    pitch = Math.atan2(L.y - p.y - p.eye + 0.04 * G.stoop, Math.hypot(L.x - X1, L.z - Z1));
  }
  const dy = y === undefined ? 0 : wrap(y - a.y);
  p.vx = p.vz = 0; // whoever still drifts is pushed out of the furniture in every frame, and the view trembles
  return c.tween(time, (k) => {
    p.pos.x = a.x + (X1 - a.x) * k;
    p.pos.z = a.z + (Z1 - a.z) * k;
    p.yaw = a.y + dy * k;
    if (pitch !== undefined) p.pitch = a.p + (pitch - a.p) * k;
  });
};
// While something runs the player can neither walk nor use anything else.
G.act = async (c, f) => {
  const p = G.player;
  G.busy = true;
  p.free = p.look = false;
  p.low = false;
  try {
    await f();
  } finally {
    if (c.alive) {
      G.busy = false;
      p.free = p.look = true;
      G.stoop = 0;
    }
  }
};
// The old short reach: one hand to a point and back.
G.reach = async (
  c,
  target,
  {
    time = 0.95,
    hold = 0.12,
    dir = null,
    palm = [0, -1, 0],
    curl = 0.75,
    hand = cup.held ? 'L' : 'R',
    pull = null,
  } = {},
) => {
  if (!G.body) return;
  const T = V(target),
    Q = pull ? V(pull) : T,
    now = T.clone();
  await G.handTo(
    c,
    hand,
    {
      at: now,
      dir: dir ? V(dir) : () => now.clone().sub(G.cam.position).setY(0).normalize().setY(-0.1),
      palm: V(palm),
      curl,
      wrist: true,
    },
    time * 0.42,
  );
  if (pull) await c.tween(time * 0.4, (k) => now.lerpVectors(T, Q, k));
  await c.wait(hold);
  await G.handOff(c, hand, time * 0.4);
};
// ---- doors: hand on the wheel, turn it, pull or push the door open ----
const DOOR = {
  cabin: { side: 1, clear: [2.1, 3.68] },
  weather: { side: -1, clear: [3.98, 23.6] },
  island: { side: 1, clear: [-0.46, 2.22] },
};
G.openDoor = async (c, id, label = 'Open the door') => {
  const d = G.ship.doors[id],
    D = DOOR[id],
    w = d.wheel,
    n = d.axis === 'x' ? v3(D.side, 0, 0) : v3(0, 0, D.side),
    C = v3(),
    q = new THREE.Quaternion(),
    A = w.userData.axis;
  d.group.updateMatrixWorld(true);
  w.getWorldPosition(C);
  await G.used(c, 'door:' + id, { at: C.clone().addScaledVector(n, 0.12), reach: 1.95, cone: 0.42, label });
  const hand = cup.held ? 'L' : 'R',
    s = hand === 'R' ? 1 : -1,
    y = Math.atan2(n.x, n.z),
    right = v3(Math.cos(y), 0, -Math.sin(y));
  w.getWorldQuaternion(q);
  const face = Math.sign(A.clone().applyQuaternion(q).dot(n)) || 1,
    S = A.clone().cross(UP),
    flip = Math.sign(S.clone().applyQuaternion(q).dot(right)) || 1,
    a0 = 0.45 * s,
    rad = v3(),
    g = v3();
  // the point of the rim the hand took hold of, wherever wheel and door have moved it
  rad
    .copy(UP)
    .multiplyScalar(Math.cos(a0))
    .addScaledVector(S, flip * Math.sin(a0));
  g.copy(rad)
    .multiplyScalar(d.R)
    .addScaledVector(A, face * d.D);
  const at = () => w.localToWorld(g.clone()),
    into = () => A.clone().multiplyScalar(-face).applyQuaternion(w.getWorldQuaternion(q)),
    palm = () => rad.clone().negate().applyQuaternion(w.getWorldQuaternion(q));
  await G.act(c, async () => {
    G.stoop = 0.55;
    const st = C.clone()
        .addScaledVector(n, d.D + 0.5)
        .addScaledVector(right, -0.13 * s),
      walk = G.pose(c, { x: st.x, z: st.z, yaw: y - 0.1 * s, pitch: -0.62 }, 0.55);
    await c.wait(0.16);
    await Promise.all([walk, G.handTo(c, hand, { at, dir: into, palm, curl: 0.95 }, 0.46)]);
    G.audio.play('sfx/hull_creak', { vol: 0.16, rate: 2.7, dur: 0.75, at: C, ref: 1.4 });
    await c.tween(0.85, (k) => d.turnWheel(-s * face * 2.0 * k));
    G.audio.play('sfx/switch', { vol: 0.5, rate: 0.62, at: C, ref: 1.6 });
    await c.wait(0.12);
    G.audio.play('sfx/door_open', { vol: 0.7, at: C });
    d.set(1);
    G.stoop = 0.2;
    c.side((q2) => q2.wait(0.42).then(() => G.handOff(q2, hand, 0.4)));
    await G.pose(c, { x: D.clear[0], z: D.clear[1], pitch: -0.12 }, 0.8);
    await c.wait(0.25);
  });
};
