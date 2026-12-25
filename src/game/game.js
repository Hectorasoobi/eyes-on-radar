// The running game: one object with everything a scene script needs, and the frame loop.
import { find } from './finds.js';
import * as THREE from 'three';
import { createView } from '../core/view.js';
import { mixers, spawn } from '../core/loader.js';
import { loadShip } from '../ship/ship.js';
import { person, cast, updateCrew } from '../ship/crew.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { input, arrows, listen, lock, full, createRunner } from './engine.js';
import { createPlayer } from './player.js';
import { LINES } from '../story/lines.js';
import { Y } from '../ship/plan.js';
import faces from '../story/faces.json';
import { CAST } from '../story/cast.js';
import { FEEL } from '../story/moods.js';
import { ground } from '../ship/nav.js';
import solids from '../ship/solids.json';
import { feeling } from '../ship/mimic.js';
export { CAST };
// The thin walls that stand in the middle of a room, like those of the radar room.
const thin = solids.filter(
  ([a, b, c, d, y0, y1]) => y1 - y0 > 1.7 && Math.min(b - a, d - c) < 0.2 && Math.max(b - a, d - c) > 0.8,
);
// Is somebody else, or a wall, between the camera and this person? Walls are where there is no floor.
const covered = (p) => {
  const c = G.cam.position,
    x = p.position.x - c.x,
    z = p.position.z - c.z,
    d = Math.hypot(x, z);
  if (d > 6.5) return true;
  for (const q of cast) {
    if (q === p || q.hidden) continue;
    const a = q.position.x - c.x,
      b = q.position.z - c.z,
      t = (a * x + b * z) / d;
    if (t > 0.2 && t < d - 0.3 && Math.abs(a * z - b * x) / d < 0.24 && Math.abs(q.position.y - p.position.y) < 1)
      return true;
  }
  if (Math.abs(p.position.y - G.player.pos.y) > 0.5) return false;
  const Y = p.position.y + 1;
  for (let s = 0.3; s < d - 0.3; s += 0.06) {
    const a = c.x + (x * s) / d,
      b = c.z + (z * s) / d;
    if (ground(a, b, p.position.y) === null) return true;
    if (thin.some((w) => a > w[0] && a < w[1] && b > w[2] && b < w[3] && Y > w[4] && Y < w[5])) return true;
  }
  return false;
};
const line = Object.fromEntries(LINES.map((l) => [l.id, l])),
  v = new THREE.Vector3(),
  dir = new THREE.Vector3(),
  w = new THREE.Vector3();
export const G = {
  ui,
  audio,
  input,
  Y,
  THREE,
  time: 0,
  paused: true,
  speed: 1,
  people: {},
  uses: new Map(),
  ticks: new Set(),
  control: null,
  speaking: null,
  god: false,
  state: {},
  runner: createRunner(),
  quality: 'high',
  names: true,
  feeling,
};
export async function createGame(canvas, high, onStep) {
  G.canvas = canvas;
  G.quality = high ? 'high' : 'low';
  G.view = createView(canvas, high);
  G.ship = await loadShip(G.view.renderer, onStep, high);
  G.ship.settle = () => G.warm();
  G.view.setScene(G.ship.scene);
  G.ship.beams.setDetail(high);
  G.player = createPlayer(G.view.camera);
  G.cam = G.view.camera;
  return G;
}
const wanted = new Map(); // people load once, on first request
G.who = (id) => {
  if (!wanted.has(id))
    wanted.set(
      id,
      person(CAST[id][0], { name: CAST[id][1], role: CAST[id][2], y: -100, ship: G.ship, face: faces[id] }).then(
        (p) => {
          p.id = id;
          p.away();
          G.people[id] = p;
          return p;
        },
      ),
    );
  return wanted.get(id);
};
// Another quality needs other shaders. The picture stands still until those for the current view are built (see G.frame); the menu keeps working.
G.setQuality = (q) => {
  G.quality = q;
  gen++;
  G.view.setMaterials(q === 'high');
  G.ship.setDetail(q === 'high');
  G.still = true;
  G.prepare();
};
// ---- getting ready: whatever a scene will show is prepared beforehand, or the first look into a new room would freeze for a moment ----
const post = new MessageChannel(),
  queue = [];
post.port1.onmessage = () => queue.shift()?.();
const turn = () =>
    new Promise((ok) => {
      if (document.hidden) {
        queue.push(ok);
        post.port2.postMessage(0);
        return;
      }
      let t;
      const f = () => {
        clearTimeout(t);
        ok();
      };
      requestAnimationFrame(f);
      t = setTimeout(f, 40);
    }),
  drawn = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;
