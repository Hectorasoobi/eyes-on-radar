import { spawnSync } from 'node:child_process';
export const SR = 44100;
export function decode(file, { ss = 0, t = 0 } = {}) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      ...(ss ? ['-ss', ss] : []),
      ...(t ? ['-t', t] : []),
      '-i',
      file,
      '-ac',
      1,
      '-ar',
      SR,
      '-f',
      'f32le',
      '-',
    ],
    { maxBuffer: 1 << 30 },
  );
  if (r.status) throw new Error(file + ': ' + r.stderr);
  const b = r.stdout;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));
}
export function normalize(x, peak = 0.89) {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}
// Overlap the tail onto the head so the loop point is inaudible.
export function loopify(x, fade = 0.6) {
  const f = Math.min(Math.floor(fade * SR), x.length >> 2),
    n = x.length - f,
    y = x.slice(0, n);
  for (let i = 0; i < f; i++) {
    const a = i / f;
    y[i] = x[i] * Math.sqrt(a) + x[n + i] * Math.sqrt(1 - a);
  }
  return y;
}
export function encode(x, out, { af = '', kbps = 80 } = {}) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'f32le',
      '-ac',
      1,
      '-ar',
      SR,
      '-i',
      '-',
      ...(af ? ['-af', af] : []),
      '-ac',
      1,
      '-ar',
      SR,
      '-c:a',
      'libmp3lame',
      '-b:a',
      kbps + 'k',
      out,
    ],
    { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 28 },
  );
  if (r.status) throw new Error(out + ': ' + r.stderr);
}
export const rms = (x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
// Integrated loudness (LUFS) of a buffer after a filter chain.
export function loudness(x, af) {
  const r = spawnSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-nostats',
        '-f',
        'f32le',
        '-ar',
        String(SR),
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-af',
        `${af},ebur128=framelog=quiet`,
        '-f',
        'null',
        '-',
      ],
      { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 28 },
    ),
    m = /I:\s+(-?[\d.]+) LUFS/.exec(String(r.stderr));
  return m ? Number(m[1]) : -17;
}
