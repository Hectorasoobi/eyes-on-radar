// Acoustics for spoken lines: steel-corridor reverb, loudspeaker, radio, boatswain's pipe.
import { SR, encode, normalize, loudness } from '../audio-lib.mjs';
let s = 5;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
const buf = (t) => new Float32Array(Math.floor(t * SR));
const band = (x, lo, hi) => {
  let a = 0,
    b = 0,
    y = new Float32Array(x.length);
  const kl = 1 - Math.exp((-2 * Math.PI * hi) / SR),
    kh = 1 - Math.exp((-2 * Math.PI * lo) / SR);
  for (let i = 0; i < x.length; i++) {
    a += kl * (x[i] - a);
    b += kh * (a - b);
    y[i] = a - b;
  }
  return y;
};
// Impulse response: early slaps off steel walls plus a decaying metallic tail.
function impulse(len, decay, lo, hi, taps) {
  const x = buf(len);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = rnd() * Math.exp(-t / decay) * Math.min(1, t * 90) * 0.5;
  }
  const y = band(x, lo, hi);
  for (const [t, g] of taps) y[Math.floor(t * SR)] += g;
  for (const [f, g, d] of [
    [212, 0.012, 0.25],
    [347, 0.01, 0.2],
    [523, 0.008, 0.16],
    [811, 0.005, 0.12],
  ])
    for (let i = 0; i < y.length; i++) y[i] += g * Math.sin((2 * Math.PI * f * i) / SR) * Math.exp(-i / SR / d);
  return y;
}
const IR = {
  pa: impulse(1.3, 0.3, 220, 3600, [
    [0.017, 1.1],
    [0.031, -0.8],
    [0.055, 0.7],
    [0.088, 0.5],
    [0.13, 0.4],
  ]),
  room: impulse(0.5, 0.1, 180, 5200, [
    [0.006, 0.8],
    [0.011, -0.6],
    [0.019, 0.45],
  ]),
  titan: impulse(3.2, 0.8, 60, 2200, [
    [0.21, 2.2],
    [0.47, 1.4],
    [0.83, 0.8],
  ]),
};
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let L = 2; L <= n; L <<= 1) {
    const a = ((inv ? 2 : -2) * Math.PI) / L,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let i = 0; i < n; i += L) {
      let r = 1,
        m = 0;
      for (let k = 0; k < L / 2; k++) {
        const p = i + k,
          q = p + L / 2,
          tr = re[q] * r - im[q] * m,
          ti = re[q] * m + im[q] * r;
        re[q] = re[p] - tr;
        im[q] = im[p] - ti;
        re[p] += tr;
        im[p] += ti;
        const nr = r * wr - m * wi;
        m = r * wi + m * wr;
        r = nr;
      }
    }
  }
  if (inv)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}
