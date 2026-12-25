// How the player's Spitfire flies: lift, drag, thrust and weight act on her all the time, and a patient instructor keeps a hand on the stick.
// Shift / Ctrl (or the wheel): throttle. S / W: nose up / down. A / D: bank left / right. Q / E: rudder. Hold C: look around while she flies on by herself.
// The mouse moves a ring; the instructor brings the nose there. As soon as a key is used, the hands on the stick decide.
import * as THREE from 'three';
import { G } from './game.js';
import { air, V, clamp, damp, aimDir, pointAim } from './air.js';
import { SEA } from '../ship/outside.js';
import { lost, TOUGH } from './failed.js';
const w = V(0, 0, 0),
  l = V(0, 0, 0),
  r = V(0, 0, 0),
  u = V(0, 0, 0),
  d = V(0, 0, 0),
  a = V(0, 0, 0),
  lift = V(0, 0, 0),
  qi = new THREE.Quaternion(),
  wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)),
  rnd = (x) => (Math.random() - 0.5) * 2 * x;
const g = 9.81,
  K = (0.6125 * 22.5) / 2950,
  SLOPE = 4.9; // half the air density times wing area over mass; lift per radian
const most = (flap) => 1.42 + 0.6 * flap; // the most lift the wing can give, as a coefficient
export const stallSpeed = (flap = air.flap ?? 0) => Math.sqrt(g / (K * most(flap)));
export const trim = (v, flap = air.flap ?? 0) => clamp((g / (K * v * v) - 0.27 - 0.4 * flap) / SLOPE, -0.08, 0.2); // how far above her path the nose has to point
export const launch = (speed, dir = air.me.fwd) => {
  const { me } = air;
  me.speed = speed;
  me.vel = dir.clone().setLength(speed);
};
export function throttle(dt, rate = 0.55) {
  const I = G.input;
  air.thr = clamp(
    air.thr +
      ((I.held('ShiftLeft', 'ShiftRight') ? 1 : 0) - (I.held('ControlLeft', 'ControlRight', 'KeyZ') ? 1 : 0)) *
        dt *
        rate -
      (I.wheel || 0) * 0.06,
    0,
    1,
  );
}
let hold = 0,
  was = false;
