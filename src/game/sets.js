// The small radio on the books in the cabin, and the television in the mess deck with the news of the day.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './game.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { crewMaterial, crewUniforms, lightAt } from '../ship/crew.js';
import { blocks } from '../ship/nav.js';
import { LINES } from '../story/lines.js';

const v = new THREE.Vector3(),
  clamp = THREE.MathUtils.clamp,
  TAU = Math.PI * 2,
  FACE = '"Barlow Condensed", Arial',
  TYPE = '"Special Elite", monospace';
// live: it is painted again and again while the game runs, so it stays in ordinary memory (see chart.js)
const canvas = (w, h, draw, live = false) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: live }), w, h);
  return c;
};
const picture = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const rounded = (w, h, r, S = THREE.Shape, ox = 0) => {
  const s = new S(),
    a = ox - w / 2,
    b = ox + w / 2,
    y = h / 2;
  s.moveTo(a + r, -y)
    .lineTo(b - r, -y)
    .absarc(b - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(b, y - r).absarc(b - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(a + r, y).absarc(a + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(a, -y + r).absarc(a + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
};
const block = (shape, depth, bevel = 0.008) =>
  new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  }).translate(0, 0, bevel);
const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
const knob = (x, y, z, r, d = 0.022) =>
  new THREE.CylinderGeometry(r * 0.86, r, d, 20)
    .rotateX(Math.PI / 2)
    .translate(x, y, z + d / 2)
    .toNonIndexed();
// Walnut: long wavy lines, darker towards the edges of every board.
const wood = (dark, light) =>
  canvas(512, 512, (c, w, h) => {
    c.fillStyle = dark;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * h,
        a = 3 + Math.random() * 12,
        p = Math.random() * TAU;
      c.strokeStyle = Math.random() < 0.5 ? light : '#120804';
      c.globalAlpha = 0.05 + Math.random() * 0.16;
      c.lineWidth = 0.6 + Math.random() * 3;
      c.beginPath();
      for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin((x / w) * TAU + p) * a);
      c.stroke();
    }
  });
// The woven cloth in front of a loudspeaker.
const cloth = (c, x, y, w, h, a, b) => {
  c.fillStyle = a;
  c.fillRect(x, y, w, h);
  for (let j = 0; j < h; j += 4)
    for (let i = (j / 4) % 2 ? 0 : 4; i < w; i += 8) {
      c.fillStyle = Math.random() < 0.12 ? '#e9cf8c' : b;
      c.globalAlpha = 0.45 + Math.random() * 0.4;
      c.fillRect(x + i, y + j, 4, 3);
    }
  c.globalAlpha = 1;
};
const parts = (u) => {
  const mat = (o) => crewMaterial(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, ...o }), u);
  return (group, geos, o) => {
    const list = geos.map((g) => (g.index ? g.toNonIndexed() : g)),
      m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], o.isMaterial ? o : mat(o));
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
};

// ---- the radio ----
// E turns the dial from one station to the next, and after the last one the radio is off.
// needle: where the station lies on the dial.
const STATIONS = [
    { id: 'music/cabin_radio', needle: 0.022, to: 'music' },
    { id: 'music/cabin_swing', needle: -0.031, to: 'music' },
  ],
  radio = { on: true, k: 1, at: STATIONS[0], needleAt: 0.022, joked: false };