// One job per material and kind of mesh. gen counts the changes of quality.
const kinds = new WeakMap(),
  jobs = new Map();
let round = 0,
  gen = 0,
  running = null,
  tiny;
const job = (o) => {
  let k = kinds.get(o);
  if (k?.m !== o.material) {
    k = {
      m: o.material,
      s:
        [o.material]
          .flat()
          .map((m) => m.uuid)
          .join() +
        Object.keys(o.geometry.attributes).sort().join() +
        (o.isSkinnedMesh ? 's' : '') +
        (o.isInstancedMesh ? 'i' : ''),
    };
    kinds.set(o, k);
  }
  let j = jobs.get(k.s);
  if (!j) jobs.set(k.s, (j = { o, gen: -1, wait: null }));
  return j;
};
const build = (j) => {
  const r = G.view.renderer,
    was = r.getRenderTarget();
  r.setRenderTarget((tiny ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })));
  r.compile({ traverse: (f) => f(j.o), traverseVisible() {} }, G.cam, G.ship.scene);
  r.setRenderTarget(was);
  j.gen = gen;
  j.wait = new Set([j.o.material].flat().flatMap((m) => [...(r.properties.get(m).programs?.values() ?? [])]));
};
const done = (j) => {
  if (j.gen !== gen) return false;
  if (j.wait) {
    for (const p of j.wait) if (p.isReady()) j.wait.delete(p);
    if (!j.wait.size) j.wait = null;
  }
  return !j.wait;
};
// What the current picture would show although its shader is not ready yet.
const unfinished = () => {
  const late = [],
    t0 = performance.now();
  G.ship.scene.traverseVisible((o) => {
    if (!drawn(o)) return;
    const j = job(o);
    if (done(j)) return;
    late.push(o);
    if (j.gen !== gen && performance.now() - t0 < 9) build(j);
  });
  return late;
};
// A material that is on a single thing and on a swarm needs two shaders, and changing to and fro costs time in every picture.
// So the swarm gets a double: the same material under a second address. The same goes for what the shadows are drawn with.
const doubles = new WeakMap(),
  shades = {};
const sortOut = () => {
  const single = new Set(),
    all = [],
    double = (m) => {
      if (!single.has(m)) return m;
      let d = doubles.get(m);
      if (!d) doubles.set(m, (d = new Proxy(m, {})));
      return d;
    };
  G.ship.scene.traverse((o) => {
    if (!drawn(o)) return;
    all.push(o);
    for (const m of [o.material].flat()) {
      if (!o.isInstancedMesh) single.add(m);
      // glass that is seen from both sides would be drawn twice, with two changes of shader each time
      if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
    }
  });
  for (const o of all) {
    const many = o.isInstancedMesh;
    if (many) o.material = Array.isArray(o.material) ? o.material.map(double) : double(o.material);
    if (!many && !o.isSkinnedMesh) continue;
    if (!o.castShadow || o.customDepthMaterial || [o.material].flat().some((m) => m.alphaTest > 0)) continue;
    const kind = many ? (o.instanceColor ? 'coloured' : 'many') : 'moving';
    o.customDepthMaterial = shades[kind] ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  }
};
// 1. Build all shaders. Never more than a few at a time: every question to the graphics card waits for all the work queued before it.
G.warm = async (budget = 9, most = 7) => {
  const my = round,
    todo = new Set(),
    end = performance.now() + 30000;
  sortOut();
  G.ship.scene.traverse((o) => {
    if (drawn(o)) {
      const j = job(o);
      if (!done(j)) todo.add(j);
    }
  });
  while (todo.size && my === round && performance.now() < end) {
    const t0 = performance.now();
    let n = 0;
    for (const j of todo) {
      if (done(j)) {
        todo.delete(j);
        continue;
      }
      if (j.gen === gen) {
        n++;
        continue;
      }
      if (n > most || performance.now() - t0 > budget) break;
      build(j);
      n++;
    }
    await turn();
  }
};
// 2. Rehearsal: draw every object once into a tiny picture, a few per frame. This brings textures, meshes and shadows onto the graphics card.
G.rehearse = async () => {
  const r = G.view.renderer,
    scene = G.ship.scene,
    sun = G.ship.sea.sun,
    cam = new THREE.PerspectiveCamera(50, 1, 0.1, 4),
    rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: G.quality === 'high' ? 4 : 0 }),
    tex = new Set(),
    objs = [],
    my = round;
  cam.layers.set(9);
  const take = (t) => {
    if (t?.isTexture && !t.isRenderTargetTexture && t.image && !t.userData.up) tex.add(t);
  };
  scene.traverse((o) => {
    if (o.isLight) o.layers.enable(9);
    if (!drawn(o)) return;
    objs.push(o);
    for (const m of [o.material].flat()) {
      Object.values(m).forEach(take);
      for (const u of Object.values(m.uniforms ?? {})) take(u?.value);
    }
  });
  let px = 0;
  for (const t of tex) {
    if (my !== round) break;
    r.initTexture(t);
    t.userData.up = true;
    px += (t.image.width || 0) * (t.image.height || 0);
    if (px > 1.3e6) {
      px = 0;
      await turn();
    }
  }
  while (objs.length && my === round) {
    const part = objs.splice(0, 9),
      on = [],
      cull = part.map((o) => o.frustumCulled);
    for (const o of part) {
      o.layers.enable(9);
      o.frustumCulled = false;
      for (let p = o; p; p = p.parent)
        if (!p.visible) {
          p.visible = true;
          on.push(p);
        }
    }
    sun.shadow.needsUpdate = true;
    r.setRenderTarget(rt);
    r.render(scene, cam);
    r.setRenderTarget(null);
    sun.shadow.needsUpdate = true;
    for (const p of on) p.visible = false;
    part.forEach((o, i) => {
      o.layers.disable(9);
      o.frustumCulled = cull[i];
    });
    await turn();
  }
  rt.dispose();
};
// Both, and once more from the start when the quality is changed in between.
G.prepare = () => {
  round++;
  return (running ??= (async () => {
    let my;
    do {
      my = round;
      await G.warm();
      if (my === round) await G.rehearse();
      if (my === round) await G.view.prepare(turn);
    } while (my !== round);
  })().finally(() => (running = null)));
};

