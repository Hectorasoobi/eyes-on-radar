// The small sounds of a ship that is awake: eggs in a pan, cups, water in the pipes, the flag, morse in the radio room, crickets on the island.
// Not one of them is a recording. Each is worked out from sines and noise, so they cost no download and never repeat exactly.
import * as THREE from 'three';
import { G } from './game.js';
import { audio } from './audio.js';
import { deck } from './deck.js';
import { Y } from '../ship/plan.js';
import { roomAt } from '../ship/nav.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  R = (a, b) => a + Math.random() * (b - a),
  I = (a, b) => Math.floor(R(a, b + 1)),
  TAU = Math.PI * 2;

// ---- sounds that are written sample by sample, once ----
// A decaying sine at sample p.
const ping = (d, sr, p, f, a, tau) => {
  for (let j = 0, n = Math.min(d.length - p, sr * tau * 6); j < n; j++)
    d[p + j] += a * Math.sin((TAU * f * j) / sr) * Math.exp(-j / (sr * tau));
};
const MAKE = {
  // fat in a hot pan: a hiss that breathes, and drops that burst
  sizzle: [
    5,
    (d, sr) => {
      let low = 0,
        a = 0.6,
        to = 0.6;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        if (i % 3000 === 0) to = R(0.35, 1);
        a += (to - a) * 0.0004;
        d[i] = (w - low) * a * 0.34;
        low += (w - low) * 0.42;
      }
      for (let n = 0; n < 190; n++)
        ping(d, sr, I(0, d.length - 900), R(1800, 6800), 0.6 * Math.random() ** 3 + 0.08, R(0.0008, 0.003));
    },
  ],
  // cloth in the wind: every flap is a soft blow with a rustle behind it
  flag: [
    6,
    (d, sr) => {
      let low = 0,
        lower = 0;
      const env = new Float32Array(d.length);
      for (let t = 0; t < 5.8; t += R(0.09, 0.27)) {
        const p = Math.floor(t * sr),
          a = R(0.25, 1) * (0.65 + 0.35 * Math.sin(t * 1.9));
        for (let j = 0, n = sr * 0.22; j < n && p + j < d.length; j++)
          env[p + j] += a * Math.min(1, j / (sr * 0.006)) * Math.exp(-j / (sr * 0.045));
      }
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        low += (w - low) * 0.085;
        lower += (low - lower) * 0.012;
        d[i] = (low - lower) * (0.1 + env[i]) * 1.5;
      }
    },
  ],
  // field crickets: four short pulses, a rest, and again
  crickets: [
    7,
    (d, sr) => {
      for (let t = 0.1; t < 6.6; t += R(0.5, 0.72))
        for (let k = 0; k < 4; k++) {
          const p = Math.floor((t + k * 0.034) * sr),
            n = Math.floor(0.021 * sr);
          for (let j = 0; j < n; j++)
            d[p + j] += 0.5 * Math.sin((TAU * 4380 * j) / sr) * Math.sin((Math.PI * j) / n) ** 2 * (0.7 + 0.1 * k);
        }
    },
  ],
  // a bronze bell: its partials are not whole multiples, and the high ones die first
  bell: [
    3.4,
    (d, sr) => {
      for (const [m, a, t] of [
        [0.5, 0.2, 1.1],
        [1, 0.42, 0.85],
        [1.183, 0.22, 0.6],
        [1.506, 0.16, 0.45],
        [2, 0.24, 0.4],
        [2.514, 0.13, 0.24],
        [2.662, 0.1, 0.2],
        [3.011, 0.1, 0.16],
        [4.166, 0.07, 0.09],
        [5.43, 0.05, 0.05],
      ])
        ping(d, sr, 0, 842 * m, a, t);
      for (let j = 0; j < sr * 0.004; j++) d[j] += (Math.random() * 2 - 1) * 0.3 * (1 - j / (sr * 0.004));
    },
  ],
};
// Morse, really keyed: whoever can read it is in for a surprise.
const CODE = Object.fromEntries(
    'A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. K-.- L.-.. M-- N-. O--- R.-. S... T- U..- W.-- Y-.--'
      .split(' ')
      .map((s) => [s[0], s.slice(1)]),
  ),
  WIRE = ['BRING COFFEE', 'MORE COFFEE', 'WHO TOOK MY MUG', 'FOG AHEAD'];
