// The black telephone on the chart table. It rings at the worst possible moment, and it is your mother.
import * as THREE from 'three';
import { G } from './game.js';
import { canvas, picture, parts } from './sets.js';
import { crewUniforms, lightAt } from '../ship/crew.js';
const { audio, ui } = G,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  AT = V(-0.62, 0.926, -8.98), // where it stands on the table
  TURN = 0.22,
  REST = V(0, 0.142, -0.018); // the handset in its cradle, seen from the telephone
let set = null, // the telephone with everything on it
  hand = null, // the handset, free to go anywhere
  cord = null,
  u = null,
  tick = 0,
  ringing = -9,
  lost = 0; // after the torpedo the handset hangs over the edge of the table
const home = { p: V(0, 0, 0), q: new THREE.Quaternion() };

// A body out of rounded rectangles, one above the other: [height, width, depth, corner, shift backwards].
function loft(rows, n = 9) {
  const pos = [],
    idx = [],
    N = n * 4;
  for (const [y, w, d, r, z = 0] of rows)
    for (let c = 0; c < 4; c++)
      for (let i = 0; i < n; i++) {
        const a = ((c + i / (n - 1)) * Math.PI) / 2,
          sx = c === 0 || c === 3 ? 1 : -1,
          sz = c < 2 ? 1 : -1;
        pos.push(sx * (w / 2 - r) + Math.cos(a) * r, y, sz * (d / 2 - r) + Math.sin(a) * r + z);
      }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const a = j * N + i,
        b = j * N + ((i + 1) % N);
      idx.push(a, a + N, b, b, a + N, b + N);
    }
  const top = pos.length / 3,
    last = rows.at(-1);
  pos.push(0, last[0], last[4] ?? 0);
  for (let i = 0; i < N; i++) idx.push((rows.length - 1) * N + i, top, (rows.length - 1) * N + ((i + 1) % N));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
const dial = () =>
  picture(
    canvas(256, 256, (c) => {
      const M = 128,
        round = (r, f) => {
          c.beginPath();
          c.arc(M, M, r, 0, 7);
          c.fillStyle = f;
          c.fill();
        };
      round(126, '#1b1a19');
      round(118, '#e9e2cf');
      round(112, '#141312');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let i = 0; i < 10; i++) {
        const a = -0.95 - i * 0.505,
          x = M + Math.cos(a) * 84,
          y = M + Math.sin(a) * 84;
        c.beginPath();
        c.arc(x, y, 20, 0, 7);
        c.fillStyle = '#e4dcc6';
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = '#000';
        c.stroke();
        c.fillStyle = '#1a1716';
        c.font = '700 25px "Barlow Condensed", Arial';
        c.fillText(String((i + 1) % 10), x, y + 1);
      }
      // the finger stop
      c.strokeStyle = '#c9c3b4';
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(M + 60, M + 74);
      c.lineTo(M + 92, M + 90);
      c.stroke();
      round(52, '#d9cfb4');
      round(46, '#efe7d2');
      c.fillStyle = '#2a2320';
      c.font = '700 21px "Barlow Condensed", Arial';
      c.fillText('COMMAND', M, M - 14);
      c.font = '700 30px "Barlow Condensed", Arial';
      c.fillText('1942', M, M + 14);
    }),
  );

