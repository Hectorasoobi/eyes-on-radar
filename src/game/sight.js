// Light and glass: feeds the last picture pass (rain on the canopy, rays of the sun, hot air), and lets the sea play on the cabin ceiling.
import * as THREE from 'three';
import { G } from './game.js';
import { air } from './air.js';
import { aim } from '../core/lens.js';
import { ROOMS } from '../ship/plan.js';
import { DECKY } from '../ship/outside.js';
import { gust } from './storm.js';

// how well the floors are waxed; steel plates and wet tiles shine as well
const WAX = {
  cabin: 0.8,
  berth: 0.8,
  galley: 1.5,
  command: 1.35,
  pass: 1.4,
  corridor: 1.9,
  mess: 1.6,
  vest: 1.1,
  lobby: 1,
};
const clamp = THREE.MathUtils.clamp,
  eye = new THREE.Vector3();
let near = [],
  wait = 0;
export function sightTick(dt) {
  const { mood, u } = G.ship.sea,
    flying = !!G.flying?.(),
    outside = flying || G.scene === 8 || ROOMS[G.ship.room]?.open,
    clear = clamp(1 - (mood.gloom ?? 0) * 1.6, 0, 1) * clamp(1 - (mood.murk ?? 0) * 1.4, 0, 1);
  // the three nearest fires, looked up a few times a second
  if ((wait -= dt) < 0) {
    wait = 0.2;
    const c = G.cam.getWorldPosition(eye);
    near = (G.fx?.flames ?? [])
      .filter((f) => f.main)
      .sort((a, b) => a.p.distanceToSquared(c) - b.p.distanceToSquared(c))
      .slice(0, 3);
  }
  const hood = flying && Math.abs(air.me.part.hood.position.z) < 0.12; // only under the closed hood does the water run over glass
  aim(G.view.fx, G.cam, dt, {
    plane: hood ? air.me.o : null,
    open:
      !hood && G.scene < 8 && (flying || ROOMS[G.ship.room]?.open)
        ? clamp(mood.rain * gust.k, 0, 1) + 1.5 * gust.soak
        : 0,
    glow: 1 - 0.34 * mood.gloom + 0.9 * u.flash.value,
    wet: G.quality === 'high' && G.ship.sea.deck.visible && G.scene < 8 ? u.wet.value : 0,
    deckY: DECKY,
    floor: ROOMS[G.ship.room]?.y ?? 0,
    wax: G.quality === 'high' && !outside ? (WAX[G.ship.room] ?? 0.8) : 0,
    rain: clamp(mood.rain * 1.25, 0, 1),
    speed: air.mode === 'fly' ? air.me.speed : 8,
    sun: u.sun.value,
    sunK: G.quality === 'high' && outside ? 0.62 * clear : 0,
    fires: near,
    holes: air.holes,
  });
  if (!glitter) return;
  glitter.visible = G.scene <= 2 && (!G.ship.seen || G.ship.seen.has('cabin'));
  glitter.material.uniforms.t.value = G.time;
}

// The low sun strikes the sea outside, and the sea throws it up through the porthole: a net of light that never lies still.
let glitter;
export function buildGlitter() {
  glitter = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 2.9).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float t;varying vec2 u;
vec2 h(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
// distance to the nearest of many wandering points; where two are equally far away, the light gathers in a line
float net(vec2 p,float s){vec2 i=floor(p),f=fract(p);float a=8.,b=8.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),o=h(i+g+s);
o=.5+.42*sin(t*(.55+.5*o)+6.2831*o);float d=length(g+o-f);if(d<a){b=a;a=d;}else b=min(b,d);}return pow(1.-smoothstep(0.,.34,b-a),2.4);}
void main(){vec2 p=(u-vec2(.62,.5))*vec2(1.,1.12),w=p*vec2(6.2,7.6);w+=.22*vec2(sin(w.y*1.4+t*.9),sin(w.x*1.2-t*.7));
float k=net(w,0.)*.65+net(w*1.7+3.1,9.)*.4,far=exp(-dot(p,p)*9.);k=(k+.13)*far*(.78+.22*sin(t*.5+p.x*4.)*sin(t*.31));
gl_FragColor=vec4(vec3(1.,.76,.5)*k*.62,1.);}`,
    }),
  );
  glitter.position.set(3.15, G.Y.A + 2.41, 5.3);
  G.ship.world.add(glitter);
}
