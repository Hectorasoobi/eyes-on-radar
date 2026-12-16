// Authentic PS1 Pixelated Sprite Explosions, Water Spray Plumes, Starburst AA Flak,
// Shockwave Rings, Debris Chunks, and Damaged Target Smoke/Fire Puffs.

import * as THREE from 'three';
import { COLORS } from '../config.js';
import { eventBus } from '../core/eventBus.js';
import { getPsxTextures } from './psxTextures.js';
import { applyPsxMaterial } from './psxPipeline.js';

const MAX_SMOKE_PUFFS = 90;

export class ExplosionManager {
  constructor(scene) {
    this.scene = scene;
    this.activeExplosions = [];
    this.activeFlak = [];
    this.activePuffs = [];

    this.tex = getPsxTextures();
    this.ringGeo = new THREE.RingGeometry(0.68, 1.0, 20);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.debrisGeo = new THREE.TetrahedronGeometry(0.75, 0);
    this.debrisMat = applyPsxMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x22242a,
        transparent: true,
        opacity: 0.95,
      })
    );
  }

  _makeSprite(map, { color = 0xffffff, opacity = 1.0, blending = THREE.NormalBlending } = {}) {
    const mat = new THREE.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending,
    });
    return new THREE.Sprite(mat);
  }

  spawnExplosion(position, { scale = 1.0, isWater = false } = {}) {
    const group = new THREE.Group();
    group.position.copy(position);

    // Staggered PS1 pixelated fireball sprites
    const fireballs = [];
    for (let i = 0; i < 3; i += 1) {
      const sp = this._makeSprite(this.tex.spriteFireball, { opacity: 0.98 });
      const ang = (i / 3) * Math.PI * 2 + Math.random() * 0.6;
      const rad = i === 0 ? 0 : 2.6 * scale;
      sp.position.set(Math.cos(ang) * rad, 1.2 + i * 1.1 * scale, Math.sin(ang) * rad);
      sp.material.rotation = Math.random() * Math.PI * 2;
      group.add(sp);
      fireballs.push({
        sprite: sp,
        delay: i * 0.06,
        baseSize: (i === 0 ? 18 : 13) * scale,
      });
    }

    // Layered billowing dark PS1 smoke sprites
    const smokes = [];
    for (let i = 0; i < 3; i += 1) {
      const sp = this._makeSprite(this.tex.spriteSmoke, { opacity: 0.92 });
      const ang = (i / 3) * Math.PI * 2 + 0.5;
      sp.position.set(Math.cos(ang) * 2.2 * scale, 2.0 * scale, Math.sin(ang) * 2.2 * scale);
      sp.material.rotation = Math.random() * Math.PI * 2;
      group.add(sp);
      smokes.push({
        sprite: sp,
        riseSpeed: (8 + i * 3.5) * scale,
        baseSize: (14 + i * 2.5) * scale,
      });
    }

    // Translucent expanding shockwave ring (1:19 battleship gun / impact ring!)
    const ringMat = new THREE.MeshBasicMaterial({
      color: isWater ? 0xeef8ff : COLORS.hex.amberGold,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.7;
    group.add(ring);

    // Columnar PS1 checkerboard-dithered water spray sprites (1:44 battleship blast!)
    const plumes = [];
    if (isWater) {
      for (let i = 0; i < 2; i += 1) {
        const sp = this._makeSprite(this.tex.spriteWaterSpray, { opacity: 0.96 });
        sp.position.set((i - 0.5) * 3.2 * scale, 2.0 * scale, 0);
        group.add(sp);
        plumes.push({ sprite: sp, baseX: (9 + i * 2) * scale, baseY: (18 + i * 4) * scale });
      }
    }

    // Spinning low-poly debris chunks
    const debris = [];
    for (let i = 0; i < 8; i += 1) {
      const chunk = new THREE.Mesh(this.debrisGeo, this.debrisMat);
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
      fireballs,
      smokes,
      ring,
      ringMat,
      plumes,
      debris,
      scale,
      age: 0,
      duration: 1.45,
    });
  }

  spawnWaterSplash(position) {
    this.spawnExplosion(position, { scale: 0.58, isWater: true });
  }

  spawnFlakBurst(position) {
    const group = new THREE.Group();
    group.position.copy(position);

    const flash = this._makeSprite(this.tex.spriteFireball, { opacity: 0.92 });
    flash.material.rotation = Math.random() * Math.PI * 2;
    group.add(flash);

    const smoke = this._makeSprite(this.tex.spriteFlak, { opacity: 0.94 });
    smoke.material.rotation = Math.random() * Math.PI * 2;
    group.add(smoke);

    this.scene.add(group);
    this.activeFlak.push({
      group,
      flash,
      smoke,
      age: 0,
      duration: 2.3,
    });
    eventBus.emit('vfx:flakBurst', { position });
  }

  // Lightweight smoke/fire trail puff for burning bombers & damaged warships
  spawnSmokePuff(position, { onFire = false, scale = 1.0, color = 0xffffff } = {}) {
    if (this.activePuffs.length >= MAX_SMOKE_PUFFS) {
      const oldest = this.activePuffs.shift();
      this.scene.remove(oldest.sprite);
      oldest.sprite.material.dispose();
    }

    const map = onFire ? this.tex.spriteFireball : this.tex.spriteSmoke;
    const sp = this._makeSprite(map, { color, opacity: onFire ? 0.92 : 0.78 });
    sp.position.copy(position);
    sp.material.rotation = Math.random() * Math.PI * 2;
    const baseSize = (onFire ? 5.2 : 6.4) * scale;
    sp.scale.set(baseSize, baseSize, 1);

    this.scene.add(sp);
    this.activePuffs.push({
      sprite: sp,
      baseSize,
      riseSpeed: (onFire ? 5.5 : 8.0) * scale,
      age: 0,
      duration: onFire ? 0.65 : 1.35,
    });
  }

  clear() {
    for (const ex of this.activeExplosions) {
      for (const f of ex.fireballs) f.sprite.material.dispose();
      for (const s of ex.smokes) s.sprite.material.dispose();
      for (const p of ex.plumes) p.sprite.material.dispose();
      ex.ringMat.dispose();
      this.scene.remove(ex.group);
    }
    for (const f of this.activeFlak) {
      f.flash.material.dispose();
      f.smoke.material.dispose();
      this.scene.remove(f.group);
    }
    for (const p of this.activePuffs) {
      p.sprite.material.dispose();
      this.scene.remove(p.sprite);
    }
    this.activeExplosions = [];
    this.activeFlak = [];
    this.activePuffs = [];
  }

  update(dt) {
    for (let i = this.activeExplosions.length - 1; i >= 0; i -= 1) {
      const ex = this.activeExplosions[i];
      ex.age += dt;
      const t = ex.age / ex.duration;

      if (t >= 1) {
        for (const f of ex.fireballs) f.sprite.material.dispose();
        for (const s of ex.smokes) s.sprite.material.dispose();
        for (const p of ex.plumes) p.sprite.material.dispose();
        ex.ringMat.dispose();
        this.scene.remove(ex.group);
        this.activeExplosions.splice(i, 1);
        continue;
      }

      const easeOut = 1 - Math.pow(1 - t, 3);
      const s = ex.scale;

      for (const fb of ex.fireballs) {
        const ft = Math.max(0, (ex.age - fb.delay) / (ex.duration * 0.62));
        if (ft >= 1) {
          fb.sprite.visible = false;
        } else {
          fb.sprite.visible = true;
          const sz = fb.baseSize * (0.35 + Math.sin(ft * Math.PI * 0.75) * 0.85);
          fb.sprite.scale.set(sz, sz, 1);
          fb.sprite.material.opacity = Math.max(0, 1 - ft * 1.15);
        }
      }

      for (const sm of ex.smokes) {
        const st = Math.min(1, t * 1.15);
        const sz = sm.baseSize * (0.45 + easeOut * 1.25);
        sm.sprite.scale.set(sz, sz, 1);
        sm.sprite.position.y += sm.riseSpeed * dt;
        sm.sprite.material.opacity = Math.max(0, 0.9 * (1 - st));
      }

      ex.ring.scale.setScalar((2 + easeOut * 28) * s);
      ex.ringMat.opacity = Math.max(0, 0.85 * (1 - t));

      for (const pl of ex.plumes) {
        const rise = Math.sin(Math.min(1, t * 1.15) * Math.PI);
        pl.sprite.scale.set(pl.baseX * (0.7 + t * 0.6), Math.max(1, pl.baseY * rise), 1);
        pl.sprite.position.y = rise * 10.5 * s;
        pl.sprite.material.opacity = Math.max(0, 0.95 * (1 - t * 0.95));
      }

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
        f.flash.material.dispose();
        f.smoke.material.dispose();
        this.scene.remove(f.group);
        this.activeFlak.splice(i, 1);
        continue;
      }

      const fScale = 5.5 + t * 9.0;
      f.flash.scale.set(fScale, fScale, 1);
      f.flash.material.opacity = Math.max(0, 1 - t * 5.2);

      const sScale = 7.5 + Math.min(1, t * 2.4) * 11.5;
      f.smoke.scale.set(sScale, sScale, 1);
      f.smoke.material.opacity = Math.max(0, 0.9 * (1 - t));
    }

    for (let i = this.activePuffs.length - 1; i >= 0; i -= 1) {
      const p = this.activePuffs[i];
      p.age += dt;
      const t = p.age / p.duration;
      if (t >= 1) {
        p.sprite.material.dispose();
        this.scene.remove(p.sprite);
        this.activePuffs.splice(i, 1);
        continue;
      }
      p.sprite.position.y += p.riseSpeed * dt;
      const sz = p.baseSize * (1 + t * 1.45);
      p.sprite.scale.set(sz, sz, 1);
      p.sprite.material.opacity = Math.max(0, (1 - t) * 0.85);
    }
  }
}