// The song that is on, once and without the radio: for the end of the story.
export const playTuned = (vol) => audio.play(radio.at.id, { vol, to: radio.at.to });
export function buildRadio() {
  const g = (radio.group = new THREE.Group()),
    u = (radio.u = crewUniforms()),
    add = parts(u),
    W = 0.31,
    H = 0.185,
    D = 0.15;
  const front = canvas(1024, 612, (c, w, h) => {
    c.fillStyle = '#2a140a';
    c.fillRect(0, 0, w, h);
    c.save();
    c.beginPath();
    c.roundRect(54, 60, 470, 492, 60);
    c.clip();
    cloth(c, 54, 60, 470, 492, '#6d5126', '#a98443');
    c.fillStyle = '#34190c';
    for (const y of [180, 300, 420]) c.fillRect(54, y, 470, 22);
    c.restore();
    c.fillStyle = '#d8b467';
    c.font = `600 44px ${FACE}`;
    c.textAlign = 'center';
    c.fillText('S E A G U L L', 766, 560);
  });
  add(g, [block(rounded(W, H, 0.055), D, 0.01)], { color: 0x3b1b0d, roughness: 0.24 });
  const face = new THREE.PlaneGeometry(W - 0.03, H - 0.03).translate(0, 0, D + 0.0012);
  add(g, [face], { map: picture(front), roughness: 0.55 });
  add(g, [knob(0.045, -0.042, D, 0.0165), knob(0.113, -0.042, D, 0.0165)], { color: 0x120a06, roughness: 0.3 });
  add(
    g,
    [
      box(-0.1, -H / 2 - 0.004, 0.03, 0.03, 0.01, 0.03),
      box(0.1, -H / 2 - 0.004, 0.03, 0.03, 0.01, 0.03),
      box(-0.1, -H / 2 - 0.004, D - 0.03, 0.03, 0.01, 0.03),
      box(0.1, -H / 2 - 0.004, D - 0.03, 0.03, 0.01, 0.03),
    ],
    { color: 0x111111, roughness: 0.9 },
  );
  // the dial, lit from behind
  const dial = canvas(512, 256, (c, w, h) => {
    const k = c.createRadialGradient(w / 2, h * 0.9, 20, w / 2, h * 0.75, w * 0.62);
    k.addColorStop(0, '#ffe2a0');
    k.addColorStop(0.55, '#f0a94a');
    k.addColorStop(1, '#7a3f10');
    c.fillStyle = k;
    c.fillRect(0, 0, w, h);
    c.fillStyle = c.strokeStyle = '#2a1204';
    c.textAlign = 'center';
    c.font = `600 40px ${FACE}`;
    for (let i = 0; i <= 24; i++) {
      const x = 34 + (i * (w - 68)) / 24;
      c.lineWidth = i % 4 ? 2 : 5;
      c.beginPath();
      c.moveTo(x, 150);
      c.lineTo(x, i % 4 ? 128 : 108);
      c.stroke();
      if (i % 4 === 0) c.fillText(String([55, 70, 85, 100, 120, 140, 160][i / 4]), x, 92);
    }
    c.font = `600 30px ${FACE}`;
    c.fillText('HONOLULU   ·   SYDNEY   ·   HOME', w / 2, 204);
  });
  radio.dial = new THREE.Mesh(
    new THREE.PlaneGeometry(0.112, 0.056).translate(0.079, 0.028, D + 0.0024),
    new THREE.MeshBasicMaterial({ map: picture(dial) }),
  );
  radio.needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.0016, 0.05, 0.001).translate(0, 0.028, D + 0.0032),
    new THREE.MeshBasicMaterial({ color: 0xb01205 }),
  );
  radio.halo = halo(0.34, 0.2, 0xffa040);
  radio.halo.position.set(0.079, 0.02, D + 0.012);
  g.add(radio.dial, radio.needle, radio.halo);
  g.scale.setScalar(0.92);
  g.position.set(4.4, G.Y.A + 1.078, 5.14); /* on top of the row of books, under the porthole */
  g.rotation.y = -Math.PI / 2 + 0.1;
  G.ship.world.add(g);
}
const glowPicture = canvas(128, 128, (c) => {
  const k = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  k.addColorStop(0, 'rgba(255,255,255,1)');
  k.addColorStop(0.35, 'rgba(255,255,255,.35)');
  k.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = k;
  c.fillRect(0, 0, 128, 128);
});
let glowMap;
const halo = (w, h, color) =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: (glowMap ??= picture(glowPicture)),
      color,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