WIRE.forEach((text, n) => {
  const dot = 0.066,
    marks = [];
  let t = 0.05;
  for (const ch of text) {
    if (ch === ' ') t += dot * 4;
    else {
      for (const x of CODE[ch]) {
        const len = x === '-' ? dot * 3 : dot;
        marks.push([t, len]);
        t += len + dot;
      }
      t += dot * 2;
    }
  }
  MAKE['morse' + n] = [
    t + 0.1,
    (d, sr) => {
      for (const [at, len] of marks) {
        const p = Math.floor(at * sr),
          m = Math.floor(len * sr),
          e = sr * 0.005;
        for (let j = 0; j < m; j++) d[p + j] = 0.5 * Math.sin((TAU * 712 * j) / sr) * Math.min(1, j / e, (m - j) / e);
      }
      for (let i = 0; i < d.length; i++) d[i] += (Math.random() * 2 - 1) * 0.012;
    },
  ];
});
const play = (id, o) => {
    audio.make('made/' + id, ...MAKE[id]);
    return audio.play('made/' + id, { to: 'amb', ...o });
  },
  loop = (id, o) => {
    audio.make('made/' + id, ...MAKE[id]);
    return audio.loop('made/' + id, o);
  };

// ---- sounds that are struck anew every time ----
// Struck metal or china: a few partials that do not fit together.
const strike = (at, f, { vol = 0.06, t = 0.25, k = [1, 2.32, 4.25, 6.63], ref = 1.5, delay = 0 } = {}) =>
  k.forEach((m, i) =>
    audio.tone({
      f: f * m * R(0.99, 1.01),
      t: t / (1 + i * 0.7),
      vol: vol / (1 + i * 1.2),
      at,
      ref,
      to: 'amb',
      delay,
      attack: 0.001,
    }),
  );
const knock = (at, f, vol, { t = 0.07, ref = 1.6, delay = 0 } = {}) =>
  audio.noise({ t, f, type: 'lowpass', vol, at, ref, to: 'amb', delay, attack: 0.002 });
const clink = () => {
  const at = V(R(-8, -2.4), Y.A + 0.85, R(10, 17.5));
  if (Math.random() < 0.55)
    for (let i = 0, n = I(1, 4); i < n; i++)
      strike(at, R(3100, 4900), { vol: R(0.05, 0.12), t: R(0.05, 0.12), delay: i * R(0.12, 0.24) }); // fork on tin
  else if (Math.random() < 0.6)
    strike(at, R(1900, 2700), { vol: R(0.1, 0.2), t: R(0.16, 0.34) }); // cup against cup
  else
    for (let i = 0, n = I(5, 9); i < n; i++) strike(at, 2350 * R(0.96, 1.05), { vol: 0.06, t: 0.07, delay: i * 0.17 }); // stirring
};
const kitchen = () => {
  const at = V(R(-6, -3.4), Y.A + 1.1, R(20.6, 21.9));
  if (Math.random() < 0.45) {
    strike(at, R(410, 720), { vol: 0.22, t: 0.5, k: [1, 1.59, 2.14, 2.65, 3.9], ref: 2 }); // a pan is put down
    knock(at, 700, 0.35, { t: 0.05 });
  } else
    for (let i = 0, n = I(5, 11); i < n; i++)
      knock(at, 1300, R(0.18, 0.3), { t: 0.035, delay: i * R(0.14, 0.18), ref: 2 }); // the knife on the board
};
const pipes = () => {
  const z = G.player.pos.z + R(-6, 6),
    at = V(0.75, G.player.pos.y + 2.1, z),
    x = Math.random();
  if (x < 0.5) {
    // water finds its way
    let d = 0;
    for (let i = 0, n = I(4, 10); i < n; i++) {
      const f = R(190, 420);
      audio.tone({
        f,
        f2: f * R(1.5, 2.3),
        t: R(0.05, 0.1),
        vol: R(0.06, 0.13),
        at,
        ref: 1.4,
        to: 'amb',
        delay: d,
        attack: 0.008,
      });
      d += R(0.06, 0.2);
    }
  } else if (x < 0.8)
    for (let i = 0, n = I(2, 5); i < n; i++)
      strike(at, 296, { vol: 0.13, t: 0.7, k: [1, 2.76, 5.4], delay: i * 0.46, ref: 2.4 }); // somebody works on the other side of the bulkhead
  else audio.noise({ t: R(0.6, 1.3), f: 3600, f2: 2600, q: 0.6, vol: 0.12, attack: 0.15, at, ref: 1.6, to: 'amb' }); // a valve lets go of a little steam
};
const overhead = () => {
  const p = G.player.pos,
    a = R(0, TAU),
    y = p.y + 2.7,
    n = I(4, 8);
  for (let i = 0; i < n; i++) {
    const s = i * 0.62 - n * 0.3;
    knock(V(p.x + Math.cos(a) * s, y, p.z + Math.sin(a) * s), 230, 1.5, {
      t: 0.11,
      delay: i * R(0.33, 0.37),
      ref: 1.8,
    });
  }
};
// The yeoman's typewriter, with the bell at the end of the line.
const TYPE = V(2.95, 1.05, -8.4),
  typing = () => {
    let d = 0;
    for (let i = 0, n = I(7, 22); i < n; i++) {
      audio.noise({
        t: 0.028,
        f: R(1900, 2700),
        q: 0.8,
        vol: R(0.2, 0.32),
        at: TYPE,
        ref: 1.5,
        to: 'amb',
        delay: d,
        attack: 0.001,
      });
      d += Math.random() < 0.14 ? R(0.3, 0.5) : R(0.085, 0.16);
    }
    if (Math.random() < 0.45) {
      strike(TYPE, 2140, { vol: 0.14, t: 0.6, delay: d });
      audio.noise({ t: 0.24, f: 1500, f2: 3000, q: 1.2, vol: 0.18, at: TYPE, ref: 1.5, to: 'amb', delay: d + 0.35 });
    }
  };
