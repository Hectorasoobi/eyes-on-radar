// Lightweight PS1-style articulated WWII ground crew & patrolling sentries for the Lobby Airbase.
// Uses simple hierarchical pivot groups (torso, head/helmet, arms, legs) with sinusoidal walk cycles
// and zero skeletal/skinning bloat so 30-40 classmates hold 60 FPS effortlessly.

import * as THREE from 'three';
import { applyPsxMaterial } from '../vfx/psxPipeline.js';

function makeMat(color, roughness = 0.88) {
  return applyPsxMaterial(
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.06, flatShading: true }),
    { snap: true }
  );
}

function buildCrewFigure({ uniformColor, helmetColor, skinColor = 0xd6b092, isMechanic = false }) {
  const root = new THREE.Group();
  const uniMat = makeMat(uniformColor);
  const pantsMat = makeMat(isMechanic ? 0x2c343d : 0x3b4437);
  const bootsMat = makeMat(0x1b1d20, 0.92);
  const skinMat = makeMat(skinColor, 0.86);
  const capMat = makeMat(helmetColor, 0.72);

  // Legs (hinged at hip y = 0.82)
  const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.17);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.16, 0.25);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.11, 0.82, 0);
  const ll = new THREE.Mesh(legGeo, pantsMat);
  ll.position.y = -0.36;
  const lb = new THREE.Mesh(bootGeo, bootsMat);
  lb.position.set(0, -0.74, 0.04);
  leftLegPivot.add(ll, lb);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.11, 0.82, 0);
  const rl = new THREE.Mesh(legGeo, pantsMat);
  rl.position.y = -0.36;
  const rb = new THREE.Mesh(bootGeo, bootsMat);
  rb.position.set(0, -0.74, 0.04);
  rightLegPivot.add(rl, rb);

  root.add(leftLegPivot, rightLegPivot);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), uniMat);
  torso.position.y = 1.1;
  root.add(torso);

  // Web belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.28), bootsMat);
  belt.position.y = 0.85;
  root.add(belt);

  // Arms (hinged at shoulder y = 1.32)
  const armGeo = new THREE.BoxGeometry(0.13, 0.52, 0.13);
  const handGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.3, 1.32, 0);
  const la = new THREE.Mesh(armGeo, uniMat);
  la.position.y = -0.24;
  const lh = new THREE.Mesh(handGeo, skinMat);
  lh.position.y = -0.52;
  leftArmPivot.add(la, lh);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.3, 1.32, 0);
  const ra = new THREE.Mesh(armGeo, uniMat);
  ra.position.y = -0.24;
  const rh = new THREE.Mesh(handGeo, skinMat);
  rh.position.y = -0.52;
  rightArmPivot.add(ra, rh);

  if (isMechanic) {
    // Simple steel wrench or clipboard silhouette
    const tool = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.04), makeMat(0x88929b, 0.45));
    tool.position.set(0, -0.6, 0.06);
    tool.rotation.x = 0.7;
    rightArmPivot.add(tool);
  }

  root.add(leftArmPivot, rightArmPivot);

  // Head + helmet/cap
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
  head.position.y = 0.13;
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, isMechanic ? 0.11 : 0.16, 0.3),
    capMat
  );
  cap.position.set(0, isMechanic ? 0.25 : 0.23, isMechanic ? 0.03 : 0);
  headPivot.add(head, cap);
  root.add(headPivot);

  root.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });

  return {
    root,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    headPivot,
  };
}

