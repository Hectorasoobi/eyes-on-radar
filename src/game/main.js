// Start-up: title screen over the live sea, quality choice, menus, scene jumps.
import { G, createGame } from './game.js';
import { ui } from './ui.js';
import { chapters } from './chapters.js';
import { audio } from './audio.js';
import { input, listen, justFull } from './engine.js';
import { preload, net } from '../core/loader.js';
import { story } from './story.js';
import { park } from './air.js';
import { LINES } from '../story/lines.js';
import { createXray } from './xray.js';
import * as THREE from 'three';
const q = new URLSearchParams(location.search),
  present = q.has('present'),
  canvas = document.getElementById('view'),
  saved = localStorage.getItem('eor-quality'); // Graphics built into the processor start on Low; the player can still choose High.
let no3d = false;
const weak = (() => {
  try {
    const g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    if (!g) return (no3d = true);
    const x = g.getExtension('WEBGL_debug_renderer_info'),
      s = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER));
    g.getExtension('WEBGL_lose_context')?.loseContext();
    return (
      /intel|uhd|iris|hd graphics|swiftshader|basic render|llvmpipe|mali|adreno|powervr|radeon(\(tm\))? (\d+m? )?graphics|vega \d+\b/i.test(
        s,
      ) && !/arc(\(tm\))? [ab]\d/i.test(s)
    );
  } catch {
    return true;
  }
})();
let high = q.has('q') ? q.get('q') !== 'low' : saved ? saved === 'high' : !weak;
const LOADING = `<h1>Eyes<br>On <em>Radar</em></h1><div class="by">USS Resolute &middot; Pacific &middot; 1942</div><div id="bar"><i></i></div><div class="hint" id="load">Warming up the ship&hellip;</div>`;
ui.screen('title', LOADING);
G.hideDot = true;
let shown = 0;
const TOTAL = 9.4e6; // what the first scene needs of the models
net.listeners.add((n) => {
  const k = Math.min(0.97, n / TOTAL);
  if (k > shown) {
    shown = k;
    const b = document.querySelector('#bar i');
    if (b) b.style.width = k * 100 + '%';
  }
});
const boot = async () => {
  const early = Promise.all([preload('crew/clips', 'crew/sinan', 'crew/eddie'), ui.rehearse()]);
  early.catch(() => {});
  await createGame(canvas, high);
  await Promise.all([story.prepare(), early]);
  await G.warm(60, 60);
  listen(canvas, { onKey, onLock });
  // The picture behind the title. First the empty deck and the sunrise (the bridge is still on its way), then, after a short fade, the bridge and a slow walk towards the Spitfire.
  const F = G.Y.F,
    VIEWS = [
      { from: [-13, F + 0.6, -20], to: [-11.6, F + 0.7, -30], at: [-7.5, F + 3.2, -60], fov: 40 },
      { from: [-21.8, F + 0.8, 37.5], to: [-17.4, F + 1.0, 30.6], at: [-15.6, F + 2.9, 10], fov: 48 },
    ],
    p1 = new THREE.Vector3(),
    p2 = new THREE.Vector3();
  let a = 0,
    b = 0,
    shot = VIEWS[0];
  G.control = {
    update(dt) {
      a += dt;
      const c = G.cam,
        fade = G.view.fx.fade;
      if (G.allReady && !G.started) {
        b += dt;
        if (b < 1.9) fade.value = b < 0.8 ? b / 0.8 : Math.max(0, 1 - (b - 0.85) / 1);
        if (b > 0.8 && shot === VIEWS[0]) {
          shot = VIEWS[1];
          park();
          a = 0;
        }
      }
      c.position.lerpVectors(p1.fromArray(shot.from), p2.fromArray(shot.to), 1 - Math.exp(-a / 45));
      c.position.y += Math.sin(a * 0.45) * 0.03;
      c.up.set(0, 1, 0);
      c.lookAt(shot.at[0], shot.at[1] + Math.sin(a * 0.31) * 0.05, shot.at[2]);
      c.rotateZ(Math.sin(a * 0.37) * 0.006);
      if (Math.abs(c.fov - shot.fov) > 0.1) {
        c.fov = shot.fov;
        G.view.size();
      }
    },
  };
  G.paused = false;
  last = performance.now();
  requestAnimationFrame(G.frame);
  for (let i = 0; i < 80 && (i < 7 || !(G.pictures > 3)) && !document.hidden; i++)
    await new Promise((ok) => setTimeout(ok, 50));
  let fps = await measure();
  if (fps < 38) {
    G.halt = true;
    const idle = await measure(500);
    G.halt = false;
    if (idle < 38) {
      G.limit = idle;
      G.freshPace();
      fps = 60;
    }
  }
  /* the browser itself holds the page at 30 frames: no reason for a coarser picture */ if (present) {
    const l = document.getElementById('load');
    if (l) l.textContent = 'Loading the whole mission, so it can be shown without a connection\u2026';
  } else menu(fps);
  G.ship
    .loadRest()
    .then(async () => {
      await story.rest();
      await G.prepare();
      G.allReady = true;
      await audio.stock(LINES.filter((l) => !/^(m2|ti)_/.test(l.id)).map((l) => 'vo/' + l.id));
      G.stocked = true;
      if (present) {
        G.note = 'Everything is loaded. No connection needed from here on.';
        menu(fps);
      }
    })
    .catch((e) => {
      console.error(e);
      ui.toast('The download was interrupted. Check the connection and reload the page.', 60);
    });
};
let last = 0;
// A short look at the real frame rate decides which quality is suggested.
// A tab in the background gets no frames, so it skips the test and keeps loading; five seconds is the limit in any case.
const measure = (time = 900) =>
  new Promise((ok) => {
    let n = -3,
      t0 = 0;
    const f = () => {
      if (++n === 0) t0 = performance.now();
      const t = performance.now() - t0;
      if (n > 1 && t > time) ok((n * 1000) / t);
      else requestAnimationFrame(f);
    };
    if (document.hidden) ok(60);
    else requestAnimationFrame(f);
    document.addEventListener('visibilitychange', () => ok(60), { once: true });
    setTimeout(() => ok(n > 1 ? (n * 1000) / (performance.now() - t0) : 60), 5000);
  });
