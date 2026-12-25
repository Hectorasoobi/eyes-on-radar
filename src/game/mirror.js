// The mirror over the wash basin is a real one: while somebody stands near it, the cabin is drawn a second time, as the glass sees it.
// In the glass the player has a head (his own camera never sees it), and on the left cheek the morning's slap is still to be seen.
import * as THREE from 'three';
import { G } from './game.js';
import { createMimic } from '../ship/mimic.js';
const { Y, audio } = G,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  X = V(1, 0, 0),
  UP = V(0, 1, 0),
  clamp = THREE.MathUtils.clamp;
// the glass: it hangs on the wall x = GLASS.x and looks along +x
const GLASS = { x: 1.0935, z: [3.24, 3.56], y: [Y.A + 1.325, Y.A + 1.775] },
  MID = V(GLASS.x, (GLASS.y[0] + GLASS.y[1]) / 2, (GLASS.z[0] + GLASS.z[1]) / 2);
let mesh = null,
  target = null,
  mimic = null,
  mood = null,
  every = 0,
  lastT = 0;
const cam = new THREE.PerspectiveCamera(),
  slap = { value: 0 };
cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;

// An old glass: the silver has gone at the rim, there are a few blind spots, and one corner is cracked.
function wear() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 360;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 360);
  const spot = (x, y, r, a) => {
    const k = g.createRadialGradient(x, y, 0, x, y, r);
    k.addColorStop(0, `rgba(255,0,0,${a})`);
    k.addColorStop(1, 'rgba(255,0,0,0)');
    g.fillStyle = k;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  let s = 7;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const side = Math.floor(rnd() * 4),
      d = rnd() ** 3 * 34,
      a = rnd();
    spot(
      side < 2 ? (side ? 256 - d : d) : a * 256,
      side < 2 ? a * 360 : side > 2 ? 360 - d : d,
      3 + rnd() * 15,
      0.3 * rnd() + 0.12,
    );
  }
  for (let i = 0; i < 26; i++) spot(rnd() * 256, rnd() * 360, 1 + rnd() * 3, 0.35);
  g.globalCompositeOperation = 'lighter';
  // the wiped haze of many mornings
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(0,${70 + rnd() * 90},0,.10)`;
    g.lineWidth = 6 + rnd() * 20;
    g.beginPath();
    const y = rnd() * 400 - 20;
    g.moveTo(-10, y);
    g.quadraticCurveTo(128, y - 60 + rnd() * 50, 270, y + rnd() * 30);
    g.stroke();
  }
  g.strokeStyle = 'rgba(0,0,255,.95)';
  g.lineWidth = 1.3;
  for (const p of [
    [256, 52, 226, 40, 205, 22, 196, 0],
    [226, 40, 232, 18, 228, 0],
    [205, 22, 214, 8, 212, 0],
  ]) {
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// The reddened cheek: worked out on the resting face, so that it stays on the skin whatever the face does.
function blush(body) {
  body.root.traverse((o) => {
    if (!o.isSkinnedMesh || !/head/.test(o.material.name)) return;
    const sk = o.skeleton,
      at = (n) => {
        const i = sk.bones.findIndex((b) => b.name === 'Bip01_' + n);
        return V(0, 0, 0).applyMatrix4(sk.boneInverses[i].clone().invert()).applyMatrix4(o.bindMatrix.clone().invert());
      },
      L = at('LCheek'),
      R = at('RCheek'),
      M = at('LMasseter'),
      wide = L.distanceTo(R), // about 7 cm on every face
      mid = L.clone()
        .lerp(M, 0.45)
        .addScaledVector(L.clone().sub(R).normalize(), wide * 0.12),
      m = o.material,
      first = m.onBeforeCompile,
      key = m.customProgramCacheKey;
    m.onBeforeCompile = (s) => {
      first(s);
      Object.assign(s.uniforms, {
        uSlap: slap,
        uCheek: { value: new THREE.Vector4(mid.x, mid.y, mid.z, wide * 0.78) },
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;uniform vec4 uCheek;uniform float uSlap;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{ vec3 e=(vSkin-uCheek.xyz)/uCheek.w;float r=length(e),k=uSlap*(1.-smoothstep(.25,1.05,r));
// a warm patch, with only a hint of four fingers in it
float f=.5+.5*sin(e.y*9.5+e.z*3.+.6);k*=.8+.2*f;
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.22,.40,.36)+vec3(.035,0.,0.),clamp(k,0.,1.)*.88); }`,
        );
    };
    m.customProgramCacheKey = () => key.call(m) + 'slap';
    m.needsUpdate = true;
  });
}

