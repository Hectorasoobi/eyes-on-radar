// Clouds with a real inside: from every pixel a ray walks through fields of drops, and at every step it looks
// how much sunlight still gets there. The clouds are drawn at half size and gathered over several pictures.
// Only in the picture chain of High; Low gets the same clouds painted once onto the sky (see paint).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const FOOT = 340, // metres above the sea
  TOP = 1750,
  FAR = 13000,
  MOST = 760,
  NEAR = 90; // whatever is closer than this stands in front of every cloud
// A cube full of billows that repeats without a seam. r: big soft ones, g: the cauliflower on them, b: finer still, a: wide and calm
const CUBE = `varying vec2 u;uniform float z;
vec3 h(vec3 p,float n){p=mod(p,n)+.5;vec3 q=fract(p*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}
float W(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=1.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int k=-1;k<2;k++){vec3 o=vec3(x,y,k),r=o+h(i+o,n)-f;d=min(d,dot(r,r));}return 1.-sqrt(d);}
float G(vec3 i,vec3 f,vec3 o,float n){return dot(h(i+o,n)*2.-1.,f-o);}
float P(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p),s=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(G(i,f,vec3(0),n),G(i,f,vec3(1,0,0),n),s.x),mix(G(i,f,vec3(0,1,0),n),G(i,f,vec3(1,1,0),n),s.x),s.y),mix(mix(G(i,f,vec3(0,0,1),n),G(i,f,vec3(1,0,1),n),s.x),mix(G(i,f,vec3(0,1,1),n),G(i,f,vec3(1),n),s.x),s.y),s.z);}
void main(){vec3 p=vec3(u,z);float w=W(p,4.)*.6+W(p,8.)*.28+W(p,14.)*.12,v=W(p,8.)*.6+W(p,16.)*.4,q=W(p+.37,16.);
float a=(P(p,3.)+P(p,6.)*.5+P(p,12.)*.25)*.75+.5;gl_FragColor=vec4(clamp(a*(1.-w)+w,0.,1.),v,q,clamp(a,0.,1.));}`;
// The map of the clouds from above, one square of ten kilometres that repeats.
const MAP = `varying vec2 u;uniform sampler3D uN;void main(){float a=texture(uN,vec3(u,.37)).a,b=texture(uN,vec3(u*3.+.3,.71)).a,e=texture(uN,vec3(u*10.+.6,.13)).a;gl_FragColor=vec4(a*.60+b*.30+e*.10);}`;
const FIELD = `uniform sampler3D uN;uniform sampler2D uMap;uniform vec4 uOff,uTurn;uniform vec2 uCov;uniform float uSea;
const float FOOT=${FOOT}.,TOP=${TOP}.,DEEP=TOP-FOOT;
// from the world to the field of clouds: it can be moved and turned, so that a certain view is a certain view
vec2 there(vec2 p){p-=uTurn.zw;return vec2(uTurn.x*p.x-uTurn.y*p.y,uTurn.y*p.x+uTurn.x*p.y)+uOff.xy;}
// how much cloud stands over a place: 0 none, 1 a tower
float cover(vec2 q){return smoothstep(uCov.x,uCov.y,textureLod(uMap,there(q)*.000098,0.).r);}
// only the big billows, for the shadows inside
float shade(vec3 p,float c){if(c<.02)return 0.;float h=(p.y-uSea-FOOT)/DEEP,y=h/(.05+.95*c*c);if(h<0.||y>1.)return 0.;vec3 q=vec3(there(p.xz),p.y).xzy;q.x+=uOff.w;float s=c*(1.-y*sqrt(y)),d=textureLod(uN,q*.00061,0.).r*.55+textureLod(uN,q*.00137+.2,0.).g*.41;return clamp((d-1.+s)/max(s,.03)-.22,0.,1.);}
// a flat foot, a swelling middle, a round head; the more cloud, the taller
float drops(vec3 p,float c,float fine,float far){vec3 q=vec3(there(p.xz),p.y).xzy;q.x+=uOff.w;float h=(p.y-uSea-FOOT)/DEEP-.02*textureLod(uN,q*.0009,0.).a,y=h/(.05+.95*c*c);if(h<0.||y>1.)return 0.;
float s=c*smoothstep(0.,.035,h)*(1.-y*sqrt(y));float d=textureLod(uN,q*.00061,0.).r*.50+textureLod(uN,q*.00137+.2,0.).g*.34+textureLod(uN,q*.0029+.6,0.).g*.16;d=(d-1.+s)/max(s,.03);if(d<=0.)return 0.;
if(fine>0.){vec3 e=textureLod(uN,q*.0052,0.).rgb;float g=e.g*.6+e.b*.4;if(fine>1.&&far<4000.){vec3 k=textureLod(uN,q*.0137+.4,0.).rgb;g=g*.68+k.g*.32;}float w=smoothstep(0.,.16,d);d=(d-(1.-g)*.74*(1.-min(d,1.)*.55))*w;}
return clamp(d,0.,1.);}`;
const LIGHT = `uniform vec3 uSun,uSunC,uHigh,uLow,uHaze;uniform float uThick;
float hg(float c,float g){float k=g*g;return (1.-k)/pow(1.+k-2.*g*c,1.5)*.0796;}
// what is left of the sun after its way through the cloud, with some of the light that is thrown about inside
float glow(vec3 p){float s=0.,l=30.,d=0.;for(int i=0;i<5;i++){d+=l;vec3 q=p+uSun*d;s+=shade(q,cover(q.xz))*l;l*=1.95;}return s;}
// colour already multiplied by what covers, w: what still comes through; far: where the cloud stands
vec4 march(vec3 o,vec3 r,float end,float j,out float far){far=FAR_;float y=abs(r.y)<1e-4?1e-4:r.y,a=(uSea+FOOT-o.y)/y,b=(uSea+TOP-o.y)/y,t=max(min(a,b),0.),t1=min(min(max(a,b),end),FAR_);vec3 S=vec3(0.);float T=1.,ws=0.,wd=0.;if(t1<=t)return vec4(0.,0.,0.,1.);
float m=dot(r,uSun),ph=mix(hg(m,.78)*1.15,hg(m,-.22),.52)*3.2+.32;float near=0.;t+=j*(40.+t*.014);
for(int i=0;i<STEPS;i++){if(t>t1||T<.012)break;float big=40.+t*.014,ds=near>0.?big*.3:big;vec3 p=o+r*t;float c=cover(p.xz);if(c<.004){near=0.;t+=big*1.8;continue;}
if(near<=0.){if(drops(p,c,0.,t)>0.){near=7.;t-=big*.7;continue;}t+=big;continue;}
float d=drops(p,c,2.,t);if(d>.004){near=7.;float k=d*.05,q=glow(p),h=clamp((p.y-uSea-FOOT)/DEEP,0.,1.);
float sun=max(exp(-q*.045),.5*exp(-q*.009))*mix(1.,1.-exp(-d*7.),.5);
vec3 L=uSunC*sun*ph+mix(uLow,uHigh,smoothstep(0.,.5,h))*(.45+.55*exp(-d*2.5));float e=exp(-k*ds);S+=T*(1.-e)*L;ws+=T*(1.-e);wd+=T*(1.-e)*t;T*=e;}else near-=1.;
t+=ds;}
if(ws>.001){far=wd/ws;float f=1.-exp(-pow(far*uThick,1.35));S=mix(S,uHaze*(1.-T),f);}
T=(T-.012)/.988;return vec4(S,clamp(T,0.,1.));}`;
const VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const RAY =
  'uniform mat3 uWorld;uniform vec4 uCam;uniform vec3 uEye;vec3 ray(vec2 p){return normalize(uWorld*vec3((p*2.-1.)*uCam.zw,-1.));}';
