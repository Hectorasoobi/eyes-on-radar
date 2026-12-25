// Getting into the Spitfire, move by move: up onto the wing, helmet and gloves from Mike, a leg over the side, one look round while standing on the seat, down into it, and the belts.
import * as THREE from 'three';
import { G } from './game.js';
import { air, canopy, TAIL } from './air.js';
import { EYE } from './planes.js';
import { HOOD } from './hood.js';
import { guests } from './guests.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp01 = (t) => Math.max(0, Math.min(1, t)),
  smooth = (t) => t * t * (3 - 2 * t);
const rustle = (vol = 0.06, t = 0.4) => G.audio.noise({ t, f: 1500, f2: 800, q: 0.8, vol, attack: 0.08 });
const clank = (delay, vol, rate = 1) => G.audio.play('sfx/step_metal', { vol, delay, rate });

// ---- things made for this scene ----
let helmet = null,
  belts = null;

// The leather flying helmet of the Royal Air Force, with goggles, mask and hose; it came with the Spitfire.
async function makeHelmet() {
  const { geometry, map } = (await guests()).helmet,
    m = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ map, roughness: 0.62, envMap: G.ship.envs.isl, side: THREE.DoubleSide }),
    );
  m.castShadow = true;
  m.visible = false;
  G.ship.world.add(m);
  return m;
}

// Belts, in the space of the aircraft: [x, y, z] from the anchor to the end, hanging loose and fastened. The other side is the mirror image.
const SHOULDER = {
  loose: [
    [0.1, 0.3, 0.24],
    [0.112, 0.402, 0.325],
    [0.125, 0.436, 0.383],
    [0.136, 0.41, 0.44],
    [0.146, 0.35, 0.484],
    [0.152, 0.28, 0.506],
    [0.156, 0.21, 0.508],
    [0.16, 0.145, 0.52],
    [0.163, 0.09, 0.545],
  ],
  shut: [
    [0.1, 0.3, 0.24],
    [0.104, 0.41, 0.325],
    [0.108, 0.446, 0.383],
    [0.106, 0.426, 0.44],
    [0.098, 0.37, 0.497],
    [0.082, 0.305, 0.532],
    [0.058, 0.24, 0.556],
    [0.032, 0.182, 0.566],
    [0.01, 0.14, 0.574],
  ],
};
const LAP = {
  loose: [
    [0.215, -0.06, 0.36],
    [0.232, 0.02, 0.42],
    [0.238, 0.08, 0.48],
    [0.228, 0.1, 0.54],
    [0.215, 0.085, 0.6],
    [0.208, 0.075, 0.65],
  ],
  shut: [
    [0.215, -0.06, 0.36],
    [0.205, 0.03, 0.44],
    [0.165, 0.088, 0.515],
    [0.105, 0.116, 0.556],
    [0.05, 0.126, 0.573],
    [0.01, 0.128, 0.58],
  ],
};
function makeBelts() {
  const root = new THREE.Group(),
    cloth = new THREE.MeshStandardMaterial({
      color: 0x8f8160,
      roughness: 0.92,
      side: THREE.DoubleSide,
      envMap: G.ship.envs.isl,
      envMapIntensity: 0.6,
    }),
    steel = new THREE.MeshStandardMaterial({ color: 0xb9bdbf, roughness: 0.32, metalness: 1, envMap: G.ship.envs.isl });
  const list = [];
  for (const side of [1, -1])
    for (const shape of [SHOULDER, LAP]) {
      const N = 26,
        geometry = new THREE.BufferGeometry(),
        index = [];
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3));
      for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, cloth);
      mesh.frustumCulled = false;
      root.add(mesh);
      list.push({ side, shape, geometry, N, end: V(0, 0, 0) });
    }
  const buckle = new THREE.Group();
  {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.036, 0.014, 28), steel),
      knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.012, 18), steel),
      bar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.012), steel);
    knob.position.y = 0.012;
    bar.position.y = 0.017;
    buckle.add(disc, knob, bar);
    buckle.position.set(0, 0.134, 0.586);
    buckle.rotation.x = Math.PI / 2 - 0.45;
    root.add(buckle);
  }
  root.visible = false;
  air.me.root.add(root);
  const p = V(0, 0, 0),
    t = V(0, 0, 0),
    out = V(0, 0, 0),
    wide = V(0, 0, 0),
    heart = V(0, 0.2, 0.36);
  // k: 0 loose, 1 fastened; tight: pulled in after the click
  const set = (k, tight = 0) => {
    for (const b of list) {
      const at = b.shape.loose.map((a, i) => {
          const c = b.shape.shut[i];
          return V(
            b.side * (a[0] + (c[0] - a[0]) * k),
            a[1] + (c[1] - a[1]) * k - 0.012 * tight * (i / b.shape.loose.length),
            a[2] + (c[2] - a[2]) * k + 0.03 * Math.sin(k * Math.PI) * (i / b.shape.loose.length) + 0.004 * (1 - tight),
          );
        }),
        curve = new THREE.CatmullRomCurve3(at),
        P = b.geometry.attributes.position;
      for (let i = 0; i <= b.N; i++) {
        curve.getPoint(i / b.N, p);
        curve.getTangent(i / b.N, t);
        out
          .copy(p)
          .sub(heart)
          .setX(p.x * 0.8)
          .normalize();
        wide.crossVectors(t, out).normalize().multiplyScalar(0.021);
        P.setXYZ(i * 2, p.x + wide.x, p.y + wide.y, p.z + wide.z);
        P.setXYZ(i * 2 + 1, p.x - wide.x, p.y - wide.y, p.z - wide.z);
      }
      P.needsUpdate = true;
      b.geometry.computeVertexNormals();
      b.end.copy(at.at(-1));
    }
    buckle.visible = k > 0.4;
    buckle.scale.setScalar(clamp01((k - 0.4) * 4));
  };
  set(0);
  return { root, set, left: list[0], right: list[2] };
}
export async function buildBoarding() {
  helmet = await makeHelmet();
  belts = makeBelts();
}
export const beltsOff = () => {
  if (!belts) return;
  belts.root.visible = false;
  belts.set(0);
  helmet.visible = false;
  air.arms = null;
  air.bow = air.up = 0;
  if (G.body?.u.uGlove) G.body.u.uGlove.value = 0;
};
export const beltsOn = () => {
  if (!belts) return;
  belts.root.visible = true;
  belts.set(1, 1);
};

