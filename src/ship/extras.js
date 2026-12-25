// Small things that make the ship feel alive: sunbeams in the command center and the turning radar antenna.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOMS, WINDOWS } from './plan.js';

// Sheets of lit dust, stretched from every window the sun shines through along the direction of the light.
export function sunbeams(sun, time) {
  const room = ROOMS.command,
    dir = sun.clone().negate().normalize(),
    pos = [],
    uv = [],
    across = [],
    index = [];
  const reach = (room.z[1] + 0.02 - room.z[0]) / dir.z;
  const sheet = (a, b) => {
    const i = pos.length / 3,
      side = new THREE.Vector3().subVectors(b, a).cross(dir).normalize();
    for (const [p, along, edge] of [
      [a, 0, 0],
      [b, 0, 1],
      [b, 1, 1],
      [a, 1, 0],
    ]) {
      pos.push(p.x + dir.x * reach * along, p.y + dir.y * reach * along, p.z + dir.z * reach * along);
      uv.push(along, edge);
      across.push(side.x, side.y, side.z);
    }
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z),
    panes = WINDOWS.filter((w) => w.room === 'command' && w.axis === 'z');
  // The first pass is all that Low draws, the second doubles the density for High.
  for (const offset of [0.25, 0.75])
    for (const { at, a, y } of panes) {
      const z = at + 0.12,
        [x0, x1] = a,
        y0 = y[0] + room.y,
        y1 = y[1] + room.y;
      for (let k = 0; k < 5; k++) {
        const x = x0 + ((x1 - x0) * (k + offset)) / 5;
        sheet(V(x, y0, z), V(x, y1, z));
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(across, 3));
  g.setIndex(index);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true, // alpha stays 0, otherwise the ambient occlusion pass takes the beams for solid walls
    uniforms: { time, power: { value: 1 }, dense: { value: 1 } },
    vertexShader:
      'varying vec2 u;varying vec3 n,e,p;void main(){u=uv;n=normal;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;e=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float time,power,dense;varying vec2 u;varying vec3 n,e,p;
float h(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}float f(vec2 q){vec2 i=floor(q),k=fract(q);k=k*k*(3.-2.*k);return mix(mix(h(i),h(i+vec2(1,0)),k.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),k.x),k.y);}
void main(){float D=length(e),edge=smoothstep(0.,.16,u.y)*smoothstep(1.,.84,u.y),along=smoothstep(0.,.03,u.x)*exp(-u.x*2.9)*smoothstep(1.,.6,u.x),facing=smoothstep(.03,.5,abs(dot(normalize(e),n))),near=smoothstep(.5,2.2,D);
float dust=.62+.75*f(p.xy*vec2(2.1,3.)+vec2(p.z*1.7-time*.05,time*.035));gl_FragColor=vec4(vec3(1.,.76,.5)*edge*along*facing*near*dust*power*dense*.0215,0.);}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 4;
  mesh.castShadow = mesh.receiveShadow = false;
  return {
    mesh,
    power: m.uniforms.power,
    setDetail(high) {
      g.setDrawRange(0, high ? Infinity : index.length / 2);
      m.uniforms.dense.value = high ? 1 : 1.45;
    },
  };
}

// The one shaft of morning sun in the cabin, from the porthole down to the crate with the chess board. The spot it paints is worked out in the materials (slots 3 and 4 of light.fire).
// The light is a real volume: every pixel walks through the cylinder of light and adds up the dust on its way, so it has depth, soft edges and rays inside.
const SHAFT_VERTEX = `
uniform vec3 O, D; uniform float R, L; varying vec3 at; varying float near;
void main() {
  float t = position.x * L; vec3 p = O + D * t, toEye = normalize(cameraPosition - p), side = cross(D, toEye);
  near = length(cameraPosition - p); p += side / max(length(side), .001) * position.y * R * 1.62; at = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const SHAFT_FRAGMENT = `
