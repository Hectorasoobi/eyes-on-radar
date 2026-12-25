// Mission 1, part one: waking up, the letter, and the walk from the cabin to the command center.
import { bells } from './murmur.js';
import * as THREE from 'three';
import { G } from './game.js';
import { createWake, LENGTH } from './wake.js';
import { lamp } from './fx.js';
import { roomAt } from '../ship/nav.js';
import { mopping, setMug, giveMug, takeCoffee } from './morning.js';
import { chapters } from './chapters.js';
import { playRadio, radioRoom } from './sets.js';
import { HANDS, takePlaces, homeLife } from './life.js';
import { stealing } from './thief.js';
import { BEDSIDE, dropBall, gaze, leanIn, lookAtHim, pat, playBall, slap, standUp, takeBall } from './sinan.js';
const { ui, audio, input, Y } = G,
  V = (x, y, z) => new THREE.Vector3(x, y, z);
export const near = (id, d) => {
  const p = G.people[id];
  return (
    p &&
    !p.hidden &&
    Math.abs(p.position.y - G.player.pos.y) < 2 &&
    Math.hypot(p.position.x - G.player.pos.x, p.position.z - G.player.pos.z) < d
  );
};
const LETTER = `<p>My dear Lieutenant,</p><p>(Your father still salutes the mailbox.)</p><p>Thank you for the photograph of the ship. It is very big and very grey. Are you eating?</p><p>Your father says a radar is like a mother: it sees everything, and nobody listens to it. So when that little green light tells you something, make them listen.</p><p>Come home in one piece. Both of you.</p><p>&mdash; Mom</p><p>P.S. Sinan, I know you are reading this. Hello, dear. Write to your mother.</p>`;
export const letter = LETTER;
// Background sound for the room you are in.
const SOUNDS = {
  cabin: { ship_hum: 0.42, sea: 0.3 },
  corridor: { ship_hum: 0.55, crew_chatter: 0.12 },
  mess: { ship_hum: 0.3, crew_chatter: 0.5 },
  berth: { ship_hum: 0.42, crew_chatter: 0.1 },
  vest: { ship_hum: 0.5, sea: 0.18, wind_deck: 0.08 },
  pass: { ship_hum: 0.6, engine_room: 0.3 },
  side: { sea: 0.75, wind_deck: 0.4, gulls: 0.4 },
  isl: { wind_deck: 0.6, sea: 0.4, gulls: 0.3 },
  lobby: { ship_hum: 0.4, wind_deck: 0.12 },
  command: { ship_hum: 0.3, radar_room: 0.45 },
};
export const roomSound = () => {
  let was = '';
  return () => {
    const r = G.control?.uses ? 'cabin' : roomAt(G.player.pos);
    if (r !== was && !G.state.quiet) {
      was = r;
      const s = { ...SOUNDS[r] };
      if (r === 'command' && !G.state.power) s.radar_room = 0;
      audio.ambience(s);
      radioRoom(r);
    }
  };
};
export const setSounds = (o) => {
  for (const [k, x] of Object.entries(o)) SOUNDS[k] = { ...SOUNDS[k], ...x };
};

