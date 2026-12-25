// Shapes a face from a short list of numbers, so one model can look like different people.
// 0 means "leave it as it is". The values live in src/story/faces.json; face.html is the editor (npm run dev, then /face.html).
import * as THREE from 'three';
import { wolfCut } from './hair.js';
const { smoothstep: ss, clamp, lerp } = THREE.MathUtils,
  bell = (d2, r) => Math.exp(-d2 / (r * r));

export const KEYS =
  'headW faceL jawW jawS full bone under ears chinL chinF chinW noseL noseF noseW noseB noseT eyeS eyeD eyeT iris hood browY browF browD mouthW mouthY lips smile tone warm age grey stubble beard moust goatee beardR beardG beardB hair hairL dye glasses glassY glassW glassH glassT glassC capY'.split(
    ' ',
  );
const START = { beardR: 52, beardG: 42, beardB: 36 };

// Landmarks: the face bones of the model in its rest pose.
function landmarks(root) {
  const at = {};
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (/^Bip01_/.test(o.name)) at[o.name.slice(6)] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  });
  return {
    eye: at.LEye,
    brow: at.MMiddleEyebrow,
    nose: at.MNose,
    up: at.MUpperLip,
    low: at.MBottomLip,
    corner: at.LMouthCorner,
    jaw: at.LMasseter,
    cheek: at.LCheek,
    neck: at.Neck,
    head: at.Head,
    mouth: at.LMouthCorner.y,
  };
}

