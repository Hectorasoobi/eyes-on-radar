// Script runner and input. All waiting uses game time, so a paused game stops the whole story.
export const SKIP = Symbol('skip');
export function createRunner() {
  let token = 0;
  const waits = new Set(),
    quiet = (e) => {
      if (e !== SKIP) console.error(e);
    };
  const make = (my) => {
    const ctx = {
      get alive() {
        return my === token;
      },
      until: (test, limit = Infinity) =>
        new Promise((ok, no) => {
          if (my !== token) return no(SKIP);
          waits.add({ test, t: limit, ok, no });
        }),
      wait: (t) => ctx.until(() => false, t),
      side: (fn) => fn(ctx).catch(quiet), // runs beside the main story, ends with the scene
      // Call f(k, dt) every frame with k from 0 to 1.
      tween: (time, f, ease = (k) => k * k * (3 - 2 * k)) => {
        let t = 0;
        return ctx.until((dt) => {
          t = Math.min(time, t + dt);
          f(ease(time ? t / time : 1), dt);
          return t >= time;
        });
      },
    };
    return ctx;
  };
  return {
    stop() {
      token++;
      const old = [...waits];
      waits.clear();
      for (const w of old) w.no(SKIP);
    },
    start(fn) {
      this.stop();
      return fn(make(token)).catch(quiet);
    },
    update(dt) {
      for (const w of [...waits]) {
        if (!waits.has(w)) continue;
        w.t -= dt;
        if (w.test(dt)) {
          waits.delete(w);
          w.ok(true);
        } else if (w.t <= 0) {
          waits.delete(w);
          w.ok(false);
        }
      }
    },
  };
}
// Keys are read by position (event.code), so Turkish Q and F layouts both work.
export const input = {
  down: new Set(),
  hits: new Set(),
  dx: 0,
  dy: 0,
  click: false,
  wheel: 0,
  locked: false,
  sens: 1,
  mouseAt: -1e9, // when the mouse and the arrow keys were last moved
  arrowAt: -1e9,
  // this player looks around with the arrow keys
  get arrows() {
    return input.arrowAt > input.mouseAt && performance.now() - input.mouseAt > 4000;
  },
  hit(...codes) {
    return codes.some((c) => input.hits.has(c));
  },
  held(...codes) {
    return codes.some((c) => input.down.has(c));
  },
  flush() {
    input.hits.clear();
    input.dx = input.dy = input.wheel = 0;
    input.click = false;
  },
};
// No mouse at hand, or a touchpad that sleeps while a key is down: the arrow keys move the view too, slowly at first (in the air they are the stick).
let ax = 0,
  ay = 0;
export const arrows = (dt) => {
  const k = (a, b) => (input.held(a) ? 1 : 0) - (input.held(b) ? 1 : 0),
    go = (v, t) => (t ? v + (t * 900 - v) * (1 - Math.exp(-3.2 * dt)) : 0);
  ax = go(ax, k('ArrowRight', 'ArrowLeft'));
  ay = go(ay, k('ArrowDown', 'ArrowUp') * 0.55);
  input.dx += ax * dt;
  input.dy += ay * dt;
  if (ax || ay) input.arrowAt = performance.now();
};
// Menus without a mouse: the arrow keys (or Tab) go from one button to the next, Enter or Space presses it, left and right move a slider.
const browse = (menu, e) => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code],
    now = document.activeElement;
  if (!step || (now?.type === 'range' && /Left|Right/.test(e.code))) return;
  const list = [...menu.querySelectorAll('button, input')].filter((b) => b.offsetParent && !b.disabled),
    i = list.indexOf(now);
  e.preventDefault();
  list[i < 0 ? 0 : (i + step + list.length) % list.length]?.focus();
};
export function listen(canvas, { onKey, onLock }) {
  addEventListener('keydown', (e) => {
    const menu = !input.locked && document.querySelector('.screen:not(.hidden) button')?.closest('.screen');
    if (menu && e.code !== 'F1') {
      browse(menu, e);
      if (!e.repeat) onKey?.(e);
      return;
    }
    if (/^(Space|Arrow|Tab|F1$)/.test(e.code) || (input.locked && (e.ctrlKey || e.altKey))) e.preventDefault();
    /* no 'save page', no menu bar in the middle of the game */ if (e.repeat) return;
    input.down.add(e.code);
    input.hits.add(e.code);
    onKey?.(e);
  });
  addEventListener('keyup', (e) => input.down.delete(e.code));
  addEventListener('blur', () => input.down.clear());
  addEventListener('mousemove', (e) => {
    if (e.movementX || e.movementY) input.mouseAt = performance.now();
    if (!input.locked) return;
    if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
    input.dx += e.movementX;
    input.dy += e.movementY;
  });
  addEventListener('contextmenu', (e) => {
    if (input.locked) e.preventDefault();
  });
  addEventListener('mousedown', (e) => {
    if (!input.locked) return;
    if (e.button === 2) input.down.add('Mouse2');
    if (e.button === 0) {
      input.click = true;
      input.down.add('Mouse0');
      input.hits.add('Mouse0');
    }
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 2) input.down.delete('Mouse2');
    if (e.button === 0) input.down.delete('Mouse0');
  });
  addEventListener(
    'wheel',
    (e) => {
      if (input.locked) e.preventDefault();
      /* Ctrl and the wheel are both the throttle: together they must not zoom the page */ input.wheel += Math.sign(
        e.deltaY,
      );
    },
    { passive: false },
  );
  document.addEventListener('pointerlockchange', () => {
    input.locked = document.pointerLockElement === canvas;
    onLock?.(input.locked);
  });
}
// In full screen the browser lets the game keep Ctrl + W and the like (Chrome and Edge); in a window that would close the tab in the middle of a dive.
const OURS = [...'WASDQERFGNTCZHPOJLUMXV']
  .map((k) => 'Key' + k)
  .concat('Space', 'Tab', 'ControlLeft', 'ShiftLeft', 'AltLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight');
export const keysOurs = () => !!(navigator.keyboard?.lock && document.fullscreenElement);
let fullAt = -9999;
export const justFull = () => !!document.fullscreenElement && performance.now() - fullAt < 1500; // the picture is only just growing to the whole screen
export const full = async () => {
  try {
    if (!document.fullscreenElement) {
      fullAt = performance.now();
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      fullAt = performance.now();
    }
    await navigator.keyboard?.lock?.(OURS);
  } catch {
    /* not allowed here: the game works in a window too */
  }
};
let locking = false,
  caught = false; // the mouse has been ours at least once
// Right after Esc the browser refuses the mouse for about a second, so one click keeps trying until it gets it.
export const lock = async (canvas) => {
  if (locking) return true;
  locking = true;
  for (let i = 0; i < (caught ? 8 : 4) && document.pointerLockElement !== canvas; i++) {
    if (i) await new Promise((r) => setTimeout(r, 250));
    try {
      await canvas.requestPointerLock({ unadjustedMovement: true });
    } catch {
      try {
        await canvas.requestPointerLock();
      } catch {
        continue;
      }
    }
    await new Promise((r) => setTimeout(r, 60));
  }
  locking = false;
  const ours = document.pointerLockElement === canvas;
  caught ||= ours;
  return ours;
};
