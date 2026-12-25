// Crew: Microsoft Rocketbox characters sharing one set of motion-captured clips, lit from the ship's baked light.
// Faces are animated here: blinking, glances, and a mouth that follows the loudness of the voice line.
import * as THREE from 'three';
import { spawn, clipsFrom } from '../core/loader.js';
import { light, sunChunk, FIRE } from './materials.js';
import { ROOMS, LAMPS, Y } from './plan.js';
import { SUN } from './outside.js';
import { shape, SHELL } from './face.js';
import { heavier } from './heavy.js';
import { STRAND } from './hair.js';
import { createMimic } from './mimic.js';
import { createArms } from '../game/arm.js';
import { roomAt, people, ground } from './nav.js';
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    k = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  k.addColorStop(0, 'rgba(0,0,0,.72)');
  k.addColorStop(0.45, 'rgba(0,0,0,.35)');
  k.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = k;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
export const crewUniforms = () => ({
  uAmb: { value: new THREE.Vector3(0.5, 1, 0) },
  uKey: { value: new THREE.Vector3(0, 1, 0) },
  uWin: { value: new THREE.Vector3(0, 0.3, -1) },
  uSunK: { value: 0 },
  uFill: { value: new THREE.Vector3() }, // light held up to him from beside the camera, for a face that matters in the dark
  uSway: { value: new THREE.Vector3() },
});
export function crewMaterial(src, u) {
  const m = src.clone();
  m.onBeforeCompile = (s) => {
    if (src.userData.shell) {
      s.vertexShader = SHELL.vs(s.vertexShader);
      s.fragmentShader = SHELL.fs(s.fragmentShader);
    }
    if (src.userData.strand) {
      s.vertexShader = STRAND.vs(s.vertexShader);
      s.fragmentShader = STRAND.fs(s.fragmentShader);
    }
    Object.assign(s.uniforms, u, {
      uDay: light.day,
      uLamp: light.lamp,
      uRed: light.red,
      uPow: light.power,
      uFire: light.fire,
      uFireC: light.fireC,
      uHead: { value: /head/.test(src.name) ? 1 : 0 },
    });
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uAmb,uKey,uWin,uDay,uLamp,uRed,uPow,uFill;uniform float uSunK,uHead;\n' + FIRE,
      )
      .replace('#include <lights_fragment_begin>', sunChunk('uSunK'))
      .replace(
        '#include <lights_fragment_maps>',
        `{ vec3 nw=inverseTransformDirection(geometryNormal,viewMatrix);vec3 D=uDay*uAmb.r*uPow.x,Lm=uLamp*uAmb.g*uPow.y,Rd=uRed*uAmb.b*uPow.z;float up=.72+.28*nw.y;irradiance=(D*.6+Lm*.55+Rd)*up*.95+fireAt((vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition,nw);
vec3 kd=normalize((viewMatrix*vec4(uKey,0.)).xyz),wd=normalize((viewMatrix*vec4(uWin,0.)).xyz);IncidentLight q;q.visible=true;q.direction=kd;q.color=(Lm*.95+Rd*.6);RE_Direct_Physical(q,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);q.direction=wd;q.color=D*.95;RE_Direct_Physical(q,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
// a soft fill from beside the camera, so faces stay readable against the light
q.direction=normalize(vec3(.45,.4,1.));q.color=(Lm*.72+D*.36+Rd*.3)+uFill;RE_Direct_Physical(q,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
#if defined(USE_ENVMAP)
radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*.7;
#endif
#ifdef USE_MAP
// inside the mouth (always the same corner of the head's picture) it is dark and nothing shines
float mo=uHead*step(vMapUv.x,.2)*step(.625,vMapUv.y)*(1.-step(.125,vMapUv.x)*step(vMapUv.y,.76));reflectedLight.directSpecular*=1.-.94*mo;reflectedLight.directDiffuse*=1.-.45*mo;radiance*=1.-mo;irradiance*=1.-.45*mo;
#endif
}`,
      );
  };
  m.customProgramCacheKey = () => (src.userData.shell ? 'crewhair' : src.userData.strand ? 'crewstrand' : 'crew');
  return m;
}
// Light for anybody at a point of the ship: lets the baked light, the nearest lamp and the sky shine on him.
export function lightAt(u, p, room, ship) {
  const a = ship.probe(v.set(p.x, p.y + 1.1, p.z), 1.6),
    R = ROOMS[room];
  if (R.open) a[0] = Math.max(a[0], room === 'isl' ? 1.5 : 0.7);
  u.uAmb.value.set(...a);
  let best = 1e9;
  for (const l of LAMPS) {
    if (l.room !== room) continue;
    const d = (l.p[0] - p.x) ** 2 + (l.p[2] - p.z) ** 2;
    if (d < best) {
      best = d;
      u.uKey.value.set(l.p[0] - p.x, R.y + l.p[1] - p.y - 1.3, l.p[2] - p.z).normalize();
    }
  }
  u.uSunK.value = R.open || room === 'command' || room === 'vest' ? 1 : 0;
  if (R.open) u.uWin.value.set(0.3, 0.75, -0.5).normalize();
  else u.uWin.value.set(p.z < -5 ? -0.45 : 0.6, 0.25, p.z < -5 ? -0.85 : 0.2).normalize();
}
const turnE = new THREE.Euler(),
  ease = (a, b, k) => a + (b - a) * k,
  v = new THREE.Vector3(),
  v2 = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  m4 = new THREE.Matrix4(),
  X = new THREE.Vector3(1, 0, 0),
  Z = new THREE.Vector3(0, 0, 1),
  NONE = new THREE.Vector3();