// Where a point of the face moves to. v: position in metres, out: the shift.
function shift(v, f, k, out) {
  const { x, y, z } = v,
    a = Math.abs(x),
    s = Math.sign(x) || 1,
    near = (px, py, pz, r) => bell((a - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2, r),
    mid = (py, pz, r) => bell(x * x + (y - py) ** 2 + (z - pz) ** 2, r);
  let dx = 0,
    dy = 0,
    dz = 0;
  const neck = ss(y, k.neck.y + 0.012, k.neck.y + 0.045),
    front = ss(z, 0.03, 0.085),
    cap = 1 - ss(y, k.brow.y + 0.012, k.brow.y + 0.03),
    M = k.mouth,
    chinY = M - 0.036,
    chinZ = k.up.z - 0.018;
  dx += x * 0.1 * f.headW * neck;
  dy -= 0.015 * f.faceL * (1 - ss(y, M - 0.012, k.nose.y)) * front * neck;
  dy += 0.01 * f.capY * ss(y, k.brow.y + 0.005, k.brow.y + 0.02); // a cap pushed up from the brows
  dx += x * 0.17 * f.jawW * bell((y - (M - 0.008)) ** 2, 0.036) * ss(z, -0.01, 0.05) * neck;
  {
    const g = near(k.jaw.x, M - 0.012, 0.066, 0.028) * f.jawS;
    dx += s * 0.011 * g;
    dy -= 0.005 * g;
  }
  {
    const g = near(0.046, k.cheek.y - 0.02, 0.094, 0.029) * f.full;
    dx += s * 0.008 * g;
    dz += 0.006 * g;
    dy -= 0.002 * g;
  }
  {
    const g = near(0.056, k.cheek.y + 0.01, 0.094, 0.021) * f.bone;
    dx += s * 0.007 * g;
    dz += 0.004 * g;
  }
  {
    const g = mid(chinY - 0.014, 0.072, 0.034) * f.under;
    dy -= 0.013 * g;
    dz += 0.006 * g;
  }
  {
    const g = near(0.082, k.eye.y - 0.018, 0.005, 0.03) * f.ears;
    dx += s * 0.014 * g;
    dy += 0.004 * g * Math.sign(y - k.eye.y + 0.018);
  }
  {
    const g = mid(chinY, chinZ, 0.03);
    dy -= 0.013 * f.chinL * g;
    dz += 0.011 * f.chinF * g;
    dx += x * 0.45 * f.chinW * bell((y - chinY) ** 2 + (z - chinZ) ** 2, 0.03);
  }
  {
    const n = k.nose,
      g = mid(n.y, n.z, 0.021),
      b = bell(x * x, 0.012);
    dy -= 0.011 * f.noseL * g;
    dz += 0.012 * f.noseF * g;
    dy += 0.007 * f.noseT * mid(n.y, n.z + 0.004, 0.015);
    dx +=
      x *
      0.55 *
      f.noseW *
      bell((y - n.y + 0.004) ** 2, 0.014) *
      ss(z, n.z - 0.034, n.z - 0.016) *
      (1 - ss(a, 0.022, 0.034));
    dz += 0.007 * f.noseB * b * bell((y - (n.y + k.eye.y) / 2 - 0.004) ** 2, 0.013) * front;
  }
  {
    const e = k.eye,
      r = Math.hypot(a - e.x, y - e.y),
      w = (1 - ss(r, 0.017, 0.031)) * ss(z, 0.06, 0.082) * cap;
    dx += s * (a - e.x) * 0.2 * f.eyeS * w;
    dy += (y - e.y) * 0.24 * f.eyeS * w;
    dx += s * 0.0045 * f.eyeD * w;
    dy += (a - e.x) * 0.22 * f.eyeT * w;
  }
  {
    const g = bell((y - k.brow.y) ** 2, 0.012) * ss(z, 0.075, 0.105) * cap;
    dy += 0.007 * f.browY * g * ss(y, k.eye.y + 0.0035, k.eye.y + 0.0085);
    dz += 0.006 * f.browF * g;
  }
  {
    const e = k.eye,
      r = 1 - ss(Math.abs(a - e.x - 0.001), 0.009, 0.019),
      t = y - e.y;
    if (z > e.z + 0.0125) dy -= 0.0026 * f.hood * r * bell((t - 0.0035) ** 2, 0.0026);
    {
      const g = r * bell((t - 0.0072) ** 2, 0.0034) * ss(z, 0.1, 0.108);
      dy -= 0.0034 * f.hood * g;
      dz += 0.0012 * f.hood * g;
    }
  }
  {
    const g = bell((y - M) ** 2, 0.015) * ss(z, 0.09, 0.115) * (1 - ss(a, 0.04, 0.058));
    dx += x * 0.3 * f.mouthW * g;
    dy += 0.007 * f.mouthY * bell((y - M) ** 2, 0.02) * ss(z, 0.09, 0.115);
    dy += (y - M) * 0.75 * f.lips * bell((y - M) ** 2, 0.0105) * (1 - ss(a, 0.022, 0.034)) * front;
    dz += 0.0025 * f.lips * bell((y - M) ** 2, 0.009) * bell(x * x, 0.024) * front;
  }
  if (f.smile) {
    const g = near(k.corner.x, M, k.corner.z, 0.0125) * f.smile,
      c = near(0.043, k.cheek.y - 0.004, 0.115, 0.017) * f.smile;
    dy += 0.0042 * g + 0.0016 * c;
    dx += s * 0.0022 * g;
    dz += 0.0014 * c - 0.0008 * g;
    dy -= 0.0009 * f.smile * mid(M, k.low.z, 0.011);
  } /* a quiet smile that stays */
  return out.set(dx, dy, dz);
}

// How much beard grows at a point (0..1): whole jaw, moustache and chin parts are separate.
function hairAt(x, y, z, k, f) {
  const a = Math.abs(x),
    M = k.mouth,
    n = k.nose,
    lip = 1 - ss(Math.hypot(a / 0.031, (y - M) / 0.0125), 0.86, 1.12),
    edge = M - lerp(0.052, 0.012, 1 - ss(z, 0.03, 0.1)),
    low = ss(y, edge - 0.012, edge + 0.007);
  const top = lerp(M + 0.004, k.eye.y - 0.022, ss(a, 0.036, 0.071)),
    jaw = (1 - ss(y, top - 0.013, top + 0.01)) * low * ss(z, 0.014, 0.036) * ss(a, 0.02, 0.034),
    chin = (1 - ss(y, M - 0.016, M - 0.008)) * (1 - ss(a, 0.02, 0.032)) * low * ss(z, 0.06, 0.08),
    side =
      bell((a - 0.031) ** 2, 0.0085) * (1 - ss(y, M + 0.01, M + 0.022)) * ss(y, M - 0.03, M - 0.012) * ss(z, 0.08, 0.1);
  const arch = n.y - 0.0125 - Math.max(0, a - 0.008) * 0.42,
    mou =
      ss(y, M + 0.0045 - Math.max(0, a - 0.018) * 0.55, M + 0.0105 - Math.max(0, a - 0.018) * 0.55) *
      (1 - ss(y, arch - 0.006, arch + 0.003)) *
      (1 - ss(a, 0.026, 0.04)) *
      (0.72 + 0.28 * ss(a, 0, 0.005)) *
      ss(z, 0.1, 0.115);
  return { jaw: jaw * (1 - lip), chin: Math.max(chin, side) * (1 - lip), mou: mou * (1 - lip) };
}

// Skin tone, beard shadow, grey hair and lines are painted into a copy of the skin picture by the graphics card:
// the head is drawn flat, spread out like its texture, and every pixel knows which point of the face it covers.
const brush = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  side: 2,
  blending: THREE.NoBlending,
  uniforms: Object.fromEntries(
    [
      'src',
      'size',
      'cheek',
      'E',
      'R',
      'N',
      'M',
      'T',
      'H',
      'D',
      'cap',
      'INK',
      'off',
      'copy',
      'dye',
      'iris',
      'S',
      'HC',
    ].map((n) => [n, { value: null }]),
  ),
  vertexShader: 'uniform vec2 off;varying vec3 P;void main(){P=position;gl_Position=vec4(uv*2.-1.+off,0.,1.);}',
  fragmentShader: `uniform sampler2D src;uniform vec2 size,cheek;uniform vec3 E,R,N,INK;uniform vec4 T,H;uniform float M,D,cap,copy,dye,iris;uniform vec3 S,HC;varying vec3 P;
float bell(float d,float r){return exp(-d*d/(r*r));}
float rnd(vec2 p){return fract(sin(p.x*127.1+p.y*311.7)*43758.5453);}
float luma(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 toS(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
vec3 toL(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
// the same rules as hairAt()
vec3 hair(float a,float y,float z){
  float lip=1.-smoothstep(.86,1.12,length(vec2(a/.031,(y-M)/.0125))),edge=M-mix(.052,.012,1.-smoothstep(.03,.1,z)),low=smoothstep(edge-.012,edge+.007,y),top=mix(M+.004,E.y-.022,smoothstep(.036,.071,a));
  float jaw=(1.-smoothstep(top-.013,top+.01,y))*low*smoothstep(.014,.036,z)*smoothstep(.02,.034,a),chin=(1.-smoothstep(M-.016,M-.008,y))*(1.-smoothstep(.02,.032,a))*low*smoothstep(.06,.08,z),side=bell(a-.031,.0085)*(1.-smoothstep(M+.01,M+.022,y))*smoothstep(M-.03,M-.012,y)*smoothstep(.08,.1,z);
  float arch=N.y-.0125-max(0.,a-.008)*.42,sl=max(0.,a-.018)*.55,mou=smoothstep(M+.0045-sl,M+.0105-sl,y)*(1.-smoothstep(arch-.006,arch+.003,y))*(1.-smoothstep(.026,.04,a))*(.72+.28*smoothstep(0.,.005,a))*smoothstep(.1,.115,z);
  return vec3(jaw,max(chin,side),mou)*(1.-lip); }
// the hairline of hair.js: 1 = under long hair
float scalp(){float r=length(vec3(P.x,P.yz-S.xy)),t=acos(clamp((P.y-S.x)/r,-1.,1.)),a=abs(atan(P.x,P.z-S.y)),l=a<1.2?mix(1.17,1.22,smoothstep(.3,.75,a))+.33*smoothstep(.8,1.2,a):a<1.75?mix(1.55,1.62,smoothstep(1.2,1.75,a)):mix(1.62,2.2,smoothstep(1.75,2.05,a))+.22*smoothstep(2.05,2.6,a);return(1.-smoothstep(l-.09,l+.02,t+.09*rnd(vec2(floor(gl_FragCoord.x*.5),floor(gl_FragCoord.y/13.)))-.03))*(1.-smoothstep(.081,.085,abs(P.x)));}
void main(){
  vec4 c=textureLod(src,gl_FragCoord.xy/size,0.);float a=abs(P.x),y=P.y,z=P.z;if(copy>.5||y>R.y+(cap>.5?.03:.2)){gl_FragColor=c;return;}
  // the colour of the eyes (both show the same small picture): grey to brown (1), to dark brown (2)
  if(iris>0.){float d=distance(gl_FragCoord.xy/size,vec2(.264,.932));vec3 e=toS(c.rgb);if(d<.03){float l=luma(e);gl_FragColor=vec4(toL(mix(e,vec3(1.02,.62,.36)*(l*(.8-.42*max(0.,iris-1.))+.03),min(iris,1.)*(1.-smoothstep(.0155,.019,d))*(1.-smoothstep(.62,.8,l)))),c.a);return;}}
  vec3 s=toS(c.rgb);vec2 px=floor(gl_FragCoord.xy);float L=luma(s),skin=luma(toS(textureLod(src,cheek,4.).rgb)),eye=1.-smoothstep(.8,1.15,length(vec2((a-E.x)/.0175,(y-E.y)/.0085))),w=0.;eye*=smoothstep(.05,.065,z);w=T.y*.09*(1.-eye);
  s*=mix(1.+.32*T.x,1.,eye)*vec3(1.+w,1.,1.-w);
  if(S.z>0.){vec3 sk=toS(textureLod(src,cheek,4.).rgb);s=mix(s,sk*(.8+.1*rnd(px)),smoothstep(skin*.86,skin*.66,L)*smoothstep(.01,.018,z)*(1.-smoothstep(.055,.068,z))*smoothstep(E.y-.062,E.y-.05,y)*(1.-smoothstep(E.y+.002,E.y+.016,y))*smoothstep(.058,.064,a)*(1.-smoothstep(.083,.087,a)));}
  if(S.z>0.)s=mix(s,HC*(.55+.6*rnd(vec2(px.x,floor(px.y/6.)))),scalp()*S.z);
  // hair dyed black, brows too
  if(dye>0.&&eye<.05){float hr=(1.-smoothstep(skin*.5,skin*.72,L))*max(smoothstep(R.y+.02,R.y+.035,y),max(1.-smoothstep(.03,.055,z),bell(y-R.y,.009)*smoothstep(.075,.09,z)*step(a,.058)));s=mix(s,vec3(L)*vec3(.5,.47,.47),hr*dye);}
  // eyebrows: darker and a little wider
  if(D>0.){float q=(a-.028)/.03;s=mix(s,INK*.75,min(.9,bell(y-R.y-.001+q*q*.004,.0048)*smoothstep(.008,.014,a)*(1.-smoothstep(.046,.054,a))*smoothstep(.08,.1,z)*min(D,1.)*(D>1.?.35:1.)*(.55+.6*rnd(vec2(floor(px.x*.5+px.y*.6),floor(px.y*.35))))));
    // D above 1: thick straight brows, hair by hair
    if(D>1.){float w=mix(.0036,.0019,smoothstep(.03,.057,a)),m=(y-R.y-.0012-.0026*smoothstep(.01,.034,a)+.0046*smoothstep(.038,.06,a))/w;s=mix(s,INK*1.3,min(1.,D-1.)*smoothstep(1.25,.45,abs(m)+.75*(rnd(vec2(floor(px.x*.6+px.y*.45*sign(P.x)),floor(px.y*.22)))-.5))*smoothstep(.009,.018,a)*(1.-smoothstep(.05,.06,a))*smoothstep(.075,.095,z)*.8);}}
  // grey: dark hair at the temples and the back of the head, and the brows
  if(T.w>0.&&L<skin*.62&&eye<.05&&((z<.07&&(cap<.5||y<R.y+.018))||(abs(y-R.y)<.01&&z<R.z+.004&&a>.006&&a<.057)))s=mix(s,(.376+L*.9)*vec3(1.,.985,.96),T.w*(.45+.55*rnd(vec2(px.x,floor(px.y/5.)))));
  // folds beside the nose, under the eyes, at the outer corners of the eyes
  if(T.z>0.){float fold=bell(a-mix(.019,.037,clamp((N.y-y)/(N.y-M+.004),0.,1.15)),.0034)*smoothstep(M-.01,M+.004,y)*(1.-smoothstep(N.y-.002,N.y+.006,y))*smoothstep(.08,.1,z),bag=bell(length(vec2((a-E.x)/1.45,y-E.y+.002))-.0128,.0028)*step(y,E.y-.004)*smoothstep(.07,.09,z),crow=smoothstep(.05,.055,a)*(1.-smoothstep(.062,.07,a))*bell(y-E.y,.011)*pow(.5+.5*sin((y-E.y)*1500.+(a-.05)*260.*sign(y-E.y)),3.);
    float m=1.-min(.4,T.z*(fold*.27+bag*.2+crow*.2));s*=vec3(m,m*(.85+.15*m),m*(.85+.15*m));}
  if(H.x+H.y+H.z>0.){vec3 h=hair(a,y,z);float J=max(h.x*(1.-max(H.w,0.)),h.y),cl=1.+min(H.w,0.);/* H.w below 0: chin and lip stay clean */float m=max(max(max(h.x*(1.-max(H.w,0.)),h.y*cl),h.z*cl)*H.x*.62*(.35+.9*rnd(px)),smoothstep(.02,.25,max(H.y*J,H.z*h.z))*.86);s=mix(s,INK,min(.93,m));}
  gl_FragColor=vec4(toL(clamp(s,0.,1.)),c.a); }`,
});
const table = new THREE.Scene(),
  eyeOver = new THREE.Camera(),
  sheet = new THREE.PlaneGeometry(2, 2),
  R2 = Math.SQRT1_2 * 2.5,
  SPREAD = [
    [2.5, 0],
    [-2.5, 0],
    [0, 2.5],
    [0, -2.5],
    [R2, R2],
    [-R2, R2],
    [R2, -R2],
    [-R2, -R2],
    [0, 0],
  ]; // first a little too large, so no old colour shows at the seams
