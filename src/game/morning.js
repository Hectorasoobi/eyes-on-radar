// The quiet half hour: everything one can pick up in the cabin, the man with the mop, and a coffee for the commander.
import * as THREE from 'three';
import { G } from './game.js';
import { crewMaterial } from '../ship/crew.js';
import { lamp } from './fx.js';
import { hasBall } from './sinan.js';
import { atMirror } from './mirror.js';
const { ui, audio, Y } = G,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  at = (x, y, z) => V(x, Y.A + y, z),
  free = () => (G.mug.held ? 'L' : 'R'),
  side = () => (G.mug.held ? -1 : 1);
const tap = (p, f = 2100, vol = 0.12) => audio.noise({ t: 0.05, f, f2: f * 0.5, vol, attack: 0.002, at: p });
// A point in front of the eyes: forward, right, down (metres); follows the view.
const front = (f, r, d) => {
    const p = G.player,
      sy = Math.sin(p.yaw),
      cy = Math.cos(p.yaw),
      cp = Math.cos(p.pitch),
      sp = Math.sin(p.pitch),
      h = f * cp + d * sp,
      y = f * sp - d * cp;
    return V(p.pos.x - sy * h + cy * r, p.y + p.eye + y, p.pos.z - cy * h - sy * r);
  },
  fwd = () => V(-Math.sin(G.player.yaw), 0, -Math.cos(G.player.yaw)),
  rgt = () => V(Math.cos(G.player.yaw), 0, -Math.sin(G.player.yaw));
