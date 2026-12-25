// The steel lid over the ladder that leads from the island down into the ship. In the morning it is dogged shut; the torpedoes spring it open.
import * as THREE from 'three';
import { G } from './game.js';
import { kit } from '../ship/fleet.js';
import { crewMaterial, crewUniforms, lightAt } from '../ship/crew.js';
import { blocks } from '../ship/nav.js';
const HINGE = 2.6,
  WIDTH = 0.8,
  Z0 = -2.97,
  Z1 = -0.68,
  color = (h) => new THREE.Color(h); // the opening is x 1.74 to 2.66; the handrails of the ladder stand left and right of the lid
let lid = null,
  chain = null;

function sign() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c9a03a';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#1b1a17';
  g.lineWidth = 7;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = '#1b1a17';
  g.textAlign = 'center';
  g.font = '700 44px "Barlow Condensed", Arial';
  g.fillText('HATCH SECURED', 128, 58);
  g.font = '600 27px "Barlow Condensed", Arial';
  g.fillText('use the weather ladder', 128, 95);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildHatch() {
  const { ship, Y } = G,
    F = Y.F,
    u = crewUniforms(),
    paint = crewMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), u),
    length = Z1 - Z0,
    mid = (Z0 + Z1) / 2;
  const add = (g, m, parent) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  {
    const K = kit(),
      { box, cyl, rod, add: put } = K,
      steel = color(0x87959a),
      edge = color(0xd9a93c),
      dark = color(0x4a5256),
      grip = color(0xb23a2b);
    box(WIDTH, 0.03, length, -WIDTH / 2, -0.035, 0, steel);
    for (const x of [-WIDTH + 0.03, -0.03]) box(0.05, 0.02, length, x, -0.005, 0, edge);
    for (const z of [-length / 2 + 0.03, length / 2 - 0.03]) box(WIDTH, 0.02, 0.05, -WIDTH / 2, -0.005, z, edge);
    for (let i = 1; i < 5; i++)
      box(WIDTH - 0.12, 0.014, 0.035, -WIDTH / 2, -0.004, -length / 2 + (length * i) / 5, dark);
    for (const z of [-0.8, 0.8])
      for (const x of [-WIDTH + 0.09, -0.09]) {
        cyl(0.022, 0.022, 0.05, x, 0, z, dark, 10);
        rod([x, 0.045, z], [x + (x < -0.4 ? 0.11 : -0.11), 0.045, z + 0.03], 0.012, grip);
      } // the dogs that press it shut
    put(new THREE.TorusGeometry(0.15, 0.013, 8, 26).rotateX(Math.PI / 2), grip, -WIDTH / 2, 0.1, 0.1);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3,
        x = Math.cos(a) * 0.15,
        z = Math.sin(a) * 0.15;
      rod([-WIDTH / 2 - x, 0.1, 0.1 - z], [-WIDTH / 2 + x, 0.1, 0.1 + z], 0.009, grip);
    }
    cyl(0.02, 0.02, 0.12, -WIDTH / 2, -0.02, 0.1, dark, 12);
    for (const z of [-0.85, 0, 0.85]) cyl(0.02, 0.02, 0.14, 0, -0.02, z, dark, 8);
    lid = new THREE.Group();
    add(K.done()[0], paint, lid);
    lid.position.set(HINGE, F + 0.005, mid);
    ship.world.add(lid);
    ship.hide.add(lid);
  }
  {
    const K = kit(),
      n = 15;
    chain = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1),
        x = 1.76 + 0.89 * k,
        y = F + 0.86 - 0.16 * Math.sin(k * Math.PI);
      K.add(
        new THREE.TorusGeometry(0.028, 0.0065, 6, 12).scale(1.35, 1, 1).rotateX(i % 2 ? Math.PI / 2 : 0),
        color(0x9aa3a5),
        x,
        y,
        -3.06,
      );
    }
    add(K.done()[0], paint, chain);
    const plate = add(
      new THREE.PlaneGeometry(0.34, 0.17),
      crewMaterial(new THREE.MeshStandardMaterial({ map: sign(), roughness: 0.7 }), u),
      chain,
    );
    plate.position.set(2.2, F + 0.6, -3.075);
    plate.rotation.y = Math.PI;
    const back = add(new THREE.PlaneGeometry(0.34, 0.17), paint, chain);
    back.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(0.18), 3));
    back.position.set(2.2, F + 0.6, -3.072);
    ship.world.add(chain);
    ship.hide.add(chain);
  }
  lightAt(u, new THREE.Vector3(2.2, F, -2.6), 'lobby', ship);
  hatch(false);
}

// open: the way down is free. Closed: a lid, a chain, and nobody gets past.
export function hatch(open) {
  if (!lid) return;
  lid.rotation.z = open ? (-100 * Math.PI) / 180 : 0;
  chain.visible = !open;
  if (open) blocks.delete('lid');
  else blocks.set('lid', [1.76, 2.64, -3.02, -0.66, G.Y.F - 0.3, G.Y.F + 1.6]);
}
