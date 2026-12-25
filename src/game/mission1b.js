// Mission 1, part two: the command center, the torpedoes, and the way out of a sinking ship.
import { blowPapers, dropPapers, layPapers } from './papers.js';
import * as THREE from 'three';
import { G } from './game.js';
import { boom as blast } from './boom.js';
import { near } from './mission1.js';
import { createChart } from './chart.js';
import { createFx, lamp } from './fx.js';
import { roomAt, blocks } from '../ship/nav.js';
import { crewMaterial, crewUniforms } from '../ship/crew.js';
import { SEA } from '../ship/outside.js';
import { giveMug } from './morning.js';
import { deck } from './deck.js';
import { thunder } from './storm.js';
import { makeTorpedoes } from './torpedoes.js';
import { buildPhone, phoneCall, phoneFalls, phoneFree, phoneReset, phoneRings, phoneTick } from './phone.js';
import { buildClearView, gust } from './storm.js';
import { fishIn, thiefClear } from './thief.js';
const { ui, audio, input, Y } = G,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  room = () => roomAt(G.player.pos),
  DEG = Math.PI / 180;
let fx, chart, water, torpedoes;
const LIST = { hit: 5 * DEG, run: 8 * DEG, side: 11 * DEG, deck: 9 * DEG };
export async function buildAction() {
  // everything the second half needs
  const { ship } = G;
  fx = G.fx = createFx(ship.world);
  chart = createChart(ship.world);
  chart.light();
  await Promise.all(['emre', 'tom', 'jack', 'henry', 'leo', 'ollie'].map(G.who));
  water = makeWater(ship);
  torpedoes = await makeTorpedoes(ship);
  buildClearView();
  layPapers();
  buildPhone();
}
// The captain's chair turns. He sits in it with his back to the door until somebody comes in.
const CHAIR = { x: -3.75, z: -11.5, front: Math.PI - 0.12, up: 0.315, yaw: 0, spin: 0 },
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function sitAt(yaw) {
  const E = G.people.emre;
  CHAIR.yaw = yaw;
  G.ship.items.chair.rotation.y = yaw - CHAIR.front;
  if (!CHAIR.taken) return;
  E.position.set(CHAIR.x + Math.sin(yaw) * 0.06, CHAIR.up, CHAIR.z + Math.cos(yaw) * 0.06);
  E.root.rotation.y = yaw;
  E.turn = null;
}
async function swivel(c, yaw, time) {
  const a = CHAIR.yaw,
    d = wrap(yaw() - a);
  if (Math.abs(d) > 0.5) audio.play('sfx/chair_turn', { vol: 0.5, at: V(CHAIR.x, 0.8, CHAIR.z), ref: 2.5 });
  await c.tween(time, (k) => sitAt(a + d * k));
}
// He gets up: the chair faces the room by now, so there is space in front of him.
async function captainStands(c) {
  const E = G.people.emre;
  if (!CHAIR.taken) return;
  const y = CHAIR.yaw,
    [x0, z0] = [E.position.x, E.position.z];
  CHAIR.taken = false;
  E.rise('idle', 1.1);
  await c.tween(1.0, (k) =>
    E.position.set(x0 + Math.sin(y) * 0.2 * k, CHAIR.up * (1 - k * k), z0 + Math.cos(y) * 0.2 * k),
  );
  E.position.y = 0;
  await c.until(() => !E.rising, 3);
}
// The captain talks in the dark twice. A face nobody can see says nothing, so he gets a little light of his own.
const DUSK = V(1.05, 0.97, 0.84), // the storm outside, before the main switch
  EMBERS = V(0.95, 0.6, 0.46); // the burning radar, after the hit
// From a stool: he turns away from the table on it, then he stands up into free space.
async function rise(c, p, yaw, then = 'idle') {
  const a = p.root.rotation.y,
    d = wrap(yaw - a);
  p.turn = null;
  p.letGo();
  await c.tween(0.4, (k) => (p.root.rotation.y = a + d * k));
  p.rise(then);
  await c.until(() => !p.rising, 3);
}
export async function commandCast() {
  await Promise.all(['emre', 'tom', 'jack', 'henry', 'leo', 'ollie'].map(G.who));
  const p = G.people;
  p.emre.put(CHAIR.x, CHAIR.up, CHAIR.z, CHAIR.front, 'sit');
  CHAIR.taken = true;
  sitAt(CHAIR.front);
  p.leo.put(2.24, 0, -10.3, Math.PI / 2, 'table');
  p.ollie.put(-4.62, 0, -10.05, -Math.PI / 2 - 0.25, 'look');
  p.leo.notice = p.ollie.notice = false;
  for (const k of ['emre', 'tom', 'jack', 'henry', 'leo', 'ollie']) Object.assign(p[k], { brow: 0, smile: 0 });
  p.emre.glow = null;
  layPapers();
  G.ship.fleet.form('fight');
  p.henry.put(-0.35, 0, -8.36, -2.9, 'work');
  p.jack.put(-0.55, 0, -10.95, Math.PI, 'idle2');
  p.tom.put(2.13, 0, -8.76, 0.98, 'sit');
  p.tom.notice = p.jack.notice = false;
}
function makeWater(ship) {
  const u = crewUniforms(),
    n = ship.sea.seaMat.uniforms.n.value.clone();
  n.wrapS = n.wrapT = THREE.RepeatWrapping;
  n.repeat.set(1.4, 14);
  n.needsUpdate = true;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 25, 1, 1).rotateX(-Math.PI / 2),
    crewMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x14302f,
        roughness: 0.07,
        metalness: 0.1,
        normalMap: n,
        normalScale: new THREE.Vector2(0.55, 0.55),
        transparent: true,
        opacity: 0.88,
        envMap: ship.envs.pass,
        envMapIntensity: 2.2,
      }),
      u,
    ),
  );
  m.visible = false;
  m.renderOrder = 4;
  ship.world.add(m);
  u.uAmb.value.set(0.05, 0.6, 0.6);
  const w = {
    m,
    front: -9,
    slope: Math.tan(5.5 * DEG),
    depth: (x, z) => Math.max(0, (w.front - z) * w.slope - (x - 2.2) * Math.tan(ship.list)),
    update(dt) {
      n.offset.y = (n.offset.y - dt * 0.35) % 1;
      n.offset.x = Math.sin(G.time * 0.7) * 0.05;
      const mid = 8;
      m.position.set(2.2, Y.B + (w.front - mid) * w.slope, mid);
      m.rotation.set(Math.atan(w.slope), 0, -ship.list);
    },
  };
  return w;
}
// ---- shared effects ----
export const smoke = (k) => {
  const { fog } = G.ship.scene;
  fog.density = Math.max(0.0001, k);
  fog.color.setHex(0x1a1614); // a flight leaves the bright colour of its sky behind
};
G.shake = (k) => {
  G.player.shake = Math.min(1.6, Math.max(G.player.shake, k));
};
// Something explodes elsewhere in the ship.
export const boom = (k = 0.7, far = true) => {
  blast(null, { kind: 'steel', size: 0.8 + k, vol: k * (far ? 0.85 : 1.1), wall: far ? 0.62 : 0.15 });
  G.shake(k);
  const p = G.cam.position;
  if (room() !== 'isl' && room() !== 'side')
    for (let i = 0; i < 4; i++)
      fx.emit('dust', V(p.x + (Math.random() - 0.5) * 2, p.y + 0.6, p.z + (Math.random() - 0.5) * 3), [0, -0.3, 0], {
        n: 3,
        size: 0.5,
        a: 0.4,
        color: [0.5, 0.46, 0.4],
        jitter: 0.3,
      });
  const s = G.ship,
    was = s.flicker;
  s.flicker = 1;
  setTimeout(() => (s.flicker = was), 700);
};
/* explosions and loudspeaker calls end when the wheels leave the deck */ const aboard = () =>
  G.scene === 5 || (G.scene === 6 && G.air.mode === 'deck');
