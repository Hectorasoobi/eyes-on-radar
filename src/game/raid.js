// The credits have already begun when the story goes on: two friends on a beach, nobody at the radar, and planes out of the sun.
import * as THREE from 'three';
import { G } from './game.js';
import { air, clamp } from './air.js';
import { isle, ground as height, BENCH } from './isle.js';
import { lamp } from './fx.js';
import { boom, falling } from './boom.js';
import { ui } from './ui.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const ease = (k) => k * k * (3 - 2 * k);
const rnd = (k) => (Math.random() * 2 - 1) * k;
// A point on the beach: x to the left along the shore, y above the sand (or the water), z towards the water.
const beach = (x, y, z) => isle.toWorld(BENCH.x + x, Math.max(0, height(BENCH.x + x, BENCH.z + z)) + y, BENCH.z + z);

const FAR = 1470, // metres to go when the picture comes back
  SPEED = 108,
  OVER = FAR / SPEED, // the second in which the first plane is above the two of them
  SUN = 0.3; // they come out of the sun, a little to the left of straight ahead
// Places in the formation: to the right, up, behind the leader.
const WING = [
  [0, 0, 0],
  [27, 5, 26],
  [-25, 8, 31],
  [5, 15, 70],
];
const SAND = [0.52, 0.43, 0.3];

function squadron() {
  const from = beach(Math.sin(SUN) * FAR, 142, Math.cos(SUN) * FAR),
    to = beach(4, 40, 0),
    dir = V().subVectors(to, from).normalize(),
    side = V().crossVectors(dir, UP).normalize(),
    turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), dir, UP)),
    roll = new THREE.Quaternion(),
    ahead = V(0, 0, 1);
  const planes = air.zeros.slice(0, WING.length);
  for (const f of planes) {
    f.mark?.remove();
    f.mark = null;
    f.paint?.(0.42, 0.46, 0.4);
    f.setGear?.(0);
    if (f.burn) f.burn.visible = false;
    f.o.visible = true;
    f.rpm = 26;
  }
  const drone = [0.74, 0.79, 0.86].map((rate, i) =>
    G.audio.loop('sfx/engine_run', { vol: 0, rate, at: from, ref: 60 + i * 12, to: 'sfx', fade: 0.6 }),
  );
  const wave = {
    t: 0,
    lead: planes[0],
    update(dt) {
      wave.t += dt;
      planes.forEach((f, i) => {
        const [x, y, back] = WING[i],
          s = wave.t * 0.8 + i * 1.9;
        f.pos
          .copy(from)
          .addScaledVector(dir, SPEED * wave.t - back)
          .addScaledVector(side, x + 2.4 * Math.sin(s));
        f.pos.y += y + 1.3 * Math.sin(s * 1.3);
        f.q.copy(turn).multiply(roll.setFromAxisAngle(ahead, 0.09 * Math.cos(s)));
        f.spin(dt);
      });
      const near = clamp(wave.t / OVER, 0, 1);
      drone.forEach((d, i) => {
        d.move(planes[i % planes.length].pos);
        d.set(0.25 + 1.5 * near * near, 0.3);
      });
    },
    stop() {
      drone.forEach((d) => d.stop(0.25));
      for (const f of planes) f.o.visible = false;
    },
  };
  return wave;
}

