// Arms of a Rocketbox skeleton: puts a hand at a point in the world, with elbow, palm and fingers where they belong.
import * as THREE from 'three';
const Z = new THREE.Vector3(0, 0, 1),
  Y = new THREE.Vector3(0, 1, 0),
  a = new THREE.Vector3(),
  b = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  m = new THREE.Matrix4(),
  DOWN = new THREE.Vector3(0, -1, 0),
  UPPER = 0.286,
  FORE = 0.271;
const aim = (o, from, to) => {
  q.setFromUnitVectors(from.normalize(), to.normalize());
  o.getWorldQuaternion(q1);
  q1.premultiply(q);
  o.parent.getWorldQuaternion(q2);
  o.quaternion.copy(q2.invert().multiply(q1));
  o.updateWorldMatrix(false, true);
};
export function createArms(bone, base = new Map()) {
  // hand frames: direction of the fingers and of the palm, in hand space; sign: which way the fingers bend
  const frame = {},
    sign = {},
    side = {};
  for (const s of ['L', 'R']) {
    const f1 = bone[`${s}_Finger1`].position,
      f4 = bone[`${s}_Finger4`].position,
      dir = f1.clone().add(f4).normalize(),
      lat = f4.clone().sub(f1).normalize(),
      n = dir
        .clone()
        .cross(lat)
        .normalize()
        .multiplyScalar(s === 'L' ? -1 : 1);
    lat.crossVectors(dir, n).normalize();
    frame[s] = new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(dir, n, lat));
    const f = bone[`${s}_Finger2`],
      t = bone[`${s}_Finger21`],
      r = f.quaternion.clone(),
      H = bone[`${s}_Hand`],
      at = (k) => {
        f.quaternion.copy(r).multiply(q.setFromAxisAngle(Z, k));
        f.updateWorldMatrix(true, true);
        return H.worldToLocal(t.getWorldPosition(new THREE.Vector3())).dot(n);
      };
    const up = at(0.8),
      dn = at(-0.8);
    f.quaternion.copy(r);
    f.updateWorldMatrix(true, true);
    sign[s] = up > dn ? 1 : -1;
    for (let i = 0; i < 5; i++)
      for (const j of ['', '1', '2']) {
        const o = bone[`${s}_Finger${i}${j}`];
        if (o && !base.has(o)) base.set(o, [o.position.clone(), o.quaternion.clone()]);
      }
    // which way a turn about the finger's own y axis moves it sideways
    f.quaternion.copy(r).multiply(q.setFromAxisAngle(Y, 0.4));
    f.updateWorldMatrix(true, true);
    side[s] = H.worldToLocal(t.getWorldPosition(new THREE.Vector3())).sub(f.position).dot(lat) > 0 ? 1 : -1;
    side[s] *= Math.sign(f4.clone().sub(f1).dot(lat)) || 1;
    f.quaternion.copy(r);
    f.updateWorldMatrix(true, true);
  }
  // loose: 0 all fingers alike (a grip), 1 an open hand at ease, the fingers a little apart and each one bent a little more than the last
  const fingers = (s, curl, loose = 0) => {
    for (let i = 0; i < 5; i++)
      for (const j of ['', '1', '2']) {
        const o = bone[`${s}_Finger${i}${j}`];
        if (!o) continue;
        const r = base.get(o)[1],
          k = i === 0 ? curl * (j ? 0.55 : 0.25) : curl * (j ? 1.35 : 1.0);
        o.quaternion.copy(r);
        if (loose && i && !j) o.quaternion.multiply(q.setFromAxisAngle(Y, side[s] * loose * (i - 2.3) * 0.085));
        if (loose && !i && !j) o.quaternion.multiply(q.setFromAxisAngle(Y, side[s] * loose * -0.12));
        o.quaternion.multiply(q.setFromAxisAngle(Z, sign[s] * (k + loose * [0.02, 0.03, 0.07, 0.11, 0.17][i])));
      }
  };
  // target: where the wrist goes. pole: where the elbow points. dir/palm: hand orientation. curl: 0 open, 1 fist. k: 0 leaves the arm as it is, 1 is all the way there.
  const reach = (
    s,
    target,
    { pole = null, dir = null, palm = null, curl = 0.35, k = 1, stretch = 1, loose = 0 } = {},
  ) => {
    const U = bone[`${s}_UpperArm`],
      F = bone[`${s}_Forearm`],
      H = bone[`${s}_Hand`],
      sh = U.getWorldPosition(new THREE.Vector3()),
      T = H.getWorldPosition(new THREE.Vector3()).lerp(target, k),
      d = T.clone().sub(sh),
      len = d.length(),
      e = Math.max(1, Math.min(stretch, len / (UPPER + FORE - 0.012))),
      l1 = UPPER * e,
      l2 = FORE * e,
      L = Math.min(len, l1 + l2 - 0.004);
    if (e > 1) {
      F.position.multiplyScalar(e);
      H.position.multiplyScalar(e);
      F.updateWorldMatrix(true, true);
    }
    /* the player's arms may grow a little: nobody sees it from inside */ d.normalize();
    const x = (L * L + l1 * l1 - l2 * l2) / (2 * L),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      P = (pole ?? DOWN).clone();
    P.addScaledVector(d, -P.dot(d)).normalize();
    const E = sh.clone().addScaledVector(d, x).addScaledVector(P, h),
      W = sh.clone().addScaledVector(d, L);
    F.getWorldPosition(a);
    aim(U, a.clone().sub(sh), E.clone().sub(sh));
    F.getWorldPosition(a);
    H.getWorldPosition(b);
    aim(F, b.clone().sub(a), W.sub(a));
    if (dir) {
      const D = dir.clone().normalize(),
        N = palm.clone().addScaledVector(D, -palm.dot(D)).normalize(),
        Lt = D.clone().cross(N).normalize();
      q.setFromRotationMatrix(m.makeBasis(D, N, Lt)).multiply(q1.copy(frame[s]).invert());
      H.parent.getWorldQuaternion(q2);
      q.premultiply(q2.invert());
      H.quaternion.slerp(q, k);
    }
    fingers(s, curl, loose);
    H.updateWorldMatrix(false, true);
    return H.getWorldPosition(new THREE.Vector3());
  };
  // The wrist position that puts the middle of a closed hand at a point.
  const grip = (point, dir, palm) => point.clone().addScaledVector(dir, -0.085).addScaledVector(palm, -0.03);
  return { frame, sign, reach, fingers, grip };
}
