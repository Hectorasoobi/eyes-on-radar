// The Spitfire's office, dressed: worn grey-green paint with rivets, a black panel, small plates, hoses, a switch box, and the letter from home.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from './fx.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let tN = null;
// Paint is worked out from the place in the cockpit (in metres), not from the picture on the model, so it stays sharp close to the eyes.
function paint(mesh, root) {
  tN ??= noise();
  const to = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld),
    from = to.clone().invert(),
    m = (mesh.material = mesh.material.clone());
  m.color.set(0xffffff);
  m.metalness = 0;
  m.roughness = 1;
  m.envMapIntensity = 0.75;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTo: { value: to }, uFrom: { value: from }, tN: { value: tN } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uTo,uFrom;varying vec3 rP,rN,rX,rY,rZ;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nrP=(uTo*vec4(position,1.)).xyz;rN=normalize(mat3(uTo)*normal);{mat3 K=mat3(modelViewMatrix)*mat3(uFrom);rX=normalize(K[0]);rY=normalize(K[1]);rZ=normalize(K[2]);}',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 rP,rN,rX,rY,rZ;uniform sampler2D tN;float kR,kM;vec3 kN;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{vec3 c=diffuseColor.rgb,a=abs(rN);bool wx=a.x>a.y&&a.x>a.z,wy=!wx&&a.y>a.z;vec2 p=wx?rP.zy:wy?rP.xz:rP.xy;vec3 t1=wx?rZ:rX,t2=wx?rY:wy?rZ:rY;
