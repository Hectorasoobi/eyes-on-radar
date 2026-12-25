// Walking on several decks: rooms, doorways and ladders are areas with a height; furniture is boxes with a height range.
import { FLOORS, LADDERS, DOORS } from './plan.js';
import solids from './solids.json';
export const EYE = 1.66,
  R = 0.27;
const PAD = 0.2;
export const blocks = new Map(); // moving obstacles: id -> [x0, x1, z0, z1, y0, y1]
export const people = new Set(); // things with .position the player walks around
const span = (l) => [Math.min(l.z0, l.z1), Math.max(l.z0, l.z1)];
export const onLadder = (x, z, y) =>
  LADDERS.find((l) => {
    const [a, b] = span(l),
      t = (z - l.z0) / (l.z1 - l.z0);
    return (
      Math.abs(x - l.x) < l.w / 2 + 0.1 && z > a - 0.05 && z < b + 0.05 && Math.abs(l.y0 + (l.y1 - l.y0) * t - y) < 0.7
    );
  });
// Height of the deck closest to y at a point, or null.
export function ground(x, z, y, tol = 0.6) {
  let best = null,
    bd = tol;
  const hit = (h) => {
    const d = Math.abs(h - y);
    if (d < bd) {
      bd = d;
      best = h;
    }
  };
  for (const l of LADDERS) {
    const [a, b] = span(l);
    if (Math.abs(x - l.x) < l.w / 2 + 0.02 && z > a - 0.03 && z < b + 0.03) {
      const h = l.y0 + (l.y1 - l.y0) * clamp01((z - l.z0) / (l.z1 - l.z0));
      if (Math.abs(h - y) < 0.45) return h;
    }
  } // treads win over the deck below them
  for (const f of FLOORS) if (x > f.x[0] && x < f.x[1] && z > f.z[0] && z < f.z[1]) hit(f.y);
  for (const d of DOORS) {
    const [a, b] = d.axis === 'x' ? [x, z] : [z, x];
    if (Math.abs(a - d.at) < 0.4 && Math.abs(b - d.c) < d.w / 2) hit(d.y);
  }
  return best;
}
const clamp01 = (t) => Math.max(0, Math.min(1, t)),
  RING = [1, 2 / 3, 1 / 3].flatMap((r) =>
    Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * R * r, Math.sin((i * Math.PI) / 4) * R * r]),
  ); // three rings: the wall between two rooms is only 10 cm thick, and one ring could step over it
const boxHit = ([x0, x1, z0, z1, y0, y1], x, z, h, tall, pad) =>
  h + tall > y0 && h + 0.1 < y1 && x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad;
