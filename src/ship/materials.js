// Ship surfaces. Light was baked per vertex into four groups, so lamps, daylight and red alarm light can be dimmed separately at no cost.
// Direct sun is real time with a shadow map, held back by the baked sun visibility so it never leaks into closed rooms.
import * as THREE from 'three';
export const light = {
  day: { value: new THREE.Color(1.25, 1.45, 1.6) },
  lamp: { value: new THREE.Color(1.0, 0.8, 0.55) },
  red: { value: new THREE.Color(1.0, 0.09, 0.04) },
  power: { value: new THREE.Vector3(1, 1, 0) },
  time: { value: 0 },
  wet: { value: 0 },
  // Up to three moving lights without shadows: fires, sparks, muzzle flashes. xyz = position, w = strength.
  fire: {
    value: [0, 1, 2, 3, 4].map((i) => (i < 3 ? new THREE.Vector4(0, -99, 0, 0) : new THREE.Vector4(0, 0, 0, 0))),
  },
  fireC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3(1, 0.42, 0.12)) },
  // Slots 3 and 4 hold the shaft of sun through the porthole: origin and strength, direction and radius; its colour, and where someone stands in it.
  // The cabin has its own power and its own third lamp group: the ceiling lamp with the switch.
  cabinPower: { value: new THREE.Vector3(1, 1, 0) },
  cabinRed: { value: new THREE.Color(1.0, 0.8, 0.55) },
};
export const FIRE = `uniform vec4 uFire[5];uniform vec3 uFireC[5];vec3 fireAt(vec3 p,vec3 n){vec3 e=vec3(0.);for(int i=0;i<3;i++){vec3 d=uFire[i].xyz-p;float q=dot(d,d);e+=uFireC[i]*uFire[i].w*max(dot(n,d)*inversesqrt(q+.01)*.8+.2,0.)/(.3+q);}
if(uFire[3].w>0.){vec3 d=p-uFire[3].xyz,D=uFire[4].xyz;float t=d.x/D.x;if(t>0.){vec2 q=(d-D*t).yz;float s=.014+.034*t,o=smoothstep(uFire[4].w+s,uFire[4].w-s,length(q));e+=uFireC[3]*mix(vec3(1.,.72,.5),vec3(1.,1.06,1.16),o)*uFire[3].w*o*max(dot(n,-D)+.06,0.)*(1.-smoothstep(uFireC[4].x-.05,uFireC[4].x+.05,t)*uFireC[4].y);}}return e;}`;
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.5+vn(p*2.03)*.25+vn(p*4.1)*.125+vn(p*8.3)*.0625;}`;
// grime: 0 none, 1 paint (streaks, chips, dirt near deck), 2 floor (scuffs), 3 metal
const all = [],
  SUNLIT = THREE.ShaderChunk.lights_fragment_begin
    .replace('directionalLight = directionalLights[ i ];', 'directionalLight = directionalLights[ i ];')
    .replace(
      /RE_Direct\( directLight, geometryPosition(?=[^;]*;\s*}\s*#pragma unroll_loop_end\s*#endif\s*#if \( NUM_RECT)/,
      'directLight.color*=SUNGATE;RE_Direct( directLight, geometryPosition',
    );
export const sunChunk = (gate) => SUNLIT.replace('SUNGATE', gate);
// Low quality drops the per-pixel grime; the baked light and colours stay.
export function setDetail(high) {
  for (const [m, g] of all) {
    m.defines.GRIME = high ? g : 0;
    m.needsUpdate = true;
  }
}
export function shipMaterial({ grime = 0, scale = 1, tintMap = true, ...p } = {}) {
  const m = new THREE.MeshStandardMaterial(p);
  m.defines = { ...m.defines, GRIME: grime };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uDay: light.day,
      uLamp: light.lamp,
      uRed: light.red,
      uPow: light.power,
      uFire: light.fire,
      uFireC: light.fireC,
      uScale: { value: scale },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 _light;attribute vec4 _tint;varying vec4 vBake;varying vec4 vTint;varying vec3 vWp;varying vec3 vWn;uniform float uScale;',
      )
      .replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvBake=_light;vTint=vec4(_tint.rgb*_tint.rgb,_tint.a);vWp=(modelMatrix*vec4(position,1.)).xyz;vWn=normalize(mat3(modelMatrix)*normal);\n#ifdef USE_MAP\nvMapUv*=uScale;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv*=uScale;\n#endif',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec4 vBake;varying vec4 vTint;varying vec3 vWp;varying vec3 vWn;uniform vec3 uDay,uLamp,uRed,uPow;float gR=0.;float gM=0.;\n${FIRE}\n${NOISE}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>\ndiffuseColor.rgb*=vTint.rgb;
#if GRIME==1
{ vec3 p=vWp;float big=fbm(p*1.3),fine=fbm(p*9.),vert=1.-abs(vWn.y);
  float streak=vn(vec3(p.x*14.+p.z*14.,p.y*.9,p.z*3.))*vn(vec3(p.x*37.+p.z*37.,p.y*1.6,1.))*vert;
  float low=smoothstep(.55,0.,p.y)*vert;float dirt=clamp(low*.34*(.5+fine)+streak*.2+smoothstep(.5,.72,big)*.12,0.,.7);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.52,.43),dirt);diffuseColor.rgb*=.94+.12*fine;
  float chip=smoothstep(.675,.71,fbm(p*vec3(6.,6.,6.)+7.))*smoothstep(.42,.62,vn(p*1.7+3.));chip*=.65+.35*low;
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.14,.065,.03),vec3(.22,.21,.19),fine),chip*.7);gR=dirt*.35+chip*.35+(fine-.45)*.25; }
#elif GRIME==2
{ vec3 p=vWp;float big=fbm(p*.9),fine=fbm(p*7.);float sc=smoothstep(.62,.7,vn(vec3(p.x*2.+p.z*.7,0.,p.z*26.-p.x*9.)))*vn(p*3.1);
  diffuseColor.rgb*=.84+.26*big+.08*fine;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.045,.04),sc*.1);gR=(big-.45)*.5+sc*.12; }
#elif GRIME==3
{ float f=fbm(vWp*11.);diffuseColor.rgb*=.8+.4*f;gR=(f-.45)*.5; }
#endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+gR,.08,1.);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#if GRIME==1
{ vec3 q=vWp*62.;float e=.35;float a=vn(q);vec3 g=vec3(vn(q+vec3(e,0,0))-a,vn(q+vec3(0,e,0))-a,vn(q+vec3(0,0,e))-a);vec3 w=vWp*2.2;float b=vn(w);g=g*.055+vec3(vn(w+vec3(.2,0,0))-b,vn(w+vec3(0,.2,0))-b,vn(w+vec3(0,0,.2))-b)*.1;normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz); }
#endif`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        sunChunk('(uPow.x*(receiveShadow?smoothstep(0.,.3,vTint.a):vTint.a))'),
      )
      .replace(
        '#include <lights_fragment_maps>',
        `{ vec3 b=vBake.rgb*vBake.rgb*8.;vec3 E=uDay*b.r*uPow.x+uLamp*b.g*uPow.y+uRed*b.b*uPow.z+fireAt(vWp,inverseTransformDirection(geometryNormal,viewMatrix));irradiance=E;float ao=vBake.a;
#if defined(USE_ENVMAP)
radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*smoothstep(.02,.7,ao)*clamp(dot(E,vec3(.55)),.18,1.15);
#endif
}`,
      );
  };
  m.customProgramCacheKey = () => 'ship' + m.defines.GRIME;
  m.userData.grime = grime;
  if (grime) all.push([m, grime]);
  return m;
}
// The model of the desk lamp comes with a shade of poster green: here it becomes dark green glass. The brass stays as it is.
const emerald = (map) => {
  const { image } = map,
    c = document.createElement('canvas');
  [c.width, c.height] = [image.width, image.height];
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0);
  const p = g.getImageData(0, 0, c.width, c.height),
    d = p.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i + 1],
      k = Math.min(1, Math.max(0, (v - Math.max(d[i], d[i + 2])) / 30));
    d[i] += (v * 0.07 - d[i]) * k;
    d[i + 1] += (v * 0.6 - v) * k;
    d[i + 2] += (v * 0.36 - d[i + 2]) * k;
  }
  g.putImageData(p, 0, 0);
  const t = map.clone();
  t.source = new THREE.Source(c);
  t.needsUpdate = true;
  return t;
};
export async function shipMaterials(base) {
  const L = new THREE.TextureLoader(),
    T = (n, srgb, rep = true) => {
      const t = L.load(`${base}textures/ship/${n}.webp`);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    },
    S = shipMaterial,
    two = THREE.DoubleSide;
  const lib = {
    paint: S({ grime: 1, roughness: 0.46, metalness: 0 }),
    deck: S({
      grime: 2,
      roughness: 0.42,
      map: null,
      normalMap: T('deck_n'),
      normalScale: new THREE.Vector2(0.6, 0.6),
      scale: 1.2,
    }),
    deckgrip: S({
      grime: 2,
      roughness: 0.55,
      normalMap: T('grip_n'),
      normalScale: new THREE.Vector2(0.8, 0.8),
      scale: 1.6,
    }),
    steel: S({ grime: 3, color: 0x9a9d9f, roughness: 0.38, metalness: 0.9 }),
    galv: S({ grime: 3, color: 0x9ba3a6, roughness: 0.5, metalness: 0.6 }),
    brass: S({ grime: 3, color: 0xa88b54, roughness: 0.34, metalness: 1 }),
    copper: S({ grime: 3, color: 0xb87350, roughness: 0.34, metalness: 1 }),
    black: S({ color: 0x17191a, roughness: 0.5 }),
    cable: S({ roughness: 0.62 }),
    wood: S({ map: T('wood_c', true), normalMap: T('wood_n'), roughness: 0.38, scale: 1.4 }),
    wool: S({ normalMap: T('linen_n'), normalScale: new THREE.Vector2(1.6, 1.6), roughness: 1, scale: 5 }),
    canvas: S({ normalMap: T('linen_n'), roughness: 0.95, scale: 3.5 }),
    paper: S({ color: 0xe6dcc2, roughness: 0.95, side: two }),
    enamel: S({ roughness: 0.22, side: two }),
    redglass: new THREE.MeshStandardMaterial({
      color: 0x5a0c08,
      roughness: 0.15,
      emissive: 0xff1a08,
      emissiveIntensity: 0,
    }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.6, 4) }),
    lampgreen: new THREE.MeshStandardMaterial({ color: 0x0c2a10, emissive: 0x3cff6a, emissiveIntensity: 1.6 }),
    lampred: new THREE.MeshStandardMaterial({ color: 0x2a0c0a, emissive: 0xff3a1c, emissiveIntensity: 1.6 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.03,
      transparent: true,
      opacity: 0.09,
      envMapIntensity: 1.6,
      depthWrite: false,
    }),
  };
  const copies = new Map(),
    forRoom = (m, k, room) => {
      const id = k + '@' + room;
      if (!copies.has(id)) {
        const c = m.clone();
        c.onBeforeCompile =
          room === 'cabin' && m.defines?.GRIME !== undefined
            ? (s, r) => {
                m.onBeforeCompile(s, r);
                s.uniforms.uPow = light.cabinPower;
                s.uniforms.uRed = light.cabinRed;
              }
            : m.onBeforeCompile;
        c.customProgramCacheKey = m.customProgramCacheKey;
        const g = m.defines?.GRIME;
        c.defines = { ...m.defines };
        if (g !== undefined) c.customProgramCacheKey = () => 'ship' + c.defines.GRIME;
        if (m.userData.grime) all.push([c, m.userData.grime]);
        /* not g: on Low that is 0 */ c.name = id;
        copies.set(id, c);
      }
      return copies.get(id);
    };
  const base0 = (name, src) => {
    if (lib[name]) return lib[name];
    if (name.startsWith('tex:'))
      return (lib[name] = S({
        alphaTest: /^tex:(hull18|capt)$/.test(name) ? 0.5 : 0,
        map: T(name.slice(4), true, false),
        roughness: name === 'tex:chart' ? 0.85 : /sign|status/.test(name) ? 0.5 : 0.9,
        side: two,
      }));
    const o = {
      color: src.color,
      roughness: src.roughness,
      metalness: src.metalness,
      map: src.map,
      normalMap: src.normalMap,
      roughnessMap: src.roughnessMap,
      metalnessMap: src.metalnessMap,
      side: two,
      transparent: src.transparent,
      opacity: src.opacity,
    };
    if (/banker/.test(name) && o.map?.image) o.map = emerald(o.map);
    if (/lamp|banker/.test(name) && /glass|bulb|light|shade/i.test(name)) {
      o.emissive = new THREE.Color(1, 0.75, 0.45);
      o.emissiveIntensity = 1.4;
    }
    return (lib[name] = S(o));
  };
  // Bulbs and red lanterns are shared, everything else gets a copy per room.
  return {
    get: base0,
    room: (name, src, room) =>
      /^(bulb|redglass|lampgreen|lampred)$/.test(name) ? base0(name, src) : forRoom(base0(name, src), name, room),
    list: (room) => [...copies].filter(([id]) => id.endsWith('@' + room)).map(([, m]) => m),
    setEnv(room, env) {
      for (const [id, m] of copies)
        if (id.endsWith('@' + room)) {
          m.envMap = env;
          m.needsUpdate = true;
        }
    },
  };
}
