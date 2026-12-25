// The player's own body: posed by hand (lie, sit, stand), arms reach with two-bone IK.
import * as THREE from 'three';
import { spawn, clipsFrom, mixers } from '../core/loader.js';
import { crewMaterial, crewUniforms } from '../ship/crew.js';
import { createArms } from './arm.js';
import { glove } from './glove.js';
const X = new THREE.Vector3(1, 0, 0),
  Yv = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1),
  a = new THREE.Vector3(),
  b = new THREE.Vector3(),
  c3 = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  m = new THREE.Matrix4();
export async function createBody(who = 'eddie') {
  const [c, clips] = await Promise.all([spawn('crew/' + who), clipsFrom('crew/clips')]),
    root = new THREE.Group(),
    u = crewUniforms(),
    bone = {},
    base = new Map();
  root.add(c.root);
  c.root.traverse((o) => {
    if (o.isMesh) {
      o.material = crewMaterial(o.material, u);
      o.castShadow = false;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  const before = new Set(mixers);
  c.play('idle', { clips, fade: 0 });
  for (const x of mixers)
    if (!before.has(x)) {
      x.update(0.4);
      x.stopAllAction && x.uncacheRoot;
      mixers.delete(x);
    }
  c.root.updateMatrixWorld(true);
  /* in this skeleton the arms hang on the neck; they belong to the chest, so that the neck can be hidden */ {
    const get = (n) => c.root.getObjectByName('Bip01_' + n),
      chest = get('Spine2');
    for (const n of ['L_Clavicle', 'R_Clavicle']) if (get(n)) chest.attach(get(n));
  }
  c.root.traverse((o) => {
    if (/^Bip01/.test(o.name)) {
      bone[o.name.replace('Bip01_', '')] = o;
      base.set(o, [o.position.clone(), o.quaternion.clone()]);
    }
  });
  const arms = createArms(bone, base),
    { frame, sign } = arms;
  c.root.traverse((o) => {
    if (o.isSkinnedMesh) glove(o, frame, u);
  });
  const reset = () => {
    for (const [o, [p, r]] of base) {
      o.position.copy(p);
      o.quaternion.copy(r);
    }
    bone.Head.scale.setScalar(0.001);
    bone.Neck.scale.setScalar(1);
  };
  // rotate a bone about an axis given in body space
  const turn = (name, axis, ang) => {
    const o = bone[name];
    if (!o || !ang) return;
    root.getWorldQuaternion(q1);
    o.parent.getWorldQuaternion(q2);
    q2.premultiply(q1.invert());
    q.setFromAxisAngle(axis, ang);
    o.quaternion.premultiply(q2.clone().invert().multiply(q).multiply(q2));
    o.updateWorldMatrix(false, true);
  };
  const body = {
    root,
    bone,
    u,
    turn,
    reset,
    mats: c,
    pose: { x: 0, y: 0, z: 0, yaw: 0, lean: 0, hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, bend: 0, spread: 0, neck: 0 },
    apply(p = body.pose) {
      reset();
      root.quaternion.setFromAxisAngle(Yv, p.yaw).multiply(q.setFromAxisAngle(X, -p.lean));
      root.position.set(p.x, p.y, p.z).sub(a.set(0, 0.895, 0).applyQuaternion(root.quaternion));
      root.updateMatrixWorld(true);
      for (const k of ['Spine1', 'Spine2']) turn(k, X, (p.bend || 0) / 2);
      turn('Neck', X, p.neck || 0);
      for (const [s, k] of [
        ['L', 1],
        ['R', -1],
      ]) {
        turn(`${s}_Thigh`, X, -(p['hip' + s] || 0));
        if (p.spread) turn(`${s}_Thigh`, Z, k * p.spread);
        turn(`${s}_Calf`, X, p['knee' + s] || 0);
        if (p.toe) turn(`${s}_Foot`, X, p.toe);
      }
    },
    // Put a hand at a world point (see arm.js).
    reach: arms.reach,
    fingers: arms.fingers,
    grip: arms.grip,
    sign,
    eye(out) {
      bone.Head.getWorldPosition(out);
      bone.Neck.getWorldQuaternion(q);
      return out
        .addScaledVector(a.set(1, 0, 0).applyQuaternion(q), 0.085)
        .addScaledVector(a.set(0, 1, 0).applyQuaternion(q), 0.095);
    },
    light(ship, room, L) {
      u.uAmb.value.set(...ship.probe(bone.Spine2.getWorldPosition(a), 1.7));
      if (L) u.uKey.value.set(...L).normalize();
      c.root.traverse((o) => {
        if (o.isMesh) {
          o.material.envMap = ship.envs[room];
          o.material.needsUpdate = true;
        }
      });
    },
  };
  reset();
  return body;
}