float n1=texture2D(tN,p*1.3+.21).r,n2=texture2D(tN,p*5.1+.37).r,n3=texture2D(tN,p*21.).g,n4=texture2D(tN,p*vec2(9.,1.6)+.6).r;
float green=smoothstep(.05,.15,c.g-c.r),red=smoothstep(.15,.25,c.r-c.g),warm=smoothstep(.01,.02,c.r-c.g)*(1.-red),fine=smoothstep(.0045,.0012,fwidth(p.x)+fwidth(p.y));
kR=mix(.5,.68,green);kM=0.;kN=vec3(0.);
/* black crackle finish of the instrument panel */ vec3 black=vec3(.019,.02,.022)*(.55+.9*n3);kR=mix(kR,.6+.25*n3,warm);
/* grey-green paint: patchy, greasy where hands and boots go, streaked from the top */ vec3 sage=vec3(.36,.39,.25)*(.5+c.g)*(.92+.16*n2)*mix(1.,.8,smoothstep(.45,.8,n1))*mix(1.,.86,smoothstep(.5,.85,n4))*mix(.5,1.,smoothstep(-.42,.2,rP.y));
/* seams with two rows of rivets */ float L=.17,q=mod(p.x+(wx?.045:.085),L)-.5*L,sd=abs(q)-.0105;vec2 r=vec2(sd,(fract(p.y/.0235)-.5)*.0235);float d=length(r),head=smoothstep(.0033,.0025,d)*fine*green,ring=smoothstep(.0052,.0033,d)*(1.-head)*fine*green,seam=smoothstep(.0013,.0004,abs(q))*fine*green;
kN=(t1*r.x*sign(q)+t2*r.y)*(head*150.);sage*=1.-.45*ring;sage*=1.-.6*seam;sage*=1.-.18*smoothstep(.02,.0,abs(abs(q)-.0105))*n2;
/* chipped paint: bare metal with a dark rim */ float w=n2*.5+texture2D(tN,p*33.+.11).r*.5+.07*smoothstep(-.24,-.38,rP.y),rim=smoothstep(.755,.77,w)*green,chip=smoothstep(.785,.8,w)*green;sage=mix(sage,vec3(.1,.095,.06),rim*.6);sage=mix(sage,vec3(.34,.33,.31),chip);kR=mix(kR,.45,chip);kM=chip*.5;
c=mix(dot(c,vec3(.33))*vec3(.84,.8,.72),sage,green);c=mix(c,black,warm);c=mix(c,vec3(.55,.025,.015),red);diffuseColor.rgb=c;}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+kN);');
  };
  m.customProgramCacheKey = () => 'office-paint';
  m.needsUpdate = true;
  return m;
}
// Small plates. Each: text lines, x, y, z, width in metres, ground colour, ink, tilt.
const PLATES = [
  [['AIR PRESSURE'], 0.193, 0.2755, 1.1312, 0.05],
  [['MAIN TANK'], 0.248, 0.19, 1.1312, 0.04],
  [['OXYGEN'], 0.227, 0.1135, 1.1312, 0.032],
  [['ENGINE SPEED'], -0.189, 0.3205, 1.1374, 0.052],
  [['BOOST'], -0.24, 0.2535, 1.1374, 0.028],
  [['OIL PRESS.'], -0.2065, 0.1725, 1.1374, 0.036],
  [['OIL TEMP.'], -0.279, 0.1725, 1.1374, 0.034],
  [['RADIATOR'], -0.242, 0.1045, 1.1384, 0.036],
  [
    ['NO COFFEE', 'IN THE COCKPIT', 'By order of the Captain'],
    0.127,
    0.1325,
    1.1312,
    0.076,
    '#b8a06a',
    '#17130c',
    0.02,
  ],
  [['FUEL'], -0.13, 0.0335, 1.0735, 0.026],
  [['MAGNETOS'], -0.1365, 0.1125, 1.1252, 0.036],
  [['STARTER'], -0.0845, 0.1125, 1.1252, 0.032],
  [['DIVING LIMIT', '450 M.P.H.'], 0.118, 0.4, 1.1312, 0.05, '#8f1d14', '#f3ead6', 0.02],
];
function plates(g) {
  const S = 1024,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const k = c.getContext('2d'),
    geos = [];
  k.fillStyle = '#111';
  k.fillRect(0, 0, S, S);
  let x = 0,
    y = 0,
    rowH = 0;
  const px = 5200; // picture points per metre
  for (const [lines, X, Y, Z, w, bg = '#101113', ink = '#e9e2cc', tilt = 0] of PLATES) {
    const W = Math.round(w * px),
      n = lines.length,
      big = lines.length > 2,
      fs = (t) => {
        k.font = `600 100px "Barlow Condensed", Arial`;
        return Math.min(((W * 0.88) / k.measureText(t).width) * 100, big ? 62 : 46);
      },
      sizes = lines.map(fs),
      H = Math.round(sizes.reduce((a, b) => a + b * 1.12, 0) + 20);
    if (x + W + 4 > S) {
      x = 0;
      y += rowH + 4;
      rowH = 0;
    }
    rowH = Math.max(rowH, H);
    k.fillStyle = bg;
    k.fillRect(x, y, W, H);
    const sh = k.createLinearGradient(x, y, x, y + H);
    sh.addColorStop(0, 'rgba(255,255,255,.12)');
    sh.addColorStop(1, 'rgba(0,0,0,.22)');
    k.fillStyle = sh;
    k.fillRect(x, y, W, H);
    k.strokeStyle = ink;
    k.globalAlpha = 0.55;
    k.lineWidth = 2;
    k.strokeRect(x + 5, y + 5, W - 10, H - 10);
    k.globalAlpha = 1;
    k.fillStyle = ink;
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    let ty = y + 10;
    lines.forEach((t, i) => {
      k.font = `600 ${sizes[i]}px "Barlow Condensed", Arial`;
      ty += sizes[i] * 0.56;
      k.fillText(t, x + W / 2, ty + sizes[i] * 0.06);
      ty += sizes[i] * 0.56;
    });
    if (big)
      for (const [a, b] of [
        [14, 14],
        [W - 14, 14],
        [14, H - 14],
        [W - 14, H - 14],
      ]) {
        k.beginPath();
        k.arc(x + a, y + b, 6, 0, 7);
        k.fillStyle = '#5d5233';
        k.fill();
      }
    const q = new THREE.PlaneGeometry(w, (w * H) / W),
      uv = q.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * W) / S, 1 - (y + (1 - uv.getY(i)) * H) / S);
    q.rotateZ(tilt);
    q.rotateY(Math.PI);
    q.translate(X, Y, Z);
    geos.push(q);
    x += W + 4;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(
    mergeGeometries(geos),
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.05 }),
  );
  m.receiveShadow = true;
  g.add(m);
  return m;
}
// The letter from S1, folded once and pushed behind the edge of the gunsight mount.
function letter(g) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 288;
  const k = c.getContext('2d');
  k.fillStyle = '#e9dfc4';
  k.fillRect(0, 0, 384, 288);
  for (let i = 0; i < 1800; i++) {
    k.fillStyle = `rgba(${110 + Math.random() * 60},${85 + Math.random() * 50},45,${Math.random() * 0.05})`;
    k.fillRect(Math.random() * 384, Math.random() * 288, 1 + Math.random() * 7, 1 + Math.random() * 3);
  }
  k.fillStyle = '#27324f';
  k.font = 'italic 34px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive';
  k.fillText('My dear Lieutenant,', 24, 56);
  k.strokeStyle = '#27324f';
  k.lineWidth = 1.7;
  let s = 9;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 92; y < 250; y += 25) {
    let x = 24;
    const end = y > 225 ? 190 : 350;
    while (x < end) {
      const L = 14 + r() * 40;
      k.beginPath();
      k.moveTo(x, y);
      for (let u = 0; u < L; u += 4) k.lineTo(x + u + 2, y + (r() - 0.55) * 11);
      k.stroke();
      x += L + 9;
    }
  }
  k.strokeStyle = 'rgba(90,70,30,.35)';
  k.lineWidth = 3;
  k.beginPath();
  k.moveTo(0, 146);
  k.lineTo(384, 141);
  k.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const q = new THREE.PlaneGeometry(0.076, 0.057, 8, 8),
    p = q.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.038,
      y = p.getY(i) / 0.0285;
    p.setZ(i, 0.0035 * Math.abs(y) + 0.004 * Math.max(0, x) ** 3 * Math.max(0, y + 0.3));
  }
  q.computeVertexNormals();
  const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: 2 }));
  m.rotation.set(0, Math.PI, 0.16);
  m.position.set(-0.108, 0.424, 1.127);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
