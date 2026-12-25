// Builds the newsreel for the television in the mess deck. Both parts are made from nothing but the game itself:
// the film out of shots of the game (_incoming/film/n-*.webm), and a brass band that is calculated note by note.
// node tools/newsreel.mjs [film|band]
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const what = process.argv[2] ?? 'all';

// ---- the film: 13.8 s, black and white, 400 x 300 ----
if (what !== 'band') {
  const shots = [
      ['n-ship1', 0.3, 4.2],
      ['n-ship2', 0.3, 3.8],
      ['n-fly1', 0.4, 2.2],
      ['n-fly2', 0.5, 1.8],
      ['n-fly3', 0.3, 1.8],
    ],
    args = shots.flatMap(([f]) => ['-i', `_incoming/film/${f}.webm`]),
    cut = shots.map(
      ([, from, t], i) =>
        `[${i}:v]trim=${from}:${from + t},setpts=PTS-STARTPTS,fps=24,scale=400:300:flags=lanczos,format=gray,eq=contrast=1.45:brightness=0.02,unsharp=5:5:0.7,format=yuv420p,setsar=1[v${i}]`,
    );
  fs.mkdirSync('public/video', { recursive: true });
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', ...args, '-filter_complex'],
    `${cut.join(';')};${shots.map((_, i) => `[v${i}]`).join('')}concat=n=${shots.length}:v=1:a=0[v]`,
    ...['-map', '[v]', '-c:v', 'libx264', '-profile:v', 'main', '-preset', 'veryslow', '-crf', '27', '-g', '24'],
    ...['-movflags', '+faststart', 'public/video/newsreel.mp4'],
  ]);
}