export function buildPhone() {
  u = crewUniforms();
  const add = parts(u),
    black = { color: 0x0b0a0a, roughness: 0.22 };
  set = new THREE.Group();
  add(
    set,
    [
      loft([
        [0, 0.176, 0.196, 0.028],
        [0.004, 0.184, 0.204, 0.032],
        [0.013, 0.184, 0.204, 0.032],
        [0.018, 0.176, 0.196, 0.03],
        [0.04, 0.168, 0.184, 0.034, -0.004],
        [0.062, 0.15, 0.148, 0.036, -0.018],
        [0.082, 0.128, 0.104, 0.034, -0.028],
        [0.097, 0.112, 0.072, 0.028, -0.026],
        [0.106, 0.1, 0.056, 0.022, -0.02],
        [0.109, 0.092, 0.046, 0.018, -0.018],
      ]),
      // the cradle: a bridge and four horns
      ...[-1, 1].flatMap((s) => [
        new THREE.BoxGeometry(0.022, 0.012, 0.076).translate(s * 0.05, 0.112, -0.018),
        ...[-1, 1].map((k) =>
          new THREE.CapsuleGeometry(0.0075, 0.022, 4, 10)
            .rotateX(k * 0.42)
            .translate(s * 0.05, 0.126, -0.018 + k * 0.034),
        ),
      ]),
    ],
    black,
  );
  add(
    set,
    [
      ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.0055, 0.0055, 0.012, 12).translate(s * 0.05, 0.121, -0.018)),
      new THREE.TorusGeometry(0.0405, 0.0022, 8, 40).rotateX(-0.94).translate(0, 0.0625, 0.0585),
    ],
    { color: 0xb9b4a8, roughness: 0.28, metalness: 0.85 },
  );
  const d = add(set, [new THREE.CircleGeometry(0.04, 40).toNonIndexed()], { map: dial(), roughness: 0.3 });
  d.rotation.x = -0.94;
  d.position.set(0, 0.0632, 0.0592);
  // the handset: its long side is x, the shells look down
  hand = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    V(-0.082, 0.004, 0),
    V(-0.05, 0.019, 0),
    V(0, 0.025, 0),
    V(0.05, 0.019, 0),
    V(0.082, 0.004, 0),
  ]);
  const shell = (x, r, h) =>
    new THREE.LatheGeometry(
      [
        [0, 0.021],
        [0.012, 0.02],
        [r * 0.72, 0.01],
        [r, -0.004],
        [r, -h],
        [r - 0.003, -h - 0.004],
        [r * 0.55, -h - 0.001],
        [0, -h - 0.001],
      ].map((p) => new THREE.Vector2(...p)),
      28,
    )
      .rotateZ(Math.sign(x) * 0.2)
      .translate(x, 0, 0);
  add(hand, [new THREE.TubeGeometry(curve, 22, 0.0118, 12), shell(-0.084, 0.0255, 0.014), shell(0.084, 0.0275, 0.02)], {
    ...black,
    side: THREE.DoubleSide,
  });
  // the cord: a row of rings that are laid along a sagging line in every picture
  const N = 26,
    R = 6,
    g = new THREE.BufferGeometry(),
    idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * R * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * R * 3), 3));
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < R; j++) {
      const a = i * R + j,
        b = i * R + ((j + 1) % R);
      idx.push(a, b, a + R, b, b + R, a + R);
    }
  g.setIndex(idx);
  const holder = new THREE.Group();
  cord = { g, N, R, m: add(holder, [new THREE.BoxGeometry(0.001, 0.001, 0.001)], { color: 0x2a1a12, roughness: 0.9 }) };
  cord.m.geometry = g;
  cord.m.frustumCulled = false;
  G.ship.world.add(set, hand, holder);
  for (const o of [set, hand, holder])
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.material.envMap = G.ship.envs.command;
      }
    });
  phoneReset();
  G.phone = { call: phoneCall, fall: phoneFalls };
}
const A = V(0, 0, 0),
  B = V(0, 0, 0),
  M = V(0, 0, 0),
  T = V(0, 0, 0),
  N1 = V(0, 0, 0),
  N2 = V(0, 0, 0),
  P0 = V(0, 0, 0),
  P1 = V(0, 0, 0);