export function createLobbyCrew(parent, apronTopY = 0.26) {
  const crewGroup = new THREE.Group();
  parent.add(crewGroup);

  const walkers = [];
  const mechanics = [];

  // 6 patrolling ground crew / soldiers moving smoothly along waypoint loops (never crossing hero pad!)
  const walkerSpecs = [
    {
      uniformColor: 0x4b5741,
      helmetColor: 0x3a4332,
      speed: 1.55,
      waypoints: [
        [-13.5, -13.0],
        [-14.5, -20.5],
        [-6.5, -21.5],
        [-4.5, -16.5],
      ],
    },
    {
      uniformColor: 0x3f4c58,
      helmetColor: 0x2a3138,
      isMechanic: true,
      speed: 1.35,
      waypoints: [
        [10.2, -13.5],
        [14.2, -10.5],
        [14.5, -4.5],
        [11.0, -7.2],
      ],
    },
    {
      uniformColor: 0x4e5942,
      helmetColor: 0x374030,
      speed: 1.75,
      waypoints: [
        [-26.0, -32.0],
        [2.0, -29.0],
        [22.0, -28.0],
        [-4.0, -30.5],
      ],
    },
    {
      uniformColor: 0x515b46,
      helmetColor: 0x394233,
      speed: 1.45,
      waypoints: [
        [13.0, 5.5],
        [22.0, 4.0],
        [24.0, -4.0],
        [16.5, -2.5],
      ],
    },
    {
      uniformColor: 0x3c4a56,
      helmetColor: 0x283038,
      isMechanic: true,
      speed: 1.4,
      waypoints: [
        [-12.0, 8.2],
        [-17.5, 4.5],
        [-18.8, -5.5],
        [-13.2, 2.0],
      ],
    },
    {
      uniformColor: 0x4b5642,
      helmetColor: 0x384132,
      speed: 1.6,
      waypoints: [
        [-29.0, -8.0],
        [-26.5, -24.0],
        [-14.5, -24.5],
        [-16.0, -9.0],
      ],
    },
  ];

  for (let i = 0; i < walkerSpecs.length; i += 1) {
    const spec = walkerSpecs[i];
    const fig = buildCrewFigure({
      uniformColor: spec.uniformColor,
      helmetColor: spec.helmetColor,
      isMechanic: Boolean(spec.isMechanic),
    });
    const [sx, sz] = spec.waypoints[0];
    fig.root.position.set(sx, apronTopY, sz);
    crewGroup.add(fig.root);
    walkers.push({
      ...fig,
      waypoints: spec.waypoints,
      wpIndex: 1,
      speed: spec.speed,
      phase: i * 1.4,
      pauseTimer: 0,
      yaw: 0,
    });
  }

  // 3 stationary mechanics working around the back-left open hangar aircraft & GPU cart
  const mechSpecs = [
    { x: -16.8, z: -15.6, yaw: -0.9, uniformColor: 0x3a4854, helmetColor: 0xd0a238 },
    { x: -20.5, z: -12.6, yaw: -2.4, uniformColor: 0x42505d, helmetColor: 0x2b3138 },
    { x: -14.2, z: -11.4, yaw: -0.35, uniformColor: 0x4f5a44, helmetColor: 0x384030 },
  ];

  for (let i = 0; i < mechSpecs.length; i += 1) {
    const m = mechSpecs[i];
    const fig = buildCrewFigure({
      uniformColor: m.uniformColor,
      helmetColor: m.helmetColor,
      isMechanic: true,
    });
    fig.root.position.set(m.x, apronTopY, m.z);
    fig.root.rotation.y = m.yaw;
    crewGroup.add(fig.root);
    mechanics.push({ ...fig, phase: i * 2.1 });
  }

  function update(dt, elapsed) {
    for (const w of walkers) {
      if (w.pauseTimer > 0) {
        w.pauseTimer -= dt;
        w.leftLegPivot.rotation.x *= 0.85;
        w.rightLegPivot.rotation.x *= 0.85;
        w.leftArmPivot.rotation.x *= 0.85;
        w.rightArmPivot.rotation.x *= 0.85;
        w.headPivot.rotation.y = Math.sin(elapsed * 1.4 + w.phase) * 0.4;
        continue;
      }

      const [tx, tz] = w.waypoints[w.wpIndex];
      const dx = tx - w.root.position.x;
      const dz = tz - w.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.35) {
        w.wpIndex = (w.wpIndex + 1) % w.waypoints.length;
        if (Math.random() < 0.35) w.pauseTimer = 1.6 + Math.random() * 2.2;
        continue;
      }

      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - w.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      w.yaw += dYaw * Math.min(1, dt * 6.0);
      w.root.rotation.y = w.yaw;

      const step = Math.min(dist, w.speed * dt);
      w.root.position.x += (dx / dist) * step;
      w.root.position.z += (dz / dist) * step;

      w.phase += dt * w.speed * 4.4;
      const swing = Math.sin(w.phase) * 0.48;
      w.leftLegPivot.rotation.x = swing;
      w.rightLegPivot.rotation.x = -swing;
      w.leftArmPivot.rotation.x = -swing * 0.72;
      w.rightArmPivot.rotation.x = swing * 0.72;
      w.headPivot.rotation.y = Math.sin(elapsed * 0.7 + w.phase * 0.2) * 0.14;
    }

    for (const m of mechanics) {
      const work = Math.sin(elapsed * 2.4 + m.phase);
      m.rightArmPivot.rotation.x = -0.75 + work * 0.35;
      m.leftArmPivot.rotation.x = -0.45 - work * 0.14;
      m.headPivot.rotation.y = Math.sin(elapsed * 0.9 + m.phase) * 0.25;
      m.headPivot.rotation.x = -0.1 + Math.sin(elapsed * 1.1 + m.phase) * 0.08;
    }
  }

  return { group: crewGroup, update };
}
