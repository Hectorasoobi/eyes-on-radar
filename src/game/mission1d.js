// Mission 1, the end: out of the fog, down onto a coral strip by the player's own hand, and a word from home.
import * as THREE from 'three';
import { G } from './game.js';
import {
  air,
  V,
  clamp,
  damp,
  hideAir,
  cockpit,
  bullets,
  hud,
  weather,
  engineSound,
  canopy,
  SEA,
  SUN,
  EYE,
  puffs,
  settle,
  TAIL,
  aimDir,
} from './air.js';
import { fly, launch, trim } from './flight.js';
import { failed, fitness } from './failed.js';
import { common, inAir } from './mission1c.js';
import { byKeys } from './follow.js';
import { SKY, arrange } from '../core/clouds.js';
import { isle, ground as height, H0, END } from './isle.js';
import { evening } from './evening.js';
import { raid } from './raid.js';
import { playTuned } from './sets.js';
import { beltsOff } from './boarding.js';
import { chapters } from './chapters.js';
import { birds } from './atoll.js';
const { ui, audio, input } = G,
  ease = (k) => k * k * (3 - 2 * k),
  UP = V(0, 1, 0),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  rnd = (a) => (Math.random() - 0.5) * 2 * a;
const NOON = V(0.72, 0.6, -0.4).normalize(),
  EARLY = V(0.58, 0.3, -0.76).normalize(), // where the sun comes through the fog
  WARM = new THREE.Color(1, 0.74, 0.47),
  DAY = new THREE.Color(1, 0.93, 0.8),
  WHEEL = H0 + 1.88,
  L = V(0, 0, 0),
  T = V(0, 0, 0),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  Q = new THREE.Quaternion();
const TD = 372,
  DOWN = 0.073; // where the glide path meets the strip (in the island's own frame, she comes in along -z) and how steep it is
const back = () => {
  const { ship } = G;
  ship.group.visible = true;
  ship.alone = false;
  birds()?.hide();
  ship.sea.u.wake.value = 1;
  isle.hide();
  ship.sea.sunTo();
  ship.sea.u.clr.value = 0;
  ship.envs.isl = ship.sea.env;
  air.clear = 0;
  air.beacon = null;
  air.shadowR = air.shadowAt = null;
  air.flap = 0;
  air.height = null;
  air.rise = 0;
  air.want = null;
  ring.show(false);
  if (plume) plume.visible = false;
};