const coats = [null, ...SPREAD].map((o, i) => {
  const m = new THREE.Mesh(sheet, brush),
    u = brush.uniforms;
  m.frustumCulled = false;
  m.renderOrder = i;
  m.onBeforeRender = () => {
    u.copy.value = o ? 0 : 1;
    u.off.value.set(o ? (o[0] * 2) / u.size.value.x : 0, o ? (o[1] * 2) / u.size.value.y : 0);
    brush.uniformsNeedUpdate = true;
  };
  table.add(m);
  return m;
});
function paint(renderer, mesh, rest, k, f) {
  const src = mesh.material.map,
    W = src.image.width,
    H = src.image.height,
    uv = mesh.geometry.attributes.uv,
    u = brush.uniforms,
    rt = new THREE.WebGLRenderTarget(W, H, {
      depthBuffer: false,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: src.anisotropy,
      wrapS: src.wrapS,
      wrapT: src.wrapT,
    });
  let near = 9,
    c = 0;
  for (let i = 0; i < rest.length / 3; i++) {
    const d =
      Math.abs(Math.abs(rest[i * 3]) - 0.045) +
      Math.abs(rest[i * 3 + 1] - k.cheek.y) +
      (rest[i * 3 + 2] > 0.06 ? 0 : 1);
    if (d < near) {
      near = d;
      c = i;
    }
  } // the cheek tells skin from hair
  const flat = new THREE.BufferGeometry();
  flat.setIndex(mesh.geometry.index);
  flat.setAttribute('uv', uv);
  flat.setAttribute('position', new THREE.BufferAttribute(rest, 3));
  for (const m of coats.slice(1)) m.geometry = flat;
  for (const [n, v] of Object.entries({
    src,
    size: new THREE.Vector2(W, H),
    cheek: new THREE.Vector2(uv.getX(c), uv.getY(c)),
    E: k.eye,
    R: k.brow,
    N: k.nose,
    M: k.mouth,
    T: new THREE.Vector4(f.tone, f.warm, f.age, f.grey),
    H: new THREE.Vector4(f.stubble, f.beard, f.moust, f.goatee),
    D: f.browD,
    cap: k.cap ? 1 : 0,
    INK: new THREE.Vector3(f.beardR, f.beardG, f.beardB).divideScalar(255),
    off: new THREE.Vector2(),
    copy: 0,
    dye: f.dye,
    iris: f.iris,
    S: new THREE.Vector3(k.eye.y + 0.032, k.eye.z - 0.085, f.hair === 1 ? 1 : 0),
    HC: new THREE.Vector3(f.hairR ?? 46, f.hairG ?? 38, f.hairB ?? 34).multiplyScalar(0.62 / 255),
  }))
    u[n].value = v;
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(table, eyeOver);
  renderer.setRenderTarget(was);
  flat.dispose();
  mesh.material.map = rt.texture;
  return rt;
}