export const cast = new Set();
// Speed (m/s) at which each clip's feet stand still on the floor; measured from the clips. Below 4.2 m/s nobody sprints.
const GAIT = { walk: 1.38, stroll: 0.76, hurry: 1.47, jog: 3.13, run: 5, limp: 3.2 };
// Walks through a corner in a curve: the points of the bend from where he is, past the corner, on to the next stretch.
function bend(P, p, speed) {
  const [K, N] = P,
    a = Math.hypot(K[0] - p.x, K[1] - p.z),
    b = Math.hypot(N[0] - K[0], N[1] - K[1]),
    R = Math.min(0.2 + 0.2 * speed, 0.5, b / 2);
  if (K.soft || a > R || a < 0.05 || b < 0.1) return;
  const cos = ((K[0] - p.x) * (N[0] - K[0]) + (K[1] - p.z) * (N[1] - K[1])) / (a * b);
  if (cos > 0.97 || cos < -0.8) return;
  const X = [K[0] + ((N[0] - K[0]) / b) * R, K[1] + ((N[1] - K[1]) / b) * R],
    at = (t, i, from) => (1 - t) ** 2 * from + 2 * t * (1 - t) * K[i] + t * t * X[i];
  P.splice(0, 1, ...[0.25, 0.5, 0.75, 1].map((t) => Object.assign([at(t, 0, p.x), at(t, 1, p.z)], { soft: true })));
}
// The place on his way that is so many metres ahead.
function ahead(P, p, left) {
  let x = p.x,
    z = p.z;
  for (const [a, b] of P) {
    const d = Math.hypot(a - x, b - z);
    if (d > left) return [x + ((a - x) / d) * left, z + ((b - z) / d) * left];
    left -= d;
    x = a;
    z = b;
  }
  return [x, z];
}
const rnd = (a, b) => a + Math.random() * (b - a);
let legClip = null;
const legs = (clips) => {
  if (!legClip) {
    const k = clips.find((x) => x.name === 'stroll');
    legClip = new THREE.AnimationClip(
      'steps',
      k.duration,
      k.tracks.filter((t) => /_(Thigh|Calf|Foot|Toe0)\./.test(t.name)),
    );
  }
  return legClip;
};
// who: model name. name: shown when you look at them. Options: at [x, z], y, ry, clip, seat (no blob shadow), solid.
export async function person(
  who,
  {
    name = '',
    role = '',
    at = [0, 0],
    y = 0,
    ry = 0,
    clip = 'idle',
    ship,
    offset = Math.random() * 6,
    solid = true,
    radius = 0.45,
    scale = 1,
    face = null,
  },
) {
  const [c, clips] = await Promise.all([spawn('crew/' + who), clipsFrom('crew/clips')]),
    u = crewUniforms(),
    root = new THREE.Group();
  if (face?.heavy) heavier(c.root, face.heavy);
  const own = face ? shape(c.root, face, ship?.renderer, ship?.renderer.shadowMap.enabled) : null,
    mane = own?.added.find((o) => o.name === 'hair');
  root.add(c.root);
  c.root.scale.setScalar(scale);
  root.position.set(at[0], y, at[1]);
  root.rotation.y = ry;
  const mats = [];
  c.root.traverse((o) => {
    if (o.isMesh && !o.material.isShaderMaterial) {
      o.material = crewMaterial(o.material, u);
      mats.push(o.material);
      o.castShadow = o.receiveShadow = true;
    }
  });
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.008;
  root.add(sh);
  sh.renderOrder = 1;
  const bone = {};
  c.root.traverse((o) => {
    if (o.isBone || /^Bip01/.test(o.name)) bone[o.name.replace('Bip01_', '')] = o;
  });
  const mimic = createMimic(
    bone,
    [...(name || who)].reduce((n, c) => n + c.charCodeAt(0) * 0.137, 0),
  );
  let cur = '',
    look = null,
    yaw = 0,
    pitch = 0,
    room = '',
    idle = clip,
    timer = 0;
  const from = new THREE.Vector3(1e9, 0, 0);
  // Everybody carries himself in his own way: bent forward or upright, one shoulder lower, arms close or wide. The two we know well were drawn by hand.
  const seed = [...(name || who)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7),
    bit = (n) => ((seed * (n * 0.7131 + 0.217)) % 1) * 2 - 1,
    plain = /sinan|commander/.test(who),
    habit = plain
      ? { lean: 0, tilt: 0, wide: 0, phase: 0 }
      : { lean: 0.02 + 0.055 * bit(1), tilt: 0.035 * bit(2), wide: 0.05 + 0.06 * bit(3), phase: (bit(4) + 1) / 2 };
  const seat = { t: rnd(2, 12), want: [0, 0, 0], a: [0, 0, 0], b: [0, 0, 0] };
  let going = 0,
    wide = false;
  // The mixer writes a bone only when its value changes; whoever turns a bone on top of the clip must first take back his own last turn.
  const own2 = new Map(),
    clean = (b) => {
      let o = own2.get(b);
      if (!o) own2.set(b, (o = { mine: new THREE.Quaternion(9, 9, 9, 9), clip: new THREE.Quaternion() }));
      if (b.quaternion.equals(o.mine)) b.quaternion.copy(o.clip);
      else o.clip.copy(b.quaternion);
      return o;
    };
  const act = {
    maned: !!mane,
    sleep: c.sleep,
    who,
    name,
    role,
    route: null,
    turn: null,
    notice: true,
    root,
    u,
    bone,
    radius,
    position: root.position,
    talking: 0,
    mood: null,
    smile: 0,
    brow: 0,
    hidden: false,
    glow: null, // light for his face where the room has none (see uFill); comes and goes softly
    shadow: sh,
    v: 0,
    spin: 0,
    stepW: 0,
    action: null,
    play(n, o) {
      if (n === cur && !o?.again) return null;
      cur = n;
      const a = c.play(n, { fade: 0.35, clips, ...o });
      if (a) act.action = a;
      return a;
    },
    get clip() {
      return cur;
    },
    // Play a clip once, then go back to the idle one.
    once(n, back = idle, o) {
      const a = act.play(n, { loop: false, ...o });
      timer = a ? a.getClip().duration / (o?.speed ?? 1) - 0.4 : 0;
      act.back = back;
      return timer;
    },
    // From a seat to his feet. The clip carries the hips forward, so he himself follows them while the next clip fades in.
    rise(back = idle, speed = 1.35) {
      const a = act.play('standup', { loop: false, fade: 0.25, speed });
      idle = back;
      timer = 0;
      act.rising = { t: 0, end: a ? a.getClip().duration / speed - 0.32 : 0, back, k: 0, d: null };
    },
    setIdle(n) {
      idle = n;
      act.play(n);
    },
    // Walk through [x, z] points. face: heading at the end. then: called on arrival.
    go(points, { speed = 1.3, clip = 'walk', face = null, then = null, end = null } = {}) {
      if (clip === 'run' && speed < 4.2) clip = 'jog';
      act.route = { P: points.slice(), speed, face, then, end, clip };
      const a = act.play(clip);
      if (a && habit.phase) a.time = habit.phase * a.getClip().duration; /* not everybody starts with the same foot */
      return act;
    },
    stop() {
      act.route = null;
      act.v = 0;
      act.play(idle);
    },
    put(x, y, z, h, n) {
      act.route = act.rising = null;
      act.turn = null;
      act.v = act.spin = 0;
      act.hands = {};
      act.legs = null;
      act.inRoom = null;
      act.stoop = 0;
      act.mood = act.base = null;
      act.smile = act.brow = act.moodT = 0;
      root.position.set(x, y, z);
      if (h !== undefined) root.rotation.y = h;
      if (n) act.setIdle(n);
      from.x = 1e9;
      people.add(act);
      act.hidden = false;
      act.root.visible = true;
      return act;
    },
    away() {
      act.route = null;
      act.hidden = true;
      root.visible = false;
      people.delete(act);
      return act;
    },
    // Getting going and stopping take a moment, the legs keep pace with the ground, and a turn on the spot is made of small steps.
    move(dt, cam) {
      const r = act.route,
        p = root.position,
        up = act.rising;
      if (up) {
        up.t += dt;
        if (up.d) {
          const k = Math.min(1, up.k + dt / 0.3);
          p.x += up.d[0] * (k - up.k);
          p.z += up.d[1] * (k - up.k);
          up.k = k;
          if (k >= 1) act.rising = null;
        } else if (up.t >= up.end) {
          bone.Pelvis.getWorldPosition(v);
          up.d = [v.x - p.x, v.z - p.z];
          act.play(up.back, { fade: 0.3 });
        }
      }
      if (r) {
        if (r.P.length > 1) bend(r.P, p, r.speed);
        const [x, z] = r.P[0],
          dx = x - p.x,
          dz = z - p.z,
          d = Math.hypot(dx, dz),
          last = r.P.length === 1,
          near =
            cam &&
            Math.hypot(cam.x - p.x, cam.z - p.z) < 0.62 &&
            Math.abs(cam.y - p.y) < 2.2 &&
            (cam.x - p.x) * dx + (cam.z - p.z) * dz > 0;
        if (d > 1e-3) act.turn = Math.atan2(dx, dz);
        const want =
          Math.min(
            near ? r.speed * 0.25 : r.speed,
            last ? r.speed * Math.sqrt((d + 0.01) / (0.1 + 0.35 * r.speed)) : 1e9,
          ) * Math.max(0.12, Math.min(1, Math.cos(act.turn - root.rotation.y) * 1.3));
        act.v += Math.max(-r.speed * 4 * dt, Math.min(r.speed * 2.2 * dt, want - act.v));
        const stepLen = Math.min(d, Math.max(0.1, act.v) * dt);
        if (d > 1e-4) {
          p.x += (dx / d) * stepLen;
          p.z += (dz / d) * stepLen;
          const g = ground(p.x, p.z, p.y, 0.7);
          if (g !== null) p.y += (g - p.y) * Math.min(1, dt * 14);
        }
        if (act.action && cur === r.clip) act.action.timeScale = Math.max(0.3, act.v / GAIT[r.clip]);
        if (last && !r.ending && d < 0.06 + 0.1 * r.speed) {
          r.ending = true;
          act.play(r.end ?? idle, { fade: 0.45 });
        }
        if (d - stepLen < 0.04) {
          r.P.shift();
          if (!r.P.length) {
            act.route = null;
            act.v = 0;
            act.turn = r.face;
            if (!r.ending) act.play(r.end ?? idle);
            r.then?.(act);
          }
        }
      }
      if (act.turn !== null && act.turn !== undefined) {
        let e = act.turn - root.rotation.y;
        e = Math.atan2(Math.sin(e), Math.cos(e));
        const go = !!act.route,
          max = go ? 5 : 2.7;
        act.spin += (Math.max(-max, Math.min(max, e * (go ? 8 : 5))) - act.spin) * Math.min(1, dt * 10);
        root.rotation.y += Math.abs(act.spin * dt) > Math.abs(e) ? e : act.spin * dt;
        if (Math.abs(e) < 0.01 && !go) act.turn = null;
      } else act.spin = 0;
      const w = !act.route && Math.abs(act.spin) > 0.45 && !/sit|stand|table|crouch|sleep/.test(cur) ? 1.3 : 0;
      if (w || act.stepW) {
        const a = (act.steps ??= c.layer(legs(clips)));
        if (!a.isRunning()) a.reset().play();
        act.stepW += (w - act.stepW) * Math.min(1, dt * 7);
        a.setEffectiveWeight(act.stepW);
        a.timeScale = 1.2;
        if (!w && act.stepW < 0.02) {
          a.stop();
          act.stepW = 0;
        }
      }
    },
    // A feeling on the face: for t seconds, or (t = 0) until further notice.
    feel(m, t = 0) {
      act.mood = m;
      if (t) act.moodT = t;
      else {
        act.base = m;
        act.moodT = 0;
      }
      return act;
    },
    base: null,
    moodT: 0,
    look(t, k = 1) {
      look = t;
      act.lookK = k;
    },
    lookK: 1,
    nodT: 9,
    // a nod that needs no clip, so that a man can also do it while he sits
    nod() {
      act.nodT = 0;
    },
    // Hands that hold something. at(): world point of the grip; dir, palm: how the hand lies there; k: how much (eases to want).
    hands: {},
    hold(s, at, o = {}) {
      const h = (act.hands[s] ??= { k: 0 });
      if (!at) h.want = 0;
      else
        Object.assign(
          h,
          { at, want: 1, dir: null, palm: null, pole: null, curl: 1, loose: 0, rate: 5, wrist: false },
          o,
        );
      return act;
    },
    letGo() {
      for (const h of Object.values(act.hands)) h.want = 0;
      return act;
    },
    arms(dt) {
      for (const s in act.hands) {
        const h = act.hands[s];
        h.k = ease(h.k, h.want, 1 - Math.exp(-dt * h.rate));
        if (h.k < 0.004) continue;
        act.arm ??= createArms(bone);
        const p = v2.copy(typeof h.at === 'function' ? h.at() : h.at),
          dir = typeof h.dir === 'function' ? h.dir() : h.dir,
          palm = typeof h.palm === 'function' ? h.palm() : h.palm;
        if (dir && !h.wrist) p.addScaledVector(dir, -0.085).addScaledVector(palm, -0.03);
        act.arm.reach(s, p.clone(), {
          dir,
          palm,
          pole: typeof h.pole === 'function' ? h.pole() : h.pole,
          curl: h.curl * Math.min(1, h.k * 1.2),
          loose: h.loose,
          k: h.k,
        });
      }
    },
    relight() {
      if (!ship || from.distanceToSquared(root.position) < 0.04) return;
      from.copy(root.position);
      room = ship.flight ? 'isl' : (act.inRoom ?? roomAt(root.position));
      lightAt(u, root.position, room, ship);
      const e = ship.envs[room];
      if (e && mats[0].envMap !== e)
        for (const m of mats) {
          m.envMap = e;
          m.needsUpdate = true;
        }
    },
    get room() {
      return room;
    },
    // long hair hangs a moment behind the head, and the wind on deck plays with it
    sway(dt) {
      bone.Head.getWorldPosition(v);
      act.lag ??= { p: v.clone(), v: new THREE.Vector3() };
      const L = act.lag;
      if (L.p.distanceToSquared(v) > 0.25) {
        L.p.copy(v);
        L.v.set(0, 0, 0);
      }
      L.v.addScaledVector(v2.subVectors(v, L.p), 170 * dt).multiplyScalar(Math.exp(-10 * dt));
      L.p.addScaledVector(L.v, dt);
      v2.subVectors(L.p, v).multiplyScalar(0.8);
      if (ROOMS[room]?.open) {
        const t = performance.now() * 0.001;
        v2.x += (Math.sin(t * 5.1) + Math.sin(t * 8.7 + 1)) * 0.0035;
        v2.z += 0.006 + Math.sin(t * 6.3) * 0.004;
      }
      v2.clampLength(0, 0.026);
      mane.updateWorldMatrix(true, false);
      u.uSway.value.copy(v2).applyQuaternion(q.setFromRotationMatrix(mane.matrixWorld).invert());
    },
    // After the mixer: aim head and eyes, blink, speak.
    face(dt, cam) {
      if (timer > 0 && (timer -= dt) <= 0) act.play(act.back);
      if (act.moodT > 0 && (act.moodT -= dt) <= 0) act.mood = act.base;
      const H = bone.Head,
        N = bone.Neck;
      if (!H) return;
      // The back: his habit while he walks, a lean into every curve, and nobody sits like a statue, now and then he shifts his weight.
      const table = /^table/.test(cur),
        sits = table || /^sit/.test(cur);
      going = ease(going, act.route ? 1 : 0, 1 - Math.exp(-dt * 4));
      if ((seat.t -= dt) < 0) {
        seat.t = rnd(6, 17);
        seat.want = table
          ? [rnd(-0.012, 0.02), rnd(-0.05, 0.05), rnd(-0.035, 0.035)]
          : [rnd(-0.05, 0.06), rnd(-0.09, 0.09), rnd(-0.05, 0.05)];
      }
      for (let i = 0, k = 1 - Math.exp(-dt * 2.6); i < 3; i++) {
        seat.a[i] = ease(seat.a[i], sits ? seat.want[i] : 0, k);
        seat.b[i] = ease(seat.b[i], seat.a[i], k);
      }
      const bow = act.stoop + going * habit.lean + seat.b[0],
        twist = seat.b[1],
        tilt = going * (habit.tilt - THREE.MathUtils.clamp(act.spin * act.v * 0.025, -0.1, 0.1)) + seat.b[2];
      for (const b of [bone.Spine1, bone.Spine2]) {
        const o = clean(b);
        if (Math.abs(bow) + Math.abs(twist) + Math.abs(tilt) < 1e-4) continue;
        b.parent.getWorldQuaternion(q2);
        q2.premultiply(q.copy(root.quaternion).invert());
        q.setFromEuler(turnE.set(bow / 2, twist / 2, tilt / 2, 'YXZ'));
        b.quaternion.premultiply(q2.clone().invert().multiply(q).multiply(q2));
        o.mine.copy(b.quaternion);
        b.updateWorldMatrix(false, true);
      }
      const spread = going > 0.01 && habit.wide && !Object.keys(act.hands).length;
      if (spread || wide) {
        wide = spread;
        for (const [s, d] of [
          ['L', 1],
          ['R', -1],
        ]) {
          const b = bone[s + '_UpperArm'],
            o = clean(b);
          if (!spread) continue;
          b.parent.getWorldQuaternion(q2);
          q2.premultiply(q.copy(root.quaternion).invert());
          q.setFromAxisAngle(Z, d * going * habit.wide);
          b.quaternion.premultiply(q2.clone().invert().multiply(q).multiply(q2));
          o.mine.copy(b.quaternion);
          b.updateWorldMatrix(false, true);
        }
      }
      // legs that lie another way than in the clip, for a low seat: { hip: knee higher, knee: foot forward }
      if (act.legs)
        for (const s of ['L', 'R'])
          for (const [n, a] of [
            ['Thigh', -act.legs.hip],
            ['Calf', -act.legs.knee],
          ]) {
            const b = bone[`${s}_${n}`],
              o = clean(b);
            b.parent.getWorldQuaternion(q2);
            q2.premultiply(q.copy(root.quaternion).invert());
            q.setFromAxisAngle(X, a);
            b.quaternion.premultiply(q2.clone().invert().multiply(q).multiply(q2));
            o.mine.copy(b.quaternion);
            b.updateWorldMatrix(false, true);
          }
      for (const b of [N, H]) if (b) clean(b);
      const target =
        look === 'cam'
          ? cam
          : (look ??
            (act.notice && cam && Math.hypot(cam.position.x - root.position.x, cam.position.z - root.position.z) < 2.7
              ? cam
              : null));
      let wy = 0,
        wp = 0;
      if (target) {
        H.getWorldPosition(v);
        v2.copy(target.isObject3D ? target.getWorldPosition(v2) : target).sub(v);
        q.copy(root.quaternion).invert();
        v2.applyQuaternion(q);
        wy = Math.atan2(v2.x, v2.z);
        wp = Math.atan2(v2.y - 0.07, Math.hypot(v2.x, v2.z));
        if (Math.abs(wy) > 1.9 || v2.length() > 9) wy = wp = 0;
        wy = THREE.MathUtils.clamp(wy, -1.15, 1.15) * act.lookK;
        wp = THREE.MathUtils.clamp(wp, -0.6, 0.5) * act.lookK;
      } else if (act.route) {
        // the eyes go round a corner before the feet do
        const [ax, az] = ahead(act.route.P, root.position, 0.5 + 0.7 * act.route.speed),
          dx = ax - root.position.x,
          dz = az - root.position.z;
        if (dx * dx + dz * dz > 0.16) {
          const e = Math.atan2(dx, dz) - root.rotation.y;
          wy = THREE.MathUtils.clamp(Math.atan2(Math.sin(e), Math.cos(e)), -0.8, 0.8) * 0.8;
        }
      }
      u.uFill.value.lerp(act.glow ?? NONE, 1 - Math.exp(-dt * 1.6));
      yaw = ease(yaw, wy, 1 - Math.exp(-dt * 4.5));
      pitch = ease(pitch, wp, 1 - Math.exp(-dt * 4.5));
      const h = mimic.update(dt, {
        talking: act.talking,
        mood: act.mood,
        smile: act.smile,
        brow: act.brow,
        target,
        eyes: [target ? (wy - yaw * 0.9) * 0.6 : 0, 0],
      });
      act.nodT += dt;
      const nod =
        act.nodT < 1.1
          ? 0.3 * Math.sin((act.nodT / 1.1) * Math.PI * 2 - 0.4) * Math.sin((act.nodT / 1.1) * Math.PI)
          : 0;
      for (const [b, k, n] of [
        [N, 0.35, 0.4],
        [H, 0.55, 0.6],
      ]) {
        if (!b) continue;
        b.parent.getWorldQuaternion(q2);
        q2.premultiply(q.copy(root.quaternion).invert());
        q.setFromEuler(turnE.set(-pitch * k - h.pitch * n + nod * n, yaw * k + h.yaw * n, h.roll * n, 'YXZ'));
        b.quaternion.premultiply(q2.clone().invert().multiply(q).multiply(q2));
        own2.get(b).mine.copy(b.quaternion);
      }
    },
    remove() {
      cast.delete(act);
      people.delete(act);
      own?.dispose();
      c.dispose();
      root.removeFromParent();
    },
  };
  const a = act.play(clip);
  if (a) a.time = offset % a.getClip().duration;
  if (ship) {
    ship.world.add(root);
    ship.hide.add(root);
  }
  act.relight();
  cast.add(act);
  if (solid) people.add(act);
  return act;
}
// Once per frame, after the animation mixers.
const cone = new THREE.Frustum(),
  m5 = new THREE.Matrix4(),
  ball = new THREE.Sphere();
export function updateCrew(dt, cam, visible, margin = 1.2) {
  if (cam) cone.setFromProjectionMatrix(m5.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const a of cast) {
    if (a.hidden) continue;
    a.move(dt, cam?.position);
    a.relight();
    const on = !visible || visible.has(a.room);
    a.sleep(!on);
    ball.center.copy(a.position);
    ball.center.y += 0.9;
    ball.radius = margin;
    a.root.visible = on && (!cam || a.mirrored || cone.intersectsSphere(ball)); // mirrored: a looking glass shows him as well
    if (on) {
      a.face(dt, cam);
      if (a.root.visible) {
        a.arms(dt);
        if (a.maned) a.sway(dt);
      }
    }
  }
}