// ---- speech ----
const split = (t) => {
  const out = [];
  for (const s of t.match(/[^.!?]+[.!?]+["']?\s*/g) ?? [t]) {
    if (out.length && (out.at(-1) + s).length < 74) out[out.length - 1] += s;
    else out.push(s);
  }
  return out.map((s) => s.trim());
};
// Say a line. The speaker's mouth moves with the sound; lines wait for each other.
// over: cuts in at once. when: a chat in passing, cuts in after a short wait and is dropped if the player has already left. soft: background (the loudspeaker), anyone may cut it off.
G.say = async (c, id, { by, over = false, soft = false, vol = 1, gap = 0.15, far = 2.6, when } = {}) => {
  const open = () => !G.speaking || (G.speaking.soft && !soft),
    turn = async (t) => {
      const end = G.time + t;
      while (!open() && G.time < end)
        await c.until(open, end - G.time); /* two lines may wake up together: only the first one speaks */
    };
  const L = line[id];
  if (when) {
    await turn(G.speaking?.end - G.time < 2.5 ? 2.6 : 1.1);
    if (!when()) return false;
    if (!open() && (G.speaking.keep || G.time - G.speaking.born < 1.2)) {
      await turn(G.speaking.keep ? 7 : 3.5);
      if (!when()) return false;
    }
  } else if (!over) {
    await turn(soft ? 6 : 15);
    if (soft && G.speaking) return false;
  }
  if (G.speaking) G.hush?.(when ? 0.3 : 0.04);
  /* someone you walk away from fades out, an alarm cuts in */ const p = by
      ? G.people[by]
      : Object.values(G.people).find((q) => q.name === L.who || q.name.startsWith(L.who + ' ')),
    plain = L.fx === 'pa' || L.fx === 'radio' || !p || p.hidden,
    me = { keep: !when, soft, born: G.time, end: G.time + 5 };
  G.speaking = me;
  G.hush = () => (me.cut = true);
  const pos = plain ? null : p.position.clone().setY(p.position.y + 1.6),
    s = await audio.voice(id, {
      at: pos,
      vol: vol * (L.fx === 'pa' ? (G.ship.room === 'isl' || G.ship.room === 'side' ? 0.62 : 0.8) : 1),
      ref: far,
    }),
    dur = s.dur || 1 + L.text.length * 0.052,
    parts = split(L.caption ?? L.text),
    len = parts.reduce((a, x) => a + x.length, 0),
    lead = L.pipe ? 2.4 : 0;
  let t = 0,
    shown = -1;
  me.end = G.time + dur;
  if (me.cut) s.stop(0.004);
  else {
    G.hush = (k) => {
      s.stop(k);
      me.cut = true;
    };
    G.lastSaid = id;
    (G.log ??= []).push([+G.time.toFixed(1), id]);
  }
  if (p && !plain && FEEL[id]) p.feel(FEEL[id], 60);
  try {
    await c.until((dt) => {
      t += dt;
      if (me.cut) return true;
      if (p) p.talking = plain ? 0 : s.dur ? s.level() : 0.3 + 0.3 * Math.sin(t * 17);
      if (pos) s.move(v.copy(p.position).setY(p.position.y + 1.6));
      let k = 0,
        acc = 0;
      const x = Math.max(0, (t - lead) / Math.max(0.5, dur - lead)) * len;
      while (k < parts.length - 1 && acc + parts[k].length < x) acc += parts[k++].length;
      if (k !== shown) {
        shown = k;
        ui.sub(L.who, parts[k]);
      }
      return false;
    }, dur + gap);
  } finally {
    if (p) {
      p.talking = 0;
      if (FEEL[id] && !plain) p.moodT = 1.8;
    }
    if (G.speaking === me) {
      G.speaking = null;
      ui.sub();
    }
    if (!me.cut) s.stop();
  }
};
// ---- things to use ----
G.use = (id, o) => {
  G.uses.set(id, {
    reach: 1.95,
    cone: 0.3,
    key: 'E',
    ...o,
    at: Array.isArray(o.at) ? new THREE.Vector3(...o.at) : o.at,
    on() {
      find(id);
      o.on?.();
    },
  });
  return id;
};
G.unuse = (...ids) => {
  for (const i of ids) G.uses.delete(i);
};
// Wait until the player uses something.
G.used = (c, id, o) => {
  let hit = false;
  G.use(id, {
    ...o,
    on() {
      hit = true;
      G.unuse(id);
      o.on?.();
    },
  });
  return c.until(() => hit).finally(() => G.unuse(id));
};
// Whoever walks about and never moves the mouse may not have one: tell him once what the arrow keys do.
let blind = 0;
function noMouse(dt) {
  if (blind < 0 || !G.player.free || !G.player.look || G.player.auto) return;
  if (input.mouseAt > 0 && performance.now() - input.mouseAt < 6e4) blind = -1;
  else if (input.arrowAt > 0) blind = -1;
  else if (G.player.moving > 0.5 && (blind += dt) > 3.5) {
    blind = -1;
    ui.toast('No mouse? Look around with the arrow keys', 6);
  }
}
function interact() {
  let best = null,
    bs = 1e9;
  if (G.busy) {
    G.focus = null;
    ui.ask();
    ui.dot(false, false);
    ui.tag();
    return;
  }
  if (!G.control || G.control.uses) {
    G.cam.getWorldDirection(dir);
    for (const u of G.uses.values()) {
      if (u.when && !u.when()) continue;
      if (u.any) {
        best = u;
        break;
      }
      v.copy(typeof u.at === 'function' ? u.at() : u.at).sub(G.cam.position);
      const d = v.length();
      if (d > u.reach) continue;
      const a = Math.acos(Math.min(1, v.dot(dir) / (d || 1))),
        lim = u.cone + 0.22 / Math.max(d, 0.4) + (input.arrows ? 0.14 : 0); /* the arrow keys aim less finely */
      if (a < lim && a * d < bs) {
        bs = a * d;
        best = u;
      }
    }
  }
  G.focus = best;
  if (!G.keepAsk)
    ui.ask(
      best?.key,
      best && (typeof best.label === 'function' ? best.label() : best.label),
      best?.alt?.key,
      best?.alt?.label,
    );
  ui.dot(!!best, !G.control && !G.hideDot);
  if (best?.alt && input.hit(best.alt.code)) best.alt.on();
  else if (best && (input.hit('KeyE', 'Mouse0') || (best.key !== 'E' && input.hit(best.code)))) {
    input.hits.delete('KeyE');
    best.on();
  }
  // name of the person you are looking at
  let who = null,
    wa = 0.13;
  if (G.names && !G.control)
    for (const p of cast) {
      if (p.hidden || !p.name || !p.root.visible) continue;
      w.copy(p.position)
        .setY(p.position.y + (/^(sit|table)/.test(p.clip) ? 0.95 : 1.35))
        .sub(G.cam.position);
      const d = w.length();
      if (d > 6.5) continue;
      const a = Math.acos(Math.min(1, w.dot(dir) / d));
      if (a < wa + 0.16 / d && !covered(p)) {
        wa = a;
        who = p;
      }
    }
  if (!who) ui.tag();
  else {
    (who.bone.Head ?? who.root).getWorldPosition(w);
    w.y += 0.33;
    w.project(G.cam);
    ui.tag(who.name, who.role, (w.x * 0.5 + 0.5) * innerWidth, (-w.y * 0.5 + 0.5) * innerHeight);
  }
}
// ---- frame ----
let last = 0,
  slow = 0,
  frames = 0,
  since = 0,
  cap = 1.5,
  fails = {},
  from = null,
  floor = Infinity,
  free = 0;
G.fps = 60;
// Once a second: sharper as long as the computer keeps up, coarser when it does not, and never again a sharpness that failed twice.
// Browsers hold every page at 30 frames to save the battery, and sometimes the processor is the slow part: when half the pixels bring no speed, the full picture comes back.
const pace = () => {
  const k = G.view.scale,
    hi = G.quality === 'high',
    low = hi ? 0.6 : 0.55,
    f = G.fps;
  free = f > floor * 1.5 ? free + 1 : 0;
  if (free > 3) floor = Infinity;
  const bad = f < Math.min(hi ? 36 : 31, floor) && k > low + 0.001,
    meh = !hi && f < Math.min(52, floor) && k > 1.01;
  if (bad || meh) {
    if (++slow < 2) return;
    slow = 0;
    from ??= { k, f };
    if (from.k - k > 0.25 && f < from.f * 1.08) {
      floor = f * 0.85;
      cap = 1.5;
      fails = {};
      G.view.setScale(from.k);
      from = null;
      return;
    }
    const to = Math.max(low, k - 0.1),
      id = k.toFixed(2);
    fails[id] = (fails[id] ?? 0) + 1;
    if (meh || fails[id] > 1) cap = Math.min(cap, to);
    G.view.setScale(to);
    return;
  }
  from = null;
  if (f > 56 && k + 0.049 <= Math.min(cap, hi ? 1 : 1.5)) {
    if (--slow < -3) {
      G.view.setScale(k + 0.05);
      slow = 0;
    }
  } else slow = 0;
};
G.freshPace = () => {
  cap = 1.5;
  fails = {};
  from = null;
  floor = G.limit ? G.limit * 0.85 : Infinity;
  slow = 0;
  frames = since = 0;
};
G.step = (dt) => {
  G.time += dt;
  G.runner.update(dt);
  if (G.control) G.control.update(dt);
  else {
    G.player.update(dt);
  }
  for (const f of G.ticks) f(dt);
  for (const m of mixers) m.update(dt);
  updateCrew(dt, G.cam, G.ship.seen, G.quality === 'high' ? 3.5 : 1.3);
  G.ship.update(dt, G.cam);
  G.cam.updateMatrixWorld();
  G.sight?.(dt);
  audio.listen(G.cam);
  interact();
  noMouse(dt);
};
G.frame = (now) => {
  requestAnimationFrame(G.frame);
  const raw = Math.min(0.1, (now - last) / 1000 || 0.016);
  last = now;
  let late = null;
  if (G.still || running || !G.allReady) {
    late = unfinished();
    if (G.still) {
      if (late.length) return;
      G.still = false;
      G.view.setQuality(G.quality === 'high');
      G.freshPace();
    }
  }
  if (G.halt) return;
  if (!G.paused && !G.hold) {
    let t = raw * G.speed;
    while (t > 1e-6) {
      const d = Math.min(t, 1 / 28);
      if (G.time - (G.stickAt ?? -9) > 0.25) arrows(d);
      G.step(d);
      input.hits.clear();
      input.dx = input.dy = 0;
      t -= d;
    }
  }
  input.flush();
  /* nothing is drawn before its shader is ready: on the title the whole picture waits, in the game the thing stays invisible for a moment */ if (
    late?.length &&
    !G.started
  )
    return;
  if (late) for (const o of late) o.visible = false;
  G.xray?.update();
  G.mirror?.draw(raw);
  G.view.render(raw);
  if (late) for (const o of late) o.visible = true;
  G.pictures = (G.pictures ?? 0) + 1;
  frames++;
  since += raw;
  if (since > 1) {
    G.fps = frames / since;
    frames = since = 0;
    if (!G.paused && !G.hold) pace();
  }
};
G.lock = () => lock(G.canvas);
G.fullScreen = () => {
  if (!G.nolock && !new URLSearchParams(location.search).has('window')) full();
};
/* The mouse first, the whole screen second: asking for full screen uses up the click, and after that the browser refuses the mouse. */ G.grab =
  async () => {
    const ours = await G.lock();
    G.fullScreen();
    return ours;
  };
G.listen = listen;
G.spawn = spawn;
