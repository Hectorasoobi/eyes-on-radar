// Leather flying gloves over the player's bare hands: a second skin worked out in the shader, two millimetres thick, up to the wrist.
import * as THREE from 'three';
import { noise } from './fx.js';
const v = new THREE.Vector3();
// frame[s]: turns the hand bone's x, y, z into fingers, palm, side. u.uGlove: 0 bare hands, 1 gloves on.
export function glove(mesh, frame, u) {
  const sk = mesh.skeleton,
    g = mesh.geometry,
    P = g.attributes.position,
    I = g.attributes.skinIndex,
    W = g.attributes.skinWeight;
  if (!sk || !I) return false;
  const names = sk.bones.map((b) => b.name.replace('Bip01_', '')),
    side = names.map((n) => (/^L_(Forearm|Hand|Finger)/.test(n) ? 1 : /^R_(Forearm|Hand|Finger)/.test(n) ? 2 : 0));
  if (!side.some(Boolean)) return false;
  const K = {};
  let unit = 1;
  for (const [s, k] of [
    ['L', 1],
    ['R', 2],
  ]) {
    const i = names.indexOf(s + '_Hand');
    sk.bones[i].updateWorldMatrix(true, false);
    const M = sk.boneInverses[i].clone().multiply(mesh.bindMatrix),
      sc = sk.bones[i].getWorldScale(new THREE.Vector3()).x;
    unit = 1 / (new THREE.Vector3().setFromMatrixColumn(M, 0).length() * sc);
    K[k] = { M, sc, inv: frame[s].clone().invert(), flip: s === 'L' ? 1 : -1 };
  }
  const out = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) {
    let a = 0,
      b = 0;
    for (let j = 0; j < 4; j++) {
      const w = W.getComponent(i, j),
        s = side[I.getComponent(i, j)];
      if (s === 1) a += w;
      else if (s === 2) b += w;
    }
    const k = a > b ? 1 : 2,
      w = Math.max(a, b);
    if (w < 0.3) continue;
    const H = K[k];
    v.fromBufferAttribute(P, i).applyMatrix4(H.M).multiplyScalar(H.sc).applyQuaternion(H.inv);
    out.set([v.x, v.y, v.z * H.flip, w], i * 4);
  }
  g.setAttribute('aG', new THREE.BufferAttribute(out, 4));
  const m = mesh.material,
    first = m.onBeforeCompile,
    key = m.customProgramCacheKey;
  u.uGlove ??= { value: 0 };
  const tN = { value: noise() };
  m.onBeforeCompile = (s) => {
    first(s);
    Object.assign(s.uniforms, { uGlove: u.uGlove, tN });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aG;varying vec4 vG;uniform float uGlove;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvG=aG;transformed+=normalize(objectNormal)*${(0.0021 * unit).toFixed(6)}*uGlove*step(.5,aG.w)*smoothstep(-.021,-.016,aG.x);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vG;uniform float uGlove;uniform sampler2D tN;float gK,gH;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
gK=uGlove*step(.5,vG.w)*smoothstep(-.0186,-.0178,vG.x);gH=0.;if(gK>0.){vec3 p=vG.xyz;vec2 k=p.xz+p.y*vec2(.55,.35);float a=texture2D(tN,k*4.+.3).r,b=texture2D(tN,k*19.).r,c=texture2D(tN,k*61.).g;
vec3 L=vec3(.17,.083,.038)*(.5+.6*a+.35*b)*(.86+.28*c);float bk=smoothstep(.004,-.006,p.y);
/* rubbed pale over the knuckles */ L=mix(L,vec3(.3,.18,.1),exp(-pow((p.x-.092)/.017,2.))*bk*smoothstep(.42,.75,b)*.55);
/* three raised seams on the back of the hand */ float z=min(abs(p.z),min(abs(p.z-.017),abs(p.z+.017))),run=bk*smoothstep(.026,.034,p.x)*smoothstep(.083,.075,p.x);L*=1.-.6*smoothstep(.0013,.0003,z)*run;
/* hem with stitches */ L*=1.-.45*smoothstep(.0009,.0002,abs(p.x+.0072));float st=smoothstep(.0011,.0005,abs(p.x+.0118))*step(.38,fract(atan(p.y,p.z)*8.));L=mix(L,vec3(.4,.31,.19),st*.85);
gH=.0007*b+.0002*c+.0006*smoothstep(.0042,.0006,z)*run+.0006*st+.0008*smoothstep(-.0065,-.0082,p.x);diffuseColor.rgb=mix(diffuseColor.rgb,L,gK);}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.56,gK);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nif(gK>0.){vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(gH)*r1+dFdy(gH)*r2));}',
      );
  };
  m.customProgramCacheKey = () => key.call(m) + 'glove';
  m.needsUpdate = true;
  return true;
}