let flame = null;
const FLAME = () => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.035, 0.07).translate(0, 0.032, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: 2,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
      uniforms: { t: { value: 0 }, k: { value: 0 } },
      vertexShader:
        'varying vec2 u;void main(){u=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'uniform float t,k;varying vec2 u;void main(){float y=u.y*.5+.5,w=.11*sin(t*17.+y*5.)*y,r=length(vec2((u.x+w)*(1.6+y*1.6),(y-.34)*2.1));float a=smoothstep(1.,.15,r);vec3 c=mix(vec3(.25,.4,1.),vec3(1.,.62,.2),smoothstep(.03,.32,y));gl_FragColor=vec4(c*a*k*2.6,0.);}',
    }),
  );
  m.visible = false;
  m.frustumCulled = false;
  G.ship.world.add(m);
  return m;
};
const back = (g) => {
  g.position.copy(g.userData.home);
  g.rotation.set(0, 0, 0);
};
// Carry an item of the cabin from its place to somewhere and turn it on the way.
const bring = (c, g, to, { ry = 0, time = 0.55, lift = 0.05 } = {}) => {
  const a = g.position.clone(),
    r = g.rotation.y;
  return c.tween(time, (k) => {
    const T = to();
    g.position.lerpVectors(a, T, k);
    g.position.y += Math.sin(k * Math.PI) * lift;
    g.rotation.y = r + (ry - r) * k;
  });
};
export function cabinItems(c) {
  G.cabinItems = cabinItems;
  const { ship, player: p, view } = G,
    I = ship.items,
    st = (G.cabinState ??= {});
  for (const g of Object.values(I)) back(g);
  I.lever.rotation.z = ship.ceiling ? 0.75 : 0;
  if (st.pawn) I.pawn.position.set(1.6382, I.pawn.userData.home.y, 7.0567);
  flame ??= FLAME();
  const run = (f) => () => c.side((s) => G.act(s, () => f(s))),
    here = () => !G.control && p.pos.x > 1.1 && p.pos.y < Y.A + 1; // not while he is still lying in the bunk
  G.use('lamp', {
    at: at(1.08, 1.32, 5.0),
    reach: 1.75,
    cone: 0.24,
    when: here,
    label: () => (ship.ceiling ? 'Switch off the light' : 'Switch on the light'),
    on: run(async (s) => {
      const h = free(),
        P = at(1.115, 1.33, 5.0);
      await Promise.all([
        G.pose(s, { x: 1.62, z: 5.0 + 0.16 * side(), look: at(1.06, 1.3, 5.0) }, 0.42),
        G.handTo(s, h, { at: P, dir: V(-0.95, 0.1, 0), palm: V(0, -1, 0), curl: 0.4 }, 0.46),
      ]);
      const on = !ship.ceiling;
      await s.tween(0.1, (k) => {
        I.lever.rotation.z = 0.75 * (on ? k : 1 - k);
        P.y = Y.A + 1.33 + (on ? 0.02 : -0.02) * k;
      });
      audio.play('sfx/switch', { vol: 0.35, rate: 1.7, at: P });
      ship.ceiling = on ? 1 : 0;
      if (on && !st.lit && G.scene === 1) {
        st.lit = true;
        const q = G.people.sinan;
        q.brow = -1;
        c.side(async (w) => {
          await G.say(w, 'sin_light', { by: 'sinan' });
          q.brow = 0;
        });
      }
      await s.wait(0.12);
      await G.handOff(s, h, 0.35);
    }),
  });
  atMirror(c, here);
  G.use('porthole', {
    at: at(4.42, 1.58, 5.3),
    reach: 2.1,
    cone: 0.24,
    when: here,
    label: 'Look outside',
    on: run(async (s) => {
      const a = { x: p.pos.x, z: p.pos.z },
        B = ship.beam;
      // one long movement: a step to the desk while the eyes find the window, then he leans over the desk towards the glass
      G.noBody = true;
      p.vx = p.vz = 0;
      s.side((q) => q.tween(1.2, (k) => (B.power = 1 - k)));
      s.side((q) => q.wait(0.5).then(() => (p.fov = 48)));
      const y1 = Math.atan2(-5, 1.13),
        turn = Math.atan2(Math.sin(y1 - p.yaw), Math.cos(y1 - p.yaw)),
        from = { x: a.x, z: a.z, yaw: p.yaw, pitch: p.pitch },
        soft = (k) => k * k * k * (k * (6 * k - 15) + 10);
      await s.tween(
        1.7,
        (k) => {
          const step = soft(Math.min(1, k / 0.72)),
            lean = soft(Math.max(0, (k - 0.3) / 0.7)),
            head = soft(Math.min(1, k / 0.8));
          p.pos.x = from.x + (3.5 - from.x) * step + 0.5 * lean;
          p.pos.z = from.z + (5.33 - from.z) * step;
          p.yaw = from.yaw + turn * head;
          p.pitch = from.pitch * (1 - head) - 0.12 * lean;
          p.roll = -0.025 * Math.sin(k * Math.PI);
          G.stoop = 0.55 * lean;
        },
        (k) => k,
      );
      p.look = true;
      const y0 = p.yaw;
      if (!st.view) {
        st.view = true;
        if (G.scene === 1) c.side((w) => G.say(w, 'sin_window', { by: 'sinan' }));
      }
      let t = 0;
      await s.until((dt) => {
        t += dt;
        p.yaw = Math.max(y0 - 0.42, Math.min(y0 + 0.42, p.yaw));
        p.pitch = Math.max(-0.3, Math.min(0.25, p.pitch));
        p.pos.x = 4 + 0.012 * Math.sin(t * 0.9);
        p.pos.y = Y.A;
        return t > 7 || (t > 0.8 && G.input.hit('KeyE', 'Mouse0', 'KeyS', 'KeyW'));
      });
      p.look = false;
      p.fov = 66;
      s.side((q) => q.tween(1.2, (k) => (B.power = k)));
      s.side((q) => q.tween(0.9, (k) => (G.stoop = 0.55 * (1 - k))));
      await G.pose(s, { x: Math.min(a.x, 3.5), z: a.z, pitch: 0 }, 1.15);
      G.noBody = false;
    }),
  });
  G.use('chess', {
    at: at(1.64, 0.5, 7.0),
    reach: 1.95,
    cone: 0.3,
    when: () => here() && !st.pawn,
    label: "Move the king's pawn",
    on: run(async (s) => {
      st.pawn = true;
      const h = free(),
        g = I.pawn,
        A = g.userData.home.clone(),
        B = V(1.6382, A.y, 7.0567),
        O = V(0, 0.055, -0.02);
      p.low = true;
      G.stoop = 0.7;
      await G.pose(s, { x: 1.72 - 0.08 * side(), z: 6.42, look: at(1.64, 0.42, 7.02) }, 0.7);
      await G.handTo(
        s,
        h,
        { at: () => g.position.clone().add(O), dir: V(0, -0.72, 0.6), palm: V(0, -0.5, -0.8), curl: 0.75 },
        0.45,
      );
      await s.tween(0.55, (k) => {
        g.position.lerpVectors(A, B, k);
        g.position.y += Math.sin(k * Math.PI) * 0.035;
      });
      g.position.copy(B);
      tap(B, 1500, 0.2);
      await s.wait(0.1);
      G.stoop = 0;
      p.low = false;
      await Promise.all([G.handOff(s, h, 0.4), G.pose(s, { pitch: -0.1 }, 0.5)]);
      if (G.scene === 1) c.side((w) => G.say(w, 'sin_chess', { by: 'sinan' }));
    }),
  });
  G.use('lighter', {
    at: at(3.92, 0.8, 5.0),
    reach: 1.9,
    cone: 0.14,
    when: here,
    label: 'Flick the lighter',
    on: run(async (s) => {
      const h = free(),
        g = I.lighter,
        lid = I.lid,
        off = lid.userData.home.clone().sub(g.userData.home),
        hold = () => front(0.4, 0.07 * side(), 0.13),
        O = V(0, -0.012, 0),
        put = () => {
          lid.position.copy(g.position).add(off.clone().applyAxisAngle(V(0, 1, 0), g.rotation.y));
          lid.rotation.y = g.rotation.y;
        },
        T = () => put();
      G.ticks.add(T);
      try {
        G.stoop = 0.5;
        await Promise.all([
          G.pose(s, { x: 3.42, z: 4.62, look: at(3.95, 0.86, 5.02) }, 0.55),
          s.wait(0.2).then(() =>
            G.handTo(
              s,
              h,
              {
                at: () => g.position.clone().add(O),
                dir: () => fwd().addScaledVector(rgt(), -0.35 * side()),
                palm: () => rgt().multiplyScalar(-side()),
                curl: 0.8,
              },
              0.45,
            ),
          ),
        ]);
        G.stoop = 0;
        await bring(s, g, hold, { ry: p.yaw - 0.6, time: 0.6 });
        let k = 1;
        const keep = (dt) => {
          g.position.lerp(hold(), Math.min(1, dt * 16));
          flame.position.copy(g.position).add(V(0, 0.034, 0));
          flame.material.uniforms.t.value = G.time;
          flame.material.uniforms.k.value = k;
          if (flame.visible) lamp(2, flame.position, 0.5 * k * (0.9 + 0.1 * Math.sin(G.time * 23)), [1, 0.62, 0.28]);
        };
        G.ticks.add(keep);
        try {
          await s.tween(0.1, (x) => {
            lid.rotation.z = -1.95 * x;
          });
          tap(g.position, 4200, 0.2);
          await s.wait(0.12);
          audio.noise({ t: 0.09, f: 5200, f2: 3000, vol: 0.16, attack: 0.004 });
          G.fx?.emit('spark', g.position.clone().setY(g.position.y + 0.03), V(0, 0.6, 0), {
            n: 5,
            size: 0.004,
            spread: 0.01,
            jitter: 0.5,
            life: 0.18,
          });
          flame.visible = true;
          await s.wait(1.9);
          k = 0;
          flame.visible = false;
          lamp(2, g.position, 0);
          await s.tween(0.1, (x) => {
            lid.rotation.z = -1.95 * (1 - x);
          });
          tap(g.position, 3300, 0.25);
        } finally {
          G.ticks.delete(keep);
          flame.visible = false;
          lamp(2, g.position, 0);
        }
        G.stoop = 0.5;
        await bring(s, g, () => g.userData.home.clone(), { time: 0.5 });
        back(g);
        put();
        tap(g.position, 1300, 0.12);
        G.stoop = 0;
        await G.handOff(s, h, 0.35);
      } finally {
        G.ticks.delete(T);
        back(g);
        back(lid);
        flame.visible = false;
      }
    }),
  });
  G.use('photo', {
    at: at(4.26, 0.9, 5.72),
    reach: 1.9,
    cone: 0.16,
    when: here,
    label: 'Look at the photo',
    on: run(async (s) => {
      const g = I.frame,
        h = free(),
        hold = () => front(0.36, 0, 0.13),
        one = G.mug.held,
        L = V(0, 0, 0);
      G.stoop = 0.6;
      await Promise.all([
        G.pose(s, { x: 3.62, z: 5.86, look: at(4.3, 0.95, 5.74) }, 0.55),
        s.wait(0.15).then(() =>
          G.handTo(
            s,
            h,
            {
              at: () =>
                g.position
                  .clone()
                  .addScaledVector(rgt(), 0.075 * side())
                  .setY(g.position.y - 0.045),
              dir: () => fwd().addScaledVector(rgt(), -0.5 * side()),
              palm: () =>
                rgt()
                  .multiplyScalar(-side())
                  .add(V(0, 0.3, 0)),
              curl: 0.6,
            },
            0.45,
          ),
        ),
      ]);
      G.stoop = 0;
      const n0 = Math.atan2(-0.955, -0.296),
        n1 = p.yaw;
      let d = n1 - n0;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      audio.noise({ t: 0.12, f: 900, vol: 0.05 });
      await bring(s, g, hold, { ry: d, time: 0.7 });
      if (!one)
        s.side((q) =>
          G.handTo(
            q,
            'L',
            {
              at: () =>
                g.position
                  .clone()
                  .addScaledVector(rgt(), -0.075)
                  .setY(g.position.y - 0.045),
              dir: () => fwd().addScaledVector(rgt(), 0.5),
              palm: () => rgt().add(V(0, 0.3, 0)),
              curl: 0.6,
            },
            0.4,
          ),
        );
      const keep = (dt) => g.position.lerp(hold(), Math.min(1, dt * 14));
      G.ticks.add(keep);
      try {
        ui.toast('Mom, Dad, and somewhere behind them, the mailbox.', 3);
        await s.wait(2.7);
      } finally {
        G.ticks.delete(keep);
      }
      if (!one) s.side((q) => G.handOff(q, 'L', 0.3));
      G.stoop = 0.6;
      await bring(s, g, () => g.userData.home.clone(), { time: 0.6 });
      back(g);
      tap(g.position, 1200, 0.14);
      G.stoop = 0;
      await G.handOff(s, h, 0.35);
    }),
  });
  G.use('ball', {
    at: at(4.02, 0.81, 5.86),
    reach: 1.9,
    cone: 0.12,
    when: () => here() && !hasBall(),
    label: 'Toss the ball',
    on: run(async (s) => {
      const g = I.ball,
        h = free(),
        sd = side(),
        hold = () => front(0.46, 0.1 * sd, 0.24),
        under = V(0, 0, 0),
        W = () =>
          g.position
            .clone()
            .addScaledVector(fwd(), -0.085)
            .add(V(0, -0.045, 0));
      G.stoop = 0.6;
      await Promise.all([
        G.pose(s, { x: 3.52, z: 5.9, look: at(4.05, 0.82, 5.86) }, 0.5),
        s.wait(0.15).then(() =>
          G.handTo(
            s,
            h,
            {
              at: () =>
                g.position
                  .clone()
                  .addScaledVector(fwd(), -0.09)
                  .add(V(0, 0.05, 0)),
              dir: () => fwd().add(V(0, -0.55, 0)),
              palm: () => V(0, -1, 0),
              curl: 0.6,
              wrist: true,
            },
            0.4,
          ),
        ),
      ]);
      G.stoop = 0;
      const H = G.hands[h];
      let up = 0,
        y = 0;
      H.at = W;
      H.palm = V(0, 1, 0);
      H.dir = () => fwd();
      H.curl = 0.45;
      await Promise.all([bring(s, g, hold, { time: 0.55 }), G.pose(s, { pitch: -0.2 }, 0.55)]);
      const palm = hold();
      H.at = () =>
        palm
          .clone()
          .addScaledVector(fwd(), -0.085)
          .add(V(0, -0.045 + up, 0));
      for (const top of [0.34, 0.5]) {
        await s.tween(0.12, (k) => {
          up = 0.05 * k;
          g.position.copy(palm).setY(palm.y + up);
        });
        audio.noise({ t: 0.12, f: 700, vol: 0.03 });
        let t = 0;
        const T = 2 * Math.sqrt((2 * top) / 9.8);
        await s.until((dt) => {
          t += dt;
          const k = Math.min(1, t / T);
          g.position.copy(palm).setY(palm.y + 0.05 * (1 - k) + 4 * top * k * (1 - k));
          g.rotation.x += dt * 9;
          up = 0.05 * (1 - k);
          p.pitch += (-0.2 + (g.position.y - palm.y) * 0.9 - p.pitch) * Math.min(1, dt * 9);
          return k >= 1;
        });
        tap(g.position, 700, 0.2);
        up = -0.03;
        await s.tween(0.14, (k) => {
          up = -0.03 * Math.sin(k * Math.PI);
          g.position.setY(palm.y + up);
        });
      }
      G.stoop = 0.6;
      H.at = W;
      await Promise.all([
        bring(s, g, () => g.userData.home.clone(), { time: 0.5 }),
        G.pose(s, { look: at(4.05, 0.82, 5.86) }, 0.5),
      ]);
      back(g);
      tap(g.position, 900, 0.12);
      G.stoop = 0;
      await G.handOff(s, h, 0.35);
    }),
  });
  G.use('wash', {
    at: at(1.25, 0.95, 3.4),
    reach: 1.7,
    cone: 0.26,
    when: here,
    label: 'Splash your face',
    on: run(async (s) => {
      const h = free(),
        one = G.mug.held,
        fx = view.fx,
        bowl = (sd) => at(1.33, 0.9, 3.4 - 0.05 * sd);
      G.stoop = 0.75;
      await Promise.all([
        G.pose(s, { x: 1.8, z: 3.42, look: at(1.25, 0.86, 3.4) }, 0.6),
        G.handTo(
          s,
          h,
          { at: at(1.17, 0.995, 3.4 - 0.09 * side()), dir: V(-1, -0.2, 0), palm: V(0, -1, 0), curl: 0.6 },
          0.6,
        ),
      ]);
      const w = audio.noise({ t: 2.6, f: 2600, f2: 2300, vol: 0.13, attack: 0.15, at: at(1.28, 0.86, 3.4) });
      await s.wait(0.25);
      const cup2 = (sd) => ({ dir: V(-1, 0, 0), palm: V(0, 1, 0), curl: 0.4, wrist: true }),
        P = { R: bowl(1).add(V(0.09, 0, 0)), L: bowl(-1).add(V(0.09, 0, 0)) };
      await Promise.all(
        (one ? ['L'] : ['L', 'R']).map((k) => {
          G.hands[k].k *= 0.4;
          return G.handTo(s, k, { ...cup2(), at: () => P[k] }, 0.4);
        }),
      );
      await s.wait(0.55);
      const F = () => front(0.17, 0, 0.1);
      await s.tween(0.34, (k) => {
        for (const q of ['L', 'R']) {
          const T = F().addScaledVector(rgt(), q === 'R' ? 0.055 : -0.055);
          P[q].lerp(T, k * 0.6);
        }
      });
      audio.play('sfx/splash', { vol: 0.25, rate: 1.6, dur: 0.8 });
      fx.blur.value = 0.05;
      fx.dbl.value = 0.012;
      fx.lids.value = 0.12;
      await s.wait(0.2);
      s.side((q) => q.tween(0.35, (k) => (fx.lids.value = 0.12 + 0.88 * k)));
      s.side((q) =>
        q.tween(1.5, (k) => {
          fx.blur.value = 0.05 * (1 - k);
          fx.dbl.value = 0.012 * (1 - k);
        }),
      );
      G.stoop = 0;
      await Promise.all((one ? ['L'] : ['L', 'R']).map((k) => G.handOff(s, k, 0.45)));
      await G.pose(s, { pitch: -0.05 }, 0.35);
    }),
  });
}
// ---- the man with the mop, who will not let you through ----
let mop = null;
export function makeMop(luke) {
  const m = (o) => crewMaterial(new THREE.MeshStandardMaterial({ roughness: 0.75, ...o }), luke.u),
    g = new THREE.Group(),
    rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0125, 0.0125, 1.34, 10).translate(0, 0.67, 0),
      m({ color: 0xa98352 }),
    ),
    cl = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.035, 0.04).translate(0, 0.05, 0),
      m({ color: 0x70767a, metalness: 0.6, roughness: 0.4 }),
    ),
    P = [],
    strand = new THREE.CylinderGeometry(0.006, 0.0085, 1, 5, 4);
  for (const o of [rod, cl]) {
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  }
  const N = 64,
    hair = new THREE.InstancedMesh(strand, m({ color: 0xd8d2c0, roughness: 0.95 }), N),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const a = i * 2.4,
      r = 0.05 + 0.13 * Math.sqrt((i + 0.5) / N),
      b = V(Math.cos(a) * r * 1.25, -0.02 - 0.012 * (i % 3), Math.sin(a) * r),
      t = V((i / N - 0.5) * 0.16, 0.045, 0),
      d = t.clone().sub(b);
    M.compose(
      b.clone().add(t).multiplyScalar(0.5),
      Q.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()),
      V(1, d.length(), 1),
    );
    hair.setMatrixAt(i, M);
  }
  hair.frustumCulled = false;
  const head = new THREE.Group();
  head.add(hair, cl);
  g.add(head);
  G.ship.world.add(g);
  // the wet part of the deck
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const x = cv.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 128, 256);
  x.filter = 'blur(7px)';
  for (let i = 0; i < 34; i++) {
    x.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.5})`;
    x.beginPath();
    x.ellipse(
      20 + Math.random() * 88,
      24 + Math.random() * 206,
      14 + Math.random() * 26,
      7 + Math.random() * 12,
      Math.random() * 0.6 - 0.3,
      0,
      7,
    );
    x.fill();
  }
  const wet = new THREE.Mesh(
    new THREE.PlaneGeometry(1.84, 3.6).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x1a0d0a,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.6,
      alphaMap: new THREE.CanvasTexture(cv),
      depthWrite: false,
      envMap: G.ship.envs.fore,
      envMapIntensity: 1.5,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  wet.position.set(0, Y.A + 0.012, -1.5);
  wet.renderOrder = 1;
  G.ship.world.add(wet);
  mop = { g, head, wet, luke, t: 0, rate: 1, want: 1 };
  mop.g.visible = mop.wet.visible = false;
}
const mopTick = (dt) => {
  const { luke, g, head } = mop,
    on = !luke.hidden && G.ship.seen.has('fore');
  g.visible = mop.wet.visible = on;
  if (!on) return;
  mop.rate += (mop.want - mop.rate) * Math.min(1, dt * 4);
  mop.t += dt * 2.3 * mop.rate;
  const y0 = mop.yaw,
    s = Math.sin(mop.t),
    k = Math.cos(mop.t * 2),
    f = V(Math.sin(y0), 0, Math.cos(y0)),
    r = V(-Math.cos(y0), 0, Math.sin(y0)),
    p = luke.position;
  luke.root.rotation.y = y0 - s * 0.14 * mop.rate;
  luke.stoop = 0.3 * mop.rate + 0.06;
  const foot = p
      .clone()
      .addScaledVector(f, 0.62 + 0.09 * k)
      .addScaledVector(r, -s * 0.34)
      .setY(p.y + 0.03),
    top = p
      .clone()
      .addScaledVector(f, 0.25)
      .addScaledVector(r, -0.03 - s * 0.1)
      .setY(p.y + 1.3 - 0.05 * mop.rate),
    d = top.sub(foot).normalize();
  g.position.copy(foot);
  g.quaternion.setFromUnitVectors(V(0, 1, 0), d);
  head.quaternion
    .copy(g.quaternion)
    .invert()
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, y0 + s * 0.5, 0)));
  mop.R = foot.clone().addScaledVector(d, 1.24);
  mop.L = foot.clone().addScaledVector(d, 0.86);
  mop.f = f;
  mop.r = r;
};
export function mopping(c) {
  const l = mop.luke;
  l.put(0.02, Y.A, -1.62, 0.06, 'idle');
  l.notice = false;
  mop.yaw = 0.06;
  mop.want = mop.rate = 1;
  mopTick(0);
  G.ticks.add(mopTick);
  (G.cleaners ??= []).push(() => {
    mop.g.visible = mop.wet.visible = false;
  });
  const R = {
      at: () => mop.R,
      dir: () => mop.f.clone().multiplyScalar(0.8).addScaledVector(mop.r, -0.5),
      palm: () => mop.r.clone().multiplyScalar(-1),
      curl: 1.1,
      rate: 40,
    },
    L = {
      ...R,
      at: () => mop.L,
      dir: () => mop.f.clone().multiplyScalar(0.8).addScaledVector(mop.r, 0.5),
      palm: () => mop.r.clone(),
    };
  l.hold('R', R.at, R).hold('L', L.at, L);
  c.side(async (s) => {
    const p = G.player,
      close = () => G.scene === 2 && p.pos.y < Y.A + 0.6 && p.pos.z < 2.9 && Math.abs(p.pos.x) < 1.1;
    for (let n = 0; ; n++) {
      await s.until(close);
      mop.want = 0.05;
      l.look('cam');
      l.brow = 0.7;
      await s.wait(0.25);
      if (n < 2) {
        l.hands.L.want = 0;
        l.setIdle('talk2');
        await G.say(s, n ? 'mop_again' : 'mop_wet', { by: 'luke', far: 4 });
        l.setIdle('idle');
        l.hold('L', L.at, { ...L, rate: 6 });
      }
      await s.until(() => !close());
      await s.wait(0.6);
      l.look(null);
      l.brow = 0;
      mop.want = 1;
      await s.wait(3);
    }
  });
}
// ---- coffee ----
const SPOT = at(-3.05, 0.925, 17.06),
  UNDER = at(-3.2, 0.934, 17.14);
export const setMug = (k) => {
  const m = G.mug;
  Object.assign(m, { held: false, grip: false, level: 0, yaw: Math.PI + 0.5, tilt: 0 });
  m.pos.copy(k ? SPOT : V(0, -99, 0));
};
export const giveMug = () => {
  Object.assign(G.mug, { held: true, grip: true, level: 0.86, k: 1, from: null, yaw0: 0 });
  G.mug.pos.set(0, 0, 0);
};
export const takeCoffee = (c) =>
  G.act(c, async () => {
    const m = G.mug,
      p = G.player,
      A = m.pos.clone(),
      y0 = m.yaw;
    G.stoop = 0.9;
    await Promise.all([
      G.pose(c, { x: -3.14, z: 16.6, look: at(-3.16, 0.92, 17.16) }, 0.7),
      c.wait(0.3).then(() => {
        m.grip = true;
        return G.handTo(c, 'R', {}, 0.45);
      }),
    ]);
    await c.tween(0.5, (k) => {
      m.pos.lerpVectors(A, UNDER, k);
      m.pos.y += Math.sin(k * Math.PI) * 0.05;
      m.yaw = y0 + (Math.PI - 0.35 - y0) * k;
    });
    m.pos.copy(UNDER);
    audio.tone?.({ t: 0.12, f: 2300, vol: 0.05 });
    tap(UNDER, 2600, 0.12);
    await G.handTo(
      c,
      'L',
      { at: at(-3.19, 1.165, 17.15), dir: V(-0.8, -0.12, 0.6), palm: V(0, -1, 0.1), pole: V(1, 0.15, -0.1), curl: 0.8 },
      0.34,
    );
    audio.play('sfx/switch', { vol: 0.12, rate: 2.2 });
    m.streamTop = Y.A + 1.06;
    m.stream.visible = true;
    audio.noise({ t: 1.75, f: 700, f2: 1500, vol: 0.12, attack: 0.08, at: UNDER });
    await c.tween(
      1.6,
      (k) => (m.level = 0.88 * k),
      (k) => k,
    );
    m.stream.visible = false;
    audio.play('sfx/switch', { vol: 0.1, rate: 2.5 });
    c.side((s) => G.handOff(s, 'L', 0.4));
    await c.wait(0.15);
    m.from = m.pos.clone();
    m.yaw0 = m.yaw;
    m.k = 0;
    m.held = true;
    G.stoop = 0;
    await G.pose(c, { z: 16.42, pitch: -0.1 }, 0.7);
  });
