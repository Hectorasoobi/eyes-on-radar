// Aircraft: models, markings, moving parts, live cockpit instruments and the simple flight model everyone shares.
import { cutHood } from './hood.js';
import * as THREE from 'three';
import { spawn } from '../core/loader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  l = V(0, 0, 0),
  r = V(0, 0, 0),
  u = V(0, 0, 0),
  qi = new THREE.Quaternion(),
  clamp = THREE.MathUtils.clamp,
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// White star on a blue disc, painted in the shader on both wings and both sides of the fuselage.
const STAR = `float star(vec2 p){const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-.809016994,-.587785252);p.x=abs(p.x);p-=2.*max(dot(k1,p),0.)*k1;p-=2.*max(dot(k2,p),0.)*k2;p.x=abs(p.x);p.y-=.97;vec2 ba=.382*vec2(.587785252,.809016994)-vec2(0.,1.);float h=clamp(dot(p,ba)/dot(ba,ba),0.,.97);return step(length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y),0.);}`;
export function insignia(mesh, root, spots) {
  const m = (mesh.material = mesh.material.clone()),
    N = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  N.copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
  m.onBeforeCompile = (s) => {
    s.uniforms.uN = { value: N };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uN;varying vec3 vPl;varying vec3 vPn;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPl=(uN*vec4(position,1.)).xyz;vPn=normalize(mat3(uN)*normal);',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vPl;varying vec3 vPn;${STAR}\nvoid badge(inout vec3 c,vec2 p){float r=length(p);if(r>1.)return;c=mix(vec3(.012,.03,.10),vec3(.62,.62,.58),star(p));}`,
      )
      .replace('#include <map_fragment>', `#include <map_fragment>\n${spots}`);
  };
  m.customProgramCacheKey = () => 'badge' + spots.length;
  m.needsUpdate = true;
}
export const WILDCAT = `if(abs(vPn.y)>.55)badge(diffuseColor.rgb,vec2((abs(vPl.x)-3.95),(vPl.z-.62)*sign(vPn.y))/.62);else if(abs(vPn.x)>.45&&abs(vPl.x)<.9)badge(diffuseColor.rgb,vec2(vPl.z+1.35,vPl.y-1.28)/.36);`;
// Packed models store positions as small integers; turn them into plain numbers before moving vertices about.
export function floats(src, ...more) {
  const g = src.clone(),
    keep = ['position', 'normal', 'uv', ...more];
  for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
  for (const k of keep) {
    const a = g.attributes[k];
    if (!a) continue;
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
  }
  return g;
}
// The windscreen bows are 10 cm thick and sit right in front of the eyes. Shave them from the inside.
function slim(root, mesh) {
  root.updateMatrixWorld(true);
  const g = (mesh.geometry = floats(mesh.geometry)),
    M = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld),
    N = M.clone().invert(),
    p = g.attributes.position,
    v = V(0, 0, 0),
    CY = 0.25;
  for (const [z0, z1, r0, k] of [
    [0.765, 0.87, 0.42, 0.4],
    [0.89, 1.03, 0.4, 0.55],
  ]) {
    const list = [];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M);
      const y = v.y - CY,
        R = Math.hypot(v.x, y);
      if (v.z >= z0 && v.z <= z1 && v.y >= 0.47 && R >= r0 && R <= 0.56)
        list.push({ i, R, a: Math.atan2(v.x, y), x: v.x, y });
    }
    // The outer outline stays where it is; everything inside it moves towards it along the same ray.
    const S = list.slice().sort((q, o) => q.x - o.x || q.y - o.y),
      half = (L) => {
        const h = [];
        for (const q of L) {
          while (
            h.length > 1 &&
            (h.at(-1).x - h.at(-2).x) * (q.y - h.at(-2).y) - (h.at(-1).y - h.at(-2).y) * (q.x - h.at(-2).x) <= 1e-9
          )
            h.pop();
          h.push(q);
        }
        h.pop();
        return h;
      };
    const rim = [...half(S), ...half(S.reverse())]
      .sort((q, o) => q.a - o.a)
      .filter((q, j, L) => !j || q.a - L[j - 1].a > 0.003);
    while (rim.length > 2 && rim[0].R < rim[1].R - 0.015) rim.shift();
    while (rim.length > 2 && rim.at(-1).R < rim.at(-2).R - 0.015) rim.pop();
    if (rim.length < 3) continue;
    const outer = (a) => {
      let j = rim.findIndex((q) => q.a >= a);
      if (j <= 0) j = j < 0 ? rim.length - 1 : 1;
      const P = rim[j - 1],
        Q = rim[j],
        sx = Math.sin(a),
        sy = Math.cos(a),
        t = -(sx * P.y - sy * P.x) / (sx * (Q.y - P.y) - sy * (Q.x - P.x));
      return sx * (P.x + t * (Q.x - P.x)) + sy * (P.y + t * (Q.y - P.y));
    };
    for (const q of list) {
      const R0 = outer(q.a),
        R = R0 > q.R && R0 < 0.6 ? R0 - (R0 - q.R) * k : q.R;
      v.fromBufferAttribute(p, q.i).applyMatrix4(M);
      v.x = Math.sin(q.a) * R;
      v.y = CY + Math.cos(q.a) * R;
      v.applyMatrix4(N);
      p.setXYZ(q.i, v.x, v.y, v.z);
    }
  }
  // The moved faces no longer match their old normals and catch the sky in patches. Let the whole frame face the pilot instead.
  const nr = g.attributes.normal,
    turn = new THREE.Matrix3().getNormalMatrix(N),
    old = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M);
    const y = v.y - 0.25,
      R = Math.hypot(v.x, y);
    if (v.z < 0.75 || v.z > 1.04 || R < 0.36 || R > 0.6 || v.y < 0.33) continue;
    const w = THREE.MathUtils.smoothstep(v.y, 0.33, 0.45);
    v.set((-0.5 * v.x) / R, (-0.5 * y) / R, -0.8)
      .applyMatrix3(turn)
      .normalize();
    old.fromBufferAttribute(nr, i).lerp(v, w).normalize();
    nr.setXYZ(i, old.x, old.y, old.z);
  }
  p.needsUpdate = nr.needsUpdate = true;
}
// One mesh per material, except for the parts that move.
function join(root, keep) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(),
    by = new Map(),
    old = [];
  root.traverse((n) => {
    if (!n.isMesh || keep.test(n.name)) return;
    const g = n.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
    for (const k of ['position', 'normal', 'uv']) {
      const a = g.attributes[k];
      if (!a) {
        g.setAttribute(
          k,
          new THREE.BufferAttribute(
            new Float32Array(g.attributes.position.count * (k === 'uv' ? 2 : 3)),
            k === 'uv' ? 2 : 3,
          ),
        );
        continue;
      }
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++)
        for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, n.matrixWorld));
    const key = n.material.uuid;
    if (!by.has(key)) by.set(key, [n.material, []]);
    by.get(key)[1].push(g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]));
    old.push(n);
  });
  for (const n of old) n.removeFromParent();
  for (const [mat, list] of by.values()) {
    const x = new THREE.Mesh(mergeGeometries(list), mat);
    x.castShadow = x.receiveShadow = true;
    root.add(x);
  }
}
export async function plane(id) {
  const m = await spawn(id),
    o = new THREE.Group(),
    part = {},
    zero = /zero/.test(id),
    seen = new Map();
  if (zero) {
    m.root.position.y = 3.42;
    join(m.root, /VINT/);
    m.root.traverse((n) => {
      if (!n.isMesh || n.material.transparent) return;
      if (!seen.has(n.material)) {
        const k = n.material.clone();
        k.color.multiply(new THREE.Color(0.34, 0.4, 0.29));
        k.envMapIntensity = 0.7;
        seen.set(n.material, k);
      }
      n.material = seen.get(n.material);
    });
  } else m.root.rotation.y = Math.PI;
  o.add(m.root);
  const meshes = [];
  m.root.traverse((n) => {
    if (n.name && !part[n.name]) part[n.name] = n;
    if (n.isMesh) {
      n.castShadow = n.receiveShadow = true;
      meshes.push(n);
      if (n.material.name === 'GLASS') {
        n.material.transparent = true;
        n.material.opacity = 0.12;
        n.material.depthWrite = false;
        n.castShadow = false;
        n.renderOrder = 6;
      }
    }
  });
  if (id === 'spitfire.hi' && part.body?.isMesh) {
    slim(m.root, part.body);
    cutHood(m.root, part);
  }
  if (/wildcat/.test(id))
    for (const n of meshes) if (/Chasis|Alerones/.test(n.material.name)) insignia(n, m.root, WILDCAT);
  // spin the propeller about its own hub
  let hub = null;
  const P = part.prop ?? part['VINT-FACES'];
  if (P) {
    const b = new THREE.Box3().setFromObject(P),
      c = b.getCenter(V(0, 0, 0)),
      par = P.parent;
    {
      let n = 0,
        sx = 0,
        sy = 0;
      const t = V(0, 0, 0);
      P.updateWorldMatrix(true, true);
      P.traverse((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          t.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
          sx += t.x;
          sy += t.y;
          n++;
        }
      });
      if (n && !zero) {
        c.x = Math.abs(sx / n) < 0.08 ? 0 : sx / n;
        c.y = sy / n;
      }
    }
    hub = new THREE.Group();
    par.updateWorldMatrix(true, false);
    par.worldToLocal(c);
    hub.position.copy(c);
    par.add(hub);
    hub.attach(P);
    const d = document.createElement('canvas');
    d.width = d.height = 256;
    const g = d.getContext('2d'),
      k = g.createRadialGradient(128, 128, 8, 128, 128, 127);
    k.addColorStop(0, 'rgba(20,20,20,0)');
    k.addColorStop(0.25, 'rgba(20,20,20,.35)');
    k.addColorStop(0.9, 'rgba(20,20,20,.2)');
    k.addColorStop(0.93, 'rgba(210,170,40,.3)');
    k.addColorStop(0.985, 'rgba(210,170,40,.2)');
    k.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = k;
    g.fillRect(0, 0, 256, 256);
    const s = b.getSize(V(0, 0, 0)),
      disc = new THREE.Mesh(
        new THREE.CircleGeometry((Math.max(s.x, s.y) / 2) * 1.18, 48),
        new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(d),
          transparent: true,
          depthWrite: false,
          side: 2,
          opacity: 0,
        }),
      );
    hub.add(disc);
    hub.disc = disc;
  }
  const hinge = (n, ax) => {
    const p = part[n];
    if (!p) return null;
    const b = new THREE.Box3().setFromObject(p),
      c = b.getCenter(V(0, 0, 0)),
      h = new THREE.Group(),
      par = p.parent;
    if (ax === 'front') c.z = m.root.rotation.y ? b.min.z : b.max.z;
    par.updateWorldMatrix(true, false);
    par.worldToLocal(c);
    h.position.copy(c);
    par.add(h);
    h.attach(p);
    return h;
  };
  const elev = hinge('elevator', 'front'),
    rudder = hinge('rudder', 'front');
  return {
    id,
    o,
    root: m.root,
    part,
    hub,
    elev,
    rudder,
    pos: o.position,
    q: o.quaternion,
    speed: 0,
    wr: 0,
    wp: 0,
    wy: 0,
    bank: 0,
    rpm: 0,
    hp: 100,
    alive: true,
    fwd: V(0, 0, -1),
    gearK: 0,
    paint(...rgb) {
      for (const [was, now] of seen) now.color.copy(was.color).multiply(new THREE.Color(...rgb));
    },
    setGear(k) {
      this.gearK = k;
      if (part.gear) part.gear.visible = k > 0.02;
    },
    spin(dt) {
      if (!hub) return;
      hub.rotation.z += Math.min(this.rpm, 26) * dt * 1.0;
      const f = clamp((this.rpm - 8) / 8, 0, 1);
      hub.disc.material.opacity = f * 0.75;
      if (P) P.visible = f < 0.8;
      if (elev) elev.rotation.x = -this.wp * 0.25;
      if (rudder) rudder.rotation.y = this.wy * 0.3;
    },
    dispose() {
      m.dispose();
      o.removeFromParent();
    },
  };
}
// Turn a plane toward a world direction the way a pilot would: roll into the turn and pull.
export function steer(p, dir, dt, { turn = 1, maxBank = 1.3, rollK = 3 } = {}) {
  qi.copy(p.q).invert();
  l.copy(dir).applyQuaternion(qi);
  const ye = Math.atan2(l.x, -l.z),
    pe = Math.atan2(l.y, Math.hypot(l.x, l.z));
  r.set(1, 0, 0).applyQuaternion(p.q);
  u.set(0, 1, 0).applyQuaternion(p.q);
  p.bank = Math.atan2(-r.y, u.y);
  const want = clamp(ye * 2.3, -maxBank, maxBank);
  p.wr = damp(p.wr, clamp((want - p.bank) * rollK, -2.8, 2.8), 7, dt);
  p.wp = damp(p.wp, clamp(pe * 3.1, -0.85, 1.25) * turn, 7, dt);
  p.wy = damp(p.wy, clamp(ye * 1.7, -0.6, 0.6) * turn, 6, dt);
  p.o.rotateZ(-p.wr * dt);
  p.o.rotateX(p.wp * dt);
  p.o.rotateY(-p.wy * dt);
  p.q.normalize();
  p.fwd.set(0, 0, -1).applyQuaternion(p.q);
  p.err = Math.hypot(ye, pe);
  return p;
}
export const advance = (p, dt) => {
  p.pos.addScaledVector(p.fwd, p.speed * dt);
};
// ---- the Spitfire's office: painted dials, live needles, throttle, gunsight glass ----
const DIALS = {
  // x, y, glass z, radius; x runs to the pilot's left
  speed: [0.0925, 0.319, 1.1188, 0.0315],
  horizon: [0.001, 0.319, 1.1188, 0.0315],
  climb: [-0.0865, 0.319, 1.1188, 0.0315],
  alt: [0.091, 0.225, 1.1188, 0.0238],
  comp: [0.006, 0.224, 1.1206, 0.0208],
  turn: [-0.089, 0.225, 1.1188, 0.0358],
  rpm: [-0.189, 0.36, 1.1388, 0.0315],
  boost: [-0.24, 0.283, 1.1388, 0.023],
  oilp: [-0.21, 0.202, 1.1388, 0.0225],
  oilt: [-0.277, 0.202, 1.1388, 0.0225],
  rad: [-0.242, 0.136, 1.1398, 0.0248],
  air1: [0.219, 0.303, 1.1325, 0.0195],
  air2: [0.167, 0.303, 1.1325, 0.0195],
  fuel: [0.248, 0.23, 1.1325, 0.0312],
  flap: [0.166, 0.177, 1.1325, 0.0166],
  oxy: [0.227, 0.146, 1.1325, 0.0256],
};
const SCALE = {
  // label, unit, first and last angle (clockwise from the top), numbers, minor ticks between numbers
  speed: ['M.P.H.', 'AIR SPEED', 20, 340, [0, 50, 100, 150, 200, 250, 300, 350, 400], 5],
  climb: ['FT/MIN', 'CLIMB', -250, 70, [-4, -3, -2, -1, 0, 1, 2, 3, 4], 5],
  alt: ['FEET', '1000', 0, 360, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, ''], 5],
  comp: ['', '', 0, 360, ['N', 3, 6, 'E', 12, 15, 'S', 21, 24, 'W', 30, 33, ''], 3],
  turn: ['TURN', '', -60, 60, [4, 3, 2, 1, 0, 1, 2, 3, 4], 1],
  rpm: ['R.P.M.', 'x100', -140, 140, [0, 10, 20, 30, 40], 10],
  boost: ['BOOST', 'LB/SQ IN', -130, 130, [-7, 0, 4, 8, 12, 16], 4],
  oilp: ['OIL', 'LB', -120, 120, [0, 50, 100, 150], 5],
  oilt: ['OIL', '\u00b0C', -120, 120, [0, 40, 80, 120], 4],
  rad: ['RADIATOR', '\u00b0C', -130, 130, [40, 60, 80, 100, 120, 140], 4],
  air1: ['L', '', -120, 120, [0, 1, 2, 3], 5],
  air2: ['R', '', -120, 120, [0, 1, 2, 3], 5],
  fuel: ['FUEL', 'GALLS', -130, 130, [0, 10, 20, 30, 40, 48], 2],
  flap: ['FLAPS', '', -100, 100, ['UP', '', 'DN'], 2],
  oxy: ['OXYGEN', '', -130, 130, [0, 10, 20, 30, 40], 2],
  horizon: null,
};
function dialAtlas() {
  const S = 512,
    c = document.createElement('canvas');
  c.width = c.height = S * 4;
  const g = c.getContext('2d');
  Object.keys(DIALS).forEach((id, i) => {
    const D = SCALE[id],
      x = (i % 4) * S + S / 2,
      y = Math.floor(i / 4) * S + S / 2,
      R = S / 2 - 6;
    g.save();
    g.translate(x, y);
    g.fillStyle = '#0b0c0d';
    g.beginPath();
    g.arc(0, 0, S / 2, 0, 7);
    g.fill();
    const k = g.createRadialGradient(0, -90, 20, 0, 0, R);
    k.addColorStop(0, 'rgba(255,255,255,.07)');
    k.addColorStop(1, 'rgba(0,0,0,.35)');
    g.fillStyle = k;
    g.fill();
    g.strokeStyle = g.fillStyle = '#efe7cf';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!D) {
      g.lineWidth = 7;
      for (const a of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
        const r = (a * Math.PI) / 180;
        g.beginPath();
        g.moveTo(Math.sin(r) * R, -Math.cos(r) * R);
        g.lineTo(Math.sin(r) * (R - (a % 30 ? 22 : 38)), -Math.cos(r) * (R - (a % 30 ? 22 : 38)));
        g.stroke();
      }
      g.restore();
      return;
    }
    const [a, b, a0, a1, nums, minor] = D,
      n = (nums.length - 1) * minor;
    for (let j = 0; j <= n; j++) {
      const r = ((a0 + ((a1 - a0) * j) / n) * Math.PI) / 180,
        big = j % minor === 0;
      g.lineWidth = big ? 9 : 4;
      g.beginPath();
      g.moveTo(Math.sin(r) * R * 0.97, -Math.cos(r) * R * 0.97);
      g.lineTo(Math.sin(r) * R * (big ? 0.82 : 0.89), -Math.cos(r) * R * (big ? 0.82 : 0.89));
      g.stroke();
    }
    const fs = nums.length > 10 ? 50 : 58;
    g.font = `600 ${fs}px Barlow Condensed, Arial`;
    nums.forEach((t, j) => {
      if (t === '') return;
      const r = ((a0 + ((a1 - a0) * j) / (nums.length - 1)) * Math.PI) / 180;
      g.fillText(String(t).replace('-', ''), Math.sin(r) * R * 0.66, -Math.cos(r) * R * 0.66 + 3);
    });
    g.globalAlpha = 0.85;
    g.font = '500 34px Barlow Condensed, Arial';
    if (a) g.fillText(a, 0, -R * 0.3);
    if (b) g.fillText(b, 0, R * 0.32);
    g.globalAlpha = 1;
    if (id === 'speed') {
      g.strokeStyle = '#d23a22';
      g.lineWidth = 10;
      const r = ((20 + 320 * 0.9) * Math.PI) / 180;
      g.beginPath();
      g.moveTo(Math.sin(r) * R, -Math.cos(r) * R);
      g.lineTo(Math.sin(r) * R * 0.78, -Math.cos(r) * R * 0.78);
      g.stroke();
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const EYE = V(0, 0.578, 0.5);
export function office(sp) {
  const root = sp.root,
    g = new THREE.Group(),
    N = {},
    atlas = dialAtlas(),
    face = new THREE.MeshStandardMaterial({
      map: atlas,
      emissiveMap: atlas,
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
      roughness: 0.55,
    }),
    cream = new THREE.MeshStandardMaterial({
      color: 0xf3ead0,
      emissive: 0xf3ead0,
      emissiveIntensity: 0.16,
      roughness: 0.6,
    }),
    red = new THREE.MeshStandardMaterial({ color: 0xb03020, roughness: 0.6 }),
    black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.42, metalness: 0.2 }),
    steel = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.3, metalness: 1 });
  root.add(g);
  const ids = Object.keys(DIALS),
    geos = [];
  ids.forEach((id, i) => {
    const [x, y, z, r] = DIALS[id],
      q = new THREE.CircleGeometry(r, 40),
      uv = q.attributes.uv;
    for (let k = 0; k < uv.count; k++)
      uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 4);
    q.rotateY(Math.PI);
    q.translate(x, y, z);
    geos.push(q);
  });
  g.add(new THREE.Mesh(mergeGeometries(geos), face));
  const needle = (id, key, L, w = 0.0021, m = cream, dz = 0.0012) => {
    const [x, y, z, r] = DIALS[id],
      h = new THREE.Group();
    h.position.set(x, y, z - dz);
    h.rotation.y = Math.PI;
    const s = new THREE.Shape();
    s.moveTo(-w / 2, -r * 0.18);
    s.lineTo(w / 2, -r * 0.18);
    s.lineTo(w * 0.4, r * L * 0.8);
    s.lineTo(0, r * L);
    s.lineTo(-w * 0.4, r * L * 0.8);
    s.closePath();
    const p = new THREE.Mesh(new THREE.ShapeGeometry(s), m),
      c = new THREE.Mesh(new THREE.CircleGeometry(r * 0.13, 18), black),
      a = new THREE.Group();
    c.position.z = 0.0004;
    a.add(p);
    h.add(a, c);
    g.add(h);
    N[key] = a;
  };
  needle('speed', 'speed', 0.8);
  needle('climb', 'climb', 0.78);
  needle('alt', 'alt', 0.84, 0.0016);
  needle('alt', 'alt2', 0.52, 0.0028, cream, 0.0008);
  needle('comp', 'comp', 0.8, 0.0018, red);
  needle('turn', 'turn', 0.8, 0.0026);
  needle('rpm', 'rpm', 0.8);
  needle('boost', 'boost', 0.8, 0.0018);
  needle('oilp', 'oilp', 0.78, 0.0017);
  needle('oilt', 'oilt', 0.78, 0.0017);
  needle('rad', 'rad', 0.78, 0.0018);
  needle('air1', 'air1', 0.75, 0.0015);
  needle('air2', 'air2', 0.75, 0.0015);
  needle('fuel', 'fuel', 0.8, 0.0022);
  needle('flap', 'flap', 0.72, 0.0015);
  needle('oxy', 'oxy', 0.75, 0.0018);
  const [hx, hy, hz, hr] = DIALS.horizon,
    sky = new THREE.Mesh(
      new THREE.CircleGeometry(hr * 0.84, 40),
      new THREE.ShaderMaterial({
        uniforms: { b: { value: 0 }, p: { value: 0 } },
        vertexShader:
          'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 u;uniform float b,p;void main(){vec2 q=mat2(cos(b),sin(b),-sin(b),cos(b))*u;float h=q.y-p;vec3 c=mix(vec3(.028,.024,.02),vec3(.07,.10,.13),step(0.,h));c+=vec3(.75)*smoothstep(.035,.0,abs(h));if((abs(u.y)<.035&&abs(u.x)>.22&&abs(u.x)<.62)||length(u)<.05)c=vec3(.9,.55,.12);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      }),
    );
  sky.position.set(hx, hy, hz - 0.0006);
  sky.rotation.y = Math.PI;
  g.add(sky);
  // open the solid block that stands for the gunsight glass, and put real glass there
  {
    const m = sp.part.cockpit,
      geo = (m.geometry = m.geometry.clone()),
      ix = geo.index.array,
      p = geo.attributes.position,
      T = new THREE.Matrix4(),
      v = V(0, 0, 0),
      keep = [];
    root.updateMatrixWorld(true);
    T.copy(root.matrixWorld).invert().multiply(m.matrixWorld);
    const inside = (i) => {
      v.fromBufferAttribute(p, i).applyMatrix4(T);
      return Math.abs(v.x) < 0.0415 && v.y > 0.5325 && v.y < 0.605 && v.z > 0.9 && v.z < 1.02;
    };
    for (let i = 0; i < ix.length; i += 3)
      if (!(
        inside(ix[i]) &&
        inside(ix[i + 1]) &&
        inside(ix[i + 2]) &&
        Math.min(
          ...[0, 1, 2].map((k) => {
            v.fromBufferAttribute(p, ix[i + k]).applyMatrix4(T);
            return Math.abs(v.x);
          }),
        ) > 0.036
      ))
        keep.push(ix[i], ix[i + 1], ix[i + 2]);
    geo.setIndex(keep);
  }
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.078, 0.092),
    new THREE.MeshStandardMaterial({
      color: 0xbfd8d0,
      transparent: true,
      opacity: 0.09,
      roughness: 0.06,
      metalness: 0.2,
      depthWrite: false,
      side: 2,
    }),
  );
  pane.position.set(0, 0.575, 0.968);
  pane.rotation.x = Math.PI + 0.62;
  pane.renderOrder = 7;
  g.add(pane);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.095, 0.007), black);
    b.position.set(s * 0.0405, 0.575, 0.968);
    b.rotation.x = -0.62;
    g.add(b);
  }
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  {
    const k = c.getContext('2d');
    k.strokeStyle = '#ffb35a';
    k.fillStyle = '#ffd9a0';
    k.shadowColor = '#ff8a20';
    k.shadowBlur = 16;
    k.lineWidth = 7;
    k.beginPath();
    k.arc(256, 256, 168, 0, 7);
    k.stroke();
    k.beginPath();
    k.arc(256, 256, 9, 0, 7);
    k.fill();
    for (const s of [-1, 1]) {
      k.beginPath();
      k.moveTo(256 + s * 200, 256);
      k.lineTo(256 + s * 66, 256);
      k.stroke();
    }
    k.beginPath();
    k.moveTo(256, 456);
    k.lineTo(256, 336);
    k.stroke();
  }
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      fog: false,
      toneMapped: false,
    }),
  );
  ring.renderOrder = 12;
  ring.rotation.y = Math.PI;
  root.add(ring);
  // throttle quadrant on the left wall
  const thr = new THREE.Group(),
    lever = new THREE.Group(),
    T0 = V(0.292, 0.205, 0.875);
  {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.2), black);
    plate.position.set(0.02, -0.02, 0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, 0.125, 12), steel);
    rod.position.y = 0.062;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0205, 24, 16), black);
    knob.scale.set(1.25, 0.85, 0.85);
    knob.position.set(-0.012, 0.13, 0);
    lever.add(rod, knob);
    const m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.085, 8), steel);
    m2.position.set(0.016, 0.042, 0.03);
    const k2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), red);
    k2.position.set(0.016, 0.088, 0.03);
    thr.add(plate, lever, m2, k2);
    thr.position.copy(T0);
    g.add(thr);
  }
  g.traverse((o) => {
    if (o.isMesh && o !== pane && o !== sky) o.receiveShadow = true;
  });
  const knobAt = V(0, 0, 0),
    A = (id, k) => {
      const [, , a, b] = SCALE[id];
      return -((a + (b - a) * clamp(k, 0, 1)) * Math.PI) / 180;
    },
    to = (key, a, dt, r = 5) => {
      N[key].rotation.z = damp(N[key].rotation.z, a, r, dt);
    };
  let hum = 0;
  return {
    g,
    N,
    ring,
    thr,
    lever,
    knobAt,
    throttle: 0,
    update(p, thrK, dt, eye, { fuel = 0.82, on = 1, flap = 0, sight = 1 } = {}) {
      hum += dt;
      const buzz = on * Math.sin(hum * 61) * 0.006,
        spd = p.speed * 2.237,
        alt = Math.max(0, p.alt ?? 0) * 3.28,
        f = p.fwd;
      to('speed', A('speed', spd / 400) + buzz, dt);
      to('alt', -((alt % 10000) / 1000) * 6.2832, dt, 9);
      to('alt2', -(alt / 10000) * 6.2832, dt, 9);
      to('climb', A('climb', 0.5 + (f.y * p.speed * 197) / 8000) + buzz, dt, 3);
      let h = Math.atan2(f.x, -f.z) + Math.PI / 2;
      N.comp.rotation.z = damp(N.comp.rotation.z, -h, 3, dt);
      to('turn', clamp(p.wy * 1.6 + p.bank * 0.3, -1, 1) * -0.9, dt);
      to('rpm', A('rpm', on * (0.2 + thrK * 0.52)) + buzz, dt, 3);
      to('boost', A('boost', on * (0.12 + thrK * 0.72)) + buzz, dt, 4);
      to('oilp', A('oilp', on * 0.58), dt, 1);
      to('oilt', A('oilt', 0.2 + on * 0.38), dt, 0.4);
      to('rad', A('rad', 0.1 + on * (0.3 + thrK * 0.2)), dt, 0.4);
      to('air1', A('air1', 0.72), dt);
      to('air2', A('air2', 0.68), dt);
      to('fuel', A('fuel', fuel), dt, 1);
      to('flap', A('flap', flap), dt, 2);
      to('oxy', A('oxy', 0.7), dt);
      sky.material.uniforms.b.value = p.bank;
      sky.material.uniforms.p.value = clamp(-Math.asin(clamp(f.y, -1, 1)) * 0.95, -0.55, 0.55);
      this.throttle = damp(this.throttle, thrK, 7, dt);
      lever.rotation.x = -0.52 + this.throttle * 1.0;
      g.updateWorldMatrix(false, false);
      knobAt.set(-0.012, 0.13, 0).applyEuler(lever.rotation).add(T0);
      const D = 0.968 - eye.z;
      ring.position.set(eye.x, eye.y, eye.z + D);
      ring.scale.setScalar(D * 0.118);
      ring.material.opacity = damp(ring.material.opacity, sight * (Math.abs(eye.x) < 0.045 ? 0.95 : 0), 6, dt);
    },
  };
}