const halyard = () => {
  const at = V(R(-1, 2.5), 6, R(-6, 0));
  for (let i = 0, d = 0, n = I(2, 6); i < n; i++, d += R(0.16, 0.5))
    strike(at, 1480 * R(0.98, 1.02), { vol: R(0.12, 0.24), t: 0.4, k: [1, 2.41, 3.9], delay: d, ref: 5 }); // a rope beats against the hollow mast
};

// Where it is heard. A gap is counted in seconds, and only while somebody is there to hear it.
const calm = () => deck.mode === 'morning' && G.scene <= 3 && !G.ship.flight && !G.state.quiet,
  below =
    (...r) =>
    (room) =>
      G.scene <= 2 && r.includes(room) && calm(),
  SPOTS = [
    { on: below('mess', 'galley'), gap: [0.7, 2.6], play: clink },
    { on: below('corridor', 'berth'), gap: [2.4, 6], play: clink },
    { on: below('mess', 'galley'), gap: [3, 8], play: kitchen },
    { on: below('corridor', 'pass', 'cabin', 'berth'), gap: [5, 11], play: pipes },
    { on: below('cabin', 'berth'), gap: [13, 24], play: overhead },
    { on: (r) => r === 'command' && calm(), gap: [5, 13], play: typing },
    {
      on: (r) => r === 'command' && calm(),
      gap: [9, 20],
      play: () => play('morse' + I(0, WIRE.length - 1), { at: V(3.0, 1.35, -6.4), ref: 0.9, vol: 0.2, cut: 2600 }),
    },
    { on: (r) => r === 'isl' && calm(), gap: [3, 9], play: halyard },
    // half past six
    {
      on: (r) => r === 'isl' && G.scene === 2 && calm(),
      gap: [8, 12],
      once: true,
      play: () => bells(5, { at: V(-2.4, 1.2, -7), vol: 0.5 }),
    },
  ],
  LOOPS = [
    { id: 'sizzle', on: below('mess', 'galley', 'corridor'), o: { at: V(-4.8, Y.A + 1.15, 21.9), ref: 2, vol: 0.9 } },
    { id: 'flag', on: (r) => /isl|side|lobby/.test(r) && calm(), o: { at: V(-0.4, 9, -3.6), ref: 7, vol: 1.5 } },
    ...[
      [-14, 9, 1],
      [16, 13, 1.06],
      [3, 22, 0.94],
    ].map(([x, z, rate]) => ({
      id: 'crickets',
      on: () => !!G.beach && !G.beach.hush,
      near: [x, z],
      o: { ref: 7, vol: 0.1, rate },
    })),
  ];
let look = 0;
export function murmurTick(dt) {
  if (!audio.ready) return;
  const room = G.control?.uses ? 'cabin' : roomAt(G.player.pos);
  for (const s of SPOTS) {
    if (!s.on(room)) continue;
    s.left = (s.left ?? R(0.3, s.gap[1])) - dt;
    if (s.left < 0) {
      s.left = s.once ? Infinity : R(...s.gap);
      s.play();
    }
  }
  if ((look -= dt) > 0) return;
  look = 0.3;
  for (const l of LOOPS) {
    const on = l.on(room);
    if (on && !l.now) {
      const p = l.near && G.cam.getWorldPosition(V(0, 0, 0));
      l.now = loop(l.id, p ? { ...l.o, at: V(p.x + l.near[0], p.y + 1, p.z + l.near[1]) } : l.o);
    } else if (!on && l.now) {
      l.now.stop(1.2);
      l.now = null;
    }
  }
}
export function murmurReset() {
  for (const s of SPOTS) s.left = undefined;
  for (const l of LOOPS) {
    l.now?.stop(0.3);
    l.now = null;
  }
}
// The ship's bell counts the half hours since the watch began at four: four strokes at six o'clock, in pairs.
export function bells(n, { at = null, vol = 0.3, cut = 0 } = {}) {
  for (let i = 0; i < n; i++)
    play('bell', { at, ref: 7, vol: vol * R(0.92, 1), cut, delay: (i >> 1) * 1.15 + (i & 1) * 0.42 });
}
