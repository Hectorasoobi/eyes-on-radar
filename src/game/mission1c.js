// Mission 1, part three: up onto the wing of the last fighter, off the sinking deck, the fight in the fog, and a torpedo for their carrier.
import * as THREE from 'three';
import { G } from './game.js';
import { boom as blast } from './boom.js';
import {
  air,
  V,
  DEG,
  park,
  hideAir,
  sit,
  squat,
  TAIL,
  cockpit,
  wingman,
  guns,
  bullets,
  foes,
  foe,
  hud,
  weather,
  goAir,
  sinkShip,
  engineSound,
  canopy,
  shoot,
  kill,
  steer as steerPlane,
  SEA,
  EYE,
  GRIP,
  lamp,
} from './air.js';
import { fly, throttle, launch } from './flight.js';
import { failed, TOUGH } from './failed.js';
import { chapters } from './chapters.js';
import { strain } from './gforce.js';
import { roomAt, blocks } from '../ship/nav.js';
import { leaveShip } from './mission1b.js';
import { deck, flak, column } from './deck.js';
import { carrier } from './carrier.js';
import { follow, byKeys } from './follow.js';
import { takeHelmet, climbIn, fasten, closeHood, beltsOn, beltsOff } from './boarding.js';
const steerTo = (p, d, dt) => steerPlane(p, d, dt, { turn: 1.5, maxBank: 1.3, rollK: 4 });
const { ui, audio, input, Y } = G,
  F = Y.F,
  clamp = THREE.MathUtils.clamp,
  ease = (k) => k * k * (3 - 2 * k),
  rnd = (a) => (Math.random() - 0.5) * 2 * a,
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// ---- S6: onto the wing, into the cockpit and off the bow ----
export function parkBlocks(on) {
  if (!on) {
    for (const k of ['f1', 'f2', 'w1', 'w2']) blocks.delete(k);
    return;
  }
  blocks.set('f1', [-13.6, -12.4, 19.8, 28.4, F, F + 2]);
  blocks.set('f2', [-18.4, -7.6, 21.4, 23.9, F + 0.9, F + 2]);
  if (air.wing.o.visible) blocks.set('w1', [-25, -17.6, -2.6, 5.4, F, F + 2]);
  blocks.set('w2', [-8.6, -1.4, -30.6, -23, F, F + 2]);
}
const slide = { x0: -5.2, z0: -27 };
// Ask for one key. The label says what it does; easy mode presses it by itself.
export async function key(c, name, codes, label, { easy = 0.7 } = {}) {
  ui.ask(name, label);
  G.keepAsk = true;
  let t = 0;
  try {
    await c.until((dt) => {
      t += dt;
      return input.hit(...[codes].flat()) || (G.easy && t > easy);
    });
  } finally {
    G.keepAsk = false;
    ui.ask();
  }
}
const HOLD = GRIP; // where the right hand rests on the stick
// The right hand leaves the stick, works a switch and comes back.
async function press(c, at, f, out = 0.26) {
  const { me } = air,
    a = HOLD.clone(),
    b = at.clone().add(V(0, 0.012, -0.088));
  air.gripAt = a.clone();
  air.lookAt = me.root.localToWorld(at.clone());
  await c.tween(0.3, (k) => air.gripAt.lerpVectors(a, b, k));
  await f?.();
  await c.wait(0.12);
  c.side(async (s) => {
    await s.tween(out, (k) => air.gripAt.lerpVectors(b, a, k));
    air.gripAt = null;
  });
  air.lookAt = null;
}
// ---- first onto the wing: a hand on the fuselage, a hand on the wing, and up; then the helmet, and over the side ----
async function aboard(c) {
  const { player } = G,
    P = G.people,
    clank = (t, v, r = 1) => audio.play('sfx/step_metal', { vol: v, delay: t, rate: r });
  G.control = {
    uses: true,
    legs: true,
    update(dt) {
      if (player.look) player.turn(input.dx, input.dy);
      player.apply(dt);
    },
  };
  P.mike?.look('cam');
  const far = Math.hypot(player.pos.x + 12.02, player.pos.z - 24.42),
    way = clamp(far / 3.4, 0.45, 1.1);
  c.side((s) =>
    s.wait(way * 0.5).then(() =>
      Promise.all([
        G.handTo(
          s,
          'L',
          {
            at: V(-12.53, F + 1.58, 23.95),
            dir: V(-0.15, 0.45, -1),
            palm: V(-1, 0, 0),
            pole: V(-0.8, -0.8, 0.4),
            curl: 0.35,
            wrist: true,
          },
          0.4,
        ),
        G.handTo(
          s,
          'R',
          {
            at: V(-11.68, F + 1.185, 23.52),
            dir: V(0.1, 0.32, -1),
            palm: V(0, -1, -0.3),
            pole: V(1, -0.4, 0.5),
            curl: 0.3,
            wrist: true,
          },
          0.45,
        ),
      ]),
    ),
  );
  await G.pose(c, { x: -12.02, z: 24.42, yaw: 0.1, pitch: -0.4 }, way);
  G.stoop = 0.85;
  await c.wait(0.12);
  clank(0.12, 0.6);
  clank(0.66, 0.8, 0.9);
  audio.noise({ t: 0.5, f: 380, f2: 620, vol: 0.07, attack: 0.2 });
  await c.tween(
    0.92,
    (k) => {
      player.pos.y = F + 1.05 * ease(clamp(k / 0.72, 0, 1));
      player.pos.z = 24.42 - 1.22 * ease(clamp((k - 0.3) / 0.7, 0, 1));
      player.pitch = -0.4 + 0.36 * k;
      player.roll = 0.05 * Math.sin(k * Math.PI);
    },
    (k) => k,
  );
  player.kick = 0.5;
  G.stoop = 0.1;
  c.side((s) => G.handOff(s, 'R', 0.4));
  c.side((s) => G.handOff(s, 'L', 0.5));
  G.stoop = 0;
  await c.wait(0.25);
  player.look = true;
  // up here the whole ship can be seen
  await takeHelmet(c, key);
  ui.objective('Get into the cockpit');
  await key(c, 'E', ['KeyE', 'Mouse0'], 'Climb into the cockpit', { easy: 0.9 });
  ui.objective();
  player.look = false;
  await climbIn(c);
}
export const takeoff6 = {
  name: 'Take-off',
  async set() {
    const { ship, player } = G;
    if (G.jumped) {
      park('escape');
      deck.escape();
      deck.enemies(true);
      ship.fleet.form('fight');
      deck.war.on = true;
      deck.attack(true);
      deck.release();
      ship.setList(9 * DEG);
      player.list = -9 * DEG * 0.75;
      G.deckFires();
      player.put(-11.2, F, 25.6, 0.9, 0.1);
      audio.ambience({ sea: 0.6, wind_deck: 0.6 });
      ship.alarmOn = true;
      await G.who('mike');
      G.people.mike.put(-9.3, F, 25.9, 2.6, 'excited');
    }
    parkBlocks(false);
    G.state.quiet = true;
  },
  async run(c) {
    const { player, ship, cam } = G,
      { me } = air,
      P = G.people,
      fx = G.fx,
      seated = G.from === 'start';
    G.from = null;
    air.deaths = 0;
    player.free = player.look = false;
    ui.objective();
    G.uses.clear();
    (G.cleaners ??= []).push(() => {
      hideAir();
      beltsOff();
      parkBlocks(false);
    });
    air.free = false;
    air.mode = 'deck';
    air.thr = 0;
    me.rpm = 0;
    me.speed = 0;
    me.vel = null;
    me.wr = me.wp = me.wy = 0;
    me.fwd.set(0, 0, -1);
    me.knobs?.reset();
    me.o.updateMatrixWorld(true);
    air.head = { x: 0, y: 0, z: 0, yaw: 0, pitch: -TAIL * 0.5 };
    G.names = false;
    player.drift = 0;
    if (!seated) await aboard(c);
    chapters.mark(6, 'start');
    // ---- she is ours: every switch by hand ----
    sit();
    let thrOn = false,
      roll = false;
    G.control = {
      update(dt) {
        if (thrOn) throttle(dt, 0.62);
        air.peekX = clamp((air.peekX ?? 0) - input.dx * 0.002 * input.sens, -1.7, 1.7);
        air.peekY = clamp((air.peekY ?? 0) - input.dy * 0.002 * input.sens, -0.6, 0.6);
        if (roll || air.lookAt) {
          const f = Math.exp(-dt * (air.lookAt ? 4 : 1.2));
          air.peekX *= f;
          air.peekY *= f;
        }
        me.spin(dt);
        engineSound(dt);
        air.office.update(me, air.thr, dt, air.eye ?? EYE, {
          on: me.rpm > 4 ? 1 : 0,
          sight: me.rpm > 4 ? 1 : 0,
          flap: air.flap ?? 0,
        });
        cockpit(dt, false);
      },
    };
    air.peekX = air.peekY = 0;
    me.alt = 11;
    const N = me.knobs,
      smoke = (n) => {
        for (const x of [-0.42, 0.42])
          fx.emit('puff', me.root.localToWorld(V(x, 0.25, 2.7)), [x * 1.6, 0.35, 3.4], {
            n,
            size: 0.24,
            spread: 0.6,
            a: 0.42,
            color: [0.42, 0.42, 0.44],
            jitter: 0.12,
          });
      };
    ui.objective('Strap in');
    await c.wait(0.3);
    await key(c, 'E', ['KeyE', 'Mouse0'], 'Fasten the belts');
    ui.objective();
    await fasten(c);
    ui.objective('Start the engine', 'One switch after the other');
    await key(c, 'E', ['KeyE', 'Mouse0'], 'Close the canopy');
    await closeHood(c);
    c.side((s) => G.say(s, 'mike_start', { over: true }));
    await c.wait(0.3);
    await key(c, 'F', 'KeyF', 'Fuel on');
    await press(c, V(-0.13, 0.075, 1.07), async () => {
      audio.play('sfx/switch', { vol: 0.6, rate: 0.75 });
      await c.tween(0.22, (k) => N.fuelK(k));
      audio.noise({ t: 0.9, f: 900, f2: 1500, q: 2, vol: 0.05, attack: 0.2 });
    });
    await key(c, 'G', 'KeyG', 'Magnetos on');
    await press(c, V(-0.1365, 0.14, 1.12), async () => {
      audio.play('sfx/switch', { vol: 0.7, rate: 1.3 });
      audio.play('sfx/switch', { vol: 0.6, rate: 1.4, delay: 0.09 });
      await c.tween(0.12, (k) => N.magK(k));
    });
    // the starter wants to be held until she fires
    ui.ask('Space', 'Hold: starter');
    G.keepAsk = true;
    let turn = 0,
      whine = null;
    await c.until((dt) => {
      const on = input.held('Space') || G.easy;
      if (on && !whine) {
        whine = audio.play('sfx/engine_start', { vol: 0.55 });
        air.gripAt = HOLD.clone();
        audio.play('sfx/switch', { vol: 0.5 });
      }
      N.push(on ? 1 : 0);
      if (air.gripAt) air.gripAt.lerp(on ? V(-0.0845, 0.15, 1.032) : HOLD, 1 - Math.exp(-dt * 11));
      turn = on ? turn + dt : Math.max(0, turn - dt * 2);
      if (!on && whine) {
        whine.stop?.(0.15);
        whine = null;
      }
      me.rpm = on ? 2.2 + Math.sin(turn * 17) * 1.4 : damp(me.rpm, 0, 3, dt);
      air.buffet = damp(air.buffet, on ? 0.6 : 0, 8, dt);
      return turn > 1.15;
    });
    G.keepAsk = false;
    ui.ask();
    N.push(0);
    c.side((s) => s.tween(0.3, (k) => air.gripAt?.lerp(HOLD, k)).then(() => (air.gripAt = null)));
    G.shake(0.55);
    smoke(8);
    audio.noise({ t: 0.4, f: 180, f2: 90, vol: 0.4 });
    await c.tween(1.3, (k, dt) => {
      me.rpm = 3 + k * 7.5;
      air.buffet = 1.7 - k * 0.9;
      if (Math.random() < dt * 16) smoke(1);
    });
    c.side((s) => G.say(s, 'rad_deck', { over: true }));
    if (P.mike) {
      P.mike.setIdle('wave');
      P.mike.go(
        [
          [-6.4, 25.4],
          [-6.0, 18],
          [-3, 13],
          [3, 9],
        ],
        { speed: 3.6, clip: 'run' },
      );
    }
    thrOn = true;
    air.flap = 0.5;
    ui.objective('Full throttle', 'Hold Shift. Ctrl brings it back');
    ui.ask('Shift', 'Hold: throttle up');
    G.keepAsk = true;
    let lost = 0;
    // the other fighter breaks loose and slides across the deck, just ahead of us
    const S = air.spare,
      trig = { vx: 0 };
    S.blob(true);
    const a0 = ship.list;
    let boomed = 0,
      t0 = 0,
      off = false;
    await c.until((dt) => {
      t0 += dt;
      if (G.easy || t0 > 16) air.thr = Math.min(1, air.thr + dt * 0.5);
      if (air.thr > 0.92 && G.keepAsk) {
        G.keepAsk = false;
        ui.ask();
      }
      if (air.thr > 0.55 && !roll) {
        roll = true;
        deck.clearWay();
        audio.score('demise', { from: 0.4, vol: 0.4 });
      }
      const z = me.pos.z;
      me.rpm = Math.max(damp(me.rpm, 10 + air.thr * 16, 2.5, dt), 9);
      if (!roll) {
        air.buffet = 0.6 + air.thr * 1.5;
        return false;
      }
      me.speed += dt * (1.4 + 3.6 * air.thr);
      me.pos.z -= me.speed * dt;
      if (me.tail > 0) squat(Math.min(me.tail, 1 - ease(clamp((me.speed - 5) / 6.5, 0, 1))));
      /* the tail lifts, the nose drops and the burning deck comes into view */ air.buffet = 0.9 + me.speed * 0.085;
      if (me.speed > 3 && air.thr > 0.9 && !lost) {
        lost = 1;
        ui.objective();
      }
      const lag = clamp((14 - z) / 46, 0, 1);
      {
        const k = lag * lag;
        const x = slide.x0 - k * 27.5;
        S.pos.x = x;
        S.o.rotation.y = 0.5 + k * 1.5;
        S.o.rotation.z = 0.06 * Math.sin(G.time * 9) * lag;
        if (x < -28.4) {
          trig.vx += dt * 14;
          S.pos.y -= trig.vx * dt;
          S.o.rotation.z += dt * 0.7;
          S.blob(false);
          S.o.rotation.z = Math.min(1.2, trig.vx * 0.12);
        }
        if (lag > 0 && lag < 1 && Math.random() < dt * 26)
          fx.emit('spark', S.o.localToWorld(V(rnd(1), 0.05, rnd(2))), [1.4, 1.2, 0], { n: 3, spread: 1.6 });
      }
      if (z < 6 && boomed === 0) {
        boomed = 1;
        const p = V(-3.6, F + 0.8, -11);
        fx.burst(p, 3.4);
        blast(p, { kind: 'steel', size: 1.2, vol: 1, ref: 14 });
        G.shake(1.0);
        lamp(1, p, 9);
        c.side((s) => s.tween(0.7, (k) => lamp(1, p, 9 * (1 - k))));
      }
      if (z < -30 && boomed === 1) {
        boomed = 2;
        const p = V(-24.5, F + 0.6, -52);
        fx.burst(p, 2.8);
        fx.fire(p, 2);
        blast(p, { kind: 'steel', size: 1, vol: 0.9, ref: 14 });
        G.shake(0.8);
      }
      ship.setList(a0 + (12.5 * DEG - a0) * clamp((24 - z) / 88, 0, 1));
      if (z < -58 && !off) {
        off = true;
      }
      return z < -63.5;
    });
    // off the edge: she is slow and heavy, and falls towards the sea until the wing takes hold
    G.keepAsk = false;
    ui.ask();
    goAir();
    leaveShip();
    deck.attack(false);
    {
      const s0 = G.view.fx.sat.value;
      c.side((s) => s.tween(6, (k) => (G.view.fx.sat.value = s0 + (1 - s0) * k)));
    }
    audio.score('demise', { from: 22.1, vol: 0.5, fadeIn: 0.25, fadeOut: 0.6 });
    air.yaw = Math.atan2(-me.fwd.x, -me.fwd.z);
    air.pitch = 0;
    air.free = true;
    air.floor = 4.5;
    air.thr = Math.max(air.thr, 0.9);
    launch(Math.max(me.speed, 27));
    G.shake(0.5);
    audio.play('sfx/hull_groan_2', { vol: 0.5 });
    let t = 0,
      wind = 17;
    const f0 = me.fwd.clone().setY(0).normalize();
    /* the ship was sailing into the wind */ ui.objective('Pull up!', 'S lifts the nose, W pushes it down');
    ui.ask('S', 'Hold: nose up');
    G.keepAsk = true;
    G.control = {
      update(dt) {
        t += dt;
        const add = Math.min(wind, dt * 14);
        wind -= add;
        me.vel.addScaledVector(f0, add);
        me.speed = me.vel.length();
        fly(dt);
        if (me.alt < 8 && Math.random() < dt * 40)
          fx.emit('spray', V(me.pos.x + rnd(3), SEA + 0.4, me.pos.z - 5), [rnd(3), 7, 0], {
            size: 1.8,
            life: 0.6,
            a: 0.7,
            color: [0.86, 0.91, 0.93],
          });
        air.buffet = Math.max(air.buffet, 1.7 * (1 - Math.min(1, t / 3.4)));
        if (G.easy) air.pitch = Math.max(air.pitch, 0.16);
        common(dt);
      },
    };
    await c.until(() => t > 1.4 && ((me.alt > 15 && me.vel.y > 2) || t > 7));
    G.keepAsk = false;
    ui.ask();
    ui.objective();
    await key(c, 'G', 'KeyG', 'Landing gear up', { easy: 0.4 });
    audio.play('sfx/gear', { vol: 0.5 });
    c.side(async (s) => {
      await s.tween(1.8, (k) => {
        me.setGear(1 - k);
        air.flap = 0.5 * (1 - k);
      });
      me.setGear(0);
      me.gearK = 0;
      air.flap = 0;
    });
    await c.wait(0.7);
    G.control = flight;
    air.floor = 16;
    // a wide left turn, and a last look at the ship
    air.free = false;
    air.thr = 0.95;
    const y0 = air.yaw;
    c.side((s) =>
      s.tween(
        5.2,
        (k) => {
          air.yaw = y0 + 1.6 * k;
          air.pitch = 0.14 - 0.08 * k;
        },
        (k) => k,
      ),
    );
    await c.wait(1.0);
    air.lookAt = V(-10, 14, 24);
    air.zoom = 1.6;
    c.side((s) => G.say(s, 'rad_up', { over: true }));
    await c.wait(2.4);
    {
      const p = ship.group.localToWorld(V(-12, F + 1, 34));
      fx.burst(p, 7);
      fx.burst(ship.group.localToWorld(V(-6, F + 3, -8)), 5);
      blast(p, { kind: 'steel', size: 2.6, vol: 1, ref: 120 });
    }
    await c.wait(2.6);
    air.lookAt = null;
    air.zoom = 0;
    air.free = true;
    ui.objective(
      'Climb and follow Sinan',
      byKeys()
        ? 'W A S D: fly. Let go and she finds the way by herself. Space: fire'
        : 'Mouse or W A S D: fly. Shift and Ctrl: throttle. Hold C: look around',
    );
    await c.wait(0.8);
  },
};
// shared per-frame work in the air
export function common(dt) {
  const { me } = air,
    I = input;
  if (!air.look) {
    air.peekX = damp(air.peekX ?? 0, I.held('Mouse2', 'KeyV') ? 2.3 : 0, 4, dt);
    air.peekY = damp(air.peekY ?? 0, 0, 4, dt);
  }
  wingman(dt, air.wingOff ?? undefined);
  sinkShip(dt);
  foes(dt);
  if (air.mode === 'fly') guns(dt);
  bullets(dt);
  engineSound(dt);
  air.office.update(me, air.thr, dt, air.eye ?? EYE, { flap: air.flap ?? 0 });
  cockpit(dt);
  weather(dt);
  strain(dt);
  hud(dt, air.hudOn !== false);
  const w = G.view.fx.white;
  if (w.value > 0 && !G.flash) w.value = Math.max(0, w.value - dt * 0.9);
  if (Math.random() < dt * 0.6) {
    const s = [...G.fx.emitters];
    for (const x of s) if (x.p.distanceTo(me.pos) > 1500) G.fx.emitters.delete(x);
  }
  if (me.stall > 0.5 && G.time - (air.warned ?? -9) > 0.5) {
    air.warned = G.time;
    audio.tone({ t: 0.18, f: 620, vol: 0.05, type: 'square' });
  }
}
export const flight = {
  update(dt) {
    follow(dt);
    fly(dt);
    common(dt);
  },
};
export const inAir = (z = -420, alt = 95) => {
  const { me } = air,
    { ship } = G;
  park('escape');
  deck.escape();
  deck.enemies(true);
  ship.setList(12.5 * DEG);
  me.o.position.set(-13, F + 1.9, -64);
  goAir();
  air.again = null;
  me.pos.set(-13, SEA + alt, z);
  me.q.identity();
  me.fwd.set(0, 0, -1);
  launch(86);
  me.setGear(0);
  canopy(0);
  sit();
  air.free = true;
  air.thr = 0.7;
  air.yaw = air.pitch = 0;
  me.rpm = 24;
  G.player.free = false;
  G.names = false;
  air.head = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  air.spare.o.visible = false;
  G.deckFires();
  G.fx.turn(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 12.5 * DEG));
  G.fx.warm(5);
  G.control = flight;
  beltsOn();
  (G.cleaners ??= []).push(() => {
    hideAir();
    beltsOff();
  });
  audio.ambience({});
  audio.clear(0.8, 0.3);
  G.state.quiet = true;
};
// ---- S7: the fight in the fog ----
const need = (c, f, limit) => c.until(f, limit);
export const drift = (c, o, t) => {
  const a = { murk: air.murk, haze: air.haze, cloudK: air.cloudK ?? 0 };
  return c.tween(t, (k) => {
    for (const n of Object.keys(o)) air[n] = a[n] + (o[n] - a[n]) * k;
  });
};
const flat = () => air.me.fwd.clone().setY(0).normalize(),
  around = (d, side = 0, y = SEA) => {
    const f = flat(),
      p = air.me.pos;
    return V(p.x + f.x * d - f.z * side, y, p.z + f.z * d + f.x * side);
  },
  ahead = (d, side = 0, up = 0) => around(d, side, clamp(air.me.pos.y + up, SEA + 40, SEA + 400));
