// Wingtip Contrail Ribbons & Damaged Target Fire/Smoke Trail Emitters.
// Renders clean fading low-poly ribbon trails from the player's wingtips (stronger in high-G banks & WEP)
// and emits billowing PS1 black smoke & flame plumes from damaged bombers and burning warships.

import * as THREE from 'three';

const TRAIL_POINTS = 22;

function createRibbon(scene) {
  const positions = new Float32Array(TRAIL_POINTS * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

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
    color: 0xffeedd,
    transparent: true,
    opacity: 0.36,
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

export class FlightTrailsManager {
  constructor(scene, explosionManager) {
    this.scene = scene;
    this.explosions = explosionManager;
    this.leftRibbon = createRibbon(scene);
    this.rightRibbon = createRibbon(scene);

    this.sampleTimer = 0;
    this.smokeTimer = 0;
    this._wingL = new THREE.Vector3();
    this._wingR = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._qCombined = new THREE.Quaternion();
    this._qBank = new THREE.Quaternion();
    this._zAxis = new THREE.Vector3(0, 0, 1);
  }

  clear() {
    this.leftRibbon.initialized = false;
    this.rightRibbon.initialized = false;
    this.leftRibbon.mesh.visible = false;
    this.rightRibbon.mesh.visible = false;
    this.sampleTimer = 0;
    this.smokeTimer = 0;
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

  update(dt, _elapsed, aircraft, activeTargets = []) {
    // 1. Wingtip Contrail Ribbons on Player Aircraft
    if (aircraft && aircraft.alive && aircraft.root.visible && !aircraft.onGround && (aircraft.iasKmh || 0) > 190) {
      this._qBank.setFromAxisAngle(this._zAxis, aircraft.bank);
      this._qCombined.copy(aircraft.root.quaternion).multiply(this._qBank);

      this._wingL.set(-5.2, 0.05, 0.9).applyQuaternion(this._qCombined).add(aircraft.root.position);
      this._wingR.set(5.2, 0.05, 0.9).applyQuaternion(this._qCombined).add(aircraft.root.position);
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
      if (this.sampleTimer >= 0.025) {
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

      const gLoad = Math.abs(aircraft.bank) > 0.32 ? 1.0 : 0.35;
      const intensity = aircraft.isBoosting ? 1.0 : gLoad;
      this.leftRibbon.mat.opacity = 0.14 + intensity * 0.3;
      this.rightRibbon.mat.opacity = 0.14 + intensity * 0.3;

      const width = aircraft.isBoosting ? 0.32 : 0.2;
      this._updateRibbonGeometry(this.leftRibbon, this._up, width);
      this._updateRibbonGeometry(this.rightRibbon, this._up, width);
      this.leftRibbon.mesh.visible = true;
      this.rightRibbon.mesh.visible = true;
    } else {
      this.leftRibbon.mesh.visible = false;
      this.rightRibbon.mesh.visible = false;
    }

    // 2. Burning / Damaged Bomber & Warship PS1 Smoke Plumes
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0 && activeTargets.length > 0 && this.explosions) {
      this.smokeTimer = 0.16;
      for (const t of activeTargets) {
        const hpRatio = t.maxHp > 0 ? t.hp / t.maxHp : 1;
        const isDamagedAlive = t.alive && hpRatio < 0.72;
        const isSinkingOrCrashing = !t.alive && (t.crashing || (t.sinkingAge > 0 && t.sinkingAge < 4.5));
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
