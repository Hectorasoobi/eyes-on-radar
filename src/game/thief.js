// Two animals with a part in the story: the gull that steals a sandwich on the open gallery, and a mackerel that comes aboard through the wall.
import * as THREE from 'three';
import { G } from './game.js';
import { parts } from './sets.js';
import { feathers } from './life.js';
import { guests } from './guests.js';
import { find } from './finds.js';
import { crewUniforms, lightAt } from '../ship/crew.js';
import { blocks, roomAt } from '../ship/nav.js';
const { audio, Y } = G,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0),
  ONE = V(1, 1, 1),
  M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

// ---- the gull ----
const SEAT = V(5.99, Y.B, 20.5); // Benny's lunch: a crate against the rail, his back to the sea
let crate = null,
  bread = null,
  gull = null,
  fish = null,
  u = null;
// In from ahead, over the sea, through his hands, past the ear of whoever stands behind, and away.
const WAY = new THREE.CatmullRomCurve3(
  [
    [13, 7.5, -4],
    [9.2, 4.2, 8],
    [6.9, 2.0, 16.2],
    [5.62, 1.27, 20.35],
    [5.5, 1.95, 22.6],
    [6.6, 3.6, 26.5],
    [12, 7, 33],
    [26, 13, 42],
    [60, 22, 50],
  ].map(([x, y, z]) => V(x, Y.B + y, z)),
  false,
  'centripetal',
);
const SNATCH = (() => {
  let best = 0,
    d = 1e9;
  for (let i = 0; i <= 400; i++) {
    const q = WAY.getPointAt(i / 400).distanceTo(V(5.62, Y.B + 1.27, 20.35));
    if (q < d) [d, best] = [q, i / 400];
  }
  return best;
})();