export function buildMirror() {
  const hi = G.quality === 'high';
  target = new THREE.WebGLRenderTarget(hi ? 640 : 320, hi ? 900 : 450, {
    type: THREE.HalfFloatType,
    samples: hi ? 4 : 0,
    generateMipmaps: false,
  });
  mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GLASS.z[1] - GLASS.z[0], GLASS.y[1] - GLASS.y[0]).rotateY(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: target.texture }, wear: { value: wear() } },
      vertexShader:
        'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // the picture is taken straight through the rectangle of the glass: its left edge is the end with the smaller z
      fragmentShader: `uniform sampler2D map,wear;varying vec2 vU;
void main(){vec3 w=texture2D(wear,vU).rgb;vec2 q=vec2(1.-vU.x,vU.y)+w.b*vec2(.012,.006);
vec3 c=texture2D(map,q).rgb*vec3(.86,.9,.88);
c=mix(c,vec3(dot(c,vec3(.33)))*1.04+.004,w.g*.32);
c=mix(c,vec3(.018,.015,.012),clamp(w.r*1.15,0.,.93));c+=w.b*.10*(.3+c);
gl_FragColor=vec4(c,1.);}`,
      toneMapped: false,
    }),
  );
  mesh.name = 'mirror';
  mesh.position.copy(MID);
  G.ship.world.add(mesh);
  blush(G.body);
  mimic = createMimic(G.body.bone, 3.1);
  G.mirror = { draw, slap };
}

// How red it still is: it does not go away in thirty seconds.
const sore = () => {
  const t = G.state?.slapped;
  if (t === undefined) return 0.85;
  const s = G.time - t;
  return s < 0 ? 0 : 1 - 0.65 * clamp((s - 150) / 240, 0, 1);
};

const cone = new THREE.Frustum(),
  m4 = new THREE.Matrix4(),
  box = new THREE.Box3().setFromCenterAndSize(MID, V(0.02, 0.46, 0.33)),
  e = V(0, 0, 0);
