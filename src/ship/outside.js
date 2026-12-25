// The world outside: sunrise sky, moving sea, a fog bank to the north, and the flight deck of USS Resolute.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { SUN as S0, Y } from './plan.js';
import { radarAntenna } from './extras.js';
import { persist } from '../core/loader.js';
import { light } from './materials.js';
export const SEA = -14.5,
  DECKY = Y.F,
  SUN = new THREE.Vector3(...S0).normalize(); // heights relative to the command center deck
export const SUNCOL = new THREE.Color(1, 0.74, 0.47);
const ROT = 2.043; // turns the sky photo so its bright side meets our sun
const HOME = SUN.clone();
// Outline of the island: above 0 is land, in units of 100 m. The same function exists in isle.js.
const EDGE = `uniform vec4 isle;uniform float isleOn;float edge(vec2 w){vec2 d=w-isle.xy;vec2 p=vec2(isle.z*d.x-isle.w*d.y,(isle.w*d.x+isle.z*d.y)/1.32);float a=atan(p.y,p.x),r=length(p),s=abs(sin(a));float R=430.+52.*sin(a*2.+.7)+34.*sin(a*3.+2.1)+22.*sin(a*5.+.4)+10.*sin(a*9.+1.)+5.*sin(a*17.+.5);R+=540.*pow(max(-cos(a),0.),4.);R+=(374.-R)*pow(s,14.);return (R-r)/100.;}`;
// The morning sky is painted once into a texture (upper half only, finer towards the horizon); sun and shafts of light are live.
const DAWN = `float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
vec3 dawnSky(vec3 n,vec3 sd){float h=max(n.y,0.),g=max(dot(n,sd),0.);vec2 s2=normalize(sd.xz),nz=normalize(n.xz+1e-5);float az=dot(nz,s2)*.5+.5,a2=az*az;
vec3 low=mix(vec3(.50,.35,.54),vec3(1.42,.63,.29),a2*az),mid=mix(vec3(.37,.32,.58),vec3(.98,.44,.47),a2),zen=mix(vec3(.10,.16,.40),vec3(.22,.25,.52),a2);vec3 c=mix(low,mid,smoothstep(.0,.16,h));c=mix(c,zen,smoothstep(.09,.58,h));c=mix(c,vec3(.24,.28,.48),(1.-az)*(1.-az)*smoothstep(.07,.0,h)*.85);
vec2 q=n.xz/(h+.085),p=vec2(dot(q,vec2(-s2.y,s2.x))*.34,dot(q,s2)*.80);p+=(vec2(fb(p*1.7),fb(p*1.7+7.))-.5)*.55;float d=fb(p*1.15+2.),d2=fb((p+vec2(.0,.13))*1.15+2.),d3=fb((p+vec2(.0,.035))*1.15+2.);float m=smoothstep(.45,.70,d)*smoothstep(.006,.07,h);float e=clamp(.42+(d-d2)*3.4+(d-d3)*3.,0.,1.);
vec3 lit=mix(vec3(.92,.46,.58),vec3(2.45,.98,.46),pow(az,4.)),dk=mix(vec3(.25,.23,.40),vec3(.55,.29,.36),a2);c=mix(c,mix(dk,lit,e*e*(3.-2.*e)),m*.9);
float v=fb(p*vec2(.35,3.4)+9.);c+=mix(vec3(.30,.16,.26),vec3(.75,.30,.24),a2)*smoothstep(.46,.78,v)*smoothstep(.05,.30,h)*.6*(1.-m);
c+=vec3(1.,.52,.22)*(pow(g,6.)*.30+pow(g,40.)*.55)*(1.-m*.45);return c;}`;
export const SKYLIB = `uniform float clr,dawn,bankK,gloom,flash;uniform sampler2D dawnT;const float ROT=${ROT};vec3 skyPhoto(sampler2D t,vec3 n){float a=atan(n.z,n.x)+ROT;return min(texture2D(t,vec2(a*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5)).rgb,vec3(6.));}
float sh2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float sn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh2(i),sh2(i+vec2(1,0)),f.x),mix(sh2(i+vec2(0,1)),sh2(i+vec2(1,1)),f.x),f.y);}
vec3 clearSky(vec3 n,vec3 sd,float t){float h=max(n.y,0.),g=max(dot(n,sd),0.);vec3 c=mix(vec3(.50,.74,.95),vec3(.085,.27,.66),pow(smoothstep(0.,.7,h),.6));c=mix(c,vec3(.86,.93,.98),exp(-h*13.)*.75);vec2 q=n.xz/(h+.17)*1.05+t*.002;float ci=sn2(q*1.1)*.5+sn2(q*2.7+3.)*.27+sn2(q*6.3)*.14+sn2(q*14.)*.09;c=mix(c,vec3(1.05),smoothstep(.52,.86,ci)*.55*smoothstep(.03,.22,h));return (c+vec3(1.,.92,.74)*(pow(g,7.)*.2+pow(g,48.)*.42+pow(g,1500.)*26.))*1.25;}
float rays(vec3 n,vec3 sd,float t){vec3 r=normalize(cross(sd,vec3(0.,1.,0.))),u=cross(r,sd);vec2 q=vec2(dot(n,r),dot(n,u));q/=length(q)+1e-4;float g=max(dot(n,sd),0.),s=sn2(q*4.7+t*.022)*.5+sn2(q*11.-t*.03)*.32+sn2(q*27.+t*.05)*.18;return smoothstep(.40,.76,s)*pow(g,4.)*(1.-.8*pow(g,150.));}
vec3 dawnAt(vec3 n){float a=atan(n.z,n.x);return texture2D(dawnT,vec2(a*.15915494+.5,sqrt(clamp(n.y,0.,1.)))).rgb;}
vec3 dawnFull(vec3 n,vec3 sd,float t){float g=max(dot(n,sd),0.);return dawnAt(n)+vec3(1.,.78,.5)*(pow(g,700.)*2.6+smoothstep(.99962,.99978,g)*24.)+vec3(1.,.50,.27)*rays(n,sd,t)*.50;}
// Fog bank: a wall of grey standing on the horizon from port abeam round to dead ahead.
float bank(vec3 n,float t){float az=atan(-n.z,-n.x);float side=smoothstep(-.35,.25,az)*smoothstep(2.05,1.55,az);float e=.045+.05*sn2(vec2(az*3.+t*.004,2.))+.022*sn2(vec2(az*11.-t*.01,7.))+.008*sn2(vec2(az*37.,t*.03));return side*smoothstep(e,e*.35,n.y);}
// Storm: a low ceiling of torn cloud and grey sheets of rain at the horizon. No sun anywhere.
vec3 stormSky(vec3 n,float t){float h=max(n.y,0.);vec2 q=n.xz/(h+.2)*.8+vec2(t*.030,t*.012),w=q+vec2(sn2(q*1.3+t*.02),sn2(q*1.3+9.))*.7;float d=sn2(w)*.5+sn2(w*2.3+4.)*.27+sn2(w*5.1-t*.02)*.15+sn2(w*11.)*.08;vec3 c=mix(vec3(.036,.047,.058),vec3(.155,.180,.200),smoothstep(.30,.80,d));float az=atan(n.z,n.x),veil=.5*sn2(vec2(az*4.+t*.02,h*3.-t*.05))+.5*sn2(vec2(az*13.-t*.03,h*5.+t*.08));c=mix(c,vec3(.128,.150,.168)*(.78+.5*veil),exp(-h*5.5));return c*(1.+flash*(2.2+5.*d))+flash*vec3(.05,.06,.08);}
vec3 fairSky(sampler2D t,vec3 n,vec3 f,vec3 sd,float time,float murk){vec3 c=skyPhoto(t,vec3(n.x,max(n.y,0.),n.z));float g=max(dot(n,sd),0.),k=exp(-max(n.y,0.)*7.5);float w=pow(clamp(g*.62+.38,0.,1.),2.2);vec3 haze=f*mix(vec3(.46,.60,.80),vec3(1.32,.92,.62),w);vec3 o=mix(c*mix(vec3(.42,.55,.78),vec3(.95,.72,.55),w),haze,k);o+=vec3(1.,.55,.24)*(pow(g,6.)*.34+pow(g,42.)*.55+pow(g,1100.)*22.);if(dawn>0.)o=mix(o,dawnFull(vec3(n.x,max(n.y,0.),n.z),sd,time),dawn);float b=bank(n,time)*clamp(1.+murk,0.,1.)*bankK;vec3 fogc=f*mix(vec3(.6,.7,.8),vec3(1.15,.88,.66),pow(g,4.))*mix(vec3(1.),vec3(1.16,.92,.98),dawn);o=mix(o,fogc*(.72+.5*smoothstep(0.,.09,n.y)),b*.93);if(clr>0.)o=mix(o,clearSky(n,sd,time),clr);vec2 fq=vec2(n.x*2.6+n.z*1.7,n.y*4.6-n.x*.8+n.z*.6);float cl=sn2(fq+time*.012)*.5+sn2(fq*2.7-time*.02)*.3+sn2(fq*6.1)*.2;return mix(o,f*(.62+.62*pow(g,3.))*mix(vec3(.80,.87,.97),vec3(1.12,.97,.82),pow(g,1.5))*(.70+.62*cl),max(murk,0.));}
vec3 skyColor(sampler2D t,vec3 n,vec3 f,vec3 sd,float time,float murk){vec3 c=vec3(0.);if(gloom>0.)c=stormSky(n,time);if(gloom<.999)c=mix(fairSky(t,n,f,sd,time,murk),c,gloom);return c;}`;
// Lofted hull: raked stem, flare under the flight deck, open forecastle, narrowing stern. The starboard side amidships belongs to the baked ship.
export const MID = -11.7,
  beam = (z, y) => {
    const w = THREE.MathUtils.clamp((y - (SEA - 2)) / (DECKY - 1 - (SEA - 2)), 0, 1),
      stem = -57.5 - 9.5 * w ** 1.25;
    let b = 16.27;
    if (z < -8) {
      const u = THREE.MathUtils.clamp((z - stem) / (-8 - stem), 0, 1);
      b *= 1 - (1 - u) ** (2.05 + 1.9 * w);
    } else if (z > 38) {
      const e = 62.5 + 6.2 * w,
        u = THREE.MathUtils.clamp((z - 38) / (e - 38), 0, 1);
      b -= (7.6 - 4.4 * w) * u ** 2.2;
    }
    return b;
  };