export { canvas, picture, parts, box, halo };
const LEVEL = { cabin: 1.3, corridor: 0.3, berth: 0.14, mess: 0.05, vest: 0 };
let room = '';
export function radioRoom(r) {
  room = r;
  G.radio?.set(radio.on ? (LEVEL[r] ?? 0) : 0, 0.25);
}
function tune(station) {
  radio.at = station;
  if (!G.radio) return;
  G.radio.stop(0.1);
  G.radio = audio.loop(station.id, {
    vol: 0,
    at: radio.group.position.clone(),
    ref: 1.6,
    to: station.to,
  });
  if (G.scene <= 3) radioRoom(room);
}
// Music from the first moment on; E switches it off and on again.
export function playRadio(c) {
  const g = radio.group;
  g.updateMatrixWorld();
  room ||= 'cabin';
  if (!G.radio) {
    G.radio = { stop() {}, set() {} };
    tune(radio.at);
  } else radioRoom(room);
  c.side(async (s) => {
    for (;;) {
      await G.used(s, 'radio', {
        at: g.position,
        reach: 1.7,
        cone: 0.2,
        label: !radio.on
          ? 'Switch the radio on'
          : radio.at === STATIONS.at(-1)
            ? 'Switch the radio off'
            : 'Turn the dial',
      });
      const next = radio.on ? STATIONS[STATIONS.indexOf(radio.at) + 1] : STATIONS[0];
      radio.on = !!next;
      audio.play('sfx/switch', { vol: 0.6, rate: 1.5, at: g.position, ref: 1.5 });
      if (next) {
        audio.noise({ t: 0.7, f: 900, f2: 2600, vol: 0.05 });
        tune(next);
      } else radioRoom(room);
      if (!radio.joked && G.scene === 1 && !G.speaking) {
        radio.joked = true;
        c.side((w) => G.say(w, 'sin_radio', { by: 'sinan' }));
      }
      await s.wait(0.35);
    }
  });
}

// ---- the television ----
const W = 0.84,
  H = 0.56,
  D = 0.46,
  SW = 0.47,
  SH = SW * 0.75,
  SX = -0.135,
  tv = { t: -1, on: true, slip: 0, bump: 0 };
const PART = { title: 3.6, ship: 11.35, planes: 16.45, radar: 22.7, fog: 28.1, end: 31.5, card: 38 },
  FILM = [PART.title, 7.75, 12.8],
  SPOKEN = [
    ['news_1', 3.9],
    ['news_2', 11.5],
    ['news_3', 17.0],
    ['news_4', 23.1],
  ].map(([id, at]) => ({ id, at, text: LINES.find((l) => l.id === id).text }));
