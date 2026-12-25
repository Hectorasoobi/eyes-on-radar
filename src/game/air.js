// Everything that flies: cockpit view, controls, guns, enemy pilots, fog and clouds, and the marks on the canopy glass.
import * as THREE from 'three';
import { G } from './game.js';
import { boom as blast } from './boom.js';
import { HOOD } from './hood.js';
import { plane, office, steer, advance, EYE } from './planes.js';
import { SEA, SUN, DECKY } from '../ship/outside.js';
import { SKY, createDome } from '../core/clouds.js';
import { lamp } from './fx.js';
import { dress } from './cockpit.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z),
  clamp = THREE.MathUtils.clamp,
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
  UP = V(0, 1, 0),
  DEG = Math.PI / 180;
const v = V(0, 0, 0),
  w = V(0, 0, 0),
  q = new THREE.Quaternion(),
  e = new THREE.Euler(0, 0, 0, 'YXZ'),
  M = new THREE.Matrix4(),
  rnd = (a) => (Math.random() - 0.5) * 2 * a;
export const air = {
  me: null,
  wing: null,
  spare: null,
  zeros: [],
  foes: [],
  shots: [],
  holes: [], // bullet holes in the canopy
  hurt: 0, // hits since take-off
  thr: 0,
  yaw: 0,
  pitch: 0,
  assist: 3.4 * DEG,
  mode: 'off',
  head: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
  buffet: 0,
  hands: 1,
  eng: 0,
  murk: 0,
  haze: 0.0011,
  bank: 1,
  alt: 0,
  load: 0,
};
G.air = air;
G.flying = () => air.mode === 'fly' || air.mode === 'deck' || air.mode === 'strip';
const PARK = { me: [-13, 1.88, 24], wing: [-21.5, 0, 1.5], spare: [-5.2, 0, -27] };
function blobShadow(p, y, r, wheels) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    k = g.createRadialGradient(64, 64, 4, 64, 64, 63);
  k.addColorStop(0, 'rgba(0,0,0,.75)');
  k.addColorStop(0.45, 'rgba(0,0,0,.42)');
  k.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = k;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c),
    m = (col) =>
      new THREE.MeshBasicMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        opacity: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
    a = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.2, r * 2.1), m()),
    b = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.5, r * 0.75), m());
  for (const s of [a, b]) {
    s.rotation.x = -Math.PI / 2;
    s.position.y = y + 0.03;
    s.renderOrder = 2;
    p.o.add(s);
  }
  b.position.z = -0.9;
  p.blobs = [
    [a, 0],
    [b, -0.9],
  ];
  {
    const g = new THREE.PlaneGeometry(0.62, 0.9),
      k = m();
    k.opacity = 0.95;
    /* and a small dark patch under every wheel */ for (const [x, z] of wheels) {
      const s = new THREE.Mesh(g, k);
      s.rotation.x = -Math.PI / 2;
      s.position.set(x, y + 0.035, z);
      s.renderOrder = 2;
      p.o.add(s);
      p.blobs.push([s, z]);
    }
  }
  p.blob = (on) => {
    for (const [s] of p.blobs) s.visible = on;
  };
}
export async function buildAir() {
  const world = G.ship.world,
    hi = G.quality === 'high';
  const [me, wing, spare, ...zeros] = await Promise.all([
    plane('spitfire.hi'),
    plane(hi ? 'wildcat.hi' : 'wildcat.lo'),
    plane(hi ? 'wildcat.hi' : 'wildcat.lo'),
    ...Array.from({ length: 4 }, () => plane(hi ? 'zero.hi' : 'zero.lo')),
  ]);
  Object.assign(air, { me, wing, spare, zeros });
  await document.fonts?.load('600 40px "Barlow Condensed"').catch(() => {});
  air.office = office(me);
  for (const p of [me, wing, spare, ...zeros]) {
    world.add(p.o);
    p.o.visible = false;
  }
  blobShadow(me, -1.88, 4.4, [
    [-0.88, -2.06],
    [0.88, -2.06],
    [0, 3.75],
  ]);
  for (const p of [wing, spare])
    blobShadow(p, 0, 4.4, [
      [-0.64, -2.28],
      [0.64, -2.28],
      [0, 2.76],
    ]);
  for (const p of [me, wing, spare]) p.blob(false);
  await dress(me);
  air.rig = new THREE.Group();
  air.rig.matrixAutoUpdate = false;
  world.add(air.rig);
  makeClouds(world);
  makeTracers(world);
  return air;
}
// On the ground a Spitfire rests on its tail wheel with the nose 13.5 degrees up; with speed the tail lifts. k: 1 = tail down, 0 = level.
// It turns around the main wheels, which are 2.06 m ahead of and 1.88 m below the middle of the plane.
export const TAIL = 0.233,
  settle = (k) => [
    1.88 * Math.cos(TAIL * k) - 2.06 * Math.sin(TAIL * k),
    1.88 * Math.sin(TAIL * k) + 2.06 * Math.cos(TAIL * k) - 2.06,
  ];
