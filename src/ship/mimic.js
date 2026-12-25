// Faces that feel something: a mood, small restless changes, glances and speech, all on the face bones of the crew models.
// In the frame of the head bone x is up, y is forward and z is the left side.
import * as THREE from 'three';
const Z = new THREE.Vector3(0, 0, 1),
  q = new THREE.Quaternion(),
  e = new THREE.Euler(),
  { clamp } = THREE.MathUtils;
// bi, bo: inner and outer brow up. bf: frown. lt: upper lid open. ll: lower lid up. ch: cheeks. cu, co: corners of the mouth up and out. ul: upper lip. lp: lips pressed. jo: jaw open. ro: lips rounded.
const CH = ['bi', 'bo', 'bf', 'lt', 'll', 'ch', 'cu', 'co', 'ul', 'lp', 'jo', 'ro'];
export const MOODS = {
  calm: { cu: 0.14, co: 0.08, bo: 0.05 },
  happy: { cu: 0.8, co: 0.75, ch: 0.85, ll: 0.55, bo: 0.25, bi: 0.12 },
  grin: { cu: 1, co: 1.05, ch: 1.1, ll: 0.75, ul: 0.55, jo: 0.14, bo: 0.4, bi: 0.2 },
  worried: { bi: 0.95, bf: 0.65, bo: -0.15, cu: -0.5, lp: 0.3, lt: 0.2 },
  scared: { bi: 1.1, bo: 0.75, bf: 0.35, lt: 1.1, cu: -0.35, co: 0.5, jo: 0.3 },
  angry: { bi: -1, bf: 1.1, bo: 0.15, ll: 0.5, lt: -0.1, cu: -0.4, lp: 0.65, ul: 0.2 },
  focused: { bi: -0.5, bf: 0.65, ll: 0.45, lt: -0.1, lp: 0.25, cu: -0.08 },
  relief: { bi: 0.35, bo: 0.1, cu: 0.45, co: 0.32, ch: 0.4, ll: 0.32, lt: -0.12 },
  caught: { bi: 0.75, bo: 0.95, lt: 0.7, lp: 0.55, cu: -0.1 },
  sad: { bi: 1, bf: 0.45, bo: -0.55, cu: -0.8, lt: -0.35, lp: 0.2 },
  tired: { lt: -0.55, bo: -0.2, bi: 0.2, cu: -0.2, jo: 0.04 },
  surprised: { bi: 1.1, bo: 1.1, lt: 1, jo: 0.4, ro: 0.3 },
  hurt: { bi: 0.5, bf: 1.1, ll: 1, lt: -0.6, ul: 0.7, co: 0.55, cu: -0.25, jo: 0.12 },
};
export const feeling = { mood: 'calm', k: 1 }; // how everybody feels unless a person has a mood of his own (person.mood)
const NAMES =
  'MJaw MBottomLip LMouthBottom RMouthBottom MUpperLip LUpperlip RUpperlip LCaninus RCaninus LMouthCorner RMouthCorner LCheek RCheek LEyeBlinkTop REyeBlinkTop LEyeBlinkBottom REyeBlinkBottom LInnerEyebrow RInnerEyebrow LOuterEyebrow ROuterEyebrow MMiddleEyebrow LEye REye'.split(
    ' ',
  );