export function buildTelevision() {
  const g = (tv.group = new THREE.Group()),
    u = (tv.u = crewUniforms()),
    add = parts(u),
    walnut = picture(wood('#5a3018', '#a4683a'));
  walnut.wrapS = walnut.wrapT = THREE.RepeatWrapping;
  walnut.repeat.set(1.5, 1.5);
  const shell = rounded(W, H, 0.075);
  shell.holes.push(
    rounded(SW + 0.012, SH + 0.012, 0.055, THREE.Path, SX),
  ); /* the opening for the tube, left of the middle */
  add(
    g,
    [block(shell, 0.05, 0.012).translate(0, 0, D - 0.05), block(rounded(W - 0.02, H - 0.02, 0.07), D - 0.05, 0.004)],
    {
      map: walnut,
      roughness: 0.34,
    },
  );
  const panel = canvas(384, 1024, (c, w, h) => {
    c.fillStyle = '#23120a';
    c.fillRect(0, 0, w, h);
    cloth(c, 26, 26, w - 52, 560, '#57401f', '#9c7a40');
    c.fillStyle = '#3a1f10';
    for (let x = 26; x < w - 40; x += 68) c.fillRect(x + 56, 26, 14, 560);
    c.textAlign = 'center';
    c.fillStyle = '#e2bf70';
    c.font = `600 46px ${FACE}`;
    c.fillText('SEAGULL', w / 2, 652);
    c.font = `500 27px ${FACE}`;
    c.fillText('RADIO WITH PICTURES', w / 2, 688);
    c.fillText('VOLUME', 106, 976);
    c.fillText('HOLD', 278, 976);
  });
  add(g, [new THREE.PlaneGeometry(0.2, H - 0.07).translate(0.285, 0, D + 0.0135)], {
    map: picture(panel),
    roughness: 0.6,
  });
  add(
    g,
    [
      knob(0.24, -0.155, D + 0.013, 0.026),
      knob(0.33, -0.155, D + 0.013, 0.026),
      knob(0.285, -0.225, D + 0.013, 0.012, 0.012),
    ],
    { color: 0x17100b, roughness: 0.28 },
  );
  // the shelf it stands on, two straps against the sea, and the aerial somebody made out of a coat hanger
  const steel = [
    box(0, -H / 2 - 0.03, D / 2 - 0.02, W + 0.06, 0.02, D + 0.1),
    box(0, -H / 2 - 0.055, D + 0.025, W + 0.06, 0.04, 0.012),
  ];
  for (const x of [-0.34, 0.34])
    steel.push(
      new THREE.BoxGeometry(0.03, 0.62, 0.03)
        .rotateX(0.86)
        .translate(x, -H / 2 - 0.24, D / 2 - 0.02)
        .toNonIndexed(),
    );
  add(g, steel, { color: 0x6f7a74, roughness: 0.55, metalness: 0.4 });
  const strap = rounded(W + 0.014, H + 0.014, 0.08);
  strap.holes.push(rounded(W - 0.002, H - 0.002, 0.074, THREE.Path));
  add(g, [new THREE.ExtrudeGeometry(strap, { depth: 0.045, bevelEnabled: false }).translate(0, 0, 0.13)], {
    color: 0xa59a78,
    roughness: 0.95,
  });
  const wire = (a, len) =>
    new THREE.CylinderGeometry(0.0022, 0.0022, len, 6)
      .translate(0, len / 2, 0)
      .rotateZ(a)
      .translate(0.16, H / 2 + 0.03, 0.2)
      .toNonIndexed();
  add(
    g,
    [
      wire(0.62, 0.42),
      wire(-0.38, 0.46),
      new THREE.SphereGeometry(0.03, 14, 8, 0, TAU, 0, Math.PI / 2).translate(0.16, H / 2 + 0.004, 0.2),
    ],
    { color: 0xb9bcbc, metalness: 1, roughness: 0.3 },
  );

  // the tube: a bulging glass with a picture made of lines
  const paint = canvas(512, 384, () => {}, true),
    text = (tv.text = new THREE.CanvasTexture(paint)),
    film = (tv.film = document.createElement('video'));
  tv.c = paint.getContext('2d');
  text.generateMipmaps = false;
  text.minFilter = THREE.LinearFilter;
  Object.assign(film, { muted: true, playsInline: true, loop: false, preload: 'auto' });
  const pic = new THREE.VideoTexture(film);
  pic.generateMipmaps = false;
  const glass = new THREE.PlaneGeometry(SW, SH, 20, 16),
    P = glass.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) / (SW / 2),
      y = P.getY(i) / (SH / 2);
    P.setZ(i, 0.034 * (1 - 0.5 * (x * x + y * y)));
  }
  glass.computeVertexNormals();
  tv.m = new THREE.ShaderMaterial({
    uniforms: {
      uPic: { value: pic },
      uText: { value: text },
      uFilm: { value: 0 },
      uT: { value: 0 },
      uOn: { value: 0 },
      uSlip: { value: 0 },
      uBad: { value: 0 },
    },
    vertexShader: `varying vec2 vUv;varying vec3 vN,vP;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D uPic,uText;uniform float uFilm,uT,uOn,uSlip,uBad;varying vec2 vUv;varying vec3 vN,vP;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);return mix(h(vec2(i,3.)),h(vec2(i+1.,3.)),f*f*(3.-2.*f));}
float pic(vec2 p){vec4 t=texture2D(uText,p);float f=texture2D(uPic,p).g*uFilm;
// scratches and dust belong to the film, not to the words on it
float s=step(.9972,h(vec2(floor(p.x*170.),floor(uT*11.))))*uFilm;f=mix(f,.85,s*.5);f*=.93+.1*n1(uT*9.);return mix(f,t.g,t.a);}
void main(){
vec2 q=vUv*2.-1.;q*=1.+.045*dot(q.yx,q.yx);float edge=smoothstep(1.,.965,max(abs(q.x),abs(q.y)))*smoothstep(1.62,1.5,length(q*q));vec2 p=q*.5+.5;
float field=floor(uT*30.),line=floor(p.y*240.);
// lines that do not start where they should; now and then a whole band of them is torn aside
float tear=smoothstep(.93,1.,n1(p.y*7.-uT*2.3))*(.006+.1*uBad)+(h(vec2(line,field))-.5)*(.0022+.012*uBad);
p.x+=tear;float roll=fract(p.y+uSlip);float bar=smoothstep(.0,.018,roll)*smoothstep(1.,.982,roll);p.y=mix(p.y,roll,step(.0001,uSlip));
float L=pic(p)*.84+pic(p-vec2(.02+.03*uBad,.0))*(.16+.25*uBad);L*=mix(1.,bar,step(.0001,uSlip));
L=clamp(L*1.06+.02,0.,1.);
float d=fwidth(p.y*240.);L*=mix(.78+.3*pow(sin(3.14159*fract(p.y*240.)),2.),1.,smoothstep(.35,.9,d));
L+=(h(floor(p*vec2(320.,240.))+field)-.5)*(.13+.35*uBad);L*=.9+.13*smoothstep(.0,.25,fract(p.y*.8+uT*.21));
L*=1.-.32*dot(q,q)*.5;L=max(L,0.)*edge;
vec3 c=mix(vec3(.34,.5,.62),vec3(.93,1.,1.04),L)*pow(L,1.75)*uOn;c+=vec3(.012,.016,.018)*edge*uOn;
// the glass in front: the lamps of the room swim on it
vec3 V=normalize(cameraPosition-vP),R=reflect(-V,normalize(vN));float fr=.03+.5*pow(1.-max(dot(V,normalize(vN)),0.),4.);
c+=vec3(1.,.86,.62)*(pow(max(dot(R,normalize(vec3(-.35,.75,.62))),0.),180.)*1.3+pow(max(dot(R,normalize(vec3(.6,.62,.5))),0.),260.)*.9)+vec3(.09,.085,.07)*fr;
gl_FragColor=vec4(c*1.25,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const tube = new THREE.Mesh(glass, tv.m);
  tube.position.set(SX, 0, D - 0.03);
  tv.halo = halo(1.9, 1.5, 0x9fc4e6);
  tv.halo.position.set(SX, 0, D + 0.06);
  g.add(tube, tv.halo);
  g.position.set(-2.78, G.Y.A + 1.46, 9.05);
  g.rotation.y = 0.3;
  G.ship.world.add(g);
  g.updateMatrixWorld();
  tv.at = g.localToWorld(new THREE.Vector3(0, 0, D));
  // inside the page, not over the network: in the class room it has to run without one
  tv.ready = fetch(`${import.meta.env.BASE_URL}video/newsreel.mp4`)
    .then((r) => r.blob())
    .then((b) => {
      film.src = URL.createObjectURL(b);
    })
    .catch(() => {});
  audio.preload('sfx/newsreel', ...SPOKEN.map((s) => 'vo/' + s.id));
  card();
  blocks.set('telly', [-3.35, -2.2, 9.0, 9.62, G.Y.A + 0.9, G.Y.A + 2]);
  return tv.ready;
}

// ---- what is not film is drawn: titles, the radar, the weather, the test card ----
let drawn = '';
const X = 512,
  Y = 384;
const words = (c, t, x, y, size, font = FACE, weight = 700) => {
  c.font = `${weight} ${size}px ${font}`;
  c.fillText(t, x, y);
};
function rays(c, t, a, b) {
  c.fillStyle = a;
  c.fillRect(0, 0, X, Y);
  c.fillStyle = b;
  for (let i = 0; i < 16; i++) {
    const w = (i / 16) * TAU + t * 0.12;
    c.beginPath();
    c.moveTo(X / 2, Y / 2);
    c.lineTo(X / 2 + Math.cos(w) * 420, Y / 2 + Math.sin(w) * 420);
    c.lineTo(X / 2 + Math.cos(w + TAU / 32) * 420, Y / 2 + Math.sin(w + TAU / 32) * 420);
    c.fill();
  }
}
const ribbon = (c, y, h) => {
  c.fillStyle = '#101010';
  c.fillRect(0, y, X, h);
  c.fillStyle = '#e8e8e8';
  c.fillRect(0, y + 5, X, 3);
  c.fillRect(0, y + h - 8, X, 3);
};
function card() {
  const { c } = tv;
  c.clearRect(0, 0, X, Y);
  c.fillStyle = '#8c8c8c';
  c.fillRect(0, 0, X, Y);
  c.strokeStyle = '#e6e6e6';
  c.lineWidth = 2;
  for (let x = 16; x < X; x += 32) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, Y);
    c.moveTo(0, x);
    c.lineTo(X, x);
    c.stroke();
  }
  c.textAlign = 'center';
  c.fillStyle = '#ececec';
  c.beginPath();
  c.arc(X / 2, Y / 2, 172, 0, TAU);
  c.fill();
  // the eye from the poster on the wall
  c.lineWidth = 9;
  c.strokeStyle = c.fillStyle = '#111';
  c.beginPath();
  c.moveTo(X / 2 - 120, 172);
  c.quadraticCurveTo(X / 2, 74, X / 2 + 120, 172);
  c.quadraticCurveTo(X / 2, 262, X / 2 - 120, 172);
  c.stroke();
  for (const r of [46, 34, 22, 10]) {
    c.lineWidth = 5;
    c.beginPath();
    c.arc(X / 2, 168, r, 0, TAU);
    r > 10 ? c.stroke() : c.fill();
  }
  words(c, 'PLEASE STAND BY', X / 2, 292, 34);
  words(c, 'THE NEWS WILL FOLLOW', X / 2, 320, 19, FACE, 600);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = `rgb(${i * 34},${i * 34},${i * 34})`;
    c.fillRect(X / 2 - 128 + i * 32, 40, 32, 22);
  }
  for (const [x, y] of [
    [52, 52],
    [460, 52],
    [52, 332],
    [460, 332],
  ])
    for (const r of [36, 25, 14]) {
      c.fillStyle = r === 25 ? '#e8e8e8' : '#1a1a1a';
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    }
}
const caption = (c, a, b) => {
  c.clearRect(0, 0, X, Y);
  if (!a) return;
  c.fillStyle = 'rgba(10,10,10,.82)';
  c.fillRect(0, 306, X, 50);
  c.fillStyle = '#f2f2f2';
  c.textAlign = 'left';
  words(c, a, 34, 342, 34);
  c.textAlign = 'right';
  words(c, b, X - 30, 340, 22, TYPE, 400);
};
const BLIPS = [
  [0.5, 0.62],
  [2.4, 0.4],
  [4.3, 0.75],
];
function scope(c, t) {
  c.fillStyle = '#0b0b0b';
  c.fillRect(0, 0, X, Y);
  const x = X / 2,
    y = 176,
    R = 140,
    a = t * 2.1;
  c.strokeStyle = '#8f8f8f';
  c.lineWidth = 2;
  for (const r of [R, R * 0.66, R * 0.33]) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
  }
  for (let i = 0; i < 26; i++) {
    c.strokeStyle = `rgba(235,235,235,${0.34 * (1 - i / 26) ** 2})`;
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a - i * 0.045) * R, y + Math.sin(a - i * 0.045) * R);
    c.stroke();
  }
  for (const [w, r] of BLIPS) {
    const k = 1 - ((((a - w) % TAU) + TAU) % TAU) / TAU;
    c.fillStyle = `rgba(255,255,255,${0.15 + 0.85 * k * k})`;
    c.beginPath();
    c.arc(x + Math.cos(w) * R * r, y + Math.sin(w) * R * r, 5, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#f0f0f0';
  c.textAlign = 'center';
  words(c, 'RADAR SEES EVERYTHING', x, 360, 34);
  if (t > 3.1) {
    c.save();
    c.translate(x + 122, 82);
    c.rotate(-0.2);
    c.fillStyle = '#f4f4f4';
    c.fillRect(-88, -28, 176, 50);
    c.fillStyle = '#111';
    words(c, 'ALL CLEAR', 0, 11, 36);
    c.restore();
  }
}
function weather(c, t) {
  c.fillStyle = '#9a9a9a';
  c.fillRect(0, 0, X, Y);
  c.strokeStyle = '#b9b9b9';
  c.lineWidth = 2;
  for (let i = 40; i < X; i += 48) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i, Y);
    c.moveTo(0, i);
    c.lineTo(X, i);
    c.stroke();
  }
  c.fillStyle = '#efefef';
  for (const [x, y, s] of [
    [96, 250, 1.1],
    [420, 268, 1.4],
    [250, 96, 0.8],
  ]) {
    c.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU,
        r = s * (26 + 9 * Math.sin(a * 3 + x));
      c.lineTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r);
    }
    c.fill();
  }
  // our ship, and the little cloud that comes along
  c.fillStyle = '#111';
  c.fillRect(230, 214, 62, 9);
  c.fillRect(252, 202, 10, 12);
  words(c, 'YOU ARE HERE', 262, 250, 21);
  const x = 470 - Math.min(1, t / 3.6) * 208,
    g = Math.min(1, 0.45 + t * 0.12);
  c.fillStyle = 'rgba(250,250,250,.93)';
  for (const [a, b, r] of [
    [-44, 8, 26],
    [-14, -10, 34],
    [24, -4, 30],
    [52, 10, 22],
    [4, 14, 28],
  ]) {
    c.beginPath();
    c.arc(x + a * g * 1.4, 186 + b, r * g * 1.3, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#111';
  words(c, 'FOG', x, 200, 34 * g + 4);
  ribbon(c, 312, 52);
  c.fillStyle = '#f2f2f2';
  words(c, 'TOMORROW: NOTHING TO WORRY ABOUT', X / 2, 347, 28);
}
function draw(t) {
  const { c } = tv,
    U = tv.m.uniforms;
  c.textAlign = 'center';
  let key;
  U.uFilm.value = t > PART.title && t < PART.planes ? 1 : 0;
  if (t < PART.title) {
    key = 'a' + Math.floor(t * 12);
    if (key === drawn) return;
    rays(c, t, '#3c3c3c', '#8b8b8b');
    ribbon(c, 132, 120);
    c.fillStyle = '#f4f4f4';
    words(c, 'THE WORLD IN PICTURES', X / 2, 186, 46);
    words(c, 'NAVY NEWSREEL No. 42', X / 2, 226, 26, TYPE, 400);
  } else if (t < PART.planes) {
    key = t < 4.4 ? 'b' : t < 8.2 ? 'c' : t < 11.7 ? 'd' : t < 15.4 ? 'e' : 'f';
    if (key === drawn) return;
    if (key === 'c') caption(c, 'THE PACIFIC', 'all quiet');
    else if (key === 'e') caption(c, 'NEW FIGHTERS', 'right way up');
    else caption(c);
  } else if (t < PART.radar) {
    key = 'g' + Math.floor(t * 12);
    if (key === drawn) return;
    scope(c, t - PART.planes);
  } else if (t < PART.fog) {
    key = 'h' + Math.floor(t * 10);
    if (key === drawn) return;
    weather(c, t - PART.radar);
  } else if (t < PART.end) {
    key = 'i' + Math.floor(t * 12);
    if (key === drawn) return;
    rays(c, t, '#2c2c2c', '#6f6f6f');
    c.fillStyle = '#f4f4f4';
    words(c, 'THE END', X / 2, 190, 74);
    words(c, 'of the good news', X / 2, 236, 28, TYPE, 400);
  } else {
    key = 'z';
    if (key === drawn) return;
    card();
  }
  drawn = key;
  tv.text.needsUpdate = true;
}

// ---- running it: the programme starts when somebody is there to see it ----
let lit = 0,
  sound = [],
  shown = null,
  below = null;
const quiet = () => {
  for (const s of sound) s.stop(0.25);
  sound = [];
  if (below && !G.speaking) ui.sub();
  shown = below = null;
};
export function setsTick(dt) {
  const p = G.player.pos,
    seen = G.ship.seen,
    live = G.scene <= 3;
  if (radio.live && !live) G.radio?.set(0, 0.6);
  radio.live = live;
  if (radio.group) {
    const o = radio.group;
    o.visible = !seen || seen.has('cabin');
    if (o.visible) {
      radio.k += ((radio.on && live ? 1 : 0) - radio.k) * Math.min(1, dt * 7);
      const k = radio.k * (0.93 + 0.07 * Math.sin(G.time * 11) * Math.sin(G.time * 3.1));
      radio.dial.material.color.setScalar(0.1 + 1.5 * k);
      radio.halo.material.opacity = 0.34 * k;
      radio.needleAt += (radio.at.needle - radio.needleAt) * Math.min(1, dt * 6);
      radio.needle.position.x = 0.079 + radio.needleAt + 0.0006 * Math.sin(G.time * 0.7);
      lightAt(radio.u, v.copy(o.position).setY(G.Y.A + 0.4), 'cabin', G.ship);
    }
  }
  const o = tv.group;
  if (!o) return;
  const U = tv.m.uniforms,
    d = tv.at.distanceTo(p),
    near =
      live &&
      Math.abs(p.y - G.Y.A) < 1.2 &&
      d < 9 &&
      (G.ship.room === 'mess' || (G.ship.room === 'corridor' && p.z > 9));
  o.visible = !seen || seen.has('mess');
  lit += ((live && o.visible ? 1 : 0) - lit) * Math.min(1, dt * 5);
  U.uOn.value = lit;
  tv.away = near ? 0 : (tv.away ?? 0) + dt;
  if (tv.t >= 0 && tv.away > 3) {
    // nobody is watching: from the beginning the next time
    G.people.frank?.look(null);
    tv.t = -1;
    quiet();
    tv.film.pause();
    draw(99);
  }
  if (tv.t < 0) {
    if (o.visible) draw(99);
    // first let the men at the table finish what they are saying
    if (near && (!G.speaking || d < 3.2) && G.ship.room === 'mess') {
      tv.t = 0;
      sound.push(audio.play('sfx/newsreel', { vol: 0.5, at: tv.at, ref: 2.2, to: 'amb' }));
      for (const s of SPOKEN) s.said = false;
      G.people.frank?.look(tv.at, 0.9);
      tv.bad = 9 + Math.random() * 3;
    }
  } else {
    const was = tv.t;
    tv.t += dt;
    for (const s of SPOKEN)
      if (!s.said && tv.t >= s.at) {
        s.said = true;
        sound.push(audio.play('vo/' + s.id, { vol: 0.95, at: tv.at, ref: 2.4 }));
        s.until = tv.t + 1.2 + s.text.length * 0.062;
        shown = s;
      }
    if (shown && (tv.t > shown.until || d > 6.5)) shown = null;
    if (tv.t > PART.card) {
      G.people.frank?.look(null);
      tv.t = -1;
      sound = [];
    }
    // film and sound are kept together
    const [f0, len, all] = FILM,
      f = tv.t - f0;
    if (f >= 0 && f < all) {
      if (tv.film.paused) tv.film.play().catch(() => {});
      if (Math.abs(tv.film.currentTime - f) > 0.25) tv.film.currentTime = f;
    } else if (!tv.film.paused) tv.film.pause();
    if (was < tv.bad && tv.t >= tv.bad) trouble();
    draw(tv.t);
  }
  // what it says is written below, unless somebody in the room is talking
  const want = shown && !G.speaking ? shown : null;
  if (want !== below) {
    if (want) ui.sub('Television', want.text);
    else if (!G.speaking) ui.sub();
    below = want;
  }
  // the picture loses its hold and rolls, until somebody hits the box
  if (tv.ill > 0 && (tv.ill -= dt) <= 0) G.unuse('telly');
  const bad = tv.ill > 0 ? 1 : 0;
  U.uBad.value += (bad * 0.55 - U.uBad.value) * Math.min(1, dt * 6);
  tv.slip = bad ? (tv.slip + dt * 0.9) % 1 : tv.slip > 0 ? (tv.slip + dt * 1.6 >= 1 ? 0 : tv.slip + dt * 1.6) : 0;
  U.uSlip.value = tv.slip;
  tv.bump = Math.max(0, tv.bump - dt * 3);
  o.rotation.z = 0.03 * tv.bump * Math.sin(tv.bump * 24);
  U.uT.value = G.time % 600;
  const film = U.uFilm.value ? 0.5 : 0.62;
  tv.halo.material.opacity =
    lit * 0.17 * film * (0.86 + 0.14 * Math.sin(G.time * 23) * Math.sin(G.time * 7.7)) * (bad ? 0.8 : 1);
  if (o.visible) lightAt(tv.u, v.copy(o.position).setY(G.Y.A + 0.5), 'mess', G.ship);
}
function trouble() {
  tv.ill = 9;
  audio.noise({ t: 0.5, f: 2400, f2: 700, vol: 0.12 });
  G.use('telly', {
    at: tv.at,
    reach: 2.3,
    cone: 0.3,
    label: 'Hit the television',
    on() {
      G.unuse('telly');
      tv.ill = 0;
      tv.bump = 1;
      G.shake(0.12);
      audio.play('sfx/bullet_hit', { vol: 0.55, rate: 0.55, at: tv.at, ref: 2, dur: 0.4 });
      audio.play('sfx/debris', { vol: 0.12, rate: 1.7, at: tv.at, ref: 2, dur: 0.5 });
    },
  });
}
export function setsReset() {
  quiet();
  G.radio?.set(0, 0.3);
  tv.t = -1;
  tv.ill = tv.slip = 0;
  tv.film?.pause();
}
G.sets = { radio, tv };
