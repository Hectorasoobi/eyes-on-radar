// Makes the body of a crew model heavier: a belly, a broader chest and hips, thicker arms and legs.
// The clothes are moved in the rest pose (arms spread), so every animation of the crew still fits.
import * as THREE from 'three';
const { smoothstep: ss, clamp } = THREE.MathUtils,
  bell = (d, r) => Math.exp(-(d * d) / (r * r));

const ARM = [new THREE.Vector3(0.2, 1.43, -0.025), new THREE.Vector3(0.6, 1.04, 0.05)],
  along = ARM[1].clone().sub(ARM[0]),
  q = new THREE.Vector3();

// Where a point of the clothes moves to. p: position in metres (y up, z forward), k: how heavy.
function swell(p, k, out) {
  const side = Math.sign(p.x) || 1,
    a = Math.abs(p.x),
    trunk = 1 - ss(a, 0.21 + 0.1 * ss(p.y, 1.12, 1.0), 0.27 + 0.1 * ss(p.y, 1.12, 1.0)),
    collar = 1 - ss(p.y, 1.38, 1.47);
  let dx = 0,
    dy = 0,
    dz = 0;
  if (p.y > 0.84) {
    // around the spine: most in front, less at the sides, little at the back
    const r = Math.hypot(p.x, p.z + 0.01) || 1,
      nx = p.x / r,
      nz = (p.z + 0.01) / r,
      belly = bell(p.y - 1.06, p.y > 1.06 ? 0.19 : 0.135),
      chest = bell(p.y - 1.31, 0.1),
      hips = bell(p.y - 0.9, 0.1),
      front = ss(nz, -0.2, 0.9),
      back = ss(-nz, 0.2, 0.9),
      flank = 1 - Math.abs(nz);
    const push =
      belly * (0.092 * front + 0.05 * flank + 0.02 * back) +
      chest * (0.03 * front + 0.022 * flank + 0.012 * back) +
      hips * (0.012 * front + 0.03 * flank + 0.03 * back);
    dx += nx * push * trunk * collar;
    dz += nz * push * trunk * collar;
    dy -= 0.012 * belly * front * trunk; // it hangs a little over the belt
  }
  {
    // legs: around the middle of each one, less on the inside
    const t = ss(p.y, 0.42, 0.7) * (1 - ss(p.y, 0.84, 0.95)),
      lx = a - 0.1,
      r = Math.hypot(lx, p.z) || 1,
      out1 = lx > 0 ? 1 : 0.35;
    dx += side * (lx / r) * 0.02 * t * out1;
    dz += (p.z / r) * 0.02 * t;
  }
  {
    // arms: around the line from the shoulder to the hand
    q.set(a, p.y, p.z).sub(ARM[0]);
    const s = clamp(q.dot(along) / along.lengthSq(), 0, 1),
      w = ss(s, 0.04, 0.16) * (1 - ss(s, 0.62, 0.92)) * ss(a, 0.2, 0.27) * ss(p.y, 0.98, 1.06);
    q.addScaledVector(along, -s);
    const r = q.length() || 1;
    dx += (side * q.x * 0.015 * w) / r;
    dy += (q.y * 0.015 * w) / r;
    dz += (q.z * 0.015 * w) / r;
  }
  return out.set(p.x + dx * k, p.y + dy * k, p.z + dz * k);
}

// root: a freshly loaded crew model in its rest pose. k: 0 as it is, 1 heavy.
export function heavier(root, k) {
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !/body/.test(mesh.material.name)) return;
    const g0 = mesh.geometry,
      g = g0.clone(),
      n = g0.attributes.position.count,
      pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      Q = new THREE.Matrix4()
        .multiplyMatrices(mesh.skeleton.bones[0].matrixWorld, mesh.skeleton.boneInverses[0])
        .multiply(mesh.bindMatrix),
      Qi = Q.clone().invert(),
      NQ = new THREE.Matrix3().getNormalMatrix(Q),
      NQi = new THREE.Matrix3().getNormalMatrix(Qi),
      [v, m, t, b, at, x, y, h] = Array.from({ length: 8 }, () => new THREE.Vector3()),
      E = 0.002;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g0.attributes.position, i).applyMatrix4(Q);
      m.fromBufferAttribute(g0.attributes.normal, i).applyMatrix3(NQ).normalize();
      swell(v, k, at);
      // the surface turns with the push: follow two short steps along it
      t.set(m.y, m.z, m.x).cross(m).normalize();
      b.crossVectors(m, t);
      swell(h.copy(v).addScaledVector(t, E), k, x).sub(at);
      swell(h.copy(v).addScaledVector(b, E), k, y).sub(at);
      x.cross(y).normalize();
      at.applyMatrix4(Qi).toArray(pos, i * 3);
      x.applyMatrix3(NQi)
        .normalize()
        .toArray(nor, i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    mesh.geometry = g;
  });
}