// ---- the green ring: it marks where the nose belongs on the way down ----
const ring = {
  el: null,
  yaw: 0,
  pitch: 0,
  H: 0,
  high: 0,
  d: 0,
  flare: false,
  think() {
    const { me } = air,
      v = Math.max(30, me.speed);
    isle.toLocal(me.pos, L);
    const H = (this.H = L.y - WHEEL),
      d = (this.d = L.z - TD),
      ahead = clamp(d * 0.4, 130, 420);
    this.high = H - Math.max(0, d) * DOWN;
    this.flare = d < 240 && H < 9.5;
    const path = this.flare
      ? -(0.55 + Math.max(0, H) * 0.4) / v
      : Math.atan2(WHEEL + Math.max(0, d - ahead) * DOWN - L.y, ahead);
    this.pitch = clamp(path, -0.2, 0.12) + trim(v);
    this.yaw = isle.group.rotation.y + clamp(Math.atan2(L.x, ahead), -0.5, 0.5);
    return d;
  },
  show(on) {
    const e = (this.el ??= (() => {
      const a = document.createElement('div');
      a.className = 'guide';
      ui.$('fly').append(a);
      return a;
    })());
    if (on) {
      T.set(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      e.classList.toggle('on', T.angleTo(aimDir(V(0, 0, 0))) < 0.034);
      T.multiplyScalar(500).add(G.cam.position).applyMatrix4(G.cam.matrixWorldInverse);
      on = T.z < 0;
      T.applyMatrix4(G.cam.projectionMatrix);
      e.style.left = (T.x * 0.5 + 0.5) * innerWidth + 'px';
      e.style.top = (-T.y * 0.5 + 0.5) * innerHeight + 'px';
    }
    e.style.display = on ? '' : 'none';
  },
};
air.ring = ring;

// ---- on the ground: same instruments and view, but the mouse only turns the head ----
function ground(dt, look = true) {
  const { me } = air;
  if (look) {
    air.peekX = clamp((air.peekX ?? 0) - input.dx * 0.002 * input.sens, -2.2, 2.2);
    air.peekY = clamp((air.peekY ?? 0) - input.dy * 0.002 * input.sens, -0.7, 0.8);
  }
  bullets(dt);
  me.spin(dt);
  engineSound(dt);
  air.office.update(me, air.thr, dt, air.eye ?? EYE, { on: me.rpm > 4 ? 1 : 0, sight: 0, flap: air.flap ?? 0 });
  weather(dt);
  isle.tick(dt);
}
let plume;
// built while the game loads, so that the first look at it does not stop the picture
export function buildPlume() {
  if (!plume) {
    const l = [];
    for (let i = 0; i < 64; i++) {
      const h = i / 63;
      l.push([
        h * h * 620 + rnd(14 + h * 50),
        10 + h * 640,
        rnd(30),
        46 + h * 165,
        Math.random() * 40,
        0.62 * (1 - h * 0.62),
        rnd(0.6),
        0.8,
      ]);
    }
    plume = puffs(l, true);
    isle.group.add(plume);
    plume.material.uniforms.k.value = 1;
    plume.material.uniforms.lit.value.setRGB(0.2, 0.2, 0.21);
    plume.material.uniforms.dark.value.setRGB(0.035, 0.035, 0.04);
  }
}
function smokeColumn() {
  buildPlume();
  plume.position.set(-330, 0, 3500);
  plume.visible = true;
}
const wheels = (n, a) => {
  const { me } = air;
  for (const x of [-0.9, 0.9])
    G.fx.emit('dust', me.o.localToWorld(V(x, -1.8, -0.2)), [0, 1.1, 0], {
      n,
      size: 1.15,
      a,
      spread: 1.0,
      color: [0.88, 0.84, 0.74],
    });
};
const bump = (k) => {
  audio.play('sfx/tires', { vol: 0.95 * k });
  audio.play('sfx/door_slam', { vol: 0.32 * k, rate: 0.7 });
  G.shake(0.8 * k);
  air.buffet = 3 * k;
  wheels(9, 0.6);
};

// ---- one try: from wherever she is, down to the moment the wheels stay on the ground ----
const WHY = {
  hard: 'Too hard! Once more, softly',
  sea: 'That was the sea. Once more',
  bank: 'Keep the wings level! Once more',
  nose: 'Nose up before the wheels touch! Once more',
  off: 'The runway is the bright one. Once more',
  long: 'Too far down the runway. Once more',
  wide: 'The island is behind you. Once more',
  over: 'You flew right over it. Once more, follow the green circle',
  fast: 'Too fast to stay down! Once more, hold Ctrl',
};
const QUICK = 57;
/* m/s, about 127 mph: above that she will not stay down */ let tries = 0;
function pathStart(z) {
  const { me, wing } = air,
    y = isle.group.rotation.y;
  isle.group.localToWorld(me.pos.set(rnd(16), WHEEL + (z - TD) * DOWN, z));
  E.set(0.01, y, 0);
  me.q.setFromEuler(E);
  me.o.updateMatrixWorld(true);
  me.fwd.set(0, 0, -1).applyQuaternion(me.q);
  launch(52, V(-Math.sin(y), -DOWN, -Math.cos(y)));
  me.wr = me.wp = me.wy = 0;
  air.yaw = y;
  air.pitch = 0.01;
  air.thr = 0.34;
  me.setGear(1);
  air.flap = 1;
  wing.pos.copy(isle.toWorld(30, me.pos.y - SEA + 13, z + 70));
  wing.q.copy(me.q);
  wing.fwd.copy(me.fwd);
  wing.speed = 50;
}
async function approach(c, geared) {
  const { me } = air;
  let end = null,
    hops = 0,
    clock = 0,
    idle = 0,
    skip = 0,
    first = null,
    d = ring.think(),
    said = '',
    saidT = 9,
    gear = geared;
  air.free = true;
  air.want = [39, 56];
  const off = air.wingOff;
  air.height = (p) => {
    isle.toLocal(p, T);
    const flat = Math.abs(T.x) < 29 && Math.abs(T.z) < END + 6;
    return T.y - 1.88 - (flat ? H0 : Math.max(0, height(T.x, T.z)));
  };
  const tell = (text) => {
    if (text !== said && saidT > 1.5) {
      said = text;
      saidT = 0;
      ui.note(text);
    }
  };
  G.control = {
    update(dt) {
      clock += dt;
      saidT += dt;
      d = ring.think();
      const near = Math.abs(L.x) < 160;
      air.floor = d < 1500 && near ? -14 : 20;
      // the instructor: hardly there at first, and only while the pilot flies too; firmer after every failed try
      idle =
        Math.abs(input.dx) + Math.abs(input.dy) > 1 ||
        input.held('KeyS', 'KeyW', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight')
          ? 0
          : idle + dt;
      const mine = tries ? 1 : clamp(1.6 - idle / 5, 0, 1),
        help =
          (G.easy ? 3.5 : 0) + tries * 0.5 + mine * (clamp((clock - 55) / 40, 0, 1) * 1.4 + (ring.flare ? 0.35 : 0.12)),
        f = 1 - Math.exp(-help * dt);
      air.yaw += wrap(ring.yaw - air.yaw) * f;
      air.pitch += (ring.pitch - air.pitch) * f;
      if (G.easy)
        air.thr = damp(
          air.thr,
          ring.flare && ring.H < 4 ? 0 : clamp(0.32 + ((d > 1300 ? 66 : d > 420 ? 52 : 46) - me.speed) * 0.09, 0, 1),
          3,
          dt,
        );
      else if (hops) air.thr = damp(air.thr, 0, 3, dt);
      {
        isle.toLocal(T.copy(me.pos).addScaledVector(me.vel, 2.4), T);
        const h = T.y - Math.max(0, height(T.x, T.z));
        air.guard = damp(air.guard ?? 0, Math.abs(T.x) > 48 && h < 14 && L.z < 700 ? 1 : 0, 3, dt);
      }
      if (d < 800) air.beacon = null;
      if (d < 700) {
        off.x = damp(off.x, 12, 0.35, dt);
        off.y = damp(off.y, 11, 0.35, dt);
        off.z = damp(off.z, 300, 0.35, dt);
      }
      fly(dt);
      common(dt);
      isle.tick(dt);
      ring.show(!G.hideHud && air.free !== false);
      // what to say: the most urgent thing first
      const v = me.speed;
      if (gear)
        tell(
          !ring.flare && me.vel.y < -8 && ring.H < 60
            ? 'Too steep! Hold S, nose up'
            : ring.flare
              ? v > 54
                ? 'Throttle off! Hold Ctrl'
                : 'Hold her just above the ground. Let her sink'
              : v < 41
                ? 'Too slow! Hold Shift'
                : v < 48 && air.thr < 0.16 && d > 240
                  ? 'Good speed. Now a little throttle: hold Shift for a moment'
                  : v > 60 && d < 1400
                    ? 'Too fast! Hold Ctrl to slow down'
                    : Math.abs(L.x) > 30 + Math.max(0, d) * 0.12
                      ? L.x > 0
                        ? 'Come left, line up with the runway'
                        : 'Come right, line up with the runway'
                      : ring.high > 14 + d * 0.02
                        ? 'Too high. Ease the nose down'
                        : ring.high < -10 - d * 0.012 && d < 1500
                          ? 'Too low. Ease the nose up'
                          : d < 350 && v > 56
                            ? 'Still too fast. Hold Ctrl'
                            : 'Nice and steady. Keep your circle in the green one',
        );
      // ---- does she touch? ----
      const H = air.height(me.pos);
      isle.toLocal(me.pos, L);
      if (H <= 0 && me.vel.y < 0.3) {
        const vs = -me.vel.y,
          nose = Math.asin(me.fwd.y),
          flat = Math.abs(L.x) < 29 && Math.abs(L.z) < END + 5;
        if (!flat && height(L.x, L.z) < 0.5) end = 'sea';
        else if (!flat) end = 'off';
        else if (vs > 7) end = 'hard';
        else if (Math.abs(me.bank) > 0.45) end = 'bank';
        else if (nose < -0.17) end = 'nose';
        if (end) return;
        first = Math.max(first ?? 0, vs);
        me.pos.y -= H;
        if (skip <= 0) bump(clamp(vs / 3.6, 0.3, 1));
        if (me.speed > QUICK) {
          skip = 0.7;
          me.vel.y = 0.5 + (me.speed - QUICK) * 0.12;
        } /* the wing still carries her: the wheels only kiss the ground */ else if (vs > 1.5 && hops < 3) {
          hops++;
          me.vel.y = Math.min(2, vs * (0.42 - hops * 0.08));
        } else end = 'down';
      }
      skip -= dt;
      if (L.z < -40 && H > 2.5 && Math.abs(L.x) < 120) end = H > 30 ? 'over' : me.speed > QUICK ? 'fast' : 'long';
      else if (L.z < -200 && me.speed > QUICK) end = 'fast';
      if (L.z < -650 || Math.abs(L.x) > 1500 || L.z > 3700) end = 'wide';
    },
  };
  if (!gear) {
    await c.until(() => d < 1250 || end, 60);
    c.side((s) => G.say(s, 'rad_gear', { over: true }));
    await c.wait(0.6);
    ui.ask('G', 'Gear and flaps down');
    G.keepAsk = true;
    await c.until(() => input.hit('KeyG') || d < 560 || end || (G.easy && d < 1100));
    G.keepAsk = false;
    ui.ask();
    audio.play('sfx/gear', { vol: 0.8 });
    gear = true;
    c.side((s) =>
      s.tween(2.6, (k) => {
        air.flap = k;
        air.rise = 0.05 * k;
        me.setGear(k);
        air.buffet = Math.max(air.buffet, 1.1);
      }),
    );
    ui.objective('Land on the airstrip', 'Hold Ctrl until you do about 100 mph');
    saidT = -1.6;
  }
  await c.until(() => end);
  air.height = null;
  air.guard = 0;
  ring.show(false);
  air.want = null;
  return { end, vs: first ?? 0 };
}
async function onceMore(c, why) {
  const { me } = air,
    f = G.view.fx.fade;
  tries++;
  air.free = false;
  G.control = {
    update(dt) {
      ground(dt, false);
      cockpit(dt, false);
    },
  };
  if (!/long|wide|over|fast/.test(why)) {
    G.shake(1.6);
    audio.play(why === 'sea' ? 'sfx/splash' : 'sfx/debris', { vol: 0.9 });
    if (why === 'sea')
      G.fx.emit('spray', me.pos, [0, 9, 0], { n: 30, size: 3, spread: 5, a: 0.8, color: [0.9, 0.95, 0.96] });
  }
  ui.objective();
  await c.tween(0.4, (k) => (f.value = k));
  pathStart(TD + 880);
  await failed(why);
  await c.wait(0.1);
  ui.objective('Land on the airstrip', WHY[why]);
  c.side((s) => s.tween(0.8, (k) => (f.value = 1 - k)));
}

// ---- rolling out: S brakes, A and D steer, and the tail comes down as she slows ----
function rollOut() {
  const { me } = air,
    y0 = isle.group.rotation.y;
  isle.toLocal(me.pos, L);
  const R = {
    x: L.x,
    z: L.z,
    v: Math.hypot(me.vel.x, me.vel.z),
    yaw: wrap(Math.atan2(-me.fwd.x, -me.fwd.z) - y0),
    rate: 0,
    pitch: Math.asin(me.fwd.y),
    bank: me.bank,
    y: 0,
    vy: Math.max(-2.2, me.vel.y) * 0.5,
    t: 0,
    gone: false,
  };
  air.free = false;
  air.peekX = air.peekY = 0;
  me.blob(false);
  air.mode = 'strip';
  air.loops?.wind?.set(0, 1.5);
  G.control = {
    update(dt) {
      R.t += dt;
      G.stickAt = G.time;
      const I = input,
        kx = (I.held('KeyD', 'ArrowRight') ? 1 : 0) - (I.held('KeyA', 'ArrowLeft') ? 1 : 0),
        b = G.easy || I.held('KeyS', 'ArrowDown', 'Space', 'ControlLeft', 'ControlRight', 'KeyZ'),
        left = Math.max(1, R.z + 405),
        need = (R.v * R.v) / (2 * left);
      R.braking = b && R.v > 0.5;
      R.v = Math.max(
        0,
        R.v -
          Math.max(
            0.5 + 0.0009 * R.v * R.v + (b ? 4.3 : 1.0) + (Math.abs(R.x) > 21.5 ? 1.2 : 0),
            need > 1.6 ? need : 0,
          ) *
            dt,
      );
      const want = kx ? R.yaw - kx * 0.5 : clamp(R.x * 0.014, -0.12, 0.12),
        lim = Math.abs(R.x) > 17 && Math.sign(-Math.sin(R.yaw)) === Math.sign(R.x);
      R.rate = damp(
        R.rate,
        clamp((lim ? clamp(R.x * 0.03, -0.4, 0.4) - R.yaw : want - R.yaw) * 1.3, -0.4, 0.4) * clamp(R.v / 12, 0, 1),
        4,
        dt,
      );
      R.yaw = clamp(R.yaw + R.rate * dt, -0.5, 0.5);
      R.x = clamp(R.x - Math.sin(R.yaw) * R.v * dt, -27, 27);
      R.z -= Math.cos(R.yaw) * R.v * dt;
      R.vy += (-190 * R.y - 11 * R.vy) * dt;
      R.y = clamp(R.y + R.vy * dt, -0.2, 0.12);
      R.bank = damp(R.bank, R.rate * R.v * 0.012, 3, dt);
      const tail = (me.tail = damp(me.tail ?? 0, 1 - ease(clamp((R.v - 8) / 13, 0, 1)), 1.8, dt));
      R.pitch = damp(R.pitch, b && R.v > 1 ? -0.028 : 0, 2, dt);
      L.set(R.x, WHEEL + R.y + settle(tail)[0] - 1.88, R.z);
      me.pos.copy(isle.group.localToWorld(L));
      E.set(R.pitch + tail * TAIL + Math.sin(R.t * 21) * R.v * 0.00012, y0 + R.yaw, -R.bank);
      me.q.setFromEuler(E);
      me.fwd.set(0, 0, -1).applyQuaternion(me.q);
      me.speed = R.v;
      me.alt = me.pos.y - SEA;
      me.bank = -R.bank;
      me.wr = damp(me.wr, 0, 4, dt);
      me.wp = damp(me.wp, 0, 4, dt);
      me.wy = damp(me.wy, 0, 4, dt);
      air.thr = damp(air.thr, 0.03, 2.2, dt);
      me.rpm = damp(me.rpm, 9.5, 1.2, dt);
      air.buffet = damp(air.buffet, 0.3 + R.v * (Math.abs(R.x) > 21.5 ? 0.08 : 0.042), 3, dt);
      if (R.v > 4 && Math.random() < dt * (R.braking ? 46 : 22)) wheels(1, 0.3);
      if (!R.gone) {
        ground(dt);
        cockpit(dt, false);
        hud(dt, R.v > 1);
      }
    },
  };
  return R;
}
// Sinan comes down right behind us and rolls up on our left.
function sinanLands(c, R) {
  const W = air.wing;
  isle.toLocal(W.pos, L);
  const S = {
      x: L.x,
      y: Math.max(0, L.y - H0),
      z: Math.max(L.z, R.z + 135),
      v: clamp(W.speed, 40, 50),
      t: 0,
      tilt: 0,
      down: false,
      done: false,
    },
    zt = Math.min(S.z - 95, 345);
  W.busy = true;
  W.setGear(1);
  W.flap = 1;
  W.o.visible = true;
  c.side((s) =>
    s
      .until((dt) => {
        S.t += dt;
        const X = clamp(R.x - 13, -19, 8),
          Z1 = R.z + 23,
          g = Math.max(0, S.z - zt),
          h = g * 0.08 * Math.min(1, g / 120);
        if (!S.down) {
          S.y = damp(S.y, h, 1.6, dt);
          if (g <= 0 && S.y < 0.25) {
            S.down = true;
            S.y = 0;
            audio.play('sfx/tires', { vol: 0.7, at: W.pos, ref: 22 });
            for (const x of [-1, 1])
              G.fx.emit('puff', W.o.localToWorld(V(x, 0.1, 0)), [0, 1, 0], {
                n: 5,
                size: 0.5,
                a: 0.5,
                color: [0.85, 0.82, 0.74],
              });
          }
        } else
          S.v = Math.max(S.z - Z1 > 0.4 ? 0.9 : 0, S.v - Math.min(7, (S.v * S.v) / (2 * Math.max(0.6, S.z - Z1))) * dt);
        S.z = Math.max(Z1, S.z - S.v * dt);
        S.x = damp(S.x, X, 0.7, dt);
        S.tilt = damp(
          S.tilt,
          S.down ? TAIL * (1 - ease(clamp((S.v - 6) / 13, 0, 1))) : g < 120 ? 0.06 : -0.03,
          1.8,
          dt,
        );
        L.set(S.x, H0 + S.y + (S.down ? settle(S.tilt / TAIL)[0] - 1.88 : 0), S.z);
        W.pos.copy(isle.group.localToWorld(L));
        E.set(S.tilt, isle.group.rotation.y, 0);
        W.q.setFromEuler(E);
        W.fwd.set(0, 0, -1).applyQuaternion(W.q);
        W.speed = S.v;
        const stop = S.down && S.z - Z1 < 0.5 && R.v === 0;
        W.rpm = damp(W.rpm, stop ? 0 : S.down ? 9.5 : 16, 1.4, dt);
        W.spin(dt);
        if (S.down && S.v > 5 && Math.random() < dt * 24)
          G.fx.emit('dust', W.o.localToWorld(V(rnd(1.4), 0.1, 1.5)), [0, 0.6, 0], {
            size: 1.5,
            a: 0.3,
            color: [0.86, 0.82, 0.72],
            spread: 0.8,
          });
        S.eng ??= audio.loop('sfx/engine_idle', { vol: 0, at: W.pos, ref: 14, rate: 1.1 });
        S.eng.move?.(W.pos);
        S.eng.set(clamp(W.rpm / 10, 0, 1) * 0.36, 0.2);
        if (stop && W.rpm < 0.6) {
          S.eng.stop(0.3);
          W.rpm = 0;
          W.spin(dt);
          S.done = true;
          return true;
        }
        return false;
      })
      .finally(() => S.eng?.stop(0.3)),
  );
  return S;
}

// Shift+0: straight to the evening on the beach, without flying there first.
async function skipToEvening(c, late) {
  const { me, wing } = air,
    { ship } = G,
    B = G.body;
  G.view.fx.fade.value = 1;
  G.control = { update() {} };
  isle.place(me.pos, 0, 2250);
  smokeColumn();
  shipGone();
  ship.sea.u.wake.value = 0;
  for (const plane of [...air.zeros, air.torp]) if (plane) (plane.o ?? plane).visible = false;
  for (const n of ['idle', 'run', 'wind']) {
    air.loops?.[n]?.stop(0.1);
    delete air.loops?.[n];
  }
  for (const plane of [me, wing]) {
    plane.rpm = 0;
    plane.setGear?.(1);
    plane.blob?.(false);
  }
  air.mode = 'strip';
  air.free = false;
  beltsOff();
  canopy(1);
  if (B) B.root.visible = false;
  ui.objective();
  ui.$('fly').className = '';
  chapters.mark(8, late ? 'raid' : 'evening');
  await evening(c, await G.who('sinan'), late);
  await credits(c, late);
}

const THICK = 0.02,
  ASIDE = 0.42, // the island lies this far to the left when the fog opens
  tone = new THREE.Color();
const thicken = (c, t) => {
  const h0 = Math.max(air.haze, 1e-4),
    m0 = Math.max(air.murk, 0);
  return c.tween(
    t,
    (k) => {
      air.murk = m0 + (1 - m0) * k;
      air.haze = h0 * (THICK / h0) ** k;
    },
    (k) => k,
  );
};
// The ship is out of sight for good, and with her the fires on her deck: they burn in the world, not on the ship, and would hang over the sea.
function shipGone() {
  const { ship } = G;
  ship.group.visible = false;
  ship.alone = true;
  G.fx.clear();
  G.carrier?.hide();
}
// Half a minute of flying through the fog, looking for a place to land. The storm falls behind, and a wedge of gulls crosses our way.
async function alone(c) {
  const { ship } = G,
    { me } = air;
  audio.score('soliloquy', { vol: 0.34, fadeIn: 5 });
  G.mood({ gloom: 0.45, rain: 0.1 }, 9, c);
  c.side(async (s) => {
    await s.wait(2.4);
    await G.say(s, 'fog_fly', { over: true });
    ui.objective(
      'Find a place to land',
      byKeys() ? 'Let go of the keys and she flies by herself' : 'Hold C to look around',
    );
  });
  const h0 = Math.max(air.haze, 1e-4),
    m0 = Math.max(air.murk, 0);
  await c.tween(
    7,
    (k) => {
      air.murk = m0 + (0.93 - m0) * k;
      air.haze = h0 * (0.0062 / h0) ** k;
    },
    (k) => k,
  );
  // nothing can be seen of the battle any more
  shipGone();
  c.side((s) => G.mood({ gloom: 0.12, rain: 0 }, 14, s));
  await c.wait(8);
  birds()?.start(me);
  audio.ambience({ gulls: 0.5 }, 1.5);
  await c.wait(1.6);
  c.side((s) => G.say(s, 'sin_birds', { over: true }));
  await c.wait(9.4);
  audio.ambience({}, 4);
}

export const island8 = {
  name: 'Dry land',
  async set() {
    if (!isle.ready) {
      const t = performance.now();
      while (!isle.ready && performance.now() - t < 20000) await new Promise((ok) => setTimeout(ok, 60));
    }
    await Promise.all(['sinan', ...Object.keys(isle.posts)].map((n) => G.who(n)));
    G.people.sinan.glow = null;
    if (G.jumped) {
      inAir(-420, 130);
      // she has already gone down when this scene begins
      shipGone();
      G.ship.sea.u.wake.value = 0;
      air.murk = 0.66;
      air.haze = 0.0026;
      const { me, wing } = air;
      wing.pos.copy(me.pos).add(V(18, 1, -13));
      wing.q.copy(me.q);
      wing.fwd.copy(me.fwd);
      wing.speed = me.speed;
      wing.setGear(0);
      wing.blob(false);
      wing.o.visible = true;
      wing.busy = false;
      wing.rpm = 24;
    }
    (G.cleaners ??= []).push(back);
  },
  async run(c) {
    const from = G.from;
    G.from = null;
    if (from === 'evening' || from === 'raid') return skipToEvening(c, from === 'raid');
    const { me, wing } = air,
      { ship } = G,
      sea = ship.sea,
      fx = G.view.fx,
      B = G.body;
    tries = 0;
    const cruise = {
      update(dt) {
        fly(dt);
        common(dt);
        isle.tick(dt);
        birds()?.update(dt);
      },
    };
    G.control = cruise;
    air.free = true;
    air.floor = 16;
    air.foes.length = 0;
    air.easy = false;
    air.lookAt = null;
    air.zoom = 0;
    air.drop = false;
    if (air.torp) air.torp.visible = false;
    for (const z of air.zeros) z.o.visible = false;
    ui.objective();
    air.wingOff = V(18, 1.2, -13);
    // ---- nobody else in the sky: the fog closes behind us, and the stick is ours ----
    if (from !== 'landing') await alone(c);
    // the thickest part of the fog hides how the sky is changed and the island is put into the sea
    await thicken(c, from === 'landing' ? 0.01 : 4);
    const yaw = Math.atan2(-me.fwd.x, -me.fwd.z) + ASIDE,
      low = EARLY.clone().applyAxisAngle(UP, yaw),
      s1 = NOON.clone().applyAxisAngle(UP, yaw);
    shipGone();
    sea.u.wake.value = 0;
    G.mood({ gloom: 0, rain: 0 });
    // The sun: low light first, then the full light of the day.
    const light = (k) => {
      sea.sunTo(L.copy(low).lerp(s1, ease(k)).normalize(), {
        col: tone.copy(WARM).lerp(DAY, k),
        power: 4.6 + 1.1 * k,
        sky: 0xc4dcf2,
        ground: 0x6d7a5c,
        amb: 0.5 + 0.4 * k,
      });
      if (!G.view.high) return;
      SKY.uSun.value.copy(L);
      SKY.uSunC.value.copy(tone).multiplyScalar(3.6);
    };
    light(0);
    sea.u.clr.value = 1;
    ship.envs.isl = sea.clearEnv(true);
    ship.scene.environment = ship.envs.isl;
    B?.mats.root.traverse((o) => {
      if (o.isMesh) o.material.envMap = ship.envs.isl;
    });
    air.clear = 1;
    // the finest place in the field of clouds: two towers with the sun between them
    // (on High the clouds stand still in the world, so the place lies where the fog will have opened)
    const there = me.pos.clone();
    if (G.view.high) there.addScaledVector(L.set(me.fwd.x, 0, me.fwd.z).normalize(), from === 'landing' ? 220 : 1500);
    arrange(there, yaw, 872, 5495);
    air.cloudAt = me.pos.clone();
    air.clouds.fresh();
    SKY.uSun.value.copy(s1);
    SKY.uSunC.value.copy(DAY).multiplyScalar(3.6);
    // a little to the left of where we are flying, so that the sun stands to the right in the window
    isle.place(me.pos, yaw, from === 'landing' ? 2150 : 3700);
    smokeColumn();
    // the men take their places while the fog still hides the airfield
    for (const [n, [x, z, r, clip]] of Object.entries(isle.posts)) {
      const p = await G.who(n),
        w = isle.toWorld(x, 0, z);
      p.put(w.x, SEA + H0, w.z, isle.group.rotation.y + r, clip);
      p.notice = false;
    }
    // and slowly it gets lighter: first a pale disc, then rays, then a whole sky
    audio.score('soliloquy', { vol: 0.62, fadeIn: from === 'landing' ? 3 : 7 });
    if (from !== 'landing') {
      await c.tween(
        13,
        (k) => {
          air.murk = 1 - 0.55 * k * k;
          air.haze = THICK * (0.0021 / THICK) ** k;
          air.cloudK = 0.6 * k;
          light(0.55 * k);
        },
        (k) => k,
      );
    } else air.cloudK = 0.6;
    audio.noise({ t: 2.6, f: 700, f2: 1600, vol: 0.12 });
    c.side(async (s) => {
      await s.wait(1.5);
      await G.say(s, 'sin_island', { over: true });
      await s.wait(0.5);
      await G.say(s, 'isl_tower', { over: true });
    });
    c.side((s) => s.tween(1.4, (k) => (fx.white.value = 0.16 * Math.sin(k * Math.PI))));
    const m0 = air.murk,
      h0 = air.haze;
    await c.tween(
      from === 'landing' ? 3.4 : 7,
      (k) => {
        air.murk = m0 + (-1 - m0) * k;
        air.haze = h0 * (0.00015 / h0) ** Math.min(1, k * 1.1);
        air.cloudK = 0.6 + 0.4 * k;
        light(0.55 + 0.45 * k);
      },
      (k) => k,
    );
    chapters.mark(8, 'landing');
    air.beacon = { o: { visible: true }, pos: isle.toWorld(0, H0 + 3, TD), label: 'RUNWAY' };
    ui.objective('Land on the airstrip', 'Keep your circle in the green one');
    // ---- as many tries as it takes ----
    let r = await approach(c, false);
    while (r.end !== 'down') {
      await onceMore(c, r.end);
      r = await approach(c, true);
    }
    air.beacon = null;
    ui.objective('Slow down', 'Hold S to brake, A and D to steer');
    const R = rollOut();
    audio.ambience({ sea: 0.35, gulls: 0.35 }, 5);
    air.shadowR = 26;
    const W = sinanLands(c, R);
    island8.last = { vs: r.vs, tries, z: R.z, v: R.v };
    c.side(async (s) => {
      await s.wait(1.3);
      await G.say(s, r.vs < 2.6 ? 'sin_soft' : 'sin_hard', { over: true });
    });
    await c.until(() => R.v < 14, 40);
    audio.score(null, { fadeOut: 6 });
    await c.until(() => R.v === 0, 60);
    ui.objective();
    await c.wait(0.5);
    // engine off: for the first time today it is quiet
    ui.ask('E', 'Cut the engine');
    G.keepAsk = true;
    await c.until(() => input.hit('KeyE', 'Mouse0', 'Space') || G.easy, 25);
    G.keepAsk = false;
    ui.ask();
    audio.play('sfx/switch', { vol: 0.8 });
    {
      const r0 = me.rpm;
      const old = G.control.update;
      let k1 = 0;
      G.control = {
        update(dt) {
          old(dt);
          k1 = Math.min(1, k1 + dt / 2.2);
          me.rpm = r0 * (1 - k1) ** 1.5;
          air.buffet = (1 - k1) * 0.9 + 0.9 * Math.exp(-((k1 - 0.9) ** 2) * 300);
        },
      };
      await c.until(() => k1 >= 1, 5);
    }
    for (const n of ['idle', 'run', 'wind']) {
      air.loops?.[n]?.stop(0.5);
      delete air.loops?.[n];
    }
    audio.ambience({ sea: 0.75, gulls: 0.6, wind_deck: 0.12 }, 2.5);
    await c.wait(0.9);
    audio.play('sfx/door_open', { vol: 0.45, rate: 1.4 });
    c.side((s) => s.tween(1.0, (k) => canopy(k)));
    audio.clear(1, 1.4);
    await c.wait(0.9);
    // ---- up onto the wing, one look at the smoke; the rest of this day belongs to the evening ----
    ui.ask('E', 'Climb out');
    G.keepAsk = true;
    await c.until(() => input.hit('KeyE', 'Mouse0', 'Space') || G.easy, 25);
    G.keepAsk = false;
    ui.ask();
    R.gone = true;
    ui.$('fly').className = '';
    const sin = await G.who('sinan'),
      cam = G.cam,
      yaw2 = isle.group.rotation.y + R.yaw;
    const inCockpit = (x, y, z) => me.o.localToWorld(V(x, y, z)),
      smoke = isle.toWorld(-190, 95, 2600),
      q0 = cam.quaternion.clone(),
      q1 = new THREE.Quaternion(),
      m = new THREE.Matrix4();
    const path = new THREE.CatmullRomCurve3([
      cam.position.clone(),
      inCockpit(-0.25, 1.2, -0.1),
      inCockpit(-1.35, 1.35, 0.55),
      inCockpit(-2.5, 0.95, 1.9),
    ]);
    if (B) B.root.visible = false;
    for (const [t, v] of [
      [0.3, 0.35],
      [1.1, 0.5],
      [1.9, 0.5],
    ])
      audio.play('sfx/step_metal', { vol: v, delay: t, rate: 0.9 });
    await c.tween(
      2.8,
      (k) => {
        ground(0.0001, false);
        path.getPoint(ease(k), cam.position);
        cam.position.y += Math.sin(k * Math.PI * 4) * 0.035;
        m.lookAt(cam.position, smoke, UP);
        q1.setFromRotationMatrix(m);
        E.set(-0.32 * Math.sin(k * Math.PI), yaw2 + 0.55 * ease(Math.min(1, k * 2)), 0);
        cam.quaternion
          .slerpQuaternions(q0, Q.setFromEuler(E), ease(Math.min(1, k * 2.2)))
          .slerp(q1, ease(clamp((k - 0.4) / 0.5, 0, 1)));
        cam.near = 0.06;
        cam.fov = damp(cam.fov, 60, 3, 0.016);
        cam.updateProjectionMatrix();
        fx.fade.value = ease(clamp((k - 0.62) / 0.36, 0, 1));
        if (k > 0.45 && !air.open) {
          air.open = true;
          beltsOff();
        }
      },
      (k) => k,
    );
    air.open = false;
    chapters.mark(8, 'evening');
    await evening(c, sin);
    await credits(c);
  },
};
// ---- the end card ----
export async function credits(c, late) {
  G.hideDot = true;
  G.over = true;
  if (late) {
    chapters.mark(8, 'raid');
    await raid(c);
    return end(c);
  }
  localStorage.removeItem('eor-scene');
  /* no pause menu and no 'leave the page?' any more */ ui.screen(
    'end',
    `<div class="roll hand"><p>P.S. Sinan, I know you are reading this.<br>Hello, dear. Write to your mother.</p></div>`,
  );
  await c.wait(4.6);
  ui.fade('end');
  await c.wait(1.0);
  ui.screen('end', `<div class="roll"><p>Every man aboard the <i>Resolute</i> came home.</p></div>`);
  await c.wait(3.6);
  ui.fade('end');
  await c.wait(1.0);
  chapters.mark(8, 'raid');
  await raid(c);
  return end(c);
}
async function end(c) {
  playTuned(0.9);
  ui.screen(
    'end',
    `<div class="roll"><h1>EYES ON RADAR</h1><p>To be continued.</p><p class="aside">(The cat is fine.)</p><small>Characters: Microsoft Rocketbox &nbsp;·&nbsp; Spitfire: barking_dogo &nbsp;·&nbsp; Wildcat: Kohl 3D &nbsp;·&nbsp; Zero: manilov.ap &nbsp;·&nbsp; Jeep: Ranger_08 &nbsp;·&nbsp; Torpedo: Matthew Spindler &nbsp;·&nbsp; Helmet: christopherwatts &nbsp;·&nbsp; Radar the cat: Abby Crawford &nbsp;·&nbsp; Gull: Dayvable &nbsp;·&nbsp; Mackerel: Ishxxn &nbsp;·&nbsp; Destroyer: everlastinggrey &nbsp;·&nbsp; Carrier: 42manako &nbsp;·&nbsp; Island: mozzarellaARC, jeandiz, mikegr1, vynatic, Poly Haven &nbsp;·&nbsp; Music: Matthew Pablo, Emma_MA &nbsp;·&nbsp; On the radio: Captain Glenn Miller's Army Air Forces band, 1943 &nbsp;·&nbsp; Voices: generated with ElevenLabs (elevenlabs.io)<br>Built with Three.js. The full list of sources and licences is in CREDITS.md and AUDIO_CREDITS.md.<br>Made for MISY2213 Web Design and Programming, December 2026.</small><small>Press Enter for your report</small></div>`,
  );
  await c.until(() => input.hit('Enter', 'NumpadEnter', 'Escape') || G.endNow, 90);
  if (!G.endNow) {
    ui.fade('end'); // the report lies underneath
    await fitness();
  }
  location.href = location.pathname + location.search;
}
