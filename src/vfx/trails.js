// High-G Wingtip Condensation Ribbons, Runway Prop-Wash Dust/Spray,
// Camera-Peripheral Airflow Speed Wisps, Player Engine Damage Smoke (< 45% HP),
// and Damaged Target Fire/Smoke Trail Emitters.

import * as THREE from 'three';

const TRAIL_POINTS = 32;
const WISP_COUNT = 28;
const DUST_POOL_SIZE = 18;

function makeSoftDustTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.32)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createRibbon(scene) {
  const positions = new Float32Array(TRAIL_POINTS * 2 * 3);
  const colors = new Float32Array(TRAIL_POINTS * 2 * 3);
  for (let i = 0; i < TRAIL_POINTS; i += 1) {
    const fade = 1 - i / (TRAIL_POINTS - 1);
    const shade = 0.72 + fade * 0.28;
    for (let v = 0; v < 2; v += 1) {
      const idx = (i * 2 + v) * 3;
      colors[idx] = shade;
      colors[idx + 1] = shade;
      colors[idx + 2] = Math.min(1, shade + 0.04);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const indices = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const points = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3());
  return { mesh, geo, mat, points, initialized: false };
}

function createAirflowWisps(scene) {
  const positions = new Float32Array(WISP_COUNT * 2 * 3);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);

  const mat = new THREE.LineBasicMaterial({
    color: 0xeef6ff,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);

  const seeds = Array.from({ length: WISP_COUNT }, (_, i) => ({
    angle: (i / WISP_COUNT) * Math.PI * 2 + (i % 3) * 0.41,
    radius: 8.5 + ((i * 29) % 11),
    phase: (i * 0.37) % 1.0,
    speed: 0.8 + (i % 5) * 0.14,
  }));

  return { lines, geo, mat, seeds };
}

export class FlightTrailsManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.leftRibbon = createRibbon(scene);
    this.rightRibbon = createRibbon(scene);
    this.wisps = createAirflowWisps(scene);

    this.dustTex = makeSoftDustTexture();
    this.dustPool = [];
    for (let i = 0; i < DUST_POOL_SIZE; i += 1) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.dustTex,
          color: 0xc8c0b0,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      sp.visible = false;
      scene.add(sp);
      this.dustPool.push({
        sprite: sp,
        vel: new THREE.Vector3(),
        age: 1,
        duration: 0.75,
        baseSize: 1.4,
      });
    }
    this.dustCursor = 0;

    this.propWashColor = 0xc8c0b0;
    this.sampleTimer = 0;
    this.smokeTimer = 0;
    this.propWashTimer = 0;
    this.playerSmokeTimer = 0;

    this._wingL = new THREE.Vector3();
    this._wingR = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._wispCenter = new THREE.Vector3();
    this._qCombined = new THREE.Quaternion();
    this._qBank = new THREE.Quaternion();
    this._zAxis = new THREE.Vector3(0, 0, 1);
  }

  setTheater(theaterId) {
    if (theaterId === 'EL_ALAMEIN') {
      this.propWashColor = 0xd8b47c;
    } else if (theaterId === 'NORWEGIAN_FJORD') {
      this.propWashColor = 0xd6e4f0;
    } else if (theaterId === 'BOSPHORUS_CITY') {
      this.propWashColor = 0xbab2a6;
    } else {
      this.propWashColor = 0xc8c0b0;
    }
  }

  clear() {
    this.leftRibbon.initialized = false;
    this.rightRibbon.initialized = false;
    this.leftRibbon.mesh.visible = false;
    this.rightRibbon.mesh.visible = false;
    this.wisps.lines.visible = false;
    for (const d of this.dustPool) {
      d.sprite.visible = false;
      d.age = d.duration;
    }
    this.sampleTimer = 0;
    this.smokeTimer = 0;
    this.propWashTimer = 0;
    this.playerSmokeTimer = 0;
  }

  _updateRibbonGeometry(ribbon, upVec, halfWidth) {
    const attr = ribbon.geo.attributes.position;
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const p = ribbon.points[i];
      const taper = (1 - i / (TRAIL_POINTS - 1)) * halfWidth;
      attr.setXYZ(
        i * 2,
        p.x + upVec.x * taper,
        p.y + upVec.y * taper,
        p.z + upVec.z * taper
      );
      attr.setXYZ(
        i * 2 + 1,
        p.x - upVec.x * taper,
        p.y - upVec.y * taper,
        p.z - upVec.z * taper
      );
    }
    attr.needsUpdate = true;
  }

  update(dt, _elapsed, aircraft, activeTargets = [], camera = null) {
    const hasPlayer = Boolean(aircraft && aircraft.alive && aircraft.root.visible);

    if (hasPlayer) {
      this._qBank.setFromAxisAngle(this._zAxis, aircraft.bank);
      this._qCombined.copy(aircraft.root.quaternion).multiply(this._qBank);
      const wingSpan = aircraft.wingSpanHalf || 5.2;
      const ias = aircraft.iasKmh || 0;
      const absG = Math.abs(aircraft.loadG || 1);

      // 1. Wingtip Condensation Ribbons (strictly during high-G turns & extreme dive speeds — never straight level flight!)
      const gFactor = THREE.MathUtils.clamp((absG - 2.1) / 2.2, 0, 1);
      const spdFactor = THREE.MathUtils.clamp((ias - 475) / 140, 0, 1);
      const ribbonIntensity = Math.max(gFactor, spdFactor * 0.65);

      if (!aircraft.onGround && ias > 180 && ribbonIntensity > 0.06) {
        this._wingL.set(-wingSpan, 0.05, 0.9).applyQuaternion(this._qCombined).add(aircraft.root.position);
        this._wingR.set(wingSpan, 0.05, 0.9).applyQuaternion(this._qCombined).add(aircraft.root.position);
        this._up.set(0, 1, 0).applyQuaternion(this._qCombined).normalize();

        if (!this.leftRibbon.initialized) {
          for (let i = 0; i < TRAIL_POINTS; i += 1) {
            this.leftRibbon.points[i].copy(this._wingL);
            this.rightRibbon.points[i].copy(this._wingR);
          }
          this.leftRibbon.initialized = true;
          this.rightRibbon.initialized = true;
        }

        this.sampleTimer += dt;
        if (this.sampleTimer >= 0.022) {
          this.sampleTimer = 0;
          for (let i = TRAIL_POINTS - 1; i > 0; i -= 1) {
            this.leftRibbon.points[i].copy(this.leftRibbon.points[i - 1]);
            this.rightRibbon.points[i].copy(this.rightRibbon.points[i - 1]);
          }
          this.leftRibbon.points[0].copy(this._wingL);
          this.rightRibbon.points[0].copy(this._wingR);
        } else {
          this.leftRibbon.points[0].copy(this._wingL);
          this.rightRibbon.points[0].copy(this._wingR);
        }

        const op = 0.05 + ribbonIntensity * 0.28;
        const width = 0.08 + ribbonIntensity * 0.14;
        this.leftRibbon.mat.opacity = op;
        this.rightRibbon.mat.opacity = op;
        this._updateRibbonGeometry(this.leftRibbon, this._up, width);
        this._updateRibbonGeometry(this.rightRibbon, this._up, width);
        this.leftRibbon.mesh.visible = true;
        this.rightRibbon.mesh.visible = true;
      } else {
        this.leftRibbon.initialized = false;
        this.rightRibbon.initialized = false;
        this.leftRibbon.mesh.visible = false;
        this.rightRibbon.mesh.visible = false;
      }

      // 2. Runway Prop-Wash Dust / Mist (low soft ground-hugging puffs kicked laterally)
      if (aircraft.onGround && (aircraft.actualThrottle || 0) > 0.35) {
        this.propWashTimer -= dt;
        if (this.propWashTimer <= 0) {
          this.propWashTimer = 0.065;
          const side = Math.random() < 0.5 ? -1 : 1;
          const emitOffset = new THREE.Vector3(
            side * (1.1 + Math.random() * 1.4),
            -aircraft.gearOffset * 0.78,
            1.2 + Math.random() * 1.6
          ).applyQuaternion(this._qCombined);

          const p = this.dustPool[this.dustCursor];
          this.dustCursor = (this.dustCursor + 1) % DUST_POOL_SIZE;
          p.sprite.position.copy(aircraft.root.position).add(emitOffset);
          p.sprite.material.color.setHex(this.propWashColor);
          p.age = 0;
          p.duration = 0.65 + Math.random() * 0.25;
          p.baseSize = 1.25 + (aircraft.actualThrottle || 0) * 1.1;
          p.vel.set(side * (3.2 + Math.random() * 2.4), 0.7 + Math.random() * 0.6, 5.5 + Math.random() * 3.0)
            .applyQuaternion(aircraft.root.quaternion);
          p.sprite.scale.setScalar(p.baseSize);
          p.sprite.material.opacity = 0.26;
          p.sprite.visible = true;
        }
      }

      // 3. Player Damaged Engine Smoke (< 45% HP)
      const playerHpRatio = aircraft.maxHp > 0 ? aircraft.hp / aircraft.maxHp : 1;
      if (playerHpRatio < 0.45 && this.explosions) {
        this.playerSmokeTimer -= dt;
        if (this.playerSmokeTimer <= 0) {
          this.playerSmokeTimer = 0.14;
          const engineOffset = new THREE.Vector3(
            (Math.random() - 0.5) * 0.7,
            -0.55,
            0.8
          ).applyQuaternion(this._qCombined);
          const emitPos = aircraft.root.position.clone().add(engineOffset);
          this.explosions.spawnSmokePuff(emitPos, {
            onFire: false,
            color: 0x262930,
            scale: 0.75,
          });
          if (playerHpRatio < 0.22 && Math.random() < 0.55) {
            this.explosions.spawnSmokePuff(emitPos, {
              onFire: true,
              scale: 0.45,
            });
          }
        }
      }

      // 4. Camera-Peripheral 3D Airflow Speed Wisps
      const rotBoost = aircraft.agl < 65 && ias > 125 ? THREE.MathUtils.clamp((ias - 125) / 60, 0, 0.55) : 0;
      const diveBoost = THREE.MathUtils.clamp((ias - 410) / 170, 0, 1);
      const turnBoost = THREE.MathUtils.clamp((absG - 2.8) / 2.2, 0, 0.85);
      const cloudBoost = (aircraft.cloudDensity || 0) * 0.75;
      const wispIntensity = Math.min(1, Math.max(rotBoost, diveBoost, turnBoost, cloudBoost));

      if (camera && wispIntensity > 0.06) {
        this._fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
        this._camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
        this._camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

        const attr = this.wisps.geo.attributes.position;
        const streakLen = 2.6 + (ias / 300) * 4.5;
        const streamSpan = 56;
        const rate = (0.9 + (ias / 280) * 1.4) * dt;

        for (let i = 0; i < WISP_COUNT; i += 1) {
          const s = this.wisps.seeds[i];
          s.phase = (s.phase + rate * s.speed) % 1.0;
          const depth = 4 + s.phase * streamSpan;
          const rx = Math.cos(s.angle) * s.radius;
          const ry = Math.sin(s.angle) * s.radius;

          this._wispCenter
            .copy(camera.position)
            .addScaledVector(this._fwd, streamSpan - depth + 4)
            .addScaledVector(this._camRight, rx)
            .addScaledVector(this._camUp, ry);

          attr.setXYZ(i * 2, this._wispCenter.x, this._wispCenter.y, this._wispCenter.z);
          attr.setXYZ(
            i * 2 + 1,
            this._wispCenter.x - this._fwd.x * streakLen,
            this._wispCenter.y - this._fwd.y * streakLen,
            this._wispCenter.z - this._fwd.z * streakLen
          );
        }
        attr.needsUpdate = true;
        this.wisps.mat.opacity = 0.05 + wispIntensity * 0.14;
        this.wisps.lines.visible = true;
      } else {
        this.wisps.lines.visible = false;
      }
    } else {
      this.leftRibbon.mesh.visible = false;
      this.rightRibbon.mesh.visible = false;
      this.wisps.lines.visible = false;
    }

    // Advance pooled soft prop-wash dust sprites cleanly
    for (const d of this.dustPool) {
      if (!d.sprite.visible) continue;
      d.age += dt;
      const t = d.age / d.duration;
      if (t >= 1) {
        d.sprite.visible = false;
        continue;
      }
      d.sprite.position.addScaledVector(d.vel, dt);
      const sz = d.baseSize * (1 + t * 1.4);
      d.sprite.scale.set(sz, sz * 0.72, 1);
      d.sprite.material.opacity = (1 - t) * 0.26;
    }

    // 5. Burning / Damaged Enemy Bombers & Warships Smoke Plumes
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0 && activeTargets.length > 0 && this.explosions) {
      this.smokeTimer = 0.16;
      for (const t of activeTargets) {
        const hpRatio = t.maxHp > 0 ? t.hp / t.maxHp : 1;
        const isDamagedAlive = t.alive && hpRatio < 0.72;
        const isSinkingOrCrashing =
          !t.alive && (t.crashing || (t.sinkingAge > 0 && t.sinkingAge < 4.5));
        if (!isDamagedAlive && !isSinkingOrCrashing) continue;

        const smokePos = t.position.clone();
        smokePos.x += (Math.random() - 0.5) * (t.isAir ? 4 : 18);
        smokePos.y += t.isAir ? 0.5 : 6.0;
        smokePos.z += (Math.random() - 0.5) * (t.isAir ? 4 : 18);

        this.explosions.spawnSmokePuff(smokePos, {
          onFire: false,
          scale: t.isAir ? 0.95 : 1.75,
        });

        if (hpRatio < 0.42 || isSinkingOrCrashing) {
          this.explosions.spawnSmokePuff(
            smokePos.clone().add(new THREE.Vector3(0, t.isAir ? 0.2 : 1.5, 0)),
            { onFire: true, scale: t.isAir ? 0.75 : 1.35 }
          );
        }
      }
    }
  }
}
