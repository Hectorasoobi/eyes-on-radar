// Builds public/audio/{amb,sfx,music}/*.mp3 and AUDIO_CREDITS.md. Usage: npm run audio
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decode, encode, loopify, normalize, SR } from './audio-lib.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const cache = '_incoming/audio';
fs.mkdirSync(cache, { recursive: true });
const BSB = (s) => ({
  url: `https://bigsoundbank.com/UPLOAD/mp3/${s.slice(-4)}.mp3`,
  page: `https://bigsoundbank.com/${s}.html`,
  by: 'Joseph SARDIN, BigSoundBank.com',
  lic: 'CC0 1.0',
});
const OGA = (slug, file, by, lic) => ({
  url: `https://opengameart.org/sites/default/files/${file}`,
  page: `https://opengameart.org/content/${slug}`,
  by,
  lic,
});
const SYN = { page: '', by: 'Synthesised for this project (tools/build-audio.mjs)', lic: 'CC0 1.0' };

// ---------- small DSP kit ----------
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const buf = (s) => new Float32Array(Math.floor(s * SR));
const gen = (s, f) => {
  const x = buf(s);
  for (let i = 0; i < x.length; i++) x[i] = f(i / SR, i);
  return x;
};
const lp = (x, hz) => {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) x[i] = y += a * (x[i] - y);
  return x;
};
const mix = (...p) => {
  const n = Math.max(...p.map(([x]) => x.length)),
    y = new Float32Array(n);
  for (const [x, g = 1, at = 0] of p) {
    const o = Math.floor(at * SR);
    for (let i = 0; i < x.length && i + o < n; i++) y[i + o] += x[i] * g;
  }
  return y;
};
const pitch = (x, r) => {
  const y = new Float32Array(Math.floor(x.length / r));
  for (let i = 0; i < y.length; i++) {
    const p = i * r,
      j = Math.floor(p),
      f = p - j;
    y[i] = x[j] * (1 - f) + (x[j + 1] || 0) * f;
  }
  return y;
};
const pad = (x, s) => mix([x], [buf(x.length / SR + s), 0]);
// Drop silence before the first real sound so effects fire on time.
const trim = (x) => {
  let i = 0;
  while (i < x.length && Math.abs(x[i]) < 0.04) i++;
  return x.slice(Math.max(0, i - 200));
};
const noise = (s) => gen(s, () => rnd());
// V12 four-stroke: six firings per revolution, with uneven cylinders and exhaust noise.
function engine(s, rpm, rough) {
  const fire = (rpm / 60) * 6,
    amps = Array.from({ length: 12 }, () => 0.72 + 0.28 * Math.abs(rnd())),
    n = lp(noise(s), 1800);
  const cycles = Math.round((s * fire) / 12);
  const f = (cycles * 12) / s; // whole cycles, so it loops exactly
  const x = gen(s, (t, i) => {
    const ph = t * f,
      k = Math.floor(ph) % 12,
      u = ph - Math.floor(ph);
    const pulse = amps[k] * Math.exp(-u * 5.5) * Math.sin(2 * Math.PI * u * 1.6);
    return (
      pulse * 0.9 +
      0.35 * Math.sin(2 * Math.PI * (f / 2) * t) +
      0.22 * Math.sin(2 * Math.PI * f * 2 * t) +
      n[i] * rough * (0.4 + Math.exp(-u * 4))
    );
  });
  return x.map((v) => Math.tanh(v * 1.7));
}
const klaxonTone = (s) =>
  gen(s, (t) => {
    const f = 300 + 190 * Math.min(1, t / 0.18) - (t > s - 0.25 ? (170 * (t - s + 0.25)) / 0.25 : 0);
    let v = 0;
    for (let h = 1; h < 14; h++) v += Math.sin(2 * Math.PI * f * h * t) / h ** 0.7;
    return Math.tanh(v) * Math.min(1, t / 0.02) * Math.min(1, (s - t) / 0.04);
  });

