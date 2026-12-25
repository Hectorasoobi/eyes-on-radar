// The island at the end of Mission 1: lagoon, jungle hills, a coral airstrip, huts and palms. Built once, moved to where it is needed.
// Local axes: the strip runs along z. You arrive from +z and land towards -z. y = 0 is the sea.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from './game.js';
import { spawn } from '../core/loader.js';
import { floats } from './planes.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SEA } from '../ship/outside.js';
import { furnish, taken, matte } from './airfield.js';
import { archipelago, buildFlock } from './atoll.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  clamp = THREE.MathUtils.clamp,
  smooth = THREE.MathUtils.smoothstep,
  nap = () => new Promise((ok) => setTimeout(ok, 0));
export const H0 = 3.2,
  END = 440,
  HALF = 21,
  STOP = 176; // height of the strip, half its length and width, where we park
let seed = 11;
const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  },
  spread = (a) => (rnd() - 0.5) * 2 * a;
const h2 = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  },
  n2 = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    let a = x - i,
      b = y - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
  },
  fbm = (x, y) =>
    n2(x, y) * 0.5 + n2(x * 2.03, y * 2.03) * 0.26 + n2(x * 4.1, y * 4.1) * 0.14 + n2(x * 8.3, y * 8.3) * 0.1;
export const edge = (x, z) => {
  const a = Math.atan2(z / 1.32, x),
    r = Math.hypot(x, z / 1.32),
    s = Math.abs(Math.sin(a));
  let R =
    430 +
    52 * Math.sin(a * 2 + 0.7) +
    34 * Math.sin(a * 3 + 2.1) +
    22 * Math.sin(a * 5 + 0.4) +
    10 * Math.sin(a * 9 + 1) +
    5 * Math.sin(a * 17 + 0.5);
  R += 540 * Math.max(-Math.cos(a), 0) ** 4; // the mountain in the west
  R += (374 - R) * s ** 14;
  return (R - r) / 100;
};
const HILLS = [
  [-268, -70, 172, 260, 178, 3],
  [-215, -250, 120, 130, 88, 9],
  [298, -170, 150, 190, 104, 17],
  [250, 120, 110, 130, 42, 29],
  [-590, -40, 500, 560, 590, 5, 0.4],
  [-540, 250, 270, 260, 90, 13, 0.6],
  [-760, -230, 260, 270, 90, 19, 0.6],
];
// The last scene plays here: a fallen trunk on the sand beside the strip, between two palms.
export const BENCH = (() => {
  let z = 440;
  while (edge(24, z) > 0.13) z += 0.5;
  return { x: 24, z };
})();
export function height(x, z) {
  const e = edge(x, z);
  if (e <= 0) return Math.max(-16, e * 9);
  let h = H0 * smooth(e, 0, 0.3);
  const ax = Math.abs(x + 12);
  h += smooth(ax, 66, 150) * smooth(e, 0.15, 0.9) * fbm(x * 0.012 + 5, z * 0.012) * 7;
  for (const [cx, cz, rx, rz, H, s, q = 1] of HILLS) {
    const dx = (x - cx) / rx,
      dz = (z - cz) / rz,
      d = dx * dx + dz * dz;
    if (d >= 1) continue;
    const k = H > 500 ? (1 - Math.sqrt(d)) ** 1.15 : (1 - d) ** 1.35, // the mountain is a cone, the hills are domes
      r = 1 - Math.abs(2 * fbm(x * 0.0105 * q + s, z * 0.0105 * q) - 1),
      f = fbm(x * 0.032 * q + s, z * 0.032 * q);
    h += H * k * (0.34 + 0.62 * r * r + 0.22 * f) * smooth(e, 0.05, 1.1) * smooth(ax, 60, 125);
  }
  return h;
}
// The same place on the ground as it is drawn: the grid is coarser than the formula, and nothing may hover above it or sink into it.
let grid = null;
export function ground(x, z) {
  if (!grid) return height(x, z);
  const { near, wide, nx, nz, P } = grid,
    c = Math.min(nx - 1e-3, Math.max(0, x < -420 ? ((x + 1080) / 660) * wide : wide + ((x + 420) / 1013) * near)),
    r = Math.min(nz - 1e-3, Math.max(0, ((z + 600) / 1200) * nz)),
    i = Math.floor(c),
    j = Math.floor(r),
    u = c - i,
    v = r - j,
    y = (a, b) => P.getY((j + b) * (nx + 1) + i + a);
  return u + v <= 1
    ? y(0, 0) + u * (y(1, 0) - y(0, 0)) + v * (y(0, 1) - y(0, 0))
    : y(1, 1) + (1 - u) * (y(0, 1) - y(1, 1)) + (1 - v) * (y(1, 0) - y(1, 1));
}
const group = new THREE.Group(),
  spin = [];
group.visible = false;
export const isle = (G.isle = {
  group,
  ready: false,
  on: false,
  time: { value: 0 },
  sign: V(0, 0, 0),
  // Put the island into the sea so that the strip lies ahead of a plane at p flying along yaw.
  place(p, yaw, dist) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      d = dist + END;
    group.position.set(p.x - s * d, SEA, p.z - c * d);
    group.rotation.y = yaw;
    group.updateMatrixWorld(true);
    const u = G.ship.sea.u;
    u.isle.value.set(group.position.x, group.position.z, c, s);
    u.isleOn.value = 1;
    group.visible = true;
    isle.on = true;
  },
  toLocal: (p, o = V(0, 0, 0)) => group.worldToLocal(o.copy(p)),
  toWorld: (x, y, z) => group.localToWorld(V(x, y, z)),
  hide() {
    group.visible = false;
    isle.on = false;
    G.ship.sea.u.isleOn.value = 0;
  },
  tick(dt) {
    if (!isle.on) return;
    isle.time.value += dt;
    for (const f of spin) f(dt, isle.time.value);
  },
});

