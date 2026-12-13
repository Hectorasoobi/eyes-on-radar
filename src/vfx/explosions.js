// Object-pooled low-poly explosions (fireball + shockwave ring + debris + water plume)
// and 1940s anti-aircraft flak cloud bursts for solid 60 FPS without GC stutters.

import * as THREE from 'three';
import { COLORS } from '../config.js';

export class ExplosionManager {
  constructor(scene) {
    this.scene = scene;
    this.activeExplosions = [];
    this.activeFlak = [];

    this.fireGeo = new THREE.IcosahedronGeometry(1, 0);
    this.ringGeo = new THREE.RingGeometry(0.72, 1.0, 24);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.debrisGeo = new THREE.TetrahedronGeometry(0.75, 0);
    this.plumeGeo = new THREE.ConeGeometry(1.1, 3.8, 7);
    this.flakGeo = new THREE.DodecahedronGeometry(1, 0);
  }

  spawnExplosion(position, { scale = 1.0, isWater = false } = {}) {
    const group = new THREE.Group();
    group.position.copy(position);

    // Core glowing amber-coral fireball
    const coreMat = new THREE.MeshBasicMaterial({
      color: COLORS.hex.amberGold,
      transparent: true,
      opacity: 0.95,
    });
    const core = new THREE.Mesh(this.fireGeo, coreMat);
    group.add(core);

    const outerMat = new THREE.MeshBasicMaterial({
      color: COLORS.hex.sunsetCoral,
      transparent: true,
      opacity: 0.72,
    });
    const outer = new THREE.Mesh(this.fireGeo, outerMat);
    group.add(outer);

    // Expanding horizontal shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: isWater ? COLORS.hex.warmPaper : COLORS.hex.amberGold,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.6;
    group.add(ring);

    // Rising water plume when hitting ocean or ships
    let plume = null;
    let plumeMat = null;
    if (isWater) {
      plumeMat = new THREE.MeshStandardMaterial({
        color: 0xe6f2f8,
        emissive: COLORS.hex.amberGold,
        emissiveIntensity: 0.25,
        roughness: 0.8,
        flatShading: true,
        transparent: true,
        opacity: 0.88,
      });
      plume = new THREE.Mesh(this.plumeGeo, plumeMat);
      plume.position.y = 1.4;
      group.add(plume);
    }

    // Low-poly flying debris chunks
    const debris = [];
    const debrisMat = new THREE.MeshBasicMaterial({
      color: 0x262930,
      transparent: true,
      opacity: 0.95,
    });
    for (let i = 0; i < 8; i += 1) {
      const chunk = new THREE.Mesh(this.debrisGeo, debrisMat);
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (14 + Math.random() * 18) * scale;
      debris.push({
        mesh: chunk,
        vel: new THREE.Vector3(
          Math.cos(a) * spd,
          (12 + Math.random() * 18) * scale,
          Math.sin(a) * spd
        ),
        rot: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
      });
      group.add(chunk);
    }

    this.scene.add(group);
    this.activeExplosions.push({
      group,
      core,
      coreMat,
      outer,
      outerMat,
      ring,
      ringMat,
      plume,
      plumeMat,
      debris,
      debrisMat,
      scale,
      age: 0,
      duration: 1.35,
    });
  }

  spawnWaterSplash(position) {
    this.spawnExplosion(position, { scale: 0.55, isWater: true });
  }

  spawnFlakBurst(position) {
    const group = new THREE.Group();
    group.position.copy(position);

    const flashMat = new THREE.MeshBasicMaterial({
      color: COLORS.hex.sunsetCoral,
      transparent: true,
      opacity: 0.9,
    });
    const flash = new THREE.Mesh(this.fireGeo, flashMat);
    group.add(flash);

    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x222024,
      roughness: 1,
      flatShading: true,
      transparent: true,
      opacity: 0.85,
    });
    const smoke = new THREE.Mesh(this.flakGeo, smokeMat);
    group.add(smoke);

    this.scene.add(group);
    this.activeFlak.push({
      group,
      flash,
      flashMat,
      smoke,
      smokeMat,
      age: 0,
      duration: 2.2,
    });
  }

  clear() {
    for (const ex of this.activeExplosions) {
      this.scene.remove(ex.group);
    }
    for (const f of this.activeFlak) {
      this.scene.remove(f.group);
    }
    this.activeExplosions = [];
    this.activeFlak = [];
  }

  update(dt) {
    for (let i = this.activeExplosions.length - 1; i >= 0; i -= 1) {
      const ex = this.activeExplosions[i];
      ex.age += dt;
      const t = ex.age / ex.duration;

      if (t >= 1) {
        this.scene.remove(ex.group);
        ex.coreMat.dispose();
        ex.outerMat.dispose();
        ex.ringMat.dispose();
        ex.debrisMat.dispose();
        if (ex.plumeMat) ex.plumeMat.dispose();
        this.activeExplosions.splice(i, 1);
        continue;
      }

      const easeOut = 1 - Math.pow(1 - t, 3);
      const s = ex.scale;

      ex.core.scale.setScalar((1.2 + easeOut * 8.5) * s);
      ex.coreMat.opacity = Math.max(0, 1 - t * 1.45);

      ex.outer.scale.setScalar((1.6 + easeOut * 12.5) * s);
      ex.outerMat.opacity = Math.max(0, 0.8 - t * 1.05);

      ex.ring.scale.setScalar((2 + easeOut * 28) * s);
      ex.ringMat.opacity = Math.max(0, 0.85 * (1 - t));

      if (ex.plume && ex.plumeMat) {
        const rise = Math.sin(Math.min(1, t * 1.25) * Math.PI);
        ex.plume.scale.set((1.4 + t * 2.4) * s, Math.max(0.2, rise * 5.8 * s), (1.4 + t * 2.4) * s);
        ex.plume.position.y = rise * 7.5 * s;
        ex.plumeMat.opacity = Math.max(0, 0.9 * (1 - t));
      }

      ex.debrisMat.opacity = Math.max(0, 1 - t);
      for (const d of ex.debris) {
        d.vel.y -= 32 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.rot.x * dt;
        d.mesh.rotation.y += d.rot.y * dt;
      }
    }

    for (let i = this.activeFlak.length - 1; i >= 0; i -= 1) {
      const f = this.activeFlak[i];
      f.age += dt;
      const t = f.age / f.duration;

      if (t >= 1) {
        this.scene.remove(f.group);
        f.flashMat.dispose();
        f.smokeMat.dispose();
        this.activeFlak.splice(i, 1);
        continue;
      }

      f.flash.scale.setScalar(1.5 + t * 5.5);
      f.flashMat.opacity = Math.max(0, 1 - t * 4.5);

      const smokeScale = 2.4 + Math.min(1, t * 2.5) * 4.2;
      f.smoke.scale.setScalar(smokeScale);
      f.smokeMat.opacity = Math.max(0, 0.82 * (1 - t));
    }
  }
}