// ---- S1 ----
let wake = null;
export async function prepareWake() {
  wake = await createWake(G.ship, G.ship.world);
  G.wake = wake;
  G.body = wake.body;
  G.body.stand = { lean: 0, hipL: 0.02, hipR: 0.02, kneeL: 0.03, kneeR: 0.03, bend: 0, spread: 0.04, neck: 0 };
  wake.start();
  wake.body.root.visible = wake.blanket.mesh.visible = false;
}
export const wake1 = {
  name: 'Wake up',
  async set() {
    const { player, ship, view } = G;
    ship.doors.cabin.set(0, true);
    wake.start();
    wake.body.root.visible = wake.blanket.mesh.visible = true;
    const s = await G.who('sinan');
    dropBall();
    gaze.k = 0;
    s.glow = null;
    s.put(BEDSIDE.x, Y.A, BEDSIDE.z, BEDSIDE.turn, 'idle2');
    s.look('cam');
    ship.beam.folk.clear();
    ship.beam.folk.add(s).add({
      get position() {
        return player.pos;
      },
      get hidden() {
        return !!G.control;
      },
    });
    ship.ceiling = 0;
    ship.beam.power = 1;
    view.fx.fade.value = 1;
    view.fx.lids.value = 0;
    player.free = false;
    player.pos.set(3.2, Y.A, 6);
    player.yaw = 0;
  },
  async run(c) {
    const { player, ship, view } = G,
      fx = view.fx,
      sinan = G.people.sinan;
    let t = 0,
      going = false,
      mx = 0,
      my = 0,
      end = false;
    const jolt = { yaw: 0, roll: 0 },
      bunkLamp = V(4.05, Y.A + 1.22, 6.98);
    playRadio(c);
    G.control = {
      uses: true,
      body: true,
      update(dt) {
        mx = THREE.MathUtils.clamp(mx - input.dx * 0.0016, -0.5, 0.5);
        my = THREE.MathUtils.clamp(my - input.dy * 0.0016, -0.35, 0.35);
        if (going) {
          t = Math.min(LENGTH, t + dt);
          const k = Math.exp(-dt * (t > 5 ? 4 : 0.8));
          mx *= k;
          my *= k;
        }
        wake.set(t, dt, view.camera, mx, my, G.time);
        lookAtHim(view.camera, sinan, gaze.k * Math.max(0, 1 - t * 1.6));
        view.camera.rotateY(jolt.yaw);
        view.camera.rotateZ(jolt.roll);
        // the little reading lamp of the bunk falls on his face and on the hand while he bends down
        lamp(2, bunkLamp, 0.55 * Math.max(0, gaze.k - 0.35) * 2.86, [1, 0.8, 0.58]);
        player.pos.set(3.3, Y.A, 6);
      },
    };
    // The slap lands: a white flash, the head flies to the side, and everything is double for a while.
    let blow = 0;
    const hit = (way, k) => {
      const n = ++blow,
        y0 = jolt.yaw,
        r0 = jolt.roll,
        y1 = -0.46 * k * way,
        r1 = -0.24 * k * way;
      fx.blur.value = Math.max(fx.blur.value, 0.022 * k);
      if (k > 0.5) {
        // the ears ring, and the song on the radio is far away for a moment
        fx.dbl.value = 0.06;
        audio.play('sfx/ear_ring', { vol: 0.2, to: 'ui' });
        audio.clear(0.34, 0.015);
        c.side(async (s) => {
          await s.tween(0.03, () => (fx.white.value = 0.32));
          await s.tween(0.1, (x) => (fx.white.value = 0.32 * (1 - x)));
          await s.wait(0.8);
          audio.clear(1, 0.6);
        });
        G.state.slapped = G.time; // the mirror remembers it
      }
      c.side(async (s) => {
        const mine = () => n === blow;
        await s.tween(0.07, (x) => {
          if (!mine()) return;
          jolt.yaw = y0 + (y1 - y0) * x;
          jolt.roll = r0 + (r1 - r0) * x;
        });
        await s.tween(0.85, (x) => {
          if (!mine()) return;
          jolt.yaw = y1 * (1 - x);
          jolt.roll = r1 * (1 - x) + 0.03 * k * way * Math.sin(x * Math.PI * 3) * (1 - x);
        });
      });
    };
    ui.card(['USS RESOLUTE', 'Somewhere in the Pacific, 06:00', 'Cabin 14, Radar Officer'], 8);
    bells(4, { cut: 1700 });
    await c.wait(2.3);
    c.side((s) => G.say(s, 'pa_morning', { vol: 0.75 }));
    await c.wait(2.7);
    fx.blur.value = 0.03;
    fx.dbl.value = 0.02;
    c.side(async (s) => {
      await s.tween(1.4, (k) => (fx.fade.value = 1 - k));
    });
    const lids = async (a, b, time) => c.tween(time, (k) => (fx.lids.value = a + (b - a) * k));
    await lids(0, 0.24, 1.5);
    await lids(0.24, 0.02, 0.45);
    await c.wait(0.4);
    // Someone stands beside the bunk. The eyes fall shut again, he bends down: first a small one, and when that is no use, a big one.
    await lids(0.02, 0.5, 1.1);
    await c.wait(0.3);
    c.side((s) => leanIn(s, sinan));
    await lids(0.5, 0.06, 0.6);
    await c.wait(0.35);
    await lids(0.06, 0.66, 0.3);
    let told = false;
    c.side(async (s) => {
      await s.wait(0.5);
      await G.say(s, 'sin_wake', { by: 'sinan' });
      told = true;
    });
    await pat(c, sinan, hit);
    // the eyes are not convinced
    await lids(0.66, 0.28, 0.6);
    for (let i = 0; i < 6 && !told; i++) {
      await lids(0.28, 0.42, 0.6);
      await lids(0.42, 0.28, 0.7);
    }
    await lids(0.28, 0.02, 0.5);
    await c.wait(0.45);
    await lids(0.02, 0.6, 0.35);
    // his hand is a long way up, and still going: now they open by themselves
    c.side(async (s) => {
      await s.wait(0.98);
      await s.tween(0.14, (k) => (fx.lids.value = 0.6 + 0.4 * k));
    });
    await slap(c, sinan, hit);
    await c.wait(0.12);
    await lids(1, 0.03, 0.09);
    c.side((s) => standUp(s, sinan));
    c.side(async (s) => {
      await s.wait(0.35);
      await G.say(s, 'sin_up', { by: 'sinan' });
    });
    await c.wait(0.3);
    await lids(0.03, 0.55, 0.3);
    await lids(0.55, 0.12, 0.16);
    await lids(0.12, 1, 0.4);
    c.side((s) =>
      s.tween(2.6, (k) => {
        fx.blur.value = 0.03 * (1 - k);
        fx.dbl.value = 0.03 * (1 - k);
      }),
    );
    let ball = false;
    c.side(async (s) => {
      await s.until(() => G.lastSaid === 'sin_up', 9);
      await s.wait(0.4);
      await takeBall(s, sinan);
      ball = true;
    });
    await c.until(() => G.lastSaid === 'sin_up', 6);
    await c.wait(1);
    ui.objective('Get out of bed');
    await G.used(c, 'blanket', { any: true, label: 'Pull off the blanket', at: V(0, 0, 0) });
    ui.objective();
    going = true;
    audio.noise({ t: 0.9, f: 1400, f2: 500, vol: 0.12, attack: 0.25 });
    c.side(async (s) => {
      await s.until(() => ball, 2);
      await s.wait(0.3);
      sinan.go(
        [
          [3.0, 5.52],
          [2.75, 4.6],
          [2.86, 3.86],
        ],
        { speed: 1.15, clip: 'walk', face: 0.15, end: 'idle2' },
      );
      await s.wait(0.5);
      audio.noise({ t: 0.7, f: 900, f2: 400, vol: 0.13, attack: 0.1 });
      await s.until(() => t > 2.4);
      audio.play('sfx/hull_creak', { vol: 0.12, rate: 1.9, dur: 0.9 });
      await s.until(() => t > 3.3);
      audio.step(0.4, true);
      await s.wait(0.18);
      audio.step(0.35, true);
      await s.until(() => t > 5.1);
      audio.play('sfx/hull_creak', { vol: 0.1, rate: 2.2, offset: 1, dur: 0.7 });
    });
    await c.until(() => t >= LENGTH - 0.02);
    wake.end();
    player.adopt(view.camera);
    player.free = true;
    G.control = null;
    G.st('up');
    // letter
    c.side(async (s) => {
      await s.wait(0.5);
      await G.say(s, 'sin_mail', { by: 'sinan' });
      G.st('mail');
    });
    await c.wait(1.6);
    ui.objective('Read your letter', 'On the desk, next to the lamp');
    let read = false;
    c.side(async (s) => {
      for (;;) {
        await G.used(s, 'letter', { at: V(4.0, Y.A + 0.78, 5.3), reach: 1.9, label: 'Read the letter' });
        player.free = player.look = false;
        ui.letter(LETTER);
        G.uses.set('close', {
          any: true,
          key: 'E',
          label: '',
          on() {
            G.unuse('close');
          },
        });
        audio.play('sfx/paper', { vol: 0.6 });
        s.side((q) => q.tween(0.4, (k) => (fx.blur.value = 0.014 * k)));
        await s.until(() => !G.uses.has('close'));
        ui.letter();
        audio.play('sfx/paper', { vol: 0.4, rate: 1.2 });
        s.side((q) => q.tween(0.4, (k) => (fx.blur.value = 0.014 * (1 - k))));
        player.free = player.look = true;
        read = true;
        await s.wait(0.6);
      }
    });
    await c.until(() => read, 26);
    await c.wait(read ? 0.8 : 0);
    ui.objective();
    await G.say(c, 'pa_radar', { vol: 0.85 });
    c.side((s) => G.say(s, 'sin_go', { by: 'sinan' }));
    await c.wait(1);
    ui.objective('Report to the command center', 'Past the mess, up the ladder');
    G.st('order');
    await G.openDoor(c, 'cabin');
  },
};
G.strum = () =>
  [
    [392, 0],
    [523.3, 0.03],
    [659.3, 0.06],
    [880, 0.09],
  ].forEach(([f, d]) =>
    audio.pluck(f * (G.chord = ((G.chord ?? 0) + 0.25) % 3 > 1.5 ? 1.122 : 1), d, 0.3, V(1.1, Y.A + 1.45, 6.86)),
  );
