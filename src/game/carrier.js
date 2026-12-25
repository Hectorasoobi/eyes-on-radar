// The enemy's carrier. She lies across our way when the fog thins, and breaks in two when the torpedo hits.
import * as THREE from 'three';
import { G } from './game.js';
import { boom as blast } from './boom.js';
import { loadPacked } from '../core/loader.js';
import { floats } from './planes.js';
import { SEA } from '../ship/outside.js';
import { puffs } from './air.js';
import { column } from './deck.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  clamp = THREE.MathUtils.clamp,
  rnd = (a) => (Math.random() - 0.5) * 2 * a,
  ease = (k) => k * k * (3 - 2 * k),
  w = V(0, 0, 0);
const group = new THREE.Group(),
  cut = { value: 0 },
  burn = { value: 0 },
  parts = [];
group.visible = false;
let foam,
  trail,
  pyre,
  t = 0,
  L0 = -104,
  L1 = 123;
const half = (z) => {
  const k = (2 * (z - L0)) / (L1 - L0) - 1;
  return 10.4 * Math.max(0, 1 - Math.abs(k) ** 3.6) ** 0.8;
}; // half her width at the waterline
export const carrier = {
  group,
  ready: false,
  hurt: false,
  pos: group.position,
  place(p, yaw) {
    group.position.set(p.x, SEA, p.z);
    group.rotation.set(0, yaw, 0);
    reset();
    group.visible = true;
    group.updateMatrixWorld(true);
  },
  hide() {
    group.visible = false;
    reset();
  },
  // a random gun along the deck edge that can see us
  gun() {
    const s = Math.sign(group.worldToLocal(w.copy(G.cam.position)).x) || 1;
    return group.localToWorld(V(s * (13 + Math.random() * 2), 11.5, -70 + Math.random() * 165));
  },
  // the white line a torpedo draws behind itself: p is its nose, hd its course, len how far it has run
  track(p, hd, len) {
    const n = Math.min(len, 210);
    trail.visible = n > 2;
    trail.material.opacity = 1;
    trail.position.set(p.x - (hd.x * n) / 2, SEA + 0.42, p.z - (hd.z * n) / 2);
    trail.rotation.y = Math.atan2(hd.x, hd.z);
    trail.scale.set(3.4, 1, n);
  },
  near(p, m) {
    group.worldToLocal(w.copy(p));
    return w.z > L0 - m && w.z < L1 + m && Math.abs(w.x) < 15 + m;
  },
  touch(p) {
    group.worldToLocal(w.copy(p));
    return w.z > L0 && w.z < L1 && Math.abs(w.x) < half(w.z) + 0.8;
  },
  hit(p) {
    group.worldToLocal(w.copy(p));
    cut.value = clamp(w.z, -46, 58);
    carrier.side = Math.sign(w.x) || 1;
    carrier.hurt = true;
    t = 0;
    for (const h of parts) {
      h.piv.position.z = cut.value;
      h.in.position.z = -cut.value;
      h.k.value = h.s;
      h.piv.visible = true;
      h.wall.visible = true;
    }
    for (const [d, s] of [
      [0, 3.6],
      [9, 2.4],
      [-10, 2.2],
    ])
      column(group.localToWorld(V(carrier.side * 11, 0, cut.value + d)), s);
    G.fx.burst(group.localToWorld(V(carrier.side * 7, 8, cut.value)), 13);
    G.fx.burst(group.localToWorld(V(0, 16, cut.value + 5)), 10);
    G.ticks.add(sinking);
    G.cleaners.push(() => {
      G.ticks.delete(sinking);
      carrier.hide();
    });
  },
};
function reset() {
  carrier.hurt = false;
  burn.value = 0;
  for (const h of parts) {
    h.piv.position.set(0, 0, 0);
    h.piv.rotation.set(0, 0, 0);
    h.in.position.set(0, 0, 0);
    h.k.value = 0;
    h.wall.visible = false;
    h.piv.visible = h.s < 0;
  }
  if (pyre) pyre.visible = false;
  if (foam) foam.visible = true;
  if (trail) trail.visible = false;
}
let next = 0;
function sinking(dt) {
  if (!group.visible) return;
  t += dt;
  burn.value = Math.min(1, t * 3);
  const jolt = Math.exp(-t * 1.8) * Math.sin(t * 9) * 0.9,
    k = ease(clamp((t - 0.25) / 24, 0, 1)),
    a = 0.62 * Math.min(1, clamp((t - 0.25) / 8, 0, 1) * 0.42 + k * 0.75);
  foam.visible = t < 1.2;
  if (trail.visible) {
    trail.material.opacity = Math.max(0, 1 - t / 5);
    if (t > 5) trail.visible = false;
  }
  for (const h of parts) {
    h.piv.rotation.x = -h.s * a;
    h.piv.rotation.z = carrier.side * -0.16 * k * (h.s > 0 ? 1.3 : 0.7);
    h.piv.position.y = jolt - 3.2 * clamp(t / 7, 0, 1) - 27 * k * (h.s > 0 ? 1 : 0.86);
    h.piv.position.z = cut.value + h.s * (1.5 * clamp(t / 1.2, 0, 1) + 9 * k);
  }
  pyre.visible = true;
  {
    const U = pyre.material.uniforms,
      b = G.ship.scene.fog.color,
      g = clamp(t / 9, 0.05, 1);
    pyre.scale.set(1, 0.35 + 0.65 * g, 0.35 + 0.65 * g);
    U.c.value.set(0, 0, 0);
    pyre.position.copy(group.position).setY(SEA + 6);
    U.t.value = G.time;
    const D = G.cam.position.distanceTo(pyre.position),
      f = 1 - Math.exp(-((D * (G.air?.haze ?? 0.0008) * 0.8) ** 1.35));
    U.k.value = clamp(t * 1.4, 0, 1) * (1 - f * 0.5);
    U.lit.value.setRGB(0.16 + (b.r - 0.16) * f, 0.15 + (b.g - 0.15) * f, 0.15 + (b.b - 0.15) * f);
    U.dark.value.setRGB(0.025 + (b.r - 0.025) * f, 0.025 + (b.g - 0.025) * f, 0.03 + (b.b - 0.03) * f);
  }
  // fire where she is torn open, white water where the sea pours in
  if (t < 26) {
    for (const h of parts) {
      if (Math.random() < dt * 22) {
        const p = h.piv.localToWorld(V(rnd(9), 4 + Math.random() * 11, h.s * Math.random() * 6));
        if (p.y > SEA)
          G.fx.emit('fire', p, [rnd(2), 7, rnd(2)], { size: 6 + Math.random() * 4, spread: 2, life: 1.5, jitter: 2 });
      }
      if (Math.random() < dt * 16)
        G.fx.emit(
          'spray',
          h.piv.localToWorld(V(rnd(12), 0, h.s * Math.random() * 9)).setY(SEA + 0.6),
          [rnd(4), 5 + Math.random() * 5, rnd(4)],
          { size: 5, spread: 3, life: 1.8, a: 0.7, color: [0.88, 0.92, 0.94], jitter: 2 },
        );
    }
    if ((next -= dt) < 0) {
      next = 0.7 + Math.random() * 1.5;
      const h = parts[Math.random() < 0.5 ? 0 : 1],
        p = h.piv.localToWorld(V(rnd(8), 13, h.s * (8 + Math.random() * 46)));
      if (p.y > SEA + 2) {
        G.fx.burst(p, 5 + Math.random() * 4);
        blast(p, { kind: 'steel', size: 1.7, vol: 0.75, ref: 210 });
      }
    }
  }
}
export async function buildCarrier() {
  const gltf = await loadPacked('carrier'),
    fleet = G.ship.fleet;
  gltf.scene.updateMatrixWorld(true);
  const list = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh) list.push([floats(o.geometry).applyMatrix4(o.matrixWorld), o.material]);
  });
  const deckL = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0a0a';
    g.fillRect(0, 0, 256, 192);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${40 + Math.random() * 50},${22 + Math.random() * 18},14,${Math.random() * 0.7})`;
      g.fillRect(Math.random() * 256, Math.random() * 192, 2 + Math.random() * 26, 1 + Math.random() * 9);
    }
    for (let y = 14; y < 180; y += 30) {
      const q = g.createLinearGradient(0, y - 11, 0, y + 6);
      q.addColorStop(0, 'rgba(255,96,10,0)');
      q.addColorStop(0.7, 'rgba(255,140,30,.95)');
      q.addColorStop(1, 'rgba(255,190,80,0)');
      g.fillStyle = q;
      g.fillRect(0, y - 11, 256, 17);
      g.fillStyle = '#060505';
      g.fillRect(0, y + 4, 256, 5);
    }
    for (let x = 0; x < 256; x += 22 + Math.random() * 24) {
      g.fillStyle = 'rgba(5,4,4,.9)';
      g.fillRect(x, 0, 3 + Math.random() * 5, 192);
    }
    const q = new THREE.CanvasTexture(c);
    q.colorSpace = THREE.SRGBColorSpace;
    return q;
  })();
  for (const s of [-1, 1]) {
    const k = { value: 0 },
      piv = new THREE.Group(),
      inn = new THREE.Group();
    piv.add(inn);
    group.add(piv);
    for (const [g, m0] of list) {
      const m = m0.clone();
      m.side = 2;
      m.envMap = G.ship.sea.env;
      m.envMapIntensity = 0.9;
      m.roughness = 0.72;
      m.color.multiplyScalar(0.72);
      fleet.hazy(m);
      const old = m.onBeforeCompile;
      m.onBeforeCompile = (S, r) => {
        old(S, r);
        S.uniforms.uC = cut;
        S.uniforms.uK = k;
        S.uniforms.uB = burn;
        S.vertexShader = S.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCut;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut=position;');
        S.fragmentShader = S.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vCut;uniform float uC,uK,uB;float jagged(){return vCut.z-uC+1.9*sin(vCut.y*1.3+vCut.x*.5)+1.3*sin(vCut.x*1.9-vCut.y*.7)+.7*sin(vCut.y*4.3+vCut.x*3.1);}',
          )
          .replace(
            '#include <clipping_planes_fragment>',
            '#include <clipping_planes_fragment>\nif(uK*jagged()<0.)discard;',
          )
          .replace(
            '{float D=length(vSea);',
            '{float e=abs(jagged());gl_FragColor.rgb*=mix(1.,.1+.9*smoothstep(3.,20.,e),uB);gl_FragColor.rgb+=vec3(2.2,.62,.1)*uB*smoothstep(1.5,.1,e);}\n{float D=length(vSea);',
          );
      };
      m.customProgramCacheKey = () => 'hazycut';
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      inn.add(o);
    }
    const sh = new THREE.Shape(
        [
          [-10.6, 13.6],
          [-10.4, 1],
          [-9.4, -4],
          [-5, -6.9],
          [5, -6.9],
          [9.4, -4],
          [10.4, 1],
          [10.6, 13.6],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
      ),
      sg = new THREE.ShapeGeometry(sh),
      uv = sg.attributes.uv,
      P = sg.attributes.position;
    for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 21.2 + 0.5, (P.getY(i) + 7) / 20.6);
    const wall = new THREE.Mesh(
      sg,
      fleet.hazy(
        new THREE.MeshStandardMaterial({
          color: 0x111111,
          map: deckL,
          emissive: 0xffffff,
          emissiveMap: deckL,
          emissiveIntensity: 1.6,
          roughness: 1,
          side: 2,
        }),
      ),
    );
    wall.position.z = s * 4.2;
    wall.visible = false;
    piv.add(wall);
    parts.push({ s, k, piv, in: inn, wall });
  }
  // white water along the hull
  {
    const n = 60,
      p = [],
      uv = [],
      ix = [];
    for (const s of [-1, 1])
      for (let i = 0; i <= n; i++) {
        const z = L0 + ((L1 - L0) * i) / n,
          h = half(z),
          b = p.length / 3;
        p.push(s * (h - 0.6), 0.35, z, s * (h + 2.6 + 1.5 * Math.random()), 0.3, z);
        uv.push(i * 0.9, 0, i * 0.9, 1);
        if (i < n) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const q = c.getContext('2d');
    for (let i = 0; i < 900; i++) {
      const y = Math.random() ** 1.8 * 60;
      q.fillStyle = `rgba(236,242,244,${(1 - y / 64) * 0.5})`;
      q.beginPath();
      q.ellipse(Math.random() * 256, y, 2 + Math.random() * 7, 1 + Math.random() * 3, 0, 0, 7);
      q.fill();
    }
    const tx = new THREE.CanvasTexture(c);
    tx.wrapS = THREE.RepeatWrapping;
    tx.flipY = false;
    tx.colorSpace = THREE.SRGBColorSpace;
    foam = new THREE.Mesh(
      g,
      fleet.hazy(
        new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: 1, side: 2 }),
      ),
    );
    foam.renderOrder = 2;
    group.add(foam);
    const tc = document.createElement('canvas');
    tc.width = 64;
    tc.height = 512;
    const tq = tc.getContext('2d');
    for (let i = 0; i < 2600; i++) {
      const v = Math.random(),
        wd = 5 + 22 * (1 - v),
        a = (0.15 + 0.85 * v ** 1.6) * 0.5;
      tq.fillStyle = `rgba(240,246,248,${a})`;
      tq.beginPath();
      tq.arc(32 + (Math.random() - 0.5) * 2 * wd, v * 512, 1 + Math.random() * 3.4, 0, 7);
      tq.fill();
    }
    const tt = new THREE.CanvasTexture(tc);
    tt.flipY = false;
    tt.colorSpace = THREE.SRGBColorSpace;
    tt.anisotropy = 8;
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      uvs = pg.attributes.uv,
      pp = pg.attributes.position;
    for (let i = 0; i < uvs.count; i++) uvs.setXY(i, pp.getX(i) + 0.5, pp.getZ(i) + 0.5);
    trail = new THREE.Mesh(
      pg,
      fleet.hazy(
        new THREE.MeshStandardMaterial({
          map: tt,
          transparent: true,
          depthWrite: false,
          roughness: 1,
          side: 2,
          polygonOffset: true,
          polygonOffsetFactor: -4,
        }),
      ),
    );
    trail.renderOrder = 2;
    trail.frustumCulled = false;
    trail.visible = false;
    G.ship.world.add(trail);
  }
  {
    const hi = G.quality === 'high',
      n = hi ? 96 : 50;
    pyre = puffs(
      Array.from({ length: n }, (_, i) => [
        i / n,
        rnd(1),
        rnd(1),
        0.9 + Math.random() * 0.5,
        Math.random() * 40,
        0.92,
        rnd(0.6),
        0.75 + Math.random() * 0.2,
      ]),
      true,
      true,
    );
    pyre.renderOrder = 9;
    G.ship.world.add(pyre);
  }
  G.ship.world.add(group);
  reset();
  group.visible = false;
  carrier.ready = true;
  G.carrier = carrier;
}