// The destroyers come along: put them, and some of the enemy's ships, into the fog in front of us.
export function station(d, foesToo = true) {
  const { escorts, foes: them } = G.ship.fleet;
  [
    [0, -40],
    [150, 150],
    [-130, -230],
    [330, 40],
  ].forEach(([a, b], i) => {
    const s = escorts[i],
      q = around(d + a, b);
    s.home.x = q.x;
    s.home.z = q.z;
    s.position.set(q.x, SEA, q.z);
    s.visible = !s.sunk;
  });
  them.forEach((s, i) => {
    s.visible = foesToo && i < 5;
    if (!s.visible) return;
    const q = around(d + 420 + (i % 3) * 90, -330 + i * 165);
    s.k = 1;
    s.position.set(q.x, SEA, q.z);
    s.rotation.y = rnd(3);
  });
}
// Sinan's own fight, off to our right. First a Zero is behind him, then he is behind the Zero.
function duel(c, i, { flip = 7, end = 22, side = 175 } = {}) {
  const W = air.wing,
    { me } = air,
    f = air.zeros[i],
    D = { t: 0, stop: false, over: false };
  W.busy = true;
  {
    const p = ahead(330, side + 40, 34);
    foe(i, p, flat(), { type: i === 1 ? 'val' : 'zero', kind: 'duel', speed: 100, fires: false, unseen: false });
    f.hp = 100;
  }
  const base = V(0, 0, 0),
    way = (T, back, o) => {
      const cx = air.course ?? me.fwd,
        s = T * 0.72 + 1;
      return o
        .copy(me.pos)
        .addScaledVector(cx, 285 + 55 * Math.sin(s * 0.6) - back)
        .add(base.set(-cx.z, 0, cx.x).multiplyScalar(side + 88 * Math.sin(s) + 22 * Math.sin(s * 2.3)))
        .setY(clamp(me.pos.y + 24 + 30 * Math.sin(s * 1.4 + 1), SEA + 34, SEA + 420));
    };
  const goal = V(0, 0, 0),
    step = (p, T, back, dt) => {
      way(T, back, goal);
      const cx = air.course ?? me.fwd,
        lag = goal.clone().sub(p.pos).dot(cx);
      goal.addScaledVector(cx, 85).sub(p.pos).normalize();
      steerPlane(p, goal, dt, { turn: 1.5, maxBank: 1.35, rollK: 4 });
      p.speed = damp(p.speed, clamp(me.speed + lag * 0.7, 45, 190), 1.7, dt);
    };
  let shot = 0,
    burst = 0;
  const run = (dt) => {
    if (D.stop) return;
    D.t += dt;
    const mine = D.t > flip,
      first = mine ? f : W,
      second = mine ? W : f;
    if (!f.dead) step(first, D.t, 0, dt);
    if (!f.dead) step(second, D.t - 0.55, 48, dt);
    else {
      W.pos.addScaledVector(W.fwd, W.speed * dt);
      W.spin(dt);
      if (!D.over) {
        D.over = true;
        c.side((s) =>
          s.wait(1.6).then(() => {
            D.stop = true;
            W.busy = false;
          }),
        );
      }
      return;
    }
    W.pos.addScaledVector(W.fwd, W.speed * dt);
    W.spin(dt);
    // the one behind shoots; nothing hits until it is time
    const gap = second.pos.distanceTo(first.pos);
    if ((shot -= dt) < 0 && gap < 260) {
      if (--burst < 0) {
        burst = 10;
        shot = 0.5 + Math.random() * 0.8;
        return;
      }
      shot = 0.065;
      const o = second.o.localToWorld(V(burst % 2 ? 1.9 : -1.9, second === W ? 1.3 : 0, -2.2)),
        hit = mine && D.t > end - 2.2,
        g = first.pos
          .clone()
          .addScaledVector(first.fwd, (first.speed * gap) / 620)
          .add(hit ? V(rnd(2), rnd(1), rnd(2)) : V(rnd(9), 5 + rnd(4), rnd(9)));
      shoot(o, g.sub(o).normalize(), 620, second === f, 0.9);
      const s = air.shots.at(-1);
      s.pal = true;
      s.miss = true;
      G.fx.emit('flash', o, [second.fwd.x * second.speed, second.fwd.y * second.speed, second.fwd.z * second.speed], {
        size: 1,
        jitter: 0,
      });
      if (burst % 4 === 0)
        audio.play('sfx/guns', { vol: 0.32, at: o, ref: 45, dur: 0.25, offset: 0.3, rate: mine ? 1 : 0.86 });
      if (hit) {
        f.hp -= 7;
        if (Math.random() < 0.4)
          G.fx.emit('spark', f.pos, [f.fwd.x * f.speed, f.fwd.y * f.speed, f.fwd.z * f.speed], {
            n: 4,
            spread: 10,
            size: 2.4,
            life: 0.5,
          });
      }
    }
    if (mine && D.t > end && (f.hp < 10 || D.t > end + 2.5)) kill(f, 'sinan');
  };
  G.ticks.add(run);
  G.cleaners.push(() => {
    G.ticks.delete(run);
    W.busy = false;
  });
  return D;
}
export const dogfight7 = {
  name: 'Fight in the fog',
  async set() {
    if (G.jumped) {
      inAir();
      air.murk = 0;
      air.haze = 0.0011;
    }
    Object.assign(air, { top: 330, floor: 24, kills: 0, easy: false, wound: 0, hurt: 0, holes: [] });
    air.tough = TOUGH + 14 * (air.deaths ?? 0); /* whoever goes down once is harder to hit the next time */
    air.torp.visible = G.from !== 'sinking';
    deck.war.on = true;
    carrier.hide();
  },
  async run(c) {
    const from = G.from;
    G.from = null;
    G.control = flight;
    if (from) follower();
    if (!from) await battle(c);
    if (!from || from === 'tail') {
      chapters.mark(7, 'tail');
      await behindUs(c);
    }
    if (from !== 'sinking') {
      chapters.mark(7, 'torpedo');
      await torpedoRun(c);
    }
    chapters.mark(7, 'sinking');
    await lastLook(c);
  },
};
// Sinan is with us from the start when a later chapter begins.
function follower(d = 18, side = 24, up = 3) {
  const { me, wing } = air;
  air.free = true;
  air.course = flat();
  wing.pos.copy(ahead(d, side, up));
  wing.q.copy(me.q);
  wing.fwd.copy(me.fwd);
  wing.speed = me.speed;
  wing.setGear(0);
  wing.blob(false);
  wing.o.visible = true;
  wing.busy = false;
  wing.rpm = 24;
}
function point(dir) {
  const { me } = air,
    yaw = Math.atan2(-dir.x, -dir.z);
  me.q.setFromAxisAngle(V(0, 1, 0), yaw);
  me.fwd.copy(dir);
  launch(90, dir);
  me.wr = me.wp = me.wy = 0;
  air.yaw = yaw;
  air.pitch = 0;
  air.thr = 0.8;
  air.lookAt = null;
  air.zoom = 0;
  air.shots.length = 0;
}
async function battle(c) {
  const { me, wing } = air,
    Z = air.zeros;
  G.mood({ gloom: 0.6, rain: 0.6 }, 12, c);
  air.again = 'chapter';
  audio.score(null, { fadeOut: 7 });
  // Sinan slides in on the right
  follower(-70, 46, 14);
  wing.speed = me.speed + 12;
  // the first time the world goes grey, he has a word of advice
  c.side(async (s) => {
    await s.until(() => air.faint > 0.8);
    await s.until(() => !G.speaking && !air.out, 9);
    await G.say(s, 'sin_g');
  });
  c.side((s) => drift(s, { murk: 0.6, haze: 0.0022 }, 14));
  await c.wait(0.8);
  c.side(async (s) => {
    await s.wait(1.0);
    air.lookAt = wing.pos;
    await s.wait(2.4);
    air.lookAt = null;
  });
  await G.say(c, 'sin_wing', { over: true });
  ui.objective();
  await c.wait(0.7);
  // three of them, head-on
  station(1500);
  audio.score('pursuit', { from: 7.6, loop: [18.02, 53.0652], vol: 0.42, fadeIn: 1.5 });
  const dir = flat().negate();
  [
    [0, -4, 4],
    [1, 26, 12],
    [2, -34, 20],
  ].forEach(([i, s, u]) =>
    foe(i, ahead(820 + i * 70, s * 1.5, u), dir, {
      kind: 'pass',
      speed: 118,
      off: V(s * 0.55, u * 0.7, 0),
      fires: true,
      aim: 0.05,
      burst: 9,
      unseen: true,
      brk: 6.4,
      type: ['zero', 'kate', 'val'][i],
    }),
  );
  c.side((s) => G.say(s, 'rad_bandits', { over: true }));
  await c.wait(1.8);
  air.foes.forEach((f) => (f.unseen = false));
  ui.objective(
    'Shoot them down',
    byKeys()
      ? 'Let go of the keys and she turns to the target. Hold Space to fire'
      : 'Put the ring on them and hold the left mouse button, or Space',
  );
  await need(c, () => air.foes.every((f) => f.t > 6.4 || f.dead), 9);
  // too many: everybody takes his own
  let mine = air.foes.filter((f) => f.dead).length;
  const cheer = (s) => {
    if (mine === 1) return G.say(s, 'rad_splash', { over: true });
    if (mine === 2) return G.say(s, 'sin_two', { over: true });
  };
  air.foes.length = 0;
  again(0, 330, -46, 12, { dist: 118 });
  again(1, 430, -10, 28, { dist: 185, type: 'kate' });
  await G.say(c, 'sin_split', { over: true });
  const first = duel(c, 3, { flip: 9.5, end: 21 });
  c.side(async (s) => {
    await s.wait(5.2);
    if (!Z[3].dead) await G.say(s, 'sin_busy');
    await s.until(() => Z[3].dead, 40);
    await s.wait(0.5);
    if (Z[3].by === 'sinan') await G.say(s, 'sin_got');
  });
  const h1 = help(c);
  for (let n = 0; n < 2; n++) {
    const was = [0, 1].filter((i) => Z[i].dead).length;
    await need(c, () => [0, 1].filter((i) => Z[i].dead).length > was || [0, 1].every((i) => Z[i].dead), 60);
    if (air.killed?.by === 'me') {
      mine++;
      const k = mine;
      c.side(async (s) => {
        await s.wait(0.35);
        if (k < 3) await cheer(s);
      });
    }
    if ([0, 1].every((i) => Z[i].dead)) break;
  }
  h1.stop = true;
  ui.objective();
  await c.wait(1.3);
  await need(c, () => first.stop, 14);
}
// The next one, from ahead.
function again(i, d, s, u, o) {
  const f = air.zeros[i];
  if (f.dead && !f.gone) {
    f.gone = true;
    f.o.visible = false;
  }
  foe(i, ahead(d, s, u), flat(), { kind: 'run', side: s * 0.4, high: u, speed: air.me.speed + 8, fires: false, ...o });
}
async function behindUs(c) {
  const { me } = air,
    Z = air.zeros,
    { fleet } = G.ship;
  air.again = 'chapter';
  // one on our tail, and four destroyers with a lot of guns
  if (G.ship.sea.mood.gloom > 0.7) {
    Object.assign(air, { murk: 0.6, haze: 0.0022 });
    G.mood({ gloom: 0.6, rain: 0.6 });
    audio.score('pursuit', { from: 18.02, loop: [18.02, 53.0652], vol: 0.42, fadeIn: 1.5 });
  }
  station(1650);
  const H = fleet.escorts[0],
    f3 = Z[2];
  f3.dead = f3.gone = false;
  f3.roll = 0;
  foe(2, ahead(-150, 12, 10), flat(), {
    type: 'zero',
    kind: 'tail',
    dist: 74,
    speed: me.speed + 25,
    fires: true,
    aim: 0.3,
    burst: 8,
    fall: 0,
  });
  await c.wait(0.8);
  c.side(async (s) => {
    await G.say(s, 'rad_six', { over: true });
    await G.say(s, 'esc_guns');
  });
  ui.objective('Shake him off!', 'Turn hard: A or D together with S');
  await c.wait(3.2);
  G.mood({ gloom: 0.35, rain: 0.25 }, 10, c);
  air.beacon = { o: { visible: true }, pos: V(H.position.x, SEA + 26, H.position.z), label: 'USS HARLAN' };
  ui.objective('Lead him over the destroyers', 'Follow the marker, their guns will do the rest');
  c.side((s) => drift(s, { murk: 0.42, haze: 0.0013 }, 5));
  let near = 0,
    tt = 0;
  await need(c, (dt) => {
    tt += dt;
    if (G.easy) {
      const q = air.beacon.pos;
      air.yaw = Math.atan2(-(q.x - me.pos.x), -(q.z - me.pos.z));
    }
    const d = Math.min(...fleet.escorts.map((s) => Math.hypot(s.position.x - me.pos.x, s.position.z - me.pos.z)));
    if (d < 620 && Math.random() < dt * 5) flak(f3.pos.clone().add(V(rnd(46), rnd(30), rnd(46))));
    if (d < 380) near += dt;
    return f3.dead || near > 1.0 || tt > 40;
  });
  air.beacon = null;
  if (!f3.dead) {
    for (let i = 0; i < 4; i++) flak(f3.pos.clone().add(V(rnd(12), rnd(9), rnd(12))), 1.3);
    kill(f3, 'guns');
  }
  air.lookAt = f3.pos;
  c.side((s) => G.say(s, 'esc_splash', { over: true }));
  ui.objective();
  await c.wait(1.7);
  air.lookAt = null;
  await c.wait(0.8);
  // a call from the bridge of a sinking ship
  await G.say(c, G.served ? 'cmd_good' : 'cmd_where', { over: true });
  await c.wait(0.4);
  // the last one is for us, while Sinan is busy again
  again(0, 420, 120, 60, { kind: 'free', speed: 118, unseen: true, type: 'oscar' });
  Z[0].goal = ahead(150, -30, 0);
  const second = duel(c, 1, { flip: 0.1, end: 13, side: 150 });
  await c.wait(0.5);
  c.side((s) => G.say(s, 'sin_second', { over: true }));
  Z[0].unseen = false;
  ui.objective('Two more. One of them is yours');
  await c.wait(1.5);
  Object.assign(Z[0], { kind: 'run', side: -14, high: 8, dist: 92, weave: 0.85 });
  const h4 = help(c);
  await need(c, () => Z[0].dead || Z[1].dead, 26);
  if (!Z[0].dead) {
    c.side((s) => G.say(s, 'sin_last', { over: true }));
    const last = Z[0];
    last.hp = Math.max(last.hp, 40);
    let slow = false;
    last.onDead = () => (slow = true);
    await need(c, () => slow || last.dead, 45);
    h4.stop = true;
    last.kind = 'x';
    G.speed = 0.32;
    air.zoom = 1;
    air.lookAt = last.pos;
    await c.wait(0.95);
    G.speed = 1;
    air.zoom = 0;
    air.lookAt = null;
  }
  h4.stop = true;
  ui.objective();
  await need(c, () => second.stop || Z[1].dead, 14);
  await c.wait(1.2);
}
// A wide circle around a ship, so that she stays in the side window. side 1: she is on our left, -1: on our right.
const circle =
  (at, R, alt, side = 1) =>
  (dt) => {
    const { me } = air,
      x = at.x - me.pos.x,
      z = at.z - me.pos.z,
      d = Math.hypot(x, z) || 1,
      e = clamp((d - R) / 110, -0.85, 0.85),
      fx = (-z * side + e * x) / d,
      fz = (x * side + e * z) / d,
      a = Math.atan2(-fx, -fz) - air.yaw,
      turn = Math.atan2(Math.sin(a), Math.cos(a));
    air.yaw += clamp(turn, -0.62 * dt, 0.62 * dt);
    air.pitch = damp(air.pitch, clamp((alt - me.alt) * 0.006 - me.vel.y * 0.004, -0.14, 0.2), 2, dt);
  };