// ---- helmet and gloves ----
export async function takeHelmet(c, key) {
  const { player, ui, audio, Y } = G,
    F = Y.F,
    mike = G.people.mike;
  if (!mike) return;
  const offer = V(-11.74, F + 1.8, 24.66),
    hand = V(0, 0, 0);
  let held = 'mike',
    k = 0;
  const from = V(0, 0, 0);
  mike.go(
    [
      [-11.0, 25.55],
      [-11.62, 25.06],
    ],
    { speed: 3.4, clip: 'run', face: Math.atan2(-0.35, -1), end: 'idle2' },
  );
  mike.look('cam');
  mike.brow = 1;
  const follow = () => {
    // the helmet hangs in a hand: first his, then ours
    if (held === 'mike') {
      mike.bone.R_Hand.getWorldPosition(hand);
      helmet.position.copy(hand).add(V(-0.03, 0.05, -0.09));
      helmet.rotation.set(0.25, 0.4, 0.1);
    }
  };
  G.ticks.add(follow);
  helmet.visible = true;
  try {
    c.side((s) => G.say(s, 'mike_helmet', { by: 'mike', far: 9, over: true }));
    mike.hold('R', offer, {
      dir: V(-0.25, 0.75, -0.6).normalize(),
      palm: V(-0.5, 0.2, -0.8).normalize(),
      curl: 0.9,
      rate: 5,
    });
    await G.pose(c, { x: -12.0, z: 23.86, look: V(-11.68, F + 1.62, 24.95) }, 0.75);
    ui.objective('Take your helmet and gloves');
    await key(c, 'E', ['KeyE', 'Mouse0'], 'Take the helmet', { easy: 1.2 });
    ui.objective();
    G.stoop = 0.75;
    from.copy(helmet.position);
    await G.handTo(
      c,
      'R',
      {
        at: () => helmet.position.clone().add(V(-0.03, 0.02, -0.07)),
        dir: V(0.25, -0.5, 0.85),
        palm: V(0.1, -0.85, -0.3),
        pole: V(0.9, -0.4, 0.2),
        curl: 0.8,
        wrist: true,
      },
      0.36,
    );
    held = 'us';
    rustle(0.07, 0.25);
    mike.letGo?.('R');
    from.copy(helmet.position);
    G.stoop = 0.1;
    c.side((s) =>
      s.wait(0.25).then(() => {
        mike.once?.('point', 'nervous');
      }),
    );
    // up over the eyes and onto the head: for a moment it is dark, and the world sounds as if through wool
    const look = c.side((s) => G.pose(s, { yaw: Math.PI / 2 - 0.1, pitch: -0.18, x: -12.06, z: 23.76 }, 0.95));
    void look;
    c.side((s) =>
      G.handTo(
        s,
        'L',
        {
          at: () => helmet.position.clone().add(V(0.02, -0.03, 0.12)),
          dir: V(-0.4, 0.8, 0.1),
          palm: V(0, 0.1, -1),
          pole: V(-0.2, -1, 0.7),
          curl: 0.6,
          wrist: true,
        },
        0.5,
      ),
    );
    await c.tween(1.0, (x) => {
      k = x;
      const cam = G.cam,
        ahead = cam.getWorldDirection(V(0, 0, 0)),
        top = V(0, 1, 0),
        low = cam.position.clone().addScaledVector(ahead, 0.4).addScaledVector(top, -0.22),
        high = cam.position.clone().addScaledVector(ahead, 0.13).addScaledVector(top, 0.17);
      const a = clamp01(k / 0.5),
        b = smooth(clamp01((k - 0.45) / 0.55));
      helmet.position.lerpVectors(from, low, smooth(a)).lerp(high, b);
      helmet.rotation.set(0.25 * (1 - a) - 0.5 * b, player.yaw + 0.4 * (1 - a), 0);
    });
    helmet.visible = false;
    rustle(0.09, 0.35);
    audio.play('sfx/switch', { vol: 0.25, rate: 1.7, delay: 0.12 });
    audio.clear(0.84, 0.3);
    if (G.body?.u.uGlove) G.body.u.uGlove.value = 1;
    await Promise.all([G.handOff(c, 'R', 0.3), G.handOff(c, 'L', 0.35)]);
  } finally {
    G.ticks.delete(follow);
    helmet.visible = false;
  }
}

