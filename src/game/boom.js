// What an explosion is made of: the crack, the body, the pressure below it, the echo from the land, and everything that comes down
// again. Far away only the deep part is left, and it comes late: sound needs a second for 340 metres.
import { G } from './game.js';

const BODY = {
  sand: ['sfx/bomb_sand_1', 'sfx/bomb_sand_2'],
  water: ['sfx/bomb_water'],
  steel: ['sfx/bomb_sand_2', 'sfx/bomb_sand_1'],
  air: ['sfx/bomb_sand_2'],
};
export const BOOMS = ['sfx/bomb_sand_1', 'sfx/bomb_sand_2', 'sfx/bomb_water', 'sfx/bomb_fall'];
const pick = (l) => l[Math.floor(Math.random() * l.length)];

// p: where (null = right here). size: 1 = a light bomb. ref: metres at which it is still at full volume.
// wall: 0…1, how much steel is between the ears and the explosion.
export function boom(p, { kind = 'sand', size = 1, vol = 1, ref = 34, wall = 0, late = 2.5 } = {}) {
  const { audio, cam } = G,
    d = p ? cam.position.distanceTo(p) : 0,
    delay = Math.min(late, d / 340),
    close = (1 - wall) / (1 + (d / 60) ** 2),
    at = p,
    k = vol / (1 + wall * 0.6),
    slow = size ** -0.22 * (0.92 + Math.random() * 0.16),
    cut = Math.max(240, (17000 * (1 - wall) ** 3) / (1 + d / 55) + 420 * wall);
  if (close > 0.12)
    audio.noise({ t: 0.1, f: 2600, q: 0.3, vol: 0.75 * k * close, type: 'highpass', attack: 0.001, at, ref, delay });
  audio.play(pick(BODY[kind]), { vol: 1.05 * k, rate: slow, at, ref, delay, cut });
  if (kind === 'steel') audio.play('sfx/torpedo_hit', { vol: 0.9 * k, rate: 0.95 * slow, at, ref, delay, cut });
  if (kind === 'air') audio.play('sfx/explosion_air', { vol: 0.9 * k, rate: slow, at, ref, delay, cut });
  // the blow in the chest: one part small loudspeakers can still give, one that only big ones know
  audio.tone({ f: 190 * slow, f2: 48, t: 0.24, vol: 0.6 * k, at, ref, delay, attack: 0.002 });
  audio.tone({ f: 70 * slow, f2: 25, t: 1.1 * size ** 0.3, vol: 0.9 * k, at, ref, delay, attack: 0.006 });
  // it rolls back from the hills
  audio.play(pick(BODY[kind]), {
    vol: 0.26 * k,
    rate: 0.72 * slow,
    at,
    ref: ref * 1.6,
    delay: delay + 0.5,
    cut: Math.min(cut, 700),
  });
  audio.play(pick(BODY[kind]), { vol: 0.13 * k, rate: 0.55 * slow, at, ref: ref * 2.2, delay: delay + 1.25, cut: 320 });
  if (close < 0.1) return;
  if (kind === 'water') {
    audio.noise({ t: 2.1, f: 1900, f2: 620, q: 0.4, vol: 0.3 * k * close, attack: 0.35, at, ref, delay: delay + 0.75 });
    audio.play('sfx/splash', { vol: 0.8 * k * close, rate: 0.62, at, ref, delay: delay + 0.9 });
  } else if (kind === 'sand') {
    audio.noise({
      t: 1.9,
      f: 3600,
      f2: 1700,
      q: 0.5,
      vol: 0.13 * k * close,
      attack: 0.3,
      at,
      ref,
      delay: delay + 0.65,
    });
    audio.play('sfx/debris', { vol: 0.3 * k * close, rate: 1.5, at, ref, delay: delay + 0.8 });
  } else audio.play('sfx/debris', { vol: 0.6 * k * close, rate: 0.9, at, ref, delay: delay + 0.45 });
}

// A bomb on its way down: the whistle sinks and swells until it hits, sec seconds from now. close: it comes very near.
export function falling(p, sec, { vol = 0.5, rate = 1, close = 0, ref = 60 } = {}) {
  const { audio } = G,
    whole = 2.45; // seconds of whistle in the recording
  audio.play('sfx/bomb_fall', { vol, rate, at: p, ref, offset: Math.max(0, whole - sec * rate), swell: sec });
  if (!close) return;
  // the air it pushes aside
  audio.noise({
    t: Math.min(sec, 1.3),
    f: 520,
    f2: 2300,
    q: 0.8,
    vol: 0.4 * close,
    at: p,
    ref,
    delay: Math.max(0, sec - 1.3),
    swell: true,
  });
}