// A short beard as thin layers of skin with more and more holes, the usual way to draw fur.
function beardShells(mesh, rest, bind, normal, index, k, f, Qi) {
  const LAYERS = 9,
    P = [],
    N = [],
    U = [],
    C = [],
    I = [],
    SI = [],
    SW = [],
    { normal: gn, skinIndex: gi, skinWeight: gw } = mesh.geometry.attributes,
    v = new THREE.Vector3(),
    n = rest.length / 3,
    w = new Float32Array(n),
    used = [];
  for (let i = 0; i < n; i++) {
    const h = hairAt(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2], k, f);
    w[i] = Math.max(f.beard * Math.max(h.jaw * (1 - f.goatee), h.chin), f.moust * 0.7 * h.mou);
  }
  for (let t = 0; t < index.length; t += 3)
    if (Math.max(w[index[t]], w[index[t + 1]], w[index[t + 2]]) >= 0.03)
      used.push(index[t], index[t + 1], index[t + 2]);
  for (let l = 1; l <= LAYERS; l++) {
    const map = new Map();
    for (const i of used) {
      if (!map.has(i)) {
        map.set(i, P.length / 3);
        const len = w[i] * 0.014 * (l / LAYERS),
          j = i * 3;
        v.set(
          bind[j] + normal[j] * len,
          bind[j + 1] + normal[j + 1] * len - len * 0.35,
          bind[j + 2] + normal[j + 2] * len,
        ).applyMatrix4(Qi);
        P.push(v.x, v.y, v.z);
        N.push(gn.getX(i), gn.getY(i), gn.getZ(i));
        U.push(bind[j] * 90 + bind[j + 2] * 40 * Math.sign(bind[j]), bind[j + 1] * 60);
        C.push(l / LAYERS, Math.min(1, w[i] * 1.9), 0);
        for (let c = 0; c < 4; c++) {
          SI.push(gi.getComponent(i, c));
          SW.push(gw.getComponent(i, c));
        }
      }
      I.push(map.get(i));
    }
  }
  if (!I.length) return null;
  const G = new THREE.BufferGeometry();
  for (const [n, a, s] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['uv', U, 2],
    ['layer', C, 3],
    ['skinWeight', SW, 4],
  ])
    G.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  G.setIndex(I);
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(f.beardR / 255, f.beardG / 255, f.beardB / 255, THREE.SRGBColorSpace),
    roughness: 0.85,
    side: 2,
  });
  m.name = 'beard';
  m.userData.shell = true;
  const o = new THREE.SkinnedMesh(G, m);
  o.bind(mesh.skeleton, mesh.bindMatrix);
  o.name = 'beard';
  o.frustumCulled = false;
  return o;
}
// Goes into the crew shader: throws away the pixels between the hairs.
export const SHELL = {
  vs: (s) =>
    s
      .replace('#include <common>', '#include <common>\nattribute vec3 layer;varying vec3 vLay;varying vec2 vHair;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay=layer;vHair=uv;'),
  fs: (s) =>
    s
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vLay;varying vec2 vHair;float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n{vec2 c=vHair*vec2(30.,13.);c.x+=sin(vHair.y*7.+vHair.x*3.)*.9;c.y+=vLay.x*.8;vec2 id=floor(c),q=fract(c)-.5;float h=hh(id),r=length(q)*2.;if(h*vLay.y<vLay.x*.92||r>1.25-vLay.x*.7)discard;diffuseColor.rgb*=.6+.8*vLay.x+.7*(h-.5);}',
      ),
};