export function squat(k) {
  const { me } = air,
    a = TAIL * k,
    [h0, z0] = settle(me.tail ?? 0),
    [h, z] = settle(k),
    co = Math.cos(a),
    si = Math.sin(a);
  me.tail = k;
  me.pos.y += h - h0;
  me.pos.z += z - z0;
  me.o.rotation.x = a;
  for (const [s, at] of me.blobs) {
    s.rotation.x = -Math.PI / 2 - a;
    s.position.y = (0.03 - h) * co + at * si;
    s.position.z = (h - 0.03) * si + at * co;
  }
}
export function park(which = 'all') {
  const F = G.Y.F;
  for (const [k, p] of [
    ['me', air.me],
    ['wing', air.wing],
    ['spare', air.spare],
  ]) {
    const [x, y, z] = PARK[k];
    p.o.position.set(x, F + y, z);
    p.o.rotation.set(0, k === 'me' ? 0 : k === 'wing' ? -0.55 : 0.5, 0);
    p.o.visible = which === 'all' || k !== 'wing';
    p.setGear(1);
    p.blob(p.o.visible);
    p.rpm = 0;
    p.speed = 0;
  }
  air.me.tail = 0;
  squat(1);
  for (const z of air.zeros) z.o.visible = false;
  air.foes.length = 0;
  canopy(1);
}
export const canopy = (k) => {
  air.me.part.hood.position.z = -HOOD * k;
}; // 0 shut, 1 open
export const hideAir = () => {
  air.calm?.();
  for (const p of [air.me, air.wing, air.spare, ...air.zeros]) if (p) p.o.visible = false;
  air.foes.length = 0;
  air.shots.length = 0;
  air.again = null;
  if (tracers) tracers.geometry.instanceCount = 0;
  air.mode = 'off';
  if (clouds) clouds.mesh.visible = wisps.visible = false;
  G.view.cloudK = 0;
  if (air.pyre) air.pyre.visible = false;
  G.ship.group.visible = true;
  if (air.rig && G.body?.root.parent === air.rig) {
    G.ship.world.add(G.body.root);
    G.body.root.visible = false;
    if (G.body.u.uGlove) G.body.u.uGlove.value = 0;
  }
  G.ship.flight = false;
  G.ship.sea.fly?.(false);
  G.ship.group.rotation.z = 0;
  G.ship.group.position.set(0, 0, 0);
  for (const l of Object.values(air.loops ?? {})) l?.stop(0.4);
  air.loops = {};
  G.ui.$('fly').className = '';
  G.ui.$('foes').innerHTML = '';
  for (const f of [air.me, air.wing, ...air.zeros])
    if (f) {
      f.dead = false;
      f.mark = null;
    }
  if (air.me) {
    air.me.vel = null;
    air.me.stall = 0;
    air.me.gearK = 0;
  }
  Object.assign(air, {
    holes: [],
    hurt: 0,
    rise: 0,
    want: null,
    floor: undefined,
    guard: 0,
    height: null,
    drop: false,
    look: false,
    stickIn: null,
    maxG: undefined,
    flap: 0,
  });
  air.wingOff = null;
  air.auto = false;
  air.beacon = null;
  G.cam.near = 0.04;
  G.cam.far = 1400;
  G.cam.updateProjectionMatrix();
};

// ---- the pilot's hands ----
export const GRIP = V(-0.094, 0.238, 0.892);
export function sit() {
  const B = G.body;
  if (!B) return;
  air.rig.add(B.root);
  B.root.visible = true;
  if (B.u.uGlove) B.u.uGlove.value = 1;
  B.u.uAmb.value.set(0.95, 0, 0.0);
  B.u.uSunK.value = 1;
  B.u.uKey.value.copy(SUN);
  B.u.uWin.value.set(0, 1, 0);
  B.mats.root.traverse((o) => {
    if (o.isMesh) {
      o.material.envMap = G.ship.envs.isl;
      o.material.needsUpdate = true;
    }
  });
}
function hands() {
  const B = G.body;
  if (!B || B.root.parent !== air.rig || air.hands <= 0) return;
  const { me, rig } = air,
    st = me.part.stick;
  rig.matrix.identity();
  rig.matrixWorld.identity();
  const sx = clamp(me.wr * 0.05, -0.1, 0.1),
    sy = clamp(-me.wp * 0.05, -0.07, 0.09);
  if (st) {
    air.stick ??= st.quaternion.clone();
    st.quaternion.copy(air.stick);
    st.rotateX(-sy * 1.1);
    st.rotateZ(-sx * 1.2);
  }
  B.apply({
    x: 0,
    y: -0.185,
    z: 0.45,
    yaw: 0,
    lean: 0.1,
    hipL: 2.12,
    hipR: 2.12,
    kneeL: 1.72,
    kneeR: 1.72,
    bend: 0.06,
    spread: 0.12,
    neck: 0,
  });
  const g = air.gripAt ?? GRIP;
  v.copy(g);
  if (!air.gripAt) v.add(w.set(sx * 0.42, 0, sy * 0.42));
  const R = {
      at: v,
      o: { pole: V(-0.55, -1, -0.1), dir: V(0.34, 0.12, 1), palm: V(1, -0.25, -0.2), curl: air.gripAt ? 0.5 : 1.15 },
    },
    L = {
      at: air.office.knobAt.clone().add(V(-0.03, 0.024, -0.082)),
      o: { pole: V(0.6, -1, -0.2), dir: V(0.12, -0.2, 1), palm: V(0.25, -1, -0.15), curl: 1.2 },
    };
  if (air.arms) air.arms(B, { L, R }); /* both hands busy with something else */
  else {
    B.reach('R', R.at, R.o);
    B.reach('L', L.at, L.o);
  }
  B.u.uKey.value.copy(SUN).applyQuaternion(q.copy(me.q)).normalize();
  rig.matrix.copy(me.root.matrixWorld);
  rig.matrixWorldNeedsUpdate = true;
  rig.updateMatrixWorld(true);
}

