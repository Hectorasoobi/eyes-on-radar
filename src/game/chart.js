// The plotting table: range rings, bearings, and a long rod to push enemy markers into place.
import * as THREE from 'three';
import { G } from './game.js';
import { crewMaterial, crewUniforms } from '../ship/crew.js';
import { light } from '../ship/materials.js';
const C = new THREE.Vector3(-1.2, 0.934, -9.35),
  YD = 0.44 / 4000,
  W = 2.1,
  D = 1.25;
export const CONTACTS = [
  [15, 4800],
  [40, 4400],
  [70, 4000],
]; // true bearing, yards
export const MORE = [
  [27, 4900],
  [55, 4750],
  [84, 4500],
  [4, 4950],
  [48, 4950],
  [76, 4900],
  [62, 4950],
  [33, 4550],
  [20, 4350],
]; // and then there are more
export const spot = ([b, r], out = new THREE.Vector3()) =>
  out.set(C.x + Math.sin((b * Math.PI) / 180) * r * YD, C.y, C.z - Math.cos((b * Math.PI) / 180) * r * YD);
export function createChart(scene) {
  const c = document.createElement('canvas');
  c.width = 1680;
  c.height = 1000;
  // Painted in ordinary memory: a canvas on the graphics card would have to be fetched back for every new cross, and the picture would wait for it.
  const g = c.getContext('2d', { willReadFrequently: true }),
    s = c.width / W,
    X = c.width / 2,
    Z = c.height / 2,
    t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const u = crewUniforms(),
    plate = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      crewMaterial(
        new THREE.MeshStandardMaterial({
          map: t,
          transparent: true,
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
        u,
      ),
    );
  plate.rotation.x = -Math.PI / 2;
  plate.position.copy(C);
  scene.add(plate);
  const draw = (lines = 0, goal = -1, more = 0) => {
      g.clearRect(0, 0, c.width, c.height);
      g.strokeStyle = '#1d2b3d';
      g.fillStyle = '#1d2b3d';
      g.lineWidth = 2.2;
      g.font = '600 21px Barlow Condensed, Arial';
      for (let r = 1000; r <= 4000; r += 1000) {
        g.globalAlpha = 0.6;
        g.beginPath();
        g.arc(X, Z, r * YD * s, 0, 7);
        g.stroke();
        g.globalAlpha = 0.85;
        g.fillText(String(r), X + 5, Z + r * YD * s - 5);
      }
      g.globalAlpha = 0.9;
      const R = 5000 * YD * s;
      g.strokeStyle = '#a5281c';
      g.lineWidth = 4;
      g.setLineDash([20, 11]);
      g.beginPath();
      g.arc(X, Z, R, 0, 7);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#a5281c';
      g.font = '600 24px Barlow Condensed, Arial';
      g.fillText('PERIMETER  5000 YDS', X - R * 0.72 - 200, Z + R * 0.8);
      g.fillStyle = g.strokeStyle = '#1d2b3d';
      for (let b = 0; b < 360; b += 5) {
        const a = (b * Math.PI) / 180,
          l = b % 30 ? (b % 10 ? 8 : 14) : 22,
          r0 = 4250 * YD * s;
        g.lineWidth = b % 30 ? 1.5 : 3;
        g.beginPath();
        g.moveTo(X + Math.sin(a) * r0, Z - Math.cos(a) * r0);
        g.lineTo(X + Math.sin(a) * (r0 + l), Z - Math.cos(a) * (r0 + l));
        g.stroke();
        if (b % 10 === 0) {
          g.save();
          g.translate(X + Math.sin(a) * (r0 - 16), Z - Math.cos(a) * (r0 - 16));
          g.rotate(a);
          g.textAlign = 'center';
          g.font = (b % 30 ? '500 19px' : '700 27px') + ' Barlow Condensed, Arial';
          g.fillText(String(b).padStart(3, '0'), 0, 8);
          g.restore();
        }
      }
      g.save();
      g.translate(X, Z);
      g.fillStyle = '#143a6b';
      g.beginPath();
      g.moveTo(40, 0);
      g.lineTo(16, -11);
      g.lineTo(-34, -11);
      g.lineTo(-34, 11);
      g.lineTo(16, 11);
      g.closePath();
      g.fill();
      g.fillStyle = '#e9e2cc';
      g.font = '700 15px Barlow Condensed, Arial';
      g.textAlign = 'center';
      g.fillText('RESOLUTE', -8, 5);
      g.restore();
      g.globalAlpha = 0.75;
      g.strokeStyle = '#a5281c';
      g.lineWidth = 3;
      for (let i = 0; i < lines; i++) {
        spot(CONTACTS[i], v);
        g.setLineDash([7, 7]);
        g.beginPath();
        g.moveTo(X, Z);
        g.lineTo(X + (v.x - C.x) * s, Z + (v.z - C.z) * s);
        g.stroke();
        g.setLineDash([]);
      }
      if (goal >= 0) {
        spot(CONTACTS[goal], v);
        const x = X + (v.x - C.x) * s,
          y = Z + (v.z - C.z) * s;
        g.globalAlpha = 1;
        g.strokeStyle = '#b8200e';
        g.lineWidth = 7;
        g.setLineDash([18, 10]);
        g.beginPath();
        g.moveTo(X, Z);
        g.lineTo(x, y);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(200,40,14,.3)';
        g.beginPath();
        g.arc(x, y, 58, 0, 7);
        g.fill();
      }
      g.globalAlpha = 0.95;
      g.strokeStyle = '#a5281c';
      g.lineWidth = 5;
      for (let i = 0; i < more; i++) {
        spot(MORE[i], v);
        const x = X + (v.x - C.x) * s,
          y = Z + (v.z - C.z) * s;
        g.beginPath();
        g.moveTo(x - 13, y - 13);
        g.lineTo(x + 13, y + 13);
        g.moveTo(x + 13, y - 13);
        g.lineTo(x - 13, y + 13);
        g.stroke();
      }
      g.globalAlpha = 1;
      t.needsUpdate = true;
    },
    v = new THREE.Vector3();
  const flag = (n) => {
      const k = document.createElement('canvas');
      k.width = 96;
      k.height = 64;
      const f = k.getContext('2d');
      f.fillStyle = '#b3261b';
      f.fillRect(0, 0, 96, 64);
      f.fillStyle = '#fff3dd';
      f.font = '700 52px Barlow Condensed, Arial';
      f.textAlign = 'center';
      f.fillText(String(n), 48, 50);
      const x = new THREE.CanvasTexture(k);
      x.colorSpace = THREE.SRGBColorSpace;
      return x;
    },
    M = (o) => crewMaterial(new THREE.MeshStandardMaterial(o), u),
    red = M({ color: 0xa8231a, roughness: 0.45 }),
    wood = M({ color: 0x8a5a30, roughness: 0.5 }),
    brass = M({ color: 0xb08d4c, roughness: 0.3, metalness: 1 });
  const token = (n) => {
    const o = new THREE.Group(),
      h = new THREE.Shape();
    h.moveTo(0.034, 0);
    h.lineTo(0.012, 0.013);
    h.lineTo(-0.03, 0.013);
    h.lineTo(-0.03, -0.013);
    h.lineTo(0.012, -0.013);
    h.closePath();
    const b = new THREE.Mesh(
      new THREE.ExtrudeGeometry(h, { depth: 0.012, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 }),
      red,
    );
    b.rotation.x = -Math.PI / 2;
    b.rotation.z = Math.PI * 0.78;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.085, 6), brass);
    p.position.y = 0.05;
    const f = new THREE.Mesh(
      new THREE.PlaneGeometry(0.042, 0.028),
      M({ map: flag(n), side: THREE.DoubleSide, roughness: 0.8 }),
    );
    f.position.set(0.022, 0.078, 0);
    f.rotation.x = -0.45;
    o.add(b, p, f);
    o.traverse((q) => (q.castShadow = false));
    return o;
  };
  const rings = [1, 2, 3].map((n) => {
      const k = document.createElement('canvas');
      k.width = k.height = 256;
      const f = k.getContext('2d');
      f.strokeStyle = '#fff';
      f.fillStyle = '#fff';
      f.lineWidth = 13;
      f.beginPath();
      f.arc(128, 128, 112, 0, 7);
      f.stroke();
      f.lineWidth = 9;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        f.beginPath();
        f.moveTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
        f.lineTo(128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78);
        f.stroke();
      }
      f.font = '700 104px Barlow Condensed, Arial';
      f.textAlign = 'center';
      f.fillText(String(n), 128, 165);
      return new THREE.CanvasTexture(k);
    }),
    ring = new THREE.Mesh(
      new THREE.PlaneGeometry(0.158, 0.158),
      new THREE.MeshBasicMaterial({ map: rings[0], color: 0xffa530, transparent: true, opacity: 0, depthWrite: false }),
    );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 3;
  scene.add(ring);
  const rod = new THREE.Group(),
    stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0072, 1, 10), wood),
    head = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.016, 0.01), brass);
  stick.position.y = 0.5;
  rod.add(stick, head);
  rod.visible = false;
  scene.add(rod);
  const tokens = [],
    up = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3();
  draw();
  const api = {
    plate,
    tokens,
    spot,
    reset() {
      tokens.forEach((x) => x.removeFromParent());
      tokens.length = 0;
      rod.visible = false;
      ring.material.opacity = 0;
      draw();
    },
    light() {
      u.uAmb.value.set(...G.ship.probe(C.clone().setY(1.0), 1.1));
      u.uKey.value.set(0.05, 1, 0.1).normalize();
      u.uWin.value.set(-0.6, 0.35, -0.7).normalize();
      for (const m of [red, wood, brass]) {
        m.envMap = G.ship.envs.command;
        m.needsUpdate = true;
      }
    },
    finish() {
      while (tokens.length < 3) {
        const o = token(tokens.length + 1);
        spot(CONTACTS[tokens.length], o.position);
        scene.add(o);
        tokens.push(o);
      }
      draw(3);
      rod.visible = false;
      ring.material.opacity = 0;
    },
    more(n) {
      draw(3, -1, n);
    },
    // The marking game. Returns when all three contacts are placed.
    async play(c) {
      const { cam, input, ui, audio } = G,
        from = cam.position.clone(),
        fq = cam.quaternion.clone(),
        look = new THREE.Vector3(-1.12, 0.93, -9.5),
        eye = new THREE.Vector3(-1.16, 1.86, -8.56),
        m4 = new THREE.Matrix4(),
        q2 = new THREE.Quaternion(),
        cur = new THREE.Vector3(-1.35, C.y, -9.12),
        hand = new THREE.Vector3(),
        out = new THREE.Vector3();
      let k = 0,
        i = 0,
        held = token(1),
        ok = false,
        t = 0;
      scene.add(held);
      const ex = G.ship.expoK;
      /* the lamp hangs right above the paper: the eye narrows */ rod.visible = true;
      const fov = cam.fov,
        B = G.body;
      const ctl = {
        update(dt) {
          t += dt;
          k = Math.min(1, k + dt / 0.9);
          const e = k * k * (3 - 2 * k);
          G.ship.expoK = ex + (0.5 - ex) * e;
          eye.x = -1.16 + (cur.x + 1.2) * 0.12;
          look.x = -1.12 + (cur.x + 1.2) * 0.25;
          m4.lookAt(eye, look, up);
          q2.setFromRotationMatrix(m4);
          cam.position.lerpVectors(from, eye, e);
          cam.quaternion.slerpQuaternions(fq, q2, e);
          cam.fov = fov + (50 - fov) * e;
          cam.updateProjectionMatrix();
          if (!held) return;
          cur.x = THREE.MathUtils.clamp(cur.x + input.dx * 0.00085 * input.sens, C.x - 0.62, C.x + 0.62);
          cur.z = THREE.MathUtils.clamp(cur.z + input.dy * 0.00085 * input.sens, C.z - 0.58, C.z + 0.52);
          ring.material.map = rings[i];
          spot(CONTACTS[i], ring.position).y += 0.0025;
          const gap = Math.hypot(cur.x - ring.position.x, cur.z - ring.position.z);
          ok = gap < 0.088;
          /* close enough: the marker slides into the circle by itself */ out.copy(ok ? ring.position : cur).setY(C.y);
          held.position.lerp(out, Math.min(1, dt * (ok ? 12 : 18)));
          const p = held.position,
            dx = p.x - C.x,
            dz = C.z - p.z,
            brg = (Math.atan2(dx, dz) * 180) / Math.PI,
            rng = Math.hypot(dx, dz) / YD;
          ring.material.opacity = ok ? 1 : 0.68 + 0.32 * Math.sin(t * 6);
          ring.material.color.setRGB(...(ok ? [0.02, 0.3, 0.05] : [0.62, 0.05, 0.01]));
          ring.scale.setScalar(ok ? 1 : 1.12 + 0.12 * Math.sin(t * 6));
          out
            .copy(p)
            .setY(p.y + 0.12)
            .project(cam);
          ui.tag(
            `${String(Math.round((brg + 360) % 360)).padStart(3, '0')}\u00b0   ${(Math.round(rng / 50) * 50).toLocaleString('en-US')} yds`,
            '',
            (out.x * 0.5 + 0.5) * innerWidth,
            (-out.y * 0.5 + 0.5) * innerHeight,
          );
          document.getElementById('tag').dataset.n = '';
          ui.ask(ok ? 'Click' : null, 'or E: mark contact ' + (i + 1));
        },
      };
      G.chartAim = () => {
        if (!held) return null;
        const s = spot(CONTACTS[i], new THREE.Vector3());
        return [
          Math.max(-60, Math.min(60, (s.x - cur.x) / 0.00085)),
          Math.max(-60, Math.min(60, (s.z - cur.z) / 0.00085)),
        ];
      };
      const place = () => {
        hand.set(cam.position.x + 0.3, 1.3, -8.78);
        const tip = held ? held.position : cur;
        rod.position.set(tip.x + 0.004, C.y + 0.012, tip.z + 0.03);
        dir.subVectors(hand, rod.position);
        const L = dir.length();
        rod.quaternion.setFromUnitVectors(up, dir.normalize());
        stick.scale.y = L + 0.12;
        stick.position.y = (L + 0.12) / 2;
        if (B) {
          B.root.visible = true;
          B.apply({ ...B.stand, x: -1.13, y: 0.86, z: -8.3, yaw: Math.PI, lean: -0.1 });
          B.reach('R', hand, {
            pole: new THREE.Vector3(0.7, -1, 0.2),
            dir: dir
              .clone()
              .multiplyScalar(-1)
              .add(new THREE.Vector3(-0.5, 0.2, 0)),
            palm: new THREE.Vector3(-0.2, -1, 0.1),
            curl: 1.05,
          });
        }
      };
      G.control = ctl;
      G.keepAsk = true;
      ui.hud.classList.add('chart');
      /* the sign belongs to the chart now, and it gets a dark plate on the pale paper */ G.ticks.add(place);
      const note = () => {
        draw(i, i);
        ui.objective(
          `Put marker ${i + 1} on the flashing circle`,
          'Move it with the mouse or the arrow keys, then click or press E',
        );
        c.side((s) => G.say(s, ['tom_one', 'tom_two', 'tom_three'][i], { by: 'tom', far: 9, over: true, vol: 1.1 }));
      };
      B?.light(G.ship, 'command', [0, 1, -0.3]);
      try {
        while (i < 3) {
          note();
          t = 0;
          await c.until(() => k >= 1 && ok && (input.hit('Mouse0', 'KeyE', 'Space') || G.easy));
          spot(CONTACTS[i], held.position);
          tokens.push(held);
          audio.play('sfx/chalk', { vol: 0.35, dur: 0.5 });
          audio.tone({ f: 180, f2: 90, t: 0.07, vol: 0.25, type: 'triangle' });
          i++;
          draw(i);
          if (i < 3) {
            held = token(i + 1);
            held.position.copy(cur);
            scene.add(held);
          } else held = null;
          ok = false;
          await c.wait(0.12);
        }
      } finally {
        c.alive ? c.side((s) => s.tween(1.2, (q) => (G.ship.expoK = 0.5 + (ex - 0.5) * q))) : (G.ship.expoK = ex);
        G.ticks.delete(place);
        rod.visible = false;
        ring.material.opacity = 0;
        if (B) B.root.visible = false;
        G.keepAsk = false;
        ui.hud.classList.remove('chart');
        ui.ask();
        ui.tag();
        if (held) held.removeFromParent();
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
    },
  };
  return api;
}
