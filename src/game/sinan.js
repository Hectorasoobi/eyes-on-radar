// Sinan in the cabin: he wakes the player with slaps on the cheek, then takes the baseball from the desk and plays with it.
import * as THREE from 'three';
import { G } from './game.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0),
  DOWN = V(0, -1, 0),
  GRAVITY = 9.8,
  ease = (k) => k * k * (3 - 2 * k);

// Where he stands beside the bunk, and how far he bends down to the sleeper.
export const BEDSIDE = { x: 3.87, z: 6.23, turn: 0.28 },
  STOOP = 0.27,
  LUNGE = 0.24;
export const gaze = { k: 0 }; // how far the sleeper's eyes turn to his face (0 to 1)
export async function leanIn(c, sinan) {
  sinan.look('cam');
  // the stretch of this movement in which the head is up, slowed down: his face stays in the picture
  const bow = sinan.play('tablelook', { fade: 0.7 });
  if (bow) {
    bow.time = 3.6;
    bow.timeScale = 0.07;
  }
  sinan.setIdle('tablelook');
  await c.tween(0.8, (k) => {
    sinan.stoop = STOOP * k;
    gaze.k = 0.7 * k;
  });
}
export async function standUp(c, sinan) {
  sinan.glow = DAWN;
  sinan.letGo();
  sinan.look('cam');
  sinan.play('idle2', { fade: 0.9 });
  sinan.setIdle('idle2');
  await c.tween(0.9, (k) => {
    sinan.stoop = STOOP * (1 - k);
    gaze.k = 0.7 - 0.35 * k;
  });
}
const face = V(0, 0, 0);
export function lookAtHim(cam, sinan, k) {
  if (k < 0.002) return;
  cam.updateMatrixWorld();
  cam.worldToLocal(sinan.bone.Head.getWorldPosition(face));
  face.y += 0.05;
  cam.rotateY(Math.atan2(-face.x, -face.z) * k);
  cam.rotateX(Math.atan2(face.y, Math.hypot(face.x, face.z)) * k);
}

// The crack of a hand on a cheek.
function smack(k) {
  const { audio } = G;
  audio.noise({ t: 0.05, f: 2500, f2: 1300, q: 0.5, vol: 0.95 * k, attack: 0.0006 });
  audio.noise({ t: 0.12, f: 950, f2: 320, vol: 0.85 * k, attack: 0.001 });
  audio.noise({ t: 0.32, f: 1700, f2: 800, vol: 0.12 * k, attack: 0.004 });
  audio.tone({ t: 0.13, f: 170, f2: 62, vol: 0.4 * k, attack: 0.001 });
  audio.tone({ t: 1.3 * k, f: 3300, vol: 0.018 * k, attack: 0.06 });
}

