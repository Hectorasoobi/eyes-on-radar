// 1940s Coastal Metropolis (BOSPHORUS_CITY) Procedural Cityscape Builder:
// - Mipmapped & anisotropic 1940s masonry + warm dusk glowing window textures (zero 450p shimmer)
// - 1,600-2,200 instanced European/Mediterranean tenements, pitched-roof buildings, warehouses, and smokestacks
//   anchored -3.5m into terrain (zero floating hillsides)
// - Waterfront cargo piers, gantry cranes, fuel silos, moored merchant vessels & rising chimney smoke
// - 8 sweeping volumetric WW2 AA searchlights + periodic distant dusk flak bursts
// - Iconic flyable steel truss suspension bridge across the narrowest Bosphorus Strait crossing
// - Spatial hash obstacle collision for rooftops, chimneys, bridge towers & roadway deck

import * as THREE from 'three';

function hash2(x, z, seed = 1) {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeSoftSmokeSpriteTex() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0, 'rgba(34, 36, 40, 0.72)');
  g.addColorStop(0.55, 'rgba(42, 44, 48, 0.34)');
  g.addColorStop(1, 'rgba(42, 44, 48, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

function buildFacadeTextures(anisotropy, baseBrickImg = null) {
  const w = 512;
  const h = 512;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dctx = diffCanvas.getContext('2d');

  const emitCanvas = document.createElement('canvas');
  emitCanvas.width = w;
  emitCanvas.height = h;
  const ectx = emitCanvas.getContext('2d');

  // Base weathered brick/stone masonry
  if (baseBrickImg && baseBrickImg.width > 0) {
    dctx.drawImage(baseBrickImg, 0, 0, w, h);
    dctx.fillStyle = 'rgba(205, 192, 174, 0.32)';
    dctx.fillRect(0, 0, w, h);
  } else {
    dctx.fillStyle = '#a3917c';
    dctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      dctx.fillStyle = (y / 16) % 2 === 0 ? 'rgba(65,52,44,0.16)' : 'rgba(255,245,230,0.08)';
      dctx.fillRect(0, y, w, 14);
      dctx.fillStyle = 'rgba(40,32,26,0.28)';
      dctx.fillRect(0, y + 14, w, 2);
    }
  }

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Horizontal 1940s stone belt courses & cornice bands (8 floors stacked vertically)
  const floors = 8;
  const cols = 8;
  const floorH = h / floors;
  const colW = w / cols;

  for (let fl = 0; fl < floors; fl += 1) {
    const fy = fl * floorH;
    // Limestone floor ledge
    dctx.fillStyle = fl === floors - 1 ? 'rgba(68, 62, 56, 0.72)' : 'rgba(222, 210, 192, 0.45)';
    dctx.fillRect(0, fy, w, 5);
    dctx.fillStyle = 'rgba(32, 26, 22, 0.35)';
    dctx.fillRect(0, fy + floorH - 3, w, 3);

    for (let col = 0; col < cols; col += 1) {
      const wx = col * colW + 13;
      const wy = fy + 14;
      const ww = colW - 26;
      const wh = floorH - 24;

      // Dark stone recess frame
      dctx.fillStyle = '#2d2927';
      dctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      const n = hash2(col * 3.1 + fl * 7.3, fl * 2.9, 1943);
      const isLit = fl < floors - 1 && n > 0.74;
      if (isLit) {
        const warm = n > 0.89 ? '#ffd285' : '#d89b52';
        dctx.fillStyle = warm;
        dctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = n > 0.89 ? '#ffbe66' : '#b87832';
        ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      } else {
        dctx.fillStyle = n > 0.35 ? '#20262e' : '#323a44';
        dctx.fillRect(wx, wy, ww, wh);
      }

      // Window mullion bars (subtle cross-pane)
      dctx.fillStyle = 'rgba(24, 22, 20, 0.65)';
      dctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      ectx.fillStyle = '#000000';
      ectx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
    }
  }

  const diffTex = new THREE.CanvasTexture(diffCanvas);
  diffTex.wrapS = THREE.RepeatWrapping;
  diffTex.wrapT = THREE.RepeatWrapping;
  diffTex.generateMipmaps = true;
  diffTex.minFilter = THREE.LinearMipmapLinearFilter;
  diffTex.magFilter = THREE.LinearFilter;
  diffTex.anisotropy = anisotropy;
  diffTex.colorSpace = THREE.SRGBColorSpace;
  diffTex.needsUpdate = true;

  const emitTex = new THREE.CanvasTexture(emitCanvas);
  emitTex.wrapS = THREE.RepeatWrapping;
  emitTex.wrapT = THREE.RepeatWrapping;
  emitTex.generateMipmaps = true;
  emitTex.minFilter = THREE.LinearMipmapLinearFilter;
  emitTex.magFilter = THREE.LinearFilter;
  emitTex.anisotropy = anisotropy;
  emitTex.colorSpace = THREE.SRGBColorSpace;
  emitTex.needsUpdate = true;

  return { diffTex, emitTex };
}

function makeGableRoofGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.54, 0);
  shape.lineTo(0.54, 0);
  shape.lineTo(0, 1);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.04,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -0.52);
  geo.computeVertexNormals();
  return geo;
}

const SEARCHLIGHT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SEARCHLIGHT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    // CylinderGeometry uv.y runs 0 at bottom (base) -> 1 at top (far sky tip)
    float heightFade = pow(1.0 - vUv.y, 1.85) * smoothstep(0.0, 0.05, vUv.y);
    float rim = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.65);
    float alpha = heightFade * rim * uIntensity;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uColor * (0.85 + (1.0 - vUv.y) * 0.6), alpha);
  }
`;

export class CityBuilder {
  constructor({
    rw,
    sampleHeight,
    sampleSlopeNormalY,
    dockyardPad,
    terrainTextures,
    maxAnisotropy = 4,
  }) {
    this.rw = rw;
    this.sampleHeight = sampleHeight;
    this.sampleSlopeNormalY = sampleSlopeNormalY;
    this.dockyardPad = dockyardPad || { x: -1150, z: 1050 };
    this.anisotropy = Math.max(1, Math.min(16, maxAnisotropy || 4));
    this.terrainTextures = terrainTextures;

    this.group = new THREE.Group();
    this.obstacleCells = new Map();
    this.cellSize = 120;

    this.searchlights = [];
    this.chimneySmoke = [];
    this.smokeTex = makeSoftSmokeSpriteTex();
    this.flakTimer = 2.4;

    this.bridgeMeta = this._findBridgeCrossing();
    this._buildAll();
  }

  _registerObstacle(minX, maxX, minZ, maxZ, minY, maxY, reason) {
    const cMinX = Math.floor(minX / this.cellSize);
    const cMaxX = Math.floor(maxX / this.cellSize);
    const cMinZ = Math.floor(minZ / this.cellSize);
    const cMaxZ = Math.floor(maxZ / this.cellSize);
    const entry = { minX, maxX, minZ, maxZ, minY, maxY, reason };
    for (let cx = cMinX; cx <= cMaxX; cx += 1) {
      for (let cz = cMinZ; cz <= cMaxZ; cz += 1) {
        const key = `${cx},${cz}`;
        let list = this.obstacleCells.get(key);
        if (!list) {
          list = [];
          this.obstacleCells.set(key, list);
        }
        list.push(entry);
      }
    }
  }

  checkObstacleCollision(x, y, z) {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const list = this.obstacleCells.get(`${cx},${cz}`);
    if (!list) return null;
    for (let i = 0; i < list.length; i += 1) {
      const o = list[i];
      if (x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ && y >= o.minY && y <= o.maxY) {
        return { hit: true, reason: o.reason, topY: o.maxY };
      }
    }
    return null;
  }

  _findBridgeCrossing() {
    let best = null;
    for (let z = -2400; z <= -1000; z += 120) {
      let inW = false;
      let sx = 0;
      for (let x = -2000; x <= 6800; x += 60) {
        const h = this.sampleHeight(x, z);
        if (h <= 0.8 && !inW) {
          inW = true;
          sx = x;
        } else if (h > 0.8 && inW) {
          inW = false;
          const span = x - sx;
          if (span >= 780 && span <= 1700) {
            const leftShore = this.sampleHeight(sx - 90, z);
            const rightShore = this.sampleHeight(x + 90, z);
            if (leftShore > 3 && rightShore > 3) {
              if (!best || span < best.span) {
                best = {
                  z,
                  xWest: sx - 55,
                  xEast: x + 55,
                  span: x - sx + 110,
                  leftShoreY: leftShore,
                  rightShoreY: rightShore,
                };
              }
            }
          }
        }
      }
    }
    return (
      best || {
        z: -2800,
        xWest: 3820,
        xEast: 4930,
        span: 1110,
        leftShoreY: 14,
        rightShoreY: 28,
      }
    );
  }

  _buildAll() {
    const brickImg = this.terrainTextures?.brickDiff?.image || null;
    const { diffTex, emitTex } = buildFacadeTextures(this.anisotropy, brickImg);
    this.facadeDiffTex = diffTex;
    this.facadeEmitTex = emitTex;

    this.tenementMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: diffTex,
      emissive: new THREE.Color(0xffb866),
      emissiveMap: emitTex,
      emissiveIntensity: 0.62,
      roughness: 0.88,
      metalness: 0.05,
    });

    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.08,
    });

    this.warehouseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: diffTex,
      emissive: new THREE.Color(0xffa94d),
      emissiveMap: emitTex,
      emissiveIntensity: 0.55,
      roughness: 0.9,
      metalness: 0.14,
    });

    this.stackMat = new THREE.MeshStandardMaterial({
      color: 0x4b423f,
      roughness: 0.94,
      metalness: 0.05,
    });

    this._buildBuildings();
    this._buildHarborAndSilos();
    this._buildBridge();
    this._buildSearchlights();
  }

  setWeather(weather = 'sunny') {
    if (weather === 'rainy') {
      this.tenementMat.roughness = 0.14;
      this.tenementMat.metalness = 0.28;
      this.tenementMat.envMapIntensity = 2.3;
      this.tenementMat.emissiveIntensity = 1.15;
      this.roofMat.color.setHex(0xc8ced6);
      this.roofMat.roughness = 0.08;
      this.roofMat.metalness = 0.38;
      this.roofMat.envMapIntensity = 2.4;
      this.warehouseMat.roughness = 0.16;
      this.warehouseMat.metalness = 0.32;
      this.warehouseMat.envMapIntensity = 2.2;
      this.warehouseMat.emissiveIntensity = 1.1;
      this.stackMat.roughness = 0.28;
      this.stackMat.metalness = 0.22;
    } else if (weather === 'snowy') {
      this.tenementMat.roughness = 0.85;
      this.tenementMat.metalness = 0.04;
      this.tenementMat.envMapIntensity = 1.1;
      this.tenementMat.emissiveIntensity = 0.88;
      this.roofMat.color.setHex(0xdce6f0);
      this.roofMat.roughness = 0.5;
      this.roofMat.metalness = 0.06;
      this.roofMat.envMapIntensity = 1.2;
      this.warehouseMat.roughness = 0.84;
      this.warehouseMat.metalness = 0.08;
      this.warehouseMat.envMapIntensity = 1.05;
      this.warehouseMat.emissiveIntensity = 0.82;
      this.stackMat.roughness = 0.88;
      this.stackMat.metalness = 0.05;
    } else if (weather === 'foggy') {
      this.tenementMat.roughness = 0.86;
      this.tenementMat.metalness = 0.05;
      this.tenementMat.envMapIntensity = 0.9;
      this.tenementMat.emissiveIntensity = 1.05;
      this.roofMat.color.setHex(0xffffff);
      this.roofMat.roughness = 0.8;
      this.roofMat.metalness = 0.08;
      this.warehouseMat.roughness = 0.88;
      this.warehouseMat.metalness = 0.12;
      this.warehouseMat.emissiveIntensity = 0.98;
      this.stackMat.roughness = 0.92;
    } else {
      this.tenementMat.roughness = 0.88;
      this.tenementMat.metalness = 0.05;
      this.tenementMat.envMapIntensity = 1.0;
      this.tenementMat.emissiveIntensity = 0.62;
      this.roofMat.color.setHex(0xffffff);
      this.roofMat.roughness = 0.82;
      this.roofMat.metalness = 0.08;
      this.roofMat.envMapIntensity = 1.0;
      this.warehouseMat.roughness = 0.9;
      this.warehouseMat.metalness = 0.14;
      this.warehouseMat.envMapIntensity = 1.0;
      this.warehouseMat.emissiveIntensity = 0.55;
      this.stackMat.roughness = 0.94;
      this.stackMat.metalness = 0.05;
    }
  }

  _buildBuildings() {
    const rw = this.rw;
    const bridge = this.bridgeMeta;
    const dock = this.dockyardPad;

    const candidates = [];
    for (let gx = -6900; gx <= 6900; gx += 58) {
      for (let gz = -6900; gz <= 6900; gz += 58) {
        const jx = (hash2(gx, gz, 11) - 0.5) * 24;
        const jz = (hash2(gx, gz, 23) - 0.5) * 24;
        const x = gx + jx;
        const z = gz + jz;

        // Carve natural 1940s boulevards & open plazas
        const avenueBand = Math.abs(Math.sin(x * 0.0041 + z * 0.0012));
        if (avenueBand < 0.14) continue;

        // Keep runway & North/South approach corridor completely clear
        if (Math.abs(x - rw.x) < 340 && z > 3000) continue;

        // Keep Industrial Dockyard mission target pad & bridge abutments clear
        if (Math.hypot(x - dock.x, z - dock.z) < 285) continue;
        if (
          Math.abs(z - bridge.z) < 160 &&
          (Math.abs(x - bridge.xWest) < 220 || Math.abs(x - bridge.xEast) < 220)
        ) {
          continue;
        }

        const h = this.sampleHeight(x, z);
        if (h <= 4.0 || h >= 130.0) continue;

        const ny = this.sampleSlopeNormalY(x, z);
        if (ny < 0.951) continue; // < 18 deg slope

        candidates.push({ x, z, h, rngA: hash2(gx, gz, 37), rngB: hash2(gx, gz, 59) });
      }
    }

    // Subsample deterministically to ~2,400-2,600 crisp buildings while keeping dense shores
    const maxBuildings = 2600;
    let selected = candidates;
    if (candidates.length > maxBuildings) {
      const keepProb = maxBuildings / candidates.length;
      selected = [];
      for (let i = 0; i < candidates.length; i += 1) {
        const c = candidates[i];
        const coastBonus = c.h < 42 ? 0.22 : 0;
        if (hash2(c.x * 0.1, c.z * 0.1, 71) < keepProb + coastBonus && selected.length < maxBuildings) {
          selected.push(c);
        }
      }
    }

    const tenements = [];
    const pitched = [];
    const warehouses = [];
    const smokestacks = [];

    const facadePalette = [
      new THREE.Color(0xc9bba6),
      new THREE.Color(0xa89b8d),
      new THREE.Color(0x8e8379),
      new THREE.Color(0xb69c84),
      new THREE.Color(0x7b7570),
    ];
    const roofPalette = [
      new THREE.Color(0x8e4835),
      new THREE.Color(0x7c3e2e),
      new THREE.Color(0x4b5159),
      new THREE.Color(0x694234),
    ];

    for (let i = 0; i < selected.length; i += 1) {
      const c = selected[i];
      const rotY = Math.floor(c.rngA * 4) * (Math.PI * 0.5) + (c.rngB - 0.5) * 0.2;

      if (c.h < 34 && c.rngA > 0.935 && smokestacks.length < 56) {
        const rad = 4.6 + c.rngB * 1.8;
        const height = 34 + c.rngA * 22;
        smokestacks.push({ x: c.x, z: c.z, groundY: c.h, w: rad, h: height, d: rad, rotY });
        this._registerObstacle(
          c.x - rad * 0.55,
          c.x + rad * 0.55,
          c.z - rad * 0.55,
          c.z + rad * 0.55,
          c.h - 2,
          c.h + height,
          'BUILDING IMPACT'
        );
      } else if (c.h < 32 && c.rngB > 0.78) {
        const w = 26 + c.rngA * 18;
        const d = 16 + c.rngB * 11;
        const height = 10 + c.rngA * 6.5;
        warehouses.push({
          x: c.x,
          z: c.z,
          groundY: c.h,
          w,
          h: height,
          d,
          rotY,
          color: new THREE.Color(0x8e867c).lerp(facadePalette[i % facadePalette.length], 0.4),
        });
        const halfR = Math.max(w, d) * 0.52;
        this._registerObstacle(
          c.x - halfR,
          c.x + halfR,
          c.z - halfR,
          c.z + halfR,
          c.h - 2,
          c.h + height,
          'BUILDING IMPACT'
        );
      } else if (c.rngB > 0.56) {
        const w = 18 + c.rngA * 12;
        const d = 17 + c.rngB * 10;
        const height = 13 + c.rngA * 12;
        const roofH = 4.2 + c.rngB * 2.5;
        pitched.push({
          x: c.x,
          z: c.z,
          groundY: c.h,
          w,
          h: height,
          d,
          roofH,
          rotY,
          color: facadePalette[i % facadePalette.length],
          roofColor: roofPalette[i % roofPalette.length],
        });
        const halfR = Math.max(w, d) * 0.52;
        this._registerObstacle(
          c.x - halfR,
          c.x + halfR,
          c.z - halfR,
          c.z + halfR,
          c.h - 2,
          c.h + height + roofH,
          'BUILDING IMPACT'
        );
      } else {
        const w = 19 + c.rngA * 12;
        const d = 18 + c.rngB * 9;
        const height = 18 + c.rngA * 22;
        tenements.push({
          x: c.x,
          z: c.z,
          groundY: c.h,
          w,
          h: height,
          d,
          rotY,
          color: facadePalette[i % facadePalette.length],
        });
        const halfR = Math.max(w, d) * 0.52;
        this._registerObstacle(
          c.x - halfR,
          c.x + halfR,
          c.z - halfR,
          c.z + halfR,
          c.h - 2,
          c.h + height,
          'BUILDING IMPACT'
        );
      }
    }

    const dummy = new THREE.Object3D();
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0.5, 0); // pivot strictly at base y=0 so -3.5m embed guarantees zero floating

    const addBoxArchetype = (list, mat) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(boxGeo, mat, list.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i += 1) {
        const b = list[i];
        dummy.position.set(b.x, b.groundY - 3.5, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h + 3.5, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        if (b.color) inst.setColorAt(i, b.color);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.group.add(inst);
    };

    addBoxArchetype(tenements, this.tenementMat);
    addBoxArchetype(pitched, this.tenementMat);
    addBoxArchetype(warehouses, this.warehouseMat);

    if (pitched.length > 0) {
      const roofGeo = makeGableRoofGeometry();
      const roofInst = new THREE.InstancedMesh(roofGeo, this.roofMat, pitched.length);
      roofInst.receiveShadow = true;
      for (let i = 0; i < pitched.length; i += 1) {
        const b = pitched[i];
        dummy.position.set(b.x, b.groundY + b.h, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.roofH, b.d);
        dummy.updateMatrix();
        roofInst.setMatrixAt(i, dummy.matrix);
        roofInst.setColorAt(i, b.roofColor);
      }
      roofInst.instanceMatrix.needsUpdate = true;
      if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
      this.group.add(roofInst);
    }

    if (smokestacks.length > 0) {
      const stackGeo = new THREE.CylinderGeometry(0.32, 0.52, 1, 8);
      stackGeo.translate(0, 0.5, 0);
      const stackInst = new THREE.InstancedMesh(stackGeo, this.stackMat, smokestacks.length);
      for (let i = 0; i < smokestacks.length; i += 1) {
        const s = smokestacks[i];
        dummy.position.set(s.x, s.groundY - 3.5, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(s.w, s.h + 3.5, s.d);
        dummy.updateMatrix();
        stackInst.setMatrixAt(i, dummy.matrix);
      }
      stackInst.instanceMatrix.needsUpdate = true;
      this.group.add(stackInst);

      // Rising factory chimney smoke columns on up to 14 waterfront stacks
      const emitters = smokestacks.slice(0, 14);
      for (const em of emitters) {
        for (let p = 0; p < 4; p += 1) {
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.smokeTex,
              color: 0x3b3e45,
              transparent: true,
              opacity: 0.42,
              depthWrite: false,
            })
          );
          const basePos = new THREE.Vector3(em.x, em.groundY + em.h + 1.5, em.z);
          sp.position.copy(basePos);
          this.group.add(sp);
          this.chimneySmoke.push({
            sprite: sp,
            base: basePos,
            phase: p / 4 + hash2(em.x, em.z, 99) * 0.5,
            speed: 0.11 + hash2(em.x, em.z, 107) * 0.04,
          });
        }
      }
    }
  }

  _buildHarborAndSilos() {
    // Scan Bosphorus shoreline transitions for waterfront piers, gantry cranes, silos & moored hulls
    const piers = [];
    const silos = [];
    const ships = [];
    const rw = this.rw;
    const dock = this.dockyardPad;

    for (let z = -2600; z <= 2500 && piers.length < 14; z += 360) {
      for (let x = -3400; x <= 4800 && piers.length < 14; x += 220) {
        if (Math.hypot(x - dock.x, z - dock.z) < 260) continue;
        if (Math.abs(x - rw.x) < 300 && z > 3200) continue;
        const hHere = this.sampleHeight(x, z);
        if (hHere < 2.0 || hHere > 18.0) continue;

        const eastWater = this.sampleHeight(x + 120, z) <= 0.2;
        const westWater = this.sampleHeight(x - 120, z) <= 0.2;
        if (!eastWater && !westWater) continue;

        const dirX = eastWater ? 1 : -1;
        piers.push({ x: x + dirX * 55, y: 2.2, z, dirX });
        silos.push({ x: x - dirX * 38, y: hHere - 2.0, z: z - 24 });
        silos.push({ x: x - dirX * 38, y: hHere - 2.0, z: z + 24 });
        if (ships.length < 8) {
          ships.push({ x: x + dirX * 125, z: z + (ships.length % 2 === 0 ? 18 : -18), dirX });
        }
        x += 440;
      }
    }

    const dummy = new THREE.Object3D();

    if (piers.length > 0) {
      const pierGeo = new THREE.BoxGeometry(92, 3.2, 20);
      const pierMat = new THREE.MeshStandardMaterial({
        color: 0x6f6c66,
        roughness: 0.92,
      });
      const pierInst = new THREE.InstancedMesh(pierGeo, pierMat, piers.length);
      for (let i = 0; i < piers.length; i += 1) {
        dummy.position.set(piers[i].x, piers[i].y, piers[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pierInst.setMatrixAt(i, dummy.matrix);
      }
      pierInst.instanceMatrix.needsUpdate = true;
      this.group.add(pierInst);

      // Harbor Gantry Cranes (vertical tower + jib arm merged conceptually as 2 instanced meshes)
      const craneTowerGeo = new THREE.BoxGeometry(4.2, 24, 4.2);
      craneTowerGeo.translate(0, 12, 0);
      const craneArmGeo = new THREE.BoxGeometry(28, 2.8, 3.2);
      const craneMat = new THREE.MeshStandardMaterial({
        color: 0x8b4632,
        roughness: 0.85,
        metalness: 0.25,
      });
      const tInst = new THREE.InstancedMesh(craneTowerGeo, craneMat, piers.length);
      const aInst = new THREE.InstancedMesh(craneArmGeo, craneMat, piers.length);
      for (let i = 0; i < piers.length; i += 1) {
        const p = piers[i];
        dummy.position.set(p.x, p.y + 1.5, p.z - 5);
        dummy.rotation.set(0, p.dirX > 0 ? 0.2 : Math.PI - 0.2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x + p.dirX * 10, p.y + 23.5, p.z - 5);
        dummy.rotation.set(0, 0, p.dirX * 0.22);
        dummy.updateMatrix();
        aInst.setMatrixAt(i, dummy.matrix);
      }
      tInst.instanceMatrix.needsUpdate = true;
      aInst.instanceMatrix.needsUpdate = true;
      this.group.add(tInst, aInst);
    }

    if (silos.length > 0) {
      const siloGeo = new THREE.CylinderGeometry(9.5, 9.5, 16, 12);
      siloGeo.translate(0, 8, 0);
      const siloMat = new THREE.MeshStandardMaterial({
        color: 0xb7b4ad,
        roughness: 0.68,
        metalness: 0.25,
      });
      const sInst = new THREE.InstancedMesh(siloGeo, siloMat, silos.length);
      for (let i = 0; i < silos.length; i += 1) {
        dummy.position.set(silos[i].x, silos[i].y, silos[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sInst.setMatrixAt(i, dummy.matrix);
      }
      sInst.instanceMatrix.needsUpdate = true;
      this.group.add(sInst);
    }

    if (ships.length > 0) {
      const hullGeo = new THREE.BoxGeometry(16, 8, 72);
      const shipMat = new THREE.MeshStandardMaterial({
        color: 0x3b444e,
        roughness: 0.85,
        metalness: 0.15,
      });
      const shipInst = new THREE.InstancedMesh(hullGeo, shipMat, ships.length);
      for (let i = 0; i < ships.length; i += 1) {
        dummy.position.set(ships[i].x, 3.0, ships[i].z);
        dummy.rotation.set(0, (i % 2 === 0 ? 0.08 : -0.08), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        shipInst.setMatrixAt(i, dummy.matrix);
      }
      shipInst.instanceMatrix.needsUpdate = true;
      this.group.add(shipInst);
    }
  }

  _buildBridge() {
    const b = this.bridgeMeta;
    const deckY = 62;
    const deckW = 26;
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x4b5561,
      roughness: 0.65,
      metalness: 0.45,
    });
    const pierMat = new THREE.MeshStandardMaterial({
      color: 0x77746d,
      roughness: 0.92,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x2c323b,
      roughness: 0.55,
      metalness: 0.6,
    });

    const bridgeGroup = new THREE.Group();

    // Shore anchor piers
    for (const ax of [b.xWest, b.xEast]) {
      const abut = new THREE.Mesh(new THREE.BoxGeometry(46, deckY + 24, 34), pierMat);
      abut.position.set(ax, (deckY - 12) * 0.5, b.z);
      bridgeGroup.add(abut);
    }

    // Main roadway truss deck (58m fly-under clearance!)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.span, 6.5, deckW), steelMat);
    deck.position.set((b.xWest + b.xEast) * 0.5, deckY, b.z);
    bridgeGroup.add(deck);
    this._registerObstacle(
      b.xWest - 20,
      b.xEast + 20,
      b.z - deckW * 0.52,
      b.z + deckW * 0.52,
      deckY - 4,
      deckY + 5,
      'BRIDGE IMPACT'
    );

    // Warm HDR roadway lamps along the bridge span
    const lampMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.72, 0.34).multiplyScalar(2.1),
      toneMapped: false,
    });
    const lampCount = 24;
    const lampInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.85, 6, 6),
      lampMat,
      lampCount * 2
    );
    const dummy = new THREE.Object3D();
    let lIdx = 0;
    for (let i = 0; i < lampCount; i += 1) {
      const lx = THREE.MathUtils.lerp(b.xWest + 35, b.xEast - 35, i / (lampCount - 1));
      for (const lzOff of [-deckW * 0.44, deckW * 0.44]) {
        dummy.position.set(lx, deckY + 5.2, b.z + lzOff);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampInst.setMatrixAt(lIdx++, dummy.matrix);
      }
    }
    lampInst.instanceMatrix.needsUpdate = true;
    bridgeGroup.add(lampInst);

    // Monumental 152m twin-leg suspension towers trisecting the strait
    const t1X = THREE.MathUtils.lerp(b.xWest, b.xEast, 0.31);
    const t2X = THREE.MathUtils.lerp(b.xWest, b.xEast, 0.69);
    const towerH = 152;

    for (const tx of [t1X, t2X]) {
      const caisson = new THREE.Mesh(new THREE.BoxGeometry(22, 24, 38), pierMat);
      caisson.position.set(tx, 2, b.z);
      bridgeGroup.add(caisson);

      for (const sideZ of [-deckW * 0.54, deckW * 0.54]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(7.5, towerH, 7.5), steelMat);
        leg.position.set(tx, towerH * 0.5 - 6, b.z + sideZ);
        bridgeGroup.add(leg);
      }
      for (const braceY of [88, 120, 144]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(6.5, 5.5, deckW + 6), steelMat);
        brace.position.set(tx, braceY, b.z);
        bridgeGroup.add(brace);
      }

      // Red aviation obstruction beacons on tower tops
      for (const sideZ of [-deckW * 0.54, deckW * 0.54]) {
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(1.4, 6, 6),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(1.0, 0.16, 0.12).multiplyScalar(2.6),
            toneMapped: false,
          })
        );
        beacon.position.set(tx, towerH - 4, b.z + sideZ);
        bridgeGroup.add(beacon);
      }

      this._registerObstacle(tx - 10, tx + 10, b.z - 19, b.z + 19, -4, towerH - 5, 'BRIDGE IMPACT');
    }

    // Parabolic main suspension cables + vertical suspender rods
    const cablePtsL = [];
    const cablePtsR = [];
    const segments = 28;
    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments;
      const cx = THREE.MathUtils.lerp(b.xWest, b.xEast, u);
      let cy = deckY + 6;
      if (cx < t1X) {
        const f = (cx - b.xWest) / (t1X - b.xWest);
        cy = THREE.MathUtils.lerp(deckY + 6, towerH - 8, f * f);
      } else if (cx <= t2X) {
        const f = ((cx - t1X) / (t2X - t1X)) * 2 - 1;
        cy = deckY + 12 + f * f * (towerH - 8 - (deckY + 12));
      } else {
        const f = (b.xEast - cx) / (b.xEast - t2X);
        cy = THREE.MathUtils.lerp(deckY + 6, towerH - 8, f * f);
      }
      cablePtsL.push(new THREE.Vector3(cx, cy, b.z - deckW * 0.54));
      cablePtsR.push(new THREE.Vector3(cx, cy, b.z + deckW * 0.54));
    }

    for (const pts of [cablePtsL, cablePtsR]) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 1.05, 5, false), cableMat);
      bridgeGroup.add(tube);
    }

    // Vertical suspender hangers
    const rodCount = 16;
    const rodInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.28, 0.28, 1, 4),
      cableMat,
      rodCount * 2
    );
    let rIdx = 0;
    for (let i = 1; i < rodCount + 1; i += 1) {
      const u = i / (rodCount + 1);
      const ptL = cablePtsL[Math.min(segments, Math.round(u * segments))];
      const len = Math.max(4, ptL.y - deckY);
      for (const lz of [-deckW * 0.54, deckW * 0.54]) {
        dummy.position.set(ptL.x, deckY + len * 0.5, b.z + lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, len, 1);
        dummy.updateMatrix();
        rodInst.setMatrixAt(rIdx++, dummy.matrix);
      }
    }
    rodInst.instanceMatrix.needsUpdate = true;
    bridgeGroup.add(rodInst);

    this.group.add(bridgeGroup);
  }

  _buildSearchlights() {
    const sites = [
      { x: -1650, z: 1850 },
      { x: -950, z: -200 },
      { x: 2450, z: 950 },
      { x: 3150, z: -1250 },
      { x: -2850, z: -1400 },
      { x: 1800, z: 2400 },
      { x: 4650, z: -3100 },
      { x: -520, z: 3450 },
    ];

    const coneGeo = new THREE.CylinderGeometry(78, 2.2, 1480, 12, 1, true);
    coneGeo.translate(0, 740, 0);
    const housingGeo = new THREE.BoxGeometry(5.5, 4.5, 5.5);
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x3f473e, roughness: 0.9 });

    for (let i = 0; i < sites.length; i += 1) {
      let sx = sites[i].x;
      const sz = sites[i].z;
      let sy = this.sampleHeight(sx, sz);
      if (sy < 4) {
        // Nudge inland if needed
        sx += sx < 1500 ? -450 : 450;
        sy = Math.max(6, this.sampleHeight(sx, sz));
      }

      const pivot = new THREE.Group();
      pivot.position.set(sx, sy, sz);

      const base = new THREE.Mesh(housingGeo, housingMat);
      base.position.y = 2.0;
      pivot.add(base);

      const beamMat = new THREE.ShaderMaterial({
        vertexShader: SEARCHLIGHT_VERTEX,
        fragmentShader: SEARCHLIGHT_FRAGMENT,
        uniforms: {
          uColor: { value: new THREE.Color(0xfff0c8) },
          uIntensity: { value: 0.24 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const beam = new THREE.Mesh(coneGeo, beamMat);
      beam.position.y = 3.5;
      pivot.add(beam);

      this.group.add(pivot);
      this.searchlights.push({
        beam,
        phase: i * 1.17,
        speed: 0.26 + (i % 3) * 0.08,
        baseYaw: (i % 2 === 0 ? 0.5 : -0.5) + i * 0.65,
      });
    }
  }

  update(dt, elapsed, windState = null, playerPos = null, explosions = null) {
    // Sweep AA Searchlights slowly across the dusk sky
    for (const s of this.searchlights) {
      const yaw = s.baseYaw + Math.sin(elapsed * s.speed + s.phase) * 0.65;
      const tilt = 0.34 + Math.cos(elapsed * s.speed * 0.72 + s.phase) * 0.22;
      s.beam.rotation.order = 'YXZ';
      s.beam.rotation.y = yaw;
      s.beam.rotation.x = tilt;
    }

    // Drift industrial chimney smoke columns downwind
    const wx = windState ? windState.x * 1.4 : 11;
    const wz = windState ? windState.z * 1.4 : 4;
    for (const c of this.chimneySmoke) {
      c.phase = (c.phase + dt * c.speed) % 1.0;
      const rise = c.phase * 145;
      c.sprite.position.set(
        c.base.x + wx * c.phase * 5.2,
        c.base.y + rise,
        c.base.z + wz * c.phase * 5.2
      );
      const sz = 14 + c.phase * 52;
      c.sprite.scale.set(sz, sz * 0.85, 1);
      c.sprite.material.opacity = Math.sin(c.phase * Math.PI) * 0.36;
    }

    // Ambient distant anti-aircraft flak bursts over the strait skyline (non-damaging atmosphere)
    if (explosions && playerPos && playerPos.y > 40) {
      this.flakTimer -= dt;
      if (this.flakTimer <= 0) {
        this.flakTimer = 3.2 + Math.random() * 2.4;
        const idx = Math.floor(Math.random() * this.searchlights.length);
        const src = this.searchlights[idx];
        const fx = src.beam.parent.position.x + (Math.random() - 0.5) * 900;
        const fz = src.beam.parent.position.z + (Math.random() - 0.5) * 900;
        const fy = 420 + Math.random() * 680;
        const burst = new THREE.Vector3(fx, fy, fz);
        if (burst.distanceTo(playerPos) > 480) {
          explosions.spawnFlakBurst(burst);
        }
      }
    }
  }
}