// The sea is thrown up in one piece: slow at the foot, fast at the tip, so the column hangs together from the water to the top,
// stands for a moment and falls back into itself.
function hitWater(p, size) {
  const { fx } = G,
    N = G.quality === 'high' ? 34 : 20,
    q = V(),
    tall = 15 * Math.sqrt(size);
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1),
      wide = size * (1.7 - 1.15 * k);
    q.set(p.x + rnd(wide), p.y + 0.4 + k * tall * 0.55, p.z + rnd(wide));
    fx.emit('spray', q, [rnd(1.3 * size) * (1.1 - k), 1.5 + k * tall * 1.15, rnd(1.3 * size) * (1.1 - k)], {
      n: 2,
      size: size * (3.1 - 1.7 * k),
      life: 1.7 + 0.9 * k,
      a: 0.9,
      spread: 0.7,
      jitter: 0.35 * size,
      color: [0.84, 0.85, 0.88],
    });
    // against the sun its heart is dark
    if (i % 3 === 0)
      fx.emit('spray', q, [0, 1 + k * tall * 0.9, 0], {
        n: 1,
        size: size * (2.3 - 1.3 * k),
        life: 1.5 + 0.7 * k,
        a: 0.8,
        jitter: 0.2 * size,
        color: [0.33, 0.31, 0.34],
      });
  }
  // its foot runs outwards
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    fx.emit('spray', p, [Math.cos(a) * 5.5 * size, 2.4 + Math.random() * 2.5, Math.sin(a) * 5.5 * size], {
      n: 1,
      size: 2.3 * size,
      life: 1.6,
      a: 0.75,
      color: [0.88, 0.89, 0.9],
      jitter: 0.5 * size,
    });
  }
  boom(p, { kind: 'water', size, vol: 0.95, ref: 46 });
}
function hitSand(p, s = 1) {
  const { fx } = G;
  fx.emit('flash', p, [0, 0, 0], { size: 7 * s, jitter: 0 });
  fx.emit('fire', p, [0, 5 * s, 0], { n: 14, spread: 5 * s, size: 3 * s, life: 0.8, jitter: s });
  fx.emit('spark', p, [0, 9 * s, 0], { n: 30, spread: 12 * s, size: 3, life: 2 });
  for (let i = 0; i < 14; i++)
    fx.emit('spray', p, [rnd(6 * s), (9 + Math.random() * 15) * s, rnd(6 * s)], {
      n: 3,
      size: 2.3 * s,
      life: 1.8,
      a: 0.9,
      color: SAND,
      jitter: 1.1 * s,
    });
  fx.emit('dust', p, [0, 2, 0], { n: 14, spread: 7 * s, size: 4 * s, life: 2, a: 0.6, color: SAND, jitter: 2 * s });
  fx.emit('black', p, [0, 5 * s, 0], {
    n: 9,
    spread: 3 * s,
    size: 1.5 * s,
    a: 0.75,
    color: [0.12, 0.1, 0.08],
    jitter: s,
  });
  lamp(2, p, 60 * s, [1, 0.62, 0.3]);
  boom(p, { kind: 'sand', size: 1.2 * s, vol: 1.15, ref: 30 });
}