// Both slaps are given in the picture of the one who gets them: f metres in front of the eyes, r to the right, u up.
function sight() {
  const m = G.cam.matrixWorld.elements,
    eye = V(m[12], m[13], m[14]),
    right = V(m[0], m[1], m[2]),
    up = V(m[4], m[5], m[6]),
    front = V(-m[8], -m[9], -m[10]);
  return {
    at: (f, r, u) => eye.clone().addScaledVector(front, f).addScaledVector(right, r).addScaledVector(up, u),
    way: (f, r, u = 0) => front.clone().multiplyScalar(f).addScaledVector(right, r).addScaledVector(up, u).normalize(),
  };
}
// A hand on its way: point, direction of the fingers, direction of the palm. go(time, next, course) moves all three.
function flyingHand(c, sinan, from) {
  const now = { p: from.p.clone(), d: from.d.clone(), n: from.n.clone() };
  sinan.hold('R', now.p, { dir: () => now.d, palm: () => now.n, curl: 0.07, loose: 1, rate: 16 });
  now.go = (time, to, f = ease, bow = null) => {
    const a = { p: now.p.clone(), d: now.d.clone(), n: now.n.clone() };
    return c.tween(
      time,
      (k) => {
        const q = f(k);
        now.p.lerpVectors(a.p, to.p, q);
        if (bow) now.p.addScaledVector(bow, Math.sin(q * Math.PI));
        now.d.lerpVectors(a.d, to.d, q).normalize();
        now.n.lerpVectors(a.n, to.n, q).normalize();
      },
      (k) => k,
    );
  };
  return now;
}
// The small one: the fingertips on the cheek, twice, the way one wakes a friend. hit(way, k) is called each time.
export async function pat(c, sinan, hit) {
  const { at, way } = sight(),
    start = sinan.bone.R_Hand.getWorldPosition(V(0, 0, 0)),
    near = { p: at(0.3, -0.165, -0.035), d: way(-0.42, 0.28, 0.86), n: way(-0.45, 0.9, 0) },
    touch = { p: at(0.2, -0.102, -0.03), d: way(-0.72, 0.3, 0.62), n: way(-0.2, 1, 0) },
    off = { p: at(0.29, -0.17, -0.03), d: way(-0.3, 0.1, 0.95), n: way(-0.5, 0.85, 0) },
    hand = flyingHand(c, sinan, { p: start, d: way(-0.1, 0.2, 1), n: way(-1, 0.4, 0) });
  await hand.go(0.62, near);
  await c.wait(0.16);
  for (const k of [0.75, 1]) {
    await hand.go(0.085, touch, (x) => x * x);
    smack(0.17 * k);
    hit(1, 0.17 * k);
    await c.wait(0.03);
    await hand.go(0.17, off);
  }
  sinan.letGo();
}
// The big one: the hand goes up, far back, waits there for a moment (long enough to understand), and then the whole man is in it.
export async function slap(c, sinan, hit) {
  const { at, way } = sight(),
    start = sinan.bone.R_Hand.getWorldPosition(V(0, 0, 0)),
    raised = { p: at(0.44, -0.2, 0.04), d: way(0.05, 0.05, 1), n: way(-1, 0.3, 0) },
    drawn = { p: at(0.52, -0.36, 0.13), d: way(0.45, -0.5, 0.8), n: way(-0.75, 0.75, 0.1) },
    coil = { p: at(0.55, -0.4, 0.15), d: way(0.55, -0.6, 0.72), n: way(-0.7, 0.8, 0.1) },
    // the fingers trail behind the wrist on the way, and are ahead of it afterwards
    cheek = { p: at(0.125, -0.098, -0.02), d: way(-0.2, -0.16, 0.95), n: way(-0.28, 1, 0) },
    past = { p: at(0.21, 0.17, -0.05), d: way(-0.2, 0.62, 0.75), n: way(0.62, 0.72, -0.1) },
    gone = { p: at(0.34, 0.42, -0.1), d: way(0.15, 0.95, 0.42), n: way(0.95, 0.2, -0.2) },
    bend = sinan.stoop,
    hand = flyingHand(c, sinan, { p: start, d: way(0.05, 0.1, 1), n: way(-1, 0.25, 0) });
  await hand.go(0.42, raised);
  await c.wait(0.12);
  c.side((s) => s.tween(0.34, (k) => (sinan.stoop = bend - 0.06 * k)));
  await hand.go(0.34, drawn);
  await hand.go(0.3, coil);
  // the whole upper body goes into the swing, or the arm would be too short
  c.side((s) => s.tween(0.15, (k) => (sinan.stoop = bend - 0.06 + (LUNGE + 0.06) * k)));
  await c.wait(0.045);
  await hand.go(0.105, cheek, (k) => k * k * k, way(1, 0).multiplyScalar(0.03));
  smack(1);
  hit(1, 1);
  c.side(async (s) => {
    await hand.go(0.1, past, (k) => k);
    await hand.go(0.24, gone, (k) => 1 - (1 - k) * (1 - k));
    s.side((q) => q.tween(0.5, (k) => (sinan.stoop = bend + LUNGE * (1 - k))));
    await hand.go(0.5, { p: at(0.46, 0.12, -0.2), d: way(-0.1, 0.1, 1), n: way(-0.5, -0.6, -0.5) });
  });
}

// The ball: where it is decides where his hand is, so the two never come apart.
const PLAY = { ball: null, sinan: null, tick: null },
  DAWN = V(0.42, 0.36, 0.28); // the lockers stand in the dark half of the cabin; this much of the morning reaches his face
export const hasBall = () => !!PLAY.tick;
export function dropBall() {
  if (!PLAY.tick) return;
  G.ticks.delete(PLAY.tick);
  PLAY.tick = null;
  PLAY.sinan.letGo();
  PLAY.ball.position.copy(PLAY.ball.userData.home);
  PLAY.ball.rotation.set(0, 0, 0);
}