// ---- view from the cockpit ----
export function cockpit(dt, free = true) {
  const { me, head: h } = air,
    cam = G.cam,
    t = G.time;
  me.o.updateMatrixWorld(true);
  const look = air.lookAt;
  let yaw = 0,
    pitch = -(me.tail ?? 0) * TAIL * 0.5;
  /* nose up on the ground: the pilot looks down over it */ if (look) {
    w.copy(look)
      .applyMatrix4(M.copy(me.o.matrixWorld).invert())
      .sub(v.set(EYE.x, EYE.y, -EYE.z));
    yaw = Math.atan2(-w.x, -w.z);
    pitch = Math.atan2(w.y, Math.hypot(w.x, w.z));
  } else if (free) {
    aimDir(w).applyQuaternion(q.copy(me.q).invert());
    yaw = Math.atan2(-w.x, -w.z) * 0.62;
    pitch = Math.asin(clamp(w.y, -1, 1)) * 0.55;
  }
  const R = air.look ? 16 : look ? 2.6 : 5;
  h.yaw = damp(h.yaw, clamp(yaw + (air.peekX ?? 0), -2.35, 2.35), R, dt);
  const bow = air.bow ?? 0;
  /* looking down into the lap */ h.pitch = damp(
    h.pitch,
    clamp(pitch + (air.peekY ?? 0) + (air.up ?? 0) - 0.98 * bow, -0.9 - 0.3 * bow, 1.0),
    air.look ? 16 : 5,
    dt,
  );
  h.x = damp(
    h.x,
    Math.abs(h.yaw) > 1.2 ? -Math.sign(h.yaw) * 0.13 : clamp(-me.wy * 0.035 - h.yaw * 0.05, -0.05, 0.05),
    3,
    dt,
  );
  h.y = damp(h.y, -clamp(me.wp, -0.6, 1) * 0.02 - air.load * 0.022, 4, dt); /* pressed down into the seat */
  h.z = damp(h.z, -air.load * 0.03, 3, dt);
  const b = air.buffet,
    n = (f, o) => Math.sin(t * f + o) * Math.sin(t * f * 0.61 + o * 1.7),
    s = Math.min(1.4, G.player.shake),
    k = b * 0.0035 + s * s * 0.014;
  G.player.shake = Math.max(0, G.player.shake - dt * 0.9);
  v.set(EYE.x - h.x + n(43, 1) * k, EYE.y + (air.rise ?? 0) + h.y + n(57, 2) * k, EYE.z + h.z + n(39, 3) * k * 0.6);
  air.eye = v.clone();
  me.root.localToWorld(v);
  cam.position.copy(v);
  e.set(h.pitch + n(33, 5) * k * 0.7, h.yaw + n(29, 6) * k * 0.6, -me.wr * 0.012 + n(37, 7) * k * 0.8);
  cam.quaternion.copy(me.q).multiply(q.setFromEuler(e));
  const f = 70 + clamp((me.speed - 40) / 80, 0, 1) * 8 - (air.zoom ?? 0) * 26;
  if (Math.abs(cam.fov - f) > 0.05) {
    cam.fov = damp(cam.fov, f, 4, dt);
    cam.updateProjectionMatrix();
  }
  G.player.pos.copy(cam.position);
  hands();
}
export const aimDir = (o = V(0, 0, 0)) =>
  o.set(-Math.sin(air.yaw) * Math.cos(air.pitch), Math.sin(air.pitch), -Math.cos(air.yaw) * Math.cos(air.pitch));
export const pointAim = (d) => {
  air.yaw = Math.atan2(-d.x, -d.z);
  air.pitch = Math.asin(clamp(d.y / (d.length() || 1), -1, 1));
};

// ---- flying ----
export function engineSound(dt) {
  const L = (air.loops ??= {}),
    { me } = air,
    r = me.rpm / 26;
  if (me.rpm > 0.5) {
    /* on the ambience bus, so the engine steps back while someone speaks on the radio */ L.idle ??= G.audio.loop(
      'sfx/engine_idle',
      { vol: 0 },
    );
    L.run ??= G.audio.loop('sfx/engine_run', { vol: 0 });
    const run = clamp((r - 0.35) * 1.9, 0, 1);
    L.idle.set((1 - run) * 0.26, 0.12);
    L.run.set(run * (0.13 + air.thr * 0.12), 0.12);
    const p = 0.72 + r * 0.32 + clamp((me.speed - 70) / 400, -0.05, 0.12) - me.fwd.y * 0.08;
    if (L.run.rate) L.run.rate(p, 0.15);
    if (L.idle.rate) L.idle.rate(0.75 + r * 0.9, 0.15);
  }
  if (air.mode === 'fly') {
    L.wind ??= G.audio.loop('amb/cockpit_wind', { vol: 0, to: 'amb' });
    L.wind.set(clamp(me.speed / 110, 0, 1.2) * 0.28 + Math.abs(me.wp) * 0.16, 0.2);
  }
}
export function wingman(dt, off = V(18, 1.2, -13), k = 1) {
  const W = air.wing,
    { me } = air;
  if (!W.o.visible || W.busy) return;
  v.copy(off);
  v.x += Math.sin(G.time * 0.5) * 1.2;
  v.y += Math.sin(G.time * 0.73 + 1) * 0.8;
  e.set(0, Math.atan2(-me.fwd.x, -me.fwd.z), 0);
  w.copy(v).applyEuler(e).add(me.pos);
  const gap = v.subVectors(w, W.pos),
    ahead = gap.dot(me.fwd);
  gap.addScaledVector(me.fwd, 70);
  steer(W, gap.normalize(), dt, { turn: 1.4, maxBank: 0.9 });
  W.speed = damp(W.speed, clamp(me.speed + ahead * 0.7, 40, 175), 2.2 * k, dt);
  advance(W, dt);
  {
    v.subVectors(W.pos, me.pos);
    const d = v.length();
    if (d < 17) {
      if (d < 1 || Math.abs(v.y) < 1) v.y += 2;
      W.pos.addScaledVector(v.normalize(), (17 - d) * Math.min(1, dt * 5));
    }
  }
  W.rpm = 24;
  W.spin(dt);
}

// ---- guns ----
let tracers;
function makeTracers(world) {
  const n = 160,
    g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  tracers = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'attribute vec4 a;attribute vec4 b;varying vec2 u;varying float k;void main(){u=position.xy;k=b.w;vec4 h=modelViewMatrix*vec4(a.xyz,1.),t=modelViewMatrix*vec4(a.xyz-b.xyz*a.w,1.);vec4 p=mix(t,h,position.y*.5+.5);vec2 d=h.xy/-min(h.z,-.1)-t.xy/-min(t.z,-.1);d=length(d)<1e-5?vec2(0.,1.):normalize(d);p.xy+=vec2(-d.y,d.x)*position.x*(.035+.0011*-p.z);gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'varying vec2 u;varying float k;void main(){float g=pow(1.-abs(u.x),1.5)*smoothstep(-1.,.8,u.y);vec3 c=k>.5?vec3(.55,1.,.5):vec3(1.,.62,.24);gl_FragColor=vec4(c*g*6.,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }),
  );
  tracers.frustumCulled = false;
  tracers.renderOrder = 22;
  world.add(tracers);
}
export const shoot = (p, d, sp, foe, life = 1.15) => {
  if (air.shots.length < 158) air.shots.push({ p: p.clone(), v: d.clone().multiplyScalar(sp), t: life, foe });
};
const WINGS = [V(2.2, -0.1, 2.0), V(-2.2, -0.1, 2.0), V(2.65, -0.06, 1.9), V(-2.65, -0.06, 1.9)];
let gunT = 0,
  gunI = 0;