// ---- over the side and down into the seat ----
// t: seconds; at: eyes (x, height above the flight deck, z); view: yaw and pitch; body: which way the hips point; the rest are joint angles.
const CLIMB = [
  {
    t: 0,
    at: [-12.06, 2.71, 23.76],
    view: [1.62, -0.55],
    body: 1.57,
    hipL: 0.05,
    kneeL: 0.05,
    hipR: 0.03,
    kneeR: 0.05,
    bend: 0.05,
    spread: 0.04,
  },
  {
    t: 0.55,
    at: [-12.24, 2.62, 23.8],
    view: [1.72, -1.02],
    body: 1.57,
    hipL: 0.55,
    kneeL: 0.95,
    hipR: 0.1,
    kneeR: 0.3,
    bend: 0.3,
    spread: 0.06,
  },
  {
    t: 1.05,
    at: [-12.36, 2.84, 23.84],
    view: [1.66, -1.1],
    body: 1.52,
    hipL: 2.15,
    kneeL: 1.55,
    hipR: -0.05,
    kneeR: 0.1,
    bend: 0.25,
    spread: 0.12,
  },
  {
    t: 1.6,
    at: [-12.66, 2.98, 23.88],
    view: [1.25, -1.0],
    body: 1.15,
    hipL: 1.2,
    kneeL: 1.0,
    hipR: 0.0,
    kneeR: 0.4,
    bend: 0.25,
    spread: 0.16,
  },
  {
    t: 2.05,
    at: [-12.88, 3.06, 23.95],
    view: [0.55, -0.62],
    body: 0.6,
    hipL: 0.35,
    kneeL: 0.4,
    hipR: 1.9,
    kneeR: 1.9,
    bend: 0.2,
    spread: 0.14,
  },
  {
    t: 2.5,
    at: [-12.98, 3.08, 23.99],
    view: [-0.1, -0.17],
    body: 0,
    hipL: 0.06,
    kneeL: 0.1,
    hipR: 0.1,
    kneeR: 0.12,
    bend: 0.12,
    spread: 0.06,
  },
  {
    t: 3.3,
    at: [-12.98, 3.05, 23.98],
    view: [-0.24, -0.13],
    body: 0,
    hipL: 0.1,
    kneeL: 0.18,
    hipR: 0.1,
    kneeR: 0.16,
    bend: 0.2,
    spread: 0.06,
  },
  {
    t: 3.85,
    at: [-12.98, 2.55, 24.0],
    view: [-0.05, -0.4],
    body: 0,
    hipL: 1.0,
    kneeL: 1.5,
    hipR: 1.0,
    kneeR: 1.5,
    bend: 0.25,
    spread: 0.1,
  },
  {
    t: 4.35,
    at: null,
    view: [0, TAIL * 0.5],
    body: 0,
    hipL: 2.05,
    kneeL: 1.72,
    hipR: 2.05,
    kneeR: 1.72,
    bend: 0.08,
    spread: 0.12,
  },
];
export async function climbIn(c) {
  const { cam, player, Y } = G,
    F = Y.F,
    tilt = player.list,
    seat = air.me.root.localToWorld(V(EYE.x, EYE.y, EYE.z)),
    K = CLIMB.map((k) => ({ ...k, p: k.at ? V(k.at[0], F + k.at[1], k.at[2]) : seat })),
    end = K.at(-1).t;
  K[0].p.copy(cam.position);
  K[0].view = [K[0].view[0] + wrap(player.yaw - K[0].view[0]), player.pitch]; // the short way round
  const path = new THREE.CatmullRomCurve3(
      K.map((k) => k.p),
      false,
      'centripetal',
    ),
    now = { ...K[0] };
  let t = 0;
  const eye = cam.position.clone();
  const at = (time) => {
    let i = 0;
    while (i < K.length - 2 && time > K[i + 1].t) i++;
    const a = K[i],
      b = K[i + 1],
      k = smooth(clamp01((time - a.t) / (b.t - a.t)));
    path.getPoint((i + k) / (K.length - 1), eye);
    for (const n of ['body', 'hipL', 'kneeL', 'hipR', 'kneeR', 'bend', 'spread']) now[n] = a[n] + (b[n] - a[n]) * k;
    now.view = [a.view[0] + (b.view[0] - a.view[0]) * k, a.view[1] + (b.view[1] - a.view[1]) * k];
  };
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  G.control = {
    legs: true,
    update(dt) {
      t = Math.min(end, t + dt);
      at(t);
      const k = t / end,
        walk = Math.sin(t * 7.3) * 0.006 * (1 - k);
      cam.position.copy(eye);
      cam.position.y += walk;
      player.pos.set(eye.x, eye.y - 1.66, eye.z);
      e.set(
        now.view[1],
        now.view[0],
        tilt * (1 - smooth(clamp01((k - 0.5) * 2))) + 0.05 * Math.sin(k * Math.PI * 3) * (1 - k),
      );
      cam.quaternion.setFromEuler(e);
      cam.fov = 66 + 4 * k;
      cam.updateProjectionMatrix();
    },
    // the body hangs under the eyes
    pose(P) {
      const sy = Math.sin(now.body),
        cy = Math.cos(now.body),
        back = 0.13 + 0.3 * now.bend;
      Object.assign(P, {
        x: eye.x + sy * back,
        y: eye.y - 0.775 + 0.1 * now.bend,
        z: eye.z + cy * back,
        yaw: now.body + Math.PI,
        lean: -0.03,
        bend: now.bend,
        spread: now.spread,
        neck: 0,
        toe: 0,
        hipL: now.hipL,
        hipR: now.hipR,
        kneeL: now.kneeL,
        kneeR: now.kneeR,
      });
    },
  };
  const grab = (s, side, wait, x, y, z, o, time = 0.34) =>
    s.wait(wait).then(() => G.handTo(s, side, { at: V(x, F + y, z), curl: 0.95, wrist: true, ...o }, time));
  c.side((s) =>
    grab(s, 'R', 0.05, -12.78, 2.19, 23.63, {
      dir: V(-0.75, 0.15, -0.5),
      palm: V(-0.3, -1, 0),
      pole: V(0.3, -0.9, -0.7),
    }),
  );
  c.side((s) =>
    grab(s, 'L', 0.25, -12.7, 1.82, 24.16, {
      dir: V(-0.85, -0.1, 0.35),
      palm: V(-0.2, -1, 0),
      pole: V(0.4, -0.7, 0.8),
    }),
  );
  clank(0.5, 0.35, 0.8);
  rustle(0.05, 0.6);
  clank(1.55, 0.6, 0.72);
  clank(2.1, 0.5, 0.78);
  c.side((s) => s.wait(1.5).then(() => rustle(0.06, 0.5)));
  // standing on the seat: both hands on the frame of the windscreen
  c.side(async (s) => {
    await s.wait(1.75);
    await G.handOff(s, 'L', 0.2);
    await G.handTo(
      s,
      'L',
      {
        at: V(-13.22, F + 2.19, 23.63),
        dir: V(0.25, 0.2, -0.9),
        palm: V(0.1, -1, 0),
        pole: V(-0.8, -0.9, 0.2),
        curl: 0.95,
        wrist: true,
      },
      0.4,
    );
  });
  // and down, resting on the edges of the cockpit
  c.side(async (s) => {
    await s.wait(3.25);
    await Promise.all([
      G.handTo(
        s,
        'R',
        {
          at: V(-12.69, F + 1.87, 23.82),
          dir: V(0.15, -0.2, -0.95),
          palm: V(0, -1, 0),
          pole: V(0.9, 0.1, 0.6),
          curl: 0.6,
          wrist: true,
        },
        0.4,
      ),
      G.handTo(
        s,
        'L',
        {
          at: V(-13.31, F + 1.87, 23.82),
          dir: V(-0.15, -0.2, -0.95),
          palm: V(0, -1, 0),
          pole: V(-0.9, 0.1, 0.6),
          curl: 0.6,
          wrist: true,
        },
        0.4,
      ),
    ]);
  });
  await c.until(() => t > 4.2, 8);
  G.audio.noise({ t: 0.3, f: 300, f2: 150, vol: 0.14 });
  clank(0.02, 0.4, 0.6);
  G.shake(0.25);
  await c.until(() => t >= end, 3);
  G.resetHands();
}