function conv(x, h) {
  const n = 1 << Math.ceil(Math.log2(x.length + h.length)),
    a = new Float64Array(n),
    b = new Float64Array(n),
    c = new Float64Array(n),
    d = new Float64Array(n);
  a.set(x);
  c.set(h);
  fft(a, b);
  fft(c, d);
  for (let i = 0; i < n; i++) {
    const r = a[i] * c[i] - b[i] * d[i];
    b[i] = a[i] * d[i] + b[i] * c[i];
    a[i] = r;
  }
  fft(a, b, true);
  return Float32Array.from(a.subarray(0, x.length + h.length));
}
const wet = (x, h, g) => {
  const w = conv(x, h),
    e =
      Math.sqrt(x.reduce((q, v) => q + v * v, 0) / x.length) /
      (Math.sqrt(w.reduce((q, v) => q + v * v, 0) / x.length) || 1),
    y = new Float32Array(w.length);
  for (let i = 0; i < y.length; i++) y[i] = (x[i] || 0) + w[i] * e * g;
  return y;
};
// Boatswain's call: low note, slide up, trill, fall.
export function pipe() {
  let ph = 0;
  const T = 2.5,
    x = buf(T);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    let f =
      t < 0.45
        ? 1720
        : t < 0.7
          ? 1720 + ((t - 0.45) / 0.25) * 900
          : t < 1.9
            ? 2620 + (t > 1.1 ? 55 * Math.sign(Math.sin(2 * Math.PI * 17 * t)) : 0)
            : 2620 - ((t - 1.9) / 0.6) * 880;
    f *= 1 + 0.003 * rnd();
    ph += (2 * Math.PI * f) / SR;
    const env = Math.min(1, t * 25) * Math.min(1, (T - t) * 9);
    x[i] = (Math.sin(ph) + 0.22 * Math.sin(2 * ph) + 0.08 * Math.sin(3 * ph) + rnd() * 0.05) * env * 0.42;
  }
  return x;
}
const trim = (x) => {
  let a = 0,
    b = x.length;
  const w = 480,
    e = (i) => {
      let r = 0;
      for (let k = i; k < i + w && k < x.length; k++) r += x[k] ** 2;
      return Math.sqrt(r / w);
    };
  while (a < b - w && e(a) < 0.012) a += w;
  while (b > a + w && e(b - w) < 0.01) b -= w;
  return x.slice(Math.max(0, a - w * 2), Math.min(x.length, b + w * 3));
};
const slow = (x, r) => {
  const y = new Float32Array(Math.floor(x.length / r));
  for (let i = 0; i < y.length; i++) {
    const p = i * r,
      j = Math.floor(p);
    y[i] = x[j] + ((x[j + 1] ?? 0) - x[j]) * (p - j);
  }
  return y;
};
export function mixLine(l, raw, out) {
  let x = normalize(trim(Float32Array.from(raw))),
    af;
  if (l.fx === 'pa') {
    const lead = l.pipe ? pipe() : buf(0.05),
      y = new Float32Array(
        Math.floor(0.12 * SR) + lead.length + Math.floor((l.pipe ? 0.35 : 0) * SR) + x.length + Math.floor(0.1 * SR),
      );
    y.set(lead, Math.floor(0.12 * SR));
    y.set(x, y.length - x.length - Math.floor(0.1 * SR));
    const c = Math.floor(0.03 * SR);
    for (let i = 0; i < 260; i++) {
      y[c + i] += rnd() * 0.5 * Math.exp(-i / 40);
      y[y.length - 400 + i] += rnd() * 0.35 * Math.exp(-i / 40);
    }
    for (let i = 0; i < y.length; i++)
      y[i] = Math.tanh((y[i] + rnd() * 0.004 + 0.006 * Math.sin((2 * Math.PI * 120 * i) / SR)) * 2.1) * 0.6;
    x = wet(band(band(y, 330, 3400), 260, 3800), IR.pa, 0.55);
    af = 'equalizer=f=1400:t=q:w=1.1:g=4,acompressor=threshold=0.1:ratio=4:makeup=2,LEVEL-17';
  } else if (l.fx === 'radio') {
    const p = Math.floor(0.14 * SR),
      y = new Float32Array(x.length + p * 2);
    y.set(x, p);
    let q = 0;
    for (let i = 0; i < y.length; i++) {
      q += 0.0004 * (rnd() - q * 0.2);
      const fade = 0.88 + 0.12 * Math.sin((i / SR) * 2.3 + 1);
      y[i] = Math.tanh(y[i] * 2.8 * fade) * 0.55 + rnd() * (0.03 + 0.02 * Math.abs(q));
    }
    for (let i = 0; i < 500; i++) y[i] += rnd() * 0.3 * Math.exp(-i / 90);
    x = band(band(y, 480, 2700), 420, 3000);
    af = 'equalizer=f=1700:t=q:w=1.4:g=4,acompressor=threshold=0.08:ratio=6:makeup=3,LEVEL-16';
  } else if (l.fx === 'phone') {
    // a long line in 1942, held to the ear: narrow, a little too loud, humming and crackling
    const p = Math.floor(0.2 * SR),
      y = new Float32Array(x.length + p * 2);
    y.set(x, p);
    for (let i = 0; i < y.length; i++)
      y[i] = Math.tanh(y[i] * 2.6) * 0.5 + rnd() * 0.01 + 0.012 * Math.sin((2 * Math.PI * 180 * i) / SR);
    for (let n = Math.floor((y.length / SR) * 7); n > 0; n--) {
      const at = Math.floor(Math.random() * (y.length - 60)),
        k = 0.08 + 0.2 * Math.random();
      for (let i = 0; i < 40; i++) y[at + i] += rnd() * k * Math.exp(-i / 8);
    }
    x = band(band(y, 420, 2900), 330, 3300);
    af = 'equalizer=f=1300:t=q:w=1.3:g=5,acompressor=threshold=0.1:ratio=5:makeup=2,LEVEL-17';
  } else if (l.fx === 'tv') {
    // an old film on an old television: a narrow band, a slow wobble, dust and scratches
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 2.2 * (0.94 + 0.06 * Math.sin((i / SR) * 9))) * 0.6 + rnd() * 0.012;
    for (let n = Math.floor((x.length / SR) * 14); n > 0; n--) {
      const p = Math.floor(Math.random() * (x.length - 60)),
        k = 0.1 + 0.25 * Math.random();
      for (let i = 0; i < 50; i++) x[p + i] += rnd() * k * Math.exp(-i / 9);
    }
    x = wet(band(band(x, 300, 3600), 240, 4200), IR.room, 0.16);
    af = 'equalizer=f=1500:t=q:w=1.2:g=3,acompressor=threshold=0.1:ratio=4:makeup=2,LEVEL-17';
  } else if (l.fx === 'titan') {
    x = wet(slow(x, 0.83), IR.titan, 0.24);
    af = 'bass=g=6:f=110,treble=g=6:f=2600,acompressor=threshold=0.1:ratio=4:makeup=2,LEVEL-14';
  } else if (l.fx === 'open') {
    const n = buf(x.length / SR);
    let q = 0;
    for (let i = 0; i < n.length; i++) {
      q += 0.02 * (rnd() - q);
      n[i] = x[i] + q * 0.03;
    }
    x = n;
    af = 'highpass=f=110,treble=g=-1.5:f=5000,acompressor=threshold=0.14:ratio=2.5:makeup=1.5,LEVEL-17';
  } else {
    x = wet(x, IR.room, 0.26);
    af = 'highpass=f=85,acompressor=threshold=0.14:ratio=2.5:makeup=1.5,LEVEL-17';
  }
  // Same loudness for every line: measure, correct, and once more, because the limiter takes a little away.
  const [, chain, aim] = /^(.*),LEVEL(-\d+)$/.exec(af),
    y = normalize(x);
  let gain = 0;
  for (let i = 0; i < 2; i++)
    gain +=
      Number(aim) -
      loudness(y, `${chain},volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=2:release=60:level=disabled`);
  encode(y, out, {
    af: `${chain},volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=2:release=60:level=disabled`,
    kbps: 72,
  });
}