export const lead = (from, f, out = V(0, 0, 0)) => {
  const d = f.pos.distanceTo(from),
    t = d / 640;
  return out.copy(f.pos).addScaledVector(f.fwd, f.speed * t);
};
export function guns(dt) {
  const { me } = air,
    I = G.input,
    on = air.guns !== false && (I.held('Mouse0', air.drop ? '' : 'Space') || air.autoFire);
  const L = (air.loops ??= {});
  if (on && !air.firing) {
    L.guns ??= G.audio.loop('sfx/guns', { vol: 0, to: 'sfx' });
    L.guns.set(0.62, 0.03);
  }
  if (!on && air.firing) L.guns?.set(0, 0.07);
  air.firing = on;
  if (!on) {
    gunT = 0;
    return;
  }
  let best = null,
    ba = air.assist * (air.easy ? 1.7 : 1);
  for (const f of air.foes) {
    if (f.dead) continue;
    lead(me.pos, f, v).sub(me.pos);
    const d = v.length();
    if (d > 700) continue;
    const a = Math.min(
      Math.acos(clamp(v.normalize().dot(me.fwd), -1, 1)),
      Math.acos(clamp(w.subVectors(f.pos, me.pos).normalize().dot(me.fwd), -1, 1)),
    );
    if (a < ba + 5 / d) {
      ba = a;
      best = f;
    }
  }
  air.locked = best;
  gunT += dt;
  while (gunT > 0.034) {
    gunT -= 0.034;
    const o = me.root.localToWorld(WINGS[gunI++ % 4].clone()),
      d = V(0, 0, 0);
    if (best) lead(o, best, d).sub(o);
    else d.copy(me.pos).addScaledVector(me.fwd, 320).sub(o);
    d.normalize();
    const s = 0.0042;
    d.x += rnd(s);
    d.y += rnd(s);
    d.z += rnd(s);
    shoot(o, d.normalize(), 640 + me.speed, false);
    if (gunI % 2)
      G.fx.emit('flash', o, [me.fwd.x * me.speed, me.fwd.y * me.speed, me.fwd.z * me.speed], {
        size: 0.55,
        jitter: 0.05,
      });
  }
}
export function bullets(dt) {
  const A = tracers.geometry.attributes.a,
    B = tracers.geometry.attributes.b,
    S = air.shots;
  let n = 0;
  for (const s of S) {
    s.t -= dt;
    if (s.t <= 0) continue;
    const step = s.v.length() * dt;
    let gone = false;
    const test = (f, r) => {
      v.subVectors(f.pos, s.p);
      const L = clamp(v.dot(w.copy(s.v).normalize()), 0, step);
      return v.addScaledVector(w, -L).lengthSq() < r * r;
    };
    if (s.pal) {
      /* Sinan's rounds are for show; his kills are timed */
    } else if (s.foe) {
      if (!s.miss && test(air.me, 5)) {
        gone = true;
        hurt(s);
      }
    } else
      for (const f of air.foes)
        if (!f.dead && test(f, 5.2)) {
          gone = true;
          f.hp -= 8.5 * (air.easy ? 1.5 : 1);
          if (f.guard) f.hp = Math.max(f.hp, 24);
          f.lastHit = G.time;
          const p = v
              .copy(f.pos)
              .add(w.set(rnd(1.6), rnd(0.5), rnd(1.6)))
              .clone(),
            F = [f.fwd.x * f.speed, f.fwd.y * f.speed, f.fwd.z * f.speed];
          G.fx.emit('flash', p, F, { size: 1.5, jitter: 0 });
          if (Math.random() < 0.6) G.fx.emit('spark', p, F, { n: 5, spread: 14, size: 3, life: 0.5 });
          G.audio.play('sfx/bullet_hit', { vol: 0.32, rate: 0.9 + Math.random() * 0.4, at: f.pos, ref: 60, dur: 0.4 });
          if (f.hp <= 0) kill(f, 'me');
          break;
        }
    if (gone) {
      s.t = 0;
      continue;
    }
    s.p.addScaledVector(s.v, dt);
    s.v.y -= 6 * dt;
    if (s.foe && air.mode !== 'fly' && s.p.y < G.Y.F + 0.05 && s.p.x > -28 && s.p.x < 4.5 && Math.abs(s.p.z) < 66) {
      /* rounds stitching across the planks */ s.t = 0;
      const p = v.set(s.p.x, G.Y.F + 0.06, s.p.z);
      G.fx.emit('spark', p, [0, 2.4, 0], { n: 4, spread: 2 });
      G.fx.emit('dust', p, [0, 1.6, 0], { size: 0.5, a: 0.5, color: [0.5, 0.42, 0.32] });
      if (Math.random() < 0.3)
        G.audio.play('sfx/bullet_hit', { vol: 0.5, at: p, ref: 8, dur: 0.3, rate: 0.9 + Math.random() * 0.4 });
      continue;
    }
    if (s.p.y < SEA) {
      s.t = 0;
      if (Math.random() < 0.3)
        G.fx.emit('spray', s.p, [0, 6, 0], { size: 1.2, life: 0.5, a: 0.6, color: [0.85, 0.9, 0.92] });
      continue;
    }
    A.setXYZW(n, s.p.x, s.p.y, s.p.z, 0.016);
    B.setXYZW(n, s.v.x, s.v.y, s.v.z, s.foe ? 1 : 0);
    n++;
  }
  for (let i = S.length - 1; i >= 0; i--) if (S[i].t <= 0) S.splice(i, 1);
  tracers.geometry.instanceCount = n;
  A.needsUpdate = B.needsUpdate = true;
}
// Every few hits one bullet comes through the canopy; the holes stay until she is on the ground.
const HOLES = [
  { at: 2, x: -0.41, y: 0.29, size: 0.36 },
  { at: 8, x: 0.92, y: 0.4, size: 0.5 },
  { at: 15, x: -0.15, y: 0.2, size: 0.2 },
];
export function crack() {
  const h = HOLES[air.holes.length];
  if (!h) return;
  air.holes.push({ x: h.x + rnd(0.05), y: h.y + rnd(0.04), z: -1, size: h.size, t: 0 });
  G.audio.play('sfx/glass', { vol: 0.75, rate: 1.25, dur: 1.2 });
  G.shake(0.9);
}
let hurtT = 0;
function hurt(s) {
  if (G.time - hurtT < 0.12) return;
  hurtT = G.time;
  const { me } = air;
  G.shake(0.55);
  G.audio.play('sfx/bullet_hit', { vol: 0.9, rate: 0.7 + Math.random() * 0.5, dur: 0.5 });
  const p = me.root.localToWorld(V(rnd(3), 0.15, 1.2 + rnd(1.2)));
  G.fx.emit('spark', p, [me.fwd.x * me.speed, 3 + me.fwd.y * me.speed, me.fwd.z * me.speed], {
    n: 12,
    spread: 5,
    size: 1.4,
    life: 0.5,
  });
  G.fx.emit('flash', p, [me.fwd.x * me.speed, 0, me.fwd.z * me.speed], { size: 0.9, jitter: 0 });
  air.hurt++;
  air.wound = (air.wound ?? 0) + 1;
  if (air.hurt >= HOLES[air.holes.length]?.at) crack();
  const f = G.view.fx;
  f.white.value = 0.16;
}
export function kill(f, by) {
  if (f.dead) return;
  f.dead = true;
  if (!f.burn) {
    f.burn = G.fx.burner();
    f.burn.scale.set(1.5, 1.5, 10.5);
    f.burn.position.set(0, 0.15, -2.2);
    f.o.add(f.burn);
  }
  f.burn.visible = true;
  f.guard = false;
  f.by = by;
  f.fall = 0;
  f.spinK = rnd(2.4) || 1.5;
  G.fx.burst(f.pos, 3.2);
  blast(f.pos.clone(), { kind: 'air', size: 1.1, vol: 1, ref: 95 });
  air.killed = f;
  air.kills = (air.kills ?? 0) + 1;
  f.onDead?.(by);
}
// ---- enemy pilots ----
// kind: how he flies. 'run' stays ahead of the player and weaves, 'pass' attacks head-on, 'tail' sits behind and shoots, 'free' follows f.goal.
// One model, four paint jobs: the names the Allies gave them.
const PAINT = { zero: [0.46, 0.5, 0.42], kate: [0.17, 0.3, 0.17], val: [0.5, 0.52, 0.54], oscar: [0.42, 0.34, 0.2] };
export function foe(i, pos, dir, o = {}) {
  const f = air.zeros[i];
  f.mark?.remove();
  /* its old marker would stay on the screen */ Object.assign(
    f,
    {
      hp: 100,
      dead: false,
      gone: false,
      kind: 'run',
      speed: 90,
      dist: 170,
      t: 0,
      phase: Math.random() * 6,
      weave: 1,
      side: 0,
      high: 0,
      onDead: null,
      guard: false,
      roll: 0,
      fall: 0,
      heard: false,
      trail: 0,
      shot: 0,
      wr: 0,
      wp: 0,
      wy: 0,
      mark: null,
      type: 'zero',
    },
    o,
  );
  f.label = f.type.toUpperCase();
  f.paint?.(...PAINT[f.type]);
  f.pos.copy(pos);
  f.o.quaternion.setFromRotationMatrix(M.lookAt(V(0, 0, 0), dir, UP));
  f.fwd.copy(dir).normalize();
  f.o.visible = true;
  if (f.burn) f.burn.visible = false;
  f.rpm = 26;
  if (!air.foes.includes(f)) air.foes.push(f);
  return f;
}
export function foes(dt) {
  const { me } = air;
  air.course = (air.course ?? me.fwd.clone())
    .lerp(me.fwd, 1 - Math.exp(-dt * 0.8))
    .setY(0)
    .normalize();
  for (const f of air.foes) {
    f.t += dt;
    f.spin(dt);
    if (f.dead) {
      f.fall += dt;
      f.fwd.y = damp(f.fwd.y, -0.75, 0.9, dt);
      f.fwd.normalize();
      q.setFromRotationMatrix(M.lookAt(V(0, 0, 0), f.fwd, UP));
      f.roll = (f.roll ?? 0) + f.spinK * dt;
      f.q.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), f.roll));
      f.speed = damp(f.speed, 74, 0.4, dt);
      f.pos.addScaledVector(f.fwd, f.speed * dt);
      f.trail += dt;
      while (f.trail > 0.018) {
        f.trail -= 0.018;
        v.copy(f.pos).addScaledVector(f.fwd, -4.5 - f.trail * f.speed);
        G.fx.emit('black', v, [f.fwd.x * 14, 1, f.fwd.z * 14], {
          size: 1.55,
          spread: 0.7,
          life: 0.55,
          a: 0.92,
          color: [0.07, 0.065, 0.06],
          jitter: 0.35,
        });
      }
      if (f.pos.y < SEA + 0.5 && !f.gone) {
        f.gone = true;
        f.o.visible = false;
        const p = f.pos.clone().setY(SEA + 0.5);
        for (let i = 0; i < 16; i++)
          G.fx.emit('spray', p, [rnd(6), 9 + Math.random() * 16, rnd(6)], {
            n: 2,
            size: 3.4,
            life: 1.6,
            a: 0.8,
            color: [0.85, 0.9, 0.92],
            jitter: 2,
          });
        G.fx.burst(p, 2.4);
        G.audio.play('sfx/splash', { vol: 0.8, at: p, ref: 60 });
      }
      continue;
    }
    if (f.kind === 'run') {
      const D = f.dist * (air.easy ? 0.75 : 1),
        a = f.weave * (air.easy ? 0.45 : 1),
        s = G.time * 0.62 + f.phase,
        r = v.set(-air.course.z, 0, air.course.x);
      w.copy(me.pos)
        .addScaledVector(air.course, D + 80)
        .addScaledVector(r, f.side + Math.sin(s) * 62 * a + Math.sin(s * 2.3) * 14 * a);
      w.y = clamp(me.pos.y + f.high + Math.sin(s * 1.4 + 1) * 24 * a, SEA + 30, SEA + 420);
      const ahead = v.subVectors(f.pos, me.pos).dot(air.course);
      steer(f, w.sub(f.pos).normalize(), dt, { turn: 1.25, maxBank: 1.35, rollK: 4 });
      f.speed = damp(f.speed, clamp(me.speed + (D - ahead) * 0.55, 48, 190), 1.4, dt);
    } else if (f.kind === 'pass') {
      w.copy(me.pos)
        .addScaledVector(me.fwd, me.speed * 0.6)
        .add(f.off ?? v.set(0, 6, 0));
      if (f.t > (f.brk ?? 9) || w.clone().sub(f.pos).dot(f.fwd) < 60) {
        w.copy(f.pos).addScaledVector(f.fwd, 100);
        w.y += 30;
        w.addScaledVector(v.set(-f.fwd.z, 0, f.fwd.x), (f.off?.x ?? 1) > 0 ? 40 : -40);
      }
      steer(f, w.sub(f.pos).normalize(), dt, { turn: 0.8, maxBank: 1.1 });
    } else if (f.kind === 'tail') {
      e.set(0, Math.atan2(-me.fwd.x, -me.fwd.z), 0);
      w.set(Math.sin(G.time * 0.9) * 9, 4, f.dist)
        .applyEuler(e)
        .add(me.pos);
      const gap = v.subVectors(w, f.pos),
        ahead = gap.dot(me.fwd);
      gap.addScaledVector(me.fwd, 90);
      steer(f, gap.normalize(), dt, { turn: 1.5, maxBank: 1.2 });
      f.speed = damp(f.speed, clamp(me.speed + ahead * 0.8, 50, 170), 2, dt);
    } else if (f.goal) {
      steer(f, w.subVectors(f.goal, f.pos).normalize(), dt, { turn: 1.2, maxBank: 1.3 });
    }
    if (f.pos.y < SEA + 16) f.pos.y = SEA + 16;
    advance(f, dt);
    if (f.hp < 62) {
      f.trail += dt;
      const gap = 1.05 / f.speed;
      /* a puff every metre, or it looks like beads */ while (f.trail > gap) {
        f.trail -= gap;
        v.copy(f.pos).addScaledVector(f.fwd, 1.5 - f.trail * f.speed);
        const d = f.hp < 32;
        G.fx.emit(d ? 'black' : 'smoke', v, [0, 0.5, 0], {
          size: d ? 0.95 : 1.15,
          spread: 0.45,
          life: 0.32,
          a: d ? 0.34 : 0.2,
          jitter: 0.3,
          color: d ? [0.12, 0.11, 0.1] : [0.55, 0.55, 0.55],
        });
      }
    }
    if (f.fires) {
      f.shot -= dt;
      if (f.shot < 0) {
        f.burst = (f.burst ?? 0) - 1;
        f.shot = f.burst > 0 ? 0.07 : 0.5 + Math.random() * 0.6;
        if (f.burst <= -1) f.burst = 9;
        if (f.burst > 0) {
          w.copy(me.pos).addScaledVector(me.fwd, (me.speed * f.pos.distanceTo(me.pos)) / 520);
          const miss = Math.random() > (f.aim ?? 0.12);
          if (miss) w.add(v.set(rnd(9), 3 + rnd(7), rnd(9)));
          const o = f.o.localToWorld(V(f.burst % 2 ? 1.6 : -1.6, 0, -2.4));
          shoot(o, w.sub(o).normalize(), 520, true, 1.6);
          air.shots.at(-1).miss = miss;
          G.fx.emit('flash', o, [f.fwd.x * f.speed, f.fwd.y * f.speed, f.fwd.z * f.speed], { size: 1.2, jitter: 0 });
          if (f.burst % 3 === 0)
            G.audio.play('sfx/guns', { vol: 0.5, at: f.pos, ref: 50, dur: 0.22, offset: 0.2, rate: 0.86 });
        }
      }
    }
    if (!f.heard && f.pos.distanceTo(me.pos) < 95 && f.kind === 'pass') {
      f.heard = true;
      G.audio.play('sfx/enemy_flyby', { vol: 1.1, at: f.pos, ref: 45 });
      G.shake(0.5);
    }
  }
  for (let i = air.foes.length - 1; i >= 0; i--) if (air.foes[i].gone) air.foes.splice(i, 1);
}