function glasses(k, f, type) {
  const g = new THREE.Group(),
    e = k.eye,
    W = 0.0235 * (1 + 0.22 * f.glassW),
    H = (type === 1 ? 0.0225 : 0.0175) * (1 + 0.28 * f.glassH),
    T = 0.00115 * (1 + 0.65 * f.glassT),
    col = [0x15120f, 0x4a2f1c, 0x8e9194, 0xb08a3e][Math.round(f.glassC)],
    m = new THREE.MeshStandardMaterial({
      color: col,
      roughness: f.glassC > 1.5 ? 0.3 : 0.42,
      metalness: f.glassC > 1.5 ? 0.85 : 0,
    });
  m.name = 'glasses';
  const pw = type === 1 ? 2 : 3.6,
    y0 = e.y - 0.0035 + 0.01 * f.glassY,
    z0 = k.brow.z + 0.0065,
    at = (t) => {
      const c = Math.cos(t),
        s = Math.sin(t);
      return [Math.sign(c) * Math.abs(c) ** (2 / pw) * W, Math.sign(s) * Math.abs(s) ** (2 / pw) * H];
    },
    X = e.x + 0.0012 + f.eyeD * 0.0045,
    bend = (x) => -((Math.abs(x) / 0.062) ** 2) * 0.012;
  for (const s of [-1, 1]) {
    const a0 = type === 3 ? -0.12 : 0,
      a1 = type === 3 ? Math.PI + 0.12 : Math.PI * 2,
      pts = Array.from({ length: 49 }, (_, i) => {
        const [x, y] = at(a0 + ((a1 - a0) * i) / 48);
        return new THREE.Vector3(s * X + x, y0 + y, z0 + bend(s * X + x));
      });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, type !== 3), 72, T, 7, type !== 3), m));
    const hinge = new THREE.Vector3(s * (X + W), y0 + H * 0.35, z0 + bend(X + W)),
      ear = new THREE.Vector3(s * 0.0795, k.eye.y - 0.004, 0.006),
      drop = new THREE.Vector3(s * 0.079, k.eye.y - 0.03, -0.012);
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            hinge,
            new THREE.Vector3(s * (X + W + 0.0045), hinge.y, hinge.z - 0.006),
            new THREE.Vector3(s * 0.0785, hinge.y - 0.001, 0.05),
            ear,
            drop,
          ]),
          40,
          T * 0.9,
          6,
        ),
        m,
      ),
    );
    // a hint of glass: a highlight only, no grey film over the eyes
    const lens = new THREE.Mesh(
      new THREE.ShapeGeometry(
        new THREE.Shape(Array.from({ length: 40 }, (_, i) => new THREE.Vector2(...at((i / 40) * Math.PI * 2)))),
      ),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        vertexShader:
          'varying vec3 n,p;varying vec2 q;void main(){q=position.xy;n=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);p=m.xyz;gl_Position=projectionMatrix*m;}',
        fragmentShader:
          'varying vec3 n,p;varying vec2 q;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(-p))),3.);float s=smoothstep(.0035,.0,abs(q.x+q.y*.9-.004));gl_FragColor=vec4(vec3(.9,.95,1.)*(f*.35+s*.05+.012),0.);}',
      }),
    );
    lens.position.set(s * X, y0, z0 + bend(X) - 0.0004);
    lens.rotation.y = s * 0.17;
    lens.renderOrder = 3;
    g.add(lens);
  }
  const bx = X - W,
    b = (x, y) => new THREE.Vector3(x, y0 + y, z0 + 0.0015 + bend(x));
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([b(-bx, 0.003), b(0, 0.0062), b(bx, 0.003)]), 20, T, 7),
      m,
    ),
  );
  return g;
}

