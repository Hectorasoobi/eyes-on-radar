// The blanket: a ready-made animation (tools/blanket/bake.js) of a sheet that lies on the sleeper and is thrown back by hand. No physics here.
import * as THREE from 'three';
import { crewMaterial, crewUniforms } from '../ship/crew.js';
import { unzip } from '../core/loader.js';
import { Y } from '../ship/plan.js';
let wool = null;
export function woolTexture() {
  if (wool) return wool;
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#56636d';
  g.fillRect(0, 0, 768, 1024);
  g.fillStyle = '#c9c0a6';
  g.fillRect(0, 96, 768, 30);
  g.fillRect(0, 142, 768, 8);
  g.fillRect(0, 898, 768, 30);
  g.fillStyle = '#d2cab2';
  g.font = '700 120px Georgia';
  g.textAlign = 'center';
  g.save();
  g.translate(384, 560);
  g.fillText('U. S. N.', 0, 0);
  g.restore();
  g.strokeStyle = 'rgba(30,36,42,.75)';
  g.lineWidth = 9;
  g.strokeRect(9, 9, 750, 1006);
  g.strokeStyle = 'rgba(205,198,178,.8)';
  g.lineWidth = 3;
  for (let y = 10; y < 1020; y += 15) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(17, y);
    g.moveTo(751, y);
    g.lineTo(768, y);
    g.stroke();
  }
  for (let x = 10; x < 764; x += 15) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 17);
    g.moveTo(x, 1007);
    g.lineTo(x, 1024);
    g.stroke();
  }
  const d = g.getImageData(0, 0, 768, 1024);
  for (let i = 0; i < d.data.length; i += 4) {
    const x = (i / 4) % 768,
      y = (i / 4 / 768) | 0,
      k = (Math.random() - 0.5) * 34 + ((x % 3 === 0) !== (y % 3 === 0) ? 7 : -6);
    for (let j = 0; j < 3; j++) d.data[i + j] += k;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (wool = t);
}
export async function createBlanket() {
  const zip = new Uint8Array(await unzip('models/blanket.glz')),
    H = zip.length / 2,
    raw = new Uint8Array(zip.length);
  for (let i = 0; i < H; i++) {
    raw[i * 2] = zip[i];
    raw[i * 2 + 1] = zip[H + i];
  }
  const D = new Int16Array(raw.buffer),
    [nx, ny, fps, M] = D,
    n = nx * ny,
    O = [3.2, Y.A, 6.8],
    X = [];
  {
    const v = new Float32Array(n * 3);
    for (let f = 0; f < M; f++) {
      for (let c = 0; c < 3; c++) for (let k = 0; k < n; k++) v[k * 3 + c] += D[4 + f * n * 3 + c * n + k];
      X.push(Float32Array.from(v, (q, i) => q / 5000 + O[i % 3]));
    }
  }
  // What you see is a sheet twice as fine, laid smoothly through the recorded points.
  const fx = nx * 2 - 1,
    fy = ny * 2 - 1,
    geo = new THREE.PlaneGeometry(1, 1, fx - 1, fy - 1),
    Q = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    A = new Float32Array(n * 3);
  const u = crewUniforms(),
    mesh = new THREE.Mesh(
      geo,
      crewMaterial(new THREE.MeshStandardMaterial({ map: woolTexture(), roughness: 1, side: THREE.DoubleSide }), u),
    );
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  let now = -1;
  const mid = (a, b, c, d) => (b + c) * 0.5625 - (a + d) * 0.0625;
  return {
    mesh,
    u,
    length: (M - 1) / fps,
    at(t) {
      t = Math.max(0, Math.min((M - 1) / fps, t));
      if (t === now) return;
      now = t;
      const f = Math.min(M - 2, Math.floor(t * fps)),
        k = t * fps - f,
        a = X[f],
        b = X[f + 1];
      for (let i = 0; i < A.length; i++) A[i] = a[i] + (b[i] - a[i]) * k;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < fx; i++) {
          const h = i >> 1,
            o = (j * 2 * fx + i) * 3,
            r = j * nx;
          for (let c = 0; c < 3; c++)
            Q[o + c] =
              i & 1
                ? mid(
                    A[(r + Math.max(0, h - 1)) * 3 + c],
                    A[(r + h) * 3 + c],
                    A[(r + h + 1) * 3 + c],
                    A[(r + Math.min(nx - 1, h + 2)) * 3 + c],
                  )
                : A[(r + h) * 3 + c];
        }
      for (let j = 1; j < fy; j += 2)
        for (let i = 0; i < fx; i++)
          for (let c = 0; c < 3; c++) {
            const g = (q) => Q[(Math.max(0, Math.min(fy - 1, q)) * fx + i) * 3 + c];
            Q[(j * fx + i) * 3 + c] = mid(g(j - 3), g(j - 1), g(j + 1), g(j + 3));
          }
      for (let j = 0; j < fy; j++)
        for (let i = 0; i < fx; i++) {
          const l = (j * fx + Math.max(0, i - 1)) * 3,
            r = (j * fx + Math.min(fx - 1, i + 1)) * 3,
            o = (Math.max(0, j - 1) * fx + i) * 3,
            d = (Math.min(fy - 1, j + 1) * fx + i) * 3,
            ax = Q[r] - Q[l],
            ay = Q[r + 1] - Q[l + 1],
            az = Q[r + 2] - Q[l + 2],
            bx = Q[d] - Q[o],
            by = Q[d + 1] - Q[o + 1],
            bz = Q[d + 2] - Q[o + 2],
            x = by * az - bz * ay,
            y = bz * ax - bx * az,
            z = bx * ay - by * ax,
            s = Math.hypot(x, y, z) || 1,
            m = (j * fx + i) * 3;
          N[m] = x / s;
          N[m + 1] = y / s;
          N[m + 2] = z / s;
        }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    },
  };
}