const listTo = (c, a, t) => {
  const from = G.ship.list;
  return c.tween(t, (k) => {
    const x = from + (a - from) * k;
    G.ship.setList(x);
    G.player.list = -x * 0.75;
  });
};
const alarm = () => {
  G.ship.alarmOn = true;
  G.klaxon ??= audio.loop('sfx/klaxon', {
    vol: 0.375,
    to: 'amb',
    seamless: false,
  }); /* steps back while someone speaks */
};
const alarmVol = (v) => G.klaxon?.set(v * 1.25);
const cleaner = () => {
  (G.cleaners ??= []).push(() => {
    G.klaxon?.stop(0.2);
    G.klaxon = null;
    blocks.delete('duct');
    blocks.delete('beam');
    blocks.delete('flooded');
    water.m.visible = false;
    torpedoes.hide();
    chart.reset();
    smoke(0);
    for (const l of G.held ?? []) l.stop(0.3);
    G.held = [];
    G.ship.knife.rotation.x = 0;
    CHAIR.taken = false;
    G.ship.items.chair.rotation.y = 0;
    phoneReset();
  });
  G.held ??= [];
  G.ticks.add(phoneTick);
};
// Up in the air nothing of the ship is heard any more: no alarm, no steam, no waves against the hull.
export const leaveShip = () => {
  G.klaxon?.stop(5);
  G.klaxon = null;
  for (const l of G.held ?? []) l.stop(2);
  G.held = [];
  audio.ambience({}, 4);
};
const hold = (l) => {
  (G.held ??= []).push(l);
  return l;
};