export function createMimic(bone, seed = Math.random() * 100) {
  const rest = {};
  for (const k of NAMES) if (bone[k]) rest[k] = { p: bone[k].position.clone(), q: bone[k].quaternion.clone() };
  const zero = () => Object.fromEntries(CH.map((c) => [c, 0])),
    now = zero(),
    tic = zero(),
    aim = zero(),
    sayT = zero(),
    say = zero();
  const life = 0.85 + ((seed * 7.3) % 1) * 0.35,
    lop = ((seed * 3.7) % 1) * 0.3 - 0.15;
  let t = seed,
    ticT = 1 + (seed % 2),
    blink = 1 + (seed % 3),
    hold = 0,
    gx = 0,
    gy = 0,
    tx = 0,
    ty = 0,
    dart = 0,
    loud = 0,
    slow = 0,
    low = 1,
    beat = 0,
    hit = 0,
    met = 0,
    near = false,
    stress = 0,
    dir = 1;
  const head = { pitch: 0, yaw: 0, roll: 0 };
  const mv = (n, up, fwd, out) => {
      const r = rest[n];
      if (r) bone[n].position.set(r.p.x + up, r.p.y + fwd, r.p.z + (n[0] === 'L' ? out : n[0] === 'R' ? -out : 0));
    },
    low3 = (n, up, fwd, out) => {
      const r = rest[n];
      if (r) bone[n].position.set(r.p.x + fwd, r.p.y - up, r.p.z + (n[0] === 'L' ? out : n[0] === 'R' ? -out : 0));
    };
  return {
    rest,
    head,
    get life() {
      return life;
    },
    // o: talking 0..1, mood, smile, brow, target (somebody to look at), eyes [x, y] = how far the eyes must still turn
    update(dt, o) {
      t += dt;
      const m = MOODS[o.mood ?? feeling.mood] ?? MOODS.calm,
        k = life * (o.mood ? 1 : feeling.k),
        calm = !o.mood && feeling.mood === 'calm',
        smile = o.smile ?? 0,
        talk = o.talking ?? 0;
      // he notices you: a quick lift of the brows, and in quiet times a smile
      if (o.target && !near) met = 1;
      near = !!o.target;
      met = Math.max(0, met - dt / 1.9);
      const flash = Math.sin(clamp((1 - met) * 5, 0, 1) * Math.PI) * (met > 0 ? 1 : 0),
        warm = calm && near ? 0.28 + 0.3 * Math.min(1, met * 2) : 0;
      // little things nobody does on purpose
      if ((ticT -= dt) < 0) {
        ticT = 1.1 + Math.random() * 3.2;
        for (const c of CH) aim[c] = 0;
        const r = Math.random();
        if (r < 0.22) aim.lp = 0.5;
        else if (r < 0.4) {
          aim.bo = 0.35;
          aim.bi = 0.2;
        } else if (r < 0.52) aim.co = 0.3 * dir;
        else if (r < 0.64) aim.bf = 0.35;
        else if (r < 0.74) {
          aim.ll = 0.35;
          aim.cu = 0.12;
        } else if (r < 0.8) aim.jo = 0.07;
        dir = Math.random() < 0.5 ? -1 : 1;
      }
      // speech: every syllable gets its own mouth, the stressed ones lift the brows and nod
      loud += (talk - loud) * (1 - Math.exp(-dt * 26));
      slow += (talk - slow) * (1 - Math.exp(-dt * 2.2));
      beat -= dt;
      if (talk > low + 0.1 && beat < 0) {
        beat = 0.1 + Math.random() * 0.07;
        const r = Math.random();
        sayT.ro = r < 0.3 ? 0.5 + Math.random() * 0.5 : 0;
        sayT.co = r > 0.55 ? 0.25 + Math.random() * 0.45 : 0;
        sayT.ul = Math.random() * 0.35;
        sayT.jo = Math.random() * 0.25;
        if (talk > 0.42 && Math.random() < 0.5) hit = 1;
      }
      low = Math.min(talk, low + dt * 1.4);
      const on = Math.min(1, slow * 5);
      sayT.lp = talk < 0.07 && on > 0.35 ? 0.8 : 0;
      hit = Math.max(0, hit - dt * 2.6);
      stress += (hit * on - stress) * Math.min(1, dt * 12);
      for (const c of CH) {
        const w =
          (m[c] ?? 0) * k * (c === 'jo' || c === 'lp' ? 1 - on : 1) +
          (MOODS.happy[c] ?? 0) * (smile * 1.15 + warm) +
          (c === 'ul' ? smile * 0.35 : 0);
        now[c] += (w - now[c]) * (1 - Math.exp(-dt * 4.2));
        tic[c] += (aim[c] * (1 - on) - tic[c]) * (1 - Math.exp(-dt * 5));
        say[c] += (sayT[c] * on - say[c]) * (1 - Math.exp(-dt * 20));
      }
      const v = (c) => now[c] + tic[c] + say[c],
        bi = v('bi') + (o.brow ?? 0) * 0.8 + flash * 0.6 + stress * 0.5,
        bo = v('bo') + (o.brow ?? 0) * 0.8 + flash * 0.75 + stress * 0.45,
        bf = v('bf'),
        cu = v('cu') - loud * 0.25,
        co = v('co') - v('ro') * 0.95,
        ro = v('ro'),
        jaw = v('jo') + loud * 0.95,
        lp = v('lp') * (1 - Math.min(1, loud * 3)),
        ul = v('ul'),
        ch = v('ch');
      // eyes wander, stay on what matters, and the lids go with them
      if ((dart -= dt) < 0) {
        const x = tx,
          y = ty;
        dart = (o.target ? 0.5 : 0.7) + Math.random() * 2.1;
        tx = o.target ? (Math.random() - 0.5) * 0.09 : (Math.random() - 0.5) * 0.55;
        ty = (Math.random() - 0.5) * (o.target ? 0.05 : 0.2);
        if (Math.abs(tx - x) + Math.abs(ty - y) > 0.24 && Math.random() < 0.5) blink = Math.min(blink, 0.05);
      }
      gx += (tx + (o.eyes?.[0] ?? 0) - gx) * Math.min(1, dt * 26);
      gy += (ty + (o.eyes?.[1] ?? 0) - gy) * Math.min(1, dt * 26);
      for (const n of ['LEye', 'REye'])
        if (rest[n])
          bone[n].quaternion
            .copy(rest[n].q)
            .multiply(q.setFromEuler(e.set(0, -clamp(gx, -0.45, 0.45), clamp(gy, -0.3, 0.3))));
      const span = v('lt') < -0.3 ? 0.26 : 0.15;
      if ((blink -= dt) < -span) blink = (v('lt') > 0.7 ? 3 : 1.7) + Math.random() * 3.4;
      const lid = blink < 0 ? Math.sin((-blink / span) * Math.PI) : 0,
        lt = v('lt'),
        ll = v('ll');
      for (const [s, a] of [
        ['L', 1 + lop],
        ['R', 1 - lop],
      ]) {
        mv(s + 'EyeBlinkTop', -0.0085 * lid + (1 - lid) * (lt > 0 ? lt * 0.0026 : lt * 0.0052) - ll * 0.0006, 0, 0);
        mv(s + 'EyeBlinkBottom', 0.0022 * lid + ll * 0.0026 * (1 - lid) - Math.max(0, lt) * 0.0006, 0, 0);
        mv(s + 'InnerEyebrow', bi * 0.0066 * a, -Math.max(0, bi) * 0.0008, -bf * 0.0042);
        mv(s + 'OuterEyebrow', bo * 0.0062 * a, 0, 0);
        mv(s + 'Cheek', ch * 0.0052, ch * 0.0022, ch * 0.0012);
        mv(s + 'Caninus', ul * 0.0036 + ch * 0.0012, ch * 0.0008, ch * 0.0012);
        mv(s + 'MouthCorner', cu * 0.0074 * a - jaw * 0.0042, -Math.max(0, co) * 0.0026 + ro * 0.003, co * 0.0066);
        mv(
          s + 'Upperlip',
          ul * 0.0036 - lp * 0.0016 + cu * 0.0012,
          ro * 0.0042 - lp * 0.0012,
          co * 0.0016 - ro * 0.0014,
        );
        low3(s + 'MouthBottom', lp * 0.0022 + cu * 0.001, ro * 0.0038 - lp * 0.001, co * 0.0022 - ro * 0.0016);
      }
      mv('MMiddleEyebrow', (bi * 0.6 - bf * 0.5) * 0.005, bf * 0.0012, 0);
      mv('MUpperLip', ul * 0.0034 - lp * 0.0018 + loud * 0.0012, ro * 0.0046 - lp * 0.0012, 0);
      low3('MBottomLip', lp * 0.0026, ro * 0.004 - lp * 0.001, 0);
      if (rest.MJaw)
        bone.MJaw.quaternion.copy(rest.MJaw.q).multiply(q.setFromAxisAngle(Z, clamp(jaw, -0.05, 1.25) * 0.185));
      // the head goes along with it
      const w = (f, p) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 2.31 + p * 2) * 0.4;
      head.pitch = -stress * 0.075 * on + w(0.7, 1) * 0.012 + w(2.1, 3) * 0.035 * on - flash * 0.05;
      head.yaw = w(0.43, 2) * 0.022 + w(1.3, 5) * 0.05 * on;
      head.roll = w(0.37, 4) * 0.018 + w(0.9, 7) * 0.05 * on + (bi > 0.6 ? 0.02 : 0) * lop * 6;
      return head;
    },
  };
}
