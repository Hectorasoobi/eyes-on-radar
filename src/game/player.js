// First-person walking: mouse look, sprint, jump, crouch, head movement and footsteps.
import * as THREE from 'three';
import { input } from './engine.js';
import { audio } from './audio.js';
import { EYE, walk, doorSill, onLadder, roomAt, ground, stand } from '../ship/nav.js';
const lerp = (a, b, k) => a + (b - a) * k,
  damp = (r, dt) => 1 - Math.exp(-r * dt);
let tilt = 0;
export function createPlayer(cam) {
  const p = {
    pos: new THREE.Vector3(0, 0, 0),
    yaw: 0,
    pitch: 0,
    roll: 0,
    free: false,
    look: true,
    speed: 1,
    vx: 0,
    vz: 0,
    air: 0,
    vy: 0,
    duck: 0,
    low: false,
    phase: 0,
    bob: 0,
    lean: 0,
    eye: EYE,
    shake: 0,
    kick: 0,
    list: 0,
    fov: 66,
    moving: 0,
    room: '',
    wet: 0,
    slow: 1,
    drift: 0,
    sway: 1,
    auto: null,
    onStep: null,
    steps: 0,
    t: 0,
    put(x, y, z, yaw = p.yaw, pitch = 0) {
      p.pos.set(x, y, z);
      p.yaw = yaw;
      p.pitch = pitch;
      p.vx = p.vz = p.vy = p.air = 0;
      p.eye = EYE;
      p.apply(0);
    },
    // Take the view over from a cut-scene camera without a jump.
    adopt(c) {
      const e = new THREE.Euler().setFromQuaternion(c.quaternion, 'YXZ');
      p.yaw = e.y;
      p.pitch = e.x;
      p.roll = e.z;
      p.pos.set(
        c.position.x,
        ground(c.position.x, c.position.z, c.position.y - EYE, 1.2) ?? c.position.y - EYE,
        c.position.z,
      );
      p.eye = c.position.y - p.pos.y;
    },
    turn(dx, dy) {
      p.yaw -= dx * 0.00215 * input.sens;
      p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch - dy * 0.00215 * input.sens));
    },
    update(dt) {
      p.t += dt;
      if (p.look) {
        p.turn(input.dx, input.dy);
        // whoever looks with the arrow keys has his head level again after a few steps
        tilt = input.held('ArrowUp', 'ArrowDown') ? 0 : tilt + dt;
        if (input.arrows && !p.auto && p.moving > 0.4 && tilt > 0.8) p.pitch += (-0.05 - p.pitch) * damp(1.5, dt);
      }
      let f = 0,
        s = 0,
        run = false;
      if (p.free) {
        if (p.auto) {
          const a = p.auto(dt) || {};
          f = a.f ?? 0;
          s = a.s ?? 0;
          run = !!a.run;
          if (a.jump) input.hits.add('Space');
          p.low = !!a.duck;
        } else {
          f = (input.held('KeyW') ? 1 : 0) - (input.held('KeyS') ? 1 : 0);
          s = (input.held('KeyD') ? 1 : 0) - (input.held('KeyA') ? 1 : 0);
          run = input.held('ShiftLeft', 'ShiftRight');
          p.low = input.held('KeyC'); /* not Ctrl: Ctrl + W closes the tab */
        }
      }
      const lad = onLadder(p.pos.x, p.pos.z, p.pos.y),
        n = Math.hypot(f, s) || 1;
      if (p.duck > 0.4) run = false;
      let v = (run ? 3.9 : 2.15) * p.speed * p.slow * (p.duck > 0.4 ? 0.55 : 1) * (lad ? 0.62 : 1);
      const sy = Math.sin(p.yaw),
        cy = Math.cos(p.yaw),
        tx = ((-sy * f + cy * s) / n) * v,
        tz = ((-cy * f - sy * s) / n) * v,
        k = damp(p.air ? 2 : 11, dt);
      p.vx = lerp(p.vx, tx, k);
      p.vz = lerp(p.vz, tz, k);
      const ox = p.pos.x,
        oz = p.pos.z,
        oy = p.pos.y;
      const tall = p.duck > 0.5 ? 1.1 : 1.55;
      walk(p.pos, p.vx * dt + p.drift * dt, p.vz * dt, tall);
      if (oy - p.pos.y > 0.35) p.kick = 0.5;
      const d = Math.hypot(p.pos.x - ox, p.pos.z - oz) / Math.max(dt, 1e-4);
      p.moving = lerp(p.moving, Math.min(1.6, d / 2.15), damp(9, dt));
      p.vx = Math.max(-5, Math.min(5, p.vx));
      if (p.free && !p.air && input.hit('Space') && p.duck < 0.3 && !lad) {
        p.vy = 2.9;
        p.air = 0.001;
        audio.noise({ t: 0.18, f: 500, vol: 0.06 });
      }
      if (p.air) {
        p.vy -= 8.6 * dt;
        p.air += p.vy * dt;
        if (p.air <= 0) {
          p.air = 0;
          p.vy = 0;
          p.kick = 1;
          audio.step(0.75, p.room === 'isl');
        }
      }
      p.duck = lerp(p.duck, p.low ? 1 : 0, damp(11, dt));
      p.eye = lerp(p.eye, EYE - p.duck * 0.62 - (p.stoop || 0) * 0.13, damp(12, dt));
      p.kick = lerp(p.kick, 0, damp(7, dt));
      p.roll = lerp(p.roll, 0, damp(6, dt));
      const was = p.phase;
      p.phase += dt * (p.moving > 0.08 ? (lad ? 6.2 : run ? 9.6 : 6.6) * Math.min(1.1, 0.45 + p.moving * 0.55) : 0);
      if (Math.floor(was / Math.PI) !== Math.floor(p.phase / Math.PI) && !p.air && p.moving > 0.1) {
        p.steps++;
        const r = p.room;
        audio.step((run ? 0.62 : 0.36) * (lad ? 1.3 : 1) * (p.duck > 0.4 ? 0.5 : 1), r === 'isl', lad ? 1.18 : 1);
        if (p.wet > 0) audio.noise({ t: 0.25, f: 900, f2: 400, vol: 0.12 * p.wet });
        p.onStep?.();
      }
      p.bob = lerp(p.bob, p.air ? 0 : p.moving, damp(8, dt));
      p.lean = lerp(p.lean, -s * 0.012 * p.moving, damp(6, dt));
      p.shake = Math.max(0, p.shake - dt * 0.9);
      p.room = roomAt(p.pos);
      p.apply(dt);
    },
    y: null,
    apply(dt) {
      const h = p.pos.y + doorSill(p.pos);
      p.y = p.y === null || dt === 0 || Math.abs(h - p.y) > 1.6 ? h : lerp(p.y, h, damp(13, dt));
      const b = p.bob,
        t = p.t,
        sh = p.shake * p.shake,
        n = (f, o) => Math.sin(t * f + o) * Math.sin(t * f * 0.63 + o * 2.1);
      const x = Math.sin(p.phase) * 0.018 * b,
        y = -Math.abs(Math.cos(p.phase)) * 0.034 * b + 0.017 * b;
      cam.position.set(
        p.pos.x + Math.cos(p.yaw) * x + n(47, 1) * sh * 0.06,
        p.y + p.eye + p.air + y - p.kick * 0.09 + n(53, 2) * sh * 0.06,
        p.pos.z - Math.sin(p.yaw) * x + n(41, 3) * sh * 0.05,
      );
      cam.rotation.set(
        p.pitch + n(39, 4) * sh * 0.05 + Math.sin(t * 0.43) * 0.0035 * p.sway - p.kick * 0.03,
        p.yaw + n(35, 5) * sh * 0.05,
        p.roll +
          p.lean +
          Math.sin(p.phase) * 0.0035 * b +
          Math.sin(t * 0.37 + 1) * 0.006 * p.sway +
          p.list * Math.cos(p.yaw) +
          n(44, 6) * sh * 0.06,
        'YXZ',
      );
      if (Math.abs(cam.fov - p.fov) > 0.02) {
        cam.fov = lerp(cam.fov, p.fov, dt ? damp(6, dt) : 1);
        cam.updateProjectionMatrix();
      }
    },
  };
  return p;
}
export { stand };
