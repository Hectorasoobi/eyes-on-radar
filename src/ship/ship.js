// The connected ship: rooms, doors, lamps, sunlight and the world outside. One scene, no loading between rooms.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadPacked } from '../core/loader.js';
import { ROOMS, DOORS, SEE, ITEMS, Y } from './plan.js';
import { light, setDetail, shipMaterials } from './materials.js';
import { outside, SUN } from './outside.js';
import { crewMaterial, crewUniforms } from './crew.js';
import { blocks, roomAt, EYE } from './nav.js';
import { sunbeams, shaft } from './extras.js';
import { makeFleet } from './fleet.js';
import { shutLight } from './doorlight.js';
export { EYE };
const SUNNY = new Set([
  'side',
  'isl',
  'vest',
  'lobby',
  'command',
  'door:weather',
  'door:island',
  'door:command',
  'door:pass',
  'frame:weather',
  'frame:island',
  'frame:command',
  'frame:pass',
]); // rooms that take part in the shadow map
const EXPO = { cabin: 1.38, side: 0.62, isl: 0.62, vest: 0.92, lobby: 0.9, command: 0.86 };
export async function loadShip(renderer, onStep = () => {}, high = true) {
  const base = import.meta.env.BASE_URL,
    scene = new THREE.Scene(),
    group = new THREE.Group(),
    world = new THREE.Group();
  scene.add(world);
  world.add(group);
  scene.fog = new THREE.FogExp2(0x1a1614, 0.0001); // smoke; always present so no shader has to be rebuilt later
  onStep('ship');
  const firstHalf = loadPacked('ship-a'),
    [mats, sea] = await Promise.all([shipMaterials(base), outside(base, renderer)]),
    rooms = {},
    cells = new Map(),
    doors = {},
    v = new THREE.Vector3();
  let count = 0;
  world.add(sea.group);
  const fleet = makeFleet(sea);
  group.add(sea.deck);
  scene.add(sea.sun, sea.sun.target, sea.hemi);
  // Every fifth painted vertex remembers its baked light, sorted into metre cells, so people can be lit like the room.
  const remember = (o) => {
    o.updateWorldMatrix(true, false);
    const P = o.geometry.attributes.position,
      A = o.geometry.attributes._light;
    for (let i = 0; i < P.count; i += 5) {
      v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      const k = `${Math.floor(v.x)},${Math.floor(v.y)},${Math.floor(v.z)}`;
      let c = cells.get(k);
      if (!c) cells.set(k, (c = []));
      c.push(v.x, v.y, v.z, A.getX(i) ** 2 * 8, A.getY(i) ** 2 * 8, A.getZ(i) ** 2 * 8);
    }
  };
  const probe = (p, r = 1.1) => {
    const s = [0, 0, 0],
      n = Math.ceil(r);
    let w = 0;
    for (let X = -n; X <= n; X++)
      for (let H = -n; H <= n; H++)
        for (let Z = -n; Z <= n; Z++) {
          const c = cells.get(`${Math.floor(p.x) + X},${Math.floor(p.y) + H},${Math.floor(p.z) + Z}`);
          if (!c) continue;
          for (let i = 0; i < c.length; i += 6) {
            const d = (c[i] - p.x) ** 2 + (c[i + 1] - p.y) ** 2 + (c[i + 2] - p.z) ** 2;
            if (d < r * r) {
              s[0] += c[i + 3];
              s[1] += c[i + 4];
              s[2] += c[i + 5];
              w++;
            }
          }
        }
    const a = s.map((x) => x / (w || 1));
    if (p.x > 1 && p.x < 4.5 && p.z > 2.95 && p.z < 7.45 && p.y < Y.A + 2.5) {
      a[1] += a[2] * light.cabinPower.value.z;
      a[2] = 0;
    }
    /* the cabin's third group is its ceiling lamp */ return a;
  };
  const items = {};
  const itemAt = (id) => [ITEMS[id].p[0], ROOMS[ITEMS[id].room].y + ITEMS[id].p[1], ITEMS[id].p[2]];
  for (const id of Object.keys(ITEMS)) {
    const g = (items[id] = new THREE.Group());
    g.position.set(...itemAt(id));
    g.userData.home = g.position.clone();
    group.add(g);
  }
  for (const d of DOORS)
    if (d.leaf) {
      const { hinge: h, into: k, open, stop = 1 } = d.leaf,
        g = new THREE.Group(),
        H =
          d.axis === 'x'
            ? [d.at + k * 0.12, d.y, d.c + h * (d.w / 2 + 0.06)]
            : [d.c + h * (d.w / 2 + 0.06), d.y, d.at + k * 0.12];
      g.position.set(...H);
      group.add(g);
      const box =
        d.axis === 'x'
          ? [d.at - 0.12, d.at + 0.12, d.c - d.w / 2, d.c + d.w / 2]
          : [d.c - d.w / 2, d.c + d.w / 2, d.at - 0.12, d.at + 0.12];
      // Rubber seal: closes the slit between leaf and frame while the door is shut.
      const rr = (w, h, r, y0) => {
          const s = new THREE.Shape(),
            a = w / 2;
          s.moveTo(-a + r, y0);
          s.lineTo(a - r, y0);
          s.quadraticCurveTo(a, y0, a, y0 + r);
          s.lineTo(a, y0 + h - r);
          s.quadraticCurveTo(a, y0 + h, a - r, y0 + h);
          s.lineTo(-a + r, y0 + h);
          s.quadraticCurveTo(-a, y0 + h, -a, y0 + h - r);
          s.lineTo(-a, y0 + r);
          s.quadraticCurveTo(-a, y0, -a + r, y0);
          return s;
        },
        sr = rr(d.w + 0.02, d.h - d.sill + 0.03, 0.22, d.sill - 0.025);
      sr.holes.push(rr(d.w - 0.2, d.h - d.sill - 0.18, 0.13, d.sill + 0.08));
      const seal = new THREE.Mesh(
        new THREE.ShapeGeometry(sr, 6),
        new THREE.MeshBasicMaterial({ color: 0x0e1112, side: 2 }),
      );
      if (d.axis === 'x') seal.rotation.y = Math.PI / 2;
      seal.position.set(d.axis === 'x' ? d.at + k * 0.045 : d.c, d.y, d.axis === 'x' ? d.c : d.at + k * 0.045);
      group.add(seal);
      const wheel = new THREE.Group(),
        turn = (d.axis === 'x' ? (k > 0 ? 0 : Math.PI) : k > 0 ? -Math.PI / 2 : Math.PI / 2) + open;
      g.add(wheel);
      wheel.userData.axis = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
      doors[d.id] = {
        ...d,
        group: g,
        seal,
        wheel,
        spin: 0,
        k: 1,
        want: 1,
        speed: 0.55,
        shine: null, // the light of the leaf while it is shut (doorlight.js)
        get isOpen() {
          return this.k > 0.6;
        },
        turnWheel(a) {
          this.spin = a;
          wheel.quaternion.setFromAxisAngle(wheel.userData.axis, a);
        },
        set(x, now) {
          this.want = x;
          if (now) {
            this.k = x;
            this.turnWheel(0);
            g.rotation.y = -open * (1 - x * stop);
            this.shine?.(x);
          }
          if (x < 0.5) blocks.set('door:' + d.id, [...box, d.y, d.y + 2]);
          else if (now) blocks.delete('door:' + d.id);
        },
        update(dt) {
          seal.visible = this.k < 0.1;
          if (this.k === this.want) return;
          const s = Math.sign(this.want - this.k);
          this.k = Math.max(0, Math.min(1, this.k + s * dt * this.speed));
          if ((s > 0 && this.k >= this.want) || (s < 0 && this.k <= this.want)) this.k = this.want;
          this.pose();
        },
        pose() {
          const e = this.k * this.k * (3 - 2 * this.k);
          g.rotation.y = -open * (1 - e * stop);
          this.shine?.(e);
          if (this.k > 0.7) blocks.delete('door:' + d.id);
        },
      };
    }
  const add = (gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const list = [];
    gltf.scene.traverse((o) => {
      if (o.isMesh) list.push(o);
    });
    for (const o of list) {
      const name = o.material.name,
        raw = o.userData.name || o.parent?.userData.name || o.name,
        room = (raw.includes('|') ? raw : o.parent.name).split('|')[0],
        isWheel = room.startsWith('wheel:'),
        door = room.startsWith('door:') ? doors[room.slice(5)] : isWheel ? doors[room.slice(6)] : null,
        it = room.startsWith('item:') ? room.slice(5) : null,
        envRoom = it
          ? ITEMS[it].room
          : door
            ? door.leaf.into > 0
              ? door.b
              : door.a
            : room.startsWith('frame:')
              ? doors[room.slice(6)].a
              : room;
      o.material = mats.room(name, o.material, envRoom);
      if (/^(paint|deck|deckgrip)$/.test(name) && !door && !it) remember(o);
      const lit = SUNNY.has(room.replace('wheel:', 'door:'));
      o.castShadow = lit && name !== 'glass';
      o.receiveShadow = lit;
      o.userData.room = room;
      if (name === 'glass') o.renderOrder = 5;
      (rooms[room] ??= []).push(o);
      count++;
      if (door) {
        const M = o.matrixWorld.clone();
        M.premultiply(
          new THREE.Matrix4().makeTranslation(-door.group.position.x, -door.group.position.y, -door.group.position.z),
        );
        o.removeFromParent();
        o.matrixAutoUpdate = true;
        if (isWheel) {
          const m = o.material,
            w = m.clone();
          w.defines = { ...m.defines };
          w.onBeforeCompile = m.onBeforeCompile;
          w.customProgramCacheKey = m.customProgramCacheKey;
          w.map = w.normalMap = w.roughnessMap = w.metalnessMap = null;
          w.color.set(0x8f2a1e);
          w.roughness = 0.42;
          w.metalness = 0;
          o.material = w;
          door.paint = w;
          o.geometry.computeBoundingBox();
          const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(M);
          door.wheel.position.copy(c);
          M.premultiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
          {
            const P = o.geometry.attributes.position,
              A = door.wheel.userData.axis;
            let R = 0,
              D = 0,
              n = 0;
            for (let i = 0; i < P.count; i++) R = Math.max(R, Math.abs(v.fromBufferAttribute(P, i).applyMatrix4(M).y));
            for (let i = 0; i < P.count; i++) {
              v.fromBufferAttribute(P, i).applyMatrix4(M);
              const a = Math.abs(v.dot(A));
              if (v.lengthSq() - a * a > (R * 0.88) ** 2) {
                D += a;
                n++;
              }
            }
            door.R = R - 0.012;
            door.D = D / (n || 1); /* where the rim is */
          }
        }
        M.decompose(o.position, o.quaternion, o.scale);
        (isWheel ? door.wheel : door.group).add(o);
      }
      if (it) {
        const M = o.matrixWorld.clone().premultiply(new THREE.Matrix4().makeTranslation(...itemAt(it).map((v) => -v)));
        o.removeFromParent();
        o.matrixAutoUpdate = true;
        M.decompose(o.position, o.quaternion, o.scale);
        items[it].add(o);
      }
    }
    group.add(gltf.scene);
  };
  add(await firstHalf);
  // Real reflections: photograph each room once and use the picture as that room's environment.
  const pm = new THREE.PMREMGenerator(renderer),
    neutral = pm.fromScene(new RoomEnvironment(), 0.04).texture,
    envs = { side: sea.env, isl: sea.env };
  scene.environment = neutral;
  const hide = new Set();
  const photo = (list) => {
    const tm = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    for (const o of hide) {
      o.userData.was = o.visible;
      o.visible = false;
    }
    for (const [k, p] of list) {
      const rt = new THREE.WebGLCubeRenderTarget(
          256 /* as large as the one of the sky: another size means another shader for every material */,
          { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter },
        ),
        cc = new THREE.CubeCamera(0.05, 950, rt);
      cc.position.set(p[0], ROOMS[k].y + p[1], p[2]);
      scene.add(cc);
      cc.update(renderer, scene);
      scene.remove(cc);
      envs[k] = pm.fromCubemap(rt.texture).texture;
      rt.dispose();
      mats.setEnv(k, envs[k]);
      for (const d of Object.values(doors))
        if (d.paint && (d.leaf.into > 0 ? d.b : d.a) === k) {
          d.paint.envMap = envs[k];
          d.paint.needsUpdate = true;
        }
    }
    for (const o of hide) o.visible = o.userData.was;
    renderer.toneMapping = tm;
  };
  // All shaders of the first rooms at once, on every core of the processor. Without this the photographs wait for one after the other, and the loading screen stands still for many seconds.
  if (!high) setDetail(false);
  {
    const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    renderer.setRenderTarget(tiny);
    const built = renderer.compileAsync(scene, new THREE.PerspectiveCamera());
    renderer.setRenderTarget(null);
    await built;
    tiny.dispose();
  }
  sea.sun.shadow.autoUpdate = false;
  onStep('light');
  photo([
    ['cabin', [2.8, 1.4, 5.2]],
    ['corridor', [0, 1.4, 6]],
    ['fore', [0, 1.4, -4]],
    ['mess', [-4.8, 1.5, 12.9]],
    ['berth', [-2.3, 1.4, 6.3]],
    ['galley', [-4.6, 1.5, 19.5]],
  ]);

  // ---- parts that only exist once the upper decks have arrived ----
  const ppi = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 64),
    new THREE.ShaderMaterial({
      uniforms: { t: light.time, on: { value: 0 }, n: { value: 0 }, heat: { value: 0 } },
      vertexShader:
        'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float t,on,n,heat;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){float r=length(u),a=atan(u.x,u.y),s=t*1.15,b=mod(s-a,6.28318)/6.28318,trail=exp(-b*4.2);float g=0.;for(int i=1;i<5;i++)g+=smoothstep(.009,.0,abs(r-float(i)*.235))*.33;g+=smoothstep(.006,0.,min(abs(u.x),abs(u.y)))*.16;float k=trail*.32+smoothstep(.02,0.,b)*.9+g*(.35+trail);k+=h(floor(u*90.)+floor(t*9.))*.05*(.4+trail);
float isl=smoothstep(.62,.7,sin(u.x*7.+2.)*sin(u.y*6.-1.)+.35*sin(u.x*17.+u.y*11.));k+=isl*trail*.5*step(.35,r)*step(u.x*.6+u.y,.1);for(int i=0;i<6;i++){float f=float(i);if(f>=n)break;vec2 q=vec2(.36+.10*f-.03*f*f,.50-.09*f+.05*sin(f*4.))*(1.-.045*mod(t*.03,1.));k+=smoothstep(.036,.012,length(u-q))*(.22+trail*2.1);}
k+=(1.-heat)*0.;vec3 c=vec3(.16,1.,.42)*k*1.7*heat+vec3(.004,.02,.01);c+=vec3(.5,1.,.7)*smoothstep(.02,0.,abs(u.y))*exp(-heat*9.)*step(.001,heat)*2.;gl_FragColor=vec4(c*on*smoothstep(1.,.965,r)+vec3(.003,.006,.005),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }),
  );
  {
    const a = Math.atan2(0.14, 0.57),
      m = new THREE.Matrix4()
        .makeRotationY(-Math.PI / 2)
        .setPosition(2.98, 0, -8.15)
        .multiply(new THREE.Matrix4().makeRotationX(-a).setPosition(0, 1.235, 0.105))
        .multiply(new THREE.Matrix4().makeTranslation(-0.17, 0, 0.022));
    ppi.applyMatrix4(m);
  }
  const knife = new THREE.Group();
  let restDone;
  const rest = new Promise((ok) => (restDone = ok));
  const loadRest = async () => {
    add(await loadPacked('ship-b'));
    for (const d of [doors.weather, doors.island]) {
      d.shine = shutLight(d, rooms);
      d.shine?.(d.k * d.k * (3 - 2 * d.k));
    }
    group.add(ppi, knife);
    {
      const u = crewUniforms();
      u.uAmb.value.set(...probe(v.set(-2.55, 1.42, -5.3), 0.9));
      u.uKey.value.set(-0.2, 0.7, -0.7).normalize();
      u.uWin.value.set(0, 0.1, -1);
      const [cu0] = [0],
        cu = crewMaterial(new THREE.MeshStandardMaterial({ color: 0xb87350, metalness: 1, roughness: 0.32 }), u),
        bk = crewMaterial(new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.35 }), u),
        box = (w, h, d, m, x, y, z) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
          b.position.set(x, y, z);
          knife.add(b);
        };
      for (const s of [-0.1, 0, 0.1]) box(0.012, 0.3, 0.03, cu, s, 0.14, 0);
      box(0.26, 0.03, 0.03, bk, 0, 0.29, 0);
      const h = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.12, 6, 14), bk);
      h.position.set(0, 0.29, -0.08);
      h.rotation.x = Math.PI / 2;
      knife.add(h);
      knife.position.set(-2.55, 1.28, -5.185);
    }
    await api.settle?.();
    /* the shaders of the new rooms first, then their reflections */ mats.setEnv('side', sea.env);
    mats.setEnv('isl', sea.env);
    see('all', null, false);
    photo([
      ['vest', [1.6, 1.4, 22.8]],
      ['pass', [2.2, 1.4, 8]],
      ['lobby', [0.6, 1.5, -1.6]],
      ['command', [-0.9, 1.6, -8.0]],
    ]);
    room = seenKey = '';
    restDone();
    return api;
  };

  // ---- light and visibility per frame ----
  let alarm = 0,
    t = 0,
    room = '',
    seenKey = '',
    expo = 1;
  const bulb = mats.get('bulb'),
    redglass = mats.get('redglass');
  const beam = shaft(light);
  group.add(beam.mesh, beam.motes);
  hide.add(beam.mesh);
  hide.add(beam.motes);
  let ceil = 0;
  const ceilGlass = mats.list('cabin').filter((m) => /^p:lamp:/.test(m.name) && m.emissiveIntensity > 0);
  light.power.value.set(1, 1, 0);
  // From far away or through a closed door the island is just a box behind its windows: the upper one mirrors the sky like window glass, the lower one is dark.
  const core = new THREE.Group(),
    black = new THREE.MeshBasicMaterial({ color: 0x0b0e10 }),
    pane = new THREE.MeshStandardMaterial({ color: 0x6b7b85, roughness: 0.08, metalness: 1 });
  for (const [w, h, d, x, y, z] of [
    [8.5, 2.3, 7.4, -1.0, Y.C + 1.25, -8.95],
    [4.5, 5.6, 5.6, 0.5, Y.F + 2.95, -1.98],
  ]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), h < 3 ? pane : black);
    b.position.set(x, y, z);
    core.add(b);
  }
  core.visible = false;
  group.add(core);
  const beams = sunbeams(SUN, light.time);
  beams.mesh.visible = false;
  group.add(beams.mesh);
  // A closed door hides what is behind it, and hatches only matter from close by.
  const GATE = {
    'corridor>cabin': 'cabin',
    'fore>cabin': 'cabin',
    'cabin>corridor': 'cabin',
    'cabin>fore': 'cabin',
    'cabin>berth': 'cabin',
    'berth>cabin': 'cabin',
    'side>vest': 'weather',
    'vest>side': 'weather',
    'vest>isl': 'weather',
    'vest>pass': 'pass',
    'pass>vest': 'pass',
    'isl>lobby': 'island',
    'side>lobby': 'island',
    'lobby>isl': 'island',
    'lobby>side': 'island',
    'command>lobby': 'command',
    'lobby>command': 'command',
  };
  const sight = (r, p, far) =>
    SEE[r].filter((k) => {
      const g = GATE[r + '>' + k];
      return (
        !(far && /command|lobby/.test(k)) &&
        !(k === 'fore' && r === 'cabin' && p.x > 2.4) &&
        !(k === 'fore' && p.z > 15) &&
        !(g && doors[g].k < 0.02) &&
        !(r === 'pass' && k === 'lobby' && p.z > 7) &&
        !(r === 'corridor' && k === 'vest' && p.z < 10) &&
        !(k === 'berth' && r === 'corridor' && (p.z > 11 || p.z < 2.4)) &&
        !(k === 'galley' && r === 'corridor' && p.z < 10.2)
      );
    });
  const see = (r, list, far) => {
    api.seen = list && new Set(list);
    core.visible = !!far;
    beams.mesh.visible = r === 'command' || !!list?.includes('command');
    for (const [k, L] of Object.entries(rooms)) {
      let on;
      if (!list) on = true;
      else if (k.startsWith('item:')) on = list.includes(ITEMS[k.slice(5)].room);
      else if (/^(door|frame|wheel):/.test(k)) {
        const d = doors[k.split(':')[1]];
        on = list.includes(d.a) || list.includes(d.b);
      } else on = list.includes(k);
      for (const o of L) o.visible = on;
    }
    sea.deck.visible = !list || list.includes('isl') || r === 'side';
    sea.sea.visible = sea.sky.visible = !/^(corridor|fore|mess|pass|berth|galley)$/.test(r);
    beam.show(!!list && list.includes('cabin'));
  };
  const api = {
    scene,
    renderer,
    world,
    group,
    sea,
    fleet,
    ppi,
    knife,
    doors,
    items,
    beam,
    rooms,
    mats,
    probe,
    light,
    envs,
    hide,
    rest,
    loadRest,
    beams,
    setDetail(high) {
      setDetail(high);
      beams.setDetail(high);
      beam.setDetail(high);
    },
    photo,
    get room() {
      return room;
    },
    get count() {
      return count;
    },
    flight: false,
    alarmOn: false,
    blackout: 0,
    lampK: 1,
    ceiling: 0,
    flicker: 0,
    list: 0,
    expoK: 1,
    // Tilt the world instead of the ship, so decks and walking stay level.
    setList(a) {
      api.list = a;
      sea.tilt = a;
      sea.group.rotation.z = -a;
      sea.u.sun.value.copy(SUN);
    },
    update(dt, cam) {
      t += dt;
      light.time.value = t;
      sea.update(t);
      fleet.update(t, dt);
      fleet.group.visible = !api.alone && (api.flight || !/^(corridor|fore|mess|pass)$/.test(room));
      sea.radar.turn(dt, Math.abs(api.list) < 0.02);
      alarm += ((api.alarmOn ? 1 : 0) - alarm) * Math.min(1, dt * 3);
      const pulse = 0.55 + 0.45 * Math.sin(t * 4.4),
        shake = Math.sin(t * 31) * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1) > 0.3 ? 0.35 : 1,
        calm = 1 - 0.02 * Math.max(0, Math.sin(t * 13) * Math.sin(t * 3.1)),
        dead = 1 - api.blackout;
      const lamp = api.lampK * (calm * (1 - api.flicker) + shake * api.flicker) * (1 - alarm * 0.55) * dead;
      light.power.value.set(1, lamp, alarm * (0.35 + pulse) * 1.9 * dead);
      ceil += (api.ceiling - ceil) * Math.min(1, dt * 14);
      light.cabinPower.value.set(3.2, lamp * 1.25, ceil * lamp);
      for (const m of ceilGlass) m.emissiveIntensity = 1.4 * ceil;
      beam.update(cam);
      bulb.color.setRGB(9, 6.6, 4).multiplyScalar(lamp);
      redglass.emissiveIntensity = alarm * pulse * 5 * dead;
      for (const d of Object.values(doors)) d.update(dt);
      if (api.flight) sea.travel(cam.position);
      const k = api.flight ? 'isl' : roomAt(v.copy(cam.position).setY(cam.position.y - EYE));
      const far = k === 'isl' && (api.flight || Math.hypot(cam.position.x + 1, cam.position.z + 5) > 24),
        list = sight(k, cam.position, far),
        now = k + far + list;
      if (now !== seenKey) {
        seenKey = now;
        see(k, list, far);
        sea.sun.shadow.needsUpdate = true;
      }
      if (k !== room) {
        room = k;
        scene.environment = envs[k] ?? neutral;
      }
      if (api.flight) {
        sea.sea.visible = false;
        sea.sky.visible = true;
      } else if (SUNNY.has(room)) sea.follow(cam);
      const e =
        (EXPO[room] ?? 1) *
        (room === 'cabin' ? 1 - 0.27 * ceil : 1) *
        (SUNNY.has(room) ? 1 + 0.62 * sea.u.gloom.value : 1) *
        api.expoK;
      /* outside, the eye gets used to the dark weather */ expo +=
        (e - expo) * Math.min(1, dt * (e < expo ? 1.5 : 0.9));
      renderer.toneMappingExposure = expo;
    },
  };
  return api;
}
