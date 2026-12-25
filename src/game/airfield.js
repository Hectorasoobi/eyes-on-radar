// Palm Island Field: what people built on the island (huts, hangars, a tower, guns, trucks, parked fighters) and the green that grows around it.
// Called once by isle.js, which owns the ground, the drawn shadows and the helpers handed over in k. Local axes: the strip runs along z, you arrive from +z.
import * as THREE from 'three';
import { loadPacked, spawn } from '../core/loader.js';
import { floats } from './planes.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  PI = Math.PI;
export const TOWER = [-41, 152];
const HANGARS = [
    [-61, 44],
    [-61, 8],
  ],
  AA = [
    [-31, 300, 1],
    [33, 306, -1],
    [-33, -44, 1],
    [35, -146, -1],
  ];
const NEAR = [
    [-58, 236],
    [-58, 208],
    [-58, 112],
    [-58, 84],
  ],
  FAR = [
    [-79, 226],
    [-79, 198],
    [-80, 170],
    [-80, 142],
    [-79, 114],
    [-79, 86],
  ]; // two rows of huts
export const taken = (x, z) =>
  (Math.abs(x) < 31 && Math.abs(z) < 462) ||
  (x > -91 && x < 0 && z > -150 && z < 256) ||
  (x > 0 && x < 53 && z > -160 && z < 262) ||
  (Math.abs(x) < 46 && z > 380); // nothing grows wild here
// leaves do not shine like metal when the sun stands behind them
export const matte = (m) => {
  const f = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    f?.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.1;reflectedLight.indirectSpecular*=.3;',
    );
  };
  m.customProgramCacheKey = () => 'matte' + (f ?? '');
  return m;
};

