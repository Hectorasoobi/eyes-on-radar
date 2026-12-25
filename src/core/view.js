// Renderer, camera and the picture chain: ambient occlusion, bloom, tone mapping, then a last pass for eyelids, blur, fades, grain and vignette.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';
import { LENS } from './lens.js';
import { CloudPass } from './clouds.js';
const LAST = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    lids: { value: 1 },
    blur: { value: 0 },
    fade: { value: 0 },
    white: { value: 0 },
    vig: { value: 0.32 },
    grain: { value: 0.035 },
    sat: { value: 1 },
    tint: { value: new THREE.Vector3(1, 1, 1) },
    bars: { value: 0 },
    asp: { value: 1.7 },
    dbl: { value: 0 },
    tun: { value: 0 }, // the picture closes from the sides
    tunC: { value: new THREE.Color(0, 0, 0) },
    aa: { value: 0 },
    px: { value: new THREE.Vector2(0.001, 0.001) },
    ...LENS.uniforms,
  },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float time,lids,blur,fade,white,vig,grain,sat,bars,asp,dbl,aa,tun;uniform vec3 tint,tunC;uniform vec2 px;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
${LENS.glsl}
vec3 T(vec2 p){return textureLod(tDiffuse,p,0.).rgb;}
${LENS.shine}
${LENS.polish}
float Y(vec3 c){return dot(c,vec3(.299,.587,.114));}
/* smooth edges without extra samples per pixel (FXAA): only on Low */ vec3 smoothed(vec2 p){vec3 m=T(p);float a=Y(T(p-px)),b=Y(T(p+vec2(px.x,-px.y))),d=Y(T(p+vec2(-px.x,px.y))),e=Y(T(p+px)),f=Y(m),lo=min(f,min(min(a,b),min(d,e))),hi=max(f,max(max(a,b),max(d,e)));if(hi-lo<max(.02,hi*.09))return m;vec2 v=vec2((d+e)-(a+b),(a+d)-(b+e));v=clamp(v/(min(abs(v.x),abs(v.y))+max((a+b+d+e)*.03125,.0078)),-8.,8.)*px;vec3 A=.5*(T(p-v/6.)+T(p+v/6.)),B=A*.5+.25*(T(p-v*.5)+T(p+v*.5));float g=Y(B);return g<lo||g>hi?A:B;}
void main(){vec2 wet;vec2 p=u+bend(u,asp,time,wet);vec3 c=aa>.5?smoothed(p):T(p);c=c*(1.-wet.x)+wet.y*vec3(.8,.86,.92);if(uWet.y>.01)c=shine(p,c);if(uFloor.y>.01)c=polish(p,c);if(uPour.x>.004)c=mix(c,vec3(.66,.72,.76)*uPour.z,pour(u));if(uSunP.z>.01){float g=rays(u,asp,h(u*vec2(531.,897.)+fract(time)*7.))*uSunP.z;c=1.-(1.-c)*(1.-min(vec3(.85),uSunC*g));}if(blur>.0005){float w=1.;for(int i=1;i<25;i++){float f=float(i),r=sqrt(f/24.)*blur,a=f*2.39996;vec3 s=texture2D(tDiffuse,p+vec2(cos(a)/asp,sin(a))*r).rgb;c+=s;w+=1.;}c/=w;}
if(dbl>.001)c=mix(c,texture2D(tDiffuse,p+vec2(dbl*.6,dbl*.2)).rgb,.5);
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat)*tint;c=mix(c,c*c*(3.-2.*c),.22);
vec2 q=(u-.5)*vec2(1.,.92);c*=1.-vig*smoothstep(.12,.62,dot(q,q)*1.9);c+=(h(u*vec2(917.,653.)+fract(time)*61.)-.5)*grain*(1.1-l);
if(tun>.003){float t=min(tun,1.2),d=length((u-.5)*vec2(asp,1.12))*(1.+.05*sin(atan(u.y-.5,u.x-.5)*3.+time*2.)),R=mix(1.25,.05,min(t,1.)),k=smoothstep(R*.42,R+.24,d);c=mix(c,vec3(l*.92),min(1.,t*1.35)*mix(.35,1.,k)*(1.-tunC.r*2.));c=mix(c,tunC*(.35+l),k*smoothstep(0.,.22,t));c*=1.-smoothstep(.92,1.16,t)*.93;}
if(lids<.999){float x=(u.x-.5)*1.15,e=lids*.72*(1.-x*x*.9);float up=.5+e,dn=.5-e*.82;float k=smoothstep(up,up-.10-.05*lids,u.y)*smoothstep(dn,dn+.07+.05*lids,u.y);c*=k*k;c+=vec3(.05,.012,.006)*(1.-k)*lids*(1.-lids)*1.2;}
c*=smoothstep(bars-.001,bars+.001,min(u.y,1.-u.y));c=mix(c,vec3(1.,.97,.92),white);c*=1.-fade;gl_FragColor=vec4(c,1.);}`,
};
// The shadows in the corners must not fall on glass and smoke. To see where those are, the pass searched the whole ship
// five times and drew it twice more, in every picture. Here is a list instead, and only what stands on it is drawn.
const onlyThin = (ao, scene) => {
  const lights = [],
    soft = [], // lets everything behind it through: smoke, light beams, rain
    firm = [], // hides what is behind it: glass
    NONE = [],
    black = new THREE.Color(0),
    was = new THREE.Color();
  let age = 0;
  const gather = () => {
      lights.length = soft.length = firm.length = 0;
      scene.traverse((o) => {
        if (o.isLight) lights.push(o);
        else if (o.material?.transparent) (o.material.depthWrite ? firm : soft).push(o);
      });
    },
    shown = (o) => {
      for (; o; o = o.parent) if (!o.visible) return false;
      return true;
    };
  ao.configuration.transparencyAware = true;
  ao.renderTransparency = (r) => {
    if (age-- <= 0) {
      gather();
      age = 20;
    }
    const { background, children, matrixWorldAutoUpdate } = scene,
      lit = lights.filter(shown),
      alpha = r.getClearAlpha(),
      depth = r.autoClearDepth,
      copy = ao.depthCopyPass;
    r.getClearColor(was);
    r.setClearColor(black, 0);
    r.autoClearDepth = false;
    scene.background = null;
    scene.matrixWorldAutoUpdate = false; // everything has its place already
    copy.material.uniforms.depthTexture.value = ao.beautyRenderTarget.depthTexture;
    for (const [target, list] of [
      [ao.transparencyRenderTargetDWFalse, soft],
      [ao.transparencyRenderTargetDWTrue, firm],
    ]) {
      r.setRenderTarget(target);
      r.clear(true, true, true);
      copy.render(r);
      const now = list.filter(shown),
        kids = now.map((o) => o.children);
      for (const o of now) o.children = NONE; // whatever hangs on it is on a list of its own, or not thin
      scene.children = lit.concat(now); // the same scene with the same lights, so no shader has to change
      r.render(scene, ao.camera);
      now.forEach((o, i) => (o.children = kids[i]));
    }
    scene.children = children;
    scene.background = background;
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    r.autoClearDepth = depth;
    r.setClearColor(was, alpha);
  };
};
export function createView(canvas, high = true) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: new URLSearchParams(location.search).get('gpu') === 'weak' ? 'low-power' : 'high-performance',
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  // Asking the graphics card for the log of every shader costs time while loading, and the log is only of use while building the game.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  const camera = new THREE.PerspectiveCamera(66, 1, 0.04, 1400);
  camera.rotation.order = 'YXZ';
  let composer,
    ao,
    bloom,
    clouds,
    render,
    scene = null,
    scaleK = 1;
  const last = new ShaderPass(LAST),
    fx = last.uniforms;
  const size = () => {
    if (!composer) return;
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1,
      dpr = (view.high ? Math.min(devicePixelRatio, 1.5) : 0.8) * scaleK;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    fx.asp.value = w / h;
    fx.aa.value = view.high ? 0 : 1;
    fx.px.value.set(1 / Math.max(1, Math.floor(w * dpr)), 1 / Math.max(1, Math.floor(h * dpr)));
    camera.updateProjectionMatrix();
  };
  const build = () => {
    composer?.dispose();
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1;
    composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: view.high ? 4 : 0,
      }),
    );
    // On Low the distances come straight from the drawing. Only the target that the world is drawn into may have them:
    // a second copy would share the same memory, and the next pass would paint over it.
    if (!view.high) composer.renderTarget2.depthTexture = new THREE.DepthTexture(w, h);
    if (view.high) {
      ao = new N8AOPass(scene, camera, w, h);
      Object.assign(ao.configuration, {
        aoRadius: 0.32,
        distanceFalloff: 0.6,
        intensity: 2.0,
        gammaCorrection: false,
        halfRes: true,
      });
      ao.setQualityMode('Medium');
      onlyThin(ao, scene);
      render = ao;
      composer.addPass(ao);
      composer.addPass((clouds ??= new CloudPass()));
      composer.addPass((bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.2, 0.6, 1.1)));
    } else {
      render = new RenderPass(scene, camera);
      composer.addPass(render);
    }
    composer.addPass(new OutputPass());
    composer.addPass(last);
    size();
  };
  const view = {
    renderer,
    camera,
    fx,
    high,
    cloudK: 0, // how much of the clouds is to be seen (only on High: see core/clouds.js)
    dome: null, // the painted clouds of Low
    get composer() {
      return composer;
    },
    get bloom() {
      return bloom;
    },
    setScene(s) {
      scene = s;
      build();
    },
    /* two steps: first the materials for the new quality, then, when their shaders are ready, the new picture chain */ setMaterials(
      h,
    ) {
      renderer.shadowMap.enabled = h;
      scene?.traverse((o) => {
        if (o.isMesh) for (const m of [o.material].flat()) m.needsUpdate = true;
      });
    },
    setQuality(h) {
      view.high = h;
      scaleK = 1;
      if (scene) build();
    },
    setScale(k) {
      scaleK = k;
      size();
    },
    get scale() {
      return scaleK;
    },
    size,
    prepare: (turn) => (view.high ? clouds : view.dome)?.prepare(renderer, turn),
    render(dt) {
      fx.time.value = (fx.time.value + dt) % 100;
      renderer.info.reset();
      /* how far away everything is: from the shadows in the corners on High, straight from the drawing on Low */ fx.tDepth.value =
        (view.high ? ao.beautyRenderTarget : composer.renderTarget2).depthTexture;
      if (view.high) clouds.aim(camera, ao.beautyRenderTarget.depthTexture, view.cloudK, dt);
      composer.render(dt);
    },
  };
  addEventListener('resize', size);
  return view;
}