export async function buildThief() {
  const all = await guests();
  u = crewUniforms();
  const add = parts(u),
    { ship } = G;
  crate = new THREE.Group();
  const wood = { color: 0x7a5c3a, roughness: 0.85 };
  add(
    crate,
    [
      ...[0, 1, 2].map((i) => new THREE.BoxGeometry(0.5, 0.135, 0.56).translate(0, 0.075 + i * 0.148, 0)),
      new THREE.BoxGeometry(0.54, 0.025, 0.6).translate(0, 0.45, 0),
    ],
    wood,
  );
  add(
    crate,
    [-1, 1].flatMap((s) =>
      [-1, 1].map((k) => new THREE.BoxGeometry(0.018, 0.44, 0.07).translate(s * 0.259, 0.22, k * 0.23)),
    ),
    { color: 0x5d452b, roughness: 0.85 },
  );
  crate.position.copy(SEAT);
  // two slices, ham and a leaf that has seen better days
  bread = new THREE.Group();
  const slice = (y, h) => {
    const s = new THREE.Shape();
    s.moveTo(-0.055, -0.05);
    s.lineTo(0.055, -0.05);
    s.lineTo(0.055, 0.02);
    s.bezierCurveTo(0.07, 0.062, 0.024, 0.066, 0, 0.055);
    s.bezierCurveTo(-0.024, 0.066, -0.07, 0.062, -0.055, 0.02);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, {
      depth: h,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 2,
      curveSegments: 10,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, y, 0);
  };
  add(bread, [slice(-0.02, 0.013), slice(0.008, 0.013)], { color: 0xe3c795, roughness: 0.95 });
  add(bread, [new THREE.BoxGeometry(0.122, 0.006, 0.105).translate(0.002, -0.0, 0.002)], {
    color: 0xd88a80,
    roughness: 0.6,
  });
  add(
    bread,
    [
      new THREE.PlaneGeometry(0.135, 0.12, 9, 7).rotateX(-Math.PI / 2).translate(0, 0.0055, 0),
      new THREE.PlaneGeometry(0.135, 0.12, 9, 7).rotateX(Math.PI / 2).translate(0, 0.0055, 0),
    ].map((g) => {
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++)
        a.setY(i, a.getY(i) + 0.004 * Math.sin(a.getX(i) * 150) * Math.cos(a.getZ(i) * 130));
      g.computeVertexNormals();
      return g;
    }),
    { color: 0x6f9a3a, roughness: 0.7 },
  );
  gull = new THREE.InstancedMesh(all.gull.geometry, feathers(all.gull.map), 1);
  gull.frustumCulled = false;
  gull.castShadow = true;
  // the mackerel: it bends in the shader
  const wag = { value: 0 },
    beat = { value: 0 },
    box = all.fish.geometry.boundingBox ?? (all.fish.geometry.computeBoundingBox(), all.fish.geometry.boundingBox),
    long = box.max.z - box.min.z,
    body = add(new THREE.Group(), [all.fish.geometry.clone()], { map: all.fish.map, roughness: 0.22, metalness: 0.25 }),
    skin = body.material,
    old = skin.onBeforeCompile;
  skin.onBeforeCompile = (s, r) => {
    old?.call(skin, s, r);
    s.uniforms.wag = wag;
    s.uniforms.beat = beat;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float wag,beat;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n{float q=position.z/${long.toFixed(3)};transformed.x+=wag*${long.toFixed(3)}*(.34*q*q*sin(beat)+.05*sin(beat-q*7.));}`,
      );
  };
  skin.customProgramCacheKey = () => 'mackerel';
  fish = { g: body, wag, beat, long };
  G.thief = { stealing, fishIn };
  for (const o of [crate, bread, gull, fish.g]) {
    o.visible = false;
    ship.world.add(o);
  }
}
export function thiefClear() {
  for (const o of [crate, bread, gull, fish?.g]) if (o) o.visible = false;
  blocks.delete('lunch');
}
const flying = (p, dir, roll, k = 1) => {
  E.set(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), Math.atan2(-dir.x, -dir.z), roll);
  M4.compose(p, Q.setFromEuler(E), ONE.clone().multiplyScalar(k));
  gull.setMatrixAt(0, M4);
  gull.instanceMatrix.needsUpdate = true;
};
export async function stealing(c) {
  if (!gull) return;
  const man = await G.who('benny'),
    p = G.player;
  if (!c.alive) return;
  man.put(SEAT.x - 0.05, Y.B, SEAT.z, -Math.PI / 2 - 0.12, 'sit');
  man.inRoom = 'side';
  man.notice = false;
  man.smile = 0.5;
  crate.visible = bread.visible = true;
  blocks.set('lunch', [5.66, 6.32, 20.18, 20.82, Y.B, Y.B + 1.3]);
  let t = -1,
    wait = 0,
    gone = false,
    light = 0;
  const lap = V(SEAT.x - 0.4, Y.B + 1.0, SEAT.z - 0.02),
    mouth = V(SEAT.x - 0.22, Y.B + 1.2, SEAT.z - 0.02),
    hand = lap.clone(),
    dir = V(-0.92, 0.3, 0).normalize(),
    at = V(0, 0, 0),
    ahead = V(0, 0, 0);
  man.hold('R', () => hand.clone().add(at.set(0.02, -0.012, 0.075)), {
    dir: () => V(-0.7, 0.35, -0.6).normalize(),
    palm: V(0, 0.5, -0.85).normalize(),
    curl: 0.75,
  });
  man.hold('L', () => hand.clone().add(ahead.set(0.02, -0.012, -0.075)), {
    dir: () => V(-0.7, 0.35, 0.6).normalize(),
    palm: V(0, 0.5, 0.85).normalize(),
    curl: 0.75,
  });
  const tick = (dt) => {
    const near = G.ship.seen?.has('side') || G.ship.room === 'side';
    crate.visible = near;
    if ((light -= dt) < 0) {
      light = 0.5;
      lightAt(u, SEAT, 'side', G.ship);
    }
    if (!gone) {
      // a bite now and then
      const s = (G.time + 1.4) % 5.2,
        k = THREE.MathUtils.smoothstep(s, 0, 0.7) * (1 - THREE.MathUtils.smoothstep(s, 1.5, 2.2));
      hand.lerpVectors(lap, mouth, k);
      bread.visible = near;
      bread.position.copy(hand);
      bread.rotation.set(0.1, -Math.PI / 2, 0.5 * k);
    }
    if (t < 0) return;
    t += dt;
    const T = t / 5.6,
      way = Math.min(1, T < 0.3 ? (T / 0.3) * SNATCH : SNATCH + (1 - SNATCH) * ((T - 0.3) / 0.7) ** 1.25),
      pos = WAY.getPointAt(way),
      d = WAY.getTangentAt(way);
    flying(pos, d, 0.35 * Math.sin(t * 1.7));
    if (way >= SNATCH && !gone) {
      gone = true;
      man.letGo();
      find('gull');
      for (let i = 0; i < 9; i++)
        G.fx.emit('dust', bread.position, [rnd(0.7), 0.9 * Math.random(), rnd(0.7)], {
          size: 0.12,
          life: 0.5,
          a: 0.5,
          color: [0.85, 0.74, 0.55],
          jitter: 0.05,
        });
    }
    if (gone) {
      bread.position.copy(pos).addScaledVector(d, 0.3).addScaledVector(UP, -0.07);
      bread.rotation.set(0.5 + 0.3 * Math.sin(t * 9), Math.atan2(-d.x, -d.z), 0.6);
    }
    if (T >= 1) {
      gull.visible = bread.visible = false;
      t = -1;
      G.ticks.delete(tick);
      G.ticks.add((q) => {
        crate.visible = G.ship.room === 'side' || !!G.ship.seen?.has('side');
      });
    }
  };
  G.ticks.add(tick);
  const sees = () => {
    const dx = SEAT.x - p.pos.x,
      dz = SEAT.z - p.pos.z,
      d = Math.hypot(dx, dz);
    return (
      roomAt(p.pos) === 'side' && (d < 2 || (d < 4.4 && (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / d > 0.62))
    );
  };
  await c.until(() => (sees() ? (wait += 0.016) > 0.15 : false));
  t = 0;
  gull.visible = true;
  flying(WAY.getPointAt(0), V(0, 0, 1), 0);
  audio.play('sfx/gull_steal', { vol: 1, at: V(5.6, Y.B + 1.6, 19.5), ref: 5, delay: 0.75 });
  await c.until(() => gone, 4);
  man.smile = 0;
  man.brow = 1;
  c.side(async (s) => {
    man.look(V(7, Y.B + 4, 28));
    man.rise('excited', 1.9);
    await s.until(() => !man.rising, 3);
    man.turn = -0.3;
    blocks.delete('lunch');
  });
  await c.wait(0.25);
  if ((await G.say(c, 'gull_hey', { by: 'benny', over: true, far: 6 })) === false) return;
  await c.wait(1.2);
  man.brow = -1;
  man.setIdle('talk2');
  man.look('cam');
  await G.say(c, 'gull_third', {
    by: 'benny',
    far: 5,
    when: () => Math.hypot(p.pos.x - man.position.x, p.pos.z - man.position.z) < 9,
  });
  man.setIdle('nervous');
}

// ---- the mackerel ----
// The hull gives way somewhere, and what comes in is not only water.
export function fishIn(c, z0 = 11.1) {
  const g = fish?.g;
  if (!g) return;
  find('fish');
  const hole = V(3.16, Y.B + 1.5, z0),
    v = V(-3.1, 0.7, -0.5),
    r = V(0, 1.2, 0);
  let t = 0,
    slap = 0,
    light = 0;
  g.visible = true;
  g.position.copy(hole);
  audio.play('sfx/splash', { vol: 0.9, at: hole, ref: 3, rate: 1.25 });
  audio.noise({ t: 1.6, f: 1500, f2: 500, vol: 0.35, attack: 0.01 });
  G.shake(0.45);
  const tick = (dt) => {
    t += dt;
    if ((light -= dt) < 0) {
      light = 0.3;
      lightAt(fish.u ?? u, g.position.clone().setY(Y.B), 'pass', G.ship);
    }
    // the jet
    const force = t < 0.5 ? 1 : Math.max(0.22, 1.2 - t * 0.4);
    for (let n = 70 * dt * force + Math.random(); n >= 1; n--)
      G.fx.emit('spray', hole, [-4.2 * force - Math.random(), 0.5, rnd(0.4)], {
        size: 0.16,
        life: 0.42,
        a: 0.6,
        color: [0.62, 0.74, 0.76],
        spread: 0.45,
        jitter: 0.03,
      });
    fish.beat.value += dt * (t < 0.7 ? 30 : 21);
    const floor = Y.B + 0.055;
    if (t < 6) {
      v.y -= 8.5 * dt;
      g.position.addScaledVector(v, dt);
      if (g.position.x < 1.42) {
        g.position.x = 1.42;
        v.x = 0.6;
        audio.noise({ t: 0.08, f: 420, vol: 0.4 });
      }
      if (g.position.y < floor) {
        g.position.y = floor;
        v.x *= 0.3;
        v.z *= 0.3;
        v.y = 0;
        // it slaps the deck with its tail and jumps
        if ((slap -= dt) < 0) {
          slap = 0.32 + Math.random() * 0.5;
          v.set(rnd(0.7), 1.1 + Math.random() * 0.9, 0.5 + rnd(0.5));
          r.set(rnd(3), rnd(5), rnd(3));
          audio.noise({ t: 0.05, f: 900, vol: 0.3 });
          G.fx.emit('spray', g.position, [0, 1, 0], {
            n: 5,
            size: 0.09,
            life: 0.4,
            a: 0.5,
            spread: 0.9,
            color: [0.65, 0.75, 0.77],
          });
        }
      }
      const air = g.position.y > floor + 0.01;
      g.rotation.y += r.y * dt * (air ? 1 : 0.1);
      g.rotation.z = THREE.MathUtils.lerp(
        g.rotation.z,
        air ? g.rotation.z + r.z * dt * 6 : Math.PI / 2,
        Math.min(1, dt * 9),
      );
      fish.wag.value = 1;
      g.position.x = THREE.MathUtils.clamp(g.position.x, 1.4, 3.0);
    } else if (t > 24) {
      g.visible = false;
      G.ticks.delete(tick);
    } else fish.wag.value = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.3));
  };
  g.rotation.set(0, Math.PI / 2, 0);
  G.ticks.add(tick);
}
