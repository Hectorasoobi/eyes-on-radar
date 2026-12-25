// The evening after the battle: two friends on a fallen trunk by the sea, the boats coming in and the baseball from their cabin.
import * as THREE from 'three';
import { G } from './game.js';
import { air, clamp, damp, weather, SEA, TAIL, settle } from './air.js';
import { isle, ground as height, BENCH } from './isle.js';
import { canvas, playTuned } from './sets.js';
import { whaleboat } from './boats.js';
import { BOOMS } from './boom.js';
import { bringCat } from './life.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0),
  DOWN = V(0, -1, 0);
const ease = (k) => k * k * (3 - 2 * k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const EYES = 1.2; // height of the player's eyes above the sand, sitting
const HIM = { x: -0.98, z: 0.12, turn: 0.42 }; // Sinan sits to the right, turned a little towards the player
const SUN_LEFT = 0.3; // the sun stands this far to the left of straight ahead

// A point on the beach: x to the left along the shore, y above the sand, z towards the water.
const beach = (x, y, z) => isle.toWorld(BENCH.x + x, height(BENCH.x + x, BENCH.z + z) + y, BENCH.z + z);

// ---- the boats ----
// Where they are when the scene begins: [to the left, out from the beach, heading]. In the first one two of the men are alive.
const BOATS = [
  [4.2, 35, 0.1],
  [16, 53, -0.12],
  [9.5, 92, 0.06],
  [35, 84, -0.2],
];
let fleet = null,
  built = null;
// They are built while the game loads: the men are fetched then as well, and the sunset works without a connection.
export const buildBoats = () =>
  (built ??= (async () => {
    const l = [];
    for (let i = 0; i < BOATS.length; i++) l.push(await whaleboat(10 - (i % 3), i ? [] : [4, 5]));
    for (const boat of l) boat.visible = false;
    fleet = l;
    isle.group.add(...fleet);
  })());
async function launchBoats() {
  await buildBoats();
  fleet.hurry = 0;
  fleet.forEach((boat, i) => {
    boat.visible = true;
    boat.userData.at = [...BOATS[i]];
    boat.userData.f = i * 1.9;
  });
  fleet.hands = [
    ['red', -0.02, 3.05, 'wave'],
    ['hank', 0.05, -3.2, 'idle'],
  ].flatMap(([id, x, z, clip]) => {
    const man = G.people[id];
    if (!man) return [];
    man.put(0, 0, 0, 0, clip);
    man.notice = false;
    return [{ man, x, z }];
  });
}
const place = V(),
  heading = new THREE.Euler(0, 0, 0, 'YXZ');
function rowBoats(dt, t) {
  fleet.hurry = damp(fleet.hurry, fleet.rush ? 1 : 0, 2, dt);
  fleet.forEach((boat, i) => {
    const { at } = boat.userData,
      go = at[1] > 11.5 + i * 9 ? 1 : 0;
    boat.userData.f += dt * (1.9 + 0.1 * i + 2.2 * fleet.hurry) * (0.35 + 0.65 * go);
    // she shoots forward while the blades are in the water
    at[1] -= go * dt * (0.85 + 1.1 * fleet.hurry) * (1 + 0.45 * Math.sin(boat.userData.f - 0.5));
    boat.position.set(BENCH.x + at[0], 0.02 + 0.09 * Math.sin(t * 1.1 + i * 2), BENCH.z + at[1]);
    boat.rotation.set(0.03 * Math.sin(t * 0.9 + i), Math.PI + at[2], 0.05 * Math.sin(t * 1.3 + i * 1.7));
    boat.userData.row(boat.userData.f);
  });
  const first = fleet[0];
  first.updateWorldMatrix(true, false);
  for (const { man, x, z } of fleet.hands) {
    man.position.copy(first.localToWorld(place.set(x, -0.06, z)));
    man.root.rotation.y = isle.group.rotation.y + first.rotation.y;
  }
}

// ---- the stage, set while the screen is black ----
// A plane at rest stands on its wheels, whatever the ground is like, and has its shadow under it. How it stands: height of its
// middle above the wheels, nose up by, wheels ahead of the middle and apart, tail wheel behind. The Wildcat was modelled standing.
const STANCE = {
  me: [settle(1)[0], TAIL, 2.44, 0.87, 3.54],
  wing: [0, 0, 2.25, 0.68, 2.76],
};
const turned = new THREE.Euler(0, 0, 0, 'YXZ');
const under = {};
function park(who, x, z, yaw) {
  const plane = air[who],
    [high, nose, F, W, T] = STANCE[who],
    s = Math.sin(yaw),
    c = Math.cos(yaw),
    // f: metres ahead, l: metres to the left
    h = (f, l = 0) => height(BENCH.x + x - s * f - c * l, BENCH.z + z - c * f + s * l),
    left = h(F, W),
    right = h(F, -W),
    tail = h(-T),
    up = ((left + right) / 2 - tail) / (F + T),
    side = (right - left) / (2 * W),
    ground = isle.group.rotation.y,
    sit = new THREE.Quaternion().setFromEuler(turned.set(Math.atan(up), ground + yaw, Math.atan(side)));
  plane.q.copy(sit).multiply(new THREE.Quaternion().setFromEuler(turned.set(nose, 0, 0)));
  plane.pos.copy(isle.toWorld(BENCH.x + x, tail + up * T, BENCH.z + z)).add(V(0, high - 0.04, 0).applyQuaternion(sit)); // the tyres press into the sand a little
  // the shadow lies on the sand like a cloth
  const m = (under[who] ??=
      isle.group.add(new THREE.Mesh(new THREE.PlaneGeometry(13, 11, 22, 18).rotateX(-Math.PI / 2), shadeUnder())) &&
      isle.group.children.at(-1)),
    P = m.geometry.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const l = 6.5 - ((i % 23) / 22) * 13,
      f = 5.5 - (Math.floor(i / 23) / 18) * 11;
    P.setXYZ(i, BENCH.x + x - s * f - c * l, h(f, l) + 0.025, BENCH.z + z - c * f + s * l);
  }
  P.needsUpdate = true;
  m.frustumCulled = false;
  m.renderOrder = 1;
  m.visible = true;
}
// wings, body and the dark spots where the tyres press into the sand
let dark = null;
function shadeUnder() {
  if (dark) return dark;
  const map = new THREE.CanvasTexture(
    canvas(512, 432, (g, w, h) => {
      const k = w / 13,
        blot = (x, z, rx, rz, a) => {
          g.save();
          g.translate(w / 2 + x * k, h / 2 + z * k);
          g.scale(rx * k, rz * k);
          const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          r.addColorStop(0, `rgba(0,0,0,${a})`);
          r.addColorStop(0.5, `rgba(0,0,0,${a * 0.62})`);
          r.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = r;
          g.fillRect(-1, -1, 2, 2);
          g.restore();
        };
      blot(0, -1.3, 5.8, 1.7, 0.85);
      blot(0, 0.4, 1.15, 4.7, 0.85);
      for (const x of [-0.87, 0.87]) blot(x, -2, 0.42, 0.62, 0.95);
      blot(0, 3.9, 0.3, 0.42, 0.9);
    }),
  );
  return (dark = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    color: 0x0a0608,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
}

// The pink sky of the morning is the sky of this evening too; the island is turned until its beach looks at the sun.
function sunset() {
  const { ship } = G,
    { sea } = ship,
    { u } = sea,
    land = isle.group;
  sea.sunTo();
  u.clr.value = 0;
  Object.assign(sea.mood, { dawn: 1, bank: 0, gloom: 0, rain: 0 });
  land.rotation.y = Math.atan2(u.sun.value.x, u.sun.value.z) - SUN_LEFT;
  land.updateMatrixWorld(true);
  u.isle.value.set(land.position.x, land.position.z, Math.cos(land.rotation.y), Math.sin(land.rotation.y));
  u.dawn.value = 1;
  ship.envs.isl = ship.scene.environment = sea.env;
  air.clear = 0;
  air.murk = 0;
  air.haze = 0.00016;
  air.cloudK = 0;
  air.shadowAt = beach(-0.5, 0, 0);
  air.shadowR = 14;
}

// ---- the player only turns the head; a soft spring keeps what matters in the picture ----
function sitDown(eye) {
  const see = { to: V(), yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, pull: 1.3, fov: 46, mx: 0, my: 0, t: 0 };
  const { cam, input } = G,
    way = V(),
    look = new THREE.Euler(0, 0, 0, 'YXZ');
  const aim = () => {
    way.subVectors(see.to, eye);
    return [Math.atan2(-way.x, -way.z), Math.atan2(way.y, Math.hypot(way.x, way.z))];
  };
  see.snap = () => {
    [see.yaw, see.pitch] = aim();
    see.vy = see.vp = 0;
    cam.fov = see.fov;
    cam.near = 0.05; /* the ball comes very close */
  };
  see.update = (dt) => {
    see.t += dt;
    const [yaw, pitch] = aim(),
      k = see.pull;
    see.vy += (k * k * wrap(yaw - see.yaw) - 2 * k * see.vy) * dt;
    see.vp += (k * k * (pitch - see.pitch) - 2 * k * see.vp) * dt;
    see.yaw += see.vy * dt;
    see.pitch += see.vp * dt;
    see.mx = clamp(see.mx - input.dx * 0.0019 * input.sens, -1.1, 1.1);
    see.my = clamp(see.my - input.dy * 0.0019 * input.sens, -0.3, 0.5);
    const { player } = G,
      jolt = player.shake ** 2,
      shiver = (f) => jolt * Math.sin(see.t * f);
    player.shake = Math.max(0, player.shake - dt * 0.9);
    cam.position.copy(eye);
    cam.position.y += Math.sin(see.t * 1.25) * 0.005 + shiver(61) * 0.03;
    cam.quaternion.setFromEuler(
      look.set(
        see.pitch + see.my + Math.sin(see.t * 0.43) * 0.004 + shiver(47) * 0.03,
        see.yaw + see.mx + Math.sin(see.t * 0.31) * 0.005 + shiver(39) * 0.024,
        see.roll + shiver(53) * 0.03,
      ),
    );
    cam.fov = damp(cam.fov, see.fov, 0.9, dt);
    cam.updateProjectionMatrix();
    G.player.pos.copy(cam.position);
  };
  return see;
}

// ---- the ball in his hand: he turns it over, throws it up a little, and in the end throws it to the player ----
function giveBall(sinan) {
  const ball = new THREE.Mesh(undefined, undefined);
  G.ship.items.ball.traverse((o) => {
    if (!o.isMesh || ball.material?.map) return;
    ball.geometry = o.geometry;
    ball.scale.copy(o.scale);
    ball.material = new THREE.MeshStandardMaterial({
      map: o.material.map,
      color: o.material.map ? 0xffffff : 0xe8e0d0,
      roughness: 0.75,
    });
  });
  const holder = new THREE.Group(),
    rest = V(),
    palm = V(),
    dir = V(),
    knee = V(),
    kneeDir = V();
  holder.add(ball);
  G.ship.scene.add(holder);
  // a point in his own frame: x to his left, y up, z forward
  const his = (x, y, z, out) => {
    const a = sinan.root.rotation.y,
      s = Math.sin(a),
      k = Math.cos(a),
      p = sinan.position;
    return out.set(p.x + x * k + z * s, p.y + y, p.z - x * s + z * k);
  };
  const toy = { holder, state: 'turn', left: 2, lift: 0, up: 0, speed: 0, free: true, push: V() };
  sinan.hold('R', () => palm, { dir: () => dir, palm: UP, curl: 0.42, rate: 9 });
  sinan.hold('L', () => knee, { dir: () => kneeDir, palm: DOWN, curl: 0.2, rate: 9 });
  toy.update = (dt) => {
    his(-0.06, 0.7, 0.25, rest);
    his(0.45, 0, 0.9, dir).sub(sinan.position);
    his(0.17, 0.6, 0.27, knee);
    his(-0.1, -0.15, 1, kneeDir).sub(sinan.position);
    if (toy.state === 'gone') return;
    toy.left -= dt;
    if (toy.state === 'turn') {
      toy.lift = damp(toy.lift, 0, 7, dt);
      ball.rotation.y += dt * 1.1;
      ball.rotation.x += dt * 0.5;
      if (toy.left < 0 && toy.free) {
        toy.state = 'up';
        toy.up = 0;
        toy.speed = 1.5 + Math.random() * 0.5;
      }
    } else if (toy.state === 'up') {
      toy.speed -= 9.8 * dt;
      toy.up += toy.speed * dt;
      ball.rotation.x += dt * 7;
      toy.lift = damp(toy.lift, toy.speed > 0 ? 0.03 : -0.01, 10, dt);
      if (toy.up <= 0) {
        toy.up = 0;
        toy.state = 'turn';
        toy.left = 1.6 + Math.random() * 2;
        toy.lift = -0.03;
        G.audio.noise({ t: 0.05, f: 760, f2: 380, vol: 0.12, attack: 0.002, at: holder.position });
      }
    }
    rest.y += toy.lift;
    rest.add(toy.push);
    palm.copy(rest).y -= 0.03;
    holder.position.copy(rest);
    holder.position.y += toy.up;
  };
  // A short swing, then the ball flies at the camera.
  toy.throwAt = async (c, eye) => {
    toy.state = 'turn';
    toy.left = 99;
    const toEye = V().subVectors(eye, rest).setY(0).normalize();
    await c.tween(0.17, (k) =>
      toy.push
        .copy(toEye)
        .multiplyScalar(-0.05 * ease(k))
        .setY(-0.08 * ease(k)),
    );
    await c.tween(0.11, (k) =>
      toy.push
        .copy(toEye)
        .multiplyScalar(-0.05 + 0.2 * k)
        .setY(-0.08 + 0.26 * k),
    );
    toy.state = 'gone';
    const from = holder.position.clone(),
      way = V();
    await c.tween(
      0.36,
      (k) => {
        way.set(0, -0.02, -0.1).applyQuaternion(G.cam.quaternion).add(G.cam.position);
        holder.position.lerpVectors(from, way, k);
        holder.position.y += 0.13 * Math.sin(k * Math.PI);
        ball.rotation.x += 0.25;
      },
      (k) => k,
    );
  };
  return toy;
}

// Sinan speaks a line; cues are things that happen at a given second of it.
async function speak(c, id, cues) {
  c.side(async (s) => {
    let t = 0;
    for (const [at, act] of cues) {
      await s.wait(at - t);
      t = at;
      act();
    }
  });
  await G.say(c, id, { by: 'sinan', over: true });
}

// late: only the stage, for whoever leafs on to the raid
export async function evening(c, sinan, late = false) {
  const { audio, view } = G,
    fx = view.fx;
  for (const id of Object.keys(isle.posts)) G.people[id]?.away();
  sunset();
  audio.preload('sfx/cheer_boats', ...BOOMS);
  await launchBoats();
  park('me', -23, -9, 2.3);
  park('wing', -37, -20, 2.5);
  const eye = beach(0, EYES, 0),
    seat = beach(HIM.x, 0, HIM.z),
    far = beach(3, 1.0, 9),
    ground = isle.group.rotation.y;
  sinan.glow = null;
  sinan.put(seat.x, seat.y, seat.z, ground + HIM.turn, 'sit');
  sinan.notice = false;
  sinan.look(far, 0.8);
  sinan.feel('tired');
  const runners = [];
  for (const [id, x, z, clip] of [
    ['cal', 6.5, 8.2, 'wave'],
    ['vic', 8.1, 7.4, 'wait'],
  ]) {
    const man = G.people[id],
      at = beach(x, 0, z);
    if (!man) continue;
    man.put(at.x, at.y, at.z, ground - 0.1, clip);
    man.notice = false;
    runners.push(man);
  }
  // the blanket lies on the sand as the sand lies there: with its slope
  const bed = beach(-0.8, 0, 3.05),
    slope = beach(-0.8, 0, 3.4)
      .sub(bed)
      .cross(beach(-0.45, 0, 3.05).sub(bed))
      .normalize();
  bringCat(bed, ground, slope);
  const see = sitDown(eye),
    toy = giveBall(sinan),
    sea = beach(2.6, 1.3, 14);
  const face = () => {
    see.to.copy(sinan.bone.Head.getWorldPosition(V())).y += 0.02;
  };
  see.to.copy(sea);
  see.snap();
  let t = 0;
  G.ship.expoK = 1.14;
  G.control = {
    update(dt) {
      t += dt;
      weather(dt);
      isle.tick(dt);
      rowBoats(dt, t);
      toy.update(dt);
      see.update(dt);
    },
  };
  G.beach = { see, eye, sinan, seat, runners, fleet }; // the raid goes on from here
  (G.cleaners ??= []).push(() => {
    G.beach = null;
    bringCat(null);
    toy.holder.removeFromParent();
    fleet.rush = false;
    fleet.forEach((boat) => (boat.visible = false));
    fleet.hands.forEach((h) => h.man.away());
    for (const m of Object.values(under)) m.visible = false;
    sinan.letGo();
    G.ship.expoK = 1;
  });

  audio.ambience({ sea: 0.85, gulls: 0.35 }, 2);
  if (late) {
    toy.holder.visible = false;
    fx.fade.value = 1;
    G.song = playTuned(0.9);
    return;
  }
  audio.score('soliloquy', { vol: 0.3, fadeIn: 4 });
  await c.wait(1.3);
  c.side((s) => s.tween(2.6, (k) => (fx.fade.value = 1 - k)));
  // the men on the water have seen the two on the beach
  c.side(async (s) => {
    await s.wait(1.6);
    audio.play('sfx/cheer_boats', { vol: 1, at: fleet[0].getWorldPosition(V()), ref: 26 });
    for (;;) {
      // the creak of the oars, stroke after stroke
      const f = fleet[0].userData.f;
      await s.until(() => Math.floor(fleet[0].userData.f / 6.283) !== Math.floor(f / 6.283), 9);
      const p = fleet[0].getWorldPosition(V());
      audio.noise({ t: 0.5, f: 1300, f2: 480, q: 0.6, vol: 0.16, attack: 0.16, at: p, ref: 9 });
      audio.noise({ t: 0.16, f: 420, f2: 610, q: 9, vol: 0.12, attack: 0.03, at: p, ref: 9, delay: 0.1 });
    }
  });
  await c.wait(3.6);

  await speak(c, 'end_boats', [
    [
      1.9,
      () => {
        face();
        see.pull = 1.5;
        see.fov = 34;
      },
    ],
    [
      3.1,
      () => {
        sinan.look('cam', 0.85);
        sinan.feel('relief');
      },
    ],
  ]);
  await c.wait(0.5);
  // the ball from their desk: the one thing he took along
  sinan.look(toy.holder, 0.9);
  see.to = toy.holder.position.clone().setY(toy.holder.position.y + 0.1);
  see.fov = 40;
  toy.left = 0.75;
  await c.wait(2.3);
  see.to = V();
  face();
  see.fov = 32;
  await speak(c, 'end_mom', [
    [0.9, () => sinan.look('cam', 0.9)],
    [2.0, () => sinan.look(far, 0.85)],
    [
      4.1,
      () => {
        sinan.look('cam', 1);
        sinan.smile = 0.35;
      },
    ],
  ]);
  // It takes him a moment to notice what he has just given away.
  see.fov = 24;
  see.pull = 1;
  await c.wait(1.0);
  toy.free = false;
  sinan.smile = 0;
  sinan.feel('caught');
  await c.wait(0.8);
  sinan.look(far, 0.6);
  await c.wait(0.55);
  sinan.look('cam', 1);
  await c.wait(0.4);
  const last = speak(c, 'end_read', [
    [0.62, () => sinan.look(far, 0.45)],
    [1.7, () => sinan.look('cam', 1)],
    [
      2.5,
      () => {
        sinan.feel('grin');
        sinan.smile = 0.9;
      },
    ],
  ]);
  last.catch(() => {}); // whoever jumps to another scene now cuts the line short
  await c.wait(3.35);
  await toy.throwAt(c, eye);
  // caught: and it is dark
  fx.fade.value = 1;
  audio.noise({ t: 0.07, f: 820, f2: 300, vol: 0.55, attack: 0.001 });
  audio.noise({ t: 0.14, f: 240, f2: 90, vol: 0.5, attack: 0.002 });
  audio.score(null, { fadeOut: 0.3 });
  audio.ambience({}, 0.8);
  toy.holder.visible = false;
  await last;
  await c.wait(0.5);
  G.song = playTuned(0.9);
  await c.wait(0.7);
}