function hull(deck, add, box, { grey, dark, navy, M, Y0 }) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#c9c9c9';
  g.fillRect(0, 0, 1024, 512);
  for (let r = 0; r < 7; r++)
    for (let k = 0; k < 5; k++) {
      const v = 190 + Math.random() * 30;
      g.fillStyle = `rgb(${v},${v},${v + 2})`;
      g.fillRect(k * 205 + (r % 2) * 100 - 100, r * 73, 203, 71);
      g.strokeStyle = 'rgba(40,46,50,.42)';
      g.lineWidth = 1.6;
      g.strokeRect(k * 205 + (r % 2) * 100 - 100, r * 73, 204, 73);
    }
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 1024,
      y = Math.random() * 420,
      h = 30 + Math.random() * 130,
      q = g.createLinearGradient(0, y, 0, y + h);
    q.addColorStop(0, `rgba(${Math.random() < 0.5 ? '122,70,38' : '60,62,60'},${0.12 + Math.random() * 0.2})`);
    q.addColorStop(1, 'rgba(120,70,40,0)');
    g.fillStyle = q;
    g.fillRect(x, y, 2 + Math.random() * 7, h);
  }
  for (const y of [150, 262])
    for (let x = 40; x < 1024; x += 128) {
      if (Math.random() < 0.25) continue;
      g.fillStyle = '#75787a';
      g.beginPath();
      g.arc(x, y, 8, 0, 7);
      g.fill();
      g.fillStyle = '#14181a';
      g.beginPath();
      g.arc(x, y, 5.6, 0, 7);
      g.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = M(0x93abb3, { map: t, vertexColors: true, roughness: 0.7, side: 2 }),
    top = (z) => (z < -47 || z > 57 ? DECKY - 4.7 : DECKY - 1.1),
    ZS = [];
  for (let i = 0; i <= 30; i++) ZS.push(-68 + 60 * (i / 30) ** 1.25);
  ZS.push(8, 24, 38);
  for (let i = 1; i <= 12; i++) ZS.push(38 + (30.8 * i) / 12);
  for (const z of [-47.01, -46.99, 56.99, 57.01]) ZS.push(z);
  ZS.sort((a, b) => a - b);
  const rows = 12;
  const at = (z, y, s, off = 0) => {
    const w = THREE.MathUtils.clamp((y - (SEA - 2)) / (DECKY - 1 - (SEA - 2)), 0, 1),
      lo = -57.5 - 9.5 * w ** 1.25,
      hi = 62.5 + 6.2 * w,
      q = THREE.MathUtils.clamp(z, lo, hi);
    return [MID + s * (beam(q, y) + off), y, q];
  };
  const patch = (zs, n, y0, y1, s, mat, uv, skip, off = 0) => {
    const P = [],
      U = [],
      C = [],
      I = [];
    zs.forEach((z, i) => {
      for (let j = 0; j <= n; j++) {
        const y = y0 + ((typeof y1 === 'function' ? y1(z) : y1) - y0) * (j / n),
          p = at(z, y, s, uv ? 0.03 : off);
        P.push(...p);
        U.push(...(uv ? [s < 0 ? i / (zs.length - 1) : 1 - i / (zs.length - 1), j / n] : [z / 30, y / 15]));
        const k = y < SEA + 0.9 ? 0.16 : 1;
        C.push(k, k, k);
      }
    });
    for (let i = 0; i < zs.length - 1; i++) {
      if (skip?.(zs[i], zs[i + 1])) continue;
      for (let j = 0; j < n; j++) {
        const a = i * (n + 1) + j,
          b = a + n + 1;
        s > 0 ? I.push(a, a + 1, b, b, a + 1, b + 1) : I.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    o.setIndex(I);
    o.computeVertexNormals();
    return add(o, mat, 0, 0, 0);
  };
  patch(ZS, rows, Y0, top, -1, m);
  patch(ZS, rows, Y0, top, 1, m, false, (a, b) => a >= -8.01 && b <= 38.01);
  patch([-8, 8, 24, 38], 5, Y0, SEA + 1.15, 1, m, false, null, 0.07);
  // open forecastle and fantail under the flight deck: deck plate, bulkhead, pillars
  for (const [za, zb, zw] of [
    [-67, -47, -47],
    [57, 68.6, 57],
  ]) {
    const S = new THREE.Shape(),
      y = DECKY - 4.72,
      n = 14,
      pts = [];
    for (let i = 0; i <= n; i++) pts.push([za + ((zb - za) * i) / n, 1]);
    for (let i = n; i >= 0; i--) pts.push([za + ((zb - za) * i) / n, -1]);
    pts.forEach(([z, s], i) => {
      const p = at(z, y, s);
      i ? S.lineTo(p[0], -p[2]) : S.moveTo(p[0], -p[2]);
    });
    const f = new THREE.ShapeGeometry(S);
    f.rotateX(-Math.PI / 2);
    add(f, dark, 0, y, 0);
    box(2 * beam(zw, y) - 0.2, 3.6, 0.2, navy, MID, DECKY - 2.95, zw + (zw < 0 ? 0.1 : -0.1));
    for (const s of [-1, 1])
      for (let i = 1; i < 5; i++) {
        const z = zw < 0 ? -48 - i * 3.4 : 57 + i * 2.4,
          b = beam(z, y) - 0.7;
        if (b > 2) box(0.34, 3.7, 0.34, grey, MID + s * Math.min(b, 13.5), DECKY - 2.95, z);
      }
    for (const x of [-20, -11.7, -4]) box(1.1, 2.1, 0.1, dark, x, DECKY - 3.6, zw + (zw < 0 ? -0.02 : 0.02));
  }
  {
    const S = new THREE.Shape(),
      y1 = DECKY - 4.7,
      n = 10;
    for (let j = 0; j <= n; j++) {
      const p = at(99, Y0 + ((y1 - Y0) * j) / n, 1);
      j ? S.lineTo(p[0], p[1]) : S.moveTo(p[0], p[1]);
    }
    for (let j = n; j >= 0; j--) {
      const p = at(99, Y0 + ((y1 - Y0) * j) / n, -1);
      S.lineTo(p[0], p[1]);
    }
    const f = new THREE.ShapeGeometry(S),
      P = f.attributes.position;
    for (let i = 0; i < P.count; i++) P.setZ(i, at(99, P.getY(i), 1)[2]);
    f.computeVertexNormals();
    add(f, navy, 0, 0, 0);
  }
  const num = document.createElement('canvas');
  num.width = 256;
  num.height = 192;
  {
    const k = num.getContext('2d');
    k.fillStyle = '#e4e6e2';
    k.font = 'bold 190px Arial';
    k.textAlign = 'center';
    k.fillText('18', 128, 165);
  }
  const nt = new THREE.CanvasTexture(num);
  nt.colorSpace = THREE.SRGBColorSpace;
  const nm = M(0xffffff, {
    map: nt,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  for (const s of [-1, 1]) {
    patch([-52, -50.8, -49.6, -48.4, -47.2], 4, DECKY - 9.3, DECKY - 5.6, s, nm, true).castShadow = false;
    const [x, y, z] = at(-57, DECKY - 6.6, s);
    add(new THREE.SphereGeometry(0.62, 14, 10), dark, x, y, z);
    box(0.28, 1.9, 0.3, dark, x + s * 0.35, y - 1.0, z + 0.1);
    box(0.3, 0.3, 1.5, dark, x + s * 0.32, y - 1.85, z + 0.1);
  }
}
export async function outside(base, renderer) {
  const group = new THREE.Group(),
    L = new THREE.TextureLoader(),
    hdr = await persist(() => new RGBELoader().loadAsync(`${base}textures/sky.hdr`)),
    fog = new THREE.Color(0xb9c0c2);
  hdr.wrapS = THREE.RepeatWrapping;
  hdr.needsUpdate = true;
  const wn = L.load(`${base}textures/waternormals.jpg`);
  wn.wrapS = wn.wrapT = THREE.RepeatWrapping;
  wn.anisotropy = 8;
  const u = {
      time: { value: 0 },
      sky: { value: hdr },
      fog: { value: fog },
      sun: { value: SUN.clone() },
      murk: { value: 0 },
      near: { value: 0.0042 },
      wake: { value: 1 },
      clr: { value: 0 },
      isle: { value: new THREE.Vector4(0, 0, 1, 0) },
      isleOn: { value: 0 },
      dawn: { value: 1 },
      bankK: { value: 0 },
      dawnT: { value: null },
      gloom: { value: 0 },
      flash: { value: 0 },
      wet: { value: 0 },
      way: { value: 0 },
      rim: { value: 1 },
      esc: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    },
    SKYU = { clr: u.clr, dawn: u.dawn, bankK: u.bankK, dawnT: u.dawnT, gloom: u.gloom, flash: u.flash };
  {
    const W = renderer.capabilities.maxTextureSize > 4096 ? 3072 : 2048,
      rt = new THREE.WebGLRenderTarget(W, W / 4, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        wrapS: THREE.RepeatWrapping,
      }),
      sc = new THREE.Scene(),
      q = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          depthTest: false,
          uniforms: { sd: { value: HOME } },
          vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
          fragmentShader: `varying vec2 u;uniform vec3 sd;${DAWN}void main(){float a=(u.x-.5)*6.2831853,y=u.y*u.y,r=sqrt(max(1.-y*y,0.));gl_FragColor=vec4(dawnSky(vec3(cos(a)*r,y,sin(a)*r),sd),1.);}`,
        }),
      );
    q.frustumCulled = false;
    sc.add(q);
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(sc, new THREE.Camera());
    renderer.setRenderTarget(was);
    q.material.dispose();
    u.dawnT.value = rt.texture;
  }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { s: u.sky, f: u.fog, sd: u.sun, t: u.time, murk: u.murk, ...SKYU },
      vertexShader:
        'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform sampler2D s;uniform vec3 f,sd;uniform float t,murk;varying vec3 d;${SKYLIB}
void main(){gl_FragColor=vec4(skyColor(s,normalize(d),f,sd,t,murk),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);
  const makeEnv = (seaCol) => {
      const sc = new THREE.Scene(),
        m = sky.clone();
      m.material = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: sky.material.uniforms,
        vertexShader:
          'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: sky.material.fragmentShader,
      });
      sc.add(m);
      const sea = new THREE.Mesh(new THREE.CircleGeometry(880, 32), new THREE.MeshBasicMaterial({ color: seaCol }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -6;
      sc.add(sea);
      const tm = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      const t = new THREE.PMREMGenerator(renderer).fromScene(sc, 0, 0.1, 1000).texture;
      renderer.toneMapping = tm;
      return t;
    },
    env = makeEnv(0x2b3a40);
  let clearEnv = null;
  const seaMat = new THREE.ShaderMaterial({
    uniforms: {
      n: { value: wn },
      t: u.time,
      s: u.sky,
      f: u.fog,
      sd: u.sun,
      murk: u.murk,
      near: u.near,
      wake: u.wake,
      ...SKYU,
      way: u.way,
      rim: u.rim,
      esc: u.esc,
      isle: u.isle,
      isleOn: u.isleOn,
      off: { value: new THREE.Vector2() },
    },
    vertexShader: `uniform float t,way;uniform vec2 off;${EDGE}varying vec3 w;varying vec3 v;void main(){vec4 p=modelMatrix*vec4(position,1.);vec2 q=position.xz+off-vec2(0.,way);float far=smoothstep(700.,120.,length(position.xz));float h=.5*sin(q.x*.05+t*.6)+.36*sin(q.y*.08-t*.75+q.x*.02)+.2*sin(q.x*.17+q.y*.13+t*1.3);if(isleOn>0.){float e=edge(position.xz+off);h*=mix(1.,.12,smoothstep(-2.6,-.9,e));}p.xyz+=normalize(modelMatrix[1].xyz)*h*far;w=vec3(position.x+off.x,h,position.z+off.y);v=(inverse(modelMatrix)*vec4(cameraPosition-p.xyz,0.)).xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform sampler2D n,s;uniform float t,murk,near,wake,way,rim;uniform vec4 esc[6];uniform vec3 f,sd;varying vec3 w;varying vec3 v;${SKYLIB}${EDGE}
void main(){vec2 p0=w.xz,p=p0-vec2(0.,way);vec3 a=texture2D(n,p*.012+t*vec2(.004,.011)).xyz+texture2D(n,p*.031-t*vec2(.013,.004)).xyz+texture2D(n,p*.11+t*vec2(.02,.03)).xyz+texture2D(n,p*.0041+t*.002).xyz-2.;float D=length(v);vec3 V=v/D;float k=1.7/(1.+D*.006);vec3 N=normalize(vec3(a.x*k,1.6,a.y*k));float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);vec3 r=reflect(-V,N);r.y=abs(r.y)+.02;r=normalize(r);vec3 deep=mix(mix(vec3(.010,.040,.052),vec3(.016,.034,.060),dawn),vec3(.006,.075,.135),clr),c=deep+vec3(.0,.035,.035)*max(a.x+w.y*.35,0.);float foam=0.,sf=0.,th=0.,sl=0.,dim=1.-.62*gloom+flash;c=mix(c,vec3(.006,.017,.022)+vec3(.0,.012,.014)*max(a.x+w.y*.35,0.),gloom);if(isleOn>0.){p=p0;float e=edge(p),n1=texture2D(n,p*.006).r,n2=texture2D(n,p*.023+t*.004).r;float la=smoothstep(-2.5+n1*.7,-1.1,e),sh=smoothstep(-1.1,-.03,e+(n2-.5)*.18);vec3 lag=mix(vec3(.012,.26,.30),vec3(.12,.56,.50),sh);lag*=.72+.5*texture2D(n,p*.0095).r;c=mix(c,lag*(1.+.35*a.x),la);float reef=smoothstep(.34,.0,abs(e+2.0-n1*.9))*smoothstep(.42,.78,n2*.6+texture2D(n,p*.05-t*vec2(.01,.02)).r*.55);float q=e+(n2-.5)*.10,wv=sin(q*58.-t*.9+n1*9.);foam=clamp(reef*.85,0.,1.);
// The surf: waves run in one behind the other and the ripples tear their foam, the same way as in the wake of the ship.
if(e>-.55){vec2 s1=texture2D(n,p*.21-t*vec2(.008,.004)).rg,s2=texture2D(n,p*.62+t*vec2(.016,.011)).rg,s3=texture2D(n,p*1.9-t*vec2(.04,.02)).rg;float am=smoothstep(-.46,-.04,q)*smoothstep(.1,.95,wv)*.72+smoothstep(-.11,-.004,q)*.95,tr=texture2D(n,p*.083+t*vec2(.004,.002)).r*.40+s1.g*.30+s2.r*.19+s3.g*.11,at=mix(.70,.42,min(am,1.));sf=smoothstep(at,at+.05,tr)*smoothstep(.02,.16,am);th=smoothstep(at-.13,at+.03,tr)*smoothstep(.02,.4,am);vec2 so=(s1-.5)*.5+(s2-.5)+(s3-.5)*.9;sl=clamp(.62+1.5*dot(so,normalize(sd.xz+vec2(.001)))+1.4*(tr-at-.06),0.,1.);}}
c=mix(c,skyColor(s,r,f,sd,t,murk)*.8,F);float cap=smoothstep(.62,.95,a.x*.7+a.y*.6+texture2D(n,p*.0021).r*.35);c+=vec3(.5)*dim*cap*smoothstep(320.,30.,D)*(1.-clr*.75);vec3 fc=mix(vec3(1.),vec3(1.,.80,.82),dawn);c=mix(c,vec3(.86,.92,.92)*fc,foam*.9);c=mix(c,c*.72+vec3(.06,.15,.15)*fc,th*.7);c=mix(c,mix(vec3(.40,.58,.60),vec3(.90,.95,.95),sl)*fc,sf*.92);
p=p0;if(wake>0.&&abs(p.x+11.7)<75.&&p.y>-75.&&p.y<430.){
// Water torn up by the hull. q moves with the sea, so the foam stays behind while the ship runs on; how much there is decides where it tears.
float X=abs(p.x+11.7),u1=clamp((p.y+59.5)/51.5,0.,1.),u2=clamp((p.y-38.)/25.5,0.,1.),dd=X-(16.27*(1.-pow(1.-u1,2.25))-7.*pow(u2,2.2)),go=clamp(wake,0.,1.);vec2 q=p-vec2(0.,way);
float big=texture2D(n,q*vec2(.031,.013)+t*.004).r,slap=.5+.5*sin(p.y*.19-t*1.25+big*9.),run=smoothstep(-61.,-50.,p.y)*smoothstep(72.,60.,p.y);
float amount=run*(exp(-max(dd-.3,0.)*(.62-.30*slap))*(.62+.5*slap)+.42*exp(-max(dd-1.5,0.)*.13)*smoothstep(-55.,20.,p.y));
float crest=dd-1.2-max(p.y+58.,0.)*(.17+.03*big);amount+=(smoothstep(3.4,0.,abs(crest))*.85+smoothstep(0.,-9.,crest)*.10*step(0.,dd))*step(-60.,p.y)*smoothstep(95.,-45.,p.y);
amount+=smoothstep(60.,76.,p.y)*smoothstep(19.+p.y*.02,7.,X)*smoothstep(420.,70.,p.y)*(.55+.35*slap);
// The ripple texture holds slopes: two of its channels tear the foam into patches, and the same slopes light it like crumpled snow.
vec2 s1=texture2D(n,q*vec2(.31,.15)-t*vec2(.011,.004)).rg,s2=texture2D(n,q*vec2(.83,.44)+t*vec2(.02,.013)).rg,s3=texture2D(n,q*vec2(2.3,1.5)-t*vec2(.05,.02)).rg;
float a1=min(amount*go,1.5),tear=texture2D(n,q*vec2(.115,.047)+t*vec2(.006,.002)).r*.40+s1.g*.30+s2.r*.19+s3.g*.11,at=mix(.70,.44,min(a1,1.))-.10*max(a1-1.,0.),lace=smoothstep(at,at+.045,tear)*smoothstep(.02,.16,a1),thin=smoothstep(at-.13,at+.03,tear)*smoothstep(.02,.4,a1);
vec2 slope=(s1-.5)*.5+(s2-.5)+(s3-.5)*.9;float lit=clamp(.50+1.7*dot(slope,normalize(sd.xz+vec2(.001)))+1.6*(tear-at-.06),0.,1.);
c=mix(c,c*.45+vec3(.030,.105,.115)*dim,thin*.85);c=mix(c,mix(vec3(.17,.25,.30),vec3(.70,.72,.72),lit)*dim*mix(vec3(1.),vec3(1.10,.92,.92),dawn),lace*(.62+.34*lit));}
float ef=0.,ed=0.;for(int i=0;i<6;i++){vec4 E=esc[i];if(E.w<.01)continue;vec2 d=p0-E.xy;if(abs(d.x)>90.||d.y<-90.||d.y>420.)continue;float X=abs(d.x),Z=d.y,L=E.z,hw=5.6*(1.-pow(clamp(-Z/L,0.,1.),2.2));float nz=.35+1.1*texture2D(n,p0*vec2(.09,.03)+vec2(0.,-t*.13)).r;float sd1=exp(-max(X-hw,0.)*.55)*step(-L,Z)*step(Z,L);float af=smoothstep(L-4.,L+14.,Z)*smoothstep(8.+Z*.035,2.,X)*smoothstep(400.,60.,Z);float vv=smoothstep(3.4,0.,abs(X-(Z+L)*.21-1.))*step(-L,Z)*smoothstep(230.,-60.,Z);ed=max(ed,exp(-max(X-hw,0.)*.085)*smoothstep(L+16.,L-6.,abs(Z)));ef=max(ef,(sd1*.8+af*.6+vv*.65)*nz*E.w);}c*=1.-.5*ed;c=mix(c,vec3(.74,.76,.80)*dim*mix(vec3(1.),vec3(1.12,.86,.86),dawn),clamp(ef,0.,.85));
float g=max(dot(-V,normalize(vec3(sd.x,0.,sd.z))),0.);float gl=max(dot(normalize(r+vec3(0.,.1,0.)),sd),0.);c+=vec3(1.,.62,.3)*pow(gl,90.)*2.2*(1.-gloom);if(dawn>0.){vec2 pw=p0-vec2(0.,way);float tw=texture2D(n,pw*.37+t*vec2(.05,.03)).x+texture2D(n,pw*.23-t*vec2(.03,.06)).y;c+=dawn*(vec3(1.,.55,.26)*(pow(gl,22.)*.30+pow(gl,240.)*6.*smoothstep(.85,1.45,tw))+vec3(1.,.44,.32)*smoothstep(.52,.80,sn2(p0*.0075+vec2(t*.045,-t*.02))*.62+sn2(p0*.021-vec2(t*.03,way*.021))*.38)*(.05+.20*F)*smoothstep(700.,120.,D));}vec3 hz=skyColor(s,normalize(vec3(-V.x,.012,-V.z)),f,sd,t,murk);if(dawn>0.)c+=vec3(1.,.50,.27)*rays(-V,sd,t)*dawn*.42*smoothstep(30.,420.,D);c=mix(c,hz,max(1.-exp(-pow(D*near,1.35)),rim*smoothstep(560.,835.,D)));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const sg = new THREE.PlaneGeometry(2, 2, 136, 136).rotateX(-Math.PI / 2);
  {
    const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setXYZ(
        i,
        Math.sign(p.getX(i)) * Math.abs(p.getX(i)) ** 1.7 * 850,
        0,
        Math.sign(p.getZ(i)) * Math.abs(p.getZ(i)) ** 1.7 * 850,
      );
  }
  /* fine near the ship, coarse far out */ const sea = new THREE.Mesh(sg, seaMat);
  sea.position.y = SEA;
  sea.frustumCulled = false;
  group.add(sea);
  // ---- flight deck. The island stands on the starboard side, so the deck runs to port and forward. ----
  const deck = new THREE.Group();
  const tx = (n, srgb, r) => {
    const t = L.load(`${base}textures/ship/${n}.webp`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (r) t.repeat.set(...r);
    t.anisotropy = 16;
    return t;
  };
  const M = (c, o = {}) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.75,
        metalness: 0.1,
        envMap: env,
        envMapIntensity: 1.15,
        ...o,
      }),
    grey = M(0x5b6a73),
    dark = M(0x3a4449),
    navy = M(0x5a6972),
    wire = M(0x1b1d1e, { roughness: 0.5 }),
    add = (g, m, x, y, z, p = deck) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      p.add(o);
      return o;
    },
    box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const radar = radarAntenna(M(0x3d4a52, { roughness: 0.6 }));
  deck.add(radar.group);
  const XL = -28,
    XR = 4.62,
    ZF = -64,
    ZA = 70,
    W = XR - XL,
    Len = ZA - ZF,
    cx = (XL + XR) / 2,
    cz = (ZF + ZA) / 2,
    LANE = -13;
  const canvas = () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 4096;
      return [c, c.getContext('2d')];
    },
    px = (x) => ((x - XL) / W) * 1024,
    pz = (z) => ((z - ZF) / Len) * 4096,
    toTex = (c) => {
      const t = new THREE.CanvasTexture(c);
      t.anisotropy = 16;
      return t;
    };
  const [c1, d] = canvas(),
    [c2, g] = canvas();
  d.fillStyle = '#fff';
  d.fillRect(0, 0, 1024, 4096);
  for (let i = 0; i < 420; i++) {
    d.fillStyle = `rgba(20,18,16,${Math.random() * 0.1})`;
    d.fillRect(
      px(LANE) + (Math.random() - 0.5) * 360,
      Math.random() * 4096,
      4 + Math.random() * 7,
      90 + Math.random() * 500,
    );
  }
  for (let i = 0; i < 170; i++) {
    const r = 8 + Math.random() * 40,
      x = Math.random() * 1024,
      y = Math.random() * 4096,
      k = d.createRadialGradient(x, y, 0, x, y, r);
    k.addColorStop(0, 'rgba(15,12,10,.3)');
    k.addColorStop(1, 'rgba(15,12,10,0)');
    d.fillStyle = k;
    d.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = '#d9b64a';
  for (let z = ZF + 3; z < ZA; z += 7) g.fillRect(px(LANE) - 5, pz(z), 10, 118);
  for (const x of [XL + 1.4, 3.9]) g.fillRect(px(x) - 4, 0, 8, 4096);
  g.fillStyle = '#d8d8d0';
  g.fillRect(0, pz(ZF + 1.4), 1024, 12);
  g.save();
  g.translate(px(LANE), pz(-44));
  g.scale(1, 4096 / Len / (1024 / W));
  g.font = 'bold 330px Arial';
  g.textAlign = 'center';
  g.fillText('18', 0, 0);
  g.restore();
  g.strokeStyle = '#d8d8d0';
  g.lineWidth = 5;
  for (const z of [-24, 34]) g.strokeRect(px(LANE - 6), pz(z), px(LANE + 6) - px(LANE - 6), pz(z + 13) - pz(z));
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.5})`;
    g.fillRect(Math.random() * 1024, Math.random() * 4096, 2 + Math.random() * 16, 4 + Math.random() * 60);
  }
  const mk = toTex(c1),
    pt = toTex(c2);
  pt.colorSpace = THREE.SRGBColorSpace;
  const pl = M(0x93a9ba, {
    map: tx('planks_c', true, [W / 2.4, Len / 2.4]),
    normalMap: tx('planks_n', false, [W / 2.4, Len / 2.4]),
    roughness: 0.62,
    metalness: 0,
    envMapIntensity: 1.0,
  });
  pl.onBeforeCompile = (s) => {
    s.uniforms.mk = { value: mk };
    s.uniforms.pt = { value: pt };
    s.uniforms.wet = u.wet;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vK;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvK=uv;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vK;uniform sampler2D mk,pt;uniform float wet;float pool=0.;float wh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1.,0.)),f.x),mix(wh(i+vec2(0.,1.)),wh(i+vec2(1.,1.)),f.x),f.y);}',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.36,wet),.07,pool);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pool*.94));',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{vec2 q=vec2(${XL.toFixed(2)}+vK.x*${W.toFixed(2)},${ZA.toFixed(2)}-vK.y*${Len.toFixed(2)});if(q.x>-1.9&&q.x<2.9&&q.y>-4.95&&q.y<1.)discard;}\n` +
          '{vec4 k=texture2D(pt,vK);diffuseColor.rgb*=2.*texture2D(mk,vK).r;diffuseColor.rgb=mix(diffuseColor.rgb,k.rgb*.75,k.a*.85);if(wet>.01){pool=wet*smoothstep(.46,.68,wn(vK*vec2(17.,66.))*.62+wn(vK*vec2(70.,260.))*.38);diffuseColor.rgb*=1.-.3*wet-.25*pool;}}',
      );
  }; /* rain: dark wet planks with puddles that mirror the sky */
  const fd = new THREE.PlaneGeometry(W, Len);
  fd.rotateX(-Math.PI / 2);
  add(fd, pl, cx, DECKY, cz).castShadow = false;
  {
    const h = new THREE.Shape();
    h.moveTo(XL, ZF);
    h.lineTo(4.45, ZF);
    h.lineTo(4.45, ZA);
    h.lineTo(XL, ZA);
    h.closePath();
  }
  box(W - 0.3, 1.1, 60, dark, cx - 0.1, DECKY - 0.57, -34.2);
  box(W - 6.1, 1.1, 74, dark, cx - 2.95, DECKY - 0.57, 33); // ends beside the rooms: a wider one looks out of their ceiling
  box(W - 0.3, 1.1, 30, dark, cx - 0.1, DECKY - 0.57, 55);
  box(25.4, 9, 96, navy, -14.1, DECKY - 5.6, 8);
  hull(deck, add, box, { grey, dark, navy, M, Y0: SEA - 4.5 });
  for (let z = ZF + 4; z < ZA; z += 9.5) {
    box(0.22, 0.09, 0.9, grey, XL + 0.5, DECKY + 0.04, z);
    for (const s of [XL - 0.9]) {
      box(1.8, 0.12, 9.3, grey, s, DECKY - 1.1, z + 4.6);
      for (let k = 0; k < 6; k++) box(0.045, 1, 0.045, grey, s - 0.85, DECKY - 0.6, z + k * 1.55);
      box(0.04, 0.04, 9.4, grey, s - 0.85, DECKY - 0.12, z + 4.6);
      box(0.04, 0.04, 9.4, grey, s - 0.85, DECKY - 0.5, z + 4.6);
    }
  }
  for (let z = 14; z < 62; z += 7.5) box(W - 3.4, 0.03, 0.03, wire, cx - 0.9, DECKY + 0.06, z); // arresting wires
  const gun = (x, z, r, y = DECKY - 0.9) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = r;
    deck.add(g);
    add(new THREE.CylinderGeometry(1.7, 1.7, 1.25, 28, 1, true), M(0x4d5a63, { side: 2 }), 0, 0.5, 0, g);
    add(new THREE.CylinderGeometry(1.7, 1.4, 0.2, 28), grey, 0, -0.1, 0, g);
    add(new THREE.CylinderGeometry(0.28, 0.4, 1.1, 14), dark, 0, 0.5, 0, g);
    const c = new THREE.Group();
    c.position.y = 1.15;
    c.rotation.z = 0.55;
    g.add(c);
    for (const s of [-0.12, 0.12]) {
      const b = add(new THREE.CylinderGeometry(0.032, 0.05, 2.1, 10), dark, 1.25, 0, s, c);
      b.rotation.z = -Math.PI / 2;
      add(new THREE.CylinderGeometry(0.075, 0.04, 0.2, 10), dark, 2.35, 0, s, c).rotation.z = -Math.PI / 2;
    }
    box(0.7, 0.34, 0.46, grey, 0, 0, 0, c);
    box(0.05, 0.9, 1.1, grey, 0.55, 0.05, 0, c);
  };
  for (const z of [-50, -41, -30, -19, 6]) gun(XL - 1.9, z, Math.PI);
  for (const z of [-52, -44, -35]) gun(XR + 1.6, z, 0);
  gun(2.2, -20.5, Math.PI / 2 + 0.25, DECKY + 0.15);
  gun(-1.9, -20.5, Math.PI / 2 - 0.1, DECKY + 0.15);
  box(8.4, 0.12, 4.4, dark, 0.1, DECKY + 0.05, -20.5);
  const blob = (x, z, r = 5.4, a = 0.62) => {
    d.save();
    d.translate(px(x), pz(z));
    d.scale(((1024 / W) * r) / 150, ((4096 / Len) * r) / 150);
    const k = d.createRadialGradient(0, 0, 0, 0, 0, 150);
    k.addColorStop(0, `rgba(0,0,0,${a})`);
    k.addColorStop(0.5, `rgba(0,0,0,${a / 2})`);
    k.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = k;
    d.fillRect(-150, -150, 300, 300);
    d.restore();
    mk.needsUpdate = true;
  };
  const sun = new THREE.DirectionalLight(SUNCOL, 5.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 130 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  const hemi = new THREE.HemisphereLight(0xb9cbd8, 0x37434a, 0.55);
  const fwd = new THREE.Vector3(),
    tgt = new THREE.Vector3(),
    right = new THREE.Vector3(),
    up = new THREE.Vector3();
  let last = new THREE.Vector3(1e9, 0, 0),
    big = null,
    flying = false,
    other = false,
    was = 0;
  // Weather over the ship. dawn: pink morning light, bank: the wall of fog to the north, murk: fog all round, near: how soon the sea fades out, knots: speed of the ship, swell: how much she moves.
  const mood = { dawn: 1, bank: 0, murk: 0, near: 0.0013, speed: 9, swell: 1, gloom: 0, rain: 0 },
    bright = { sun: 5.2, hemi: 0.55 },
    SUNG = new THREE.Color(0.66, 0.76, 0.86),
    HEMIG = new THREE.Color(0x8fa1ad),
    DAYG = new THREE.Color(0.92, 1.12, 1.26),
    DC = new THREE.Color(1, 0.6, 0.35),
    HC = new THREE.Color(0xd6b2c4),
    HD = new THREE.Color(0xb9cbd8),
    DAYL = new THREE.Color(1.25, 1.45, 1.6),
    DAWNL = new THREE.Color(1.62, 1.34, 1.36);
  const wear = () => {
    u.dawn.value = mood.dawn;
    u.bankK.value = mood.bank;
    u.murk.value = mood.murk;
    u.near.value = mood.near;
    const m = 1 - 0.72 * Math.max(0, mood.murk);
    sun.color.copy(SUNCOL).lerp(DC, mood.dawn);
    sun.color.lerp(SUNG, mood.gloom);
    bright.sun = (5.2 + 0.7 * mood.dawn) * m;
    hemi.color.copy(HD).lerp(HC, mood.dawn).lerp(HEMIG, mood.gloom);
    bright.hemi = 0.55 + 0.12 * mood.dawn;
    light.day.value
      .copy(DAYL)
      .lerp(DAWNL, mood.dawn)
      .multiplyScalar(0.55 + 0.45 * m)
      .lerp(DAYG, mood.gloom)
      .multiplyScalar(1 - 0.68 * mood.gloom + 1.5 * u.flash.value);
    dim();
  };
  // The storm takes the sun away; a lightning lights everything up for a moment.
  const dim = () => {
    const k = u.gloom.value,
      f = u.flash.value,
      shade = renderer.shadowMap.enabled;
    // on Low nothing casts a shadow: there the last of the sun, and every lightning, would glare on the wet planks right through the tower
    sun.intensity = bright.sun * Math.max(0, 1 - (shade ? 0.94 : 1.12) * k) + (shade ? 1.4 * f : 0);
    hemi.intensity =
      bright.hemi * (1 + 2.1 * k) + (shade ? 1.1 : 2) * f; /* no sun, but the whole sky gives a soft light */
  };
  return {
    group,
    env,
    deck,
    radar,
    sun,
    hemi,
    fog,
    u,
    sky,
    sea,
    seaMat,
    blob,
    LANE,
    mood,
    dim,
    tilt: 0,
    skyU: SKYU,
    // Another time of day. Without arguments: back to sunrise.
    sunTo(dir = HOME, { col = SUNCOL, power = 5.2, sky = 0xb9cbd8, ground = 0x37434a, amb = 0.55 } = {}) {
      other = arguments.length > 0;
      SUN.copy(dir).normalize();
      u.sun.value.copy(SUN);
      sun.color.copy(col);
      bright.sun = power;
      hemi.color.set(sky);
      hemi.groundColor.set(ground);
      bright.hemi = amb;
      dim();
    },
    clearEnv(fresh) {
      if (fresh) {
        clearEnv?.dispose();
        clearEnv = null;
      }
      if (!clearEnv) {
        const k = u.murk.value,
          c = u.clr.value;
        u.murk.value = -1;
        u.clr.value = 1;
        clearEnv = makeEnv(0x1f6f86);
        u.murk.value = k;
        u.clr.value = c;
      }
      return clearEnv;
    },
    // Keep the shadow map around the player, moved in whole texels so edges do not crawl.
    follow(cam, force) {
      cam.getWorldDirection(fwd);
      fwd.y = 0;
      tgt.copy(cam.position).addScaledVector(fwd.normalize(), 8);
      right.set(-SUN.z, 0, SUN.x).normalize();
      up.crossVectors(SUN, right).normalize();
      const tx = 34 / 2048,
        a = Math.round(tgt.dot(right) / tx) * tx,
        b = Math.round(tgt.dot(up) / tx) * tx,
        c = Math.round(tgt.dot(SUN));
      tgt.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN, c);
      sun.target.position.copy(tgt);
      sun.position.copy(tgt).addScaledVector(SUN, 62);
      sun.target.updateMatrixWorld();
      sun.shadow.needsUpdate = true;
      last.copy(tgt);
    },
    // Flying: a much larger sea that travels with the camera, and a small sharp shadow box round the plane.
    fly(on) {
      if (on && !big) {
        const g = new THREE.PlaneGeometry(2, 2, 120, 120).rotateX(-Math.PI / 2),
          p = g.attributes.position;
        for (let i = 0; i < p.count; i++)
          for (const k of ['X', 'Z']) {
            const a = p[`get${k}`](i);
            p[`set${k}`](i, Math.sign(a) * Math.abs(a) ** 2.6 * 14000);
          }
        big = new THREE.Mesh(g, seaMat);
        big.position.y = SEA;
        big.frustumCulled = false;
        group.add(big);
      }
      if (big) big.visible = on;
      sea.visible = !on;
      flying = on;
      if (on) {
        u.rim.value = 0;
        u.dawn.value = 0;
        u.bankK.value = 1;
        group.rotation.set(0, 0, 0);
        group.position.y = 0;
        for (const e of u.esc.value) e.w = 0;
      }
      if (!on) {
        seaMat.uniforms.off.value.set(0, 0);
        u.rim.value = 1;
        group.position.y = 0;
        Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17 });
        sun.shadow.camera.updateProjectionMatrix();
      }
    },
    shadowAt(p, half) {
      const c = sun.shadow.camera;
      if (c.right !== half) {
        Object.assign(c, { left: -half, right: half, top: half, bottom: -half });
        c.updateProjectionMatrix();
      }
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(SUN, 62);
      sun.target.updateMatrixWorld();
      sun.shadow.needsUpdate = true;
    },
    travel(c) {
      if (!flying) return;
      const s = 4;
      big.position.x = Math.round(c.x / s) * s;
      big.position.z = Math.round(c.z / s) * s;
      seaMat.uniforms.off.value.set(big.position.x, big.position.z);
    },
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - was));
      was = t;
      u.time.value = t;
      if (flying) {
        group.rotation.x = 0;
        group.position.y = 0;
        return;
      }
      if (!other) wear();
      u.way.value += dt * mood.speed;
      const s = mood.swell;
      /* the whole sea moves, not the ship, so that nobody inside slides about */ group.rotation.set(
        s * (0.0062 * Math.sin(t * 0.52) + 0.0028 * Math.sin(t * 0.83 + 1)),
        0,
        -this.tilt + s * (0.0105 * Math.sin(t * 0.39 + 2) + 0.004 * Math.sin(t * 0.71)),
      );
      group.position.y = s * 0.3 * Math.sin(t * 0.47 + 1);
    },
  };
}
