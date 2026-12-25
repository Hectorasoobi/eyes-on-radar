// What hard flying does to the man in the seat. Pulling hard drives the blood out of his head: the colours go first, then the
// picture closes from the sides, and in the end the stick slips out of his hand until he comes round. Pushing hard turns everything red.
import { G } from './game.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { air, V, clamp, damp } from './air.js';

const LIMIT = 3.3, // more than this many times his own weight, and it starts
  EARS = 0.8; // how the world sounds under the flying helmet
const at = V(0, 0, 0),
  rnd = (a) => (Math.random() - 0.5) * 2 * a;
let breath = null,
  beat = 0,
  creak = 0,
  deaf = false,
  box = null;

export const calm = () => {
  air.faint = air.red = air.out = 0;
  air.gee = 1;
  breath?.stop?.(0.2);
  breath = null;
  if (box) box.className = '';
  const fx = G.view.fx;
  fx.tun.value = 0;
  if (deaf) audio.clear(EARS, 0.2);
  deaf = false;
};

air.calm = calm;

export function strain(dt) {
  const { me } = air,
    fx = G.view.fx,
    n = me.n ?? 1,
    soft = G.easy ? 0.45 : 1;
  air.gee = damp(air.gee ?? 1, n, 9, dt);
  const over = air.gee - LIMIT;
  air.faint = clamp((air.faint ?? 0) + (over > 0 ? over * 0.35 * soft : -0.55) * dt, 0, 1.12);
  air.red = clamp((air.red ?? 0) + (air.gee < -0.35 ? 0.5 : -0.9) * dt, 0, 0.55);
  if (air.faint > 1.08 && !air.out && !G.easy) {
    air.out = 1; // gone: nobody holds the stick any more
    ui.toast('');
  }
  if (air.out && air.faint < 0.5) air.out = 0;

  // ---- eyes ----
  const was = beat;
  beat += dt * (1.25 + air.faint * 1.5);
  const pulse = Math.max(0, Math.sin(beat * 6.283)) ** 6,
    dark = air.faint > air.red;
  fx.tun.value = damp(
    fx.tun.value,
    dark ? air.faint * (0.97 + 0.05 * pulse) + (air.out ? 0.12 : 0) : air.red,
    air.out ? 3 : 7,
    dt,
  );
  fx.tunC.value.setRGB(dark ? 0 : 0.3, 0, 0);

  // ---- ears: breath, heart, and an aeroplane that complains ----
  if (air.faint > 0.12 && !breath) breath = audio.loop('sfx/g_breath', { vol: 0 });
  breath?.set?.(air.out ? 0.12 : clamp((air.faint - 0.1) * 1.1, 0, 0.75), 0.15);
  if (air.faint > 0.2) {
    const vol = 0.5 * clamp(air.faint, 0, 1);
    if (beat > 1) audio.tone({ t: 0.13, f: 62, f2: 40, vol, to: 'ui' });
    if (was < 0.27 && beat >= 0.27) audio.tone({ t: 0.16, f: 52, f2: 36, vol: vol * 0.7, to: 'ui' });
  }
  beat %= 1;
  if (air.faint > 0.05) {
    deaf = true;
    audio.clear(EARS - 0.58 * Math.min(1, air.faint), 0.12);
  } else if (deaf) {
    deaf = false;
    audio.clear(EARS, 0.3);
  }
  creak -= dt;
  if (n > 4.1 && creak < 0) {
    creak = 5 + Math.random() * 3;
    audio.play('sfx/wing_strain', { vol: 0.5, rate: 0.9 + Math.random() * 0.25, dur: 2.6 });
  }
  // damp air squeezed over the wings turns white for a moment
  if (n > 3.6 && G.quality === 'high')
    for (const s of [-1, 1])
      if (Math.random() < dt * 55 * clamp(n - 3.6, 0.25, 1.4))
        G.fx.emit(
          'puff',
          me.root.localToWorld(at.set(s * (1.5 + Math.random() * 2.6), 0.42, 0.2 + rnd(0.3))),
          [me.vel.x * 0.93, me.vel.y * 0.93, me.vel.z * 0.93],
          { size: 0.62, a: 0.34, life: 0.17, color: [0.9, 0.93, 0.96], jitter: 0.12 },
        );

  // ---- the words above ----
  box ??= document.getElementById('gee');
  const show = Math.abs(air.gee - 1) > 1.7 || air.faint > 0.15;
  box.className = show ? (air.faint > 0.32 || air.red > 0.2 ? 'on bad' : 'on') : '';
  if (show) {
    box.children[0].textContent = `${air.gee.toFixed(1)} G`;
    box.children[1].firstChild.style.width = clamp(((air.gee + 1.5) / 8.5) * 100, 2, 100) + '%';
    box.children[2].textContent = air.out
      ? 'Blackout'
      : air.red > 0.2
        ? 'Negative G. Stop pushing!'
        : air.faint > 0.75
          ? 'Blacking out! Let go of the stick!'
          : air.faint > 0.32
            ? 'Too much G. Ease off!'
            : 'G-force';
  }
}
