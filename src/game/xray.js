// Shift+M: how it is made. The running game as a wire mesh with live numbers, for the presentation.
import * as THREE from 'three';
import { ui } from './ui.js';
export function createXray(G) {
  let on = false,
    box = null,
    timer = 0;
  const was = new Map();
  // Every frame: things that appear while the view is on (people, planes, smoke) get wires as well. The sky is left out, and so is the glow, which would smear the thin lines.
  const wires = () => {
    if (G.view.bloom) G.view.bloom.enabled = false;
    G.ship.scene.traverseVisible((o) => {
      if (!o.material) return;
      for (const m of [o.material].flat())
        if (!was.has(m)) {
          was.set(m, [m.wireframe, m.visible]);
          m.wireframe = true;
          if (m.side === THREE.BackSide && (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere.radius) > 200)
            m.visible = false;
        }
    });
  };
  const n = (x) => Math.round(x).toLocaleString('en-US');
  const numbers = () => {
    const r = G.view.renderer,
      i = r.info,
      s = r.domElement;
    box.innerHTML = `<b>How it is made</b>Drawn live in the browser with Three.js, ${s.width} &times; ${s.height}, ${G.quality === 'high' ? 'High' : 'Low'}<br><i>${n(i.render.triangles + i.render.lines / 3)}</i> triangles <i>${n(i.render.calls)}</i> draw calls <i>${n(i.programs.length)}</i> shaders <i>${n(i.memory.textures)}</i> textures <i>${n(G.fps)}</i> pictures per second`;
  };
  return {
    get on() {
      return on;
    },
    update() {
      if (on) wires();
    },
    toggle() {
      on = !on;
      clearInterval(timer);
      box?.remove();
      box = null;
      if (!on) {
        for (const [m, [w, v]] of was) {
          m.wireframe = w;
          m.visible = v;
        }
        was.clear();
        G.view.fx.tint.value.setScalar(1);
        if (G.view.bloom) G.view.bloom.enabled = true;
        return;
      }
      G.view.fx.tint.value.setScalar(1.8);
      box = ui.el('<div id="made"></div>');
      ui.hud.append(box);
      numbers();
      timer = setInterval(numbers, 500);
    },
  };
}
