// Sound: buses, seamless loops, positioned one-shots and voices with a loudness meter for lip sync.
import { get } from '../core/loader.js';
const base = import.meta.env.BASE_URL + 'audio/';
let ac,
  master,
  muffle,
  bus = {},
  LEVEL = { amb: 0.8, sfx: 1, voice: 1.15, music: 0.7, ui: 0.8 },
  talk = 0;
const cache = new Map(),
  loops = new Map(),
  raw = new Map(),
  file = (id) => {
    if (!raw.has(id)) raw.set(id, get(base + id + '.mp3'));
    return raw.get(id);
  };
export const audio = {
  get ready() {
    return !!ac;
  },
  get time() {
    return ac?.currentTime ?? 0;
  },
  volume: 1,
  unlock() {
    if (ac) {
      ac.resume();
      return;
    }
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = audio.volume;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    /* this node also makes everything about 6 dB louder; the second one only catches the peaks, so explosions do not crackle */ const lim =
      ac.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.09;
    muffle = ac.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 21000;
    muffle.Q.value = 0.3;
    muffle.connect(comp).connect(lim).connect(master).connect(ac.destination);
    for (const [k, v] of Object.entries(LEVEL)) {
      bus[k] = ac.createGain();
      bus[k].gain.value = v;
      bus[k].connect(k === 'ui' ? comp : muffle);
    }
    bus.voice.disconnect();
    bus.voice.connect(muffle);
    // the loudspeaker of a small radio, for records that have not been through one yet
    const top = ac.createBiquadFilter();
    bus.radio = ac.createBiquadFilter();
    bus.radio.type = 'highpass';
    bus.radio.frequency.value = 170;
    top.type = 'lowpass';
    top.frequency.value = 5200;
    bus.radio.connect(top).connect(bus.music);
  },
  setVolume(v) {
    audio.volume = v;
    if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.05);
  },
  pause(on) {
    if (ac) on ? ac.suspend() : ac.resume();
  },
  // Ears after an explosion: 1 = clear, 0 = under water.
  clear(k, t = 0.1) {
    if (muffle) muffle.frequency.setTargetAtTime(220 * Math.pow(95, k), ac.currentTime, t);
  },
  // Everything but the sounds of the paper goes far away while a report is on the table.
  hush(on) {
    for (const [k, v] of Object.entries(LEVEL)) if (k !== 'ui') audio.busVol(k, v * (on ? 0.22 : 1), 0.12);
    audio.clear(on ? 0.12 : 1, 0.12);
  },
  busVol(k, v, t = 0.3) {
    bus[k]?.gain.setTargetAtTime(v, ac.currentTime, t);
  },
  load(id) {
    if (!cache.has(id))
      cache.set(
        id,
        file(id)
          .then((b) => {
            raw.delete(id);
            if (!ac)
              return new Promise((ok) => {
                const t = setInterval(() => {
                  if (ac) {
                    clearInterval(t);
                    ok(ac.decodeAudioData(b));
                  }
                }, 80);
              });
            return ac.decodeAudioData(b);
          })
          .catch((e) => {
            console.warn('sound missing', id, e.message);
            return null;
          }),
      );
    return cache.get(id);
  },
  // A sound that is worked out here instead of being loaded: fill writes t seconds of samples.
  make(id, t, fill) {
    if (!ac || cache.has(id)) return;
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * t), ac.sampleRate);
    fill(b.getChannelData(0), ac.sampleRate);
    cache.set(id, Promise.resolve(b));
  },
  preload(...ids) {
    ids.forEach((i) => audio.load(i));
  },
  // Fetches every sound of the mission ahead of time, one after another, so a lost connection cannot silence it.
  async stock(voices) {
    try {
      const L = JSON.parse(new TextDecoder().decode(await get(base + 'manifest.json')))
        .map((e) => e.file.slice(6, -4))
        .filter((id) => !/applause|titan_step|rock_fall/.test(id));
      for (const id of [...voices, ...L]) if (!cache.has(id)) await file(id).catch(() => raw.delete(id));
    } catch (e) {
      console.info('sounds load when needed:', e.message);
    }
  },
  listen(cam) {
    if (!ac) return;
    const L = ac.listener,
      e = cam.matrixWorld.elements,
      set = (p, v) => p.setTargetAtTime(v, ac.currentTime, 0.02);
    if (L.positionX) {
      set(L.positionX, e[12]);
      set(L.positionY, e[13]);
      set(L.positionZ, e[14]);
      set(L.forwardX, -e[8]);
      set(L.forwardY, -e[9]);
      set(L.forwardZ, -e[10]);
      set(L.upX, e[4]);
      set(L.upY, e[5]);
      set(L.upZ, e[6]);
    } else {
      L.setPosition(e[12], e[13], e[14]);
      L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
    }
  },
  panner(at, ref = 1.6, hrtf = false) {
    const p = ac.createPanner();
    p.panningModel = hrtf ? 'HRTF' : 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.15;
    p.maxDistance = 400;
    const set = (v) => {
      p.positionX.value = v.x;
      p.positionY.value = v.y;
      p.positionZ.value = v.z;
    };
    set(at);
    p.move = set;
    return p;
  },
  // One sound, now. at: world position (optional). Returns a handle with stop().
  // cut: everything above this many Hz is lost on the way. swell: it grows for so many seconds and then breaks off.
  play(
    id,
    {
      vol = 1,
      rate = 1,
      at = null,
      ref = 2,
      to = 'sfx',
      delay = 0,
      offset = 0,
      dur,
      fadeIn = 0,
      cut = 0,
      swell = 0,
    } = {},
  ) {
    const h = {
      stop(t = 0.15) {
        h.dead = true;
        if (h.g) {
          h.g.gain.setTargetAtTime(0, ac.currentTime, t / 3);
          h.s.stop(ac.currentTime + t + 0.1);
        }
      },
      vol(v, t = 0.1) {
        h.want = v;
        h.g?.gain.setTargetAtTime(v, ac.currentTime, t);
      },
      rate(r) {
        if (h.s) h.s.playbackRate.setTargetAtTime(r, ac.currentTime, 0.08);
      },
    };
    if (!ac) return h;
    audio.load(id).then((b) => {
      if (!b || h.dead) return;
      const s = ac.createBufferSource(),
        g = ac.createGain();
      s.buffer = b;
      s.playbackRate.value = rate;
      g.gain.value = fadeIn ? 0 : (h.want ?? vol);
      if (fadeIn) g.gain.setTargetAtTime(vol, ac.currentTime, fadeIn / 3);
      if (swell) {
        const T = ac.currentTime + delay;
        g.gain.setValueAtTime(vol * 0.04, T);
        g.gain.exponentialRampToValueAtTime(vol, T + swell);
        g.gain.setTargetAtTime(0, T + swell, 0.012);
        dur = (swell + 0.1) * rate;
      }
      if (cut && cut < 15000) {
        const far = ac.createBiquadFilter();
        far.type = 'lowpass';
        far.frequency.value = cut;
        far.Q.value = 0.4;
        s.connect(far).connect(g);
      } else s.connect(g);
      if (at) {
        h.pan = audio.panner(at, ref);
        g.connect(h.pan).connect(bus[to]);
      } else g.connect(bus[to]);
      s.start(ac.currentTime + delay, offset, dur);
      h.s = s;
      h.g = g;
    });
    return h;
  },
  // Endless sound. The end is folded into the beginning, so there is no gap or click.
  loop(id, { vol = 1, rate = 1, at = null, ref = 3, to = 'amb', fade = 1.2, seamless = true } = {}) {
    const h = {
      v: vol,
      r: rate,
      set(v, t = 0.6) {
        h.v = v;
        h.g?.gain.setTargetAtTime(v, ac.currentTime, t / 3);
        return h;
      },
      rate(r, t = 0.08) {
        h.r = r;
        h.s?.playbackRate.setTargetAtTime(r, ac.currentTime, t);
        return h;
      },
      move(p) {
        h.pan?.move(p);
      },
      stop(t = 0.8) {
        h.dead = true;
        if (h.g) {
          h.g.gain.setTargetAtTime(0, ac.currentTime, t / 3);
          h.s.stop(ac.currentTime + t + 0.2);
        }
      },
    };
    if (!ac) return h;
    audio.load(id).then((b) => {
      if (!b || h.dead) return;
      if (seamless && !b.folded) {
        const F = Math.min(Math.floor(b.sampleRate * 0.5), Math.floor(b.length / 4)),
          n = b.length - F,
          o = ac.createBuffer(b.numberOfChannels, n, b.sampleRate);
        for (let c = 0; c < b.numberOfChannels; c++) {
          const S = b.getChannelData(c),
            D = o.getChannelData(c);
          D.set(S.subarray(0, n));
          for (let i = 0; i < F; i++) {
            const k = i / F;
            D[i] = S[i] * Math.sqrt(k) + S[n + i] * Math.sqrt(1 - k);
          }
        }
        o.folded = true;
        cache.set(id, Promise.resolve(o));
        b = o;
      }
      const s = ac.createBufferSource(),
        g = ac.createGain();
      s.buffer = b;
      s.loop = true;
      s.playbackRate.value = h.r;
      g.gain.value = 0;
      g.gain.setTargetAtTime(h.v, ac.currentTime, fade / 3);
      s.connect(g);
      if (at) {
        h.pan = audio.panner(at, ref);
        g.connect(h.pan).connect(bus[to]);
      } else g.connect(bus[to]);
      s.start(0, Math.random() * b.duration);
      h.s = s;
      h.g = g;
    });
    return h;
  },
  // Which background loops are heard and how loud. Everything else fades out.
  ambience(want, t = 1.6) {
    for (const [k, v] of Object.entries(want)) {
      if (!loops.has(k)) {
        if (v > 0) loops.set(k, audio.loop('amb/' + k, { vol: v, fade: t }));
      } else if (loops.get(k).v !== v) loops.get(k).set(v, t);
    }
    for (const [k, h] of loops) if (!(k in want) && h.v !== 0) h.set(0, t);
  },
  silence() {
    audio.score(null, { fadeOut: 0.5 });
    for (const h of loops.values()) h.stop(0.4);
    loops.clear();
  },
  // Film music: one track at a time, cross-faded, quieter while someone speaks. loop: [from, to] in seconds.
  score(id, { vol = 0.45, from = 0, loop = null, fadeIn = 0.8, fadeOut = 2.5 } = {}) {
    audio.tune?.stop(fadeOut);
    audio.tune = null;
    if (!id || !ac) return;
    const h = {
      stop(t) {
        h.dead = true;
        if (h.g) {
          h.g.gain.setTargetAtTime(0, ac.currentTime, t / 3);
          h.s.stop(ac.currentTime + t * 1.6 + 0.1);
        }
      },
    };
    audio.tune = h;
    audio.load('music/' + id).then((b) => {
      if (!b || h.dead) return;
      const s = ac.createBufferSource(),
        g = ac.createGain();
      s.buffer = b;
      if (loop) {
        s.loop = true;
        s.loopStart = loop[0];
        s.loopEnd = loop[1];
      }
      g.gain.value = 0;
      g.gain.setTargetAtTime(vol, ac.currentTime, fadeIn / 3);
      s.connect(g).connect(bus.music);
      s.start(0, from);
      h.s = s;
      h.g = g;
    });
  },
  // A spoken line; music and background step back while it lasts. Returns { dur, level(), stop() } once the sound has started.
  async voice(id, { at = null, vol = 1, ref = 2.6 } = {}) {
    const b = ac ? await audio.load('vo/' + id) : null;
    if (!b) return { dur: 0, level: () => 0, move() {}, stop() {} };
    const s = ac.createBufferSource(),
      g = ac.createGain(),
      an = ac.createAnalyser(),
      d = new Float32Array(512);
    an.fftSize = 512;
    s.buffer = b;
    g.gain.value = vol;
    s.connect(an);
    s.connect(g);
    let pan;
    if (at) {
      pan = audio.panner(at, ref, true);
      g.connect(pan).connect(bus.voice);
    } else g.connect(bus.voice);
    s.start();
    talk++;
    audio.busVol('music', 0.3, 0.15);
    audio.busVol('amb', 0.48, 0.15);
    s.onended = () => {
      if (!--talk) {
        audio.busVol('music', 0.7, 1.6);
        audio.busVol('amb', 0.8, 1.1);
      }
    };
    return {
      dur: b.duration,
      move: (p) => pan?.move(p),
      level() {
        an.getFloatTimeDomainData(d);
        let e = 0;
        for (const x of d) e += x * x;
        return (
          1 - Math.exp(-Math.sqrt(e / d.length) * 5.2)
        ); /* soft limit: nobody opens the mouth all the way for a loud word */
      },
      stop(k = 0.04) {
        g.gain.setTargetAtTime(0, ac.currentTime, k);
        s.stop(ac.currentTime + k * 5);
      },
    };
  },
  // Footsteps: the recording holds several steps; find where each one starts, then play them in random order.
  async step(vol = 0.5, wood = false, rate = 1) {
    const b = await audio.load('sfx/step_metal');
    if (!b || !ac) return;
    if (!b.steps) {
      const d = b.getChannelData(0),
        w = Math.floor(b.sampleRate * 0.01),
        e = [];
      for (let i = 0; i + w < d.length; i += w) {
        let s = 0;
        for (let j = 0; j < w; j++) s += d[i + j] ** 2;
        e.push(Math.sqrt(s / w));
      }
      const top = Math.max(...e);
      b.steps = [];
      for (let i = 2, last = -99; i < e.length; i++)
        if (e[i] > top * 0.3 && e[i] > e[i - 2] * 1.8 && i - last > 22) {
          b.steps.push(Math.max(0, i * 0.01 - 0.02));
          last = i;
        }
      if (!b.steps.length) b.steps = [0];
    }
    let i;
    do i = Math.floor(Math.random() * b.steps.length);
    while (b.steps.length > 1 && i === b.lastStep);
    b.lastStep = i;
    const s = ac.createBufferSource(),
      g = ac.createGain(),
      f = ac.createBiquadFilter();
    s.buffer = b;
    s.playbackRate.value = rate * (0.92 + Math.random() * 0.14) * (wood ? 0.72 : 1);
    f.type = 'lowpass';
    f.frequency.value = wood ? 900 : 3600;
    g.gain.value = vol * (0.8 + Math.random() * 0.3);
    g.gain.setTargetAtTime(0, ac.currentTime + 0.26, 0.05);
    s.connect(f).connect(g).connect(bus.sfx);
    s.start(0, b.steps[i], 0.5);
  },
  // Small synthesised sounds.
  tone({
    f = 440,
    f2 = f,
    t = 0.2,
    vol = 0.2,
    type = 'sine',
    at = null,
    ref,
    to = 'sfx',
    attack = 0.005,
    delay = 0,
  } = {}) {
    if (!ac) return;
    const o = ac.createOscillator(),
      g = ac.createGain(),
      n = ac.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(f, n);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), n + t);
    g.gain.setValueAtTime(0, n);
    g.gain.linearRampToValueAtTime(vol, n + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, n + t);
    o.connect(g);
    if (at) g.connect(audio.panner(at, ref)).connect(bus[to]);
    else g.connect(bus[to]);
    o.start(n);
    o.stop(n + t + 0.05);
  },
  noise({
    t = 0.3,
    f = 800,
    q = 0.7,
    vol = 0.3,
    type = 'bandpass',
    f2 = f,
    to = 'sfx',
    attack = 0.01,
    at = null,
    ref,
    delay = 0,
    swell,
  } = {}) {
    if (!ac) return;
    const n = Math.floor(ac.sampleRate * t),
      b = ac.createBuffer(1, n, ac.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(),
      fl = ac.createBiquadFilter(),
      g = ac.createGain(),
      T = ac.currentTime + delay;
    s.buffer = b;
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, T);
    fl.frequency.exponentialRampToValueAtTime(f2, T + t);
    if (swell) {
      g.gain.setValueAtTime(vol * 0.02, T);
      g.gain.exponentialRampToValueAtTime(vol, T + t);
    } else {
      g.gain.setValueAtTime(0, T);
      g.gain.linearRampToValueAtTime(vol, T + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, T + t);
    }
    s.connect(fl).connect(g);
    if (at) g.connect(audio.panner(at, ref)).connect(bus[to]);
    else g.connect(bus[to]);
    s.start(T);
  },
  // A plucked string (Karplus-Strong), for the ukulele.
  pluck(f, delay = 0, vol = 0.35, at = null) {
    if (!ac) return;
    const sr = ac.sampleRate,
      n = Math.floor(sr * 1.6),
      b = ac.createBuffer(1, n, sr),
      d = b.getChannelData(0),
      N = Math.round(sr / f),
      r = new Float32Array(N).map(() => Math.random() * 2 - 1);
    for (let i = 0, k = 0; i < n; i++) {
      d[i] = r[k];
      const j = (k + 1) % N;
      r[k] = (r[k] + r[j]) * 0.497;
      k = j;
    }
    const s = ac.createBufferSource(),
      g = ac.createGain();
    s.buffer = b;
    g.gain.value = vol;
    s.connect(g);
    if (at) g.connect(audio.panner(at)).connect(bus.sfx);
    else g.connect(bus.sfx);
    s.start(ac.currentTime + delay);
  },
};