const quality = (h) => {
  high = h;
  localStorage.setItem('eor-quality', h ? 'high' : 'low');
  G.setQuality(h ? 'high' : 'low');
};
const rowQ = () =>
    `<div class="row"><span>Graphics</span><button data-q="low" class="${high ? '' : 'on'}">Low</button><button data-q="high" class="${high ? 'on' : ''}">High</button></div>`,
  hookQ = (s) =>
    s.querySelectorAll('[data-q]').forEach((b) =>
      b.addEventListener('click', () => {
        quality(b.dataset.q === 'high');
        s.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
      }),
    );
// Leafing through the chapters in the pause menu.
const rowChapter = () =>
    `<div class="row chap"><span>Chapter</span><button data-leaf="-1" aria-label="Previous chapter">&lsaquo;</button><b></b><button data-leaf="1" aria-label="Next chapter">&rsaquo;</button><button data-go>Go</button></div>`,
  hookChapter = (s) => {
    let i = chapters.at;
    const show = () => (s.querySelector('.chap b').textContent = `${i + 1}. ${chapters.name(i)}`);
    show();
    s.querySelectorAll('[data-leaf]').forEach((b) =>
      b.addEventListener('click', () => {
        i = (i + Number(b.dataset.leaf) + chapters.count) % chapters.count;
        show();
      }),
    );
    s.querySelector('[data-go]').addEventListener('click', () => {
      G.grab();
      pause(false);
      chapters.go(i - chapters.at);
    });
  };