export function playBall(sinan) {
  sinan.glow = DAWN;
  if (PLAY.tick) return;
  const ball = G.ship.items.ball,
    palm = V(0, 0, 0),
    dir = V(0, 0, 1),
    under = V(0, 0, 0);
  let state = 'rest',
    left = 1.2,
    lift = 0,
    speed = 0,
    height = 0,
    spin = 0,
    carried = 0,
    tossing = 0;
  const local = (x, y, z, out) => {
    const a = sinan.root.rotation.y,
      s = Math.sin(a),
      k = Math.cos(a),
      p = sinan.position;
    return out.set(p.x + x * k + z * s, p.y + y, p.z - x * s + z * k);
  };
  PLAY.ball = ball;
  PLAY.sinan = sinan;
  sinan.hold('R', () => under.copy(palm).setY(palm.y - 0.03), { dir: () => dir, palm: UP, curl: 0.42, rate: 9 });
  PLAY.tick = (dt) => {
    if (sinan.hidden || G.scene > 2) {
      dropBall();
      return;
    }
    const walking = !!sinan.route,
      talking = !!G.speaking && /^sin_/.test(G.lastSaid ?? ''),
      hand = sinan.hands.R;
    carried += ((walking ? 1 : 0) - carried) * Math.min(1, dt * 5);
    local(
      -0.2 - 0.03 * carried,
      1.1 - 0.13 * carried + (walking ? 0.012 * Math.sin(G.time * 9) : 0),
      0.33 - 0.07 * carried,
      palm,
    );
    local(0.28, 0, 0.96, dir).sub(sinan.position);
    left -= dt;
    if (state === 'rest') {
      lift += (0 - lift) * Math.min(1, dt * 8);
      if (left < 0 && !walking) {
        state = 'dip';
        left = 0.2;
        height = talking ? 0.16 + Math.random() * 0.1 : 0.34 + Math.random() * 0.4;
      }
    } else if (state === 'dip') {
      lift = -0.07 * Math.sin(((0.2 - left) / 0.2) * (Math.PI / 2));
      if (left <= 0) {
        state = 'throw';
        left = 0.1;
      }
    } else if (state === 'throw') {
      lift = -0.07 + 0.13 * (1 - left / 0.1);
      if (left <= 0) {
        state = 'fly';
        speed = Math.sqrt(2 * GRAVITY * height);
        tossing = 0;
        spin = 5 + Math.random() * 7;
        G.audio.noise({ t: 0.08, f: 900, f2: 500, vol: 0.03, at: ball.position });
      }
    } else if (state === 'fly') {
      tossing += dt;
      lift += (0.02 - lift) * Math.min(1, dt * 9);
      const up = 0.06 + speed * tossing - 0.5 * GRAVITY * tossing * tossing;
      if (up <= lift && speed < GRAVITY * tossing) {
        state = 'catch';
        left = 0.18;
        G.audio.noise({ t: 0.05, f: 760, f2: 380, vol: 0.2, attack: 0.002, at: ball.position });
      } else {
        ball.position.set(palm.x, palm.y + up, palm.z);
        ball.rotation.x += spin * dt;
        ball.rotation.z += spin * 0.4 * dt;
      }
    } else if (state === 'catch') {
      lift = -0.055 * Math.sin((1 - left / 0.18) * Math.PI);
      if (left <= 0) {
        state = 'rest';
        left = talking ? 1.4 + Math.random() : Math.random() < 0.3 ? 1.8 : 0.25 + Math.random() * 0.5;
      }
    }
    palm.y += lift;
    if (state !== 'fly') {
      ball.position.copy(palm);
      if (state === 'rest' && !walking) ball.rotation.y += dt * 0.8;
    }
    hand.curl = state === 'fly' ? 0.2 : 0.45;
    sinan.look(
      state === 'fly' && !talking && height > 0.3 ? ball : 'cam',
      state === 'fly' ? 0.8 : 1,
    ); /* his eyes follow the ball, but he looks at you when he talks */
    const clip = walking ? null : talking ? 'talk' : 'idle2';
    if (clip && sinan.clip !== clip && !sinan.route) sinan.setIdle(clip);
  };
  G.ticks.add(PLAY.tick);
  (G.cleaners ??= []).push(dropBall);
}

// He turns to the desk, bends down a little and picks the ball up.
export async function takeBall(c, sinan) {
  const ball = G.ship.items.ball,
    grip = ball.position.clone().add(V(0, 0.035, 0)),
    start = sinan.bone.R_Hand.getWorldPosition(V(0, 0, 0)),
    hand = start.clone(),
    p = sinan.position,
    face = Math.atan2(ball.position.x - p.x, ball.position.z - p.z);
  sinan.turn = face - 0.25;
  sinan.look(ball);
  await c.wait(0.35);
  sinan.hold('R', hand, {
    dir: () => V(Math.sin(sinan.root.rotation.y), -0.75, Math.cos(sinan.root.rotation.y)),
    palm: DOWN,
    curl: 0.5,
    rate: 14,
  });
  await c.tween(0.55, (k) => {
    hand.lerpVectors(start, grip, k);
    hand.y += 0.08 * Math.sin(k * Math.PI);
    sinan.stoop = 0.5 * k;
  });
  G.audio.noise({ t: 0.05, f: 900, f2: 500, vol: 0.09, attack: 0.002, at: ball.position });
  playBall(sinan);
  await c.tween(0.45, (k) => {
    sinan.stoop = 0.5 * (1 - k);
  });
}