export async function furnish(k) {
  const {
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
      palms,
      board,
      spin,
      nap,
      height,
      edge,
      rnd,
      spread,
      h2,
      n2,
      H0,
      isle,
      isBare,
    } = k,
    sail = M(0x8d8563, { side: 2, roughness: 1 }),
    paint = M(0x4a5138, { roughness: 0.7 }),
    glassy = M(0x20282a, { roughness: 0.2 }),
    pale = M(0x9d9a8c, { roughness: 1 }),
    rope = M(0x57503c);
  // ---- roads and trodden ground ----
  for (let i = 0; i < 46; i++) bare(-42 - rnd() * 22, -130 + rnd() * 380, 8 + rnd() * 9, 10 + rnd() * 14, 0.72);
  for (let z = -148; z < 262; z += 5) {
    bare(-27.5, z, 5.2, 8, 1);
    bare(37 + spread(1.5), z, 13, 8, 0.86);
  }
  for (const z of [236, 128, 44, 8, -60]) for (let x = -60; x < -14; x += 4) bare(x, z, 6, 6.5, 1);
  for (let z = 74; z < 246; z += 5) bare(-68.5, z, 4.2, 8, 0.9);
  // ---- Quonset huts ----
  const hut = (x, z, ry, fine) => {
    const S = inHut(x, z, ry),
      Lh = 11.5,
      R = 3.2,
      sk = new THREE.CylinderGeometry(R, R, Lh, fine ? 24 : 14, fine && hi ? 96 : 1, true, 0, PI);
    if (fine && hi) {
      const p = sk.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const q = 1 + 0.011 * Math.sin(p.getY(i) * 26);
        p.setX(i, p.getX(i) * q);
        p.setZ(i, p.getZ(i) * q);
      }
      sk.computeVertexNormals();
    }
    sk.rotateZ(PI / 2);
    sk.rotateX(-PI / 2);
    S(roof, sk, 0, 0.12, 0);
    for (const e of [-1, 1]) {
      const q = new THREE.CircleGeometry(R * 0.985, 24, 0, PI);
      q.rotateY((e * PI) / 2);
      S(boards, q, e * (Lh / 2 - 0.12), 0.12, 0);
      S(ink, box(0.06, 2.0, 0.95), e * (Lh / 2 - 0.09), 1.12, 0);
      S(wood, box(0.1, 0.1, 1.2), e * (Lh / 2 - 0.06), 2.18, 0);
      for (const w of [-1.75, 1.75]) {
        S(glassy, box(0.05, 0.75, 0.85), e * (Lh / 2 - 0.1), 1.55, w);
        S(wood, box(0.09, 0.07, 1.0), e * (Lh / 2 - 0.07), 1.13, w);
        S(wood, box(0.06, 0.8, 0.05), e * (Lh / 2 - 0.07), 1.55, w);
      }
      S(wood, box(0.9, 0.22, 1.5), e * (Lh / 2 + 0.35), 0.11, 0);
    }
    S(wood, box(Lh + 0.3, 0.16, 2 * R + 0.3), 0, 0.06, 0);
    for (const s of [-1, 1])
      for (const w of [-2.6, 1.6]) {
        S(roof, box(1.25, 0.95, 0.5), w, 1.95, s * 2.75);
        S(glassy, box(0.95, 0.62, 0.06), w, 1.93, s * 3.01);
        S(roof, box(1.5, 0.07, 0.95), w, 2.46, s * 2.75, 0, s * 0.14);
      }
    S(ink, new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8), 3.4, 3.5, 0.5);
    S(ink, new THREE.ConeGeometry(0.2, 0.16, 8), 3.4, 4.12, 0.5);
    dark(x - 1.8, z, 6.4, 9.2, 0.7);
    dark(x, z, 5, 7.5, 0.6);
  };
  for (const [x, z] of NEAR) hut(x, z, PI / 2, true);
  for (const [x, z] of FAR) hut(x, z, PI / 2, false);
  await nap();
  // ---- two hangars, open towards the strip ----
  for (const [x, z] of HANGARS) {
    const S = inHut(x, z, 0),
      Lh = 25,
      R = 9.6,
      sk = new THREE.CylinderGeometry(R, R, Lh, 34, hi ? 150 : 1, true, 0, PI);
    if (hi) {
      const p = sk.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const q = 1 + 0.004 * Math.sin(p.getY(i) * 19);
        p.setX(i, p.getX(i) * q);
        p.setZ(i, p.getZ(i) * q);
      }
      sk.computeVertexNormals();
    }
    {
      const u = sk.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * 1.8);
    }
    sk.rotateZ(PI / 2);
    sk.rotateX(-PI / 2);
    S(roof, sk, 0, 0.05, 0);
    {
      const q = new THREE.CircleGeometry(R * 0.99, 34, 0, PI);
      q.rotateY(PI / 2);
      S(boards, q, -Lh / 2 + 0.2, 0.05, 0);
    }
    for (let i = 0; i < 6; i++) {
      const t = new THREE.TorusGeometry(R - 0.2, 0.09, 5, 26, PI);
      t.rotateY(PI / 2);
      S(ink, t, -Lh / 2 + 0.6 + (i * (Lh - 1.2)) / 5, 0.05, 0);
    }
    for (const y of [3.4, 6.2])
      for (const s of [-1, 1]) S(ink, box(Lh, 0.1, 0.1), 0, y, s * Math.sqrt((R - 0.25) ** 2 - y * y));
    for (const s of [-1, 1]) {
      S(roof, box(0.12, 6.4, 2.6), Lh / 2 + 0.15, 3.2, s * 9.6);
      S(roof, box(0.12, 6.4, 2.6), Lh / 2 + 0.32, 3.2, s * 11.4);
    }
    S(ink, box(0.18, 0.2, 25.6), Lh / 2 + 0.25, 6.5, 0);
    S(pale, box(Lh + 5, 0.06, 18.4), 1.6, 0.04, 0);
    {
      const f = new THREE.RingGeometry(R - 3.05, R, 34, 1, 0.75, PI - 1.5);
      f.rotateY(PI / 2);
      S(boards, f, Lh / 2 - 0.05, 0.05, 0);
    }
    S(wood, box(3.4, 0.08, 0.8), -7, 0.95, -7.2);
    for (const a of [-8.4, -5.6]) for (const b of [-7.5, -6.9]) S(wood, box(0.09, 0.9, 0.09), a, 0.45, b);
    S(paint, box(1.1, 1.5, 0.55), -2, 0.78, -7.5);
    S(red, box(0.7, 0.8, 0.5), 2.2, 0.42, 7.2);
    S(paint, box(2.2, 0.12, 0.7), 3.5, 1.5, 5.4);
    for (const a of [2.6, 4.4]) S(paint, box(0.08, 1.5, 0.6), a, 0.75, 5.4);
    dark(x - 2, z, 17, 13, 0.85);
    dark(x, z, 14.5, 11, 0.8);
  }
  await nap();
  // ---- control tower ----
  {
    const [x, z] = TOWER,
      S = inHut(x, z, 0);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) S(wood, box(0.26, 7.8, 0.26), a * 1.95, 3.8, b * 1.95, 0, b * -0.05, a * 0.05);
    for (const y of [1.5, 3.7, 5.8])
      for (const s of [-1, 1]) {
        S(wood, box(4.3, 0.15, 0.09), 0, y, s * (2.1 - y * 0.05));
        S(wood, box(0.09, 0.15, 4.3), s * (2.1 - y * 0.05), y, 0);
        if (y < 5) {
          S(wood, box(4.6, 0.1, 0.07), 0, y + 1.05, s * (2.05 - y * 0.05), 0, 0, s * 0.5);
          S(wood, box(0.07, 0.1, 4.6), s * (2.05 - y * 0.05), y + 1.05, 0, 0, s * 0.5);
        }
      }
    S(wood, box(5.8, 0.18, 5.8), 0, 7.6, 0);
    S(boards, box(4.0, 1.1, 4.0), 0, 8.24, 0);
    S(glassy, box(3.8, 1.15, 3.8), 0, 9.3, 0);
    for (const a of [-1, 0, 1])
      for (const s of [-1, 1]) {
        S(wood, box(0.12, 1.25, 0.12), a * 1.92, 9.35, s * 1.92);
        S(wood, box(0.12, 1.25, 0.12), s * 1.92, 9.35, a * 1.92);
      }
    S(tin, box(5.0, 0.12, 5.0), 0, 10.02, 0, 0, 0, 0.05);
    for (const s of [-1, 1]) {
      S(wood, box(5.8, 0.07, 0.07), 0, 8.65, s * 2.85);
      S(wood, box(0.07, 0.07, 5.8), s * 2.85, 8.65, 0);
      for (const e of [-1, -0.33, 0.33, 1]) {
        S(wood, box(0.07, 1.05, 0.07), e * 2.85, 8.15, s * 2.85);
        S(wood, box(0.07, 1.05, 0.07), s * 2.85, 8.15, e * 2.85);
      }
    }
    S(ink, new THREE.CylinderGeometry(0.025, 0.04, 6.4, 6), 1.6, 13.2, -1.6);
    S(ink, new THREE.CylinderGeometry(0.02, 0.03, 4.4, 6), -1.5, 12.2, 1.4);
    S(ink, new THREE.CylinderGeometry(0.34, 0.3, 0.5, 14), 2.5, 9.1, 2.5, 0, 0.5, 0.4);
    for (let i = 0; i < 19; i++) S(wood, box(0.7, 0.05, 0.08), 0, 0.3 + i * 0.4, 2.95);
    for (const s of [-0.37, 0.37]) S(wood, box(0.08, 8.6, 0.08), s, 4.2, 2.99);
    dark(x - 3, z, 7, 5, 0.6);
    const s = board(5.6, 1.7, (q, h) => {
      q.font = 'bold 92px "Special Elite", Courier';
      q.fillText('PALM ISLAND FIELD', 512, h * 0.4);
      q.font = '58px "Special Elite", Courier';
      q.fillText('elev. 11 ft', 512, h * 0.76);
    });
    s.position.set(x + 2.32, H0 + 5.5, z);
    s.rotation.y = PI / 2;
    add(s);
  }
  // ---- operations building, water tower, radio mast, flag, telephone poles ----
  {
    const S = inHut(-56, 172, 0);
    S(boards, box(7, 2.7, 13), 0, 1.65, 0);
    S(wood, box(9.6, 0.3, 13.6), 1.2, 0.2, 0);
    for (const s of [-1, 1]) S(tin, box(5.4, 0.1, 14.4), s * 2.4, 3.78, 0, 0, 0, -s * 0.34);
    S(tin, box(2.7, 0.08, 13.6), 4.9, 2.86, 0, 0, 0, -0.12);
    for (const z of [-6.4, -3.2, 0, 3.2, 6.4]) S(wood, box(0.12, 2.6, 0.12), 6.0, 1.5, z);
    for (const z of [-4.6, -2.1, 2.1, 4.6]) {
      S(glassy, box(0.06, 1.0, 1.3), 3.52, 1.95, z);
      S(wood, box(0.1, 0.08, 1.5), 3.55, 1.42, z);
      S(wood, box(0.1, 0.08, 1.5), 3.55, 2.49, z);
    }
    S(ink, box(0.06, 2.1, 1.1), 3.52, 1.4, 0);
    const t = new THREE.CircleGeometry(4.75, 3, 0, PI);
    for (const s of [-1, 1]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          s > 0 ? [-3.5, 3.0, 6.5, 3.5, 3.0, 6.5, 0, 4.5, 6.5] : [3.5, 3.0, -6.5, -3.5, 3.0, -6.5, 0, 4.5, -6.5],
          3,
        ),
      );
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 0.4], 2));
      g.computeVertexNormals();
      S(boards, g, 0, 0, 0);
    }
    t.dispose();
    dark(-57.5, 172, 9, 12, 0.75);
    const b = board(4.4, 0.8, (q, h) => {
      q.font = 'bold 128px "Special Elite", Courier';
      q.fillText('OPERATIONS', 512, h * 0.54);
    });
    b.position.set(-49.55, H0 + 3.15, 172);
    b.rotation.y = PI / 2;
    add(b);
  }
  {
    const S = inHut(-66, 128, 0.3);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) S(wood, box(0.28, 9.2, 0.28), a * 1.9, 4.5, b * 1.9, 0, b * -0.07, a * 0.07);
    for (const y of [2.2, 5, 7.6])
      for (const s of [-1, 1]) {
        S(wood, box(4.2 - y * 0.1, 0.14, 0.1), 0, y, s * (2.1 - y * 0.07));
        S(wood, box(0.1, 0.14, 4.2 - y * 0.1), s * (2.1 - y * 0.07), y, 0);
      }
    S(wood, box(4.6, 0.2, 4.6), 0, 9.1, 0);
    const c = new THREE.CylinderGeometry(2.0, 2.15, 3.2, 20, 1);
    S(boards, c, 0, 10.8, 0);
    for (const y of [9.6, 10.5, 11.4, 12.2])
      S(
        ink,
        new THREE.CylinderGeometry(2.17 - (y - 9.2) * 0.047, 2.17 - (y - 9.2) * 0.047, 0.07, 20, 1, true),
        0,
        y,
        0,
      );
    S(tin, new THREE.ConeGeometry(2.45, 1.2, 20), 0, 13.0, 0);
    S(ink, new THREE.CylinderGeometry(0.09, 0.09, 9, 8), 0, 4.5, 0);
    dark(-68, 129, 6, 5, 0.6);
  }
  {
    const S = inHut(-74, 186, 0),
      n = 11;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) S(ink, box(0.07, 24, 0.07), a * 0.42, 12, b * 0.42, 0, b * -0.012, a * 0.012);
    for (let i = 0; i < n * 2; i++)
      for (const s of [-1, 1]) {
        S(ink, box(1.15, 0.035, 0.035), 0, 0.6 + i * 1.07, s * 0.4, 0, 0, (i % 2 ? 1 : -1) * 0.78);
        S(ink, box(0.035, 0.035, 1.15), s * 0.4, 0.6 + i * 1.07, 0, 0, (i % 2 ? 1 : -1) * 0.78);
      }
    S(red, new THREE.SphereGeometry(0.2, 10, 8), 0, 24.2, 0);
    for (const y of [12, 20])
      for (let a = 0; a < 3; a++) {
        const an = a * 2.094 + 0.5,
          L = Math.hypot(y, 9),
          g = new THREE.CylinderGeometry(0.014, 0.014, L, 4);
        g.rotateX(Math.atan2(9, y));
        g.rotateY(an + PI);
        g.translate(Math.sin(an) * 4.5, y / 2, Math.cos(an) * 4.5);
        S(ink, g, 0, 0, 0);
      }
  }
  for (let z = 250; z > -150; z -= 34) {
    const S = inHut(-33.4 + spread(0.2), z, spread(0.05));
    S(wood, new THREE.CylinderGeometry(0.1, 0.14, 7.6, 7), 0, 3.7, 0);
    for (const y of [6.6, 7.1]) {
      S(wood, box(1.7, 0.1, 0.1), 0, y, 0.08);
      for (const x of [-0.7, -0.35, 0.35, 0.7])
        S(white, new THREE.CylinderGeometry(0.035, 0.045, 0.12, 6), x, y + 0.11, 0.08);
    }
    for (const x of [-0.7, 0.7]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push(V(x, 6.72 - 0.75 * (1 - (i / 4 - 1) ** 2), 0.08 - (i / 8) * 34));
      S(ink, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.011, 3), 0, 0, 0);
    }
    dark(-33.9, z, 1.2, 0.7, 0.5);
  }
  {
    const x = -35.5,
      z = 131,
      c = document.createElement('canvas');
    c.width = 380;
    c.height = 200;
    const q = c.getContext('2d');
    for (let i = 0; i < 13; i++) {
      q.fillStyle = i % 2 ? '#ece6d6' : '#a8252f';
      q.fillRect(0, (i * 200) / 13, 380, 200 / 13 + 1);
    }
    q.fillStyle = '#26365e';
    q.fillRect(0, 0, 152, (200 * 7) / 13);
    q.fillStyle = '#ece6d6';
    for (let a = 0; a < 8; a++)
      for (let b = 0; b < 6; b++) {
        q.save();
        q.translate(10 + a * 18.8, 9.5 + b * 17.6);
        q.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 2.4 : 5.6,
            an = (i * PI) / 5 - PI / 2;
          q.lineTo(Math.cos(an) * r, Math.sin(an) * r);
        }
        q.fill();
        q.restore();
      }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const g = new THREE.PlaneGeometry(3.4, 1.8, 14, 6),
      P = g.attributes.position,
      R = Float32Array.from(P.array),
      f = new THREE.Mesh(g, M(0xffffff, { map: t, side: 2, roughness: 1 }));
    g.translate(0, 0, 0);
    f.position.set(x + 1.74, H0 + 10, z);
    f.castShadow = true;
    add(f);
    const S = inHut(x, z, 0);
    S(white, new THREE.CylinderGeometry(0.05, 0.085, 11.2, 8), 0, 5.6, 0);
    S(white, new THREE.SphereGeometry(0.11, 10, 8), 0, 11.25, 0);
    for (let i = 0; i < 10; i++)
      S(white, new THREE.SphereGeometry(0.26, 8, 6), Math.cos(i * 0.628) * 1.3, 0.1, Math.sin(i * 0.628) * 1.3);
    spin.push((dt, T) => {
      for (let i = 0; i < P.count; i++) {
        const u = (R[i * 3] + 1.7) / 3.4;
        P.setXYZ(
          i,
          R[i * 3] - u * u * 0.25,
          R[i * 3 + 1] - u * 0.12 + Math.sin(T * 3.1 - u * 5) * 0.06 * u,
          Math.sin(T * 5.2 - u * 7.5 + R[i * 3 + 1] * 0.7) * 0.26 * u,
        );
      }
      P.needsUpdate = true;
      g.computeVertexNormals();
    });
  }
  {
    const s = board(6.2, 1.5, (q, h) => {
      q.font = 'bold 150px "Special Elite", Courier';
      q.fillText('MESS HALL', 512, h * 0.54);
    });
    s.position.set(-49.4, H0 + 4.3, 112);
    s.rotation.y = PI / 2;
    add(s);
    for (const z of [109.4, 114.6]) stick(wood, box(0.14, 5.1, 0.14), -49.5, H0 + 2.5, z);
  }
  await nap();
  // ---- squad tents ----
  const tent = (x, z, r) => {
    const S = inHut(x, z, r),
      w = 2.45,
      h = 1.5,
      g = new THREE.ConeGeometry(w * 1.5, 1.75, 4, 1, true);
    g.rotateY(PI / 4);
    S(sail, g, 0, h + 0.87, 0);
    for (let i = 0; i < 4; i++)
      S(
        sail,
        new THREE.PlaneGeometry(i ? w * 2.08 : w * 1.2, h),
        Math.sin((i * PI) / 2) * w * 1.04 - (i ? 0 : w * 0.42),
        h / 2,
        Math.cos((i * PI) / 2) * w * 1.04,
        (i * PI) / 2,
      );
    S(ink, box(4.6, 0.03, 4.6), 0, 0.03, 0);
    S(wood, box(0.07, 3.4, 0.07), 0, 1.7, 0);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const q = new THREE.CylinderGeometry(0.014, 0.014, 2.3, 4);
        q.rotateZ(a * 0.9);
        q.rotateY(a * b * -0.785);
        S(rope, q, a * 3.1, 0.85, b * 3.1);
      }
    dark(x - 0.8, z, 4.6, 4.2, 0.7);
  };
  for (let i = 0; i < 5; i++)
    for (const x of [-52, -64, -76]) tent(x + spread(0.4), -46 - i * 9.5 + spread(0.4), PI / 2 + spread(0.08));
  // ---- trucks: 2.5 tons, six wheels; one of them carries fuel ----
  const truck = (x, z, r, fuel) => {
    const S = inHut(x, z, r),
      wheel = (a, b, w = 0.26) => {
        const g = new THREE.CylinderGeometry(0.46, 0.46, w, 14);
        g.rotateX(PI / 2);
        S(ink, g, a, 0.46, b);
        const h = new THREE.CylinderGeometry(0.2, 0.2, w + 0.02, 10);
        h.rotateX(PI / 2);
        S(paint, h, a, 0.46, b);
      };
    S(paint, box(6.3, 0.2, 0.85), 0, 0.82, 0);
    S(paint, box(1.65, 0.78, 1.2), 2.35, 1.3, 0);
    S(paint, box(0.1, 0.72, 1.24), 3.2, 1.28, 0);
    for (let i = -4; i <= 4; i++) S(ink, box(0.04, 0.56, 0.05), 3.26, 1.28, i * 0.12);
    for (const s of [-1, 1]) {
      S(paint, box(1.5, 0.08, 0.46), 2.35, 1.06, s * 0.82, 0, 0, 0);
      S(white, new THREE.SphereGeometry(0.12, 10, 8), 3.24, 1.28, s * 0.78);
      wheel(2.35, s * 0.86);
      wheel(-1.1, s * 0.84, 0.46);
      wheel(-2.25, s * 0.84, 0.46);
      S(paint, box(0.9, 0.08, 0.4), 1.1, 0.72, s * 0.86);
    }
    S(paint, box(0.16, 0.24, 2.1), 3.42, 0.72, 0);
    S(paint, box(1.35, 0.95, 1.95), 0.95, 1.35, 0);
    S(glassy, box(0.06, 0.52, 1.7), 1.62, 2.05, 0, 0, 0, 0.12);
    for (const s of [-0.9, 0, 0.9]) S(paint, box(0.08, 0.6, 0.07), 1.62, 2.05, s, 0, 0, 0.12);
    S(sail, box(1.5, 0.08, 2.0), 0.9, 2.4, 0);
    S(sail, box(0.06, 0.75, 1.9), 0.22, 2.0, 0);
    if (fuel) {
      const g = new THREE.CylinderGeometry(0.82, 0.82, 3.7, 20);
      g.rotateZ(PI / 2);
      g.scale(1, 0.88, 1.12);
      S(paint, g, -1.75, 1.78, 0);
      S(ink, new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12), -1.4, 2.56, 0);
      S(paint, box(3.8, 0.1, 1.9), -1.75, 1.0, 0);
      S(red, box(0.05, 0.3, 0.9), -3.64, 1.8, 0);
    } else {
      S(wood, box(3.75, 0.12, 2.15), -1.75, 1.05, 0);
      for (const s of [-1, 1]) for (const y of [1.3, 1.56]) S(paint, box(3.75, 0.2, 0.05), -1.75, y, s * 1.06);
      S(paint, box(0.05, 0.55, 2.1), -3.62, 1.4, 0);
      const g = new THREE.CylinderGeometry(1.07, 1.07, 3.7, 18, 1, true, 0, PI);
      g.rotateZ(PI / 2);
      g.rotateX(-PI / 2);
      g.scale(1, 0.9, 1);
      S(sail, g, -1.75, 1.62, 0);
      const e = new THREE.CircleGeometry(1.05, 18, 0, PI);
      e.rotateY(PI / 2);
      e.scale(1, 0.9, 1);
      S(sail, e, 0.08, 1.62, 0);
    }
    dark(x - 0.6, z, 2.6 + Math.abs(Math.cos(r)) * 1.5, 2.2 + Math.abs(Math.sin(r)) * 1.7, 0.8);
  };
  truck(-35.8, 92, PI / 2 + 0.04);
  truck(-36.2, 78, PI / 2 - 0.03);
  truck(-34, 214, -PI / 2 + 0.1);
  truck(33.5, 238, PI + 0.5, true);
  truck(-41, -24, 0.3, true);
  truck(-43, -78, PI / 2);
  await nap();
  // ---- lamps along the strip ----
  {
    const g = [],
      lamp = new THREE.MeshBasicMaterial({ color: 0xfff1c4 }),
      green = new THREE.MeshBasicMaterial({ color: 0x58ff9a });
    for (let z = -420; z <= 420; z += 40)
      for (const s of [-1, 1]) {
        stick(ink, new THREE.CylinderGeometry(0.06, 0.09, 0.34, 8), s * 22.6, H0 + 0.17, z);
        stick(lamp, new THREE.SphereGeometry(0.13, 8, 6), s * 22.6, H0 + 0.42, z);
      }
    for (let i = 0; i < 12; i++) stick(green, new THREE.SphereGeometry(0.16, 8, 6), (i - 5.5) * 3.7, H0 + 0.25, 443);
    g.length = 0;
  }
  // ---- things with a model of their own ----
  const [B, G] = await Promise.all([loadPacked('base'), loadPacked('plants')]),
    meshes = (root) => {
      const m = new Map();
      for (const n of [...(root.scene ?? root).children]) {
        n.updateMatrixWorld(true);
        const l = [];
        n.traverse((o) => {
          if (o.isMesh) {
            l.push([floats(o.geometry, 'color').applyMatrix4(o.matrixWorld), o.material]);
          }
        });
        m.set(n.name, l);
      }
      return m;
    },
    things = meshes(B),
    jungle = meshes(G);
  const put = (l, list, tint) => {
    if (list.length)
      return many(
        l.map((q) => q[0]),
        l.map((q) => q[1]),
        list,
        tint,
      );
  };
  for (const l of things.values())
    for (const q of l) {
      q[1].envMapIntensity = 0.6;
      if (q[1].alphaTest > 0) matte(q[1]);
    }
  for (const l of jungle.values())
    for (const q of l) {
      q[1].envMapIntensity = 0.5;
      matte(q[1]);
    }
  const jeeps = [
    [-30.4, 178, 1.45, 1],
    [-34.2, 118, 0.25, 1],
    [30.6, 176, PI - 0.4, 1],
    [-37, 24, 0.2, 1],
    [-34.6, 246, -1.2, 1],
  ];
  put(
    things.get('jeep'),
    jeeps.map(([x, z, r, s]) => [x, H0, z, r, s]),
  );
  for (const [x, z] of jeeps) dark(x - 0.5, z, 2.4, 2.1, 0.85);
  const bags = [],
    guns = [];
  const wall = (x, z, r, n = 2) => {
    for (let i = 0; i < n; i++) bags.push([x, H0 + i * 0.47, z, r + (i ? 0.03 : 0), 1]);
  };
  for (const [x, z, s] of AA) {
    guns.push([x, H0, z, s > 0 ? 0.35 : PI - 0.35, 1, 0, 0.3]);
    for (let i = 0; i < 6; i++)
      if (i !== (s > 0 ? 3 : 0)) {
        const a = (i * PI) / 3;
        wall(x + Math.cos(a) * 3.7, z + Math.sin(a) * 3.7, -a + PI / 2, 2);
      }
    dark(x - 0.6, z, 5, 5, 0.7);
  }
  put(things.get('gun'), guns);
  // ---- fighters: a line of Wildcats across the strip, sandbags between them, and two in the hangars ----
  const line = [];
  for (let i = 0; i < 15; i++) {
    const z = 250 - i * 26;
    if ([1, 5, 10, 13].includes(i)) {
      if (i === 5) wall(36, z, 0, 1);
      continue;
    }
    if (!hi && i % 2) continue;
    line.push([38.5 + spread(0.4), H0, z, PI / 2 + 0.16 + spread(0.03), 1]);
    dark(37.6, z, 5.2, 6.4, 0.8);
  }
  for (let i = 0; i < 14; i += hi ? 1 : 2)
    for (const x of [33.5, 38, 42.5]) if (x > 34 || i % 3) wall(x, 237 - i * 26, spread(0.05), 2);
  for (const [x, z] of HANGARS) line.push([x + 1.5, H0 + 0.07, z, -PI / 2, 1]);
  for (const [x, z, r] of [
    [-41, 226, -1.2],
    [-40, 184, -1.35],
  ]) {
    line.push([x, H0, z, r, 1]);
    dark(x - 0.8, z, 6, 5.4, 0.8);
  }
  {
    const w = await spawn('wildcat.lo');
    w.root.updateMatrixWorld(true);
    const l = [];
    w.root.traverse((o) => {
      if (o.isMesh && o.visible) l.push([floats(o.geometry).applyMatrix4(o.matrixWorld), o.material]);
    });
    put(l, line);
  }
  put(things.get('sandbags'), bags);
  // ---- drums and crates ----
  const drums = [],
    crates = [];
  for (const [x, z, n] of [
    [-37, 66, 14],
    [-34, 232, 9],
    [-50, 60, 8],
    [31, 224, 6],
    [-33, -10, 16],
    [30, 120, 5],
    [-46, 196, 6],
  ])
    for (let i = 0; i < n; i++) {
      const a = x + (i % 4) * 0.62 + spread(0.05),
        b = z + Math.floor(i / 4) * 0.64 + spread(0.05);
      drums.push([a, H0, b, rnd() * 6.28, 1]);
      dark(a - 0.3, b, 0.8, 0.7, 0.6);
    }
  put(things.get('drum'), drums, (c, j) =>
    h2(j, 9) < 0.34 ? c.setRGB(1, 1, 1) : c.setRGB(0.16, 0.42, 0.24).multiplyScalar(0.8 + h2(j, 4) * 0.5),
  );
  for (const [x, z, n] of [
    [-46, 104, 12],
    [31.5, 96, 6],
    [-48, 30, 10],
    [-44, 222, 8],
    [31, 200, 5],
    [-36, 160, 5],
    [-30, 306, 4],
  ])
    for (let i = 0; i < n; i++)
      crates.push([
        x + (i % 3) * 1.0 + spread(0.08),
        H0 + Math.floor(i / 6) * 0.44,
        z + (Math.floor(i / 3) % 2) * 0.7,
        spread(0.1),
        1.5,
      ]);
  put(things.get('crate'), crates);
  await nap();
  // ---- a pier with two landing craft, and a destroyer at anchor ----
  {
    const z0 = 452,
      S = inHut(-86, 0, 0);
    for (let i = 0; i < 26; i++) S(wood, box(3.6, 0.09, 1.9), 0, -0.62, z0 - 30 + i * 2 + spread(0.03));
    for (let i = 0; i < 9; i++)
      for (const s of [-1.6, 1.6]) S(wood, new THREE.CylinderGeometry(0.17, 0.2, 7, 8), s, -3.6, z0 - 26 + i * 6);
    for (const [x, z, r] of [
      [-5.4, z0 + 8, 0.06],
      [5.2, z0 - 4, -0.05],
    ]) {
      const q = inHut(-86 + x, z, PI / 2 + r),
        y = -3.1;
      for (const s of [-1, 1]) q(tin, box(10.6, 1.9, 0.14), 0, y + 0.75, s * 1.6);
      q(tin, box(0.14, 1.9, 3.2), 5.3, y + 0.75, 0);
      q(tin, box(0.12, 1.75, 3.0), -5.4, y + 0.75, 0, 0, 0, 0.3);
      q(tin, box(10.6, 0.1, 3.2), 0, y - 0.1, 0);
      q(paint, box(1.7, 1.1, 1.5), 4.1, y + 1.2, 0);
    }
    if (hi) {
      const s = await spawn('destroyer.lo');
      s.root.position.set(-330, 0, 700);
      s.root.rotation.y = 0.5;
      s.root.traverse((o) => {
        if (o.isMesh) {
          o.material.envMapIntensity = 0.6;
          o.castShadow = false;
        }
      });
      add(s.root);
    }
  }
  // ================= green =================
  const { kinds, bark, leaf } = palms;
  {
    // a coconut plantation in straight rows, as on every airfield island
    const l = [[], [], []],
      step = hi ? 10.5 : 14;
    for (let x = 66; x < 232; x += step)
      for (let z = -340; z < 350; z += step) {
        const e = edge(x, z),
          y = height(x, z);
        if (e < 0.22 || y > 12 || h2(x, z) < 0.09) continue;
        const a = x + spread(0.9),
          b = z + spread(0.9);
        l[Math.floor(rnd() * 3)].push([a, y - 0.15, b, rnd() * 6.28, 0.86 + rnd() * 0.34]);
        sh(a, b, 3.1, 0.5);
      }
    for (let z = -330; z < 340; z += step)
      for (const x of [-104, -104 - step]) {
        const e = edge(x, z),
          y = height(x, z);
        if (e < 0.22 || y > 16 || h2(x, z) < 0.2) continue;
        l[Math.floor(rnd() * 3)].push([x + spread(2), y - 0.15, z + spread(2), rnd() * 6.28, 0.9 + rnd() * 0.4]);
      }
    l.forEach((q, i) =>
      many(kinds[i], [bark, leaf], q, (c, j, t) =>
        c.setHSL(t ? 0.25 : 0.09, t ? 0.12 : 0.1, 0.74 + (h2(j, i + 5) - 0.5) * 0.36),
      ),
    );
  }
  const spots = (n, box2, s0, s1, sink = 0.05) => {
    const o = [];
    for (let i = 0; o.length < n && i < n * 40; i++) {
      const [x0, x1, z0, z1] = box2[Math.floor(rnd() * box2.length)],
        x = x0 + rnd() * (x1 - x0),
        z = z0 + rnd() * (z1 - z0);
      if (isBare(x, z) || edge(x, z) < 0.15) continue;
      const s = s0 + rnd() * (s1 - s0);
      o.push([x, height(x, z) - sink, z, rnd() * 6.28, s, spread(0.05), spread(0.05)]);
    }
    return o;
  };
  // behind the huts, between the tents, and beyond the parked fighters
  const WILD = [
      [-101, -87, -150, 262],
      [-72.5, -64.5, 60, 250],
      [-96, -46, 252, 300],
      [52, 64, -170, 300],
      [24, 60, 262, 340],
      [-60, -24, 306, 372],
      [-90, -40, -150, -104],
    ],
    TIDY = [
      [-52, -48, 76, 250],
      [-73, -65, 72, 246],
      [-46, -36, 100, 126],
    ],
    n = hi ? 1 : 0.35;
  for (const [i, id] of ['palm_b081', 'palm_b082', 'palm_b083'].entries()) {
    const l = [...spots(Math.round(15 * n), WILD, 0.95, 1.5), ...spots(Math.round(5 * n), TIDY, 0.9, 1.25)];
    for (const p of l) sh(p[0], p[2], 2.6, 0.55);
    put(jungle.get(id), l, (c, j) => c.setHSL(0.23, 0.16, 0.82 + h2(j, i) * 0.2));
  }
  for (const [id, a, b, s0, s1] of [
    ['banana_b091', 16, 7, 1.1, 1.9],
    ['banana_b092', 16, 7, 1.1, 1.9],
    ['fern_b051', 30, 8, 1.1, 2.1],
    ['fern_b052', 26, 6, 1.1, 2.1],
    ['fern_b053', 26, 6, 1.1, 2.1],
    ['monstera_b071', 18, 4, 1.2, 2.2],
    ['monstera_b072', 18, 4, 1.2, 2.2],
    ['monstera_b073', 16, 4, 1.2, 2.2],
    ['monstera_b074', 16, 4, 1.2, 2.2],
  ]) {
    const l = [...spots(Math.round(a * n), WILD, s0, s1), ...spots(Math.round(b * n), TIDY, s0 * 0.8, s1 * 0.8)];
    for (const p of l) dark(p[0], p[2], p[4] * 0.9, p[4] * 0.8, 0.5);
    put(jungle.get(id), l);
  }
  for (const id of ['tree1', 'tree2', 'tree3']) {
    const l = [...spots(Math.round(9 * n), WILD, 1.3, 2.3, 0.1), ...spots(Math.round(3 * n), TIDY, 1.0, 1.4, 0.1)];
    for (const p of l) sh(p[0], p[2], 2.4 * p[4], 0.62);
    put(things.get(id), l);
  }
  await nap();
  // grass: three crossed cards with drawn blades, thick beside the strip where the eye is close to the ground
  {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const q = c.getContext('2d');
    for (let i = 0; i < 190; i++) {
      const x = 20 + rnd() * 472,
        h = (90 + rnd() * 150) * (0.55 + 0.45 * Math.sin((x / 512) * PI)),
        b = spread(46),
        w = 2.6 + rnd() * 3.4,
        v = 105 + rnd() * 95,
        y = rnd() < 0.22;
      q.fillStyle = y
        ? `rgb(${(v * 1.08) | 0},${v | 0},${(v * 0.55) | 0})`
        : `rgb(${(v * 0.62) | 0},${v | 0},${(v * 0.34) | 0})`;
      q.beginPath();
      q.moveTo(x - w, 256);
      q.quadraticCurveTo(x - w * 0.4 + b * 0.25, 256 - h * 0.6, x + b, 256 - h);
      q.quadraticCurveTo(x + w * 0.6 + b * 0.25, 256 - h * 0.55, x + w, 256);
      q.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const cards = [0, 1.05, 2.1].map((a) => {
        const g = new THREE.PlaneGeometry(1.5, 0.62);
        g.translate(0, 0.29, 0);
        g.rotateY(a);
        const N = g.attributes.normal;
        for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
        return g;
      }),
      pos = [],
      nor = [],
      uv = [],
      ix = [];
    cards.forEach((g, i) => {
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...g.attributes.uv.array);
      for (const v of g.index.array) ix.push(v + i * 4);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.36, side: 2, roughness: 1, envMapIntensity: 0.5 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = isle.time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float q=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;transformed.x+=sin(uT*2.2+q)*.07*uv.y;transformed.z+=cos(uT*1.7+q)*.05*uv.y;}\n#endif',
        );
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;',
      );
    };
    matte(m);
    const l = [],
      want = hi ? 7600 : 900;
    for (let i = 0; l.length < want && i < want * 12; i++) {
      const s = rnd() < 0.5 ? -1 : 1,
        x = s * (22.4 + rnd() ** 1.7 * 44),
        z = -230 + rnd() * 660;
      if (isBare(x, z, 0.62) || edge(x, z) < 0.3 || n2(x * 0.11 + 4, z * 0.11) < 0.22 + h2(i, 1) * 0.3) continue;
      l.push([x, height(x, z) - 0.03, z, rnd() * 6.28, 0.6 + rnd() * 0.75, 0, 0, 0.7 + rnd() * 0.6]);
    }
    const [o] = many([g], [m], l, (c, j) => c.setHSL(0.13 + h2(j, 3) * 0.07, 0.34, 0.44 + h2(j, 7) * 0.22));
    o.castShadow = false;
    o.receiveShadow = true;
  }
  // where people stand: x, z, which way they face, what they do
  isle.posts = {
    cal: [31.2, 208, -1.35, 'wave'],
    red: [-25.4, 168, 1.35, 'excited'],
    vic: [-25.0, 88, 1.3, 'wave'],
    hank: [-24.2, 90.2, 1.5, 'wait'],
  };
}