function lay() {
  // from the back of the telephone to the mouthpiece; the longer the way, the tighter the cord
  A.set(-0.085, 0.014, -0.05).applyQuaternion(set.quaternion).add(set.position);
  B.set(0.098, -0.012, 0).applyQuaternion(hand.quaternion).add(hand.position);
  const d = A.distanceTo(B),
    sag = Math.max(0.04, 0.42 - d * 0.42),
    table = AT.y + 0.004,
    pos = cord.g.attributes.position,
    nor = cord.g.attributes.normal,
    at = (t, out) => {
      out.lerpVectors(A, B, t);
      out.y -= Math.sin(t * Math.PI) * sag;
      out.x += Math.sin(t * Math.PI) * 0.05 + Math.sin(t * 9) * 0.012 * Math.sin(t * Math.PI);
      out.z += Math.sin(t * Math.PI) * 0.07;
      if (out.z < -8.745 && out.x > -2.2 && out.x < -0.2) out.y = Math.max(out.y, table);
      return out;
    };
  for (let i = 0; i < cord.N; i++) {
    const t = i / (cord.N - 1);
    at(t, M);
    at(Math.max(0, t - 0.03), P0);
    at(Math.min(1, t + 0.03), P1);
    T.subVectors(P1, P0).normalize();
    N1.set(-T.z, 0, T.x);
    if (N1.lengthSq() < 1e-4) N1.set(1, 0, 0);
    N1.normalize();
    N2.crossVectors(T, N1);
    for (let j = 0; j < cord.R; j++) {
      const a = (j / cord.R) * Math.PI * 2,
        k = i * cord.R + j;
      P0.copy(N1).multiplyScalar(Math.cos(a)).addScaledVector(N2, Math.sin(a));
      nor.setXYZ(k, P0.x, P0.y, P0.z);
      pos.setXYZ(k, M.x + P0.x * 0.0032, M.y + P0.y * 0.0032, M.z + P0.z * 0.0032);
    }
  }
  pos.needsUpdate = nor.needsUpdate = true;
}
const inCradle = () => {
  home.q.setFromAxisAngle(V(0, 1, 0), TURN);
  home.p.copy(REST).applyQuaternion(home.q).add(AT);
};
export function phoneReset() {
  if (!set) return;
  lost = 0;
  ringing = -9;
  ring = talking = busy = false;
  inCradle();
  set.position.copy(AT);
  set.rotation.set(0, TURN, 0);
  hand.position.copy(home.p);
  hand.quaternion.copy(home.q);
  lay();
}
// The hit throws the handset off: from then on it hangs over the edge of the table and swings.
export const phoneFalls = () => {
  lost = G.time;
};
const E = new THREE.Euler();
export function phoneTick(dt) {
  if (!set) return;
  const on = !!G.ship.seen?.has('command');
  set.visible = hand.visible = cord.m.visible = on;
  if (!on) return;
  if ((tick -= dt) < 0) {
    tick = 0.4;
    lightAt(u, AT.clone().setY(0), 'command', G.ship);
  }
  // it trembles while it rings
  const r = G.time - ringing,
    k = r >= 0 && r < 2.1 && r % 1.05 < 0.92 ? 1 : 0;
  if (!busy && !lost) {
    set.rotation.z = k * Math.sin(G.time * 118) * 0.006;
    hand.position.copy(home.p);
    hand.position.y += k * Math.abs(Math.sin(G.time * 131)) * 0.0028;
    hand.quaternion.copy(home.q).multiply(turnQ.setFromEuler(E.set(0, 0, k * Math.sin(G.time * 97) * 0.02)));
  }
  if (lost) {
    const t = G.time - lost,
      f = Math.min(1, t / 0.45),
      s = Math.exp(-t * 0.12) * 0.34 + 0.05;
    hand.position.set(
      home.p.x + 0.16 * f + Math.sin(t * 3.1) * 0.05 * s,
      home.p.y - (home.p.y - 0.52) * f * f,
      home.p.z + (-8.63 - home.p.z) * Math.min(1, f * 1.5) + Math.sin(t * 2.7) * 0.06 * s,
    );
    hand.quaternion.setFromEuler(E.set(Math.sin(t * 2.7) * s, t * 0.5 * s + 0.4, 1.45 * f + Math.sin(t * 3.1) * s));
  }
  if (busy || lost || k) lay();
}
const turnQ = new THREE.Quaternion();
let busy = false;

const RINGS = 4;
let talking = false,
  ring = false;