// ---------- library ----------
// n: name, s: sources, loop: seconds, f: ([decoded...]) => samples
const L = [
  {
    n: 'amb/ship_hum',
    use: 'Interior bed',
    s: [BSB('boat-cabin-s0700'), BSB('ventilation-5-s3598')],
    loop: 1.5,
    f: ([a, b]) =>
      mix(
        [a.slice(0, 18 * SR), 1],
        [lp(b.slice(0, 18 * SR), 900), 0.5],
        [gen(18, (t) => Math.sin(2 * Math.PI * 55 * t) * 0.03 + Math.sin(2 * Math.PI * 110.5 * t) * 0.015), 1],
      ),
    k: 64,
  },
  {
    n: 'amb/engine_room',
    use: 'Lower corridor',
    s: [BSB('boat-lower-deck-in-front-s0695')],
    loop: 1.5,
    f: ([a]) => a.slice(0, 16 * SR),
    k: 64,
  },
  {
    n: 'amb/sea',
    use: 'Porthole, flight deck',
    s: [BSB('sea-waves-s0266')],
    loop: 2,
    f: ([a]) => a.slice(0, 20 * SR),
    k: 64,
  },
  {
    n: 'amb/gulls',
    use: 'Island, Şile coast',
    s: [BSB('sea-waves-and-seagulls-s0267')],
    loop: 2,
    f: ([a]) => a.slice(0, 20 * SR),
    k: 64,
  },
  {
    n: 'amb/crew_chatter',
    use: 'Corridor voices',
    s: [BSB('walla-group-average-discussions-s0684')],
    alt: 'walla-group-averages-discussions-s0684',
    loop: 1.5,
    f: ([a]) => lp(a.slice(0, 16 * SR), 2200),
    k: 56,
  },
  {
    n: 'amb/wind_deck',
    use: 'Flight deck',
    s: [BSB('strong-wind-1-s0146')],
    loop: 1.5,
    f: ([a]) => a.slice(0, 14 * SR),
    k: 64,
  },
  {
    n: 'amb/cockpit_wind',
    use: 'Airspeed layer',
    s: [SYN],
    loop: 1,
    f: () => lp(noise(7), 1400).map((v, i) => v * (0.8 + 0.2 * Math.sin((i / SR) * 1.8))),
    k: 64,
  },
  {
    n: 'amb/flood',
    use: 'Rising water',
    s: [BSB('big-water-leak-s0702')],
    loop: 1.2,
    f: ([a]) => a.slice(0, 12 * SR),
    k: 64,
  },
  {
    n: 'amb/steam',
    use: 'Burst pipes',
    s: [BSB('hiss-of-steam-train-2-s0228')],
    f: ([a]) => a.slice(0, 5 * SR),
    k: 64,
  },
  {
    n: 'amb/radar_room',
    use: 'Command center electronics',
    s: [BSB('ventilation-1-s0032')],
    loop: 1.2,
    f: ([a]) =>
      mix(
        [lp(a.slice(0, 12 * SR), 1500), 0.8],
        [gen(12, (t) => 0.05 * Math.sin(2 * Math.PI * 400 * t) + 0.03 * Math.sin(2 * Math.PI * 1200 * t)), 1],
      ),
    k: 64,
  },
  {
    n: 'amb/radio_static',
    use: 'Radio bed',
    s: [BSB('crackling-radio-2-s0313')],
    loop: 1,
    f: ([a]) => a.slice(0, 10 * SR),
    k: 56,
  },

  { n: 'sfx/engine_idle', use: 'Spitfire idle', s: [SYN], f: () => engine(4, 820, 0.35), k: 80 },
  {
    n: 'sfx/engine_run',
    use: 'Spitfire power, pitch follows throttle',
    s: [SYN],
    f: () => engine(4, 2100, 0.5),
    k: 80,
  },
  {
    n: 'sfx/engine_start',
    use: 'Boarding',
    s: [BSB('generator-attempts-to-start-s0761'), SYN],
    f: ([a]) => {
      const c = a.slice(0, 2.4 * SR);
      const r = engine(3.2, 900, 0.5).map((v, i) => v * Math.min(1, i / SR / 0.8));
      return mix([c, 1], [r, 0.7, 1.7], [buf(5), 0]);
    },
    k: 80,
  },
  {
    n: 'sfx/enemy_flyby',
    use: 'Zero passing',
    s: [BSB('passage-of-small-propeller-plane-s2478')],
    f: ([a]) => a.slice(0, 9 * SR),
    k: 72,
  },
  {
    n: 'sfx/guns',
    use: 'Player guns loop',
    s: [BSB('rifle-shot-1-s2853'), BSB('shot-of-winchester-magnum-xtr-s0397')],
    f: ([a, b]) => {
      const cut = (x) => {
        let p = 0;
        for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > Math.abs(x[p])) p = i;
        return x.slice(Math.max(0, p - 60), p + 0.22 * SR).map((v, i) => v * Math.exp(-i / SR / 0.055));
      };
      const A = normalize(cut(a)),
        B = normalize(cut(b));
      const y = buf(1.2),
        N = 24;
      for (let k = 0; k < N; k++) {
        const o = Math.floor((k / N) * y.length),
          S = k % 2 ? A : B,
          g = 0.7 + 0.3 * Math.abs(rnd());
        for (let i = 0; i < S.length; i++) y[(o + i) % y.length] += S[i] * g;
      }
      return y;
    },
    k: 80,
  },
  {
    n: 'sfx/bullet_hit',
    use: 'Hits on metal',
    s: [BSB('falling-sheet-steel-bar-1-s1771')],
    f: ([a]) => pitch(a.slice(0, 1.2 * SR), 1.5).map((v, i) => v * Math.exp(-i / SR / 0.16)),
    k: 64,
  },
  {
    n: 'sfx/explosion_near',
    use: 'Torpedo hit',
    s: [BSB('explosion-1-s1807'), BSB('explosion-far-away-2-s1806'), SYN],
    f: ([a, b]) =>
      mix(
        [a.slice(0, 6 * SR), 1],
        [trim(b).slice(0, 5 * SR), 0.8, 0.05],
        [gen(4, (t) => Math.sin(2 * Math.PI * (52 * Math.exp(-t * 1.6) + 22) * t) * Math.exp(-t * 1.1)), 0.9],
      ),
    k: 96,
  },
  {
    n: 'sfx/explosion_air',
    use: 'Aircraft destroyed',
    s: [BSB('explosion-2-s1808'), BSB('explosion-far-away-s1023'), SYN],
    f: ([a, b]) => {
      const n = lp(noise(2.6), 900);
      return mix(
        [a, 0.9],
        [trim(b).slice(0, 3 * SR), 0.7, 0.02],
        [
          gen(
            2.6,
            (t, i) =>
              n[i] * 2.2 * Math.exp(-t * 2.4) +
              Math.sin(2 * Math.PI * (60 * Math.exp(-t * 3) + 28) * t) * 0.6 * Math.exp(-t * 2),
          ),
          0.9,
        ],
      );
    },
    k: 80,
  },
  {
    n: 'sfx/explosion_far',
    use: 'Other compartments',
    s: [BSB('explosion-far-away-s1023')],
    f: ([a]) => a.slice(0, 7 * SR),
    k: 64,
  },
  {
    n: 'sfx/hull_groan_1',
    use: 'Sinking hull',
    s: [BSB('grinding-metal-gate-1-s0303')],
    f: ([a]) => lp(pitch(a.slice(0, 2.6 * SR), 0.36), 1300),
    af: 'aecho=0.8:0.6:180|370:0.4|0.25',
    k: 64,
  },
  {
    n: 'sfx/hull_groan_2',
    use: 'Sinking hull',
    s: [BSB('grinding-metal-gate-2-s0304')],
    f: ([a]) => lp(pitch(a.slice(0, 2.4 * SR), 0.3), 1100),
    af: 'aecho=0.8:0.6:210|430:0.4|0.25',
    k: 64,
  },
  {
    n: 'sfx/hull_creak',
    use: 'Calm ship creak',
    s: [BSB('creaking-metallic-door-s0616')],
    f: ([a]) => lp(pitch(a.slice(0, 3 * SR), 0.6), 1600),
    k: 64,
  },
  {
    n: 'sfx/klaxon',
    use: 'General quarters',
    s: [SYN],
    f: () => mix([klaxonTone(1.05), 1], [buf(1.5), 0]),
    af: 'aecho=0.8:0.5:60|130:0.3|0.18',
    k: 72,
  },
  {
    n: 'sfx/torpedo_run',
    use: 'Approaching torpedo',
    s: [SYN],
    f: () => {
      const n = lp(noise(5), 700);
      return gen(
        5,
        (t, i) =>
          (Math.sin(2 * Math.PI * (190 + 26 * t) * t) * 0.35 +
            Math.sin(2 * Math.PI * (385 + 50 * t) * t) * 0.18 +
            n[i] * 0.9 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 19 * t))) *
          (t / 5) ** 1.7,
      );
    },
    k: 72,
  },
  {
    n: 'sfx/ear_ring',
    use: 'After the blast',
    s: [SYN],
    f: () =>
      gen(
        5,
        (t) =>
          (Math.sin(2 * Math.PI * 3950 * t) + 0.4 * Math.sin(2 * Math.PI * 5230 * t)) *
          Math.min(1, t * 8) *
          Math.exp(-t * 0.7),
      ),
    k: 64,
  },
  {
    n: 'sfx/radar_ping',
    use: 'Contact blip',
    s: [SYN],
    f: () => gen(1.1, (t) => Math.sin(2 * Math.PI * 1180 * t) * Math.exp(-t * 6) * Math.min(1, t * 300)),
    af: 'aecho=0.8:0.5:90|180:0.35|0.2',
    k: 64,
  },
  {
    n: 'sfx/switch',
    use: 'Knife switch',
    s: [BSB('industrial-switch-1-s3061')],
    f: ([a]) => a.slice(0, 1.2 * SR),
    k: 72,
  },
  {
    n: 'sfx/power_up',
    use: 'Radar warming up',
    s: [SYN],
    f: () =>
      gen(
        2.6,
        (t) =>
          (Math.sin(2 * Math.PI * (60 + 170 * t) * t) * 0.4 + Math.sin(2 * Math.PI * 120 * t) * 0.4) *
          Math.min(1, t * 2) *
          Math.min(1, (2.6 - t) * 1.5),
      ),
    k: 64,
  },
  { n: 'sfx/phone', use: 'Command center phone', s: [BSB('dial-phone-s0001')], f: ([a]) => a.slice(0, 4 * SR), k: 64 },
  {
    n: 'sfx/door_open',
    use: 'Watertight door',
    s: [BSB('creaking-metallic-door-s0616')],
    f: ([a]) => a.slice(0, 3 * SR),
    k: 72,
  },
  {
    n: 'sfx/door_slam',
    use: 'Watertight door',
    s: [BSB('grinding-metal-barrier-closure-1-s2358')],
    f: ([a]) => a.slice(0, 2.5 * SR),
    k: 72,
  },
  {
    n: 'sfx/debris',
    use: 'Loose objects sliding',
    s: [BSB('fall-2-sheet-steel-bars-1-s1776')],
    f: ([a]) => a.slice(0, 3 * SR),
    k: 72,
  },
  { n: 'sfx/glass', use: 'Broken lamp', s: [BSB('glass-burst-s0148')], f: ([a]) => a.slice(0, 2.5 * SR), k: 64 },
  { n: 'sfx/sparks', use: 'Cut cables', s: [BSB('short-welds-s0952')], f: ([a]) => a.slice(0, 3 * SR), k: 64 },
  { n: 'sfx/splash', use: 'Water, debris', s: [BSB('splash-big-1-s1519')], f: ([a]) => a.slice(0, 3 * SR), k: 72 },
  { n: 'sfx/paper', use: 'Letter, exam papers', s: [BSB('paper-s0785')], f: ([a]) => a.slice(0, 2 * SR), k: 64 },
  { n: 'sfx/chalk', use: 'Titan chalk', s: [BSB('chalk-on-blackboard-s0541')], f: ([a]) => a.slice(0, 3 * SR), k: 64 },
  {
    n: 'sfx/rock_fall',
    use: 'Titan damage',
    s: [BSB('fall-of-stone-s1022')],
    f: ([a]) => pitch(a.slice(0, 3 * SR), 0.7),
    k: 72,
  },
  {
    n: 'sfx/titan_step',
    use: 'Titan footstep',
    s: [SYN],
    f: () => {
      const n = lp(noise(1.8), 380);
      return gen(
        1.8,
        (t, i) =>
          Math.sin(2 * Math.PI * (30 + 46 * Math.exp(-t * 14)) * t) * Math.exp(-t * 3.6) +
          n[i] * 1.3 * Math.exp(-t * 5),
      );
    },
    k: 72,
  },
  {
    n: 'sfx/tires',
    use: 'Touchdown',
    s: [BSB('screeching-tires-1-s2368')],
    f: ([a]) => a.slice(0, 1 * SR).map((v, i) => v * Math.exp(-i / SR / 0.3)),
    k: 72,
  },
  {
    n: 'sfx/gear',
    use: 'Landing gear',
    s: [BSB('automatic-hatch-opening-s1803')],
    f: ([a]) => a.slice(0, 3 * SR),
    k: 64,
  },
  { n: 'sfx/applause', use: 'Finale', s: [BSB('applause-600-people-s0021')], f: ([a]) => a.slice(0, 9 * SR), k: 80 },
  {
    n: 'sfx/step_metal',
    use: 'Footsteps (sprite)',
    s: [OGA('metal-footsteps-on-concrete', 'metal_steps.ogg', 'see page', 'CC0 1.0')],
    f: ([a]) => a.slice(0, 6 * SR),
    k: 64,
  },
];
L.find((e) => e.n === 'amb/crew_chatter').s = [BSB('walla-group-averages-discussions-s0684')];