// ---- one torpedo, one carrier ----
const WHY = {
  late: 'Too late! Once more. Press Space when it says so',
  lost: 'She is the other way. Once more',
  aim: 'Once more. Point the nose at her',
  high: 'Too high! Once more, down low',
  miss: 'It missed! Once more, straight at her side',
};
// A pass that went wrong: a report, and she lies ahead of us again. Nobody has to fly a mile-wide turn in the fog for a second chance.
async function onceMore(c, why, yaw) {
  const f = G.view.fx.fade;
  air.free = false;
  air.drop = false;
  ui.objective();
  await c.tween(0.45, (k) => (f.value = k));
  lineUp(yaw);
  await failed(why);
  await c.wait(0.1);
  ui.objective('Sink their carrier', WHY[why]);
  air.free = true;
  c.side((s) => s.tween(0.8, (k) => (f.value = 1 - k)));
}
function lineUp(yaw) {
  const { me, wing } = air,
    dir = V(-Math.sin(yaw), 0, -Math.cos(yaw));
  me.pos
    .copy(carrier.pos)
    .addScaledVector(dir, -1550)
    .setY(SEA + 60);
  point(dir);
  air.floor = 13;
  wing.pos.set(me.pos.x - dir.z * 18 + dir.x * 13, me.pos.y + 2, me.pos.z + dir.x * 18 + dir.z * 13);
  wing.q.copy(me.q);
  wing.fwd.copy(dir);
  wing.speed = 86;
}
async function torpedoRun(c) {
  const { me } = air,
    fx = G.fx,
    T = air.torp,
    world = G.ship.world;
  deck.war.on = false;
  G.mood({ gloom: 0, rain: 0, dawn: 0.12 }, G.jumped && G.ship.sea.mood.gloom > 0.8 ? 0 : 7, c);
  station(9000, false);
  for (const s of G.ship.fleet.escorts) s.visible = false;
  audio.score('pursuit', { from: 35.5, loop: [18.02, 53.0652], vol: 0.36, fadeIn: 2 });
  c.side((s) => drift(s, { murk: 0.3, haze: 0.00085 }, 7));
  const at = around(2350, 0),
    across = Math.atan2(-me.fwd.x, -me.fwd.z) + Math.PI / 2;
  carrier.place(at, across);
  const mark = (air.beacon = { o: { visible: true }, pos: V(at.x, SEA + 15, at.z), label: 'ENEMY CARRIER', foe: true });
  air.floor = 13;
  await c.wait(1.6);
  c.side(async (s) => {
    air.lookAt = mark.pos;
    await s.wait(1.8);
    air.lookAt = null;
  });
  await G.say(c, 'sin_carrier', { over: true });
  ui.objective('Sink their carrier', 'Fly low and straight at her side');
  c.side((s) => G.say(s, 'sin_run'));
  c.side((s) => s.tween(2.5, (k) => (air.rise = 0.095 * k)));
  let shotT = 0;
  const dist = () => Math.hypot(carrier.pos.x - me.pos.x, carrier.pos.z - me.pos.z);
  // their guns
  const guns2 = (dt) => {
    const d = dist();
    {
      const p = me.pos.clone();
      let k = 0;
      for (let t = 0; t <= 2.6; t += 0.2) {
        p.copy(me.pos).addScaledVector(me.vel, t);
        if (p.y < SEA + 40 && carrier.near(p, 26)) {
          k = clamp(1.7 - t * 0.55, 0.4, 1);
          break;
        }
      }
      air.guard = carrier.group.visible ? k : 0;
      if (
        !k &&
        air.free &&
        !input.held('KeyS', 'KeyW', 'ArrowUp', 'ArrowDown') &&
        Math.abs(input.dy) < 2 &&
        d > 320 &&
        d < 1700
      )
        air.pitch = damp(air.pitch, clamp((25 - me.alt) * 0.0032, -0.075, 0.05), 0.9, dt);
    }
    if (carrier.hurt || d > 1500 || me.pos.distanceTo(carrier.pos) < 60) return;
    shotT -= dt;
    while (shotT < 0) {
      shotT += 0.055;
      const o = carrier.gun(),
        miss = V(rnd(16), 6 + rnd(13), rnd(16)),
        t = d / 560,
        g = me.pos.clone().addScaledVector(me.vel, t).add(miss);
      shoot(o, g.sub(o).normalize(), 560, true, 2.4);
      air.shots.at(-1).miss = true;
      if (Math.random() < 0.3) fx.emit('flash', o, [0, 0, 0], { size: 2, jitter: 0 });
      if (Math.random() < 0.05) audio.play('sfx/guns', { vol: 0.5, at: o, ref: 80, dur: 0.3, offset: 0.2, rate: 0.7 });
      if (Math.random() < 0.085 && d > 300) flak(around(60 + Math.random() * 130, rnd(60), me.pos.y + rnd(26)), 1.2);
    }
  };
  G.ticks.add(guns2);
  air.again = () => lineUp(across - Math.PI / 2);
  for (let go = 0; ; go++) {
    let told = false,
      dropped = false,
      lost = 0,
      seen = false,
      why = 'late';
    air.drop = true;
    air.free = true;
    mark.o.visible = true;
    await c.until((dt) => {
      const d = dist(),
        f = flat(),
        x = carrier.pos.x - me.pos.x,
        z = carrier.pos.z - me.pos.z,
        side = x * -f.z + z * f.x,
        on = x * f.x + z * f.z > 0,
        fail = (t) => {
          why = t ?? why;
          G.keepAsk = false;
          ui.ask();
          return true;
        };
      if (G.easy || go > 1) {
        /* the third time the instructor flies */ air.yaw = Math.atan2(-x, -z);
        air.pitch = clamp((26 - me.alt) * 0.006, -0.12, 0.1);
      }
      if (d > 1250) {
        lost = on && d < 3300 ? 0 : lost + dt;
        return lost > 6 ? fail('lost') : false;
      }
      if (!on || d < 300) return fail();
      if (d < 780 && !told) {
        told = true;
        c.side((s) => G.say(s, 'sin_mark', { over: true }));
      }
      const low = me.alt < 75,
        near = d < 840,
        ok = near && low && Math.abs(side) < d * 0.45;
      seen ||= ok;
      mark.o.visible = !(near && Math.abs(side) < d * 0.6);
      if (near && !seen) why = low ? 'aim' : 'high';
      G.keepAsk = true;
      ui.ask(
        ok ? 'Space' : '',
        ok
          ? 'Drop the torpedo'
          : !low
            ? 'Too high! Get lower'
            : near
              ? 'Point the nose at her'
              : 'Good. Low and steady',
      );
      if ((ok && input.hit('Space')) || ((G.easy || go > 0) && ok && d < 640)) {
        dropped = true;
        G.keepAsk = false;
        ui.ask();
        return true;
      }
      return false;
    }, 90);
    air.drop = false;
    if (!dropped) {
      await onceMore(c, why, across - Math.PI / 2);
      continue;
    }
    // away: it falls, dives, and runs just under the surface
    world.updateMatrixWorld(true);
    world.attach(T);
    const v = me.vel.clone(),
      hd = flat(),
      p = T.position;
    audio.play('sfx/switch', { vol: 0.8, rate: 0.6 });
    audio.play('sfx/gear', { vol: 0.35, rate: 1.6, dur: 0.5 });
    G.shake(0.3);
    ui.objective();
    air.beacon = null;
    air.floor = 30;
    air.free = false;
    const up = V(0, 1, 0),
      M = new THREE.Matrix4(),
      tail = V(0, 0, 0);
    let wet = false,
      gone = 0,
      side0 = 0;
    const ring = circle(carrier.pos, 330, 66),
      eyes = V(0, 0, 0);
    let watch = 0;
    const orbit = (dt) => {
        ring(dt);
        watch += dt;
        air.thr = damp(air.thr, 0.5, 0.7, dt);
        if (watch > 1.5) {
          eyes.copy(T.visible ? p : spotAt).lerp(V(carrier.pos.x, SEA + 12, carrier.pos.z), T.visible ? 0.35 : 0.6);
          air.lookAt = eyes;
          air.zoom = T.visible ? 0.6 : 1.35;
        }
      },
      spotAt = V(0, 0, 0);
    G.ticks.add(orbit);
    const hitIt =
      (await c.until((dt) => {
        if (!wet) {
          v.y -= 9.8 * dt;
          p.addScaledVector(v, dt);
          T.quaternion.setFromRotationMatrix(M.lookAt(V(0, 0, 0), v, up));
          if (p.y < SEA) {
            wet = true;
            column(p, 0.5);
            audio.play('sfx/splash', { vol: 0.8, at: p, ref: 60 });
            audio.play('sfx/torpedo_run', { vol: 0.5, at: p, ref: 90 });
            p.y = SEA - 0.8;
            T.quaternion.setFromRotationMatrix(M.lookAt(V(0, 0, 0), hd, up));
            side0 = (carrier.pos.x - p.x) * -hd.z + (carrier.pos.z - p.z) * hd.x;
            if (Math.abs(side0) < 260) {
              const q = carrier.pos.clone().add(V(hd.z * clamp(side0, -62, 62), 0, -hd.x * clamp(side0, -62, 62)));
              hd.copy(q.sub(p)).setY(0).normalize();
            }
          }
          return false;
        }
        gone += dt;
        p.addScaledVector(hd, 84 * dt);
        tail.copy(p).setY(SEA + 0.35);
        carrier.track(p, hd, gone * 84);
        if (Math.random() < dt * 60)
          fx.emit('spray', tail, [rnd(1), 1.6, rnd(1)], {
            size: 1.5,
            spread: 1.2,
            life: 1.2,
            a: 0.75,
            color: [0.9, 0.94, 0.96],
            jitter: 0.8,
          });
        return carrier.touch(p) || gone > 16 || (carrier.pos.x - p.x) * hd.x + (carrier.pos.z - p.z) * hd.z < -130;
      })) && carrier.touch(p);
    spotAt.copy(p).setY(SEA + 8);
    T.visible = false;
    if (!hitIt) {
      G.ticks.delete(orbit);
      air.lookAt = null;
      air.zoom = 0;
      air.free = true;
      c.side((s) => G.say(s, 'sin_miss', { over: true }));
      air.sling();
      T.visible = true;
      air.beacon = mark;
      air.floor = 13;
      await onceMore(c, 'miss', across - Math.PI / 2);
      continue;
    }
    ui.objective();
    const spot = p.clone().setY(SEA + 2);
    carrier.hit(spot);
    blast(spot, { kind: 'steel', size: 3, vol: 1.2, ref: 260 });
    G.shake(1.1);
    G.speed = 0.4;
    await c.wait(0.8);
    G.speed = 1;
    c.side((s) => G.say(s, 'sin_hit', { over: true }));
    await c.wait(7.2);
    G.ticks.delete(orbit);
    air.lookAt = null;
    air.zoom = 0;
    air.free = true;
    c.side((s) => s.tween(1.5, (k) => (air.rise = 0.095 * (1 - k))));
    air.sling();
    T.visible = false;
    break;
  }
  G.ticks.delete(guns2);
  air.guard = 0;
  air.drop = false;
  audio.score(null, { fadeOut: 5 });
  await c.wait(1.6);
}
// ---- and behind us the Resolute goes down ----
async function lastLook(c) {
  const { me } = air,
    { ship } = G,
    g = ship.group;
  air.free = false;
  air.again = null;
  air.floor = 24;
  const q = around(120, 400),
    ring = circle(q, 320, 70, -1);
  g.position.set(q.x + 11, -4.5, q.z);
  g.rotation.set(0.05, 0, 0.5);
  ship.sea.u.wake.value = 0;
  ship.fleet.boats?.(q);
  const see = V(q.x, SEA + 14, q.z);
  let t = 0;
  const down = (dt) => {
    t += dt;
    const k = ease(Math.min(1, t / 15));
    g.position.y = -4.5 - 13 * k;
    g.rotation.x = 0.05 + 0.2 * k;
    g.rotation.z = 0.5 + 0.16 * k;
    if (Math.random() < dt * 0.5) {
      const p = g.localToWorld(V(-11 + rnd(9), F + 1, rnd(48)));
      G.fx.burst(p, 4 + Math.random() * 3);
      blast(p, { kind: 'steel', size: 2, vol: 0.8, ref: 130 });
    }
  };
  G.ticks.add(down);
  G.cleaners.push(() => {
    G.ticks.delete(down);
    g.position.set(0, 0, 0);
    g.rotation.set(0, 0, 0);
  });
  c.side((s) => drift(s, { murk: 0.12, haze: 0.0009 }, 3));
  audio.score('soliloquy', { vol: 0.5, fadeIn: 2.5 });
  G.ticks.add(ring);
  c.side((s) =>
    s.tween(4, () => {
      air.thr = damp(air.thr, 0.5, 0.8, 0.016);
    }),
  );
  await G.say(c, 'sin_behind', { over: true });
  air.lookAt = see;
  air.zoom = 1.15;
  c.side((s) => s.wait(2.2).then(() => audio.play('sfx/hull_groan_1', { vol: 0.6, rate: 0.6 })));
  await c.wait(3.0);
  await G.say(c, 'rad_off');
  await c.wait(2.2);
  air.lookAt = null;
  air.zoom = 0;
  await c.wait(0.8);
  G.ticks.delete(ring);
  air.free = true;
}
// If someone has a hard time aiming, the fight gets easier; in the end the destroyers help out.
function help(c) {
  const h = { stop: false, t: 0 };
  const f = (dt) => {
    if (h.stop) {
      G.ticks.delete(f);
      air.easy = false;
      return;
    }
    h.t += dt;
    if (h.t > (byKeys() ? 8 : 13)) air.easy = true;
    if (h.t > 32) {
      const x = air.foes.find((z) => !z.dead && z.kind === 'run');
      if (x) {
        h.t = 16;
        for (let i = 0; i < 4; i++) flak(x.pos.clone().add(V(rnd(14), rnd(9), rnd(14))), 1.2);
        kill(x, 'guns');
      }
    }
  };
  G.ticks.add(f);
  return h;
}