// ---- the band ----
if (what !== 'film') {
  const SR = 22050,
    LENGTH = 31.5,
    out = new Float32Array(SR * LENGTH),
    rnd = () => Math.random() * 2 - 1,
    hz = (n) => {
      const [, name, sharp, octave] = /^([A-G])(b?)(\d)$/.exec(n);
      return (
        440 *
        2 ** (({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[name] - (sharp ? 1 : 0) + 12 * (octave - 4) - 9) / 12)
      );
    };
  // Brass gets brighter the harder it is blown: every overtone follows the loudness.
  const brass = (note, t, len, vol = 1, bright = 1) => {
    const f = hz(note) * (1 + rnd() * 0.002),
      n0 = Math.floor(t * SR),
      n = Math.floor((len + 0.09) * SR),
      H = Math.min(14, Math.floor(3900 / f));
    for (let i = 0; i < n && n0 + i < out.length; i++) {
      const s = i / SR,
        e =
          Math.min(1, s / 0.028) * (0.72 + 0.28 * Math.exp(-s * 7)) * Math.min(1, Math.max(0, (len + 0.08 - s) / 0.08)),
        p = 2 * Math.PI * f * s + 0.09 * Math.sin(2 * Math.PI * 5.4 * s) * Math.min(1, s * 2);
      let y = 0;
      for (let h = 1; h <= H; h++) y += (Math.sin(p * h) / h ** 0.75) * Math.exp(-(h * f) / (900 + 2300 * bright * e));
      out[n0 + i] += y * e * vol * 0.16;
    }
  };
  const drum = (t, vol, len, tone) => {
    const n0 = Math.floor(t * SR);
    let low = 0;
    for (let i = 0; i < len * SR * 5 && n0 + i < out.length; i++) {
      const s = i / SR,
        r = rnd();
      low += (r - low) * 0.35;
      out[n0 + i] +=
        ((r - low) * (1 - tone) + Math.sin(2 * Math.PI * (70 + 60 * Math.exp(-s * 30)) * s) * tone) *
        Math.exp(-s / len) *
        vol;
    }
  };
  const chord = (notes, t, len, vol, bright) => notes.forEach((n) => brass(n, t, len, vol, bright));

  // the fanfare
  const F3 = [
    [0.1, 0.09, ['Bb4', 'F4', 'D4']],
    [0.22, 0.09, ['Bb4', 'F4', 'D4']],
    [0.34, 0.09, ['Bb4', 'F4', 'D4']],
    [0.46, 0.46, ['D5', 'Bb4', 'F4']],
    [0.98, 0.09, ['D5', 'Bb4', 'F4']],
    [1.1, 0.09, ['D5', 'Bb4', 'F4']],
    [1.22, 0.09, ['D5', 'Bb4', 'F4']],
    [1.34, 0.46, ['F5', 'D5', 'Bb4']],
    [1.86, 0.1, ['F5', 'C5', 'A4']],
    [1.98, 0.1, ['G5', 'D5', 'Bb4']],
    [2.1, 0.1, ['A5', 'Eb5', 'C5']],
    [2.22, 1.15, ['Bb5', 'F5', 'D5', 'Bb4']],
  ];
  for (const [t, len, notes] of F3) chord(notes, t, len, 0.75, 1.3);
  for (const t of [0.46, 1.34, 2.22]) {
    brass('Bb2', t, 0.4, 1.1);
    drum(t, 0.8, 0.12, 0.9);
  }
  for (let t = 1.4; t < 2.2; t += 0.045) drum(t, 0.1 + (t - 1.4) * 0.35, 0.02, 0.1);
  drum(2.22, 0.5, 0.5, 0);

  // the march: two beats to the bar, one bar a second
  const T0 = 3.6,
    TUNE = [
      'D5 .25 F5 .25 F5 .5',
      'Bb5 .5 F5 .5',
      'G5 .25 A5 .25 G5 .5',
      'F5 1',
      'C5 .25 Eb5 .25 Eb5 .5',
      'A5 .5 Eb5 .5',
      'D5 .25 C5 .25 Bb4 .25 C5 .25',
      'D5 1',
      'D5 .25 F5 .25 F5 .5',
      'Bb5 .5 F5 .5',
      'G5 .25 Bb5 .25 A5 .25 G5 .25',
      'F5 1',
      'Eb5 .25 G5 .25 F5 .25 Eb5 .25',
      'D5 .5 F5 .5',
      'C5 .25 D5 .25 C5 .5',
      'Bb4 1',
    ],
    HARMONY = [0, 0, 1, 0, 2, 2, 2, 0, 0, 0, 1, 0, 1, 0, 2, 0],
    LOW = [
      ['Bb2', 'F2'],
      ['Eb3', 'Bb2'],
      ['F2', 'C3'],
    ],
    HIGH = [
      ['D4', 'F4', 'Bb4'],
      ['Eb4', 'G4', 'Bb4'],
      ['C4', 'Eb4', 'A4'],
    ];
  for (let bar = 0; bar < 25; bar++) {
    const t = T0 + bar,
      h = HARMONY[bar % 16];
    for (const b of [0, 1]) {
      brass(LOW[h][b], t + b * 0.5, 0.2, 0.75, 0.7);
      chord(HIGH[h], t + b * 0.5 + 0.25, 0.09, 0.2, 0.8);
      drum(t + b * 0.5, 0.42, 0.09, 0.95);
      drum(t + b * 0.5 + 0.25, 0.2, 0.035, 0.1);
      if (bar % 4 === 3) for (let i = 0; i < 4; i++) drum(t + b * 0.5 + i * 0.0625, 0.12, 0.02, 0.1);
    }
    const w = TUNE[bar % 16].split(' ');
    let at = t;
    for (let i = 0; i < w.length; i += 2) {
      brass(w[i], at, Number(w[i + 1]) * 0.82, 0.52, 1);
      at += Number(w[i + 1]);
    }
  }
  chord(['Bb5', 'F5', 'D5', 'Bb4'], T0 + 25, 0.16, 0.7, 1.3);
  chord(['Bb5', 'F5', 'D5', 'Bb4', 'Bb2'], T0 + 25.5, 1.5, 0.75, 1.3);
  drum(T0 + 25.5, 0.55, 0.5, 0);
  drum(T0 + 25.5, 0.9, 0.14, 0.95);

  // the age of the film: it does not run quite evenly, and it is scratched
  const worn = new Float32Array(out.length);
  for (let i = 0; i < worn.length; i++) {
    const s = i / SR,
      p = i + SR * (0.0016 * Math.sin(2 * Math.PI * 0.8 * s) + 0.00022 * Math.sin(2 * Math.PI * 7.3 * s)),
      j = Math.max(0, Math.floor(p)),
      y = out[j] + ((out[j + 1] ?? 0) - out[j]) * (p - j);
    worn[i] = Math.tanh(y * 1.5) * 0.62 + rnd() * 0.012;
  }
  for (let k = 0; k < LENGTH * 13; k++) {
    const p = Math.floor(Math.random() * (worn.length - 60)),
      v = 0.08 + 0.3 * Math.random() ** 2;
    for (let i = 0; i < 40; i++) worn[p + i] += rnd() * v * Math.exp(-i / 7);
  }
  const r = spawnSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-'],
      ...['-af', 'highpass=f=230,lowpass=f=4100,aecho=0.9:0.5:23|41:0.22|0.14,loudnorm=I=-17:TP=-2', '-ar', '44100'],
      ...['-b:a', '56k', 'public/audio/sfx/newsreel.mp3'],
    ],
    { input: Buffer.from(worn.buffer) },
  );
  if (r.status) console.log(String(r.stderr));
}
for (const f of ['public/video/newsreel.mp4', 'public/audio/sfx/newsreel.mp3'])
  console.log(
    f,
    (fs.statSync(f).size / 1e3).toFixed(0),
    'KB',
    String(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])).trim(),
    's',
  );