// The clothes around the neck, in the rest pose: long hair ends above them.
function collar(root) {
  let o = null;
  root.traverse((q) => {
    if (q.isSkinnedMesh && /body/.test(q.material.name)) o = q;
  });
  if (!o) return null;
  const n = o.geometry.attributes.position.count,
    P = new Float32Array(n * 3),
    v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    o.getVertexPosition(i, v);
    v.applyMatrix4(o.matrixWorld).toArray(P, i * 3);
  }
  return { P, I: o.geometry.index.array };
}

// Averages the face normals over points that share a place, so seams in the texture stay invisible.
function smooth(pos, index) {
  const n = pos.length / 3,
    key = new Map(),
    id = new Int32Array(n),
    S = [];
  for (let i = 0; i < n; i++) {
    const q =
      ((Math.round(pos[i * 3] * 2e4) + 8192) * 65536 + Math.round(pos[i * 3 + 1] * 2e4)) * 16384 +
      Math.round(pos[i * 3 + 2] * 2e4) +
      8192;
    if (!key.has(q)) {
      key.set(q, S.length / 3);
      S.push(0, 0, 0);
    }
    id[i] = key.get(q);
  }
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    a.fromArray(pos, index[t] * 3);
    b.fromArray(pos, index[t + 1] * 3).sub(a);
    c.fromArray(pos, index[t + 2] * 3).sub(a);
    b.cross(c);
    for (let j = 0; j < 3; j++) {
      const o = id[index[t + j]] * 3;
      S[o] += b.x;
      S[o + 1] += b.y;
      S[o + 2] += b.z;
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a.fromArray(S, id[i] * 3)
      .normalize()
      .toArray(out, i * 3);
  }
  return out;
}