uniform vec3 O, D; uniform float time, k, L, R; uniform vec2 cut; uniform int steps; varying vec3 at; varying float near;
float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  vec3 ray = normalize(at - cameraPosition), m = cameraPosition - O; float md = dot(m, D), rd = dot(ray, D), wide = R * 1.6;
  float a = max(1. - rd * rd, 1e-4), b = dot(m, ray) - md * rd, h = b * b - a * (dot(m, m) - md * md - wide * wide); if (h <= 0.) discard; h = sqrt(h);
  float t0 = max((-b - h) / a, .06), t1 = (-b + h) / a; if (abs(rd) > 1e-3) { float e0 = -md / rd, e1 = (L - md) / rd; t0 = max(t0, min(e0, e1)); t1 = min(t1, max(e0, e1)); } if (t1 <= t0) discard;
  vec3 u = normalize(cross(D, vec3(0., 1., 0.))), v = cross(u, D), sum = vec3(0.); float n = float(steps), dt = (t1 - t0) / n, x = t0 + dt * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
  for (int i = 0; i < steps; i++, x += dt) {
    vec3 p = m + ray * x; float s = dot(p, D); vec3 q = p - D * s; float r = length(q) / R;
    float body = smoothstep(1.02 + .13 * s, .74 - .13 * s, r); if (body <= 0.) continue;
    float rays = .45 + 1.1 * smoothstep(.22, .85, noise(vec3(dot(q, u) * 26., dot(q, v) * 26., s * .22 + time * .05))); // dirt and drops on the glass cast long thin shadows
    float dust = .5 + .62 * noise(p * 3.1 + vec3(time * .06, -time * .03, time * .04)) + .3 * noise(p * 9. - vec3(time * .05, time * .07, 0.));
    float far = .3 + .7 * exp(-s * .62), shade = 1. - smoothstep(cut.x - .12, cut.x + .12, s) * cut.y;
    sum += mix(vec3(1., .47, .2), vec3(1., .78, .52), body * (.35 + .65 * far)) * body * rays * dust * far * shade * smoothstep(0., .16, s) * smoothstep(L, L - .7, s);
  }
  float toward = .72 + 1.5 * pow(max(0., -rd), 3.); // brighter when looking up along it into the sun
  gl_FragColor = vec4(sum * dt / R * k * .30 * toward * smoothstep(.1, .8, near), 0.);
}`;
export function shaft(light) {
  const O = new THREE.Vector3(4.44, -7.42, 5.3),
    D = new THREE.Vector3(-2.79, -1.08, 1.72).normalize(),
    R = 0.185,
    LEN = 3.5,
    N = 24,
    pos = [],
    idx = [],
    k = { value: 0 },
    cut = { value: new THREE.Vector2(9, 0) },
    time = light.time,
    col = new THREE.Vector3(1.0, 0.63, 0.34);
  light.fire.value[3].set(O.x, O.y, O.z, 0);
  light.fire.value[4].set(D.x, D.y, D.z, R);
  light.fireC.value[3].copy(col);
  for (let i = 0; i <= N; i++) for (const s of [-1, 1]) pos.push(i / N, s, 0);
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const common = {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
    },
    U = {
      time,
      k,
      cut,
      O: { value: O },
      D: { value: D },
      R: { value: R },
      L: { value: LEN },
      col: { value: col },
      steps: { value: 14 },
    };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({ ...common, uniforms: U, vertexShader: SHAFT_VERTEX, fragmentShader: SHAFT_FRAGMENT }),
  );
  const M = 150,
    mp = new Float32Array(M * 3);
  for (let i = 0; i < M * 3; i++) mp[i] = Math.random();
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(
    mg,
    new THREE.ShaderMaterial({
      ...common,
      uniforms: { ...U, px: { value: 900 } },
      vertexShader:
        'uniform vec3 O,D;uniform float R,L,time,px;uniform vec2 cut;varying float a;void main(){vec3 q=position;float t=fract(q.x-time*.006*(.4+q.y))*L*.96,an=q.y*6.283+time*.12*(q.z-.5),r=R*(.15+.95*sqrt(q.z));vec3 u=normalize(cross(D,vec3(0.,1.,0.))),v=cross(u,D),p=O+D*t+(u*cos(an)+v*sin(an))*r;p.y+=.02*sin(time*.5+q.x*40.);float d=length(cameraPosition-p);a=smoothstep(1.02,.75,r/R)*(.35+.65*pow(.5+.5*sin(time*(.6+q.y)+q.x*70.),3.))*smoothstep(.25,.7,d)*(1.-step(cut.x,t)*cut.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=clamp(px*(.0022+.0028*q.y)/d,1.,7.);}',
      fragmentShader:
        'uniform float k;uniform vec3 col;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4((col+.25)*a*k*smoothstep(1.,.1,r)*.9,0.);}',
    }),
  );
  for (const o of [mesh, motes]) {
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = false;
    o.renderOrder = 4;
    o.visible = false;
  }
  let on = false,
    power = 1;
  const v = new THREE.Vector3(),
    folk = new Set();
  return {
    mesh,
    motes,
    folk,
    k,
    O,
    D,
    setDetail(high) {
      U.steps.value = high ? 14 : 6;
    },
    end: O.clone().addScaledVector(D, 3.4),
    set power(x) {
      power = x;
    },
    get power() {
      return power;
    },
    show(x) {
      on = x;
      mesh.visible = motes.visible = x;
      if (!x) light.fire.value[3].w = 0;
    },
    // folk: things with a position (feet) that can stand in the light.
    update() {
      if (!on) return;
      k.value = power;
      light.fire.value[3].w = 7.5 * power;
      let c = 9,
        a = 0;
      for (const f of folk) {
        if (f.hidden) continue;
        v.copy(f.position).sub(O);
        const t = (v.x * D.x + v.z * D.z) / (D.x * D.x + D.z * D.z);
        if (t < 0.2 || t > 3.2 || t > c) continue;
        const h = O.y + D.y * t - f.position.y,
          d = Math.hypot(v.x - D.x * t, v.z - D.z * t);
        if (h < 0 || h > 1.75) continue;
        const w = 1 - Math.min(1, Math.max(0, (d - 0.14) / 0.2));
        if (w > 0.02) {
          c = t;
          a = w;
        }
      }
      cut.value.set(c, a);
      if (!a) c = 3.78;
      /* nothing behind the crate is lit */ light.fireC.value[4].set(c, a || 1, 0);
    },
  };
}

// Air-search radar: a flat frame of rods with small dipoles in front, turning on top of the mast.
export function radarAntenna(material) {
  const parts = [],
    bar = (w, h, d, x, y, z) => parts.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z)),
    W = 3.9,
    H = 1.9;
  for (const y of [-H / 2, 0, H / 2]) bar(W, 0.075, 0.075, 0, y, 0);
  for (const x of [-W / 2, 0, W / 2]) bar(0.075, H, 0.075, x, 0, 0);
  for (let i = 1; i < 14; i++) bar(0.024, H, 0.024, -W / 2 + (W * i) / 14, 0, 0);
  for (let i = 1; i < 8; i++) bar(W, 0.02, 0.02, 0, -H / 2 + (H * i) / 8, 0);
  for (const y of [-0.52, 0.52])
    for (let i = 0; i < 5; i++) {
      const x = -1.56 + i * 0.78;
      bar(0.6, 0.04, 0.04, x, y, 0.32);
      bar(0.035, 0.035, 0.32, x, y, 0.16);
    }
  for (const s of [-1, 1])
    parts.push(new THREE.BoxGeometry(0.06, 0.06, 1.35).rotateY(s * 1.15).translate(s * 0.62, 0, -0.27));
  const panel = mergeGeometries(parts).rotateX(-0.1).translate(0, 1.25, 0.18),
    post = mergeGeometries([
      new THREE.CylinderGeometry(0.1, 0.13, 1.5, 12).translate(0, 0.75, 0),
      new THREE.CylinderGeometry(0.26, 0.3, 0.42, 16).translate(0, 0.2, 0),
    ]);
  const turning = new THREE.Mesh(panel, material),
    g = new THREE.Group();
  g.add(turning, new THREE.Mesh(post, material));
  g.position.set(-0.5, 18.9, -6.4);
  let speed = 0.42;
  return {
    group: g,
    turn(dt, on) {
      speed += ((on ? 0.42 : 0) - speed) * Math.min(1, dt * 0.4);
      turning.rotation.y += speed * dt;
    },
  };
}
