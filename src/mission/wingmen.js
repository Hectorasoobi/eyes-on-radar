// 2 Allied Wingmen ("Wing 2" & "Wing 3") using real CC0 .glb fighters
// flying in V-formation beside the player and firing visual support tracers.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { createHistoricalModel } from '../core/assets.js';

export class WingmenManager {
  constructor(scene) {
    this.scene = scene;
    this.wingmen = [];
    this.tracers = [];

    const offsets = [
      new THREE.Vector3(-11.5, -0.7, -5.5),
      new THREE.Vector3(11.5, -0.7, -5.5),
    ];

    this.tracerGeo = new THREE.BoxGeometry(0.18, 0.18, 4.5);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: COLORS.hex.phosphorGreen });

    const keys = ['spitfire_mk7', 'ww2_fighter'];
    for (let i = 0; i < 2; i += 1) {
      const container = new THREE.Group();
      container.visible = false;
      scene.add(container);

      this.wingmen.push({
        name: `Wing ${i + 2}`,
        mesh: container,
        modelLoaded: false,
        modelKey: keys[i],
        localOffset: offsets[i],
        fireCooldown: 0.9 + i * 0.5,
      });

      this._initWingmanModel(this.wingmen[i]);
    }
  }

  async _initWingmanModel(w) {
    const model = await createHistoricalModel(w.modelKey, { inFlight: true });
    w.mesh.add(model);
    w.propeller = model.userData.propeller;
    w.modelLoaded = true;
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
      w.mesh.rotateZ(playerAircraft.bank * 0.45);

      if (w.propeller) {
        w.propeller.rotation.z += dt * 30;
      }

      w.fireCooldown -= dt;
      if (w.fireCooldown <= 0 && activeTargets && activeTargets.length > 0) {
        const nearest = activeTargets.find(
          (t) => t.alive && t.position.distanceTo(w.mesh.position) < 260
        );
        if (nearest) {
          w.fireCooldown = 0.7 + Math.random() * 0.6;
          const dir = nearest.position.clone().sub(w.mesh.position).normalize();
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
