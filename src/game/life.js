// The ship goes about her day. Below: a second cook, steam and the real eggs in the galley, a card game in the cabin next door, the ship's cat.
// On the flight deck: a jeep on its rounds, a patrol that comes home overhead, a signal lamp with something to say, gulls, the ensign, smoke from the funnel.
import { find } from './finds.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './game.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { crewUniforms, lightAt } from '../ship/crew.js';
import { blocks } from '../ship/nav.js';
import { kit } from '../ship/fleet.js';
import { SEA } from '../ship/outside.js';
import { EDGE, deck, instanced } from './deck.js';
import { guests } from './guests.js';
import { buildJeep, under } from './jeep.js';
import { woolTexture } from './cloth.js';
import { canvas, picture, parts, box, halo } from './sets.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  C = (h) => new THREE.Color(h),
  { Y } = G,
  F = Y.F,
  TAU = Math.PI * 2,
  clamp = THREE.MathUtils.clamp,
  rnd = (a = 1) => (Math.random() - 0.5) * 2 * a,
  pick = (l) => l[Math.floor(Math.random() * l.length)],
  FACE = '"Barlow Condensed", Arial',
  TYPE = '"Special Elite", monospace',
  M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  ONE = V(1, 1, 1),
  P = V(0, 0, 0),
  HALF = new THREE.Matrix4().makeRotationY(Math.PI),
  v = V(0, 0, 0);
const life = { ready: false, pets: 0 };
G.life = life;

// ---- the ensign on the gaff ----
function ensign() {
  const map = picture(
      canvas(494, 260, (c, w, h) => {
        for (let i = 0; i < 13; i++) {
          c.fillStyle = i % 2 ? '#e6e0d2' : '#9e2630';
          c.fillRect(0, i * 20, w, 20);
        }
        c.fillStyle = '#22305a';
        c.fillRect(0, 0, 198, 140);
        c.fillStyle = '#ece7da';
        // forty-eight stars in 1942
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < 8; x++) {
            c.beginPath();
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * TAU - Math.PI / 2,
                r = k % 2 ? 3.2 : 8;
              c.lineTo(15 + x * 24 + Math.cos(a) * r, 13 + y * 23 + Math.sin(a) * r);
            }
            c.fill();
          }
        // wind and soot have been at it for months
        for (let i = 0; i < 500; i++) {
          c.fillStyle = `rgba(40,34,30,${Math.random() * 0.05})`;
          c.fillRect(Math.random() * w, 0, 2, h);
        }
      }),
    ),
    g = new THREE.PlaneGeometry(2.9, 1.52, 20, 6).rotateY(-Math.PI / 2).translate(0, 0, 1.45),
    m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        map,
        side: 2,
        roughness: 0.85,
        envMap: G.ship.sea.env,
        envMapIntensity: 0.8,
      }),
    ),
    home = g.attributes.position.array.slice(),
    A = g.attributes.position;
  m.castShadow = true;
  m.position.set(-0.5, 16.15, -4.1);
  const K = kit();
  K.rod([-0.5, 14.9, -6.35], [-0.5, 17.15, -4.0], 0.035, C(0x48565e), 8);
  K.rod([-0.5, 17.1, -4.06], [-0.5, 12.9, -5.6], 0.007, C(0x2a2420), 4);
  const gaff = new THREE.Mesh(K.done()[0], deck.paint);
  G.ship.sea.deck.add(m, gaff);
  life.flag = (t) => {
    for (let i = 0; i < A.count; i++) {
      const y = home[i * 3 + 1],
        s = home[i * 3 + 2],
        a = 0.05 + 0.09 * s;
      A.setXYZ(
        i,
        a * Math.sin(s * 3.1 - t * 8.2 + y * 0.8) + a * 0.45 * Math.sin(s * 6.3 - t * 13 - y * 2.1),
        y - 0.035 * s * s + 0.04 * s * Math.sin(t * 2.3 + s),
        s * (0.96 + 0.02 * Math.sin(t * 5 + y)),
      );
    }
    A.needsUpdate = true;
    g.computeVertexNormals();
  };
}