// Hoses and cables along both walls, a box of switches on the right.
function fittings(g) {
  const tube = (pts, r, seg = 60) =>
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, 9),
    rib = document.createElement('canvas');
  rib.width = 8;
  rib.height = 8;
  {
    const k = rib.getContext('2d');
    k.fillStyle = '#4b4a45';
    k.fillRect(0, 0, 8, 8);
    k.fillStyle = '#1b1a18';
    k.fillRect(0, 0, 3, 8);
  }
  const rt = new THREE.CanvasTexture(rib);
  rt.colorSpace = THREE.SRGBColorSpace;
  rt.wrapS = rt.wrapT = THREE.RepeatWrapping;
  rt.repeat.set(110, 1);
  rt.anisotropy = 4;
  const add = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    },
    std = (o) => new THREE.MeshStandardMaterial(o);
  add(
    mergeGeometries([
      tube(
        [
          [-0.268, 0.09, 1.1],
          [-0.318, 0.02, 1.02],
          [-0.362, 0.005, 0.9],
          [-0.379, 0.035, 0.75],
          [-0.379, 0.06, 0.58],
          [-0.372, 0.02, 0.36],
        ],
        0.0125,
        90,
      ),
    ]),
    std({ map: rt, roughness: 0.85 }),
  );
  add(
    mergeGeometries([
      tube(
        [
          [-0.29, 0.2, 1.11],
          [-0.322, 0.13, 1.0],
          [-0.366, 0.11, 0.88],
          [-0.383, 0.105, 0.7],
          [-0.383, 0.1, 0.5],
          [-0.38, 0.1, 0.34],
        ],
        0.0045,
      ),
      tube(
        [
          [-0.285, 0.205, 1.11],
          [-0.32, 0.145, 1.0],
          [-0.362, 0.127, 0.88],
          [-0.38, 0.12, 0.7],
          [-0.381, 0.112, 0.5],
          [-0.379, 0.115, 0.34],
        ],
        0.0035,
      ),
      tube(
        [
          [0.29, 0.19, 1.11],
          [0.33, 0.1, 1.02],
          [0.372, 0.06, 0.9],
          [0.384, 0.07, 0.7],
          [0.384, 0.09, 0.5],
          [0.38, 0.1, 0.34],
        ],
        0.005,
      ),
      tube(
        [
          [0.286, 0.16, 1.11],
          [0.33, 0.075, 1.02],
          [0.37, 0.042, 0.9],
          [0.384, 0.05, 0.7],
          [0.384, 0.072, 0.5],
          [0.38, 0.08, 0.34],
        ],
        0.0036,
      ),
    ]),
    std({ color: 0x141414, roughness: 0.55 }),
  );
  add(
    mergeGeometries([
      tube(
        [
          [0.28, 0.12, 1.11],
          [0.31, 0.03, 1.04],
          [0.352, -0.03, 0.93],
          [0.383, -0.02, 0.76],
          [0.384, 0.0, 0.56],
          [0.38, 0.0, 0.34],
        ],
        0.0042,
      ),
    ]),
    std({ color: 0xa8643a, roughness: 0.32, metalness: 0.9 }),
  );
  // switch box, tilted with the wall
  const box = new THREE.Group();
  box.position.set(-0.316, 0.186, 0.79);
  box.rotation.set(0, Math.PI / 2, 0);
  box.rotateX(-0.5);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.03), std({ color: 0x17181a, roughness: 0.6 }));
  body.castShadow = body.receiveShadow = true;
  box.add(body);
  const lv = [],
    base = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.056 + i * 0.028,
      up = i !== 3;
    base.push(new THREE.CylinderGeometry(0.0062, 0.0062, 0.006, 14).rotateX(Math.PI / 2).translate(x, -0.012, 0.018));
    lv.push(
      new THREE.CylinderGeometry(0.0028, 0.0019, 0.02, 10)
        .translate(0, 0.01, 0)
        .rotateX(up ? 0.95 : 2.1)
        .translate(x, -0.012, 0.018),
    );
  }
  box.add(new THREE.Mesh(mergeGeometries([...lv, ...base]), std({ color: 0xb9bcbf, roughness: 0.3, metalness: 1 })));
  const c = document.createElement('canvas');
  c.width = 600;
  c.height = 110;
  const k = c.getContext('2d');
  k.fillStyle = '#17181a';
  k.fillRect(0, 0, 600, 110);
  k.fillStyle = '#e9e2cc';
  k.textAlign = 'center';
  k.font = '600 27px "Barlow Condensed", Arial';
  [
    ['NAV.', 'LIGHTS'],
    ['PITOT', 'HEAD'],
    ['LANDING', 'LAMP'],
    ['RECOG.', 'LIGHT'],
    ['GUN', 'CAMERA'],
  ].forEach(([a, b], i) => {
    const x = 300 + (-0.056 + i * 0.028) * 4000;
    k.fillText(a, x, 42);
    k.fillText(b, x, 70);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.0275), std({ map: t, roughness: 0.6 }));
  pl.position.set(0, 0.017, 0.0156);
  box.add(pl);
  g.add(box);
}
// What it takes to start her: a fuel cock under the panel, two magneto switches and the starter button.
function starter(g, sp) {
  const std = (o) => new THREE.MeshStandardMaterial(o),
    steel = std({ color: 0xc2c5c8, roughness: 0.28, metalness: 1 }),
    red = std({ color: 0xb01c10, roughness: 0.4 }),
    black = std({ color: 0x17181a, roughness: 0.55 }),
    add = (geo, mat, to = g) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      to.add(m);
      return m;
    };
  add(new THREE.BoxGeometry(0.1, 0.062, 0.02).translate(-0.111, 0.132, 1.1354), black);
  add(new THREE.BoxGeometry(0.056, 0.05, 0.02).translate(-0.13, 0.055, 1.0835), black);
  const lever = (x, y, z) => {
      const h = new THREE.Group();
      h.position.set(x, y, z);
      g.add(h);
      return h;
    },
    fuel = lever(-0.13, 0.062, 1.073),
    mag = lever(-0.1365, 0.138, 1.1254),
    start = lever(-0.0845, 0.138, 1.1254);
  add(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 18).rotateX(Math.PI / 2), steel, fuel);
  add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.036, 10).translate(0, 0.018, -0.006), steel, fuel);
  add(new THREE.SphereGeometry(0.0085, 16, 12).translate(0, 0.039, -0.006), red, fuel);
  for (const x of [-0.011, 0.011]) {
    add(
      new THREE.CylinderGeometry(0.0058, 0.0058, 0.005, 16).rotateX(Math.PI / 2).translate(-0.1365 + x, 0.138, 1.1244),
      steel,
    );
    add(new THREE.CylinderGeometry(0.0034, 0.0021, 0.021, 10).translate(x, 0.0105, 0), steel, mag);
  }
  add(new THREE.TorusGeometry(0.0125, 0.0024, 8, 24).translate(-0.0845, 0.138, 1.1246), steel);
  add(new THREE.CylinderGeometry(0.0098, 0.0098, 0.012, 22).rotateX(Math.PI / 2).translate(0, 0, -0.002), red, start);
  sp.knobs = {
    fuel,
    mag,
    start,
    reset() {
      fuel.rotation.set(0, 0, 1.45);
      mag.rotation.set(0.62 - Math.PI, 0, 0);
      start.position.z = 1.1254;
    },
    fuelK(k) {
      fuel.rotation.z = 1.45 * (1 - k);
    },
    magK(k) {
      mag.rotation.x = 0.62 - Math.PI + (Math.PI - 1.24) * k;
    },
    push(k) {
      start.position.z = 1.1254 + 0.006 * k;
    },
  };
  sp.knobs.reset();
}
export async function dress(sp) {
  const { root, part } = sp;
  root.updateMatrixWorld(true);
  await document.fonts?.load('600 40px "Barlow Condensed"').catch(() => {});
  for (const n of ['cockpit', 'stick']) if (part[n]?.isMesh) paint(part[n], root);
  const g = new THREE.Group();
  plates(g);
  letter(g);
  fittings(g);
  starter(g, sp);
  root.add(g);
  return g;
}