// root: a freshly loaded crew model in its rest pose. face: numbers from faces.json. Returns what was added and a dispose().
export function shape(root, face, renderer, hi = true) {
  const f = { ...START };
  for (const s of KEYS) f[s] = face[s] ?? START[s] ?? 0;
  const k = landmarks(root);
  let mesh;
  root.traverse((o) => {
    if (o.isSkinnedMesh && /head/.test(o.material.name)) mesh = o;
  });
  if (!mesh) return null;
  const g0 = mesh.geometry,
    g = new THREE.BufferGeometry(),
    n = g0.attributes.position.count;
  g.setIndex(g0.index);
  for (const a of ['skinIndex', 'skinWeight']) g.setAttribute(a, g0.attributes[a]);
  for (const [a, s] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ]) {
    const q = new Float32Array(n * s),
      z = g0.attributes[a];
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) q[i * s + j] = z.getComponent(i, j);
    g.setAttribute(a, new THREE.BufferAttribute(q, s));
  }
  const h = mesh.skeleton.bones.findIndex((b) => b.name === 'Bip01_Head'),
    Q = new THREE.Matrix4()
      .multiplyMatrices(mesh.skeleton.bones[h].matrixWorld, mesh.skeleton.boneInverses[h])
      .multiply(mesh.bindMatrix),
    Qi = Q.clone().invert(),
    NQ = new THREE.Matrix3().getNormalMatrix(Q),
    NQi = new THREE.Matrix3().getNormalMatrix(Qi),
    p = g.attributes.position,
    nr = g.attributes.normal,
    index = Array.from(g.index.array),
    v = new THREE.Vector3(),
    d = new THREE.Vector3(),
    before = new Float32Array(n * 3),
    after = new Float32Array(n * 3),
    normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i)
      .applyMatrix4(Q)
      .toArray(before, i * 3);
    shift(v, f, k, d);
    v.add(d).toArray(after, i * 3);
  }
  k.cap = false;
  for (let i = 0; i < n; i++) if (before[i * 3 + 1] > k.brow.y + 0.05 && Math.abs(before[i * 3]) > 0.105) k.cap = true;
  /* a cap that is part of the head */ const n0 = smooth(before, index),
    n1 = smooth(after, index);
  for (let i = 0; i < n; i++) {
    v.fromArray(after, i * 3).applyMatrix4(Qi);
    p.setXYZ(i, v.x, v.y, v.z);
    v.fromBufferAttribute(nr, i).applyMatrix3(NQ).normalize();
    v.x += n1[i * 3] - n0[i * 3];
    v.y += n1[i * 3 + 1] - n0[i * 3 + 1];
    v.z += n1[i * 3 + 2] - n0[i * 3 + 2];
    v.normalize().toArray(normal, i * 3);
    v.applyMatrix3(NQi).normalize();
    nr.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingSphere();
  mesh.geometry = g;
  const added = [];
  mesh.material = mesh.material.clone();
  const picture =
    renderer &&
    ['tone', 'warm', 'age', 'grey', 'stubble', 'beard', 'moust', 'browD', 'dye', 'iris', 'hair'].some((s) => f[s])
      ? paint(renderer, mesh, before, k, f)
      : null;
  if (f.beard > 0 || f.moust > 0) {
    const b = beardShells(mesh, before, after, normal, index, k, f, Qi);
    if (b) {
      mesh.parent.add(b);
      added.push(b);
    }
  }
  // long hair takes the place of the short one: the loose tufts of the model go, only the eyelashes stay
  const cut = [];
  if (f.hair) {
    const o = wolfCut(after, index, k, face, hi, collar(root)),
      H = mesh.skeleton.bones[h];
    H.attach(o);
    added.push(o);
    if (f.hair === 1)
      root.traverse((q) => {
        if (!q.isSkinnedMesh || !/opacity/.test(q.material.name)) return;
        const z = q.geometry,
          a = z.attributes.position,
          ix = [],
          keep = new THREE.BufferGeometry();
        for (const n of Object.keys(z.attributes)) keep.setAttribute(n, z.attributes[n]);
        const M = new THREE.Matrix4()
          .multiplyMatrices(
            q.skeleton.bones[h]?.matrixWorld ?? H.matrixWorld,
            q.skeleton.boneInverses[h] ?? mesh.skeleton.boneInverses[h],
          )
          .multiply(q.bindMatrix);
        for (let t = 0; t < z.index.count; t += 3) {
          let low = 0;
          for (let j = 0; j < 3; j++) {
            v.fromBufferAttribute(a, z.index.getX(t + j)).applyMatrix4(M);
            if (Math.abs(v.y - k.eye.y) < 0.022 && v.z > k.eye.z - 0.02) low++;
          }
          if (low === 3) for (let j = 0; j < 3; j++) ix.push(z.index.getX(t + j));
        }
        keep.setIndex(ix);
        q.geometry = keep;
        cut.push(keep);
      });
  }
  if (f.glasses >= 0.5) {
    const G = glasses(k, f, Math.round(f.glasses)),
      H = mesh.skeleton.bones[h];
    H.attach(G);
    added.push(G);
  } // keeps its place in the world while hanging on the head bone
  return {
    added,
    dispose() {
      g.dispose();
      picture?.dispose();
      for (const c of cut) c.dispose();
      for (const o of added)
        o.traverse((q) => {
          q.geometry?.dispose();
          q.material?.dispose?.();
        });
    },
  };
}
