// What the last pass does with the finished picture: rain on the canopy that bends the world behind it,
// light that streams past everything standing in front of the sun, and hot air that trembles over a fire.
import * as THREE from 'three';

export const LENS = {
  uniforms: {
    tDepth: { value: null },
    uCam: { value: new THREE.Vector4(0.04, 1400, 1, 1) }, // near, far, half width and half height at a distance of one
    uAir: { value: new THREE.Matrix3() }, // from the camera to the aeroplane: the drops sit on the glass, not on the eye
    uRain: { value: 0 },
    uFlow: { value: 0 },
    uSunP: { value: new THREE.Vector3() }, // where the sun stands in the picture, and how strong it shines
    uSunC: { value: new THREE.Vector3(1, 0.8, 0.55) },
    uHot: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, // fires: place in the picture, size, strength
    uFar: { value: new THREE.Vector3() }, // and how far away they are
    uPour: { value: new THREE.Vector4() }, // rain on somebody who stands outside: how hard, time, brightness, and 1 = the drops sit on his eyes, not on a canopy
    uWorld: { value: new THREE.Matrix3() }, // from the camera to the world
    uEyeP: { value: new THREE.Vector3() },
    uWet: { value: new THREE.Vector3() }, // the wet flight deck: its height, how wet, time
    uFloor: { value: new THREE.Vector3() }, // the waxed floor of the room: its height, how much it shines, time
    uCrack: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, -1, 0)) }, // bullet holes in the canopy: direction seen from the seat, size
  },
  // Wet planks: every pixel of the deck sends a ray up to what stands behind it in the picture, and shows it upside down.
  shine: `uniform vec3 uEyeP,uWet;
float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h3(i).x,h3(i+vec2(1.,0.)).x,f.x),mix(h3(i+vec2(0.,1.)).x,h3(i+1.).x,f.x),f.y);}
vec3 shine(vec2 u,vec3 c){vec3 r=vec3((u*2.-1.)*uCam.zw,-1.);float z=Z(u);if(z>120.)return c;vec3 P=r*z,W=uWorld*P+uEyeP;if(abs(W.y-uWet.x)>.03+z*.0016)return c;
vec3 D=normalize(uWorld*r);vec2 q=W.xz;float t=uWet.z,pool=smoothstep(.40,.64,sn(q*vec2(.62,.21))*.62+sn(q*vec2(2.3,1.1))*.38),far=1./(1.+z*.09);
vec3 n=normalize(vec3((sn(q*8.+t*2.1)-.5)*mix(.30,.07,pool)*far,1.,(sn(q*8.+7.-t*2.4)-.5)*mix(.30,.07,pool)*far)),R=reflect(D,n);R.y=max(R.y,.004);
vec3 V=R*uWorld,H=vec3(-1.);float s=.2;for(int i=0;i<16;i++){vec3 S=P+V*s;if(S.z>-.06)break;vec2 k=S.xy/(-S.z*uCam.zw)*.5+.5;if(k.x<0.||k.x>1.||k.y<0.||k.y>1.)break;float d=Z(k);if(d<-S.z&&-S.z-d<.35+s*.5){H=T(k);break;}s*=1.38;}
if(H.x<0.){vec2 k=V.xy/(-V.z*uCam.zw)*.5+.5;H=V.z<0.&&k.x>0.&&k.x<1.&&k.y>0.&&k.y<1.&&Z(k)>300.?T(k):vec3(.36,.40,.43)*uPour.z;}
float F=.025+.975*pow(1.-max(dot(-D,n),0.),4.2);return mix(c,H,clamp(F*(.5+.5*pool)*uWet.y,0.,.86));}`,
  // Waxed linoleum: four rough rays a pixel, sharp at the feet of things and softer the further away they are. Where many boots walk the wax is worn.
  polish: `uniform vec3 uFloor;
vec3 polish(vec2 u,vec3 c){vec3 r=vec3((u*2.-1.)*uCam.zw,-1.);float z=Z(u);if(z>32.)return c;vec3 P=r*z,W=uWorld*P+uEyeP;if(abs(W.y-uFloor.x)>.008+z*.0016)return c;
vec3 D=normalize(uWorld*r);vec2 q=W.xz;float wax=.42+.58*smoothstep(.22,.62,sn(q*1.7)*.55+sn(q*6.1+3.)*.3+sn(q*vec2(31.,5.))*.15);vec3 A=vec3(0.);
for(int n=0;n<4;n++){vec3 j=h3(u*vec2(911.,577.)+fract(uFloor.z*.37)*13.+float(n)*7.3);vec3 N=normalize(vec3((j.x-.5)*.034,1.,(j.y-.5)*.034)),R=reflect(D,N);R.y=max(R.y,.004);
vec3 V=R*uWorld,H=vec3(0.);float s=.05+.04*j.z;for(int i=0;i<15;i++){vec3 S=P+V*s;if(S.z>-.05)break;vec2 k=S.xy/(-S.z*uCam.zw)*.5+.5;if(k.x<0.||k.x>1.||k.y<0.||k.y>1.)break;float d=Z(k);
if(d<-S.z&&-S.z-d<.12+s*.42){vec2 e=smoothstep(vec2(0.),vec2(.09),min(k,1.-k));H=T(k)*e.x*e.y;break;}s*=1.42;}A+=H;}
float F=.035+.965*pow(1.-max(-D.y,0.),5.);return c+A*.25*min(F*1.25,.7)*wax*uFloor.y*(1.-c*.6);}`,
  glsl: `uniform mat3 uWorld;uniform vec4 uPour;uniform sampler2D tDepth;uniform vec4 uCam;uniform mat3 uAir;uniform float uRain,uFlow;uniform vec3 uSunP,uSunC;uniform vec4 uHot[3];uniform vec3 uFar;
float Z(vec2 p){float d=textureLod(tDepth,p,0.).r;return uCam.x*uCam.y/(uCam.y-(uCam.y-uCam.x)*d);}
vec3 h3(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*vec3(43758.5453,22578.1459,19642.3490));}
// Round drops, one per cell: they grow, tremble in the wind and are torn away. xy: place inside the drop, z: is there water?
vec3 bead(vec2 g,float s,float t){vec2 i=floor(g),f=fract(g)-.5;vec3 r=h3(i+s);float l=fract(t*(.05+.09*r.x)+r.y);
vec2 c=(r.yx-.5)*.5;c.y+=pow(l,16.)*1.5;c.x+=.012*sin(t*37.+r.x*40.);float R=(.09+.2*r.x*r.x+.05*r.y)*smoothstep(0.,.35,l);
vec2 d=(f-c)*vec2(1.,.74+.2*r.x)/max(R,.001);d*=1.+.13*sin(atan(d.y,d.x)*3.+r.y*30.);return vec3(d,step(r.z,uRain*.62)*smoothstep(1.,.72,length(d)));}
// Heavier ones run away from the nose in jerks and lose smaller ones on the way.
vec3 trail(vec2 g,float s,float t){float i=floor(g.x);vec3 r=h3(vec2(i,s));float L=3.+4.*r.x,y=g.y+r.y*9.-t*(.8+1.5*r.z)-.35*sin(t*(1.3+r.x)+r.y*6.);
float k=floor(y/L);y-=k*L;vec3 w=h3(vec2(i+7.,k+s));float x=fract(g.x)-.5-.13*sin(g.y*.9+r.x*6.)-.03*sin(g.y*3.1+r.y*9.),R=.1+.11*w.x,H=L*.82;
vec2 d=vec2(x,(y-H)*.86)/R;float on=step(w.z,uRain),a=smoothstep(1.,.8,length(d));if(a>.01)return vec3(d,a*on);
// the track breaks up into a row of small drops at once
float b=(H-y)/H,m=g.y*3.1+r.x*5.,q=(R*.46*(1.-b)+.012)*(.55+.6*h3(vec2(floor(m),i)).x);d=vec2(x+.05*(h3(vec2(floor(m),i+3.)).y-.5),(fract(m)-.5)/3.1)/q;return vec3(d,on*step(0.,b)*smoothstep(1.,.72,length(d))*(1.-b*b));}
// A bullet hole: splinters run away from it, arcs join them, and every shard shows the world a little shifted.
// xy: the shift, z: a line in the glass, bright above zero and dark below
uniform vec4 uCrack[3];
vec3 crack(vec3 d,vec4 C,float s){vec3 c=normalize(C.xyz),t=normalize(cross(c,vec3(0.,1.,0.))),b=cross(t,c);float z=dot(d,c);if(z<.5)return vec3(0.);
vec2 q=vec2(dot(d,t),dot(d,b))/(z*C.w);float R=length(q);if(R>1.)return vec3(0.);
float a=(atan(q.y,q.x)/6.2831853+.5)*15.+.8*abs(fract(R*1.7+s*.37)-.5)+.3*abs(fract(R*4.3+s*.71)-.5),i=mod(floor(a),15.),f=fract(a),j=f<.5?i:mod(i+1.,15.);vec3 r=h3(vec2(j,s));
float L=.3+.7*r.x,l=smoothstep(.003+.007*max(0.,1.-R/L),0.,min(f,1.-f)*R*.419)*step(R,L);
float k=R*cos((f-.5)*.419)*3.4+h3(vec2(i,s+2.)).y,g=floor(k+.5);l=max(l,smoothstep(.007,.001,abs(k-g)/3.4)*step(.5,h3(vec2(i,g+s)).z)*step(R,.75));
float frost=smoothstep(.15,.06,R)*smoothstep(.035,.05,R)*h3(floor(q*70.)).x;
return vec3((h3(vec2(i,floor(k)+s*7.)).xy-.5)*.045*smoothstep(1.,.1,R),l*(r.y>.35?.85:-1.)+frost-.9*smoothstep(.014,0.,abs(R-.04)));}
// wet.x: how much darker the glass makes the picture, wet.y: how much it shines itself
// Hot air rises in torn shreds, and a fire far away makes only a small patch of it.
float hv(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h3(i).x,h3(i+vec2(1.,0.)).x,f.x),mix(h3(i+vec2(0.,1.)).x,h3(i+vec2(1.,1.)).x,f.x),f.y)-.5;}
vec2 bend(vec2 u,float asp,float time,out vec2 wet){wet=vec2(0.);vec2 off=vec2(0.);
for(int i=0;i<3;i++){vec4 H=uHot[i];if(H.w>.001){vec2 d=(u-H.xy)*vec2(asp,1.)/H.z;float k=smoothstep(1.,.1,length(d*vec2(1.25,.6)-vec2(0.,.35)))*H.w;if(k>.01)k*=step(uFar[i]-.7,Z(u));
if(k>.01){vec2 q=d*vec2(7.,4.2)-vec2(0.,time*2.8)+float(i)*7.;off+=k*vec2(hv(q)*1.3+hv(q*2.6-vec2(3.,time*2.))*.9,hv(q*1.3+vec2(31.,-time))*.8)*.0042*min(1.,H.z*3.5);}}}
if(uRain>.01){vec3 d=normalize(uAir*vec3((u*2.-1.)*uCam.zw,-1.));float r=acos(clamp(-d.z,-1.,1.));vec2 er=normalize(vec2(dFdx(r),dFdy(r))+1e-9);if(Z(u)>1.25){
vec2 g=vec2(atan(d.y,d.x),log(tan(clamp(r,.03,2.6)*.5)))/6.2831853,ef=vec2(-er.y,er.x);
vec3 a=bead(g*128.,3.,uFlow),b=bead(g*58.,11.,uFlow*.8),c=trail(g*56.,5.,uFlow*2.4),e=trail(g*88.+4.7,23.,uFlow*3.1);vec3 o=vec3(a.xy,a.z*.85);o=mix(o,b,step(.02,b.z));o=mix(o,e,step(.02,e.z));o=mix(o,c,step(.02,c.z));
// between the drops lies a thin film that the wind draws into streaks
float n=sin(g.x*640.+3.*sin(g.y*46.-uFlow*5.))*sin(g.x*233.+g.y*19.-uFlow*3.);
float k=smoothstep(.05,.27,r)*mix(1.,smoothstep(.26,.78,length((u-.5)*vec2(1.35,1.))),uPour.w);vec2 m=-(o.x*ef+o.y*er)*o.z*.075*k+ef*n*.0013*uRain*k;m.x/=asp;
// every drop turns the world upside down: the dark sea is above, the bright sky below
float up=o.x*ef.y+o.y*er.y,len=length(o.xy);if(Z(u+m)>1.25){off+=m;wet.x=o.z*k*(.5*smoothstep(-.1,.95,up)-.42*smoothstep(.05,.8,-up)*smoothstep(1.05,.7,len));}}}
if(uCrack[0].w>.001&&Z(u)>1.25){vec3 d=normalize(uAir*vec3((u*2.-1.)*uCam.zw,-1.));for(int i=0;i<3;i++)if(uCrack[i].w>.001){
vec3 k=crack(d,uCrack[i],float(i)*5.+2.);k.x/=asp;if(Z(u+off+k.xy)>1.25)off+=k.xy;wet+=vec2(max(-k.z,0.)*.55,max(k.z,0.)*.42);}}
return off;}
// Rain in the open: four walls of falling drops, one behind the other. Each is a cylinder round the eye; whatever stands in front of it hides it.
float pour(vec2 u){vec3 d=uWorld*vec3((u*2.-1.)*uCam.zw,-1.);float f=length(d.xz),z=Z(u),s=0.;if(f<.06)return 0.;float a=atan(d.x,d.z)/6.2831853,e=d.y/f,R=2.3;
for(int i=0;i<4;i++){float n=float(i),D=R/f;if(z>D){float y=e*R,N=190.+120.*n,x=a*N+y*(.24*N/(6.2831853*R)),c=floor(x);vec3 r=h3(vec2(c,n*7.+3.));
float g=1.7+1.6*r.y,q=(y+uPour.y*(8.6+2.2*r.z))/g+r.x*17.,k=floor(q);vec3 w=h3(vec2(c+k*3.1,n+11.));float l=(fract(q))*g,L=.46+.5*w.z,W=.032+.026*n;
s+=step(w.x,uPour.x*.86)*smoothstep(W,W*.25,abs(fract(x)-.5-(w.y-.5)*.8))*smoothstep(0.,.05,l)*smoothstep(L,L*.35,l)*(.8-.13*n)*min(1.,f*2.);}R*=2.2;}
return min(s,.8);}
// Rays: from every pixel towards the sun; only open sky sends light, so whatever stands in front of it throws a shadow into the air.
float rays(vec2 u,float asp,float seed){vec2 s=uSunP.xy,q=(s-u)/20.,x=u+q*seed;float a=0.,w=1.;
for(int i=0;i<20;i++){vec2 y=clamp(x,.002,.998);a+=step(500.,Z(y))*smoothstep(.5,1.,dot(textureLod(tDiffuse,y,0.).rgb,vec3(.3,.59,.11)))*w;w*=.94;x+=q;}
return a/11.8*smoothstep(1.25,.0,length((u-s)*vec2(asp,1.)));}`,
};