const DEPTH =
  'uniform sampler2D tDepth;float Z(vec2 p){float d=textureLod(tDepth,p,0.).r;return uCam.x*uCam.y/(uCam.y-(uCam.y-uCam.x)*d);}';

let cube = null,
  brushes = null;
const flat = (uniforms, fragmentShader) =>
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  tools = () => (brushes ??= [flat({ z: { value: 0 } }, CUBE), flat({ uN: SKY.uN }, MAP)]);
// Let the graphics card build a program while the game goes on, and wait until it is there.
const built = async (renderer, mesh, target, turn) => {
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.compile(mesh, new THREE.PerspectiveCamera());
  renderer.setRenderTarget(was);
  const p = renderer.properties.get(mesh.material).currentProgram;
  for (let i = 0; i < 400 && p && !p.isReady(); i++) await turn();
  await turn();
};
// Draw it once as well: the graphics card puts off the last part of the work until the first picture.
const tried = async (renderer, quad, target, turn) => {
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(was);
  await turn();
};
const noise = (renderer) => {
  if (cube) return;
  const n = 64;
  cube = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false });
  Object.assign(cube.texture, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    wrapR: THREE.RepeatWrapping,
  });
  const [billows, chart] = tools(),
    q = new FullScreenQuad(billows),
    was = renderer.getRenderTarget();
  for (let i = 0; i < n; i++) {
    billows.uniforms.z.value = (i + 0.5) / n;
    renderer.setRenderTarget(cube, i);
    q.render(renderer);
  }
  SKY.uN.value = cube.texture;
  const map = new THREE.WebGLRenderTarget(512, 512, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
  });
  q.material = chart;
  renderer.setRenderTarget(map);
  q.render(renderer);
  SKY.uMap.value = map.texture;
  renderer.setRenderTarget(was);
  q.dispose();
  billows.dispose();
  chart.dispose();
};
// The same without a pause in the picture, while the game loads.
const quietNoise = async (renderer, target, turn) => {
  if (cube) return;
  for (const m of tools()) await built(renderer, new FullScreenQuad(m)._mesh, target, turn);
  noise(renderer);
  await turn();
};
// Shared by the pass and by the painted sky: where the clouds are and what light falls on them.
export const SKY = {
  uN: { value: null },
  uMap: { value: null },
  uOff: { value: new THREE.Vector4(0, 0, 0, 0) }, // place in the field, and how far the wind has taken it
  uTurn: { value: new THREE.Vector4(1, 0, 0, 0) }, // cosine and sine, and the point it turns round
  uCov: { value: new THREE.Vector2(0.47, 0.76) },
  uSea: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uSunC: { value: new THREE.Color(3.5, 3.15, 2.65) },
  uHigh: { value: new THREE.Color(0.4, 0.52, 0.7) },
  uLow: { value: new THREE.Color(0.17, 0.22, 0.3) },
  uHaze: { value: new THREE.Color(0.9, 1.0, 1.08) },
  uThick: { value: 0.00009 },
};
// Put the field so that whoever stands at p and looks along yaw sees the clouds from the place (x, z) in it.
export const arrange = (p, yaw, x, z) => {
  SKY.uTurn.value.set(Math.cos(yaw), Math.sin(yaw), p.x, p.z);
  SKY.uOff.value.set(x, z, 0, 0);
};
const HALTON = [
  [1 / 2, 1 / 3],
  [1 / 4, 2 / 3],
  [3 / 4, 1 / 9],
  [1 / 8, 4 / 9],
  [5 / 8, 7 / 9],
  [3 / 8, 2 / 9],
  [7 / 8, 5 / 9],
  [1 / 16, 8 / 9],
];
const defs = (steps) => ({ STEPS: steps, FAR_: FAR.toFixed(1), NEAR: NEAR.toFixed(1) });