export async function buildIsle() {
  const hi = G.quality === 'high',
    base = import.meta.env.BASE_URL,
    L = new THREE.TextureLoader(),
    tex = (n, srgb = true) => {
      const t = L.load(`${base}textures/${n}`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
  G.ship.world.add(group);
  const put = [],
    bx = [],
    add = (o) => {
      group.add(o);
      return o;
    };
  // ---- drawn ground: tyre marks, paint, paths, soft shadows under trees and huts ----
  const K = hi ? 1 : 0.5,
    W = 1536 * K,
    H = 4096 * K,
    X0 = -115,
    X1 = 75,
    Z0 = -470,
    Z1 = 470,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d'),
    px = (x) => ((x - X0) / (X1 - X0)) * W,
    pz = (z) => ((z - Z0) / (Z1 - Z0)) * H,
    sx = W / (X1 - X0),
    sz = H / (Z1 - Z0);
  g.fillStyle = '#ff0080';
  g.fillRect(0, 0, W, H); // red: light, green: paint, blue: bare earth (half = by itself)
  const mark = (fn, comp = 'source-over') => {
      g.globalCompositeOperation = comp;
      fn();
      g.globalCompositeOperation = 'source-over';
    },
    dark = (x, z, rx, rz, a, rot = 0) => {
      g.save();
      g.globalCompositeOperation = 'multiply';
      g.translate(px(x), pz(z));
      g.scale(sx, sz);
      g.rotate(rot);
      g.scale(rx, rz);
      const k = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      k.addColorStop(0, `rgba(0,255,255,${a})`);
      k.addColorStop(0.55, `rgba(0,255,255,${a * 0.6})`);
      k.addColorStop(1, 'rgba(0,255,255,0)');
      g.fillStyle = k;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
  const bare = (x, z, rx, rz, a) => {
    g.save();
    g.globalCompositeOperation = 'lighten';
    g.translate(px(x), pz(z));
    g.scale(sx * rx, sz * rz);
    const k = g.createRadialGradient(0, 0, 0.3, 0, 0, 1);
    k.addColorStop(0, `rgba(0,0,255,${a})`);
    k.addColorStop(1, 'rgba(0,0,255,0)');
    g.fillStyle = k;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  mark(() => {
    g.strokeStyle = 'rgba(0,255,255,.16)';
    for (let i = 0; i < 150; i++) {
      const x = spread(5) + (rnd() < 0.5 ? -1.6 : 1.6),
        z = 60 + rnd() * 370;
      g.lineWidth = Math.max(1, 0.34 * sx);
      g.beginPath();
      g.moveTo(px(x), pz(z));
      g.lineTo(px(x + spread(0.8)), pz(z - 20 - rnd() * 90));
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(0,255,255,${0.05 + rnd() * 0.1})`;
      g.fillRect(px(spread(18)), pz(spread(430)), (1 + rnd() * 6) * sx, (8 + rnd() * 40) * sz);
    }
  }, 'multiply');
  for (let i = 0; i < 24; i++) dark(-20 - rnd() * 30, 100 + rnd() * 150, 0.4 + rnd() * 1.4, 0.4 + rnd() * 1.2, 0.5);
  mark(() => {
    g.fillStyle = 'rgba(0,255,0,.82)';
    const R = (x, z, w, d) => g.fillRect(px(x - w / 2), pz(z - d / 2), w * sx, d * sz);
    for (let z = -400; z < 385; z += 30) R(0, z, 0.9, 14);
    for (const e of [-1, 1]) for (let i = 0; i < 8; i++) R((i - 3.5) * 4.4, e * (END - 12), 2.2, 16);
    for (let i = 0; i < 70; i++) for (const s of [-1, 1]) R(s * 19.6, -430 + i * 12.5, 0.45, 5);
    for (const [t, z, r] of [
      ['09', 398, 0],
      ['27', -398, Math.PI],
    ]) {
      g.save();
      g.translate(px(0), pz(z));
      g.scale(sx, sz);
      g.rotate(r);
      g.font = 'bold 15px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, 0, 0);
      g.restore();
    }
  }, 'lighten');
  mark(() => {
    for (let i = 0; i < 2600 * K; i++) {
      g.fillStyle = `rgba(255,0,255,${rnd() * 0.6})`;
      g.fillRect(px(spread(21)), rnd() * H, 1 + rnd() * 5 * K, 2 + rnd() * 26 * K);
    }
  }, 'multiply');
  // ---- places for people's things ----
  let soil = null;
  const isBare = (x, z, lim = 0.58) => {
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return false;
    if (!soil) {
      const c = document.createElement('canvas');
      c.width = 190;
      c.height = 940;
      const q = c.getContext('2d', { willReadFrequently: true });
      q.drawImage(cv, 0, 0, 190, 940);
      soil = q.getImageData(0, 0, 190, 940).data;
    }
    return soil[(Math.min(939, Math.floor(z - Z0)) * 190 + Math.min(189, Math.floor(x - X0))) * 4 + 2] / 255 > lim;
  }; // trodden ground, read back from the drawing
  const clear = (x, z) =>
    taken(x, z) || (x > 60 && x < 236 && Math.abs(z) < 345 && height(x, z) < 12); /* the plantation has its own trees */
  const sh = (x, z, r, a = 0.55) => dark(x - 0.9 * r * 0.55, z + 0.3 * r, r * 1.25, r, a); // soft shadow, away from the sun
  // ---- ground ----
  // the grid is close round the airfield and wide on the mountain
  const near = hi ? 136 : 88,
    wide = hi ? 52 : 30,
    nx = near + wide,
    nz = hi ? 158 : 102,
    geo = new THREE.PlaneGeometry(1, 1, nx, nz).rotateX(-Math.PI / 2);
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const c = i % (nx + 1);
    P.setX(i, c < wide ? -1080 + (c / wide) * 660 : -420 + ((c - wide) / near) * 1013);
    P.setZ(i, -600 + (Math.floor(i / (nx + 1)) / nz) * 1200);
    P.setY(i, height(P.getX(i), P.getZ(i)));
    if (i % 4000 === 3999) await nap();
  }
  grid = { near, wide, nx, nz, P };
  geo.computeVertexNormals();
  const shade = new THREE.CanvasTexture(cv);
  shade.flipY = false;
  shade.anisotropy = 16;
  const gm = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.5 }),
    gu = {
      tS: { value: tex('terrain/sand_diff.jpg') },
      tG: { value: tex('terrain/grass_diff.jpg') },
      tC: { value: tex('terrain/cliff_diff.jpg') },
      tK: { value: tex('terrain/concrete_diff.jpg') },
      tM: { value: shade },
    };
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, gu);
    s.uniforms.uT = isle.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vQ;varying vec3 vQn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;vQn=normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vQ;varying vec3 vQn;uniform float uT;uniform sampler2D tS,tG,tC,tK,tM;float iH(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float iN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(iH(i),iH(i+vec2(1,0)),f.x),mix(iH(i+vec2(0,1)),iH(i+vec2(1,1)),f.x),f.y);}`,
      )
      .replace(
        '#include <map_fragment>',
        `float wetK=0.;{vec2 p=vQ.xz;float h=vQ.y,up=normalize(vQn).y,n=iN(p*.045)*.6+iN(p*.19)*.4,fi=iN(p*1.7);
vec3 sand=(texture2D(tS,p*.21).rgb*.6+texture2D(tS,p*.031).rgb*.4);sand=mix(vec3(dot(sand,vec3(.33))),sand,.55)*vec3(1.75,1.62,1.36);
vec3 gr=texture2D(tG,p*.13).rgb*.6+texture2D(tG,p*.021).rgb*.5;float tall=smoothstep(.42,.68,iN(p*.021+7.)*.65+iN(p*.083)*.35);gr=mix(mix(gr*vec3(.80,1.02,.46),gr*vec3(.47,.74,.27),tall),gr*vec3(.26,.40,.15),smoothstep(4.,22.,h+n*14.-5.))*(.65+.7*n);
vec3 rk=texture2D(tC,vec2((p.x+p.y)*.028,h*.04)).rgb;rk=mix(rk,vec3(dot(rk,vec3(.3,.59,.11))),.62)*vec3(1.02,.98,.88);float beach=smoothstep(3.32,2.35,h+(n-.5)*1.5);vec3 c=mix(gr,sand,beach);c=mix(c,rk,smoothstep(.70,.52,up+(n-.5)*.2)*smoothstep(12.,26.,h));
// under the trees of the hills nobody sees the bare ground: ferns and shadow, with some rock left open
float fo=smoothstep(6.,14.,h);if(fo>0.){float v=iN(p*.06+3.)*.45+iN(vec2(p.y*.21,h*.16))*.33+iN(vec2(p.y,h)*.8)*.22,op=.12*smoothstep(-460.,-400.,p.x);c=mix(c,vec3(.036,.062,.018)*(.45+1.25*v),fo*smoothstep(.26+op,.46+op,v));}
c*=mix(.5,1.,smoothstep(.1,.75,h));
// the last of every wave runs up the sand: a wet film with a torn line of foam in front
if(h<.5){float ru=.045+.12*pow(.5+.5*sin(uT*.62+iN(p*.035)*11.),1.6)+.05*iN(p*.16+uT*.03),ed=h+(iN(p*.9+uT*.08)-.5)*.05+(iN(p*3.1)-.5)*.02,film=smoothstep(ru+.012,ru-.012,ed),la=smoothstep(.40,.60,iN(p*2.1+vec2(0.,uT*.05))*.55+iN(p*6.3)*.45);wetK=max(smoothstep(.27,.08,h),film);c=mix(c,c*.62,smoothstep(.27,.10,h));c=mix(c,vec3(.74,.80,.80),film*smoothstep(ru-.12,ru-.004,ed)*(.30+.62*la));}
vec4 m=vec4(1.,0.,.5,1.);vec2 q=vec2((p.x+115.)/190.,(p.y+470.)/940.);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)m=texture2D(tM,q);
float st=smoothstep(22.4+n*2.2,20.4+n*2.2,abs(p.x))*smoothstep(443.+n*3.,439.+n*3.,abs(p.y));vec3 coral=(texture2D(tK,p*.12).rgb*.5+texture2D(tK,p*.019).rgb*.5);coral=mix(vec3(dot(coral,vec3(.33))),coral,.4)*vec3(2.05,1.86,1.5)*(.82+.3*fi*n);float br=smoothstep(.55,.85,m.b);c=mix(c,coral*vec3(.86,.78,.66),br);c=mix(c,coral,st);c=mix(c,vec3(.80,.79,.74),m.g*(.55+.45*fi));c*=m.r;diffuseColor.rgb=c;}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*(1.-.7*wetK);');
  };
  const land = add(new THREE.Mesh(geo, gm));
  land.receiveShadow = true;
  add(archipelago(fbm, hi));
  await nap();
  // ---- palms: a curved trunk and a crown of cut-out fronds ----
  const leafTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 512;
    const k = c.getContext('2d');
    k.clearRect(0, 0, 128, 512);
    for (let i = 0; i < 74; i++) {
      const t = i / 73,
        y = 500 - t * 490,
        l = (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.72)) * 62 * (1 - 0.55 * t ** 4);
      for (const s of [-1, 1]) {
        const a = 0.62 + t * 0.5 + (h2(i, s + 2) - 0.5) * 0.25,
          G2 = 70 + h2(i, s) * 60;
        k.strokeStyle = `rgb(${(G2 * 0.62) | 0},${G2 | 0},${(G2 * 0.3) | 0})`;
        k.lineWidth = 5.4 * (1 - t * 0.35);
        k.lineCap = 'round';
        k.beginPath();
        k.moveTo(64, y);
        k.quadraticCurveTo(64 + s * l * 0.6, y - l * a * 0.55, 64 + s * l, y - l * a * 0.35 + 5);
        k.stroke();
      }
    }
    k.strokeStyle = '#a9a45a';
    k.lineWidth = 5;
    k.beginPath();
    k.moveTo(64, 512);
    k.lineTo(64, 12);
    k.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();
  const palm = (Ht, bend, n) => {
    const top = V(bend, Ht, 0),
      at = (t) => V(bend * t * t, Ht * t, 0),
      tr = [];
    for (let i = 0; i < 5; i++) {
      const a = at(i / 5),
        b = at((i + 1) / 5),
        r0 = 0.24 * (1 - i * 0.12) + (i ? 0 : 0.14),
        r1 = 0.24 * (1 - (i + 1) * 0.12),
        m = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b) * 1.02, 7, 1, true);
      m.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
      m.translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
      tr.push(m);
    }
    const lv = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.4,
        lift = 0.95 - (i / n) * 1.55,
        len = 3.7 + rnd() * 1.0,
        g2 = new THREE.PlaneGeometry(1.75, len, 2, 5);
      g2.rotateX(-Math.PI / 2);
      g2.translate(0, 0, -len / 2);
      const p = g2.attributes.position,
        nn = g2.attributes.normal;
      for (let j = 0; j < p.count; j++) {
        const t = -p.getZ(j) / len,
          w = p.getX(j),
          y = Math.sin(t * 1.5) * lift * len * 0.42 - t * t * len * (0.46 + (i / n) * 0.3);
        p.setXYZ(
          j,
          w * (0.6 + 0.5 * Math.sin(t * 2.6)),
          y - Math.abs(w) * 0.32,
          -t * len * (1 - 0.16 * t) * Math.cos(lift * 0.45),
        );
        nn.setXYZ(j, w * 0.5, 1, -0.25);
      }
      g2.rotateY(a);
      g2.translate(top.x, top.y - 0.05, 0);
      lv.push(g2);
    }
    return [mergeGeometries(tr), mergeGeometries(lv)];
  };
  // the trunk of a palm: a scar all round for every leaf it has lost, fibres and cracks between them
  const barkTex = (() => {
    const c = document.createElement('canvas'),
      W = (c.width = 256),
      H = (c.height = 512),
      k = c.getContext('2d');
    let s = 11;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647,
      line = (x, y, dx, dy, w, col) => {
        k.strokeStyle = col;
        k.lineWidth = w;
        k.beginPath();
        k.moveTo(x, y);
        k.lineTo(x + dx, y + dy);
        k.stroke();
      };
    k.lineCap = 'round';
    k.fillStyle = '#cfc7ba';
    k.fillRect(0, 0, W, H);
    for (let i = 0; i < 3600; i++)
      line(
        r() * W,
        r() * H - 20,
        (r() - 0.5) * 5,
        12 + r() * 52,
        0.5 + r() * 1.5,
        r() < 0.55 ? `rgba(66,52,38,${0.06 + 0.16 * r()})` : `rgba(255,250,238,${0.06 + 0.15 * r()})`,
      );
    for (let i = 0; i < 90; i++)
      line(r() * W, r() * H, (r() - 0.5) * 6, 10 + r() * 46, 0.8 + r() * 1.8, `rgba(34,25,18,${0.25 + 0.35 * r()})`);
    for (let i = 0; i < 13; i++) {
      const y0 = ((i + 0.5) * H) / 13 + (r() - 0.5) * 11,
        a = r() * 6.283,
        n = 1 + (i % 2);
      const on = (x) => {
        const f = (x / W) * 6.283;
        return y0 + 4.5 * Math.sin(n * f + a) + 1.1 * Math.sin(5 * f + 2 * a) + 0.8 * Math.sin(17 * f + a);
      };
      for (const [d, w, col, o] of [
        [-5, 7, '255,250,240', 0.2],
        [5, 9, '52,39,28', 0.2],
        [0, 2.6, '30,22,15', 0.62],
        [1.5, 1.2, '20,14,9', 0.5],
      ])
        for (let x = -5; x < W + 5; x += 5)
          line(x, on(x) + d, 5, on(x + 5) - on(x), w * (0.55 + 0.9 * r()), `rgba(${col},${o * (0.45 + 0.8 * r())})`);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  })();
  const bark = new THREE.MeshStandardMaterial({
      color: 0xa08d72,
      map: barkTex,
      ...(hi && { bumpMap: barkTex, bumpScale: 3 }),
      roughness: 0.95,
      envMapIntensity: 0.6,
    }),
    leaf = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.42,
      side: 2,
      roughness: 0.88,
      envMapIntensity: 0.5,
    });
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uT = isle.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float q=instanceMatrix[3].x*.13+instanceMatrix[3].z*.09,r=length(transformed.xz);transformed.y+=sin(uT*1.7+q+r*1.3)*.055*r;transformed.x+=sin(uT*.9+q)*.09*step(.5,r);}\n#endif',
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal=normalize(vNormal);nonPerturbedNormal=normal;\n#endif',
    );
  };
  const D = new THREE.Object3D(),
    col = new THREE.Color(),
    many = (gs, ms, list, tint) =>
      gs.map((q, i) => {
        const m = new THREE.InstancedMesh(q, ms[i], list.length);
        list.forEach((p, j) => {
          D.position.set(p[0], p[1], p[2]);
          D.rotation.set(p[5] ?? 0, p[3], p[6] ?? 0);
          D.scale.setScalar(p[4]);
          if (p[7]) D.scale.y *= p[7];
          D.updateMatrix();
          m.setMatrixAt(j, D.matrix);
          if (tint) m.setColorAt(j, tint(col, j, i));
        });
        m.castShadow = true;
        m.receiveShadow = i === 0;
        m.frustumCulled = false;
        return add(m);
      });
  const kinds = [palm(8.2, 1.2, 11), palm(6.6, 2.7, 10), palm(10.4, 0.5, 12)],
    groves = [[], [], []],
    want = hi ? 1050 : 420;
  for (let i = 0, k = 0; k < want && i < want * 40; i++) {
    const x = -430 + rnd() * 960,
      z = -500 + rnd() * 1000,
      e = edge(x, z);
    if (e < 0.16 || e > 2.6 || clear(x, z)) continue;
    if (n2(x * 0.021 + 3, z * 0.021) < 0.34 + e * 0.13) continue;
    const y = ground(x, z);
    if (y > 13) continue;
    groves[k % 3].push([x, y - 0.15, z, rnd() * 6.28, 0.8 + rnd() * 0.45]);
    if (x > X0 && x < X1) sh(x, z, 3.1, 0.5);
    k++;
  }
  groves.forEach((l, i) =>
    many(kinds[i], [bark, leaf], l, (c, j, t) =>
      c.setHSL(t ? 0.24 : 0.09, t ? 0.08 : 0.1, 0.8 + (h2(j, i) - 0.5) * 0.36),
    ),
  );
  await nap();
  {
    const { x, z } = BENCH,
      on = (dx, dz, sink) => ground(x + dx, z + dz) - sink,
      log = new THREE.CylinderGeometry(0.2, 0.25, 3.6, 26, 60);
    {
      // it has been lying here for years: not quite round, a lip at every scar, a little bent
      const p = log.attributes.position,
        u = log.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)],
          a = Math.atan2(pz, px),
          k =
            1 +
            0.035 * Math.sin(2 * a + 1.1 * py) +
            0.02 * Math.sin(5 * a - 2.3 * py + 1) +
            0.022 * Math.sin(py * 45.4) +
            0.016 * Math.sin(3 * a + 9 * py);
        p.setXYZ(i, px * k + 0.012 * Math.sin(py * 2.1), py, pz * k + 0.05 * Math.sin(py * 1.25));
        u.setXY(i, u.getX(i) * 2, u.getY(i) * 2);
      }
      log.computeVertexNormals();
    }
    log.rotateZ(Math.PI / 2 - 0.02);
    log.translate(-0.3, 0.2, -0.1);
    many([log], [bark], [[x, on(0, 0, 0), z, 0, 1]], (c) => c.setHSL(0.6, 0.06, 0.84));
    for (const [k, dx, dz, turn, size] of [
      [1, 9.5, 7.5, -1.9, 1.05],
      [0, 13.5, 4, 0.6, 0.98],
      [1, -9, -7, 2.6, 0.95],
    ])
      many(kinds[k], [bark, leaf], [[x + dx, on(dx, dz, 0.15), z + dz, turn, size]], (c, j, t) =>
        c.setHSL(t ? 0.24 : 0.09, 0.09, 0.8),
      );
  }
  // ---- jungle on the hills ----
  let blob = new THREE.IcosahedronGeometry(1, 1);
  blob.deleteAttribute('uv');
  blob.deleteAttribute('normal');
  blob = mergeVertices(blob, 1e-3);
  {
    const p = blob.attributes.position,
      c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i)),
        k = 0.78 + 0.42 * fbm(v.x * 2.3 + 9, v.z * 2.3 + v.y * 3.1),
        l = 0.48 + 0.52 * smooth(v.y, -0.6, 0.8);
      p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k);
      c.set([l, l, l], i * 3);
    }
    blob.computeVertexNormals();
    blob.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.4 }),
    bush = [];
  green.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp=(instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLp;float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float bumpH=0.;{float D=length(vViewPosition),a=n3(vLp*.95),b=n3(vLp*2.6),lf=a*.5+b*.5;${hi ? 'lf=mix(lf,a*.35+b*.3+n3(vLp*7.3)*.35,smoothstep(170.,40.,D));' : ''}float lu=n3(vLp*.31);float nv=abs(dot(normalize(vNormal),normalize(vViewPosition)));if(nv<.74*mix(lf,lu,.4)-.03)discard;diffuseColor.rgb*=(.16+1.75*lf*lf)*(.36+1.24*lu);bumpH=lu*4.2+a*1.1;}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{vec3 bx=dFdx(-vViewPosition),by=dFdy(-vViewPosition),r1=cross(by,normal),r2=cross(normal,bx);float dt=dot(bx,r1)*faceDirection;normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(bumpH)*r1+dFdy(bumpH)*r2));}`,
      );
  };
  for (let i = 0, k = 0, n = hi ? 3300 : 1050; k < n && i < n * 30; i++) {
    const x = -430 + rnd() * 960,
      z = -480 + rnd() * 960,
      e = edge(x, z);
    if (e < 0.35 || clear(x, z)) continue;
    const y = ground(x, z),
      hill = smooth(y, 5, 16);
    if (rnd() > 0.12 + hill * 0.9) continue;
    const s = hill > 0.5 ? 6 + rnd() * rnd() * 9 : 1.6 + rnd() * 2.4;
    bush.push([x, y + s * 0.2, z, rnd() * 6.28, s, spread(0.25), spread(0.25)]);
    if (x > X0 && x < X1) sh(x, z, s * 1.05, 0.5);
    k++;
  }
  // the forest on the mountain is seen from far away: fewer and bigger trees
  {
    let q = 77;
    const next = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0, k = 0, n = hi ? 2500 : 700; k < n && i < n * 20; i++) {
      const x = -1000 + next() * 590,
        z = -560 + next() * 1120;
      if (edge(x, z) < 0.22) continue;
      const s = (hi ? 11 : 17) + next() * next() * 14;
      bush.push([x, ground(x, z) + s * 0.16, z, next() * 6.28, s, (next() - 0.5) * 0.5, (next() - 0.5) * 0.5]);
      k++;
    }
  }
  const shadeOf = (c, j) => c.setRGB(0.085 + h2(j, 1) * 0.12, 0.17 + h2(j, 2) * 0.13, 0.03 + h2(j, 3) * 0.035);
  // Around the place where the player stands every bush also gets leaves: small cut-out sprays set all over the blob, which stays inside as a dark core.
  const spray = (() => {
    const S = 512,
      c = document.createElement('canvas');
    c.width = c.height = S;
    const k = c.getContext('2d');
    const leafAt = (x, y, a, l, v) => {
      const w = l * (0.27 + rnd() * 0.1),
        h = rnd() * 0.16;
      k.save();
      k.translate(x, y);
      k.rotate(a);
      k.fillStyle = `rgb(${(v * (0.84 + h)) | 0},${v | 0},${(v * 0.58) | 0})`;
      k.beginPath();
      k.moveTo(0, 0);
      k.quadraticCurveTo(l * 0.36, -w, l, 0);
      k.quadraticCurveTo(l * 0.36, w, 0, 0);
      k.fill();
      k.fillStyle = 'rgba(0,20,0,.24)';
      k.beginPath();
      k.moveTo(0, 0);
      k.quadraticCurveTo(l * 0.36, w, l, 0);
      k.fill();
      k.strokeStyle = 'rgba(225,235,170,.3)';
      k.lineWidth = 1.4;
      k.beginPath();
      k.moveTo(0, 0);
      k.lineTo(l * 0.92, 0);
      k.stroke();
      k.restore();
    };
    for (let q = 0; q < 17; q++) {
      let a = q * 2.4 + rnd() * 0.8,
        x = S / 2 + spread(46),
        y = S / 2 + spread(46);
      const n = 9 + Math.floor(rnd() * 5),
        turn = spread(0.16),
        v0 = 62 + (q / 17) * 105 + rnd() * 30;
      for (let i = 0; i < n; i++) {
        const t = i / n,
          l = (54 - 20 * t) * (0.8 + rnd() * 0.4),
          st = 17;
        k.strokeStyle = 'rgba(70,60,30,.9)';
        k.lineWidth = 3 * (1 - t) + 1;
        k.beginPath();
        k.moveTo(x, y);
        x += Math.cos(a) * st;
        y += Math.sin(a) * st;
        k.lineTo(x, y);
        k.stroke();
        a += turn;
        for (const e of [-1, 1]) leafAt(x, y, a + e * (0.75 + rnd() * 0.5), l, v0 + rnd() * 45);
      }
      leafAt(x, y, a, 40, v0 + 50);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const coat = (rep, every) => {
    const p = blob.attributes.position,
      out = [],
      n = V(0, 0, 0),
      q = new THREE.Quaternion(),
      q2 = new THREE.Quaternion();
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i);
      if (n.y < -0.42 || i % every) continue;
      const c = n.clone().multiplyScalar(0.93 + rnd() * 0.12),
        s = 0.86 + rnd() * 0.3,
        g3 = new THREE.PlaneGeometry(s, s),
        l = 0.42 + 0.58 * smooth(n.y, -0.45, 0.6),
        u = g3.attributes.uv;
      n.set(c.x, c.y * 1.6 + 0.35, c.z).normalize();
      q.setFromUnitVectors(V(0, 0, 1), n).multiply(
        q2.setFromEuler(new THREE.Euler(spread(0.95), spread(0.95), rnd() * 6.283)),
      );
      g3.applyQuaternion(q);
      g3.translate(c.x, c.y, c.z);
      for (let j = 0; j < 4; j++) {
        u.setXY(j, u.getX(j) * rep, u.getY(j) * rep);
        g3.attributes.normal.setXYZ(j, n.x, n.y, n.z);
      }
      g3.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(l), 3));
      out.push(g3);
    }
    return mergeGeometries(out);
  };
  const leaves = new THREE.MeshStandardMaterial({
    map: spray,
    alphaTest: 0.5,
    side: 2,
    vertexColors: true,
    roughness: 0.75,
    envMapIntensity: 0.45,
  });
  leaves.onBeforeCompile = (s) => {
    s.uniforms.uT = isle.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float q=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17+position.x*2.+position.z*3.;transformed+=vec3(sin(uT*1.3+q),sin(uT*2.1+q*1.7)*.6,cos(uT*1.1+q))*.014;}\n#endif',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n{vec3 gn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(abs(dot(gn,normalize(vViewPosition)))<.2)discard;vec2 e=vMapUv*512.,dx=dFdx(e),dy=dFdy(e);diffuseColor.a*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.3;diffuseColor.rgb*=1.25;}',
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal=normalize(vNormal);nonPerturbedNormal=normal;\n#endif',
      );
  };
  {
    const R = hi ? 300 : 165,
      hue = new Map(bush.map((b, j) => [b, j])),
      nearBy = bush.filter((b) => Math.hypot(b[0] + 10, b[2] - 165) < R + (b[4] > 5 ? 60 : 0)),
      core = new Set(nearBy);
    many([blob], [green], bush, (c, j) => shadeOf(c, j).multiplyScalar(core.has(bush[j]) ? 0.95 : 1.3));
    for (const [rep, l] of [
      [1, nearBy.filter((b) => b[4] <= 4.5)],
      [2, nearBy.filter((b) => b[4] > 4.5)],
    ])
      if (l.length)
        many([coat(rep, 1)], [leaves], l, (c, j) => shadeOf(c, hue.get(l[j])).multiplyScalar(2.0))[0].castShadow =
          false;
    isle.leafy = nearBy.length;
  }
  await nap();
  // ---- huts, tower, windsock, drums, tents ----
  const M = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, envMapIntensity: 0.7, ...o }),
    wood = M(0xb59a74, { map: tex('ship/planks_c.webp'), normalMap: tex('ship/planks_n.webp', false) }),
    tin = M(0x7d8782, { roughness: 0.48, metalness: 0.55, side: 2 }),
    olive = M(0x5d6247, { side: 2 }),
    ink = M(0x1c1f1e, { roughness: 0.5 }),
    white = M(0xe6e2d4),
    red = M(0xb5382a),
    sack = M(0x9b8a66, { roughness: 1 }),
    sheet = (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 1024;
      const k = c.getContext('2d');
      k.fillStyle = '#b9c1bb';
      k.fillRect(0, 0, 256, 1024);
      for (let i = 0; i < 90; i++) {
        const y = (i * 1024) / 90,
          q = k.createLinearGradient(0, y, 0, y + 1024 / 90);
        q.addColorStop(0, 'rgba(20,26,26,.6)');
        q.addColorStop(0.45, 'rgba(255,255,250,.34)');
        q.addColorStop(1, 'rgba(20,26,26,.6)');
        k.fillStyle = q;
        k.fillRect(0, y, 256, 1024 / 90 + 1);
      }
      for (let i = 1; i < 6; i++) {
        k.fillStyle = 'rgba(30,30,26,.55)';
        k.fillRect(0, (i * 1024) / 6 - 2, 256, 4);
      }
      for (let i = 0; i < 90; i++) {
        const e = rnd() < 0.5 ? 0 : 256,
          l = 20 + rnd() * 90;
        const q = k.createLinearGradient(e, 0, e ? 256 - l : l, 0);
        q.addColorStop(0, `rgba(112,62,30,${0.25 + rnd() * 0.45})`);
        q.addColorStop(1, 'rgba(112,62,30,0)');
        k.fillStyle = q;
        k.fillRect(e ? 256 - l : 0, rnd() * 1024, l, 3 + rnd() * 16);
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      return t;
    })(),
    roof = M(0xaab0a4, { map: sheet, roughness: 0.62, metalness: 0.25, side: 2 }),
    boards = (() => {
      const t = tex('ship/planks_c.webp');
      t.repeat.set(1.6, 1.6);
      return M(0xf4f6da, { map: t, side: 2, envMapIntensity: 1.1 });
    })(),
    parts = new Map(),
    stick = (m, geom, x, y, z, ry = 0, rx = 0, rz = 0) => {
      if (geom.index) geom = geom.toNonIndexed();
      geom.applyMatrix4(
        new THREE.Matrix4().compose(
          V(x, y, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
          V(1, 1, 1),
        ),
      );
      if (!parts.has(m)) parts.set(m, []);
      parts.get(m).push(geom);
    },
    box = (w, h, d) => new THREE.BoxGeometry(w, h, d),
    inHut =
      (hx, hz, ry) =>
      (m, geom, x, y, z, r = 0, rx = 0, rz = 0) => {
        const c = Math.cos(ry),
          s = Math.sin(ry);
        stick(m, geom, hx + x * c + z * s, H0 + y, hz - x * s + z * c, ry + r, rx, rz);
      };
  const board = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = Math.round((1024 * h) / w);
    const k = c.getContext('2d');
    k.fillStyle = '#d9cfb4';
    k.fillRect(0, 0, 1024, c.height);
    for (let i = 0; i < 90; i++) {
      k.fillStyle = `rgba(70,50,25,${rnd() * 0.12})`;
      k.fillRect(0, rnd() * c.height, 1024, 1 + rnd() * 5);
    }
    k.fillStyle = '#23221e';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    draw(k, c.height);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, envMapIntensity: 0.5 }),
    );
  };
  await furnish({
    hi,
    add,
    stick,
    box,
    inHut,
    M,
    wood,
    tin,
    olive,
    ink,
    white,
    red,
    roof,
    boards,
    dark,
    bare,
    sh,
    many,
    palms: { kinds, bark, leaf },
    board,
    spin,
    nap,
    height: ground,
    edge,
    rnd,
    spread,
    h2,
    n2,
    H0,
    isle,
    isBare,
  });
  for (const [m, l] of parts) {
    const o = new THREE.Mesh(mergeGeometries(l), m);
    o.castShadow = o.receiveShadow = true;
    add(o);
  }
  if (parts.has(wood)) wood.map.repeat.set(0.5, 0.5);
  // windsock
  {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 128;
    const k = c.getContext('2d');
    for (let i = 0; i < 6; i++) {
      k.fillStyle = i % 2 ? '#f2ede0' : '#c5401f';
      k.fillRect(0, i * 22, 8, 22);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.CylinderGeometry(0.22, 0.5, 3.2, 14, 6, true);
    s.rotateX(-Math.PI / 2);
    s.translate(0, 0, -1.6);
    const m = new THREE.Mesh(s, new THREE.MeshStandardMaterial({ map: t, side: 2, roughness: 0.9 })),
      p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 7.4, 8), white),
      G3 = new THREE.Group();
    p.position.y = 3.7;
    G3.add(m, p);
    m.position.y = 7.2;
    m.castShadow = p.castShadow = true;
    G3.position.set(-27, H0, 268);
    add(G3);
    spin.push((dt, t) => {
      m.rotation.set(-0.12 + Math.sin(t * 1.9) * 0.07, 0.35 + Math.sin(t * 0.7) * 0.16 + Math.sin(t * 2.7) * 0.05, 0);
    });
  }
  // boulders, driftwood, undergrowth
  const plants = async (id, list) => {
      const m = await spawn('isl/' + id);
      m.root.updateMatrixWorld(true);
      m.root.traverse((o) => {
        if (!o.isMesh) return;
        const q = floats(o.geometry).applyMatrix4(o.matrixWorld),
          mt = o.material.clone();
        mt.envMapIntensity = 0.5;
        many([q], [mt], list);
      });
    },
    edgeSpots = (n, lo, hi2, s0, s1) => {
      const o = [];
      for (let i = 0; o.length < n && i < n * 90; i++) {
        const x = -420 + rnd() * 900,
          z = -490 + rnd() * 985,
          e = edge(x, z);
        if (Math.hypot(x - BENCH.x, z - BENCH.z) < 42 || e < lo || e > hi2 || (Math.abs(x) < 25 && Math.abs(z) < 450))
          continue;
        o.push([x, ground(x, z) - 0.1, z, rnd() * 6.28, s0 + rnd() * (s1 - s0)]);
      }
      return o;
    };
  await Promise.all([
    plants('boulder-cluster', edgeSpots(hi ? 46 : 20, -0.06, 0.12, 1.2, 4)),
    plants('driftwood-log', edgeSpots(hi ? 24 : 8, 0.03, 0.12, 0.8, 1.6)),
  ]);
  {
    const [, f] = palm(0.02, 0, 9);
    const l = [];
    for (let i = 0; i < (hi ? 520 : 150); i++) {
      const x = -420 + rnd() * 920,
        z = -480 + rnd() * 960,
        e = edge(x, z);
      if (e < 0.2 || clear(x, z) || n2(x * 0.03, z * 0.03 + 7) < 0.45) continue;
      const y = ground(x, z);
      if (y < 30) l.push([x, y - 0.05, z, rnd() * 6.28, 0.3 + rnd() * 0.4]);
    }
    many([f], [leaf], l, (c, j) => c.setHSL(0.25, 0.12, 0.72 + h2(j, 5) * 0.3));
  }
  for (const m of [leaf, leaves, green]) matte(m);
  shade.needsUpdate = true;
  await buildFlock();
  isle.ready = true;
  group.traverse((o) => {
    if (o.isMesh) o.userData.isle = true;
  });
  return isle;
}