// Called once per picture, just before the picture itself is drawn.
function draw(dt) {
  if (!mesh) return;
  const c = G.cam,
    inside = G.ship.seen?.has('cabin') && c.position.x > GLASS.x + 0.02;
  mesh.visible = !!inside;
  if (!inside) return;
  const d = c.position.distanceTo(MID),
    near = d < 2.6 && c.position.y < Y.A + 2.4;
  G.people.sinan && (G.people.sinan.mirrored = near);
  cone.setFromProjectionMatrix(m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
  if (!cone.intersectsBox(box)) return;
  // from further away a picture now and then is enough
  if (!near && (every -= dt) > 0) return;
  every = G.quality === 'high' ? 0.12 : 1.2;
  slap.value = sore();
  // the eye behind the glass, and the glass itself as its window
  c.getWorldPosition(e);
  const w = e.x - GLASS.x,
    far = 9;
  e.x = GLASS.x - w;
  cam.matrixWorld.makeBasis(V(0, 0, 1), UP, V(-1, 0, 0)).setPosition(e);
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  cam.projectionMatrix.makePerspective(
    GLASS.z[0] - e.z,
    GLASS.z[1] - e.z,
    GLASS.y[1] - e.y,
    GLASS.y[0] - e.y,
    w,
    w + far,
  );
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.near = w;
  cam.far = w + far;
  const r = G.view.renderer,
    B = G.body,
    own = B && B.root.parent === G.ship.world && near && !G.control?.body,
    shown = B?.root.visible,
    was = { t: r.getRenderTarget(), s: r.shadowMap.autoUpdate, a: r.autoClear },
    step = Math.min(0.1, G.time - lastT);
  lastT = G.time;
  if (own) {
    B.root.visible = true;
    B.bone.Neck.scale.setScalar(1);
    B.bone.Head.scale.setScalar(1);
    B.turn('Neck', X, -clamp(G.player.pitch, -0.7, 0.6) * 0.45);
    B.turn('Head', X, -clamp(G.player.pitch, -0.7, 0.6) * 0.5);
    mimic.update(Math.max(0.001, step), { mood: mood ?? 'tired', talking: 0 });
    B.root.updateMatrixWorld(true);
  }
  const S = G.people.sinan,
    seen = S?.root.visible;
  if (S && !S.hidden && S.room === 'cabin') S.root.visible = true;
  mesh.visible = false;
  r.shadowMap.autoUpdate = false;
  r.setRenderTarget(target);
  r.autoClear = true;
  r.clear();
  r.render(G.ship.scene, cam);
  r.setRenderTarget(was.t);
  r.shadowMap.autoUpdate = was.s;
  r.autoClear = was.a;
  mesh.visible = true;
  if (S) S.root.visible = seen;
  if (own) {
    B.root.visible = shown;
    B.bone.Head.scale.setScalar(0.001);
    B.bone.Neck.scale.setScalar(0.001);
    B.root.updateMatrixWorld(true);
  }
}

// E at the mirror: closer to the glass, a hand on the cheek, and a comment from behind.
const SAYS = ['sin_mirror1', 'sin_mirror2', 'sin_mirror3'];
let told = 0;
export function atMirror(c, when) {
  c.side(async (s) => {
    for (;;) {
      await G.used(s, 'mirror', { at: MID.clone(), reach: 1.45, cone: 0.36, label: 'Look in the mirror', when });
      await G.act(s, () => look(s));
    }
  });
}
async function look(c) {
  const S = G.people.sinan,
    here = S && !S.hidden && S.room === 'cabin';
  if (here && !S.route && Math.hypot(S.position.x - 2.8, S.position.z - 3.92) > 0.25)
    S.go([[2.8, 3.92]], { speed: 1.2, clip: 'walk', face: -Math.PI / 2, end: 'idle2' });
  mood = 'hurt';
  G.player.fov = 34;
  await G.pose(c, { x: 1.74, z: 3.4, look: V(GLASS.x, Y.A + 1.6, 3.4) }, 0.8);
  // the hand goes to the sore cheek
  const f = () => {
    const y = G.player.yaw;
    return { s: Math.sin(y), c: Math.cos(y) };
  };
  c.side(async (s) => {
    await G.handTo(
      s,
      'L',
      {
        at: () => {
          const q = f();
          return V(
            G.player.pos.x - q.c * 0.088 - q.s * 0.062,
            G.player.y + G.player.eye - 0.098,
            G.player.pos.z + q.s * 0.088 - q.c * 0.062,
          );
        },
        dir: () => V(f().c * 0.12, 1, -f().s * 0.12),
        palm: () => V(f().c, 0, -f().s),
        curl: 0.12,
      },
      0.6,
    );
    audio.noise({ t: 0.16, f: 900, f2: 500, vol: 0.03, attack: 0.04 });
    await s.wait(1.5);
    await G.handOff(s, 'L', 0.5);
  });
  await c.wait(1.1);
  if (here) {
    S.look(V(GLASS.x, Y.A + 1.58, 3.5));
    S.feel('grin', 6);
    await G.say(c, SAYS[told++ % SAYS.length], { by: 'sinan', over: true, far: 4 });
    mood = 'caught';
    await c.wait(0.5);
    S.look('cam');
  } else await c.wait(1.6);
  G.player.fov = 66;
  mood = null;
}