export function fly(dt) {
  G.stickAt = G.time;
  const { me } = air,
    I = G.input,
    can = air.free !== false,
    s = 0.00135 * I.sens;
  if (!me.vel || Math.abs(me.vel.length() - me.speed) > 1) launch(me.speed);
  const vel = me.vel;
  // ---- hands ----
  let kx = 0,
    ky = 0,
    kr = 0;
  air.look = can && I.held('KeyC');
  if (can) {
    throttle(dt);
    const arrow = (a, b) => (I.held(a) ? 1 : 0) - (I.held(b) ? 1 : 0),
      ax = arrow('ArrowRight', 'ArrowLeft'),
      ay = arrow('ArrowDown', 'ArrowUp');
    ky = arrow('KeyS', 'KeyW');
    kx = arrow('KeyD', 'KeyA');
    if (air.look) {
      // with C held the arrows turn the head, not the aeroplane
      air.peekX = clamp((air.peekX ?? 0) - ax * 2.1 * dt, -2.35, 2.35);
      air.peekY = clamp((air.peekY ?? 0) - ay * 1.4 * dt, -0.9, 1.0);
    } else {
      ky = clamp(ky + ay, -1, 1);
      kx = clamp(kx + ax, -1, 1);
    }
    kr = (I.held('KeyE') ? 1 : 0) - (I.held('KeyQ') ? 1 : 0);
    if (air.stickIn) [kx, ky, kr] = air.stickIn; /* the film and the tests */
    if (air.out) kx = ky = kr = 0; /* he has passed out: see gforce.js */
  }
  if (air.look) {
    air.peekX = clamp((air.peekX ?? 0) - I.dx * 0.0023 * I.sens, -2.35, 2.35);
    air.peekY = clamp((air.peekY ?? 0) - I.dy * 0.0023 * I.sens, -0.9, 1.0);
  } else if (can) {
    air.yaw -= I.dx * s;
    air.pitch = clamp(air.pitch - I.dy * s, -1.25, 1.25);
  }
  // ---- where she is and how the air meets her ----
  me.fwd.set(0, 0, -1).applyQuaternion(me.q);
  r.set(1, 0, 0).applyQuaternion(me.q);
  u.set(0, 1, 0).applyQuaternion(me.q);
  const v = Math.max(8, vel.length()),
    aoa = Math.atan2(-vel.dot(u), vel.dot(me.fwd)),
    slip = Math.atan2(vel.dot(r), vel.dot(me.fwd)),
    bank = (me.bank = Math.atan2(-r.y, u.y)),
    nose = Math.asin(clamp(me.fwd.y, -1, 1)),
    climb = Math.asin(clamp(vel.y / v, -1, 1)),
    T = g / v;
  me.alt = me.pos.y - SEA;
  const H = air.height ? air.height(me.pos) : me.alt,
    floor = air.floor ?? 16,
    top = air.top ?? 420,
    flap = air.flap ?? 0;
  const CL0 = 0.27 + 0.4 * flap,
    CLM = most(flap),
    Q = K * v * v,
    edge = (CLM - CL0) / SLOPE,
    aMax = Math.min(edge * 0.98, (((air.maxG ?? 6.6) * g) / Q - CL0) / SLOPE),
    aMin = Math.max(
      -0.17,
      (((I.held('KeyW', 'ArrowUp') ? -1.3 : 0.12) * g) / Q - CL0) / SLOPE,
    ); /* nobody pushes himself out of the seat without a reason */
  // ---- the instructor ----
  let cr, cp, cy;
  // Whoever keeps pushing down right above the water means it: the instructor lets go.
  const down = I.held('KeyW', 'ArrowUp') ? dt / 1.15 : I.dy > 0.5 ? I.dy * 0.0035 : -2 * dt;
  air.insist = air.again && !G.easy && H < floor + 70 ? clamp((air.insist ?? 0) + down, 0, 1.3) : 0;
  const own = clamp(air.insist * 2 - 1, 0, 1);
  if (own > 0 && vel.y < -4) G.ui.toast('PULL UP!  Let go of W and press S', 0.4);
  const hand = kx || ky || kr;
  if (hand) {
    if (!was || ky) hold = clamp(climb, -0.25, 0.25);
    const B = clamp(bank, -1.25, 1.25),
      h = clamp((hold - climb) * 1.7, -0.4, 0.4); /* he keeps the climb she had */
    cr = kx ? (kx * (ky > 0 ? 1.32 : 1.14) - bank) * 3.4 : ky ? (Math.abs(bank) < 0.35 ? -bank * 1.6 : 0) : -bank * 1.4;
    cp = ky ? ky * 1.25 : T * Math.tan(B) * Math.sin(B) + h * Math.cos(bank);
    /* a bank becomes a level turn by itself, pulling makes it tighter */ cy =
      T * Math.sin(B) * (ky ? 0.5 : 1) - h * Math.sin(bank) * (ky ? 0 : 1) + kr * 0.4;
    pointAim(w.copy(me.fwd));
  } else {
    const low = clamp((floor + 24 - H) / 34, 0, 1);
    if (low > 0) air.pitch = Math.max(air.pitch, -0.12 + low * 0.32 - 1.2 * own);
    if (me.alt > top) air.pitch = Math.min(air.pitch, clamp((top + 120 - me.alt) / 200, -0.3, 0.6));
    aimDir(w);
    {
      const o = Math.acos(clamp(w.dot(me.fwd), -1, 1)),
        lim = 0.62;
      if (o > lim) {
        w.lerp(me.fwd, 1 - lim / o).normalize();
        pointAim(w);
      }
    }
    const he = wrap(air.yaw - Math.atan2(-me.fwd.x, -me.fwd.z)) * Math.cos(nose);
    l.copy(w).applyQuaternion(qi.copy(me.q).invert());
    const ye = Math.atan2(l.x, -l.z),
      pe = Math.atan2(l.y, Math.hypot(l.x, l.z));
    cr = (clamp(-he * 2.7, -1.3, 1.3) - bank) * 3.4;
    cp = pe * 3.6;
    cy = clamp(ye * 1.7, -0.36, 0.36);
  }
  was = !!hand;
  // close to the water he pulls up in time, and levels the wings to do it
  if (H < floor + 60 && vel.y < -1) {
    const t = (H - floor * 0.6) / -vel.y;
    if (t < 2.3) {
      const k = clamp(1.25 - t / 1.9, 0, 1) * (1 - own);
      cr += (-bank * 3.4 - cr) * k;
      if (Math.abs(bank) < 1.2) cp += (Math.max(cp, 1.0) - cp) * k;
    }
  }
  if (hand && me.alt > top && vel.y > 0) cp = Math.min(cp, 0.1);
  if (air.guard) {
    cr += (-bank * 3.4 - cr) * air.guard;
    cp = Math.max(cp, 1.1 * air.guard);
    air.pitch = Math.max(air.pitch, nose);
  } // something solid is in the way: over it
  // ---- the wing: how much lift there is, and where it lets go ----
  const st = clamp((aoa - edge) / 0.2, 0, 1),
    CL = Math.max(-0.9, aoa > edge ? CLM * (1 - 0.42 * st) : CL0 + SLOPE * aoa),
    path = (Q * CL - g * u.y) / v;
  cp = clamp(cp, path + (aMin - aoa) * 6, path + (aMax - aoa) * 6);
  me.stall = damp(
    me.stall ?? 0,
    clamp((aoa / edge - 0.9) / 0.1, 0, 1) * clamp((1.32 * stallSpeed(flap) - v) / 5, 0, 1),
    6,
    dt,
  );
  if (me.stall > 0.4) cr += Math.sin(G.time * 1.7) * 0.5 * me.stall;
  const A = clamp(v / 62, 0.3, 1);
  me.wr = damp(me.wr, clamp(cr, -2.4 * A, 2.4 * A), 1 + 6 * A, dt);
  me.wp = damp(me.wp, clamp(cp, -0.9, 1.35), 1 + 7 * A, dt);
  me.wy = damp(me.wy, clamp(cy + slip * 1.5, -0.7, 0.7), 5, dt);
  me.o.rotateZ(-me.wr * dt);
  me.o.rotateX(me.wp * dt);
  me.o.rotateY(-me.wy * dt);
  me.q.normalize();
  me.fwd.set(0, 0, -1).applyQuaternion(me.q);
  // ---- forces ----
  const near = clamp(0.35 + H / 14, 0.35, 1),
    CD =
      0.03 +
      0.02 * (me.gearK ?? 0) +
      0.06 * flap +
      (air.torp?.visible ? 0.006 : 0) +
      0.054 * near * CL * CL +
      1.2 * slip * slip +
      0.25 * st,
    push = Math.min(5.4, 190 / v) * air.thr ** 1.25 - 1.6 * clamp(1 - air.thr / 0.18, 0, 1);
  d.copy(vel).divideScalar(v);
  lift.copy(u).addScaledVector(d, -u.dot(d)).normalize();
  a.copy(lift)
    .multiplyScalar(Q * CL)
    .addScaledVector(d, -Q * CD)
    .addScaledVector(r, -Q * 2.4 * Math.sin(slip))
    .addScaledVector(me.fwd, push);
  a.y -= g;
  vel.addScaledVector(a, dt);
  me.pos.addScaledVector(vel, dt);
  if (!air.height && me.alt < 2.7 && own > 0.2) lost('dive');
  if (air.wound) {
    air.wound = Math.max(0, air.wound - 0.45 * dt);
    const k = air.wound / (air.tough ?? TOUGH);
    if (k > 1) lost('shot');
    else if (k > 0.45 && Math.random() < dt * 34 * k)
      G.fx.emit(
        'black',
        me.root.localToWorld(l.set(rnd(0.5), 0.55, -2.4)),
        [vel.x * 0.55, vel.y * 0.55 + 1, vel.z * 0.55],
        {
          size: 0.5,
          life: 0.4,
          a: 0.3 * k,
          jitter: 0.2,
          color: [0.1, 0.09, 0.08],
        },
      );
  }
  if (!air.height && me.alt < 2.7) {
    me.pos.y = SEA + 2.7;
    vel.y = Math.max(vel.y, 1.5);
    G.shake(0.5);
    for (let i = 0; i < 4; i++)
      G.fx.emit('spray', V(me.pos.x + rnd(3), SEA + 0.4, me.pos.z + rnd(3)), [vel.x * 0.5, 7, vel.z * 0.5], {
        size: 2,
        life: 0.7,
        a: 0.7,
        color: [0.86, 0.91, 0.93],
      });
  }
  me.speed = vel.length();
  // ---- what he feels ----
  const n = (me.n = (Q * CL) / g);
  air.load = damp(air.load, clamp((n - 1) * 0.22, -0.5, 1.3), 4, dt);
  me.rpm = damp(me.rpm, 9 + air.thr * 17, 3, dt);
  air.buffet = damp(
    air.buffet,
    0.32 +
      Math.abs(n - 1) * 0.17 +
      (air.firing ? 1.5 : 0) +
      clamp((30 - H) / 60, 0, 0.5) +
      me.stall * 2.6 +
      flap * 0.35 +
      Math.max(0, v - 118) * 0.03,
    6,
    dt,
  );
  me.spin(dt);
  if (n > 3.3 && Math.random() < dt * 60)
    for (const x of [-5.45, 5.45])
      G.fx.emit('puff', me.root.localToWorld(l.set(x, 0.1, -0.1)), [vel.x * 0.1, 0, vel.z * 0.1], {
        size: 0.24,
        a: 0.2,
        life: 0.4,
        color: [0.92, 0.94, 0.96],
        jitter: 0.03,
      });
}
