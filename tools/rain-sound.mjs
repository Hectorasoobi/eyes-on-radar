// Makes public/audio/amb/rain.mp3: rain on steel and glass, out of filtered noise and thousands of small drops. Usage: node tools/rain-sound.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const RATE = 44100,
  SECONDS = 14,
  N = RATE * SECONDS,
  L = new Float32Array(N),
  R = new Float32Array(N);
let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

// The steady hiss: noise between about 900 and 7000 Hz that swells a little in the wind.
for (const [out, phase] of [
  [L, 0],
  [R, 1.7],
]) {
  let low = 0,
    high = 0,
    prev = 0;
  for (let i = 0; i < N; i++) {
    const t = i / RATE,
      white = rnd() * 2 - 1,
      wind =
        1 +
        0.22 * Math.sin((2 * Math.PI * 2 * t) / SECONDS + phase) +
        0.1 * Math.sin((2 * Math.PI * 7 * t) / SECONDS + phase * 2);
    low += (white - low) * 0.52;
    high = 0.88 * (high + low - prev);
    prev = low;
    out[i] += high * 0.2 * wind;
  }
}
// Single drops: very short ringing taps, most of them faint, a few close by.
for (let k = 0; k < SECONDS * 420; k++) {
  const at = Math.floor(rnd() * N),
    near = rnd() ** 7,
    level = 0.02 + 0.3 * near,
    pitch = 900 + 4200 * rnd() * (1 - 0.5 * near),
    decay = 0.0016 + 0.006 * rnd(),
    pan = rnd(),
    length = Math.floor(decay * 6 * RATE);
  for (let j = 0; j < length; j++) {
    const t = j / RATE,
      s = level * Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t / decay),
      i = (at + j) % N;
    L[i] += s * Math.sqrt(1 - pan);
    R[i] += s * Math.sqrt(pan);
  }
}
const pcm = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32000), i * 4);
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32000), i * 4 + 2);
}
const raw = path.join(os.tmpdir(), 'eor-rain.pcm');
fs.writeFileSync(raw, pcm);
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-f',
  's16le',
  '-ar',
  String(RATE),
  '-ac',
  '2',
  '-i',
  raw,
  '-af',
  'equalizer=f=350:t=q:w=0.8:g=5,loudnorm=I=-20:TP=-2:LRA=7',
  '-ar',
  '44100',
  '-b:a',
  '96k',
  'public/audio/amb/rain.mp3',
]);
fs.unlinkSync(raw);
console.log('rain.mp3', (fs.statSync('public/audio/amb/rain.mp3').size / 1024).toFixed(0) + ' KB');