export const phoneRings = () => ring;
// The others keep quiet while somebody is really on the telephone.
export const phoneFree = (c) => c.until(() => !talking, 45);
// It only rings, and the story goes on. E answers it, Q silences it, and after a while whoever it is gives up.
export function phoneCall(c) {
  if (!set || lost) return;
  const P = G.people,
    spot = AT.clone().add(V(0, 0.1, 0)),
    stop = () => {
      ring = false;
      G.unuse('phone');
      for (const k of ['henry', 'ollie']) P[k].look(null);
    };
  ring = true;
  for (const k of ['henry', 'ollie']) P[k].look(spot);
  G.use('phone', {
    at: spot,
    reach: 2.8,
    cone: 0.7, // it rings: whoever stands at the table is offered the keys without having to aim
    label: 'Answer the telephone',
    on() {
      stop();
      talking = true;
      c.side((s) => answer(s, spot));
    },
    alt: {
      key: 'Q',
      code: 'KeyQ',
      label: 'Silence it',
      on() {
        stop();
        c.side((s) => silence(s, spot));
      },
    },
  });
  c.side(async (s) => {
    let bell = null;
    try {
      for (let i = 0; i < RINGS && ring; i++) {
        ringing = G.time;
        bell = audio.play('sfx/phone_ring', { at: spot, ref: 2.6, vol: 0.75 });
        await s.until(() => !ring, 3.1);
      }
    } finally {
      if (!ring) bell?.stop?.(0.02);
      ringing = -9;
    }
    if (ring) stop();
  });
}
// The handset is lifted a little and put back: that is enough for whoever is calling.
const silence = (c, spot) =>
  G.act(c, async () => {
    const lift = { k: 0 },
      up = () => {
        hand.position.copy(home.p);
        hand.position.y += lift.k * 0.045;
        hand.quaternion.copy(home.q).multiply(turnQ.setFromEuler(E.set(0, 0, lift.k * 0.16)));
      };
    await Promise.all([
      G.pose(c, { x: AT.x - 0.16, z: -8.34, look: V(AT.x, 0.98, AT.z) }, 0.32),
      G.handTo(
        c,
        'R',
        { at: () => hand.position.clone().add(V(0, 0.03, 0)), dir: V(-0.25, -0.35, -1), palm: V(0, -1, 0.1), curl: 1 },
        0.32,
      ),
    ]);
    busy = true;
    G.ticks.add(up);
    try {
      await c.tween(0.12, (k) => (lift.k = k));
      await c.wait(0.1);
      await c.tween(0.1, (k) => (lift.k = 1 - k));
      audio.play('sfx/switch', { vol: 0.5, rate: 1.2, at: spot });
      audio.tone({ f: 1900, f2: 1850, t: 0.4, vol: 0.02, type: 'sine', attack: 0.002 });
    } finally {
      G.ticks.delete(up);
      busy = false;
    }
    await G.handOff(c, 'R', 0.3);
  });