export class CloudPass extends Pass {
  constructor() {
    super();
    this.enabled = false;
    this.k = 0;
    this.fresh = true;
    this.size = [2, 2];
    const V2 = () => new THREE.Vector2();
    this.view = {
      tDepth: { value: null },
      uCam: { value: new THREE.Vector4(0.1, 15000, 1, 1) },
      uWorld: { value: new THREE.Matrix3() },
      uEye: { value: new THREE.Vector3() },
    };
    const shader = (frag, uniforms, defines) =>
      new FullScreenQuad(
        new THREE.ShaderMaterial({
          uniforms,
          defines: defines ?? {},
          vertexShader: VERT,
          fragmentShader: frag,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
    this.walk = shader(
      `varying vec2 u;${RAY}${DEPTH}${FIELD}${LIGHT}uniform float uPic;uniform vec2 uJit;layout(location=1) out highp vec4 deep;
void main(){vec2 p=u+uJit;vec3 r=ray(p);float z=Z(p),end=z<NEAR||z>uCam.y*.93?1e6:z*length(vec3((p*2.-1.)*uCam.zw,-1.)),far;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uPic*.61803399);gl_FragColor=march(uEye,r,end,j,far);deep=vec4(far,0.,0.,1.);}`,
      { ...SKY, ...this.view, uPic: { value: 0 }, uJit: { value: V2() } },
      defs(110),
    );
    // the last pictures, moved to where they belong now
    this.blend = shader(
      `varying vec2 u;${RAY}uniform sampler2D tNow,tDeep,tOld;uniform mat4 uWas;uniform vec2 uPix;uniform float uMix;
void main(){vec4 c=textureLod(tNow,u,0.),lo=c,hi=c;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec4 s=textureLod(tNow,u+vec2(x,y)*uPix,0.);lo=min(lo,s);hi=max(hi,s);}
float far=textureLod(tDeep,u,0.).r;vec4 q=uWas*vec4(uEye+ray(u)*far,1.);vec2 p=q.xy/q.w*.5+.5;float k=uMix;if(q.w<=0.||p.x<0.||p.x>1.||p.y<0.||p.y>1.)k=1.;
vec4 m=(lo+hi)*.5,h=(hi-lo)*.75+.004;gl_FragColor=mix(clamp(textureLod(tOld,p,0.),m-h,m+h),c,k);}`,
      {
        ...this.view,
        tNow: { value: null },
        tDeep: { value: null },
        tOld: { value: null },
        uWas: { value: new THREE.Matrix4() },
        uPix: { value: V2() },
        uMix: { value: 1 },
      },
    );
    // onto the picture; and the shadows of the clouds wander over sea and land
    this.lay = shader(
      `varying vec2 u;${RAY}${DEPTH}${FIELD}uniform vec3 uSun;uniform sampler2D tDiffuse,tSky;uniform vec2 uPix;uniform float uK,uShade;
void main(){vec4 c=texture2D(tDiffuse,u);float z=Z(u);if(z>14.){
if(z<uCam.y*.93&&uShade>0.){vec3 w=uEye+ray(u)*z*length(vec3((u*2.-1.)*uCam.zw,-1.));if(w.y<uSea+FOOT){vec2 q=w.xz+uSun.xz*((uSea+FOOT+90.-w.y)/max(uSun.y,.08));float d=cover(q);c.rgb*=1.-uShade*uK*smoothstep(.05,.45,d)*exp(-z*.00012)*smoothstep(14.,34.,z);}}
if(z>NEAR){vec4 s=textureLod(tSky,u,0.)*.4;for(int i=0;i<4;i++)s+=textureLod(tSky,u+vec2(i<2?-.5:.5,i==0||i==2?-.5:.5)*uPix,0.)*.15;c.rgb=c.rgb*mix(1.,s.a,uK)+s.rgb*uK;}}gl_FragColor=c;}`,
      {
        ...SKY,
        ...this.view,
        tDiffuse: { value: null },
        tSky: { value: null },
        uPix: { value: V2() },
        uK: { value: 1 },
        uShade: { value: 0.34 },
      },
      { NEAR: NEAR.toFixed(1) },
    );
    this.now = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
    this.now.textures[1].type = THREE.HalfFloatType;
    this.kept = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.was = new THREE.Matrix4();
    this.pic = 0;
  }
  setSize(w, h) {
    const a = Math.max(2, Math.min(MOST, Math.round(w / 2))), // soft things need no fine picture
      b = Math.max(2, Math.round((a * h) / w));
    this.now.setSize(a, b);
    for (const k of this.kept) k.setSize(a, b);
    this.blend.material.uniforms.uPix.value.set(1 / a, 1 / b);
    this.lay.material.uniforms.uPix.value.set(1 / a, 1 / b);
    this.fresh = true;
  }
  // before the picture is drawn: the camera and the distances
  aim(cam, depth, k, dt) {
    this.enabled = k > 0.004;
    if (!this.enabled) {
      this.fresh = true;
      return;
    }
    const T = Math.tan((cam.fov * Math.PI) / 360),
      v = this.view;
    v.tDepth.value = depth;
    v.uCam.value.set(cam.near, cam.far, T * cam.aspect, T);
    v.uWorld.value.setFromMatrix4(cam.matrixWorld);
    v.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    this.vp ??= new THREE.Matrix4();
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.lay.material.uniforms.uK.value = k;
    SKY.uOff.value.w += dt * 5;
  }
  render(renderer, write, read) {
    noise(renderer);
    const w = this.walk.material.uniforms,
      b = this.blend.material.uniforms,
      l = this.lay.material.uniforms,
      [old, next] = this.kept;
    w.uPic.value = this.pic = (this.pic + 1) % 1024;
    const n = this.pic % 8;
    w.uJit.value.set((HALTON[n][0] - 0.5) / this.now.width, (HALTON[n][1] - 0.5) / this.now.height);
    renderer.setRenderTarget(this.now);
    this.walk.render(renderer);
    b.tNow.value = this.now.textures[0];
    b.tDeep.value = this.now.textures[1];
    b.tOld.value = old.texture;
    b.uWas.value.copy(this.was);
    b.uMix.value = this.fresh ? 1 : 0.11;
    renderer.setRenderTarget(next);
    this.blend.render(renderer);
    this.kept.reverse();
    this.was.copy(this.vp);
    this.fresh = false;
    l.tDiffuse.value = read.texture;
    l.tSky.value = next.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.lay.render(renderer);
  }
  // Build the programs while the game loads: the first cloud must not stop the picture.
  async prepare(renderer, turn) {
    await quietNoise(renderer, this.kept[0], turn);
    for (const q of [this.walk, this.blend, this.lay]) await built(renderer, q._mesh, this.kept[0], turn);
    if (this.enabled) return; // they are being drawn already
    await tried(renderer, this.walk, this.now, turn);
    await tried(renderer, this.blend, this.kept[0], turn);
    await tried(renderer, this.lay, this.kept[1], turn);
    this.fresh = true;
  }
  dispose() {
    this.now.dispose();
    for (const k of this.kept) k.dispose();
    for (const q of [this.walk, this.blend, this.lay]) {
      q.material.dispose();
      q.dispose();
    }
  }
}

// ---- for Low: the same clouds, painted once onto a dome while the fog still hides the sky ----
export function createDome() {
  const W = 4096,
    H = 512,
    TILES = 96,
    target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
  target.texture.wrapS = THREE.RepeatWrapping;
  const eye = { value: new THREE.Vector3() },
    brush = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { ...SKY, uEye: eye },
        defines: defs(110),
        vertexShader: VERT,
        fragmentShader: `varying vec2 u;uniform vec3 uEye;${FIELD}${LIGHT}
void main(){float a=(u.x-.5)*6.2831853,y=u.y*u.y,h=sqrt(max(0.,1.-y*y)),far,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 r=vec3(cos(a)*h,max(y,.0004),sin(a)*h);gl_FragColor=(march(uEye,r,1e6,j,far)+march(uEye,r,1e6,fract(j+.5),far))*.5;}`,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
    uniforms = { t: { value: target.texture }, k: { value: 0 } },
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(12000, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2 + 0.01),
      new THREE.ShaderMaterial({
        uniforms,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.SrcAlphaFactor,
        vertexShader:
          'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec3 d;uniform sampler2D t;uniform float k;void main(){vec3 n=normalize(d);float a=atan(n.z,n.x)*.15915494+.5,v=sqrt(clamp(n.y,0.,1.));vec4 c=textureGrad(t,vec2(a,v),vec2(dFdx(v),0.),vec2(dFdy(v),0.));gl_FragColor=vec4(c.rgb*k,mix(1.,c.a,k));}',
      }),
    );
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  mesh.visible = false;
  let tile = TILES,
    painted = false;
  return {
    mesh,
    get painted() {
      return painted;
    },
    get ready() {
      return tile >= TILES;
    },
    // the sky has changed: paint it again when somebody asks for it
    fresh() {
      painted = false;
    },
    // while the game loads: afterwards the brush is ready and the first strip does not stop the picture
    async prepare(renderer, turn) {
      await quietNoise(renderer, target, turn);
      await built(renderer, brush._mesh, target, turn);
      if (painted) return;
      target.scissorTest = true;
      target.scissor.set(0, 0, 1, 1);
      await tried(renderer, brush, target, turn);
    },
    // from here on every call of step paints one strip
    paint(at) {
      eye.value.copy(at);
      tile = 0;
      painted = true;
    },
    step(renderer, n = 1) {
      if (tile >= TILES) return;
      noise(renderer);
      const was = renderer.getRenderTarget();
      target.scissorTest = true;
      for (; n > 0 && tile < TILES; n--, tile++) {
        target.scissor.set((tile * W) / TILES, 0, W / TILES + 1, H);
        renderer.setRenderTarget(target);
        brush.render(renderer);
      }
      renderer.setRenderTarget(was);
    },
    show(k, at) {
      mesh.visible = k > 0.004;
      uniforms.k.value = k;
      mesh.position.copy(at);
    },
  };
}