// ---- marks on the glass ----
export function hud(dt, on = true) {
  const { me } = air,
    box = G.ui.$('foes'),
    W = innerWidth,
    H = innerHeight,
    cam = G.cam;
  G.ui.$('fly').className = on && !G.hideHud ? 'on' : '';
  cam.updateMatrixWorld();
  const put = (el, p, edge) => {
    v.copy(p).applyMatrix4(cam.matrixWorldInverse);
    const behind = v.z > 0;
    v.applyMatrix4(cam.projectionMatrix);
    let x = v.x,
      y = v.y;
    if (behind) {
      x = -x;
      y = -y;
    }
    const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.84),
      out = behind || m > 1;
    if (out && edge) {
      const k = m || 1e-3;
      x /= k;
      y /= k;
    }
    el.style.left = (x * 0.5 + 0.5) * W + 'px';
    el.style.top = (-y * 0.5 + 0.5) * H + 'px';
    return out;
  };
  air.aimEl ??= (() => {
    const a = document.createElement('div');
    a.id = 'aim';
    box.parentNode.append(a);
    return a;
  })();
  aimDir(w).multiplyScalar(500).add(cam.position);
  air.aimEl.style.display = air.free === false || put(air.aimEl, w, false) ? 'none' : '';
  const show = (f, pal) => {
    if (!f.mark) {
      f.mark = document.createElement('div');
      f.mark.innerHTML = '<b></b>';
      box.append(f.mark);
    }
    const hide = !f.o.visible || (f.dead && !pal) || f.unseen;
    f.mark.style.display = hide ? 'none' : '';
    if (hide) return;
    const out = put(f.mark, f === air.wing ? V(f.pos.x, f.pos.y + 1.4, f.pos.z) : f.pos, true),
      d = f.pos.distanceTo(me.pos);
    f.mark.className =
      'mark' + (pal ? ' pal' : '') + (out ? ' far' : '') + (air.locked === f && air.firing ? ' hot' : '');
    f.mark.firstChild.textContent =
      f === air.beacon
        ? `${f.label}  ${(d / 1000).toFixed(1)} km`
        : pal
          ? 'SINAN'
          : `${f.label}  ${Math.round(d / 10) * 10}`;
  };
  for (const f of air.foes) show(f);
  for (const z of air.zeros)
    if (z.mark && !air.foes.includes(z)) {
      z.mark.remove();
      z.mark = null;
    }
  if (air.wing?.o.visible && air.mode === 'fly') show(air.wing, true);
  if (air.beacon) show(air.beacon, !air.beacon.foe);
  if (air.beaconWas && air.beaconWas !== air.beacon) air.beaconWas.mark?.remove();
  air.beaconWas = air.beacon;
  air.leadEl ??= (() => {
    const a = document.createElement('div');
    a.className = 'lead';
    box.parentNode.append(a);
    return a;
  })();
  let near = null,
    nd = 520;
  for (const f of air.foes)
    if (!f.dead && !f.unseen) {
      const d = f.pos.distanceTo(me.pos);
      if (d < nd) {
        nd = d;
        near = f;
      }
    }
  air.leadEl.style.display = near && !put(air.leadEl, lead(me.pos, near, V(0, 0, 0)), false) ? '' : 'none';
  G.ui.$('speed').innerHTML =
    `<b>SPD</b><u class="${air.want ? (me.speed > air.want[1] ? 'over' : me.speed < air.want[0] ? 'bad' : 'ok') : ''}">${Math.round(me.speed * 2.237)} mph</u><br><b>ALT</b>${Math.round((Math.max(0, me.alt) * 3.28) / 10) * 10} ft<br><b>THR</b>${Math.round(air.thr * 100)}%${me.stall > 0.35 ? '<br><i class="bad">STALL! NOSE DOWN</i>' : air.torp?.visible && air.torp.parent === me.o && air.mode === 'fly' ? '<br><i>TORPEDO</i>' : air.flap > 0.3 ? '<br><i>GEAR AND FLAPS DOWN</i>' : ''}`;
}