const KEYS =
  `<div class="keys"><span><kbd>W A S D</kbd> walk</span><span><kbd>Mouse</kbd> or <kbd>Arrows</kbd> look</span><span><kbd>Shift</kbd> run</span><span><kbd>E</kbd> use</span><span><kbd>Space</kbd> jump</span><span><kbd>C</kbd> crouch</span><span><kbd>Esc</kbd> menu</span></div><div class="keys air"><span><kbd>S</kbd> nose up</span><span><kbd>W</kbd> nose down</span><span><kbd>A D</kbd> bank</span><span><kbd>Click</kbd> or <kbd>Space</kbd> fire</span><span><kbd>Shift</kbd> throttle up</span><span><kbd>Ctrl</kbd> throttle down</span><span><kbd>C</kbd> hold to look around</span></div><div class="keys none">No mouse? The arrow keys look around. In the air, let go of the keys and she turns to the enemy by herself.</div>`.replace(
    'Ctrl',
    ui.keys('Ctrl'),
  );
// Whoever closed the page by accident goes on where they were.
const NAMES = [
    '',
    'Wake up',
    'The way up',
    'Command center',
    'The hit',
    'Abandon ship',
    'Take-off',
    'Dogfight',
    'The landing',
  ],
  left = () => {
    const [n, t] = (localStorage.getItem('eor-scene') ?? '').split(' ').map(Number);
    return n > 1 && NAMES[n] && Date.now() - t < 2 * 864e5 ? n : 0;
  };