// ---- gulls ----
// White feathers that beat: the wings move in the shader, each bird in its own time.
export function feathers(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMap: G.ship.sea.env });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = life.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
float ph=float(gl_InstanceID)*2.4,w=abs(position.x),beat=smoothstep(-.35,.5,sin(uT*.55+ph)),f=sin(uT*10.5+ph*3.);
transformed.y+=w*(.16+f*.62*beat)+max(w-.36,0.)*(sin(uT*10.5+ph*3.-1.)*.75*beat-.3);`,
    );
  };
  m.customProgramCacheKey = () => 'gull';
  return m;
}
function gulls(n, { geometry, map }) {
  const o = new THREE.InstancedMesh(geometry, feathers(map), n),
    birds = Array.from({ length: n }, (_, i) => ({
      r: 13 + Math.random() * 24,
      y: 5 + Math.random() * 13,
      a: Math.random() * TAU,
      w: (0.16 + Math.random() * 0.12) * (i % 3 ? 1 : -1),
      c: [-9 + rnd(9), 8 + rnd(20)],
      p: Math.random() * 9,
    }));
  o.frustumCulled = false;
  G.ship.sea.deck.add(o);
  life.birds = (t, dt, on) => {
    o.visible = on;
    if (on)
      birds.forEach((b, i) => {
        b.a += b.w * dt * (1 + 0.3 * Math.sin(t * 0.4 + b.p));
        const s = Math.sign(b.w),
          r = b.r * (1 + 0.16 * Math.sin(t * 0.21 + b.p));
        M4.compose(
          P.set(
            b.c[0] + Math.cos(b.a) * r,
            F + b.y + 1.6 * Math.sin(t * 0.5 + b.p * 2),
            b.c[1] + Math.sin(b.a) * r * 1.35,
          ),
          Q.setFromEuler(E.set(0.08 * Math.sin(t + b.p), -b.a - (s > 0 ? Math.PI : 0), s * 0.42)),
          ONE,
        );
        o.setMatrixAt(i, M4);
      });
    o.instanceMatrix.needsUpdate = true;
  };
}

// ---- a patrol on its way home ----
async function patrol() {
  const list = [
      [0, 0, 0],
      [15, -2.5, 17],
      [-14, 1.5, 19],
    ].map((off) => ({ off })),
    start = 760;
  await instanced('wildcat.lo', list);
  let t = -1,
    wait = 5,
    side = 1;
  const show = (on) => list[0].set.forEach((m) => (m.visible = on));
  show(false);
  life.fly = (dt, on) => {
    if (t < 0) {
      if (on && (wait -= dt) < 0) {
        t = 0;
        side = -side;
        show(true);
        list.said = false;
      }
      return;
    }
    t += dt;
    const z = start - t * 82;
    if (z < 200 && !list.said) {
      list.said = true;
      if (on) audio.play('sfx/enemy_flyby', { vol: 0.8, at: V(-20, F + 48, 0), ref: 46, rate: 0.84 });
    }
    list.forEach((p, i) => {
      const sway = Math.sin(G.time * 0.7 + i * 2);
      M4.compose(
        P.set(-24 + side * 13 + p.off[0] + sway * 0.8 - side * z * 0.045, F + 44 + p.off[1] + sway * 0.6, z + p.off[2]),
        Q.setFromEuler(E.set(0.02 * sway, -side * 0.045, side * 0.1 + 0.05 * sway)),
        ONE,
      ).multiply(HALF);
      for (const m of p.set) {
        m.setMatrixAt(i, M4);
        m.instanceMatrix.needsUpdate = true;
      }
    });
    if (z < -900) {
      t = -1;
      wait = 24 + Math.random() * 14;
      show(false);
    }
  };
}

// ---- the jeep that tows things about, and Cal at the wheel ----
const BASE = 1.018, // from the middle of the jeep to an axle
  TOW = 1.42, // from the hitch to the axle of the trailer
  SEAT = V(-0.283, 0.262, 0.625);
async function mule() {
  const g = new THREE.Group(),
    { jeep: T, trailer: cart, lamps, shade, turn } = await buildJeep();
  g.add(T, cart);
  G.ship.sea.deck.add(g);
  turn(0);
  const path = new THREE.CatmullRomCurve3(
      [
        [-10.2, 6],
        [-10.2, -10],
        [-10.4, -30],
        [-11.3, -37.4],
        [-13.2, -39.6],
        [-15, -37.4],
        [-15.8, -30],
        [-15.8, -10],
        [-15.6, 6],
        [-14.8, 11.6],
        [-12.9, 13.6],
        [-11, 11.6],
      ].map(([x, z]) => V(x, F, z)),
      true,
    ),
    L = path.getLength(),
    axle = V(0, 0, 0),
    hitch = V(0, 0, 0),
    dir = V(0, 0, 0),
    ahead2 = V(0, 0, 0),
    man = await G.who('cal');
  let s = L * 0.62,
    speed = 0,
    steer = 0,
    honk = 0,
    sound = null,
    seated = false,
    loose = null; // the runaway of the storm
  const wheel = (x) => () => T.localToWorld(V(-0.283 + x, 1.115, 0.07)),
    wall = (id, p, d, long, wide) => {
      const x = Math.abs(d.x) * long + Math.abs(d.z) * wide,
        z = Math.abs(d.z) * long + Math.abs(d.x) * wide;
      blocks.set(id, [p.x - x, p.x + x, p.z - z, p.z + z, F, F + 1.6]);
    },
    quiet = (t) => {
      sound?.stop(t);
      sound = null;
      blocks.delete('mule');
      blocks.delete('cart');
      if (!seated) return;
      seated = false;
      man.letGo();
      man.look(null);
      man.away();
    };
  life.drive = (dt, on) => {
    if (deck.mode === 'escape') return runaway(dt);
    loose = null;
    g.visible = deck.mode === 'morning';
    lamps.visible = false;
    shade.visible = true;
    cart.visible = true;
    // nobody drives when the alarm has gone
    if (!g.visible || !on) return quiet(0.6);
    if (!seated) {
      seated = true;
      path.getPointAt((s / L) % 1, axle);
      path.getTangentAt((s / L) % 1, dir);
      axle.addScaledVector(dir, -0.8 - TOW);
      man.put(0, F, 0, 0, 'sit');
      man.inRoom = 'isl';
      man.notice = false;
      man.legs = { hip: 0.26, knee: 0.55 }; // a jeep has a low floor
      man.hold('L', wheel(-0.165), { dir: V(0, 0.2, -1), palm: V(0, -1, 0), curl: 1.1 });
      man.hold('R', wheel(0.165), { dir: V(0, 0.2, -1), palm: V(0, -1, 0), curl: 1.1 });
    }
    // the hind axle runs along the line, the front wheels show the way
    const me = G.player.pos,
      k = (s / L) % 1;
    path.getPointAt(k, P);
    path.getTangentAt(k, dir);
    path.getTangentAt((k + 0.7 / L) % 1, ahead2);
    const dx = me.x - P.x,
      dz = me.z - P.z,
      ahead = dx * dir.x + dz * dir.z,
      away = Math.hypot(dx, dz),
      stop =
        Math.abs(me.y - F) < 1.5 && ahead > 0 && ahead < 6 && away < 6.2 && Math.abs(dx * dir.z - dz * dir.x) < 1.5;
    speed += clamp((stop ? 0 : 2.9) - speed, -5 * dt, 1.1 * dt);
    if (speed < 0) speed = 0;
    s += speed * dt;
    if (stop && (honk -= dt) < 0) {
      honk = 4.5;
      for (const d of [0, 230])
        setTimeout(() => audio.tone({ f: 392, f2: 380, t: 0.15, type: 'square', vol: 0.1, at: P.clone() }), d);
    }
    const yaw = Math.atan2(-dir.x, -dir.z),
      bend = Math.asin(clamp(ahead2.x * dir.z - ahead2.z * dir.x, -1, 1)),
      shake = 0.006 * Math.sin(G.time * 41) * (0.4 + speed * 0.3);
    steer += (clamp(Math.atan((bend / 0.7) * 2 * BASE), -0.62, 0.62) - steer) * Math.min(1, dt * 5);
    T.position.set(P.x + dir.x * BASE, F + 0.004 + shake * 0.3, P.z + dir.z * BASE);
    T.rotation.set(0, yaw, shake * 0.4);
    T.updateWorldMatrix(true, false);
    wall('mule', T.position, dir, 1.72, 0.82);
    hitch.copy(P).addScaledVector(dir, -0.8);
    dir.copy(hitch).sub(axle).setY(0).normalize();
    axle.copy(hitch).addScaledVector(dir, -TOW);
    cart.position.set(hitch.x, F + 0.004, hitch.z);
    cart.rotation.y = Math.atan2(-dir.x, -dir.z);
    wall('cart', axle, dir, 0.85, 0.7);
    turn(speed * dt, steer);
    T.localToWorld(v.copy(SEAT));
    man.position.copy(v);
    man.root.rotation.y = yaw + Math.PI;
    if (away < 8) {
      man.look('cam');
      man.smile = 0.7;
    } else man.look(null);
    if (G.ship.sea.deck.visible && away < 40) {
      sound ??= audio.loop('sfx/engine_idle', { vol: 0.5, rate: 1.5, at: P.clone(), ref: 3.2 });
      sound.move(P);
      sound.rate(1.3 + speed * 0.14);
    } else if (sound) {
      sound.stop(1);
      sound = null;
    }
  };
  // In the storm the jeep stands across the deck with its lights on and nobody in it. When everything begins to slide,
  // the brake gives way: backwards over the planks, the horn stuck, and over the edge.
  const horn = (f, f2, t, at) => {
    for (const k of [1, 1.26])
      audio.tone({ f: f * k, f2: f2 * k, t, type: 'sawtooth', vol: 0.05, at, ref: 9, attack: 0.02 });
  };
  function runaway(dt) {
    if (!loose) {
      quiet(0.1);
      loose = { x: -7.4, y: 0, z: 5.6, v: 0, yaw: -Math.PI / 2 + 0.1, pitch: 0, fall: 0, wait: 1.5, gone: false };
      blocks.set('mule', [-9.2, -5.6, 4.7, 6.5, F, F + 1.6]);
      cart.visible = false;
    }
    const o = loose;
    g.visible = lamps.visible = !o.gone;
    shade.visible = !o.fall;
    if (o.gone) return;
    if (deck.loose && (o.wait -= dt) < 0) {
      if (!o.v) {
        blocks.delete('mule');
        horn(392, 392, 3.4, V(-15, F + 1, o.z));
        audio.play('sfx/hull_creak', { vol: 0.6, rate: 1.9, at: V(o.x, F, o.z), ref: 8, dur: 1.4 });
      }
      o.v += dt * (1.3 + G.ship.list * 6) * (o.fall ? 0.2 : 1);
      o.x -= o.v * dt;
      o.z += 0.12 * o.v * dt;
      turn(-o.v * dt, 0.2 * Math.sin(G.time * 2.2));
      if (o.x < EDGE - 0.4 && !o.fall) {
        o.fall = 0.01;
        horn(392, 210, 1.5, V(EDGE - 2, F - 4, o.z));
      }
      if (o.fall) {
        o.fall += dt;
        o.y -= o.fall * 9 * dt;
        o.pitch = Math.min(1.35, o.pitch + dt * (0.8 + o.fall));
        if (F + o.y < SEA) {
          o.gone = true;
          const at = V(o.x, SEA + 0.3, o.z);
          for (let i = 0; i < 9; i++)
            G.fx.emit('spray', at, [rnd(3), 6 + Math.random() * 7, rnd(3)], {
              n: 2,
              size: 2,
              life: 1.2,
              a: 0.8,
              color: [0.85, 0.9, 0.92],
              jitter: 1.4,
            });
          audio.play('sfx/splash', { vol: 0.7, rate: 1.15, at, ref: 20 });
        }
      }
    }
    T.position.set(o.x, F + 0.004 + o.y, o.z);
    T.rotation.set(o.pitch, o.yaw, 0);
  }
  life.halt = () => quiet(0.3);
}

// ---- the signal lamp on the bridge wing talks to the destroyer, and the destroyer answers. In real Morse code. ----
const MORSE = Object.fromEntries(
  'A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--..'
    .split(' ')
    .map((s) => [s[0], s.slice(1)]),
);
const units = (text) =>
  [...text].flatMap((ch) =>
    ch === ' ' ? [0, 0, 0, 0] : [...[...MORSE[ch]].flatMap((s) => (s === '.' ? [1, 0] : [1, 1, 1, 0])), 0, 0],
  );
async function signal(hi) {
  const LAMP = V(-6.15, 1.24, -13.55),
    D = V(-0.81, 0, -0.59),
    side = V(0.59, 0, -0.81),
    ours = halo(1.5, 1.5, 0xfff0cc),
    beam = halo(0.34, 0.34, 0xfff6e0),
    theirs = halo(13, 13, 0xffeec4),
    talk = [units('WHO IS WATCHING THE RADAR'), units('WE THOUGHT YOU WERE')],
    man = hi ? await G.who('lou') : null;
  ours.position.copy(LAMP).addScaledVector(D, 0.24);
  beam.position.copy(ours.position);
  theirs.position.set(-222, SEA + 21, -168);
  for (const m of [ours, beam, theirs]) {
    m.material.fog = false;
    G.ship.sea.deck.add(m);
  }
  let t = 0,
    who = 0,
    there = false;
  life.lamp = (dt, on) => {
    for (const m of [ours, beam, theirs]) m.visible = on;
    if (!on) {
      there = false;
      return;
    }
    if (man && !there) {
      there = true;
      const q = LAMP.clone().addScaledVector(D, -0.56);
      man.put(q.x, Y.C, q.z, Math.atan2(D.x, D.z), 'idle2');
      man.inRoom = 'isl';
      man.notice = false;
      for (const [s, k] of [
        ['R', 0.24],
        ['L', -0.24],
      ])
        man.hold(
          s,
          () =>
            v
              .copy(LAMP)
              .addScaledVector(side, k)
              .addScaledVector(D, -0.05)
              .setY(1.24 + (k > 0 ? 0.03 * life.key : 0)),
          { dir: D.clone().setY(0.25).normalize(), palm: side.clone().multiplyScalar(-Math.sign(k)), curl: 0.8 },
        );
    }
    t += dt / 0.15;
    const l = talk[who],
      i = Math.floor(t);
    if (i > l.length + 9) {
      t = 0;
      who = 1 - who;
    }
    const lit = l[i] ? 1 : 0;
    life.key = who ? 0 : lit;
    ours.material.opacity += ((who ? 0 : lit * 0.75) - ours.material.opacity) * Math.min(1, dt * 30);
    beam.material.opacity = who ? 0 : lit;
    theirs.material.opacity += ((who ? lit : 0) - theirs.material.opacity) * Math.min(1, dt * 30);
    for (const m of [ours, beam, theirs]) m.quaternion.copy(G.cam.quaternion);
  };
}

// ---- Radar, the ship's cat ----
const BUNK = [-3.02, Y.A + 0.611, 4.93],
  CAT = 0; // which way her face points
async function cat() {
  const { geometry, map } = (await guests()).cat,
    g = new THREE.Group(),
    u = crewUniforms(),
    body = new THREE.Group();
  // the scan stands on a slope: turned so that all of her touches the blanket, and a few millimetres into it
  parts(u)(body, [geometry.clone().rotateX(-0.07).translate(0, -0.03, 0)], { map, roughness: 1 });
  body.rotation.y = CAT;
  g.add(body);
  let up = 0;
  return {
    g,
    u,
    pet() {
      up = 2.6;
      let n = 0;
      const purr = setInterval(() => {
        audio.noise({ t: 0.03, f: 150 + 40 * Math.sin(n * 0.22), q: 1.4, vol: 0.22, attack: 0.008 });
        if (++n > 62) clearInterval(purr);
      }, 42);
    },
    // she breathes; under a hand she stretches a little and the purring shakes her
    tick(dt, t) {
      up = Math.max(0, up - dt);
      const k = Math.min(1, up * 2),
        b = Math.sin(t * 1.55),
        purr = k * 0.004 * Math.sin(t * 150);
      body.scale.set(1 + 0.007 * b + 0.02 * k, 1 + 0.034 * b + 0.03 * k + purr, 1 + 0.007 * b + purr);
    },
  };
}

// ---- a board over the door of the command center, a poster beside the coffee ----
function signs() {
  const plate = (w, h, d, x, y, z, ry, room, draw, px = 640) => {
    const g = new THREE.Group(),
      u = crewUniforms(),
      add = parts(u),
      paper = canvas(px, Math.round((px * h) / w), draw),
      map = picture(paper);
    if (d > 0.004) add(g, [box(0, 0, d / 2, w + 0.03, h + 0.03, d)], { color: 0x2b2018, roughness: 0.7 });
    add(g, [new THREE.PlaneGeometry(w, h).translate(0, 0, d + 0.002)], { map, roughness: 0.85 });
    g.position.set(x, y, z);
    g.rotation.y = ry;
    G.ship.world.add(g);
    return { g, u, room, map, paper, at: V(x, y - 1.1, z) };
  };
  const days = (n) => (c, w, h) => {
    c.fillStyle = '#1f3b30';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      c.fillStyle = `rgba(230,230,215,${Math.random() * 0.03})`;
      c.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 120, 2);
    }
    c.strokeStyle = '#d9d2ba';
    c.lineWidth = 5;
    c.strokeRect(12, 12, w - 24, h - 24);
    c.fillStyle = '#e8e1c9';
    c.textAlign = 'left';
    c.font = `600 58px ${FACE}`;
    c.fillText('DAYS WITHOUT', 38, h * 0.46);
    c.fillText('A TORPEDO', 38, h * 0.8);
    c.fillStyle = '#0f1412';
    c.fillRect(w - 232, 34, 196, h - 68);
    c.fillStyle = n ? '#f2ead0' : '#ff8a5c';
    c.textAlign = 'center';
    c.font = `700 ${Math.round(h * 0.66)}px ${FACE}`;
    c.fillText(String(n), w - 134, h * 0.73);
  };
  const board = plate(1.02, 0.29, 0.02, 0, 2.29, -5.118, Math.PI, 'command', days(214)),
    wanted = plate(0.42, 0.58, 0.002, -1.62, Y.A + 1.55, 18.383, Math.PI, 'mess', (c, w, h) => {
      c.fillStyle = '#d9c79c';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        c.fillStyle = `rgba(92,62,26,${Math.random() * 0.05})`;
        c.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 30, 3);
      }
      c.fillStyle = '#2b1a0e';
      c.textAlign = 'center';
      c.font = `700 150px ${FACE}`;
      c.fillText('WANTED', w / 2, 158);
      c.lineWidth = 6;
      c.strokeStyle = '#2b1a0e';
      c.strokeRect(90, 200, w - 180, 370);
      c.fillStyle = '#c9b487';
      c.fillRect(94, 204, w - 188, 362);
      // the suspect: a mug, seen from the front
      c.strokeStyle = '#3a2413';
      c.lineWidth = 26;
      c.beginPath();
      c.arc(415, 385, 58, -1.4, 1.4);
      c.stroke();
      c.fillStyle = '#efe6cf';
      c.beginPath();
      c.roundRect(212, 278, 210, 230, 18);
      c.fill();
      c.lineWidth = 6;
      c.stroke();
      c.fillStyle = '#2b2a3a';
      c.font = `700 50px ${FACE}`;
      c.fillText('CAPTAIN', 317, 392);
      c.font = `600 28px ${FACE}`;
      c.fillText('HANDS OFF', 317, 432);
      c.fillStyle = '#2b1a0e';
      c.font = `700 62px ${FACE}`;
      c.fillText("THE CAPTAIN'S MUG", w / 2, 650);
      c.font = `30px ${TYPE}`;
      c.fillText('Last seen: full.', w / 2, 708);
      c.fillText('Reward: one real egg.', w / 2, 752);
      c.fillText('(Do not ask the cook.)', w / 2, 812);
    });
  life.signs = [board, wanted];
  // the hit resets the count, and one screw does not survive it
  life.count = (n) => {
    if (board.n === n) return;
    board.n = n;
    days(n)(board.paper.getContext('2d'), board.paper.width, board.paper.height);
    board.map.needsUpdate = true;
    board.g.rotation.z = n ? 0 : -0.13;
    board.g.position.y = n ? 2.29 : 2.25;
  };
}

// The galley and the cabin next door: people take their places for the morning walk.
export const HANDS = (hi) => (hi ? ['bob', 'red', 'vic'] : ['bob', 'red']);
export function takePlaces(p) {
  const range = [-5.25, 21.17],
    table = [-4.35, 21.05];
  if (p.bob) {
    p.bob.put(range[0], Y.A, range[1], 0, 'work');
    p.bob.inRoom = 'galley';
    p.bob.notice = false;
    let there = true;
    const beat = () => {
      if (p.bob.hidden || G.scene > 2) return;
      if (G.ship.seen?.has('galley')) {
        there = !there;
        const at = there ? range : table;
        p.bob.go([at], { speed: 1.1, clip: 'walk', end: there ? 'work' : 'workmid', face: there ? 0 : Math.PI });
      }
      setTimeout(beat, 9000 + Math.random() * 6000);
    };
    setTimeout(beat, 4000);
  }
  if (p.red) p.red.put(-3.3, Y.A, 7.1, Math.PI, 'tablelook').inRoom = 'berth';
  if (p.vic) p.vic.put(-2.86, Y.A, 5.7, 0, 'table2').inRoom = 'berth';
}
// A blanket from the ship, folded: three soft layers, none exactly on the other, with a hollow where the cat lies.
function folded(w, d, T = 0.0155) {
  const P = [],
    U = [],
    I = [],
    N = 112,
    A = w / 2,
    B = d / 2,
    R = 0.03,
    side = [2 * (A - R), 2 * (B - R)],
    turn = (Math.PI * R) / 2,
    round = 2 * (side[0] + side[1]) + 4 * turn;
  // a walk round the edge: the place and the direction outwards
  const edge = (s) => {
    for (let k = 0; k < 4; k++) {
      const L = side[k % 2],
        a = (k * Math.PI) / 2,
        out = [Math.sin(a), Math.cos(a)],
        on = [Math.cos(a), -Math.sin(a)],
        deep = k % 2 ? A : B;
      if (s < L) return [out[0] * deep + on[0] * (s - L / 2), out[1] * deep + on[1] * (s - L / 2), ...out];
      s -= L;
      if (s < turn) {
        const b = a + s / R,
          n = [Math.sin(b), Math.cos(b)],
          c = [out[0] * (deep - R) + on[0] * (L / 2), out[1] * (deep - R) + on[1] * (L / 2)];
        return [c[0] + n[0] * R, c[1] + n[1] * R, ...n];
      }
      s -= turn;
    }
    return edge(0);
  };
  const rings = [0, 0.25, 0.45, 0.62, 0.78, 0.9].map((k) => [k, 0, 1]);
  for (const a of [90, 62, 34, 6, -28, -62, -90]) {
    const r = (a * Math.PI) / 180;
    rings.push([1, (T / 2) * (1 - Math.cos(r)), Math.sin(r)]);
  }
  for (let l = 0; l < 3; l++) {
    const from = P.length / 3,
      a = 1.7 + l * 2.3,
      tw = [0.012, -0.022, 0.03][l];
    for (const [k, i, h] of rings)
      for (let j = 0; j < N; j++) {
        const f = (j / N) * TAU,
          [x, z, nx, nz] = edge((j / N) * round),
          wave = 0.0045 * Math.sin(3 * f + a) + 0.003 * Math.sin(7 * f + 2 * a) - 0.0035 * (l === 1),
          px = (x + nx * (wave - i)) * k,
          pz = (z + nz * (wave - i)) * k,
          hollow = 0.0065 * Math.exp(-((px / 0.19) ** 2 + (pz / 0.17) ** 2)),
          y = 0.0085 - T * (l + 0.5) + (h * T) / 2 - hollow + 0.0028 * Math.sin(5 * f + a) * k ** 6;
        P.push(px + pz * tw, y, pz - px * tw);
        U.push(0.5 + (0.985 * px) / w, 1 - 0.42 * (0.5 - (0.985 * pz) / d));
      }
    for (let r = 0; r < rings.length - 1; r++)
      for (let j = 0; j < N; j++) {
        const p = from + r * N + j,
          q = from + r * N + ((j + 1) % N);
        I.push(p, p + N, q, q, p + N, q + N);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
// In the evening he sleeps on a folded blanket in the sand. at = null: back to his bunk.
let blanket = null;
const UP = V(0, 1, 0);
export function bringCat(at, turn = 0, slope = UP) {
  if (!life.cat) return;
  const { g, u } = life.cat;
  life.beach = !!at;
  if (at) {
    if (!blanket) {
      blanket = new THREE.Group();
      parts(u)(blanket, [folded(0.68, 0.58).translate(0, 0, 0.02)], { map: woolTexture(), roughness: 1 });
      const shade = under(0.98, 0.88, 0.02);
      shade.position.y = -0.041;
      blanket.add(shade);
      g.add(blanket);
    }
    g.position.copy(at).addScaledVector(slope, 0.034);
    g.quaternion.setFromUnitVectors(UP, slope).multiply(Q.setFromAxisAngle(UP, turn + Math.PI - 0.5));
  } else {
    g.position.set(...BUNK);
    g.rotation.set(0, 0.55, 0);
  }
  if (blanket) blanket.visible = !!at;
}
const EGGS = V(-3.78, Y.A + 0.95, 20.3),
  dir = V(0, 0, 0);
export function homeLife(c) {
  const at = life.cat.g.position.clone().setY(life.cat.g.position.y + 0.08),
    p = G.people,
    { player } = G,
    inside = () => player.pos.x < -1.15 && player.pos.z < 8.5 && player.pos.y < Y.A + 1;
  G.use('cat', {
    at,
    reach: 2.1,
    cone: 0.32,
    label: "Pet Radar, the ship's cat",
    when: () => !G.control && inside(),
    on() {
      life.cat.pet();
      life.pets++;
      ui.note(
        life.pets === 1
          ? 'Radar. Sees everything. When he is awake.'
          : pick([
              'Radar is on watch. Do not wake him.',
              'Radar has detected a hand. Friendly.',
              'Somebody on this ship is asleep on the job.',
              'Purring, bearing zero four zero.',
            ]),
      );
    },
  });
  c.side(async (s) => {
    await G.who('red');
    await s.until(() => G.scene === 2 && (inside() || (player.pos.x < -0.35 && Math.abs(player.pos.z - 6.2) < 0.7)));
    p.red.look('cam');
    p.red.smile = 0.7;
    if (
      (await G.say(s, 'berth_hi', { by: 'red', far: 4, when: () => inside() || player.pos.x < 0 })) !== false &&
      p.vic
    ) {
      p.vic.look('cam');
      await s.wait(0.25);
      await G.say(s, 'berth_vic', { by: 'vic', far: 4 });
      await s.wait(2);
      p.vic.look(null);
    }
    p.red.look(null);
  });
  // whoever looks at the eggs for too long
  c.side(async (s) => {
    let t = 0;
    await s.until((dt) => {
      const d = v.copy(EGGS).sub(G.cam.position),
        far = d.length();
      G.cam.getWorldDirection(dir);
      const on = G.ship.room === 'mess' && player.pos.z > 14.6 && !G.control && !G.speaking && d.dot(dir) / far > 0.988;
      t = on ? t + dt : 0;
      return t > 0.7;
    });
    p.george?.look('cam');
    find('eggs');
    await G.say(s, 'galley_eggs', { by: 'george', far: 6 });
  });
}

export async function buildLife() {
  const hi = G.quality === 'high';
  life.time = { value: 0 };
  ensign();
  gulls(hi ? 11 : 6, (await guests()).gull);
  signs();
  life.cat = await cat();
  bringCat(null);
  G.ship.world.add(life.cat.g);
  await patrol();
  await mule();
  await signal(hi);
  life.ready = true;
}
const KETTLES = [
  [-5.72, 1.3, 21.98],
  [-5.26, 1.18, 21.98],
  [-4.38, 1.34, 21.98],
];
let steam = 0,
  soot = 0;
export function lifeTick(dt) {
  if (!life.ready) return;
  const { ship } = G,
    seen = ship.seen,
    t = G.time,
    flying = !!ship.flight,
    calm = deck.mode === 'morning' && G.scene <= 3 && !flying,
    outside = ship.sea.deck.visible && !flying;
  life.time.value = t;
  if (outside) life.flag(t);
  life.birds(t, dt, calm && outside && G.scene === 2);
  life.fly(dt, calm && outside && G.scene === 2);
  life.drive(dt, calm);
  life.lamp(dt, calm);
  if (calm && outside && (soot -= dt) < 0) {
    soot = 0.24;
    G.fx.emit('smoke', v.set(0.6, 11.9, -1.9), [0.5, 1.3, 5.2], {
      size: 1.7,
      life: 1.5,
      a: 0.3,
      spread: 0.5,
      jitter: 0.5,
      color: [0.3, 0.28, 0.3],
    });
  }
  if (seen?.has('galley') && G.scene <= 2 && (steam -= dt) < 0) {
    steam = 0.13;
    G.fx.emit('steam', v.set(...pick(KETTLES)).setY(Y.A + 1.32), [0.05, 0.5, -0.12], {
      size: 0.6,
      life: 1.9,
      a: 0.15,
      spread: 0.12,
      jitter: 0.09,
      color: [0.86, 0.84, 0.8],
    });
  }
  const c = life.cat;
  c.g.visible = !!life.beach || !seen || seen.has('berth');
  if (c.g.visible) {
    c.tick(dt, t);
    lightAt(c.u, v.copy(c.g.position).setY(c.g.position.y - 0.6), life.beach ? 'isl' : 'berth', ship);
  }
  life.count(G.scene > 4 || (G.scene === 4 && G.state.hit) ? 0 : 214);
  for (const s of life.signs) {
    s.g.visible = !flying && (!seen || seen.has(s.room));
    if (s.g.visible) lightAt(s.u, s.at, s.room, ship);
  }
}
export const lifeReset = () => {
  life.halt?.();
};
