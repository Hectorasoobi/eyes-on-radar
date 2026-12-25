// Particles: fire, smoke, steam, sparks, spray, tracers. One instanced quad mesh per blend mode, updated on the CPU.
import * as THREE from 'three';
import { light } from '../ship/materials.js';
const KINDS = {
  // blend, start size, end size, life, gravity, drag, spin
  fire: [1, 0.5, 0.95, 0.75, 1.7, 1.2, 1],
  smoke: [0, 0.7, 3.4, 4.2, 0.55, 0.7, 0.35],
  black: [0, 1.2, 6.5, 6.5, 0.9, 0.35, 0.3],
  steam: [0, 0.12, 1.5, 1.0, 0.7, 2.6, 0.8],
  dust: [0, 0.3, 1.7, 1.9, -0.05, 2.4, 0.4],
  spark: [1, 0.022, 0.012, 0.75, -7.5, 0.25, 0],
  spray: [0, 0.35, 1.7, 1.7, -7, 0.4, 0.4],
  flash: [1, 1, 1.5, 0.07, 0, 0, 3],
  ember: [1, 0.035, 0.02, 2.4, 0.7, 0.6, 0],
  puff: [0, 1.4, 5.5, 2.6, 0.2, 1.6, 0.5],
  mist: [0, 6, 9, 5, 0, 0, 0.05],
};
const VERT = `attribute vec4 a;attribute vec4 b;attribute vec4 col;varying vec2 u;varying vec4 k;varying vec4 c;varying float dist;void main(){u=uv;k=b;c=col;vec4 m=modelViewMatrix*vec4(a.xyz,1.);float s=sin(b.y),o=cos(b.y);vec2 q=mat2(o,s,-s,o)*position.xy*a.w;if(b.w>.5){vec3 v=(modelViewMatrix*vec4(col.xyz,0.)).xyz;vec2 d=normalize(v.xy+vec2(1e-4));float L=length(v.xy);q=d*position.y*(a.w+L*.03)+vec2(-d.y,d.x)*position.x*a.w;c=vec4(1.,.62,.25,col.a);}m.xy+=q;dist=-m.z;gl_Position=projectionMatrix*m;/* tested as if it were a little closer, so that walls and decks do not cut straight lines through it */ if(b.w<.5&&dist>0.){vec4 Q=projectionMatrix*(m+vec4(0.,0.,min(a.w*.6,dist*.5),0.));gl_Position.z=Q.z/Q.w*gl_Position.w;}}`;
const FRAG = (
  add,
) => `varying vec2 u;varying vec4 k;varying vec4 c;varying float dist;uniform sampler2D tN;float n(vec2 p){return texture2D(tN,p*.125).g;}float fb(vec2 p){return texture2D(tN,p*.125).r;}
void main(){vec2 p=u*2.-1.;float r=length(p),t=k.x,near=smoothstep(.12,.9,dist);
${
  add
    ? `if(k.w>.5){float g=smoothstep(1.,.1,abs(p.x))*smoothstep(1.,.3,abs(p.y));gl_FragColor=vec4(c.rgb*9.*g*(1.-t*t),0.);}
