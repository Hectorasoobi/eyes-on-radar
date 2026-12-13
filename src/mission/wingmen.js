// 2 Allied Wingmen ("Kanat 2" & "Kanat 3") flying in V-formation beside the player
// right from the GTA V transition lock-in and firing visual support tracers at nearby targets.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { createProceduralPropFighter } from '../core/assets.js';

export class WingmenManager {
  constructor(scene) {
    this.scene = scene;
    this.wingmen = [];
    this.tracers = [];

    const offsets = [
      new THREE.Vector3(-10.5, -0.7, -5.5),
      new THREE.Vector3(10.5, -0.7, -5.5),
    ];

    this.tracerGeo = new THREE.BoxGeometry(0.18, 0.18, 4.5);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: COLORS.hex.phosphorGreen });

    for (let i = 0; i < 2; i += 1) {
      const mesh = createProceduralPropFighter({ isAlly: true });
      mesh.visible = false;
      scene.add(mesh);

      this.wingmen.push({
        name: `Kanat ${i + 2}`,
        mesh,
        localOffset: offsets[i],
        fireCooldown: 0.9 + i * 0.5,
      });
    }
  }

  spawnWithPlayer(playerAircraft) {
    const pPos = playerAircraft.root.position;
    const pQuat = playerAircraft.root.quaternion;
    for (const w of this.wingmen) {
      const worldOffset = w.localOffset.clone().applyQuaternion(pQuat);
      w.mesh.position.copy(pPos).add(worldOffset);
      w.mesh.quaternion.copy(pQuat);
      w.mesh.visible = true;
    }
  }

  hide() {
    for (const w of this.wingmen) {
      w.mesh.visible = false;
    }
    for (const tr of this.tracers) {
      this.scene.remove(tr.mesh);
    }
    this.tracers = [];
  }

  update(dt, elapsed, playerAircraft, activeTargets) {
    if (!playerAircraft || !playerAircraft.root.visible) return;

    const pPos = playerAircraft.root.position;
    const pQuat = playerAircraft.root.quaternion;

    for (let i = 0; i < this.wingmen.length; i += 1) {
      const w = this.wingmen[i];
      if (!w.mesh.visible) continue;

      // Gentle dynamic weave in V-formation
      const weave = new THREE.Vector3(
        Math.sin(elapsed * 1.4 + i * 2.1) * 1.6,
        Math.cos(elapsed * 1.8 + i * 1.3) * 0.9,
        0
      );
      const desiredPos = w.localOffset
        .clone()
        .add(weave)
        .applyQuaternion(pQuat)
        .add(pPos);
      if (desiredPos.y < 5) desiredPos.y = 5;

      w.mesh.position.lerp(desiredPos, Math.min(1, dt * 4.5));
      w.mesh.quaternion.slerp(pQuat, Math.min(1, dt * 5.2));
      w.mesh.rotateZ(playerAircraft.bank * 0.04);

      if (w.mesh.userData.propeller) {
        w.mesh.userData.propeller.rotation.z += dt * 30;
      }

      // Visual support tracer bursts toward nearest live target within 260m
      w.fireCooldown -= dt;
      if (w.fireCooldown <= 0 && activeTargets && activeTargets.length > 0) {
        const nearest = activeTargets.find(
          (t) => t.alive && t.position.distanceTo(w.mesh.position) < 260
        );
        if (nearest) {
          w.fireCooldown = 0.65 + Math.random() * 0.6;
          const dir = nearest.position
            .clone()
            .sub(w.mesh.position)
            .normalize();
          const trMesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
          trMesh.position.copy(w.mesh.position);
          trMesh.lookAt(nearest.position);
          this.scene.add(trMesh);
          this.tracers.push({
            mesh: trMesh,
            vel: dir.multiplyScalar(220),
            life: 1.1,
          });
        }
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i -= 1) {
      const tr = this.tracers[i];
      tr.life -= dt;
      tr.mesh.position.addScaledVector(tr.vel, dt);
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }
  }
}