async function answer(c, spot) {
  const { player: p, people: P } = G,
    E1 = P.emre;
  E1.look('cam');
  try {
    await talk(c, spot, p, P, E1);
  } finally {
    talking = false;
  }
  for (const k of ['henry', 'ollie']) P[k].look(null);
}
const talk = (c, spot, p, P, E1) =>
  G.act(c, async () => {
    // where the handset goes: from the cradle to the right ear, and then it follows the head
    const q = new THREE.Quaternion(),
      ear = V(0, 0, 0),
      Q = new THREE.Quaternion(),
      cam = G.cam,
      m = new THREE.Matrix4(),
      ax = V(0, 0, 0),
      ay = V(0, 0, 0),
      az = V(0, 0, 0),
      fwd = V(0, 0, 0),
      right = V(0, 0, 0),
      up = V(0, 0, 0);
    let k = 0;
    // the head's own directions, a moment later than the head (the arm is not that fast)
    q.copy(cam.quaternion);
    const place = (dt) => {
      q.slerp(cam.quaternion, 1 - Math.exp(-dt * 14));
      fwd.set(0, 0, -1).applyQuaternion(q);
      right.set(1, 0, 0).applyQuaternion(q);
      up.set(0, 1, 0).applyQuaternion(q);
      const ha = V(0, 0, 0)
          .copy(cam.position)
          .addScaledVector(right, 0.128)
          .addScaledVector(up, -0.012)
          .addScaledVector(fwd, 0.005),
        mo = V(0, 0, 0)
          .copy(cam.position)
          .addScaledVector(right, 0.066)
          .addScaledVector(up, -0.094)
          .addScaledVector(fwd, 0.172);
      // x of the handset runs from the ear to the mouth, its shells (-y) look at the face
      ax.subVectors(mo, ha).normalize();
      ay.copy(right).multiplyScalar(0.8).addScaledVector(fwd, 0.34).addScaledVector(up, -0.25);
      ay.addScaledVector(ax, -ay.dot(ax)).normalize();
      az.crossVectors(ax, ay);
      Q.setFromRotationMatrix(m.makeBasis(ax, ay, az));
      ear.addVectors(ha, mo).multiplyScalar(0.5).addScaledVector(ay, 0.012);
      const e = k * k * (3 - 2 * k);
      hand.position.lerpVectors(home.p, ear, e);
      hand.position.y += Math.sin(e * Math.PI) * 0.05;
      hand.quaternion.slerpQuaternions(home.q, Q, e);
    };
    const mix = (a, b) =>
        a
          .clone()
          .lerp(b, k * k * (3 - 2 * k))
          .normalize(),
      grip = {
        at: () => hand.position.clone().add(V(0, 0.02, 0).applyQuaternion(hand.quaternion)),
        dir: () =>
          mix(
            V(-0.25, -0.35, -1),
            up.clone().multiplyScalar(0.55).addScaledVector(fwd, 0.62).addScaledVector(right, -0.3),
          ),
        palm: () => mix(V(0, -1, 0.1), right.clone().multiplyScalar(-0.85).addScaledVector(fwd, -0.3)),
        curl: 1.05,
      };
    await Promise.all([
      G.pose(c, { x: AT.x - 0.16, z: -8.34, look: V(AT.x, 0.98, AT.z) }, 0.5),
      c.wait(0.12).then(() => G.handTo(c, 'R', grip, 0.46)),
    ]);
    busy = true;
    G.ticks.add(place);
    try {
      audio.play('sfx/switch', { vol: 0.25, rate: 1.9, at: spot });
      c.side((s) => G.pose(s, { yaw: p.yaw - 0.1, pitch: 0.02 }, 0.7));
      await c.tween(0.62, (e) => (k = e));
      for (const n of ['henry', 'ollie']) P[n].look('cam');
      P.henry.feel('surprised', 4);
      p.look = true; // he may look round at all the faces
      await c.until(() => !G.speaking, 4); // nobody is cut short by a mother
      await G.say(c, 'mom_eat', { over: true });
      E1.feel('caught', 7);
      let off = false;
      G.keepAsk = true;
      ui.ask('E', 'Hang up');
      c.side((s) => s.until(() => !busy || (off ||= G.input.hit('KeyE', 'KeyQ')), 30));
      for (const id of ['mom_sweater', 'mom_eyes']) {
        if (off) break;
        await Promise.race([G.say(c, id), c.until(() => off, 12)]);
        if (off) G.hush?.(0.05);
        else await c.wait(id === 'mom_sweater' ? 0.25 : 0.1);
      }
      G.keepAsk = false;
      ui.ask();
      p.look = false;
      c.side((s) => G.pose(s, { look: V(AT.x, 0.98, AT.z) }, 0.5));
      await c.tween(0.5, (e) => (k = 1 - e));
      audio.play('sfx/switch', { vol: 0.3, rate: 1.5, at: spot });
      audio.tone({ f: 1900, f2: 1850, t: 0.5, vol: 0.02, type: 'sine', attack: 0.002 });
    } finally {
      G.keepAsk = false;
      G.ticks.delete(place);
      busy = false;
    }
    await G.handOff(c, 'R', 0.35);
  });