else if(k.w<-.5){float g=exp(-r*r*5.)*smoothstep(1.,.5,r)*(.55+.45*n(p*4.+k.z*9.));gl_FragColor=vec4(vec3(1.,.72,.38)*g*7.*(1.-t),0.);}
else{/* a rolling ball of burning fuel, sooty at the edge */ float f=fb(p*1.6+vec2(k.z*17.,k.z*7.-t*1.6))+.3*fb(p*4.2+vec2(k.z*3.,-t*3.));float e=(1.-r)*1.55-(1.-f)*.8-t*.35;float i=smoothstep(.05,.8,e-t*.55),A=smoothstep(.02,.3,e)*smoothstep(0.,.08,t)*(1.-t*t)*near;vec3 q=mix(vec3(.05,.03,.025),vec3(.8,.14,.015),smoothstep(0.,.3,i));q=mix(q,vec3(1.,.42,.07),smoothstep(.25,.6,i));q=mix(q,vec3(1.,.72,.3),smoothstep(.65,1.,i));gl_FragColor=vec4(q*(.6+2.1*i*i)*A,A*.85);}`
    : `vec2 s=p*1.55+vec2(k.z*13.,k.z*5.+t*.8);float f=fb(s),g=fb(s+vec2(-.2,.3)),e=smoothstep(1.,.22,r+(1.-f)*.72);/* billows: the side turned to the light is brighter */ float l=clamp(.66+1.5*(f-g)+.45*(f-.45)+.24*p.y,.22,1.7);gl_FragColor=vec4(c.rgb*l,c.a*e*smoothstep(0.,.035,t)*(1.-t)*(1.-t*.4)*near);`
}
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
// Cloud noise as a small repeating picture (red: three layers, green: one), so that weak graphics cards only have to look it up.
export const noise = () => {
  const S = 256,
    d = new Uint8Array(S * S * 4),
    grid = [8, 16, 32].map((c) => Float32Array.from({ length: c * c }, Math.random)),
    at = (g, c, x, y) => {
      x = (x * c) / S;
      y = (y * c) / S;
      const i = Math.floor(x),
        j = Math.floor(y);
      let a = x - i,
        b = y - j;
      a = a * a * (3 - 2 * a);
      b = b * b * (3 - 2 * b);
      const q = (u, v) => g[((v + c) % c) * c + ((u + c) % c)];
      return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4,
        o = at(grid[0], 8, x, y);
      d[k] = 255 * (o * 0.55 + at(grid[1], 16, x, y) * 0.28 + at(grid[2], 32, x, y) * 0.17);
      d[k + 1] = 255 * o;
      d[k + 3] = 255;
    }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};
export function createFx(scene, max = 1000) {
  const uniforms = { tN: { value: noise() }, uT: { value: 0 }, uE: { value: 1 } };
  const layers = [0, 1].map((add) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const n of ['a', 'b', 'col']) {
      const t = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      t.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, t);
    }
    g.instanceCount = 0;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG(add),
        transparent: true,
        depthWrite: false,
        ...(add
          ? {
              blending: THREE.CustomBlending,
              blendSrc: THREE.OneFactor,
              blendDst: THREE.OneMinusSrcAlphaFactor,
              blendSrcAlpha: THREE.ZeroFactor,
              blendDstAlpha: THREE.OneFactor,
              premultipliedAlpha: true,
            }
          : { blending: THREE.NormalBlending }),
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = add ? 21 : 20;
    scene.add(m);
    return { g, m, list: [] };
  });
  // A burning aircraft: flames torn backwards along the fuselage. Four crossed sheets, front at z = 0, tail end at z = 1.
  const burnG = (() => {
    const p = [],
      u = [],
      ix = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4,
        c = Math.cos(a),
        s = Math.sin(a);
      for (const [x, z] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1],
      ]) {
        p.push(x * c, x * s, z);
        u.push(x * 0.5 + 0.5, z + k * 10);
      }
      const o = k * 4;
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(ix);
    return g;
  })();
  const over = {
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    premultipliedAlpha: true,
  };
  const burnM = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    ...over,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D tN;uniform float uT;void main(){float k=floor(u.y*.1+.01),L=u.y-k*10.,sd=k*3.7,x=u.x*2.-1.;x+=(texture2D(tN,vec2(L*.6-uT*1.3,sd*.13)).g-.5)*1.5*L;float f=texture2D(tN,vec2(x*.2+sd*.31,L*.62-uT*1.15)).r;float w=mix(.3,.95,smoothstep(0.,.3,L));float e=(1.-abs(x)/w)*1.15+(f-.5)*2.3-L*L*1.25+.1;float i=smoothstep(.1,1.2,e),A=smoothstep(.04,.32,e)*smoothstep(0.,.06,L);vec3 q=mix(vec3(.62,.06,.005),vec3(1.,.25,.02),smoothstep(0.,.4,i));q=mix(q,vec3(1.,.6,.15),smoothstep(.35,.95,i));gl_FragColor=vec4(q*(.6+1.9*i)*A,A*.6);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  // A standing fire: tall sheets that always turn to the camera; rising noise tears them into tongues.
  const cardG = layers[0].g.clone();
  for (const n of ['a', 'b', 'col']) cardG.deleteAttribute(n);
  const CARDS = 60,
    cA = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4),
    cB = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4);
  cardG.setAttribute('a', cA);
  cardG.setAttribute('b', cB);
  cardG.instanceCount = 0;
  const cardM = new THREE.Mesh(
    cardG,
    new THREE.ShaderMaterial({
      uniforms,
      ...over,
      vertexShader: `attribute vec4 a;attribute vec4 b;varying vec2 u;varying vec4 k;varying float dist;void main(){u=vec2(position.x,uv.y);k=b;vec3 P=(modelMatrix*vec4(a.xyz,1.)).xyz,c=cameraPosition-P,f=normalize(vec3(c.x+1e-4,0.,c.z)),s=vec3(f.z,0.,-f.x);float el=clamp(c.y/max(length(c),.1),-1.,1.);vec3 up=normalize(vec3(0.,1.,0.)-f*el*.75);vec4 m=viewMatrix*vec4(P+s*position.x*b.x+up*(uv.y-.03)*a.w,1.);dist=-m.z;gl_Position=projectionMatrix*m;if(dist>0.){vec4 Q=projectionMatrix*(m+vec4(0.,0.,min(min(b.x*.6,.7),dist*.5),0.));gl_Position.z=Q.z/Q.w*gl_Position.w;}}`,
      fragmentShader: `varying vec2 u;varying vec4 k;varying float dist;uniform sampler2D tN;uniform float uT,uE;float F(vec2 p){return texture2D(tN,p*.125).r;}float N(vec2 p){return texture2D(tN,p*.125).g;}void main(){float y=u.y,x=u.x,sd=k.y*41.,T=uT*k.z,D=k.w;x+=(N(vec2(sd,y*1.1-T*.7))-.5)*1.2*y*y;x+=(N(vec2(x*D*1.1+sd*1.7,y*D*1.4-T*1.6))-.5)*.5*smoothstep(0.,.45,y);float f=F(vec2(x*D*1.6+sd,y*D*.8-T*1.35))*.66+F(vec2(x*D*3.3-sd,y*D*1.9-T*2.7))*.34,w=mix(.86,.62,y);float e=1.-pow(abs(x)/w,1.7)-y*1.2+(f-.5)*(1.1+2.9*y);e*=smoothstep(1.,.8,y);float i=smoothstep(.05,1.15,e*(1.-.4*y)),A=smoothstep(.0,.35,e)*smoothstep(0.,.08,y-.15*u.x*u.x-(f-.5)*.08)*smoothstep(1.,.8,abs(u.x))*smoothstep(.12,.9,dist);vec3 q=mix(vec3(.85,.12,.01),vec3(1.,.33,.04),smoothstep(0.,.45,i));q=mix(q,vec3(1.,.62,.19),smoothstep(.4,1.,i));gl_FragColor=vec4(q*(.34+1.2*i)*A*uE,A*i*.75);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );
  cardM.frustumCulled = false;
  cardM.renderOrder = 21;
  scene.add(cardM);
  // its light on the floor around it
  const glowG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    glowM = new THREE.ShaderMaterial({
      uniforms,
      ...over,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader:
        'varying vec2 u;varying float s;void main(){u=uv*2.-1.;s=modelMatrix[3].x*.31+modelMatrix[3].z*.17;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u;varying float s;uniform sampler2D tN;uniform float uT,uE;void main(){float r=length(u),g=exp(-r*r*4.6)*smoothstep(1.,.5,r)*(.6+.8*texture2D(tN,vec2(uT*.45,s)).g);gl_FragColor=vec4(vec3(1.,.34,.07)*g*.42*uE,0.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
  // what is left of the thing that burns: a black heap under the flames, with a few glowing cracks
  const heapG = (() => {
    const list = [],
      add = (g) => {
        g = g.index ? g.toNonIndexed() : g;
        list.push(g.attributes.position.array);
      },
      core = new THREE.IcosahedronGeometry(0.8, 4),
      p = core.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        k =
          0.86 +
          0.16 * Math.sin(x * 5.1 + z * 3.7) * Math.sin(z * 4.3 + x * 2.2) +
          0.07 * Math.sin(x * 13 + y * 11 + z * 17);
      p.setXYZ(i, x * k, y * k * 0.34, z * k);
    }
    add(core);
    let s = 5;
    const rn = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 13; i++) {
      const L = 0.7 + rn() * 1.1,
        plate = i % 4 === 0;
      add(
        new THREE.BoxGeometry(L, 0.05, plate ? 0.5 : 0.09 + rn() * 0.09, 6, 1, 2)
          .rotateZ((rn() - 0.5) * 0.9)
          .rotateX((rn() - 0.5) * 0.5)
          .rotateY(rn() * 6.3)
          .translate((rn() - 0.5) * 1.1, 0.1 + rn() * 0.2, (rn() - 0.5) * 1.1),
      );
    }
    const all = new Float32Array(list.reduce((n, a) => n + a.length, 0));
    let o = 0;
    for (const a of list) {
      all.set(a, o);
      o += a.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(all, 3));
    return g;
  })();
  // soot around it
  const sootM = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader:
      'varying vec2 u;varying float s;void main(){u=uv*2.-1.;s=modelMatrix[3].x*.31+modelMatrix[3].z*.17;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec2 u;varying float s;uniform sampler2D tN;void main(){float r=length(u),f=texture2D(tN,u*.3+s).r;gl_FragColor=vec4(vec3(.006),.93*smoothstep(1.,.25,r+(f-.5)*.9));}',
  });
  const heapM = new THREE.ShaderMaterial({
      vertexShader:
        'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec3 q;float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}void main(){float a=n(q*11.)*.65+n(q*26.)*.35,b=n(q*4.+7.),v=smoothstep(.045,.0,abs(a-.5))*smoothstep(.42,.7,b);gl_FragColor=vec4(vec3(.02,.017,.015)*(.45+a)+vec3(1.5,.26,.02)*v,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }),
    heaps = new Set();
  const cards = [],
    putCards = () => {
      cards.length = Math.min(cards.length, CARDS);
      cards.forEach((c, i) => {
        cA.setXYZW(i, c.p.x, c.p.y, c.p.z, c.h);
        cB.setXYZW(i, c.w, c.seed, c.speed, c.detail);
      });
      cardG.instanceCount = cards.length;
      cA.needsUpdate = cB.needsUpdate = true;
    };
  for (const [q, m] of [
    [burnG, burnM],
    [glowG, glowM],
    [glowG, sootM],
    [heapG, heapM],
  ]) {
    const o = new THREE.Mesh(q, m);
    o.visible = false;
    scene.add(o);
  } // never shown; so that their shaders are built with all the others
  const emitters = new Set(),
    v = new THREE.Vector3(),
    rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
  const fx = {
    layers,
    emitters,
    wind: new THREE.Vector3(),
    burner() {
      const m = new THREE.Mesh(burnG, burnM);
      m.frustumCulled = false;
      m.renderOrder = 21;
      m.visible = false;
      return m;
    },
    emit(
      kind,
      p,
      vel = [0, 0, 0],
      { n = 1, spread = 0.2, size = 1, life = 1, color = [0.5, 0.5, 0.5], a = 0.6, jitter = 0.1 } = {},
    ) {
      const K = KINDS[kind],
        L = layers[K[0]].list;
      for (let i = 0; i < n; i++) {
        if (L.length >= max) L.shift();
        L.push({
          kind,
          K,
          x: p.x + rnd(jitter),
          y: p.y + rnd(jitter),
          z: p.z + rnd(jitter),
          vx: vel[0] + rnd(spread),
          vy: vel[1] + rnd(spread),
          vz: vel[2] + rnd(spread),
          t: 0,
          L: K[3] * life * (0.75 + Math.random() * 0.5),
          s: size,
          r: Math.random() * 6.3,
          w: rnd(K[6]),
          seed: Math.random(),
          c: color,
          a,
        });
      }
    },
    // A lasting source. f(dt) may move it. rate: particles per second.
    source(kind, p, o = {}) {
      const e = {
        kind,
        p: p.clone(),
        rate: o.rate ?? 20,
        o,
        acc: 0,
        on: true,
        stop() {
          emitters.delete(e);
        },
      };
      emitters.add(e);
      return e;
    },
    fire(p, size = 1, { smoke = 1, dark = 0.06, heap = 0.38, floor = 0.17, glow = true, soot = true } = {}) {
      const mine = [
        [0, 0, 1, 1],
        [-0.42, 0.18, 0.72, 0.8],
        [0.4, 0.26, 0.6, 0.76],
      ].map(([x, z, h, w], i) => ({
        main: !i,
        p: new THREE.Vector3(p.x + x * size * 0.8, p.y - 0.04, p.z + z * size * 0.8),
        h: h * size * 1.7,
        w: w * size * 0.78,
        seed: Math.random(),
        speed: 1.25 / Math.pow(size, 0.35),
        detail: 1.15 + 0.3 * size,
      }));
      cards.push(...mine);
      putCards();
      const flat = (m, r, order) => {
        const o = new THREE.Mesh(glowG, m);
        o.position.copy(p);
        o.position.y -= floor;
        o.scale.setScalar(r * size);
        o.renderOrder = order;
        scene.add(o);
        heaps.add(o);
        return o;
      };
      if (soot) flat(sootM, 1.15, 3);
      const pool = glow ? flat(glowM, 2.5, 5) : null;
      const lump = heap ? new THREE.Mesh(heapG, heapM) : null;
      if (lump) {
        lump.position.copy(p);
        lump.position.y -= 0.02;
        lump.scale.setScalar(heap * size);
        lump.rotation.y = p.x * 7 + p.z;
        scene.add(lump);
        heaps.add(lump);
      }
      const list = [fx.source('ember', p, { rate: 5, vel: [0, 1.4, 0], spread: 0.9, jitter: 0.3 * size })];
      if (smoke)
        list.push(
          fx.source('black', p.clone().setY(p.y + 0.7 * size), {
            rate: 5 * smoke,
            size: size * 0.62,
            vel: [0, 1.7 * size, 0],
            spread: 0.4,
            a: 0.72,
            color: [dark, dark * 0.95, dark * 0.9],
          }),
        );
      return {
        list,
        p,
        lump,
        stop() {
          list.forEach((e) => e.stop());
          for (const c of mine) {
            const i = cards.indexOf(c);
            if (i >= 0) cards.splice(i, 1);
          }
          putCards();
          pool?.removeFromParent();
        },
      };
    },
    flames: cards,
    // The ship starts to hang in the sky instead of the sea hanging under the ship: everything turns with it.
    turn(q) {
      for (const e of emitters) e.p.applyQuaternion(q);
      for (const l of layers)
        for (const o of l.list) {
          v.set(o.x, o.y, o.z).applyQuaternion(q);
          o.x = v.x;
          o.y = v.y;
          o.z = v.z;
        }
      for (const h of heaps) {
        h.position.applyQuaternion(q);
        h.quaternion.premultiply(q);
      }
      for (const c of cards) c.p.applyQuaternion(q);
      putCards();
    },
    // Let the smoke rise before anyone looks.
    warm(sec) {
      for (let t = 0; t < sec; t += 0.1) fx.update(0.1);
    },
    burst(p, size = 1) {
      fx.emit('flash', p, [0, 0, 0], { size: size * 2.4, jitter: 0 });
      fx.emit('fire', p, [0, size, 0], { n: 16, spread: size * 2.6, size: size * 1.7, life: 1.3, jitter: size * 0.4 });
      fx.emit('spark', p, [0, 2, 0], { n: 26, spread: size * 6, life: 1.6, size: 1 + size * 0.7 });
      fx.emit('black', p, [0, size, 0], {
        n: 8,
        spread: size * 1.4,
        size: size * 0.7,
        a: 0.7,
        color: [0.09, 0.08, 0.075],
        jitter: size * 0.5,
      });
    },
    sparks(p, dir = [0, 0.5, 0], n = 22) {
      fx.emit('spark', p, dir, { n, spread: 2.1, jitter: 0.02 });
      fx.emit('flash', p, [0, 0, 0], { size: 0.3, jitter: 0 });
    },
    clear() {
      for (const l of layers) {
        l.list.length = 0;
        l.g.instanceCount = 0;
      }
      emitters.clear();
      for (const h of heaps) h.removeFromParent();
      heaps.clear();
      cards.length = 0;
      putCards();
    },
    update(dt, cam, expo = 1) {
      uniforms.uT.value += dt;
      uniforms.uE.value = Math.pow(expo, -0.75);
      for (const e of emitters) {
        if (!e.on) continue;
        e.acc += dt * e.rate;
        while (e.acc > 1) {
          e.acc--;
          fx.emit(e.kind, e.p, e.o.vel, e.o);
        }
      }
      for (const [li, l] of layers.entries()) {
        const L = l.list;
        let j = 0;
        for (let i = 0; i < L.length; i++) {
          const p = L[i];
          p.t += dt / p.L;
          if (p.t >= 1) continue;
          const d = Math.exp(-p.K[5] * dt);
          p.vx *= d;
          p.vz *= d;
          p.vy = p.vy * d + p.K[4] * dt;
          if (li === 0) {
            p.vx += fx.wind.x * dt;
            p.vy += fx.wind.y * dt;
            p.vz += fx.wind.z * dt;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.r += p.w * dt;
          if (p.floor !== undefined && p.y < p.floor) {
            p.y = p.floor;
            p.vy *= -0.3;
          }
          L[j++] = p;
        }
        L.length = j;
        if (li === 0 && cam) {
          const e = cam.matrixWorld.elements;
          for (const p of L) p.d = -(e[8] * p.x + e[9] * p.y + e[10] * p.z);
          L.sort((a, b) => b.d - a.d);
        }
        const A = l.g.attributes.a,
          B = l.g.attributes.b,
          C = l.g.attributes.col;
        for (let i = 0; i < j; i++) {
          const p = L[i],
            K = p.K,
            s = (K[1] + (K[2] - K[1]) * Math.sqrt(p.t)) * p.s,
            streak = p.kind === 'spark';
          A.setXYZW(i, p.x, p.y, p.z, s);
          B.setXYZW(i, p.t, p.r, p.seed, streak ? 1 : p.kind === 'flash' ? -1 : 0);
          if (streak) C.setXYZW(i, p.vx, p.vy, p.vz, 1);
          else C.setXYZW(i, p.c[0], p.c[1], p.c[2], p.a);
        }
        l.g.instanceCount = j;
        A.needsUpdate = B.needsUpdate = C.needsUpdate = true;
      }
    },
  };
  return fx;
}
// Three shared light slots for fires, sparks and flashes.
export const lamp = (i, p, power, c = [1, 0.42, 0.12]) => {
  light.fire.value[i].set(p.x, p.y, p.z, power);
  light.fireC.value[i].set(...c);
};
export const lampsOff = () => light.fire.value.forEach((f) => (f.w = 0));