const EYE = new THREE.Matrix3().set(1, 0, 0, 0, 0, 1, 0, -1, 0); // on the eyes the water runs from the top of the picture to the bottom
const v = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  m4 = new THREE.Matrix4(),
  smooth = THREE.MathUtils.smoothstep;
// plane: the aeroplane he sits in under a closed hood, or null. rain, sun: 0 to 1. fires: the nearest [{ p, h: height }].
// holes: where bullets came through the glass [{ x, y, z, size, t }], directions as the pilot sees them.
// open: how hard it rains on him while he stands outside. glow: how bright the drops are.
// floor: height of the floor he walks on. wax: how much it shines.
export function aim(
  fx,
  cam,
  dt,
  {
    plane,
    rain = 0,
    speed = 0,
    sun,
    sunK = 0,
    fires = [],
    holes = [],
    open = 0,
    glow = 1,
    wet = 0,
    deckY = 0,
    floor = 0,
    wax = 0,
  },
) {
  const T = Math.tan((cam.fov * Math.PI) / 360);
  fx.uCam.value.set(cam.near, cam.far, T * cam.aspect, T);
  const P = fx.uPour.value;
  P.x += ((plane ? 0 : open) - P.x) * Math.min(1, dt * 5);
  if (P.x < 0.004) P.x = 0;
  P.y = (P.y + dt) % 600;
  P.z = glow;
  P.w = plane ? 0 : 1;
  fx.uWorld.value.setFromMatrix4(cam.matrixWorld);
  fx.uEyeP.value.setFromMatrixPosition(cam.matrixWorld);
  fx.uWet.value.set(deckY, wet, P.y);
  const f = fx.uFloor.value;
  f.z = P.y;
  if (f.x !== floor && f.y < 0.02) f.x = floor; // another deck: the old floor fades out first
  f.y += ((f.x === floor ? wax : 0) - f.y) * Math.min(1, dt * (f.x === floor ? 2.5 : 14));
  if (f.y < 0.01) f.y = 0;
  const want = plane ? rain : open * 0.34;
  fx.uRain.value += (want - fx.uRain.value) * (plane ? Math.min(1, dt * 1.2) : Math.min(1, dt * (open ? 0.5 : 1.6)));
  if (!plane) {
    if (fx.uRain.value < 0.012) fx.uRain.value = 0;
    fx.uFlow.value = (fx.uFlow.value + dt * 0.42) % 4000;
    fx.uAir.value.copy(EYE);
  }
  if (plane) {
    fx.uFlow.value = (fx.uFlow.value + dt * (0.35 + speed / 75)) % 4000;
    q.copy(plane.getWorldQuaternion(q2)).invert().multiply(cam.getWorldQuaternion(q2));
    fx.uAir.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
  }
  fx.uCrack.value.forEach((c, i) => {
    const h = plane && holes[i];
    c.w = 0;
    if (h) c.set(h.x, h.y, h.z, h.size * smooth((h.t += dt), 0, 0.09));
  });
  const S = fx.uSunP.value;
  S.z = 0;
  if (sunK > 0.01 && sun) {
    v.copy(sun).multiplyScalar(500).add(cam.getWorldPosition(new THREE.Vector3())).applyMatrix4(cam.matrixWorldInverse);
    if (v.z < 0) {
      v.applyMatrix4(cam.projectionMatrix);
      S.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, sunK * (1 - smooth(Math.max(Math.abs(v.x), Math.abs(v.y)), 0.9, 1.7)));
    }
  }
  fx.uHot.value.forEach((h, i) => {
    const f = fires[i];
    h.w = 0;
    if (!f) return;
    v.copy(f.p)
      .setY(f.p.y + f.h * 0.45)
      .applyMatrix4(cam.matrixWorldInverse);
    const d = -v.z;
    if (d < 0.6 || d > 60) return;
    fx.uFar.value.setComponent(i, d);
    v.applyMatrix4(cam.projectionMatrix);
    if (Math.abs(v.x) > 1.6 || Math.abs(v.y) > 1.8) return;
    h.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.min(1.1, (f.h * 1.15) / (d * T * 2)), Math.min(1, d / 1.5));
  });
}
