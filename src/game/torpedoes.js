// The torpedoes of the attack. Each one leaves an enemy ship and runs straight at the Resolute; the lanes between them are kept free of ships.
import * as THREE from 'three';
import { G } from './game.js';
import { SEA } from '../ship/outside.js';
import { torpedoMesh } from './guests.js';

const SPEED = 23, // metres per second
  HULL = -28.2, // where the port side of the ship is
  LONG = 7.2;
// Which enemy fires, where it hits (z along our hull), and how much later than the first one.
const LANES = [
  { ship: 0, z: -9, late: 0 },
  { ship: 3, z: 6, late: 0.75 },
  { ship: 1, z: -27, late: 2.1 },
];
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

const FOAM = `float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;
const flat = (sea, uniforms, vertexShader, fragmentShader) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -900, // the waves must not cut holes into it
    uniforms: { t: sea.u.time, gloom: sea.u.gloom, flash: sea.u.flash, ...uniforms },
    vertexShader,
    fragmentShader: `uniform float t,gloom,flash;${FOAM}${fragmentShader}`,
  });
const lying = (geometry, material) => {
  const m = new THREE.Mesh(geometry, material);
  m.visible = false;
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
};

// A road of rising bubbles: white and dense at the head, then pale green water full of air, wider, torn and faint behind.
const wake = (sea) =>
  lying(
    new THREE.PlaneGeometry(1, 1, 60, 1).rotateX(-Math.PI / 2).translate(-0.5, 0, 0),
    flat(
      sea,
      { L: { value: 1 } },
      'uniform float L;varying vec2 u;varying float x;void main(){u=uv;x=position.x*L;vec3 p=position;p.z*=.9+3.1*pow(-position.x,.62);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      `varying vec2 u;varying float x;
      void main(){float g=1.-u.x,e=1.-abs(u.y*2.-1.),c=n(vec2(x*.8+t*.7,u.y*6.)),d=n(vec2(x*.21,u.y*2.3+5.));
        float a=smoothstep(.02,.5,e-(.08+.55*g)*c)*(.62+.38*d)*(.55+.45*n(vec2(x*2.7+t*2.6,u.y*13.)))*pow(u.x,.7);
        a=min(1.,a*1.45+.9*exp(g*x*.16)*smoothstep(.1,.7,e))*smoothstep(0.,.004,g);
        float air=smoothstep(0.,.8,e)*pow(u.x,1.1)*.55*(.7+.3*d);
        vec3 col=mix(vec3(.30,.60,.60),vec3(.93,.98,.99),a)*(1.-.34*gloom+flash);gl_FragColor=vec4(col,clamp(a+air*(1.-a),0.,.97));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    ),
  );
