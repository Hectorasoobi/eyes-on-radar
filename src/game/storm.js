// The storm: rain round the camera, water on the windows of the command center, lightning, and the sound of it all.
// How strong it is stands in G.ship.sea.mood: gloom (0 to 1, how dark) and rain (0 to 1, how much).
import * as THREE from 'three';
import { G } from './game.js';
import { WINDOWS } from '../ship/plan.js';
import { roomAt } from '../ship/nav.js';
import { crewUniforms, lightAt } from '../ship/crew.js';
import { parts } from './sets.js';

const FALL = new THREE.Vector3(-2.2, -9.5, 2.6); // the drops fall slantwise, from starboard ahead
const LOUD = { command: 0.42, lobby: 0.28, isl: 1, side: 0.9, vest: 0.34, pass: 0.12 }; // how loud the rain is in each room
export const gust = { k: 1, soak: 0 }; // the storm breathes: the rain comes in waves
const FLASH = [
  [0, 0],
  [0.04, 1],
  [0.12, 0.25],
  [0.2, 0.8],
  [0.6, 0],
]; // one lightning: seconds, brightness

// No rain inside the ship: under the flight deck, in the tower and in the command center.
const DRY = `bool dry(vec3 p){
  if(p.y<-3.42)return p.x<4.56&&p.z>-64.&&p.z<70.;
  if(p.z>-4.88)return p.y<2.95&&p.x>-2.16&&p.x<3.16&&p.z<1.22;
  if(p.y>-.15)return p.y<3.06&&p.x>-5.66&&p.x<3.66&&p.z>-13.06;
  return p.x>-5.06&&p.x<3.66&&p.z>-12.66;
}`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

let rain,
  splashes,
  crowns,
  curtain,
  mist = 0,
  panes,
  loop = null,
  wasCam = null,
  dimmed = 0,
  recheck = 0,
  strike = { t: 9, wait: 7 };
const { Y } = G,
  speed = new THREE.Vector3(),
  moved = new THREE.Vector3(),
  light = { value: new THREE.Color(0.5, 0.56, 0.6) };

// Many copies of one small square, each with four random numbers.
function swarm(count, corners, material) {
  const geometry = new THREE.InstancedBufferGeometry(),
    seed = Float32Array.from({ length: count * 4 }, Math.random);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  geometry.instanceCount = count;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

// Falling drops. Each one is a thin ribbon along the way it moves during one exposure, so in the air they turn into streaks that race past.
function makeRain(high) {
  return swarm(
    high ? 7000 : 2200,
    [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0],
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        cam: { value: new THREE.Vector3() },
        box: { value: new THREE.Vector3(30, 17, 30) },
        moved: { value: moved },
        blur: { value: new THREE.Vector3() },
        amount: { value: 0 },
        aboard: { value: 1 },
        gain: { value: 1 },
        px: { value: 0.001 },
        light,
      },
      vertexShader: `attribute vec4 seed;uniform vec3 cam,box,moved,blur;uniform float amount,aboard,px;varying vec2 u;varying float a;${DRY}
      void main(){
        float pace=.85+.3*seed.w;
        vec3 p=mod(seed.xyz*box+moved*pace-cam,box)-.5*box,w=cam+p;
        vec3 A=(viewMatrix*vec4(w,1.)).xyz,B=(viewMatrix*vec4(w+blur*pace,1.)).xyz;
        u=position.xy;a=0.;gl_Position=vec4(2.,2.,2.,1.);
        if(fract(seed.w*7.31)>amount||A.z>-.5||B.z>-.5||(aboard>.5&&dry(w)))return;
        float d=-A.z,wide=max(.0026+.0012*aboard,d*px*(.8+.25*aboard)),edge=length(p/box);
        a=smoothstep(.5,.3,edge)*smoothstep(.5,2.2-1.2*aboard,d)*clamp(.0042/wide,.22+.16*aboard,1.);
        vec3 side=normalize(cross(B-A,A));
        gl_Position=projectionMatrix*vec4(mix(A,B,u.y)+side*u.x*wide,1.);
      }`,
      fragmentShader: `uniform vec3 light;uniform float gain;varying vec2 u;varying float a;void main(){float e=(1.-u.x*u.x)*sin(3.1416*u.y);gl_FragColor=vec4(light*gain,min(1.,a*e*.62*gain));${END}`,
    }),
  );
}