// ---- the belts: look down, both hands pull them together, click ----
const HAND = {
  L: { dir: V(-0.72, -0.42, 0.35), palm: V(-0.25, 0.05, -1), pole: V(0.9, -0.5, -0.1) },
  R: { dir: V(0.72, -0.42, 0.35), palm: V(0.25, 0.05, -1), pole: V(-0.9, -0.5, -0.1) },
};
export async function fasten(c) {
  const { audio } = G;
  belts.root.visible = true;
  belts.set(0);
  let hold = 0,
    pull = 0,
    tight = 0;
  const rest = { L: null, R: null },
    at = V(0, 0, 0);
  air.arms = (B, normal) => {
    for (const s of ['L', 'R']) {
      const n = normal[s],
        end = belts[s === 'L' ? 'left' : 'right'].end,
        x = s === 'L' ? 1 : -1;
      rest[s] ??= n.at.clone();
      at.set(end.x + x * 0.05, end.y + 0.02 - 0.05 * tight, end.z + 0.045);
      at.lerpVectors(n.at, at, hold);
      B.reach(s, at, {
        dir: n.o.dir.clone().lerp(HAND[s].dir, hold).normalize(),
        palm: n.o.palm.clone().lerp(HAND[s].palm, hold).normalize(),
        pole: n.o.pole.clone().lerp(HAND[s].pole, hold),
        curl: n.o.curl + (0.9 - n.o.curl) * hold,
      });
    }
  };
  c.side((s) => s.tween(0.5, (k) => (air.bow = k), smooth));
  rustle(0.05, 0.5);
  await c.tween(0.55, (k) => (hold = k), smooth);
  await c.tween(
    0.75,
    (k) => {
      pull = k;
      belts.set(pull);
    },
    smooth,
  );
  audio.play('sfx/switch', { vol: 0.6, rate: 1.55 });
  audio.play('sfx/switch', { vol: 0.35, rate: 2.1, delay: 0.07 });
  G.shake(0.08);
  await c.wait(0.12);
  await c.tween(
    0.28,
    (k) => {
      tight = k;
      belts.set(1, k);
    },
    smooth,
  );
  rustle(0.05, 0.3);
  await c.wait(0.1);
  c.side((s) => s.tween(0.55, (k) => (air.bow = 1 - k), smooth));
  await c.tween(0.45, (k) => (hold = 1 - k), smooth);
  air.arms = null;
  air.bow = 0;
}