// ---- S3 ----
const knife = (k) => {
  G.ship.knife.rotation.x = -1.2 * (1 - k);
};
export const command3 = {
  name: 'Command center',
  async set() {
    const { ship, player } = G;
    if (G.jumped) await commandCast();
    cleaner();
    ship.doors.command.set(1, true);
    knife(0);
    ship.ppi.material.uniforms.on.value = 0;
    ship.ppi.material.uniforms.heat.value = 0;
    ship.ppi.material.uniforms.n.value = 0;
    ship.flicker = 0.7;
    G.state.dip = !G.jumped;
    if (G.jumped) {
      giveMug();
      ship.lampK = 0.4;
      player.put(0.1, 0, -5.9, 0.1);
      player.free = true;
    }
  },
  async run(c) {
    const { player, ship } = G,
      P = G.people,
      pp = ship.ppi.material.uniforms;
    ui.objective();
    // somebody has come in: the captain's chair turns round, and he is in it
    const toYou = () => Math.atan2(player.pos.x - CHAIR.x, player.pos.z - CHAIR.z);
    if (CHAIR.taken) {
      await c.wait(0.5);
      c.side(async (s) => {
        await swivel(s, toYou, 1.5);
        P.emre.look('cam');
        // and from then on it follows the visitor
        await s.until((dt) => {
          if (!CHAIR.taken) return true;
          const e = wrap(toYou() - CHAIR.yaw);
          CHAIR.spin +=
            (Math.max(-1.1, Math.min(1.1, e * 1.6)) * (Math.abs(e) > 0.12) - CHAIR.spin) * Math.min(1, dt * 3);
          sitAt(CHAIR.yaw + CHAIR.spin * dt);
          return false;
        }, 600);
      });
      await c.wait(1.1);
    }
    /* the fog swallows the sun: within a few seconds it is dark and pouring */ c.side(async (s) => {
      await s.wait(1.6);
      G.mood('storm', 6.5, s);
      await s.wait(3.4);
      thunder(0.8);
    });
    /* the power sags just as you walk in */ if (G.state.dip)
      c.side(async (s) => {
        audio.play('sfx/switch', { vol: 0.35, rate: 0.7, at: V(-2.55, 1.4, -5.2) });
        audio.tone({ f: 120, f2: 41, t: 1.5, vol: 0.13, type: 'sawtooth', attack: 0.05 });
        for (const [k, t] of [
          [0.5, 0.07],
          [0.95, 0.11],
          [0.25, 0.06],
          [0.85, 0.14],
          [0.12, 0.17],
          [0.7, 0.09],
          [0.3, 0.12],
        ]) {
          ship.lampK = k;
          await s.wait(t);
        }
        await s.tween(0.7, (k) => (ship.lampK = 0.3 + 0.1 * k));
      });
    P.emre.glow = DUSK;
    if (G.mug.held) await coffee(c);
    c.side((s) => G.say(s, 'cmd_fog', { by: 'emre' }));
    if (!CHAIR.taken) P.emre.play('talk');
    await c.wait(3.2);
    ui.objective('Throw the main switch', 'On the back wall, left of the door');
    await G.used(c, 'switch', { at: V(-2.55, 1.46, -5.3), reach: 2.0, label: 'Throw the main switch' });
    c.side((s) => G.reach(s, V(-2.55, 1.42, -5.55), { pull: V(-2.55, 1.56, -5.3), curl: 1.1, time: 1.1 }));
    await c.wait(0.42);
    await c.tween(0.26, knife, (k) => k * k);
    audio.play('sfx/switch', { vol: 1, at: V(-2.55, 1.4, -5.2) });
    fx.sparks(V(-2.6, 1.42, -5.24), [0, 0.6, -0.8], 34);
    lamp(0, V(-2.55, 1.5, -5.6), 1.2, [0.7, 0.85, 1]);
    c.side((s) => s.tween(0.3, (k) => lamp(0, V(-2.55, 1.5, -5.6), 1.2 * (1 - k), [0.7, 0.85, 1])));
    G.state.power = true;
    ship.lampK = 0;
    await c.wait(0.45);
    audio.play('sfx/power_up', { vol: 0.75 });
    for (const [k, t] of [
      [0.7, 0.08],
      [0.1, 0.12],
      [0.9, 0.06],
      [0.3, 0.2],
    ]) {
      ship.lampK = k;
      await c.wait(t);
    }
    ship.flicker = 0;
    ship.lampK = 1;
    P.emre.glow = null;
    audio.ambience({ ship_hum: 0.3, radar_room: 0.45 });
    pp.on.value = 1;
    c.side((s) => s.tween(2.6, (k) => (pp.heat.value = k)));
    G.ticks.add(() => {
      if (G.scene < 5 && pp.on.value && room() === 'command')
        lamp(2, V(2.42, 1.3, -8.1), pp.heat.value * (1.7 + 0.2 * Math.sin(G.time * 2.1)), [0.3, 1, 0.45]);
      else if (G.scene < 5) lamp(2, V(0, -99, 0), 0);
    });
    const T = P.tom;
    c.side(async (s) => {
      await s.wait(0.6);
      s.side((q) => G.say(q, 'cmd_radar', { by: 'emre' }));
      await captainStands(s);
      P.emre.once('point', 'idle');
      P.emre.turn = 1.2;
      await s.wait(2.4);
      P.emre.look('cam');
      P.emre.go(
        [
          [-2.95, -9.9],
          [-2.62, -8.2],
        ],
        { speed: 1.1, clip: 'stroll', face: 1.6, end: 'idle' },
      );
    });
    await c.wait(1.8);
    ui.objective('Check the radar', 'In the radar room, on the starboard side');
    // Tom keeps his place beside the screen and looks up when you come in
    c.side(async (s) => {
      await s.until(() => player.pos.x > 0.7 && player.pos.z > -7.6, 14);
      T.look('cam');
      await s.wait(2.6);
      T.look(R.getWorldPosition(V(0, 0, 0)));
    });
    const R = ship.ppi,
      ctr = R.getWorldPosition(V(0, 0, 0)),
      nor = R.getWorldDirection(V(0, 0, 0));
    await G.used(c, 'radar', {
      at: ctr,
      reach: 2.3,
      cone: 0.42,
      label: 'Look at the radar',
    });
    {
      const cam = G.cam,
        a = cam.position.clone(),
        qa = cam.quaternion.clone(),
        eye = ctr
          .clone()
          .addScaledVector(nor, 0.56)
          .add(V(0, 0.03, 0)),
        m = new THREE.Matrix4().lookAt(eye, ctr, V(0, 1, 0)),
        qb = new THREE.Quaternion().setFromRotationMatrix(m),
        f0 = cam.fov;
      let k = 0,
        out = false;
      const ctl = (G.control = {
        update(dt) {
          k = Math.max(0, Math.min(1, k + (dt / 0.9) * (out ? -1 : 1)));
          const e = k * k * (3 - 2 * k);
          cam.position.lerpVectors(a, eye, e);
          cam.position.y += Math.sin(G.time * 1.3) * 0.002;
          cam.quaternion.slerpQuaternions(qa, qb, e);
          cam.fov = f0 + (46 - f0) * e;
          cam.updateProjectionMatrix();
        },
      });
      await c.wait(1.7);
      ui.objective();
      for (let i = 1; i <= 6; i++) {
        pp.n.value = i;
        audio.play('sfx/radar_ping', { vol: 0.5 + i * 0.05, rate: 1 + i * 0.03 });
        if (i === 3)
          c.side((s) => {
            T.look('cam');
            return G.say(s, 'cmd_contact', { by: 'tom', over: true });
          });
        await c.wait(i < 3 ? 1.1 : 0.55);
      }
      await c.wait(2.1);
      out = true;
      await c.until(() => k === 0);
      if (G.control === ctl) G.control = null;
    }
    G.feeling.mood = 'focused';
    c.side((s) => G.say(s, 'cmd_mark', { by: 'emre', far: 6 }));
    G.mood({ near: 0.006 }, 8, c);
    ui.objective('Mark the contacts on the chart', 'The big table in the middle');
    P.henry.go([[0.55, -8.5]], { speed: 0.9, clip: 'stroll', face: -2.2, end: 'think' });
    P.emre.go(
      [
        [-2.3, -8.05],
        [-2.78, -8.7],
      ],
      { speed: 1.1, clip: 'stroll', face: 2.1, end: 'nervous', then: () => c.side(putMug) },
    );
    await G.used(c, 'chart', { at: V(-1.2, 0.98, -9.2), reach: 2.7, cone: 0.5, label: 'Plot the contacts' });
    await chart.play(c);
    ui.objective();
    player.put(-1.15, 0, -8.35, 0.1, -0.55);
    G.control = null;
    await G.say(c, 'cmd_range', { by: 'tom', far: 9, over: true });
    await c.wait(0.5);
    // the telephone rings; nobody has to answer it, and the story does not wait for it
    phoneCall(c);
    await c.wait(1.7);
    if (phoneRings()) await G.say(c, 'cmd_phone', { by: 'emre', far: 6 });
    await phoneFree(c);
    // and then it is not three of them
    c.side(async (s) => {
      await s.wait(2.2);
      for (let i = 1; i <= 9; i++) {
        chart.more(i);
        audio.play('sfx/chalk', { vol: 0.28, dur: 0.3, rate: 1 + Math.random() * 0.2 });
        if (i % 2) audio.play('sfx/radar_ping', { vol: 0.35, rate: 1.1 });
        await s.wait(0.36);
      }
    });
    G.feeling.mood = 'worried';
    P.henry.setIdle('nervous');
    deck.enemies(true, 13);
    G.mood('hunt', 7, c);
    c.side((s) => rise(s, T, -0.35, 'idle').then(() => (T.risen = true)));
    T.risen = false;
    await phoneFree(c);
    await G.say(c, 'tom_more', { by: 'tom', far: 9 });
    await phoneFree(c);
    await c.until(() => T.risen, 2);
    T.go(
      [
        [1.6, -7.4],
        [1.55, -6.75],
        [0.55, -6.75],
        [0.3, -7.6],
      ],
      { speed: 1.9, clip: 'hurry', face: -2.6, end: 'nervous' },
    );
    ui.objective('Look out of the windows', 'Dead ahead and to port');
    P.jack.setIdle('point');
    P.ollie.setIdle('point');
    P.emre.look(null);
    P.emre.go(
      [
        [-3.35, -8.7],
        [-4.3, -9.3],
      ],
      { speed: 1.5, clip: 'walk', face: -2.5, end: 'look' },
    );
    await phoneFree(c);
    await G.say(c, 'jack_ships', { by: 'jack', far: 8 });
    await phoneFree(c);
    audio.play('sfx/hull_groan_1', { vol: 0.35, rate: 0.7 });
    audio.score?.('demise', { from: 0, vol: 0.28, fadeIn: 3 });
    await c.wait(3.4);
    await phoneFree(c);
    P.emre.look('cam');
    P.emre.setIdle('angry');
    G.feeling.mood = 'scared';
    await G.say(c, 'cmd_inside', { by: 'emre', far: 6 });
    await phoneFree(c);
    await c.wait(0.6);
  },
};
// ---- S4 ----
// Nobody can look away now: he steps to the window and follows the white lines until they slide under the edge of our own deck.
async function watchTracks(c, left) {
  const p = G.player,
    away = V(-28.4, Y.F + 1.4, -9);
  await c.wait(0.9);
  await c.until(() => !G.busy, 2);
  G.busy = true;
  p.free = p.look = p.low = false;
  if (p.pos.x > -2.3 || p.pos.z < -10.6) await G.pose(c, { x: -2.7, z: -7.7, look: torpedoes.tip(0) }, 1.0);
  await G.pose(c, { x: -4.5, z: -9.03, look: torpedoes.tip(0) }, 1.2);
  let near = 0;
  const follow = (dt) => {
    const at = torpedoes.tip(0).lerp(away, near),
      e = G.cam.position,
      d = at.sub(e),
      k = 1 - Math.exp(-5 * dt),
      turn = Math.atan2(-d.x, -d.z) - p.yaw;
    p.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    p.pitch += (Math.atan2(d.y, Math.hypot(d.x, d.z)) - p.pitch) * k;
  };
  G.ticks.add(follow);
  c.side((s) => s.tween(1.7, (k) => (p.fov = 66 - 37 * k)));
  await c.until(() => left() < 2.5, 9);
  // gone, under the edge of the deck. Now you can only wait.
  c.side((s) => s.tween(0.9, (k) => (near = k)));
  await c.tween(0.9, (k) => (p.fov = 29 + 37 * k));
  await c.until(() => left() <= 0, 4);
  G.ticks.delete(follow);
  p.fov = 66;
  p.look = true;
}
export const impact4 = {
  name: 'Impact',
  async set() {
    const { ship, player } = G;
    if (G.jumped) {
      await commandCast();
      cleaner();
      const pp = ship.ppi.material.uniforms;
      pp.on.value = pp.heat.value = 1;
      pp.n.value = 6;
      knife(1);
      chart.finish();
      G.state.power = true;
      player.put(-2.9, 0, -7.6, 1.2);
      player.free = true;
      G.people.emre.put(-2.75, 0, -8.6, 2.1, 'angry');
      G.people.tom.put(0.3, 0, -7.6, -2.6, 'nervous');
      G.people.henry.put(0.55, 0, -8.5, -2.2, 'nervous');
      deck.enemies(true);
    }
  },
  async run(c) {
    const { player, ship, view } = G,
      P = G.people,
      pf = view.fx;
    alarm();
    audio.ambience({ ship_hum: 0.4, radar_room: 0.3 });
    G.state.quiet = true;
    c.side((s) => G.say(s, 'pa_quarters', { vol: 1 }));
    deck.war.on = true;
    ui.objective();
    wheel(P.jack);
    P.henry.go(
      [
        [0.62, -7.2],
        [-0.9, -5.75],
        [-1.7, -5.55],
      ],
      { speed: 2.6, clip: 'run', face: Math.PI, end: 'excited' },
    );
    P.tom.go(
      [
        [0.55, -6.75],
        [1.6, -6.75],
        [1.75, -7.7],
      ],
      { speed: 2.4, clip: 'jog', face: 1.5, end: 'excited' },
    );
    P.ollie.setIdle('excited');
    // the radio operator jumps up from his stool
    c.side((s) => rise(s, P.leo, 0.35, 'excited'));
    await c.wait(2.4);
    ui.objective('Look out to port', 'The windows on the left');
    P.emre.go([[-3.6, -8.4]], { speed: 1.4, clip: 'walk', face: -Math.PI / 2, end: 'point' });
    let left = 9.6; // seconds until the first one hits
    torpedoes.aim();
    G.ticks.add((dt) => torpedoes.update((left -= dt), dt));
    audio.play('sfx/torpedo_run', { vol: 0.55, delay: 6.2 });
    c.side((s) => watchTracks(s, () => left));
    await c.wait(3.0);
    await G.say(c, 'pa_torpedo', { over: true, vol: 1 });
    c.side((s) => G.say(s, 'cmd_brace', { by: 'emre', over: true }));
    for (const k of ['emre', 'tom', 'henry', 'leo', 'ollie']) P[k].setIdle('crouch');
    await c.until(() => left <= 0, 9);
    // hit
    const hit = (z, k) => {
      blast(null, { kind: 'steel', size: 2.4, vol: 1.15 * k, wall: 0.2 });
      audio.play('sfx/hull_groan_2', { vol: 0.9 * k, delay: 1.1, rate: 0.85 });
      G.shake(1.6 * k);
      torpedoes.strike(-28.9, z, k);
    };
    hit(-9, 1);
    G.state.hit = true;
    player.free = false;
    ui.objective();
    pf.white.value = 0.6;
    c.side((s) => s.tween(0.14, (k) => (pf.white.value = 0.6 * (1 - k))));
    // for one breath everything stands still, and there it is: the sea, as high as a house, and one of our own planes on top of it
    G.speed = 0.3;
    deck.fling?.();
    await c.wait(0.62);
    G.speed = 1;
    audio.play('sfx/glass', { vol: 0.8 });
    G.shake(1.5);
    audio.clear(0.42, 0.02);
    c.side((s) =>
      s.tween(
        0.7,
        (k) => {
          ship.setList(9 * DEG * k);
          player.list = -13 * DEG * k;
          player.eye = 1.66 - 0.75 * k;
          player.roll = -0.3 * k;
        },
        (k) => k * k,
      ),
    );
    /* everybody and everything is thrown to port */ G.mug.pos.set(0, -99, 0);
    for (const k of ['tom', 'henry', 'leo', 'ollie', 'jack']) {
      const q = P[k];
      q.letGo();
      const x0 = q.position.x,
        z0 = q.position.z,
        r = (Math.random() - 0.5) * 1.6;
      c.side((s) =>
        s.tween(0.7, (e) => {
          q.position.x = Math.max(-4.7, x0 - 0.9 * e);
          q.position.z = z0 + r * 0.35 * e;
          q.root.rotation.z = 0.5 * Math.sin(e * Math.PI);
          q.root.rotation.y += 0.03 * r;
        }),
      );
    }
    blowPapers();
    phoneFalls();
    // the empty chair spins
    c.side((s) =>
      s.tween(
        4.5,
        (k) => (G.ship.items.chair.rotation.y = 5.2 * (1 - (1 - k) ** 3) + 0.2 * Math.sin(k * 16) * (1 - k)),
        (k) => k,
      ),
    );
    await c.wait(1.15);
    hit(-13, 1.1);
    G.busy = false;
    ship.blackout = 1;
    audio.play('sfx/hull_groan_1', { vol: 1 });
    await c.tween(0.45, (k) => (pf.fade.value = 0.985 * k));
    audio.play('sfx/ear_ring', { vol: 0.5, to: 'ui' });
    audio.clear(0.12, 0.1);
    alarmVol(0.08);
    await c.wait(2.7);
    wreckCommand();
    P.emre.put(-1.55, 0, -7.55, Math.atan2(player.pos.x + 1.55, player.pos.z + 7.55), 'crouch');
    P.emre.glow = EMBERS;
    for (const k of ['tom', 'henry', 'leo', 'ollie', 'jack']) P[k].root.rotation.z = 0;
    P.tom.put(0.1, 0, -7.5, 0.4, 'crouch');
    P.henry.put(-0.55, 0, -5.9, -1.2, 'crouch');
    P.leo.put(1.7, 0, -10.6, 0.6, 'crouch');
    P.ollie.put(-3.9, 0, -10.2, 1.2, 'crouch');
    P.jack.put(-0.55, 0, -10.95, Math.PI, 'work');
    wheel(P.jack);
    panic(c);
    player.pos.set(Math.min(player.pos.x, -2.2), 0, Math.max(-8.1, Math.min(-6.4, player.pos.z)));
    player.yaw = Math.atan2(-(-1.55 - player.pos.x), -(-7.55 - player.pos.z));
    player.pitch = 0.12;
    let up = 0;
    G.control = {
      update(dt) {
        player.free = false;
        player.update(dt);
        player.eye = 0.42 + 1.24 * up;
        player.roll = 0.42 * (1 - up);
        player.apply(dt);
      },
    };
    ship.setList(LIST.hit);
    player.list = -LIST.hit * 0.75;
    pf.blur.value = 0.03;
    pf.dbl.value = 0.03;
    pf.sat.value = 0.55;
    ship.blackout = 0;
    ship.lampK = 0.16;
    ship.expoK = 1.3;
    await c.tween(1.5, (k) => (pf.fade.value = 0.985 * (1 - k)));
    c.side((s) =>
      s.tween(4.5, (k) => {
        pf.blur.value = 0.03 * (1 - k);
        pf.dbl.value = 0.03 * (1 - k);
        pf.sat.value = 0.55 + 0.35 * k;
        audio.clear(0.12 + 0.88 * k, 0.1);
        alarmVol(0.08 + 0.12 * k);
      }),
    );
    await c.wait(1.0);
    c.side((s) => s.tween(2.8, (k) => (up = k)));
    await c.until(() => G.state.shouted, 9);
    P.emre.look('cam');
    P.emre.setIdle('excited');
    await G.say(c, 'cmd_go', { by: 'emre', over: true });
    await c.until(() => up >= 1, 3);
    G.control = null;
    player.free = true;
    ui.objective('Get to the flight deck', 'Back down the ladder');
  },
};
// The hand-over: he takes the mug, tries it, and keeps it.
let sip = null;
const facing = (p) => V(Math.sin(p.root.rotation.y), 0, Math.cos(p.root.rotation.y)),
  rightOf = (f) => V(-f.z, 0, f.x);