// Where one has gone off the sea boils white for a while.
const boil = (sea) =>
  lying(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    flat(
      sea,
      { age: { value: 0 } },
      'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      `uniform float age;varying vec2 u;
      void main(){float r=length(u),a=atan(u.y,u.x),c=n(u*7.+t*.5)*.6+n(u*17.-t*.8)*.4,e=smoothstep(1.,.45,r+.5*(c-.4))*(.45+.75*c);
        e=max(e,.8*smoothstep(.12,.0,abs(r-.86-.08*c))*smoothstep(2.4,.4,age));
        gl_FragColor=vec4(mix(vec3(.42,.66,.67),vec3(.92,.97,.98),e)*(1.-.34*gloom+flash),clamp(e*1.2,0.,.95)*smoothstep(9.,3.,age));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    ),
  );

export async function makeTorpedoes(ship) {
  const sea = ship.sea,
    body = await torpedoMesh(LONG),
    pools = [0, 1, 2, 3].map(() => {
      const m = boil(sea);
      sea.group.add(m);
      return m;
    });
  let turn = 0;
  const runs = [...LANES, { late: 0, lone: true }].map((lane) => {
    const mesh = wake(sea),
      shell = body.clone();
    shell.rotation.order = 'YXZ';
    shell.visible = false;
    sea.group.add(mesh, shell);
    return {
      ...lane,
      mesh,
      shell,
      from: new THREE.Vector2(),
      to: new THREE.Vector2(HULL, lane.z ?? 0),
      way: 0,
      fired: false,
    };
  });
  const lone = runs.at(-1);
  const hideRun = (r) => {
    r.mesh.visible = r.shell.visible = false;
    r.fired = false;
  };
  const ready = (r) => {
    r.dir = r.to.clone().sub(r.from).normalize();
    r.way = r.from.distanceTo(r.to);
    r.fired = false;
    r.angle = Math.atan2(-(r.to.y - r.from.y), r.to.x - r.from.x);
  };
  const world = (x, y, z) => sea.group.localToWorld(V(x, y, z));
  // left: seconds until it hits
  const move = (r, left, dt) => {
    const togo = left * SPEED,
      run = r.way - togo,
      m = r.mesh;
    m.visible = r.shell.visible = run > 0 && togo > 0;
    if (!m.visible) return;
    const x = r.from.x + r.dir.x * run,
      z = r.from.y + r.dir.y * run,
      long = Math.max(1, Math.min(190, run)),
      wave = run * 0.085 + r.late * 3,
      up = Math.max(0, Math.sin(wave) - 0.25); // now and then it breaks through the surface
    m.position.set(x, SEA + 0.75, z);
    m.rotation.y = r.angle;
    m.scale.set(long, 1, 1.75);
    m.material.uniforms.L.value = long;
    r.shell.position.set(x, SEA + 0.12 + 1.15 * up, z).addScaledVector(V(r.dir.x, 0, r.dir.y), -LONG * 0.42);
    r.shell.rotation.set(0.1 * Math.cos(wave) * (up > 0 ? 1 : 0.3), Math.atan2(-r.dir.x, -r.dir.y), run * 0.4);
    const high = G.quality === 'high' ? 1 : 0.5;
    if (Math.random() < dt * 34 * high)
      G.fx.emit('spray', world(x, SEA + 0.7 + up, z), [r.dir.x * 9, 3.2 + 3 * Math.random(), r.dir.y * 9], {
        n: 1,
        size: 1.25 + up,
        life: 0.5,
        a: 0.72,
        color: [0.84, 0.9, 0.92],
        jitter: 0.5,
        spread: 1.6,
      });
    if (!r.fired) {
      r.fired = true;
      if (!r.lone)
        for (let i = 0; i < 6; i++)
          G.fx.emit('spray', world(x, SEA + 0.5, z), [0, 6 + 5 * Math.random(), 0], {
            n: 2,
            size: 3,
            life: 1.3,
            a: 0.75,
            color: [0.7, 0.76, 0.78],
            jitter: 1.8,
          });
    }
  };
  const api = {
    hide() {
      runs.forEach(hideRun);
      for (const p of pools) p.visible = false;
    },
    // Where the head of a run is now.
    tip: (i) => {
      const r = runs[i],
        run = r.run ?? 0;
      return world(r.from.x + r.dir.x * run, SEA + 0.8, r.from.y + r.dir.y * run);
    },
    aim() {
      for (const r of runs) {
        if (r.lone) continue;
        const foe = ship.fleet.foes[r.ship],
          at = new THREE.Vector2(foe.position.x, foe.position.z),
          dir = r.to.clone().sub(at).normalize(),
          side = new THREE.Vector2(-dir.y, dir.x);
        r.from
          .copy(at)
          .addScaledVector(dir, foe.L * 0.72)
          .addScaledVector(side, r.ship === 0 ? 17 : 12);
        ready(r);
      }
    },
    update(left, dt) {
      for (const r of runs)
        if (!r.lone) {
          r.run = THREE.MathUtils.clamp(r.way - (left + r.late) * SPEED, 0, r.way);
          move(r, left + r.late, dt);
        }
    },
    // One more, from anywhere to anywhere. Gives back how long it runs, and a function that moves it.
    launch(fx, fz, tx, tz) {
      lone.from.set(fx, fz);
      lone.to.set(tx, tz);
      ready(lone);
      return { time: lone.way / SPEED, update: (left, dt) => move(lone, left, dt) };
    },
    // One goes off against the hull: fire at the waterline, then the sea stands up higher than the island, turns black, and comes down again.
    // out: which way is away from the ship
    strike(x, z, k = 1, out = -1) {
      const fx = G.fx,
        half = G.quality === 'high' ? 1 : 0.5,
        foot = V(x, SEA + 1.2, z),
        at = (dx, dy, dz) => V(x + dx, SEA + dy, z + dz);
      fx.emit('flash', at(out * 2, 4, 0), [0, 0, 0], { size: 30 * k, life: 3.2, jitter: 0 });
      fx.emit('fire', foot, [out * 5, 15, 0], {
        n: Math.round(26 * half),
        spread: 9,
        size: 6 * k,
        life: 1.3,
        jitter: 2.6,
      });
      fx.emit('spark', foot, [out * 5, 24, 0], {
        n: Math.round(70 * half),
        spread: 20,
        size: 5,
        life: 2.8,
        jitter: 1.5,
      });
      const pool = pools[turn++ % pools.length];
      pool.visible = true;
      pool.position.set(x + out * 3, SEA + 0.8, z);
      let t = 0;
      const tick = (dt) => {
        t += dt;
        pool.material.uniforms.age.value = t;
        const s = (5 + 15 * (1 - Math.exp(-t * 1.5))) * k;
        pool.scale.set(s, 1, s);
        const many = (rate, f) => {
          for (let n = rate * dt * half + Math.random(); n >= 1; n--) f();
        };
        if (t < 0.6)
          many(190, () => {
            const e = 1 - t * 0.9;
            fx.emit(
              'spray',
              at(out * 1.5, 1, 0),
              [out * 3 + rnd(3.4), (15 + Math.random() * 32) * e * Math.sqrt(k), rnd(4)],
              {
                size: 3.6 * k,
                life: 1.9 + 0.7 * Math.random(),
                a: 0.88,
                color: [0.86, 0.91, 0.93],
                jitter: 1.6,
                spread: 0.8,
              },
            );
          });
        // the skirt of the tower runs out over the water
        if (t > 0.05 && t < 0.7)
          many(80, () => {
            const a = Math.random() * 6.283,
              c = Math.cos(a);
            fx.emit(
              'spray',
              at(out * 3 + (c * out > 0 ? c * 4 : c), 1, Math.sin(a) * 4),
              [c * out > 0 ? c * 17 : c * 2, 4 + 4 * Math.random(), Math.sin(a) * 17],
              {
                size: 2.4 * k,
                life: 1.2,
                a: 0.7,
                color: [0.8, 0.86, 0.88],
                spread: 1.5,
              },
            );
          });
        if (t > 0.18 && t < 2.6)
          many(13, () =>
            fx.emit('black', at(rnd(2), 3 + 9 * Math.min(1, t), rnd(2)), [out * 1.5, 9 - 2 * t, 0], {
              size: 2.3 * k,
              life: 0.8,
              a: 0.75,
              color: [0.05, 0.048, 0.046],
              spread: 1.4,
            }),
          );
        // and what went up comes down on the ship
        if (t > 1.5 && t < 3.8)
          many(46, () =>
            fx.emit('spray', at(-out * 13 + rnd(13), 30 + rnd(3), rnd(11)), [-out * 1.5, -13, 1], {
              size: 0.75,
              life: 1.2,
              a: 0.42,
              color: [0.78, 0.84, 0.87],
              spread: 1.2,
            }),
          );
        if (t > 9) {
          pool.visible = false;
          G.ticks.delete(tick);
        }
      };
      G.ticks.add(tick);
    },
  };
  return api;
}