// ---- the hood: reach up and back for the front frame, and pull it forward over the head ----
export async function closeHood(c) {
  const { audio } = G;
  let hold = 0,
    open = 1;
  const at = V(0, 0, 0);
  air.arms = (B, normal) => {
    const { R, L } = normal;
    at.set(-0.1, 0.765, 0.8 - HOOD * open).lerp(R.at, 1 - hold);
    B.reach('R', at, {
      dir: R.o.dir
        .clone()
        .lerp(V(0.1, 0.85, 0.2), hold)
        .normalize(),
      palm: R.o.palm
        .clone()
        .lerp(V(0.1, 0.1, 1), hold)
        .normalize(),
      pole: R.o.pole.clone().lerp(V(-1, -0.2, 0.1), hold),
      curl: R.o.curl + (0.95 - R.o.curl) * hold,
    });
    B.reach('L', L.at, L.o);
  };
  c.side((s) => s.tween(0.4, (k) => (air.up = 0.62 * k), smooth));
  await c.tween(0.42, (k) => (hold = k), smooth);
  await c.wait(0.06);
  audio.noise({ t: 0.62, f: 700, f2: 1300, q: 1.4, vol: 0.13, attack: 0.05 });
  clank(0.04, 0.25, 1.5);
  c.side((s) => s.wait(0.18).then(() => s.tween(0.5, (k) => (air.up = 0.62 * (1 - k)), smooth)));
  await c.tween(
    0.62,
    (k) => {
      open = 1 - k;
      canopy(open);
    },
    (k) => k * k * (2.2 - 1.2 * k),
  );
  audio.play('sfx/door_slam', { vol: 0.42, rate: 1.5 });
  audio.play('sfx/switch', { vol: 0.5, rate: 0.9, delay: 0.1 });
  audio.clear(0.72, 0.35);
  G.shake(0.16);
  c.side((s) =>
    s
      .wait(0.1)
      .then(() => s.tween(0.34, (k) => (hold = 1 - k), smooth))
      .then(() => (air.arms = null)),
  );
}