async function coffee(c) {
  const { player } = G,
    E = G.people.emre,
    m = G.mug;
  ui.objective('Give the commander his coffee', 'Walk up to him');
  await G.used(c, 'handover', {
    at: () => V(E.position.x, 1.3, E.position.z),
    reach: 2.1,
    cone: 0.5,
    label: 'Hand him the coffee',
    when: () => !E.route,
  });
  ui.objective();
  await G.act(c, async () => {
    const seat = CHAIR.taken, // he takes it sitting down
      d = V(player.pos.x - E.position.x, 0, player.pos.z - E.position.z).normalize(),
      room = seat ? 1.16 : 1,
      y = Math.atan2(-d.x, -d.z),
      r = rightOf(d);
    if (!seat) E.turn = Math.atan2(d.x, d.z);
    E.look('cam');
    E.smile = 0.7;
    await G.pose(
      c,
      { x: E.position.x + d.x * room, z: E.position.z + d.z * room, look: V(E.position.x, 1.2, E.position.z) },
      0.6,
    );
    const A = m.pos.clone(),
      B = V(E.position.x + d.x * (seat ? 0.58 : 0.52), seat ? 1.2 : 1.13, E.position.z + d.z * (seat ? 0.58 : 0.52)),
      y0 = m.yaw;
    Object.assign(m, { held: false, grip: true, from: null });
    G.hands.R.k = 1;
    let at = null;
    G.served = true; /* it goes into the report at the end */
    c.side((s) => G.say(s, 'cmd_coffee', { by: 'emre' }));
    c.side(async (s) => {
      await s.wait(0.2);
      E.hold(
        'R',
        () => {
          const f = facing(E),
            q = rightOf(f);
          return m.pos
            .clone()
            .addScaledVector(q, 0.045)
            .setY(m.pos.y + 0.052);
        },
        {
          dir: () =>
            facing(E)
              .multiplyScalar(0.9)
              .add(V(0, 0.18, 0)),
          palm: () => rightOf(facing(E)).negate(),
          curl: 1.0,
          rate: 8,
        },
      );
    });
    await c.tween(0.6, (k) => {
      m.pos.lerpVectors(A, B, k);
      m.yaw = y0 + Math.atan2(Math.sin(y - y0), Math.cos(y - y0)) * k;
    });
    await c.wait(0.28);
    m.grip = false;
    G.hands.R.at = m.handle.clone();
    c.side((s) => G.handOff(s, 'R', 0.4));
    audio.play('sfx/switch', { vol: 0.06, rate: 2.6 });
    // from here on the mug goes where he goes
    let up = 0;
    sip = () => {
      const f = facing(E),
        q = rightOf(f),
        h = E.bone.Head.getWorldPosition(V(0, 0, 0)),
        low = V(E.position.x, CHAIR.taken ? 1.14 : 1.08, E.position.z)
          .addScaledVector(f, 0.33)
          .addScaledVector(q, 0.06),
        hi = h
          .clone()
          .addScaledVector(f, 0.17)
          .add(V(0, -0.075, 0));
      at ??= m.pos.clone();
      at.lerp(low.lerp(hi, up), 0.16);
      m.pos.copy(at);
      m.yaw = Math.atan2(-f.x, -f.z);
      m.tilt = 0.55 * Math.max(0, up - 0.6) * 2.2;
    };
    G.ticks.add(sip);
    G.cleaners.push(() => {
      G.ticks.delete(sip);
      sip = null;
    });
    await c.wait(0.9);
    c.side((s) => G.pose(s, { look: V(E.position.x, 1.5, E.position.z) }, 0.9));
    await c.wait(0.4);
    await c.tween(0.7, (k) => (up = k));
    audio.noise({ t: 0.35, f: 2600, f2: 3400, q: 3, vol: 0.03, attack: 0.1 });
    await c.wait(0.75);
    m.level = 0.62;
    await c.tween(0.6, (k) => (up = 1 - k));
    if (CHAIR.taken) E.nod();
    else E.once('nod', 'idle');
  });
  await c.until(() => !G.speaking, 5);
}
async function putMug(c) {
  if (!sip) return;
  const E = G.people.emre,
    m = G.mug;
  G.ticks.delete(sip);
  sip = null;
  const a = m.pos.clone(),
    b = V(-2.2, 0.945, -9.05);
  await c.tween(0.7, (k) => {
    m.pos.lerpVectors(a, b, k);
    m.pos.y += Math.sin(k * Math.PI) * 0.07;
  });
  audio.play('sfx/switch', { vol: 0.09, rate: 2.2 });
  E.letGo();
}
// Jack fights the wheel.
function wheel(p) {
  let a = 0;
  const H = (s) => () => {
    a = 0.9 * Math.sin(G.time * 1.7) + 0.5 * Math.sin(G.time * 2.9);
    const t = a * 0.5 + (s === 'L' ? 2.5 : 0.65);
    return V(-0.55 + Math.cos(t) * 0.36, 1.14 + Math.sin(t) * 0.3, -11.5);
  };
  p.setIdle('work');
  p.brow = 1;
  p.hold('L', H('L'), { dir: V(0, 0.1, -1), palm: V(1, 0, 0), curl: 1.1, rate: 7 }).hold('R', H('R'), {
    dir: V(0, 0.1, -1),
    palm: V(-1, 0, 0),
    curl: 1.1,
    rate: 7,
  });
}
// Someone shouts across the others: no subtitle, no waiting for a turn.
async function shout(c, id, by, vol = 0.8) {
  const p = G.people[by],
    s = await audio.voice(id, { at: p.position.clone().setY(p.position.y + 1.6), vol, ref: 4 });
  const T = s.dur || 2.5;
  let t = 0;
  await c
    .until((dt) => {
      t += dt;
      p.talking = s.dur ? s.level() : 0.4;
      s.move(V(p.position.x, p.position.y + 1.6, p.position.z));
      return t > T;
    }, T + 1)
    .finally(() => {
      p.talking = 0;
      if (!c.alive) s.stop?.(0.1);
    });
}
// Nobody is calm any more: they shout, run, grab at things and head for the door.
function panic(c) {
  const P = G.people,
    { tom, henry, leo, ollie, jack, emre } = P;
  for (const p of [tom, henry, leo, ollie, jack]) {
    p.brow = 1;
    p.notice = false;
    p.look(null);
  }
  G.state.shouted = false;
  c.side(async (s) => {
    await s.wait(0.9);
    henry.setIdle('excited');
    s.side((q) => shout(q, 'jack_helm', 'jack', 0.55));
    await G.say(s, 'henry_hit', { by: 'henry', over: true, far: 5 });
    tom.setIdle('excited');
    await G.say(s, 'tom_dead', { by: 'tom', over: true, far: 5 });
    G.state.shouted = true;
  });
  // One after the other they run out of the door and down the ladder, far enough apart not to run into each other.
  const flee = (p, path) =>
    p.go([...path, [0, -5.3], [0, -3.7], [0, -1.15], [0.95, -0.35]], { speed: 3.3, clip: 'jog', then: () => p.away() });
  c.side(async (s) => {
    await s.wait(2.6);
    flee(henry, [
      [-1.6, -5.7],
      [-3.4, -6.4],
      [-3.0, -7.6],
      [-0.6, -6.6],
    ]);
    await s.wait(1.8);
    flee(leo, [
      [0.85, -10.4],
      [0.62, -8.3],
      [0.5, -6.5],
    ]);
    await s.wait(1.0);
    ollie.go(
      [
        [-3.2, -8.2],
        [-2.0, -7.0],
        [-1.0, -6.4],
      ],
      { speed: 2.2, clip: 'limp', face: 0.6, end: 'nervous' },
    );
    await s.wait(1.2);
    tom.go(
      [
        [0.7, -6.75],
        [1.55, -6.75],
        [1.8, -7.5],
      ],
      { speed: 3, clip: 'jog', face: 1.6, end: 'excited' },
    );
    await s.wait(3);
    flee(tom, [
      [1.55, -6.75],
      [0.55, -6.6],
    ]);
  });
}
function wreckCommand() {
  const { ship } = G;
  alarm();
  smoke(0.05);
  ship.flicker = 1;
  ship.ppi.material.uniforms.on.value = 0;
  hold(audio.loop('amb/steam', { vol: 0.12, at: V(3, 1, -6), ref: 2 }));
  const f = fx.fire(V(3.0, 0.75, -10.4), 0.55, { smoke: 1.2, glow: false, soot: false });
  lamp(0, V(2.7, 1.1, -10.2), 1.5);
  G.ticks.add(() => {
    if (f.list[0].on && room() === 'command')
      lamp(0, V(2.7, 1.1, -10.2), 1.3 + 0.5 * Math.sin(G.time * 17) * Math.sin(G.time * 11));
  });
  let next = 1;
  G.ticks.add((dt) => {
    if ((next -= dt) < 0 && room() === 'command') {
      next = 0.7 + Math.random() * 2.4;
      const p = [
        [-4.9, 2.2, -5.6],
        [0.95, 2.4, -7.4],
        [-2.9, 2.4, -7.4],
        [-1.75, 1.5, -5.4],
      ][Math.floor(Math.random() * 4)];
      fx.sparks(V(...p), [0, -0.5, 0], 26);
      audio.play('sfx/sparks', { vol: 0.35, at: V(...p), dur: 0.8, offset: Math.random() * 2 });
      lamp(1, V(...p), 1.6, [0.75, 0.85, 1]);
      setTimeout(() => lamp(1, V(0, -99, 0), 0), 90);
    }
  });
}
// ---- S5 ----
export const escape5 = {
  name: 'Escape',
  async set() {
    const { ship, player } = G;
    const P = G.people;
    await Promise.all(['pete', 'joe', 'ray', 'mike', 'emre'].map(G.who));
    if (G.jumped) {
      await commandCast();
      cleaner();
      chart.finish();
      knife(1);
      wreckCommand();
      dropPapers();
      ship.lampK = 0;
      ship.setList(LIST.hit);
      player.list = -LIST.hit * 0.75;
      player.put(-0.6, 0, -6.6, Math.PI);
      player.free = true;
      P.emre.put(-1.55, 0, -7.55, 0.6, 'excited');
      P.emre.glow = EMBERS;
      P.ollie.put(-1.0, 0, -6.4, 0.6, 'nervous');
      P.leo.away();
      P.henry.away();
      P.tom.away();
      wheel(P.jack);
      G.view.fx.sat.value = 0.9;
      alarmVol(0.2);
      ui.objective('Get to the flight deck', 'Back down the ladder');
    }
    G.state.quiet = true;
    ship.doors.island.set(0, true);
    ship.doors.pass.set(1, true);
    ship.doors.weather.set(1, true);
    ship.doors.command.set(1, true);
    P.pete.put(-1.2, Y.F, -0.75, 2.6, 'nervous');
    P.joe.put(2.3, Y.B, 17.7, Math.PI, 'wave');
    P.mike.put(-9.9, Y.F, 20.2, 1.4, 'wave');
    for (const k of ['pete', 'joe', 'ray', 'mike']) P[k].brow = 1;
    P.benny?.away();
    thiefClear();
    if (G.jumped) deck.enemies(true);
    deck.war.on = true;
    deck.attack(true);
  },
  async run(c) {
    const { player, ship } = G,
      P = G.people,
      z = () => player.pos.z;
    audio.ambience({ ship_hum: 0.2, flood: 0.12, engine_room: 0.15 });
    ship.lampK = 0.34;
    ship.expoK = 1.25;
    c.side(async (s) => {
      await s.wait(0.3);
      await G.say(s, 'cmd_dismissed', { by: 'emre', far: 8 });
      await s.wait(0.5);
      await G.say(s, 'pa_abandon', { vol: 0.95, soft: true });
    });
    c.side(async (s) => {
      for (;;) {
        await s.wait(4.5 + Math.random() * 4);
        if (!aboard()) return;
        boom(0.45 + Math.random() * 0.45);
        if (Math.random() < 0.6)
          audio.play(Math.random() < 0.5 ? 'sfx/hull_groan_1' : 'sfx/hull_groan_2', { vol: 0.75, delay: 0.5 });
      }
    });
    // Standing still for long: the loudspeaker keeps calling.
    c.side(async (s) => {
      let was = '',
        t = 0;
      for (;;) {
        await s.wait(1);
        if (!aboard()) return;
        const now = room();
        t = now === was ? t + 1 : 0;
        was = now;
        if (t > 24) {
          t = 0;
          await s.until(() => !G.speaking, 8);
          if (!aboard()) return;
          boom(0.9);
          await G.say(s, 'pa_abandon', { vol: 0.8, soft: true });
        }
      }
    });
    // fire at the island door
    const f1 = fx.fire(V(-0.35, Y.F + 0.16, 0.75), 1.5, { smoke: 0.9, glow: false, floor: 0.145 }),
      f2 = fx.fire(V(0.55, Y.F + 0.12, 0.62), 1.15, { smoke: 0.5, glow: false, floor: 0.11 });
    hold(audio.loop('amb/steam', { vol: 0.35, rate: 0.55, at: V(0, Y.F + 0.5, 0.6), ref: 2.5 }));
    G.ticks.add(() => {
      if (room() === 'lobby')
        lamp(0, V(0.1, Y.F + 0.8, 0.45), 4.2 + 1.3 * Math.sin(G.time * 19) * Math.sin(G.time * 13.3));
    });
    blocks.set('fire', [-1.2, 1.35, 0.1, 1.2, Y.F, Y.F + 2]);
    G.cleaners.push(() => blocks.delete('fire'));
    blocks.set('flooded', [-0.6, 0.6, 20.2, 22.45, Y.A, Y.B + 2]);
    c.side(async (s) => {
      await s.until(() => room() === 'lobby' && player.pos.y < -1.2);
      P.pete.look('cam');
      P.pete.turn = Math.atan2(player.pos.x - P.pete.position.x, player.pos.z - P.pete.position.z);
      P.pete.setIdle('point');
      ui.objective('Take the ladder down', 'Under the landing, on the right');
      await G.say(s, 'esc_fire', { by: 'pete', far: 4 });
    });
    await c.until(() => room() === 'pass');
    f1.stop();
    f2.stop();
    passage(c);
    ship.expoK = 0.95;
    c.side((s) => listTo(s, LIST.run, 14));
    smoke(0.075);
    ui.objective('Get out through the passage', 'Keep moving aft');
    c.side(async (s) => {
      await s.wait(0.7);
      await G.say(s, 'crew_door', { by: 'joe', far: 7 });
      await s.until(() => G.state.fish || room() !== 'pass', 30);
      if (G.state.fish) {
        await s.wait(1.3);
        if (room() === 'pass')
          await G.say(s, 'joe_fish', { by: 'joe', over: true, far: 8, when: () => room() === 'pass' });
        await s.wait(0.4);
      }
      await G.say(s, 'pa_fire', { vol: 0.9, soft: true });
    });
    G.state.fish = false;
    c.side(async (s) => {
      // only for someone who really wades through the passage, not for one who is set down behind it
      await s.until(() => room() === 'pass' && z() > 9.2);
      G.state.fish = true;
      fishIn(s);
    });
    c.side(async (s) => {
      await s.until(() => z() > 14.5);
      P.joe.go(
        [
          [2.2, 19.4],
          [2.4, 21.4],
          [3.9, 23.7],
          [5.3, 23.9],
          [5.6, 25.7],
        ],
        { speed: 3, clip: 'run', face: 2.6, end: 'excited' },
      );
    });
    await c.until(() => room() === 'vest');
    smoke(0.03);
    ui.note('Outside, then up to the deck');
    G.mood('fight', 5, c);
    await c.until(() => room() === 'side');
    smoke(0.0001);
    ship.expoK = 1;
    audio.ambience({ sea: 0.7, wind_deck: 0.5, flood: 0.08 });
    alarmVol(0.12);
    c.side((s) => listTo(s, LIST.side, 5));
    player.drift = -0.14;
    boom(1.1, false);
    fx.burst(V(9, Y.B + 4, 36), 5);
    c.side(fourth);
    ui.objective('Up to the flight deck');
    deckFires();
    c.side(async (s) => {
      await s.until(() => near('ray', 9));
      await s.wait(0.5);
      await G.say(s, 'ray_fire', { by: 'ray', far: 9, vol: 1.2, when: () => /side|vest/.test(room()) });
    });
    c.side(async (s) => {
      await s.until(() => room() === 'isl');
      deck.release();
      fleeing(s);
    });
    await c.until(() => room() === 'isl');
    player.drift = -0.1;
    ui.objective('Get to the fighter');
    c.side(async (s) => {
      await s.wait(0.4);
      P.mike.look('cam');
      await G.say(s, 'mike_torp', { by: 'mike', far: 12 });
    });
    await G.used(c, 'climb', { at: V(-12.4, Y.F + 1.5, 24.2), reach: 3.6, cone: 0.7, label: 'Climb in' });
  },
};
// The fourth torpedo comes from our own side, and out here nothing hides it: the white line, the hull, and then the sea itself.
G.fourth = (c) => fourth(c);
async function fourth(c) {
  const P = G.people,
    HIT = [6.6, -8.5],
    T = torpedoes.launch(HIT[0] + 214, HIT[1] - 128, ...HIT);
  let left = 5.2;
  const run = (dt) => T.update((left -= dt), dt);
  G.ticks.add(run);
  audio.play('sfx/torpedo_run', { vol: 0.4 });
  c.side(async (s) => {
    await s.wait(0.5);
    P.joe.setIdle('point');
    await G.say(s, 'joe_torp', { by: 'joe', over: true, far: 9, vol: 1.15 });
  });
  await c.until(() => left <= 0, 8);
  G.ticks.delete(run);
  T.update(0, 0);
  torpedoes.strike(HIT[0] + 0.6, HIT[1], 1.15, 1);
  const out = /side|vest|isl/.test(room());
  blast(null, { kind: 'steel', size: 2.4, vol: out ? 1.25 : 1, wall: out ? 0 : 0.35 });
  G.shake(1.5);
  P.joe.setIdle('crouch');
  // the tower falls on the gallery
  await c.wait(1.5);
  if (/side|isl/.test(room())) {
    gust.soak = 1;
    audio.noise({ t: 1.8, f: 1100, f2: 300, vol: 0.5, attack: 0.05 });
  }
  await c.wait(1);
  P.joe.setIdle('excited');
}
// The deck crew runs for the boats; some still try to save what can be saved.
function fleeing(c) {
  const P = G.people,
    F = Y.F;
  if (P.art) {
    P.art.put(-6.5, F, 13, 0.4, 'run');
    P.art.go(
      [
        [-2, 21],
        [2.5, 30],
        [3.4, 44],
        [3.2, 58],
      ],
      { speed: 4.6, clip: 'run', end: 'excited' },
    );
  }
  if (P.nick) {
    P.nick.put(-16, F, -3, 0.4, 'run');
    c.side(async (s) => {
      await s.wait(1.4);
      P.nick.go(
        [
          [-10, 9],
          [-5.6, 17],
          [-3.5, 30],
          [1.4, 48],
        ],
        { speed: 4.4, clip: 'run', end: 'excited' },
      );
    });
  }
  if (P.hal) {
    P.hal.put(-19.4, F, 15.4, -1.2, 'excited');
    c.side(async (s) => {
      await s.wait(6);
      P.hal.go(
        [
          [-17.6, 30],
          [-9, 38],
          [-3, 50],
        ],
        { speed: 3.4, clip: 'limp', end: 'nervous' },
      );
    });
  }
  if (P.gus) {
    P.gus.put(-5, F, 34, -2.6, 'excited');
  }
  for (const k of ['art', 'nick', 'hal', 'gus'])
    if (P[k]) {
      P[k].brow = 1;
      P[k].notice = false;
    }
}
const deckFires = () => {
  if (G.state.deck) return;
  G.state.deck = true;
  for (const [x, z, s] of [
    [-3.4, 26, 2.4],
    [-23.2, 12, 2.8],
    [-15, 42, 3.8],
    [0.6, 11.5, 1.4],
    [-25, -12, 2.2],
    [-2.4, -36, 1.9],
  ])
    fx.fire(V(x, Y.F + 0.2, z), s, { smoke: 1.2 });
  fx.wind.set(0.4, 0, 2.6);
  fx.warm(5);
  G.cleaners.push(() => fx.wind.set(0, 0, 0));
};
G.deckFires = deckFires;
// The flooding passage: rising water, steam, a duct to jump over and a beam to duck under.
function passage(c) {
  const { player, ship } = G,
    z = () => player.pos.z;
  water.front = -2.5;
  water.m.visible = true;
  const wash = hold(audio.loop('amb/flood', { vol: 0.5, at: V(2.2, Y.B, 0), ref: 3 }));
  let vault = null;
  G.ticks.add((dt) => {
    water.update(dt);
    if (room() !== 'pass') {
      player.slow = 1;
      player.wet = 0;
      return;
    }
    water.front = Math.min(z() + 3.1, water.front + dt * 1.25);
    const d = water.depth(player.pos.x, z());
    player.wet = Math.min(1, d * 3);
    player.slow = Math.max(0.62, 1 - d * 0.9);
    wash.move(V(2.2, Y.B + 0.2, Math.min(water.front, z() - 0.5)));
    if (d > 0.05 && player.moving > 0.3 && Math.random() < dt * 18)
      fx.emit('spray', V(player.pos.x, player.pos.y + d, z()), [0, 0.8, 0.4], {
        n: 2,
        size: 0.12,
        spread: 0.7,
        life: 0.5,
        a: 0.5,
        color: [0.6, 0.7, 0.7],
      });
    lamp(2, V(2.2, Y.B + 1.9, Math.round(z() / 5.2) * 5.2 + 2.6), Math.random() < 0.06 ? 1.4 : 0.02, [1, 0.8, 0.6]);
  });
  for (const [x, y, zz, v] of [
    [1.42, 2.05, 3.0, [1.6, -1.1, 0.2]],
    [3.0, 1.9, 10.6, [-1.9, -0.8, 0.1]],
    [1.4, 0.7, 15.8, [1.5, 0.9, 0]],
  ]) {
    fx.source('steam', V(x, Y.B + y, zz), {
      rate: 30,
      vel: v,
      spread: 0.3,
      size: 0.85,
      a: 0.13,
      color: [0.62, 0.55, 0.53],
      jitter: 0.02,
    });
    hold(audio.loop('amb/steam', { vol: 0.5, at: V(x, Y.B + y, zz), ref: 1.1 }));
  }
  {
    const f = fx.fire(V(1.55, Y.B + 0.07, 6.0), 0.55, { smoke: 0.8, floor: 0.055 });
    G.ticks.add(() => {
      if (room() === 'pass') lamp(0, V(1.7, Y.B + 0.6, 6.0), 1.5 + 0.6 * Math.sin(G.time * 18) * Math.sin(G.time * 12));
    });
  }
  blocks.set('duct', [1.2, 3.2, 7.75, 8.45, Y.B, Y.B + 1]);
  blocks.set('beam', [1.2, 3.2, 12.85, 13.35, Y.B + 1.25, Y.B + 2]);
  G.use('vault', {
    any: true,
    key: 'Space',
    code: 'Space',
    label: 'Jump over',
    when: () => !vault && room() === 'pass' && z() > 6.7 && z() < 7.75,
    on() {
      vault = 0;
      player.free = false;
      const z0 = z();
      audio.noise({ t: 0.25, f: 600, vol: 0.08 });
      G.ticks.add(function hop(dt) {
        vault = Math.min(1, vault + dt / 0.72);
        player.pos.z = z0 + (8.95 - z0) * vault;
        player.air = Math.sin(vault * Math.PI) * 0.62;
        player.apply(dt);
        if (vault >= 1) {
          G.ticks.delete(hop);
          player.air = 0;
          player.kick = 1;
          player.free = true;
          audio.step(0.8);
          audio.noise({ t: 0.4, f: 700, f2: 300, vol: 0.2 });
          G.shake(0.3);
        }
      });
    },
  });
  G.ticks.add(() => {
    if (vault === null && player.air > 0.05 && z() > 7.0 && z() < 7.75 && room() === 'pass') G.uses.get('vault')?.on();
  });
  G.use('duck', {
    any: true,
    key: 'C',
    code: 'KeyC',
    label: 'Hold to duck',
    when: () => room() === 'pass' && z() > 11.6 && z() < 13.1 && !player.low,
    on() {},
  });
}
