// Scene 1: waking up in the lower bunk. Everything here is a timeline, so it can be scrubbed and skipped.
import * as THREE from 'three';
import { createBody } from './body.js';
import { createBlanket } from './cloth.js';
import { Y } from '../ship/plan.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  F = Y.A,
  BED = F + 0.545,
  HP = Math.PI / 2,
  sm = (t) => t * t * (3 - 2 * t);
// keys: [time, ...values]; smooth between them
const track = (keys, t) => {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++)
    if (t < keys[i][0]) {
      const a = keys[i - 1],
        b = keys[i],
        k = sm((t - a[0]) / (b[0] - a[0]));
      return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
    }
  return keys.at(-1).slice(1);
};
export const LENGTH = 6.6,
  GRAB = [0.6, 2.12]; // the fist holds the hem of the blanket from .. to
// Changing anything up to second 4.9 changes what the blanket lies on: run `npm run blanket` afterwards.
const POSE = {
  // x, y, z of the pelvis | yaw | lean back | hips | knees | bend
  p: [
    [0, 3.4, BED + 0.118, 6.95],
    [0.9, 3.4, BED + 0.118, 6.95],
    [2.3, 3.38, BED + 0.11, 6.93],
    [3.5, 3.3, BED + 0.1, 6.66],
    [4.5, 3.28, BED + 0.1, 6.6],
    [5.3, 3.25, BED + 0.24, 6.3],
    [6.3, 3.22, F + 0.9, 5.98],
  ],
  a: [
    [0, -HP, 1.5, 0.04, 0.05, -0.02],
    [0.8, -HP, 1.4, 0.14, 0.05, 0.05],
    [1.5, -HP, 0.9, 0.68, 0.14, 0.26],
    [2.15, -HP, 0.46, 1.16, 0.26, 0.34],
    [2.75, -2.05, 0.26, 1.56, 0.62, 0.26],
    [3.5, -Math.PI, 0.02, 1.42, 1.32, 0.12],
    [4.5, -Math.PI, -0.18, 1.35, 1.45, 0.2],
    [5.3, -Math.PI, -0.62, 1.7, 1.3, 0.1],
    [6.3, -Math.PI, 0, 0.0, 0.0, 0],
  ],
  // where the eyes look, and how far the head is still on its side
  look: [
    [0, 3.75, F + 1.62, 5.95, 0.62],
    [0.7, 3.2, F + 0.72, 6.75, 0.5],
    [2.2, 2.5, F + 0.5, 6.7, 0.16],
    [3.3, 3.0, F + 0.35, 5.6, 0.06],
    [4.0, 3.25, F + 0.1, 5.95, 0],
    [4.9, 2.6, F + 1.2, 4.6, 0],
    [6.4, 2.75, F + 1.55, 4.0, 0],
  ],
  hand: [
    [0, 3.72, BED + 0.33, 6.72],
    [0.6, 3.86, BED + 0.34, 6.72],
    [1.0, 3.7, BED + 0.52, 6.68],
    [1.5, 3.32, BED + 0.56, 6.72],
    [2.0, 2.98, BED + 0.44, 6.86],
    [2.3, 2.92, BED + 0.4, 6.8],
    [2.7, 3.3, BED + 0.2, 6.6],
  ],
};
export async function createWake(ship, scene) {
  const [body, blanket] = await Promise.all([createBody('eddie'), createBlanket()]);
  scene.add(body.root, blanket.mesh);
  const eye = V(0, 0, 0),
    up = V(0, 1, 0),
    look = V(0, 0, 0),
    M = new THREE.Matrix4();
  const pose = (t) => {
    const p = track(POSE.p, t),
      a = track(POSE.a, t);
    Object.assign(body.pose, {
      x: p[0],
      y: p[1],
      z: p[2],
      yaw: a[0],
      lean: a[1],
      hipL: a[2] + (t > 2.2 && t < 3.4 ? 0.12 * Math.sin(((t - 2.2) / 1.2) * Math.PI) : 0),
      hipR: a[2],
      kneeL: a[3] + 0.06,
      kneeR: a[3],
      bend: a[4],
      spread: 0.05,
      neck: t < 1 ? 0.3 : 0.1,
    });
    body.apply();
    const h = track(POSE.hand, t),
      hold = t < 2.45 ? 1 : Math.max(0, 1 - (t - 2.45) / 0.45);
    if (hold > 0)
      body.reach('R', V(...h), {
        pole: V(0.3, -0.4, -1),
        dir: V(-0.65, t < 0.8 ? -0.25 : -0.1, -0.35),
        palm: V(0.1, -1, 0.15),
        curl:
          t < 0.35
            ? 0.3
            : t < 0.6
              ? 0.3 + (t - 0.35) * 3.4
              : t < GRAB[1]
                ? 1.15
                : Math.max(0.25, 1.15 - (t - GRAB[1]) * 5),
        k: hold,
      });
    if (t < 2.4)
      body.reach('L', V(3.62, BED + 0.29, 7.02), {
        pole: V(0.2, -0.5, 1),
        dir: V(-0.5, -0.1, -0.7),
        palm: V(0, -1, 0),
        curl: 0.5,
        k: t < 1.2 ? 1 : Math.max(0, (2 - t) / 0.8),
      });
    else {
      const k = Math.min(1, (t - 2.4) / 0.7) * (t > 5 ? Math.max(0, 1 - (t - 5) / 0.6) : 1);
      if (k > 0)
        for (const s of ['L', 'R'])
          body.reach(s, V(s === 'L' ? 3.02 : 3.56, BED + 0.035, 6.66), {
            pole: V(s === 'L' ? -1 : 1, 0, 0.6),
            dir: V(s === 'L' ? -0.25 : 0.25, -0.2, -1),
            palm: V(0, -1, 0),
            curl: 0.15,
            k,
          });
    }
  };
  const api = {
    body,
    blanket,
    pose,
    GRAB,
    t: 0,
    start() {
      pose(0);
      blanket.at(0);
      body.light(ship, 'cabin', [-0.3, 0.8, -0.8]);
      blanket.u.uAmb.value.copy(body.u.uAmb.value).multiplyScalar(1.05);
      blanket.u.uKey.value.set(-0.3, 1, -0.7).normalize();
      blanket.u.uWin.value.set(0.9, 0.3, -0.6).normalize();
    },
    // Move to time t and place the camera at the eyes. mx, my: small free look.
    set(t, dt, cam, mx = 0, my = 0, breathe = 0) {
      api.t = t;
      pose(t);
      blanket.at(t);
      {
        const f = 1 - 0.45 * (1 - sm(Math.max(0, Math.min(1, (t - 2.5) / 0.7))));
        for (const s of ['L', 'R'])
          body.bone[s + '_Foot'].scale.setScalar(
            f,
          ); /* small feet while they are under the blanket: no toes through the wool */
      }
      body.eye(eye);
      const L = track(POSE.look, t);
      look.set(L[0], L[1], L[2]);
      if (t >= 5.6) eye.y += (F + 1.66 - eye.y) * sm(Math.min(1, (t - 5.6) / 0.9));
      eye.y += Math.sin(breathe * 1.4) * 0.004;
      up.set(L[3], 1 - L[3], 0).normalize();
      M.lookAt(eye, look, up);
      cam.position.copy(eye);
      cam.quaternion.setFromRotationMatrix(M);
      cam.rotateY(mx);
      cam.rotateX(my);
      return cam;
    },
    end() {
      body.root.visible = false;
    },
    dispose() {
      body.root.removeFromParent();
      blanket.mesh.removeFromParent();
    },
  };
  return api;
}