export async function raid(c) {
  const stage = G.beach;
  if (!stage) return;
  const { audio, view, player } = G,
    { see, eye, sinan, seat, runners } = stage,
    fx = view.fx;
  const face = () => {
    see.to = sinan.bone.Head.getWorldPosition(V());
    see.to.y += 0.02;
  };
  // the needle jumps off the record
  G.song?.stop(0.03);
  audio.noise({ t: 0.3, f: 1300, f2: 4300, vol: 0.3, attack: 0.01 });
  await c.wait(0.8);

  audio.ambience({ sea: 0.85, gulls: 0.4 }, 0.8);
  sinan.letGo();
  sinan.smile = 0;
  sinan.feel('calm');
  sinan.look('cam', 0.9);
  face();
  see.fov = 33;
  see.pull = 1.8;
  see.mx = see.my = 0;
  see.snap();
  const wave = squadron(),
    old = G.control;
  const last = beach(2.4, 0.2, 4.6),
    spot = V();
  let chase = false, // the eyes follow the first plane
    dip = 0.12; // and take in the water below it
  G.control = {
    update(dt) {
      wave.update(dt);
      if (chase) {
        see.to.copy(wave.lead.pos);
        see.to.y += (eye.y - see.to.y) * dip;
      }
      for (const man of runners)
        if (man.route) {
          isle.toLocal(man.position, spot);
          man.position.y = isle.toWorld(spot.x, height(spot.x, spot.z), spot.z).y;
        }
      old.update(dt);
    },
  };
  (G.cleaners ??= []).push(() => wave.stop());
  // Something that happens when the first plane is so many seconds away.
  const at = (sec, act) =>
    c.side(async (s) => {
      await s.until(() => wave.t > OVER - sec, 40);
      act(s);
    });

  c.side((s) => s.tween(0.9, (k) => (fx.fade.value = 1 - k)));
  await c.wait(0.9);
  await G.say(c, 'end_watch', { by: 'sinan', over: true });
  // Both of them know the answer.
  sinan.feel('caught');
  await c.wait(0.45);
  // Strictly speaking, Radar is right there.
  if (G.life?.beach) {
    const cat = G.life.cat.g.position;
    see.to = cat.clone().setY(cat.y + 0.1);
    sinan.look(see.to, 1);
    see.fov = 15;
    see.pull = 6.5;
    await c.wait(0.8);
    ui.sub('Radar', 'Zzz.');
    audio.noise({ t: 1, f: 260, f2: 170, q: 2.2, vol: 0.16, attack: 0.45 });
    await c.wait(1.25);
    ui.sub();
  }
  audio.ambience({ sea: 0.6 }, 0.5);
  sinan.look(wave.lead.pos, 1);
  see.to = V();
  chase = true;
  see.fov = 19;
  see.pull = 2.6;

  at(4.7, () => {
    sinan.feel('scared');
    G.say(c, 'end_oh', { by: 'sinan', over: true }).catch(() => {});
  });
  at(3.5, () => {
    sinan.put(seat.x, seat.y, seat.z, undefined, 'excited');
    sinan.notice = false;
    sinan.feel('scared');
    sinan.look('cam', 1);
    G.say(c, 'end_down', { by: 'sinan', over: true }).catch(() => {});
    see.fov = 44;
    see.pull = 3.4;
    dip = 0.55;
    for (const [i, man] of runners.entries()) {
      const a = beach(5 - i * 1.5, 0, -2),
        b = beach(9 + i * 2, 0, -26);
      man.go(
        [
          [a.x, a.z],
          [b.x, b.z],
        ],
        { speed: 4.6, clip: 'run' },
      );
    }
  });
  // the bombs walk across the water towards the sand; each one is heard coming before it is seen
  for (const [i, [sec, x, z, size]] of [
    [3.0, 88, 250, 3.6],
    [2.65, 34, 205, 3.4],
    [2.3, 70, 160, 3.2],
    [1.95, 22, 118, 2.9],
    [1.6, 46, 78, 2.6],
    [1.25, 15, 42, 2.1],
  ].entries()) {
    const p = beach(x, 0, z),
      down = 1.7 + (i % 3) * 0.25;
    if (i !== 1)
      at(sec + down, () =>
        falling(p, down, { vol: 0.5 + i * 0.05, rate: 0.86 + ((i * 3) % 5) * 0.08, close: i / 9, ref: 70 }),
      );
    at(sec, () => {
      hitWater(p, size);
      G.shake(0.25 + (3 - sec) * 0.3);
    });
  }
  // whoever is still on the water pulls for his life
  at(3.4, () => {
    const boats = G.beach?.fleet;
    if (!boats) return;
    boats.rush = true;
    for (const { man } of boats.hands) man.play('crouch');
  });
  at(0.95 + 1.6, () => falling(beach(13, 0.2, 12), 1.6, { vol: 0.62, rate: 1.06, close: 0.5, ref: 40 }));
  at(0.62 + 1.5, () => falling(beach(-8.5, 0.2, 9), 1.5, { vol: 0.62, rate: 0.93, close: 0.6, ref: 40 }));
  // and one more, longer than the others, that does not wander off to the side
  at(2.25, () => falling(null, 2.6, { vol: 0.85, rate: 0.9, close: 1 }));
  // He pulls the player down behind the trunk; the planes pass over them.
  await c.until(() => wave.t > OVER - 1.45, 40);
  const from = eye.clone(),
    low = beach(0.3, 0.36, -0.95),
    his = sinan.position.clone(),
    there = beach(-0.75, 0, -0.75);
  see.pull = 5;
  see.fov = 58;
  dip = 0;
  at(0.3, () => (chase = false)); // straight overhead there is no left and right any more
  c.side((s) =>
    s.tween(0.55, (k) => {
      eye.lerpVectors(from, low, k * k);
      see.roll = -0.3 * ease(k);
      sinan.position.lerpVectors(his, there, ease(k));
      sinan.stoop = 0.75 * ease(k);
    }),
  );
  at(0.95, () => {
    hitSand(beach(13, 0.2, 12), 1);
    G.shake(0.9);
  });
  at(0.62, () => {
    hitSand(beach(-8.5, 0.2, 9), 1.05);
    G.shake(1.1);
  });
  at(0.5, () => audio.play('sfx/enemy_flyby', { vol: 1.3 }));
  await c.until(() => wave.t > OVER + 0.05, 40);
  see.to = last;
  see.pull = 7;
  await c.wait(0.3);
  hitSand(last, 1.25);
  boom(null, { kind: 'sand', size: 2.2, vol: 1.25 });
  G.shake(1.6);
  await c.tween(0.16, (k) => (fx.white.value = k * k));
  fx.fade.value = 1;
  fx.white.value = 0;
  // Dark. Only the ringing, and sand that is still coming down.
  wave.stop();
  audio.ambience({}, 0.15);
  audio.clear(0.32, 0.03); // the ears are full of it
  audio.play('sfx/ear_ring', { vol: 0.55, to: 'ui' });
  audio.play('sfx/debris', { vol: 0.8, delay: 0.5 });
  audio.noise({ t: 2.2, f: 3000, f2: 1100, vol: 0.12, attack: 0.4 });
  player.shake = 0;
  // the others go on to the airfield; it is only felt
  for (const [sec, size] of [
    [0.75, 1.5],
    [1.2, 1.2],
    [1.95, 1.8],
  ])
    c.side(async (s) => {
      await s.wait(sec);
      boom(null, { kind: 'sand', size, vol: 0.55, wall: 0.9 });
    });
  await c.wait(2.7);
  audio.clear(1, 1.4);
}