const file = (u) => path.join(cache, u.split('/').pop());
const need = [
  ...new Map(
    L.flatMap((e) => e.s)
      .filter((s) => s.url)
      .map((s) => [s.url, s]),
  ).values(),
].filter((s) => !fs.existsSync(file(s.url)));
for (let i = 0; i < need.length; i += 4)
  await Promise.all(
    need.slice(i, i + 4).map(async (s) => {
      const r = await fetch(s.url);
      if (!r.ok || !/audio|octet|ogg/.test(r.headers.get('content-type') || '')) {
        console.log('MISSING', s.page, r.status);
        return;
      }
      fs.writeFileSync(file(s.url), Buffer.from(await r.arrayBuffer()));
    }),
  );
// OpenGameArt author names come from the asset page itself.
for (const s of L.flatMap((e) => e.s))
  if (s.by === 'see page') {
    const h = await (await fetch(s.page)).text();
    s.by =
      (h.match(/field-name-author-submitter[\s\S]*?<a[^>]*>([^<]+)</) ||
        h.match(/class=['"]username['"][^>]*>([^<]+)</) ||
        [])[1] || 'UNKNOWN';
    const lic = h.match(/license-name'>([^<]+)/g)?.map((x) => x.slice(14));
    if (!lic?.includes('CC0')) throw new Error('licence changed: ' + s.page);
  }
const only = process.argv.slice(2),
  rows = [];
let total = 0,
  bad = 0;
for (const e of L) {
  const out = `public/audio/${e.n}.mp3`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (!only.length || only.some((o) => e.n.includes(o)))
    try {
      let x = Float32Array.from(e.f(e.s.filter((s) => s.url).map((s) => normalize(decode(file(s.url), { t: 70 })))));
      if (!e.loop && /^sfx/.test(e.n)) {
        x = trim(normalize(x));
        const o = Math.min(2000, x.length >> 3);
        if (!/engine_(idle|run)|guns/.test(e.n)) for (let i = 0; i < o; i++) x[x.length - 1 - i] *= i / o;
      }
      if (e.loop) x = loopify(x, e.loop);
      if (!x.length || !x.some((v) => Math.abs(v) > 0.001) || x.some((v) => !Number.isFinite(v)))
        throw new Error('silent or invalid');
      encode(normalize(x), out, { af: e.af, kbps: e.k });
      console.log(e.n.padEnd(22), (x.length / SR).toFixed(1) + 's', Math.round(fs.statSync(out).size / 1024) + 'KB');
    } catch (er) {
      bad++;
      console.log('FAIL', e.n, er.message.slice(0, 160));
      continue;
    }
  total += fs.statSync(out).size;
  rows.push(
    `| \`audio/${e.n}.mp3\` | ${e.use} | ${e.s.map((s) => (s.page ? `[${s.page.split('/').pop().replace('.html', '')}](${s.page})` : 'Synthesised in code')).join(' + ')} | ${[...new Set(e.s.map((s) => s.by))].join('; ')} | ${[...new Set(e.s.map((s) => s.lic))].join('; ')} |`,
  );
}
// Film music was cut by hand with ffmpeg from the originals; only the credit lines are kept here.
for (const [n, use, t, slug, by, lic] of [
  [
    'pursuit',
    'Air fight (looped, re-encoded)',
    'Determined Pursuit (epic orchestra loop)',
    'determined-pursuit-epic-orchestra-loop',
    'Emma_MA',
    'CC0 1.0',
  ],
  [
    'demise',
    'Take-off and farewell (two parts cut out, faded, re-encoded)',
    'Heroic Demise (Updated Version)',
    'heroic-demise-updated-version',
    'Matthew Pablo, matthewpablo.com',
    'CC BY 3.0',
  ],
  [
    'soliloquy',
    'Landing (one part cut out, faded, louder, re-encoded)',
    'Soliloquy',
    'soliloquy',
    'Matthew Pablo, matthewpablo.com',
    'CC BY 3.0',
  ],
])
  rows.push(`| \`audio/music/${n}.mp3\` | ${use} | [${t}](https://opengameart.org/content/${slug}) | ${by} | ${lic} |`);
// What the game fetches in advance: every sound in the folder except the voices, whichever tool has made it.
const known = L.map((e) => ({
  file: `audio/${e.n}.mp3`,
  use: e.use,
  loop: !!e.loop || /engine_(idle|run)|guns/.test(e.n),
}));
for (const d of ['amb', 'music', 'sfx'])
  for (const n of fs.existsSync('public/audio/' + d) ? fs.readdirSync('public/audio/' + d).sort() : []) {
    const file = `audio/${d}/${n}`;
    if (n.endsWith('.mp3') && !known.some((e) => e.file === file)) known.push({ file });
  }
fs.writeFileSync('public/audio/manifest.json', JSON.stringify(known));
const { LINES } = await import(pathToFileURL(path.join(root, 'src/story/lines.js')));
fs.writeFileSync(
  'AUDIO_CREDITS.md',
  `# Audio credits

Generated by \`tools/build-audio.mjs\`. All recordings were trimmed, converted to mono MP3 and, where noted by their use, looped, pitched, filtered or layered.

## Ambience, effects and music
| File | Used for | Source | Author | Licence |
|---|---|---|---|---|
${rows.join('\n')}

## Voices (AI-generated)
All ${LINES.length} spoken lines in \`audio/vo/\` are synthetic speech, generated locally in two steps. [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) created nine artificial reference voices, and [Chatterbox](https://huggingface.co/ResembleAI/chatterbox) by Resemble AI (MIT, [ONNX version](https://huggingface.co/onnx-community/chatterbox-ONNX)) performed the lines with emotion. No real person's voice was copied or imitated. FFmpeg and \`tools/voices/fx.mjs\` add the loudspeaker, radio, room and giant effects; the boatswain's pipe is synthesised. The script is in \`src/story/lines.js\`.
`,
);
console.log('total', (total / 1e6).toFixed(2) + 'MB', 'failed', bad);
process.exit(bad ? 1 : 0);