// ---- fog and clouds ----
const CLEAR = new THREE.Color(0.86, 1.02, 1.16),
  STORM = new THREE.Color(0.128, 0.15, 0.168);
let clouds, wisps;
const PUFF = (static_, rise) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      c: { value: V(0, 0, 0) },
      box: { value: 460 },
      k: { value: 0 },
      t: { value: 0 },
      sun: { value: SUN.clone() },
      lit: { value: new THREE.Color(1, 0.86, 0.7) },
      dark: { value: new THREE.Color(0.42, 0.48, 0.55) },
      far: { value: static_ ? 9000 : 210 },
    },
    vertexShader: `attribute vec4 a;attribute vec4 b;uniform vec3 c;uniform float box;varying vec2 u;varying float f;varying float s;varying vec3 vd;uniform float far;uniform float t;void main(){vec3 p=a.xyz;float W=a.w;${static_ ? '' : 'p=mod(p-c+box*.5,box)-box*.5+c;'}${rise ? 'float h=fract(a.x+t*.0085);p=c+vec3(pow(h,1.5)*70.,-1.5+h*234.,pow(h,1.3)*250.)+vec3(a.y,b.w*3.-2.,a.z)*(3.+h*34.);W=(6.5+h*44.)*a.w;' : ''}vec4 m=modelViewMatrix*vec4(p,1.);u=position.xy;s=b.x;float d=length(m.xyz);${rise ? 'f=b.y*smoothstep(0.,.012,h)*(1.-smoothstep(.45,1.,h))*smoothstep(25.,80.,d);' : static_ ? 'f=b.y*smoothstep(150.,500.,d)*smoothstep(far,far*.55,d);' : 'f=b.y*smoothstep(12.,70.,d)*smoothstep(far,far*.45,d);'}float A=b.z;vec2 q=mat2(cos(A),sin(A),-sin(A),cos(A))*position.xy*W;q.y*=b.w;m.xy+=q;vd=(vec4(normalize(m.xyz),0.)*viewMatrix).xyz;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform float k,t;uniform vec3 sun,lit,dark;varying vec2 u;varying float f;varying float s;varying vec3 vd;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n(p)*.5+n(p*2.03)*.26+n(p*4.1)*.15+n(p*8.3)*.09;}void main(){float r=length(u);if(r>1.)discard;float m=fb(u*1.7+s*31.+t*.02),e=smoothstep(1.,.2,r+(1.-m)*.62);float l=fb(u*1.7+s*31.+t*.02+vec2(.12,.16));float g=clamp(.5+(m-l)*2.6+u.y*.32,0.,1.);float sc=pow(max(dot(normalize(vd),sun),0.),5.);vec3 col=mix(dark,lit,g)*(1.+sc*.7);gl_FragColor=vec4(col,e*f*k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
export const puffs = (list, still, rise) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(0, 4))), 4));
  g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(4))), 4));
  g.instanceCount = list.length;
  const m = new THREE.Mesh(g, PUFF(still, rise));
  m.frustumCulled = false;
  m.renderOrder = still ? 10 : 18;
  m.visible = false;
  return m;
};
function makeClouds(world) {
  const hi = G.quality === 'high',
    W = [];
  for (let i = 0; i < (hi ? 74 : 26); i++)
    W.push([
      rnd(230),
      rnd(230),
      rnd(230),
      26 + Math.random() * 52,
      Math.random() * 40,
      0.3 + Math.random() * 0.4,
      rnd(0.5),
      0.5 + Math.random() * 0.35,
    ]);
  wisps = puffs(W, false);
  clouds = G.view.dome = createDome();
  {
    const l = [];
    for (let i = 0; i < (hi ? 120 : 60); i++)
      l.push([
        i / (hi ? 120 : 60),
        rnd(1),
        rnd(1),
        0.8 + Math.random() * 0.5,
        Math.random() * 40,
        0.92,
        rnd(0.6),
        0.75 + Math.random() * 0.2,
      ]);
    air.pyre = puffs(l, true, true);
    air.pyre.renderOrder = 9;
  }
  world.add(wisps, clouds.mesh, air.pyre);
  air.clouds = clouds;
  air.wisps = wisps;
}
export function weather(dt) {
  const { sea, scene } = G.ship,
    c = G.cam.position;
  pyreFog(c);
  const w3 = wisps.material.uniforms;
  sea.u.near.value = air.haze;
  sea.u.murk.value = air.murk >= 0 ? air.murk : air.murk;
  scene.fog.density = air.haze * 0.92;
  // far islands take the colour of the sky behind them, everything else that of the middle of the picture
  if (air.clear && G.isle?.on) v.subVectors(G.isle.group.position, c).setY(0).normalize();
  else G.cam.getWorldDirection(v);
  const g = clamp(v.dot(SUN), 0, 1),
    f = sea.u.fog.value,
    wm = Math.pow(clamp(g * 0.62 + 0.38, 0, 1), 2.2),
    m = clamp(air.murk, 0, 1);
  const hz = [0.46 + 0.86 * wm, 0.6 + 0.32 * wm, 0.8 - 0.18 * wm],
    // the same colour as the sky behind it, or far things would stand out against the fog
    fg = 0.62 + 0.62 * g ** 3,
    gw = g ** 1.5;
  scene.fog.color.setRGB(
    f.r * (hz[0] * (1 - m) + fg * (0.8 + 0.32 * gw) * m),
    f.g * (hz[1] * (1 - m) + fg * (0.87 + 0.1 * gw) * m),
    f.b * (hz[2] * (1 - m) + fg * (0.97 - 0.15 * gw) * m),
  );
  w3.c.value.copy(c);
  w3.t.value = G.time;
  w3.k.value = clamp(air.murk * 1.15, 0, 1);
  wisps.visible = air.murk > 0.02;
  const b = scene.fog.color;
  w3.lit.value.setRGB(b.r * 1.5, b.g * 1.42, b.b * 1.32);
  w3.dark.value.setRGB(b.r * 0.78, b.g * 0.8, b.b * 0.84);
  // the clouds come out of the fog: on High they are drawn anew in every picture, on Low they hang painted on a dome
  const ck = (air.cloudK ?? 0) * (1 - THREE.MathUtils.smoothstep(m, 0, 0.9)),
    hi = G.view.high;
  G.view.cloudK = hi ? ck : 0;
  SKY.uSea.value = SEA;
  if (hi) SKY.uThick.value = air.haze * 0.45;
  else if (air.cloudAt) {
    if (!clouds.painted) {
      SKY.uThick.value = 0.00009;
      clouds.paint(air.cloudAt);
    }
    clouds.step(G.view.renderer, m > 0.95 ? 1 : 4);
  }
  clouds.show(!hi && clouds.ready && clouds.painted ? ck : 0, c);
  sea.shadowAt(air.shadowAt ?? air.me.pos, air.shadowR ?? 9);
  b.lerp(STORM, sea.mood.gloom);
  if (air.clear) {
    b.lerp(CLEAR, air.clear * (1 - m));
  }
  if (hi) SKY.uHaze.value.copy(b);
  w3.sun.value.copy(SUN);
}
// Turn the sinking ship instead of the horizon: from here on the sea is level.
export function goAir() {
  const { ship } = G,
    a = ship.list;
  air.me.tail = 0;
  ship.flight = true;
  ship.sea.fly(true);
  q.setFromAxisAngle(V(0, 0, 1), a);
  for (const p of [air.me, air.wing, air.spare]) {
    p.pos.applyQuaternion(q);
    p.q.premultiply(q);
  }
  air.me.fwd.set(0, 0, -1).applyQuaternion(air.me.q);
  G.fx.turn(q);
  ship.setList(0);
  ship.group.rotation.z = a;
  air.shipList = a;
  G.cam.near = 0.12;
  G.cam.far = 15000;
  G.cam.updateProjectionMatrix();
  air.me.blob(false);
  air.mode = 'fly';
  for (const p of Object.values(G.people)) p.away();
}
function pyreFog(c) {
  const P = air.pyre;
  if (!P) return;
  const g = G.ship.group;
  P.visible = G.ship.flight && g.visible;
  if (!P.visible) return;
  const U = P.material.uniforms,
    b = G.ship.scene.fog.color;
  U.c.value.set(-9, 3, 26).applyMatrix4(g.matrixWorld);
  const D = c.distanceTo(U.c.value),
    k = 1 - Math.exp(-((D * air.haze * 0.8) ** 1.35));
  U.t.value = G.time;
  U.k.value = 1 - k * 0.5;
  U.lit.value.setRGB(0.15 + (b.r - 0.15) * k, 0.14 + (b.g - 0.14) * k, 0.14 + (b.b - 0.14) * k);
  U.dark.value.setRGB(0.02 + (b.r - 0.02) * k, 0.02 + (b.g - 0.02) * k, 0.024 + (b.b - 0.024) * k);
}
export const sinkShip = (dt) => {
  const g = G.ship.group;
  if (!G.ship.flight) return;
  g.rotation.z = damp(g.rotation.z, 0.52, 0.03, dt);
  g.position.y -= dt * 0.055;
};
export { EYE, SEA, SUN, DECKY, steer, advance, lamp };
