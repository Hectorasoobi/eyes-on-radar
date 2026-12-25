// Flying without a mouse. On many laptops the touchpad goes dead while a key is held down, so nobody can aim with it.
// Whoever lets go of the keys is flown towards the target by the instructor; then only the trigger is left to pull.
import { G } from './game.js';
import { air, lead, V, clamp } from './air.js';

const STICK = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const FAIR = new Set(['run', 'pass', 'free']); // enemies that are ours to shoot at
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  point = V(0, 0, 0),
  way = V(0, 0, 0);
let noMouse = 0,
  noKeys = 0; // for how many seconds now

// Where should she fly? To the enemy who is easiest to reach, or else to the marker. On the torpedo run only the ship counts.
function goal() {
  const { me } = air,
    marker = air.beacon?.o.visible === false && !air.drop ? null : air.beacon?.pos;
  if (air.drop) return marker;
  let best = null,
    least = Infinity;
  for (const f of air.foes) {
    if (f.dead || f.unseen || !FAIR.has(f.kind)) continue;
    lead(me.pos, f, way).sub(me.pos);
    const far = way.length(),
      effort = Math.acos(clamp(way.dot(me.fwd) / far, -1, 1)) + far / 900;
    if (effort < least) {
      least = effort;
      best = f;
    }
  }
  if (!best) return marker;
  // he is good, but he is not a machine: his aim wanders around the target
  const t = G.time;
  return lead(me.pos, best, point).add(
    way.set(Math.sin(t * 1.1) * 9, Math.sin(t * 1.7 + 1) * 7, Math.cos(t * 1.1) * 9),
  );
}

export const byKeys = () => noMouse > 6; // this player does not use a mouse
export function follow(dt) {
  const { input } = G,
    { me } = air;
  noMouse = Math.abs(input.dx) + Math.abs(input.dy) > 1 ? 0 : noMouse + dt;
  noKeys = input.held(...STICK) ? 0 : noKeys + dt;
  if (air.free === false || input.held('KeyC') || noMouse < 1.6 || noKeys < 0.2) return;
  const p = goal();
  if (!p) return;
  const x = p.x - me.pos.x,
    z = p.z - me.pos.z,
    yaw = Math.atan2(-x, -z);
  const pitch = air.drop
    ? clamp((25 - me.alt) * 0.0032, -0.075, 0.05)
    : clamp(Math.atan2(p.y - me.pos.y, Math.hypot(x, z)), -0.5, 0.6);
  const k = 1 - Math.exp(-dt * 2.4 * clamp((noMouse - 1.6) / 1.5, 0, 1));
  air.yaw += wrap(yaw - air.yaw) * k;
  air.pitch += (pitch - air.pitch) * k;
}