// Can someone stand at x, z near height y? Returns the deck height or null.
export function stand(x, z, y, tall = 1.55) {
  const h = ground(x, z, y);
  if (h === null) return null;
  const side = onLadder(x, z, h) ? 0.45 : 1; // the steps are narrow, so shoulders may hang over their edge
  for (const [dx, dz] of RING) if (ground(x + dx * side, z + dz, h, 0.8) === null) return null;
  for (const s of solids) if (boxHit(s, x, z, h, tall, PAD)) return null;
  for (const s of blocks.values()) if (boxHit(s, x, z, h, tall, PAD)) return null;
  return h;
}
// Someone who ended up a little inside the edge of a thing (after leaning over the desk, say) steps out of it by himself: otherwise no key would move him.
export function stepOut(pos, tall) {
  if (stand(pos.x, pos.z, pos.y, tall) !== null) return;
  for (let r = 0.02; r < 0.3; r += 0.02)
    for (let i = 0; i < 16; i++) {
      const x = pos.x + Math.cos((i * Math.PI) / 8) * r,
        z = pos.z + Math.sin((i * Math.PI) / 8) * r,
        h = stand(x, z, pos.y, tall);
      if (h !== null) {
        pos.x = x;
        pos.z = z;
        pos.y = h;
        return;
      }
    }
}
// Moves pos by dx, dz with sliding along walls; pos.y follows the deck. Returns true if it moved.
export function walk(pos, dx, dz, tall) {
  if (dx || dz) stepOut(pos, tall);
  const ox = pos.x,
    oz = pos.z,
    lad = onLadder(pos.x, pos.z, pos.y);
  if (lad) pos.off = lad;
  else if (
    pos.off &&
    Math.hypot(
      pos.x - pos.off.x,
      pos.z - (Math.abs(pos.y - pos.off.y0) < Math.abs(pos.y - pos.off.y1) ? pos.off.z0 : pos.off.z1),
    ) > 1.3
  )
    pos.off = null;
  /* a ladder you have just left does not pull you back */ if (
    lad &&
    Math.abs(pos.y - lad.y0) < 0.45 &&
    Math.abs(dx) > Math.abs(dz) * 0.5
  ) {
    /* on the lowest steps one can still step off to the side */
  } else if (lad)
    dx = dx * 0.35 + (lad.x - pos.x) * Math.min(1, Math.abs(dz) * 5 + (Math.abs(dz) > 1e-5 ? 0.04 : 0)); // ladders guide you to their middle
  else {
    // walking towards the foot or the head of a ladder: line up with it
    const l = LADDERS.find((q) => {
      if (q === pos.off) return false;
      const foot = Math.abs(pos.y - q.y0) < 0.3;
      if (!foot && Math.abs(pos.y - q.y1) > 0.3) return false;
      const e = foot ? q.z0 : q.z1,
        s = Math.sign(foot ? q.z1 - q.z0 : q.z0 - q.z1),
        left = (e - pos.z) * s;
      return (
        left > -0.05 &&
        left < 0.7 &&
        dz * s > Math.abs(dx) * 0.6 &&
        Math.abs(pos.x - q.x) < q.w / 2 + 0.25 &&
        !(
          dx * (pos.x - q.x) > 0 &&
          Math.abs(dx) > Math.abs(dz) * 0.3 &&
          Math.abs(pos.x + dx * Math.max(0, left / Math.abs(dz || 1e-6)) - q.x) > q.w / 2 - 0.12
        )
      ); /* whoever runs past it at an angle is left alone */
    });
    if (l) dx = dx * 0.5 + (l.x - pos.x) * Math.min(1, Math.abs(dz) * 5 + 0.03);
    else
      for (const d of DOORS) {
        // brushing a door frame: slip past it instead of stopping
        const along = d.axis === 'x',
          a = (along ? pos.x : pos.z) - d.at,
          b = (along ? pos.z : pos.x) - d.c,
          go = along ? dx : dz,
          free = d.w / 2 - R - 0.03;
        if (
          Math.abs(d.y - pos.y) > 0.4 ||
          Math.abs(a) > 0.75 ||
          a * go > 0 ||
          Math.abs(b) < free ||
          Math.abs(b) > d.w / 2 + 0.16
        )
          continue;
        const pull = -Math.sign(b) * Math.min(Math.abs(b) - free, Math.abs(go) * 0.8 + 0.002);
        if (along) dz += pull;
        else dx += pull;
        break;
      }
  }
  let h = stand(pos.x + dx, pos.z + dz, pos.y, tall);
  if (h !== null) {
    pos.x += dx;
    pos.z += dz;
    pos.y = h;
  } else {
    if ((h = stand(pos.x + dx, pos.z, pos.y, tall)) !== null) {
      pos.x += dx;
      pos.y = h;
    }
    if ((h = stand(pos.x, pos.z + dz, pos.y, tall)) !== null) {
      pos.z += dz;
      pos.y = h;
    }
  }
  for (const c of people) {
    const p = c.position;
    if (Math.abs(p.y - pos.y) > 1.2) continue;
    const x = pos.x - p.x,
      z = pos.z - p.z,
      d = Math.hypot(x, z) || 0.001,
      r = c.radius ?? 0.45;
    if (d < r) {
      const k = (r - d) / d,
        X = pos.x + x * k,
        Z = pos.z + z * k;
      if ((h = stand(X, pos.z, pos.y, tall)) !== null) {
        pos.x = X;
        pos.y = h;
      }
      if ((h = stand(pos.x, Z, pos.y, tall)) !== null) {
        pos.z = Z;
        pos.y = h;
      }
    }
  }
  return Math.abs(pos.x - ox) + Math.abs(pos.z - oz) > 1e-5;
}
export const roomAt = (p) => {
  let best = 'isl',
    bd = 1e9;
  for (const f of FLOORS) {
    const dx = Math.max(f.x[0] - p.x, 0, p.x - f.x[1]),
      dz = Math.max(f.z[0] - p.z, 0, p.z - f.z[1]),
      d = dx + dz + Math.abs(f.y - p.y) * 0.8;
    if (d < bd) {
      bd = d;
      best = f.id;
    }
  }
  return best;
};
export const doorSill = (p) =>
  DOORS.reduce((m, d) => {
    if (Math.abs(d.y - p.y) > 0.7) return m;
    const a = Math.abs((d.axis === 'x' ? p.x : p.z) - d.at),
      b = Math.abs((d.axis === 'x' ? p.z : p.x) - d.c),
      t = Math.max(0, Math.min(1, (0.42 - a) / 0.26));
    return b < d.w / 2 ? Math.max(m, d.sill * t * t * (3 - 2 * t)) : m;
  }, 0);