// Where the drops land they jump up again: a little crown of droplets that stands on the planks for a moment.
function makeCrowns(high) {
  return swarm(
    high ? 1500 : 520,
    [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0],
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        cam: { value: new THREE.Vector3() },
        time: { value: 0 },
        amount: { value: 0 },
        y: { value: 0 },
        lim: { value: new THREE.Vector2(-27, 4.4) },
        light,
      },
      vertexShader: `attribute vec4 seed;uniform vec3 cam;uniform float time,amount,y;uniform vec2 lim;varying vec2 u;varying vec3 a;${DRY}
      void main(){
        float T=time*(2.6+seed.z*1.8)+seed.w*17.,f=fract(T),r=.045+.075*seed.z*seed.x;
        vec2 h=fract(sin(vec2(dot(vec2(seed.x,floor(T)),vec2(12.9898,78.233)),dot(vec2(seed.y,floor(T)),vec2(39.346,11.135))))*43758.5453);
        vec2 q=mod(h*13.-cam.xz,13.)-6.5+cam.xz;vec3 w=vec3(q.x,y,q.y);float d=length(q-cam.xz);
        u=position.xy;a=vec3((1.-f)*smoothstep(6.5,3.5,d)*smoothstep(.25,.9,d),f,seed.w*40.);gl_Position=vec4(2.,2.,2.,1.);
        if(fract(seed.w*7.31)>amount||dry(w+vec3(0.,.05,0.))||q.x>lim.y||q.x<lim.x)return;
        vec4 v=viewMatrix*vec4(w,1.);v.xy+=vec2(u.x,0.)*r;v.xyz+=(viewMatrix*vec4(0.,u.y*r*1.15,0.,0.)).xyz;gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `uniform vec3 light;varying vec2 u;varying vec3 a;void main(){float s=0.,f=a.y;
        for(int i=0;i<6;i++){float n=float(i),k=fract(sin(n*12.98+a.z)*43758.5),x=(n-2.5)*.4*f*(.6+.8*k),h=(2.2+1.4*k)*f-(3.1+k)*f*f;s+=smoothstep(.13-.05*f,.03,length((u-vec2(x,max(h,0.)+.05))*vec2(1.,.8)));}
        s+=.5*smoothstep(.5,.0,abs(u.x))*smoothstep(.22,.0,u.y)*(1.-f);gl_FragColor=vec4(light*1.3,min(1.,s)*a.x*.55);${END}`,
    }),
  );
}
// Water that runs off the edge of the flight deck in front of the open gallery: a torn curtain of heavy drops.
function makeCurtain(high) {
  const edge = [
    [4.76, G.Y.F - 0.16, G.Y.B, 5.4, 25.6], // x, from, to, and from z to z
  ][0];
  return swarm(
    high ? 620 : 240,
    [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0],
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, amount: { value: 0 }, light },
      vertexShader: `attribute vec4 seed;uniform float time,amount;varying vec2 u;varying float a;
      void main(){
        // most of the water comes down in a few places
        float lane=floor(seed.x*26.),z=mix(${edge[3].toFixed(1)},${edge[4].toFixed(1)},seed.w<.62?(lane+.5+.18*(seed.y-.5))/26.:seed.y),H=${(edge[1] - edge[2]).toFixed(2)};
        float t=fract(time*(.95+.2*seed.z)+seed.z*13.+seed.w*7.)*1.35,y=4.9*t*t;vec3 w=vec3(${edge[0].toFixed(2)}+.05*(seed.y-.5)-.10*t,${edge[1].toFixed(2)}-y,z+.16*t);
        u=position.xy;a=0.;gl_Position=vec4(2.,2.,2.,1.);if(y>H||fract(seed.w*7.31)>amount)return;
        vec3 A=(viewMatrix*vec4(w,1.)).xyz,B=(viewMatrix*vec4(w+vec3(0.,.03+.26*t,0.),1.)).xyz;if(A.z>-.2||B.z>-.2)return;
        a=smoothstep(.2,.8,-A.z);vec3 side=normalize(cross(B-A,A));gl_Position=projectionMatrix*vec4(mix(A,B,u.y)+side*u.x*(.0035+.0045*seed.x),1.);
      }`,
      fragmentShader: `uniform vec3 light;varying vec2 u;varying float a;void main(){float e=(1.-u.x*u.x)*smoothstep(0.,.15,u.y)*smoothstep(1.,.3,u.y);gl_FragColor=vec4(light*1.7,a*e*.85);${END}`,
    }),
  );
}

// Small rings on the flight deck where the drops land.
function makeSplashes(high) {
  return swarm(
    high ? 2400 : 800,
    [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.DoubleSide,
      uniforms: {
        cam: { value: new THREE.Vector3() },
        time: { value: 0 },
        amount: { value: 0 },
        y: { value: 0 },
        lim: { value: new THREE.Vector2(-27, 4.4) },
        light,
      },
      vertexShader: `attribute vec4 seed;uniform vec3 cam;uniform float time,amount,y;uniform vec2 lim;varying vec2 u;varying float a;${DRY}
      void main(){
        float T=time*(2.4+seed.z*1.6)+seed.w*17.,f=fract(T),r=mix(.010,.062,f)*(.5+.8*seed.z);
        vec2 h=fract(sin(vec2(dot(vec2(seed.x,floor(T)),vec2(12.9898,78.233)),dot(vec2(seed.y,floor(T)),vec2(39.346,11.135))))*43758.5453);
        vec2 q=mod(h*17.-cam.xz,17.)-8.5+cam.xz;vec3 w=vec3(q.x,y,q.y);
        u=position.xy;a=(1.-f)*smoothstep(8.5,5.,length(q-cam.xz));gl_Position=vec4(2.,2.,2.,1.);
        if(fract(seed.w*7.31)>amount||dry(w+vec3(0.,.05,0.))||q.x>lim.y||q.x<lim.x)return;
        gl_Position=projectionMatrix*viewMatrix*vec4(w+vec3(u.x*r,0.,u.y*r),1.);
      }`,
      fragmentShader: `uniform vec3 light;varying vec2 u;varying float a;void main(){float r=length(u);gl_FragColor=vec4(light*1.1,a*.46*smoothstep(1.,.8,r)*smoothstep(.45,.8,r));${END}`,
    }),
  );
}

// Water on the glass: beads that sit still and grow, and heavier drops that run down and leave a track.
// Every drop is a small lens: it shows the bright sky at its lower edge and the dark sea at its upper edge.
// The clear view screen in one of the port windows: a disc of glass that turns so fast that no drop stays on it.
const CLEAR = { x: -5.4, y: 1.57, z: -9.05, r: 0.29 };
export function buildClearView() {
  const u = crewUniforms(),
    add = parts(u),
    g = new THREE.Group(),
    R = CLEAR.r;
  add(
    g,
    [
      new THREE.TorusGeometry(R + 0.012, 0.015, 10, 64),
      new THREE.CylinderGeometry(0.03, 0.036, 0.07, 20).rotateX(Math.PI / 2).translate(0, -R - 0.035, 0.03),
      new THREE.BoxGeometry(0.1, 0.05, 0.034).translate(0, -R - 0.05, 0.016),
      ...[0, 1, 2, 3].map((i) =>
        new THREE.BoxGeometry(0.036, 0.05, 0.01).translate(0, R + 0.034, 0).rotateZ(Math.PI / 4 + (i * Math.PI) / 2),
      ),
    ],
    {
      color: 0x7d6a3c,
      roughness: 0.34,
      metalness: 0.75,
      envMap: G.ship.envs.command ?? G.ship.envs.pass,
      envMapIntensity: 0.9,
    },
  );
  g.position.set(CLEAR.x + 0.028, CLEAR.y, CLEAR.z);
  g.rotation.y = Math.PI / 2;
  G.ship.world.add(g);
  let wait = 0;
  G.clearView = (dt) => {
    g.visible = !!G.ship.seen?.has('command');
    if (g.visible && (wait -= dt) < 0) {
      wait = 0.5;
      lightAt(u, V3.set(CLEAR.x + 0.5, 0, CLEAR.z), 'command', G.ship);
    }
  };
}
const V3 = new THREE.Vector3();
function makePanes() {
  const P = [],
    U = [],
    I = [];
  for (const w of WINDOWS.filter((w) => w.room === 'command')) {
    const at = w.at - 0.012,
      n = P.length / 3;
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const s = w.a[i],
        y = w.y[j];
      P.push(...(w.axis === 'z' ? [s, y, at] : [at, y, s]));
      U.push(s + (w.axis === 'x' ? 40 : 0), y);
    }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geometry.setIndex(I);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, amount: { value: 0 }, light },
      vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float time,amount;uniform vec3 light;varying vec2 p;
      vec2 h2(vec2 q){return fract(sin(vec2(dot(q,vec2(127.1,311.7)),dot(q,vec2(269.5,183.3))))*43758.5453);}
      // x: how much water, y: position inside the drop from top (1) to bottom (-1)
      vec2 beads(vec2 q,float cells,float fill){vec2 g=q*cells,i=floor(g),r=h2(i);float T=time*(.05+.05*r.x)+r.y*9.,life=fract(T);r=h2(i+floor(T)*13.7);if(r.x>fill)return vec2(0.);float size=(.14+.24*r.y)*smoothstep(0.,.12,life)*(1.-smoothstep(.86,1.,life));vec2 d=fract(g)-.5-(h2(i+floor(T)*3.1)-.5)*.45;return vec2(smoothstep(size,size*.7,length(d*vec2(1.08,.94))),clamp(d.y/max(size,.01),-1.,1.));}
      vec2 runs(vec2 q,float cells){float x=q.x*cells,i=floor(x);vec2 r=h2(vec2(i,cells));if(r.x>.35+.6*amount)return vec2(0.);float wob=(sin(q.y*21.+r.x*40.)*.5+sin(q.y*8.3+r.y*17.))*.13;float y=fract(q.y*.62+time*(.10+.17*r.y)*(1.+.35*sin(time*.9+i))+r.x*7.)/.62,dx=fract(x)-.5-wob;float head=smoothstep(.27,.17,length(vec2(dx,(y-.03)*cells*.72)));float track=smoothstep(.10,.02,abs(dx))*smoothstep(.75,.02,y)*.55;return vec2(max(head,track),head>track?clamp((y-.03)*cells*3.,-1.,1.):dx*5.);}
      void main(){float ring=length(p-vec2(${(40 + CLEAR.z).toFixed(3)},${CLEAR.y.toFixed(3)}));if(ring<${CLEAR.r.toFixed(3)}){
          // the turning disc throws the water off: only a breath of it, drawn into circles
          vec2 q=p-vec2(${(40 + CLEAR.z).toFixed(3)},${CLEAR.y.toFixed(3)});float w=atan(q.y,q.x)+time*9.,o=pow(.5+.5*sin(w*3.+ring*30.),24.)*smoothstep(.03,.2,ring)*.10*amount;gl_FragColor=vec4(light,o);}else{
        vec2 s=vec2(0.),k;k=beads(p,30.,.42*amount);if(k.x>s.x)s=k;k=beads(p+3.3,54.,.40*amount);if(k.x>s.x)s=k;k=runs(p,11.);if(k.x>s.x)s=k;k=runs(p+vec2(.37,.2),17.);if(k.x>s.x)s=k;
        float glow=smoothstep(.55,-.95,s.y);vec3 c=mix(light*.10,light*1.15,glow*glow)+light*.9*smoothstep(-.55,-.9,s.y);gl_FragColor=vec4(c,s.x*.78*smoothstep(0.,.15,amount));}${END}`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return mesh;
}

export function buildStorm() {
  const high = G.quality === 'high',
    { ship } = G;
  rain = makeRain(high);
  rain.renderOrder = 19;
  splashes = makeSplashes(high);
  crowns = makeCrowns(high);
  curtain = makeCurtain(high);
  crowns.renderOrder = curtain.renderOrder = 18;
  panes = makePanes();
  ship.scene.add(rain);
  ship.world.add(splashes, crowns, curtain, panes);
}

// Reflections are painted once, in clear morning light. In the storm they are turned down.
function dimReflections(k) {
  dimmed = k;
  G.ship.scene.environmentIntensity = 1 - 0.35 * k;
  G.ship.scene.traverse((o) => {
    for (const m of o.material ? [o.material].flat() : [])
      if (m.envMapIntensity !== undefined && !m.userData.dry) {
        m.userData.env ??= m.envMapIntensity;
        m.envMapIntensity = m.userData.env * (1 - 0.45 * k);
      }
  });
}

function lightning(dt, gloom) {
  const s = strike;
  s.t += dt;
  if (gloom < 0.6) {
    s.wait = Math.max(s.wait, 4);
    return 0;
  }
  if ((s.wait -= dt) < 0) thunder();
  for (let i = 1; i < FLASH.length; i++) {
    const [t0, a] = FLASH[i - 1],
      [t1, b] = FLASH[i];
    if (s.t < t1) return (a + ((b - a) * (s.t - t0)) / (t1 - t0)) * s.power;
  }
  return 0;
}
// near: 0 far away, 1 right above the ship.
export function thunder(near = 0.25 + 0.35 * Math.random()) {
  Object.assign(strike, { t: 0, wait: 13 + 17 * Math.random(), power: 0.45 + 0.55 * near });
  G.audio.play('sfx/explosion_far', {
    vol: 0.35 + 0.65 * near,
    rate: 0.36 + 0.12 * Math.random(),
    delay: 2.4 * (1 - near) + 0.12,
    to: 'amb',
  });
}

export function stormTick(dt) {
  if (!rain) return;
  const { ship, cam, player } = G,
    { mood, u } = ship.sea,
    { gloom, rain: amount } = mood,
    air = ship.flight,
    flash = lightning(dt, gloom);
  u.gloom.value = gloom;
  u.flash.value = flash;
  u.wet.value += (amount - u.wet.value) * Math.min(1, dt * (amount > u.wet.value ? 0.9 : 0.25));
  ship.sea.dim();
  ship.beams.power.value = Math.max(0, 1 - 1.15 * gloom) + 0.8 * flash; // no sunbeams through the windows any more
  if ((recheck -= dt) < 0 && Math.abs(gloom - dimmed) > (gloom === 0 || gloom === 1 ? 0.001 : 0.04)) {
    recheck = 0.2;
    dimReflections(gloom);
  }
  light.value.setRGB(0.5, 0.56, 0.6).multiplyScalar(0.55 + 0.45 * (1 - gloom) + 1.6 * flash);

  // how fast the camera moves, for the direction of the streaks
  const now = cam.getWorldPosition(new THREE.Vector3());
  wasCam ??= now.clone();
  const step = now.distanceTo(wasCam);
  if (air && dt > 0 && step < 12) speed.lerp(now.clone().sub(wasCam).divideScalar(dt), 0.3);
  else speed.set(0, 0, 0);
  wasCam.copy(now);
  moved.addScaledVector(FALL, dt);
  G.clearView?.(dt);
  gust.soak = Math.max(0, gust.soak - dt * 0.45); // a wave over the head
  gust.k = 0.86 + 0.2 * Math.sin(G.time * 0.47) + 0.12 * Math.sin(G.time * 1.13 + 1.7);
  const R = rain.material.uniforms;
  rain.visible = amount > 0.01;
  if (rain.visible) {
    R.cam.value.copy(now);
    R.amount.value = amount * (air ? 0.7 : 1);
    R.aboard.value = air ? 0 : 1;
    R.box.value.set(air ? 70 : 30, air ? 40 : 17, air ? 70 : 30);
    R.blur.value
      .copy(FALL)
      .sub(speed)
      .multiplyScalar(air ? 0.022 : 0.046);
    R.gain.value = air ? 1 : 1.75;
    R.px.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight;
  }
  const room = air ? null : roomAt(player.pos),
    onDeck = room === 'isl',
    wetFloor = amount > 0.01 && (onDeck || room === 'side' || room === 'vest');
  for (const m of [splashes, crowns]) {
    const S = m.material.uniforms;
    m.visible = wetFloor;
    S.cam.value.copy(now);
    S.time.value = G.time;
    S.amount.value = Math.min(1, amount * gust.k);
    S.y.value = (onDeck ? (player.pos.y > Y.B + 1.2 ? Y.F : Y.B) : Y.B) + 0.014;
    onDeck ? S.lim.value.set(-27, 4.4) : S.lim.value.set(4.62, 6.32);
  }
  curtain.visible = amount > 0.01 && (room === 'side' || room === 'vest');
  curtain.material.uniforms.time.value = G.time;
  curtain.material.uniforms.amount.value = amount;
  // the wind chases the spray over the planks
  if (wetFloor && onDeck && amount > 0.3 && (mist -= dt) < 0) {
    mist = G.quality === 'high' ? 0.05 : 0.12;
    const a = player.yaw + (Math.random() - 0.5) * 2.4,
      d = 6 + Math.random() * 12;
    G.fx?.emit(
      'spray',
      new THREE.Vector3(now.x - Math.sin(a) * d, Y.F + 0.12, now.z - Math.cos(a) * d),
      [-2.4, 0.25, 2.9],
      {
        n: 1,
        size: 1.5,
        life: 1.5,
        a: 0.07 * gust.k,
        color: [0.55, 0.6, 0.64],
        jitter: 0.7,
      },
    );
  }
  const W = panes.material.uniforms;
  panes.visible = amount > 0.01 && !air;
  W.time.value = G.time;
  W.amount.value = amount;

  const loud =
    amount * (air ? 0.3 : (LOUD[room] ?? 0)) * (room === 'isl' || room === 'side' ? 0.62 + 0.38 * gust.k : 1);
  if (!loop && loud > 0 && G.audio.ready) loop = G.audio.loop('amb/rain', { vol: 0 });
  if (loop && Math.abs(loop.v - loud) > 0.01) loop.set(loud, 1.2);
}