export const always = () => {
  G.use('ukulele', { at: V(1.1, Y.A + 1.45, 6.86), reach: 1.7, cone: 0.16, label: 'Strum the ukulele', on: G.strum });
};

// ---- S2 ----
export async function walkCast() {
  // everyone at his place for the morning walk
  const P = await Promise.all(
      [
        ...['joe', 'eddie', 'frank', 'george', 'bill', 'ray', 'mike', 'pete', 'sam', 'walt', 'danny', 'luke'],
        ...HANDS(G.quality === 'high'),
      ].map(G.who),
    ),
    p = G.people;
  if (G.scene > 2) return P;
  p.joe.put(0.3, Y.A, 9.4, Math.PI, 'idle');
  p.eddie.put(-2.18, Y.A, 10.7, 0, 'table2');
  p.frank.put(-2.18, Y.A, 12.1, Math.PI, 'table');
  p.walt.put(-6.2, Y.A, 13.7, 0, 'tablelook');
  p.danny.put(-6.85, Y.A, 15.1, Math.PI, 'table2');
  p.george.put(-4.25, Y.A, 17.93, Math.PI, 'work');
  p.sam.put(0.34, Y.A, 14.05, Math.PI / 2, 'think');
  p.bill.put(0.66, Y.A, 19.35, Math.PI + 0.5, 'idle2');
  p.mike.put(-9.4, Y.F, 14.6, 1.9, 'wait');
  p.pete.put(1.1, Y.C, -4.3, -1.2, 'idle');
  for (const k of ['walt', 'danny', 'frank', 'eddie']) p[k].notice = false;
  takePlaces(p);
  return P;
}
export const walk2 = {
  name: 'The walk',
  async set() {
    const { player, ship, view } = G;
    ship.doors.cabin.set(1, true);
    ship.doors.pass.set(0, true);
    ship.doors.island.set(0, true);
    ship.doors.weather.set(0, true);
    ship.doors.command.set(1, true);
    view.fx.lids.value = 1;
    view.fx.fade.value = 0;
    if (G.jumped) {
      if (G.from === 'deck') player.put(2.4, Y.B, 23.5, -Math.PI / 2);
      else player.put(1.9, Y.A, 4.3, 1.45);
      player.free = true;
      const s = await G.who('sinan');
      dropBall();
      s.put(2.86, Y.A, 3.86, 0.15, 'idle2');
      playBall(s);
      ship.beam.folk.clear();
      ship.beam.folk.add(s).add({
        get position() {
          return player.pos;
        },
        get hidden() {
          return !!G.control;
        },
      });
      ui.objective('Report to the command center', 'Past the mess, up the ladder');
    }
  },
  async run(c) {
    const { player, ship } = G,
      P = G.people,
      at = (x) => c.until(x),
      z = () => player.pos.z,
      room = () => roomAt(player.pos),
      by = (id, d) => G.scene === 2 && near(id, d); // who was not met on this walk says nothing later: in the air and on the beach the numbers of a place can be the same by accident
    playRadio(c);
    homeLife(c);
    setMug(1);
    if (G.from === 'deck') giveMug(); // he has been to the mess already
    G.from = null;
    mopping(c);
    c.side(async (s) => {
      await s.until(() => player.pos.x < 0.95 && player.pos.x > -1);
      await s.wait(1.1);
      await s.until(() => !G.speaking, 6);
      await G.say(s, 'sin_bye', { by: 'sinan', far: 4, when: () => player.pos.z < 9 });
    });
    c.side(async (s) => {
      await G.who('joe');
      await s.until(() => room() === 'corridor');
      P.joe.go(
        [
          [0.1, 8.6],
          [-0.44, 6.6],
          [-0.46, 3.0],
          [-0.3, 2.0],
        ],
        { speed: 1.25, clip: 'walk', end: 'idle' },
      );
      await s.until(() => by('joe', 3.6));
      P.joe.smile = 0.8;
      P.joe.look('cam');
      await G.say(s, 'crew_morning', { by: 'joe', when: () => by('joe', 4.5) });
      await s.wait(2);
      P.joe.look(null);
    });
    c.side(async (s) => {
      await G.who('george');
      await s.until(() => room() === 'mess' || (z() > 9.6 && room() === 'corridor'));
      const when = () => by('eddie', 7);
      if ((await G.say(s, 'mess_eggs', { by: 'eddie', far: 3.4, when })) === false) return;
      await s.wait(0.2);
      await G.say(s, 'mess_reply', { by: 'frank', far: 3.4, when });
    });
    c.side(async (s) => {
      await G.who('george');
      await s.until(() => z() > 14.3 && /corridor|mess/.test(room()));
      const g = P.george;
      g.look('cam');
      g.setIdle('wave');
      g.smile = 1;
      s.side(async (q) => {
        await q.wait(2.4);
        g.setIdle('talk2');
        await q.wait(6);
        g.look(null);
        g.setIdle('work');
      });
      if (
        (await G.say(s, 'cook_morning', {
          by: 'george',
          far: 5,
          when: () => by('george', 9) && player.pos.y < Y.A + 0.6,
        })) !== false &&
        !G.mug.held
      )
        ui.note('Take the commander a coffee on the way');
    });
    c.side(async (s) => {
      await G.who('bill');
      await s.until(() => by('bill', 2.9));
      P.bill.look('cam');
      P.bill.once('nod', 'idle2');
      await G.say(s, 'ladder_way', { by: 'bill', when: () => by('bill', 4) });
    });
    c.side(async (s) => {
      await G.used(s, 'coffee', {
        at: V(-3.1, Y.A + 1.0, 17.1),
        reach: 2.0,
        cone: 0.4,
        label: 'Take a coffee for the commander',
        when: () => G.scene === 2,
      });
      await takeCoffee(s);
      ui.note('Coffee for the commander: up in the command center');
      P.george.look('cam');
      await G.say(s, 'cook_thanks', { by: 'george', far: 5, when: () => by('george', 8) });
    });
    await at(() => room() === 'vest');
    chapters.mark(2, 'deck');
    ui.note('Out through the weather door');
    c.side((s) => G.say(s, 'pa_weather'));
    await G.ship.rest;
    c.side(async (s) => {
      await s.until(() => ship.doors.weather.want === 1);
      audio.noise({ t: 2.4, f: 500, f2: 900, vol: 0.18, attack: 0.9 });
    });
    await G.openDoor(c, 'weather', 'Open the weather door');
    c.side(async (s) => {
      await G.who('ray');
      await s.until(() => by('ray', 5.6));
      const r = P.ray;
      r.look('cam');
      r.smile = 0.6;
      await s.wait(0.4);
      s.side(async (q) => {
        await q.wait(6);
        r.look(null);
        r.smile = 0;
      });
      /* he stays in his seat: only the head turns */ await G.say(s, 'ray_clear', {
        by: 'ray',
        far: 5,
        when: () => by('ray', 9),
      });
    });
    c.side(stealing);
    await at(() => room() === 'side');
    ui.note('Forward along the rail, up to the flight deck');
    await at(() => room() === 'isl');
    ui.note('Through the door in the island');
    c.side(async (s) => {
      await G.who('mike');
      const m = P.mike;
      m.turn = Math.atan2(player.pos.x - m.position.x, player.pos.z - m.position.z);
      m.look('cam');
      m.setIdle('wave');
      s.side(async (q) => {
        await q.wait(2.6);
        m.setIdle('talk');
        await q.wait(5);
        m.look(null);
        m.setIdle('wait');
      });
      await G.say(s, 'mike_ready', { by: 'mike', far: 12, when: () => room() === 'isl' });
    });
    c.side(async (s) => {
      await G.who('art');
      await s.until(() => room() === 'isl' && by('art', 9.5) && !G.speaking && G.lastSaid === 'mike_ready', 40);
      await s.wait(0.6);
      await G.say(s, 'art_wrench', { by: 'art', far: 7, when: () => room() === 'isl' });
    });
    await G.openDoor(c, 'island');
    ui.note('Up the last ladder');
    c.side(async (s) => {
      await G.who('pete');
      await s.until(() => room() === 'lobby');
      ship.flicker = 0.5;
      const p = P.pete;
      p.go(
        [
          [0, -3.9],
          [0, -1.1],
          [-0.95, -0.35],
        ],
        { speed: 1.35, clip: 'hurry', face: 1.2 },
      );
      await s.until(() => near('pete', 3.2), 6);
      p.look('cam');
      await G.say(s, 'pete_fog', { by: 'pete', when: () => near('pete', 5) });
    });
    c.side(async (s) => {
      await s.until(() => room() === 'lobby');
      await s.wait(4.2);
      await G.say(s, 'pa_fog');
      await s.wait(1.2);
      if (G.mug.held) await G.say(s, 'pa_coffee', { when: () => room() === 'lobby' });
    });
    c.side(async (s) => {
      await s.until(() => room() === 'lobby');
      G.mood('haze', 12, s);
    });
    await at(() => room() === 'command');
  },
};