function menu(fps) {
  if (!saved && !q.has('q') && fps < 38 && high) {
    high = false;
    G.setQuality('low');
    G.note = `This computer runs best on Low (${Math.round(fps)} FPS on High).`;
  }
  const s = ui.screen(
    'title',
    `<h1>Eyes<br>On <em>Radar</em></h1><div class="by">USS Resolute &middot; Pacific &middot; 1942</div><div class="two"><button class="big start" id="go">Start Mission 1</button>${left() ? `<button id="cont">Continue: ${NAMES[left()]}</button>` : ''}</div><div class="first">You wake up in the dark. Give your eyes a few seconds.</div>${rowQ()}<div class="hint">${G.note ?? 'Best with headphones. The game opens in full screen.'}</div>${KEYS}`,
  );
  hookQ(s);
  s.querySelector('#go').addEventListener('click', () => begin(Number(q.get('scene')) || 1));
  s.querySelector('#cont')?.addEventListener('click', () => begin(left()));
  if (q.has('auto') || q.has('scene')) window.READY = true;
  document.title = 'Eyes On Radar';
  G.ready = true;
}
async function begin(n) {
  if (present) clock();
  audio.unlock();
  audio.setVolume(Number(localStorage.getItem('eor-volume') ?? 1));
  G.grab();
  G.started = true;
  ui.fade('title');
  await story.fadeOut(0.6);
  story.jump(n);
}
G.begin = begin;
// ?present=1 shows a small stopwatch in the corner; Shift+H hides it with the rest of the interface.
function clock() {
  if (document.getElementById('clock')) return;
  const d = document.createElement('div');
  d.id = 'clock';
  ui.hud.append(d);
  const t0 = performance.now(),
    f = () => {
      const s = Math.floor((performance.now() - t0) / 1000);
      d.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
  f();
  setInterval(f, 500);
}
// ---- pause ----
function pause(on) {
  if (on === G.paused || !G.started) return;
  G.paused = on;
  audio.pause(on);
  if (on) G.sets.tv.film?.pause();
  if (!on) {
    ui.fade('pause');
    return;
  }
  const vol = Number(localStorage.getItem('eor-volume') ?? 1),
    s = ui.screen(
      'pause',
      `<h2>Paused</h2><button class="big" id="res">Resume</button><button id="again">Restart this chapter</button>${rowChapter()}${rowQ()}<div class="row"><span>Volume</span><input id="vol" type="range" min="0" max="1.4" step="0.02" value="${vol}"></div><div class="row"><span>Mouse</span><input id="sens" type="range" min="0.3" max="2.5" step="0.05" value="${input.sens}"></div>${KEYS}`,
    );
  hookQ(s);
  const $ = (i) => s.querySelector(i);
  $('#res').addEventListener('click', async () => {
    if (G.nolock) pause(false);
    // where there is no mouse to catch the game goes on all the same
    else if (!(await G.grab())) pause(false);
  });
  $('#again').addEventListener('click', () => {
    G.grab();
    pause(false);
    chapters.go();
  });
  hookChapter(s);
  $('#vol').addEventListener('input', (e) => {
    localStorage.setItem('eor-volume', e.target.value);
    audio.setVolume(Number(e.target.value));
  });
  $('#sens').addEventListener('input', (e) => {
    input.sens = Number(e.target.value);
    localStorage.setItem('eor-sens', e.target.value);
  });
}
G.pause = pause;
input.sens = Number(localStorage.getItem('eor-sens') ?? 1);
function onLock(on) {
  if (!G.started || G.nolock) return;
  if (on) return pause(false);
  if (G.over) return;
  if (justFull()) {
    /* the change to full screen can shake the mouse loose */ G.lock().then(() => {
      if (!input.locked && !G.over) pause(true);
    });
    return;
  }
  pause(true);
}
// Closing the tab by accident (Ctrl + W while walking) asks first.
addEventListener('beforeunload', (e) => {
  if (G.started && !G.paused && !G.over && !G.nolock) e.preventDefault();
});
canvas.addEventListener('click', () => {
  if (G.started && !input.locked && !G.paused && !G.over) G.lock();
});
// Presentation keys: Shift+0 next chapter, Shift+9 one chapter back, Shift+1..8 the eight scenes, Shift+R this chapter again, Shift+N next scene, Shift+G no failing, Shift+H hide the interface, Shift+M show how it is made.
function onKey(e) {
  if (e.code === 'ControlLeft' && input.locked && G.player?.free) ui.toast('Crouch: hold C');
  // Without a mouse there is nothing for the browser to let go of, so Esc is a key like any other.
  if (e.code === 'Escape' && G.started && !G.over && !input.locked && (!G.paused || input.arrows)) pause(!G.paused);
  if (!e.shiftKey || !G.started) return;
  // in the air Shift is the throttle, so only the keys that nobody presses there by accident work
  if (G.flying?.() && !/^Digit|^KeyG$/.test(e.code)) return;
  const n = /^Digit([1-8])$/.exec(e.code);
  if (n) {
    G.from = null;
    story.jump(Number(n[1]));
  } else if (e.code === 'Digit9') chapters.next(-1);
  else if (e.code === 'Digit0') chapters.next(1);
  else if (e.code === 'KeyR') chapters.go();
  else if (e.code === 'KeyN') story.next();
  else if (e.code === 'KeyG') {
    G.easy = !G.easy;
    ui.toast(G.easy ? 'Easy mode on: the game presses the keys for you' : 'Easy mode off');
  } else if (e.code === 'KeyH') {
    ui.hud.classList.toggle('off');
  } else if (e.code === 'KeyM') (G.xray ??= createXray(G)).toggle();
}
window.G = G;
const start = () =>
  boot().catch((e) => {
    console.error(e);
    const l = document.getElementById('load');
    if (l) l.textContent = 'Something went wrong while loading. Please reload the page. (' + e.message + ')';
  });
// Phones have no mouse to capture and without WebGL 2 nothing can be drawn: say so before 40 MB are downloaded.
const phone =
  !canvas.requestPointerLock || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);
if (no3d || (phone && !q.has('q'))) {
  canvas.style.background = `center/cover url(${import.meta.env.BASE_URL}share.jpg)`;
  const s = ui.screen(
    'title',
    `<h1>Eyes<br>On <em>Radar</em></h1><div class="by">USS Resolute &middot; Pacific &middot; 1942</div><div class="hint">${no3d ? 'This browser cannot draw 3D pictures (WebGL 2 is off). Open the game in Chrome or Edge and switch on hardware acceleration in the settings.' : 'This game needs a computer with a keyboard. Open this address there, in Chrome or Edge:'}</div><div class="adr">${location.host + location.pathname.replace(/\/$/, '')}</div>${no3d ? '' : '<button id="pc">I have a keyboard</button>'}`,
  );
  s.querySelector('#pc')?.addEventListener('click', () => {
    canvas.style.background = '';
    ui.screen('title', LOADING);
    start();
  });
} else start();
