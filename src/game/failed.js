// When something goes wrong: the accident report. A typed form, an ink drawing of what happened,
// the commander's remark in red pen, and a stamp that allows you to hand it in again.
import { G } from './game.js';
import { boom as blast } from './boom.js';
import { audio } from './audio.js';
import { air } from './air.js';
import { finds } from './finds.js';

// ---- the drawings, put together from a few shapes (240 x 120) ----
const at = (x, y, turn, size, inside) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inside}</g>`;
const plane = (x, y, turn = 0, size = 1, more = '') =>
  at(
    x,
    y,
    turn,
    size,
    `<path d="M-55-2L-49-14Q-45-16-42-12L-37-3L-7-6Q-1-14 9-13Q17-12 19-6L41-4Q53-2 55 2Q53 7 41 8L1 10Q-29 8-55 2Z"/><path d="M-4 4Q10 9 25 4M56-14V18M3-6Q9-10 15-6"/><circle cx="-24" cy="1" r="4"/>${more}`,
  );
const wheels = '<path d="M9 10l2 8M27 9l2 9"/><circle cx="11" cy="21" r="3.4"/><circle cx="29" cy="21" r="3.4"/>';
const torpedo = (x, y, turn = 0, size = 1) =>
  at(x, y, turn, size, '<path d="M-17-3.5H9Q17 0 9 3.5H-17ZM-17-6V6M-21-4V4M-6-3.5V3.5"/>');
const fish = (x, y, size = 1) =>
  at(x, y, 0, size, '<path d="M0 0Q11-10 24 0Q11 10 0 0L-9-7V7ZM14-7l7 3"/><circle cx="17" cy="-1" r="1.3"/>');
const ship = (x, y) => `<path d="M${x} ${y}h104l-9 15h-84zM${x + 58} ${y}v-13h15v13M${x + 65} ${y - 13}v-12m-5 4h10"/>`;
const palm = (x, y, size = 1) =>
  at(
    x,
    y,
    0,
    size,
    '<path d="M0 0Q3-26 12-48M4 0Q7-26 13-48M12-48Q-4-62-16-48M12-48Q2-70-10-68M12-48Q16-70 30-68M12-48Q30-62 40-46M12-48Q26-44 30-32"/>',
  );
const isle = (x, y) => `<path d="M${x} ${y}q12-28 32-17q12-15 28 3q14 4 20 14"/>`;
const man = (x, y) =>
  `<circle cx="${x}" cy="${y - 13}" r="2.6"/><path d="M${x} ${y - 10}v6l-3 5m3-5l3 5M${x - 6} ${y - 14}l6 5l6-6"/>`;
const wave = (y, x = 0, n = 16) => `<path d="M${x} ${y}q7.5-7 15 0${'t15 0'.repeat(n - 1)}"/>`;
const ground = (y, w = 228) => {
  let d = `M6 ${y}H${w}`;
  for (let x = 20; x < w; x += 24) d += `M${x} ${y}l-7 7`;
  return `<path d="${d}"/>`;
};
const dash = (d) => `<path class="dash" d="${d}"/>`;
const above = (y, inside) =>
  `<clipPath id="dry"><rect width="240" height="${y}"/></clipPath><g clip-path="url(#dry)">${inside}</g>`;
const bubbles = (x, y) =>
  `<circle cx="${x - 8}" cy="${y}" r="3"/><circle cx="${x + 5}" cy="${y + 8}" r="4"/><circle cx="${x - 2}" cy="${y + 19}" r="2.4"/>`;
const word = (x, y, t) => `<text x="${x}" y="${y}">${t}</text>`;

// ---- what can go wrong ----
const FORMS = {
  dive: {
    cause: 'The Pacific Ocean. It was right there.',
    remarks: [
      'With driving like this, who gave you a driver’s licence?',
      'It is a Spitfire, not a submarine.',
      'Next time, at least wind up the window first.',
    ],
    tip: 'S pulls the nose up. Close to the water, let go of W.',
    art: above(63, plane(120, 58, 98, 0.95)) + wave(64) + wave(75, 30, 12) + bubbles(120, 88),
  },
  shot: {
    cause: 'Several new holes, none of them planned.',
    remarks: [
      'You are allowed to dodge, you know.',
      'We painted that aeroplane only last week.',
      'Moving targets are harder to hit. Please move.',
    ],
    tip: 'Turn hard with A and D when they are behind you.',
    art:
      plane(112, 66, 9, 1.15) +
      '<path d="M176 60q12-12 4-24t8-24M184 66q16-10 10-22t10-20"/><circle cx="84" cy="62" r="3"/><circle cx="104" cy="70" r="3"/><circle cx="135" cy="66" r="3"/><path d="M80 58l-5-5M108 74l5 5M139 62l5-5"/>',
  },
  sea: {
    cause: 'The Pacific Ocean, a little short of the island.',
    remarks: [
      'And who, exactly, gave you a driver’s licence?',
      'Dry land. We had agreed on dry land.',
      'The fish would like their reef back.',
    ],
    tip: 'Hold S to keep the nose up, and stay in the green circle.',
    art: above(75, plane(70, 72, 98, 0.8)) + wave(76) + isle(148, 72) + palm(196, 57, 0.5) + bubbles(70, 94),
  },
  hard: {
    cause: 'Gravity. It works every time.',
    remarks: [
      'I have seen pianos land softer.',
      'The wheels go under the aeroplane, not through it.',
      'They felt that one in Australia.',
    ],
    tip: 'Slow down with Ctrl, then raise the nose with S just before the wheels touch.',
    art:
      ground(94) +
      plane(118, 82, 5, 1.1) +
      '<circle cx="34" cy="89" r="4.5"/><circle cx="212" cy="89" r="4.5"/><path d="M22 84l-9-3M22 90l-11 0M224 84l7-3M96 58l-6-14M120 54v-15M144 58l6-14"/>',
  },
  bank: {
    cause: 'One wing arrived before the other.',
    remarks: ['You parked it like a bicycle.', 'A wing is not a kickstand.'],
    tip: 'Level the wings with A and D before you touch down.',
    art:
      ground(94) +
      '<path d="M46 92Q112 74 118 58Q140 34 196 30Q148 50 134 66Q118 86 46 92Z"/><circle cx="126" cy="62" r="13"/><path d="M126 36V88M118 50l-10-16"/><path d="M40 84l-10-6M36 90l-14-1M48 80l-5-11"/>',
  },
  nose: {
    cause: 'Propeller used as a shovel.',
    remarks: ['We had not planned to grow potatoes here.', 'Wheels first, nose later. Better still: never.'],
    tip: 'Hold S and raise the nose before the wheels touch.',
    art:
      above(95, plane(116, 58, 50, 1.05)) +
      ground(95) +
      '<path d="M136 95q6-12 14-6M160 95q8-14 18-3M128 80l-9-8M176 82l10-7"/>',
  },
  off: {
    cause: 'A palm tree, minding its own business.',
    remarks: ['The long, flat, empty thing is the runway.', 'The tree had the right of way.'],
    tip: 'Follow the green circle. A and D bring you back to the middle.',
    art: ground(100) + palm(128, 100, 1.15) + plane(116, 44, -17, 0.95) + '<path d="M70 78q6 5 12 0M170 86q6 5 12 0"/>',
  },
  long: {
    cause: 'Ran out of island.',
    remarks: ['It is an island. They end.', 'The beginning of the runway is usually at the beginning.'],
    tip: 'Touch down earlier. Ctrl slows you down.',
    art:
      '<path d="M4 66H112q8 2 10 14l5 20M20 66l-7 7M44 66l-7 7M68 66l-7 7M92 66l-7 7"/>' +
      above(93, plane(162, 72, 58, 0.85)) +
      wave(95, 126, 7) +
      palm(26, 66, 0.7),
  },
  wide: {
    cause: 'Flew past an entire island.',
    remarks: [
      'You are the radar officer. Finding things is the whole job.',
      'It is the only island for two hundred miles.',
    ],
    tip: 'Turn towards the green circle.',
    art: isle(18, 88) + palm(50, 70, 0.55) + wave(90) + dash('M8 34Q100 6 176 38') + plane(200, 46, 14, 0.55),
  },
  over: {
    cause: 'A beautiful fly-past. No landing.',
    remarks: ['The ground crew waved. You did not stop.', 'Very pretty. Now the same with the wheels on the ground.'],
    tip: 'Follow the green circle down to the runway.',
    art: ground(94) + man(96, 93) + man(116, 93) + man(136, 93) + dash('M6 46Q90 14 172 24') + plane(200, 24, -6, 0.55),
  },
  fast: {
    cause: 'Landed three times in one go.',
    remarks: ['This is a landing, not a visit.', 'The runway is not a trampoline.'],
    tip: 'Hold Ctrl to slow down before the wheels touch.',
    art:
      ground(94) +
      dash('M8 34Q34 92 50 92Q78 30 108 92Q130 52 152 92Q168 70 186 52') +
      plane(200, 40, -30, 0.55, wheels),
  },
  late: {
    cause: 'Came home with the torpedo.',
    remarks: ['It is meant to be thrown, not kept.', 'No souvenirs until the war is over.'],
    tip: 'Press Space the moment it says so.',
    art: ship(14, 78) + wave(96) + plane(170, 34, -5, 0.85) + torpedo(172, 49, -5, 1.1),
  },
  lost: {
    cause: 'Attacked an empty piece of ocean.',
    remarks: ['Eight hundred feet of steel, and you lost it.', 'Eyes on radar, Lieutenant. It is in the title.'],
    tip: 'Turn towards the red marker.',
    art: ship(8, 80) + wave(98) + plane(184, 44, 0, 0.75) + word(222, 28, '?') + word(60, 48, '!'),
  },
  aim: {
    cause: 'Aimed at nothing in particular.',
    remarks: ['She is the large grey one with the flag.', 'It helps to look at the target first.'],
    tip: 'Point the nose at her, low over the water.',
    art: ship(122, 78) + wave(96) + plane(44, 52, -20, 0.6) + dash('M76 40L150 10') + word(154, 14, '?'),
  },
  high: {
    cause: 'Torpedo offered from the third floor.',
    remarks: ['It wants to swim. It cannot fly.', 'Lower. The seagulls are complaining.'],
    tip: 'Get down close to the water: W lowers the nose.',
    art:
      plane(66, 22, 0, 0.7) +
      torpedo(104, 60, 66, 1.1) +
      wave(98) +
      '<path d="M22 24V88M17 30l5-7 5 7M17 82l5 7 5-7M150 40q6-7 12 0q6-7 12 0M184 56q6-7 12 0q6-7 12 0M160 70q6-7 12 0q6-7 12 0"/>',
  },
  miss: {
    cause: 'Frightened a school of fish.',
    remarks: [
      'The carrier is fine. The fish have asked for your name.',
      'Somewhere out there a whale is writing a complaint.',
    ],
    tip: 'Fly straight at her side and wait for the word Space.',
    art:
      ship(6, 34) +
      wave(52) +
      dash('M20 80H112') +
      torpedo(136, 80, 0, 1.2) +
      fish(176, 70) +
      fish(192, 92, 0.9) +
      fish(66, 98, 0.8),
  },
};
const PILOT = ['You', 'You again', 'You, for the third time', 'Guess', 'We have stopped asking'];
const AEROPLANE = [
  'Spitfire PL-S, nearly new',
  'Spitfire PL-S, repaired',
  'Spitfire PL-S, mostly glue by now',
  'Spitfire PL-S, the last one. Really.',
];

const paper = document.createElement('section');
paper.id = 'report';
document.body.append(paper);
const times = {};
let total = 0;

// Shows the report. The world stands still meanwhile, so everything in here runs on the clock on the wall.
export function failed(kind) {
  const form = FORMS[kind] ?? FORMS.dive,
    n = (times[kind] = (times[kind] ?? -1) + 1),
    pick = (list, i) => list[Math.min(i, list.length - 1)];
  return read(`<article>
    <header><b>U.S.S. Resolute</b><span>Accident report No. ${++total}</span></header>
    <div class="facts"><dl><dt>Pilot</dt><dd>${pick(PILOT, total - 1)}</dd><dt>Aircraft</dt><dd>${pick(AEROPLANE, total - 1)}</dd><dt>Cause</dt><dd>${form.cause}</dd></dl>
    <figure><svg viewBox="0 0 240 120">${form.art}</svg><figcaption>Fig. ${total}</figcaption></figure></div>
    <blockquote>${form.remarks[n % form.remarks.length]}<cite>Cmdr. Özkan</cite></blockquote>
    <div class="stamp">Incomplete<small>may be handed in again</small></div>
    <footer><span>${form.tip}</span><span class="go"><kbd>Space</kbd> Try again</span></footer></article>`);
}
// At the very end: what the commander thinks of your day.
export function fitness() {
  const { pets } = G.life,
    coffee = !!G.served,
    marks = coffee + (pets > 0) + (total ? total < 3 : 2),
    grade = ['C', 'C+', 'B', 'A&minus;', 'A'][marks],
    remark = !coffee
      ? 'Good flying. Where is my coffee?'
      : total > 2
        ? 'We are still counting the aeroplanes.'
        : total
          ? 'Good work. The aeroplanes come out of your pay.'
          : pets
            ? 'Nothing to add. Do not let it go to your head.'
            : 'Good work. The cat disagrees.',
    minutes = Math.max(1, Math.round(G.time / 60)),
    extra = finds();
  return read(
    `<article>
    <header><b>U.S.S. Resolute</b><span>Officer's fitness report</span></header>
    <div class="facts"><dl><dt>Coffee</dt><dd>${coffee ? 'Delivered, still warm' : 'Missing in action'}</dd><dt>Aircraft</dt><dd>${total + 1} borrowed, 1 returned</dd><dt>Ship's cat</dt><dd>${pets ? `Petted${pets > 1 ? `, ${pets} times` : ''}` : 'Not petted. He has noticed.'}</dd><dt>On watch</dt><dd>${minutes} minute${minutes > 1 ? 's' : ''}</dd><dt>Off the record</dt><dd>${extra.n} of ${extra.all} things found${extra.next ? `. Never noticed: ${extra.next}` : '. Nothing escapes you.'}</dd></dl>
    <figure><svg viewBox="0 0 240 120">${CAT}</svg><figcaption>Fig. ${total + 1}: officer on watch</figcaption></figure></div>
    <blockquote>${remark}<cite>Cmdr. Özkan</cite></blockquote>
    <div class="stamp">Grade ${grade}<small>${marks > 1 ? 'fit for duty' : 'fit for coffee duty'}</small></div>
    <footer><span>Thank you for playing.</span><span class="go"><kbd>Space</kbd> Back to the title</span></footer></article>`,
    { quiet: false, alone: 45 },
  );
}
const CAT =
  ground(104) +
  '<path d="M52 103Q34 98 38 74Q46 44 92 42Q138 42 150 74Q156 96 140 103Z"/><path d="M118 103Q104 98 104 82Q106 62 128 60L132 48L141 59Q150 58 156 60L166 50L168 64Q178 76 172 90Q164 104 142 103Z"/><path d="M126 82q5 5 10 0M150 82q5 5 10 0M141 90h5l-2.5 3zM136 94l-22-3M136 97l-21 4M152 94l22-3M152 97l21 4"/><path d="M40 92Q30 108 60 108H112Q120 104 112 100M70 46q-3 12 2 22M88 43q-4 12 1 24M106 44q-4 9-1 18"/><path d="M182 40h11l-11 13h11M200 22h14l-14 16h14M220 4h13l-13 14h13"/>';

// Puts a sheet of paper on the table and waits until somebody takes it away.
function read(html, { quiet = true, alone: seconds = 0 } = {}) {
  paper.innerHTML = html;
  paper.className = 'on';
  G.hold = true;
  audio.hush(quiet);
  audio.play('sfx/paper', { vol: 0.8, to: 'ui' });
  const stamp = setTimeout(() => {
    audio.noise({ t: 0.09, f: 420, f2: 120, vol: 0.7, attack: 0.001, to: 'ui' });
    audio.noise({ t: 0.2, f: 150, f2: 60, vol: 0.8, attack: 0.002, to: 'ui' });
  }, 1750);
  return new Promise((ok) => {
    const since = performance.now();
    let open = true;
    const close = () => {
      if (!open) return;
      open = false;
      removeEventListener('keydown', press);
      removeEventListener('mousedown', press);
      clearTimeout(stamp);
      clearTimeout(alone);
      paper.className = '';
      G.hold = false;
      audio.hush(false);
      audio.play('sfx/paper', { vol: 0.5, rate: 1.25, to: 'ui' });
      ok();
    };
    // Whoever crashed was still holding the trigger: the first second does not count.
    const press = (e) => {
      if (G.paused || e.repeat || performance.now() - since < 1000) return;
      if (e.type === 'mousedown' || /^(Space|Enter|NumpadEnter|KeyE)$/.test(e.code)) close();
    };
    const alone = setTimeout(() => (G.easy || seconds) && close(), (seconds || 5) * 1000);
    addEventListener('keydown', press);
    addEventListener('mousedown', press);
    G.cleaners.push(close);
  });
}

// The plane is gone: she touched the sea, or took one round too many. In the fight the chapter begins again, elsewhere air.again() puts her back into the sky.
export async function lost(kind) {
  const again = air.again,
    fx = G.view.fx,
    { me } = air;
  if (!again || !air.free || G.hold || G.easy) return;
  air.again = null;
  air.free = false;
  let gone = false;
  G.cleaners.push(() => (gone = true));
  const dim = (to, seconds) =>
    new Promise((ok) => {
      const from = fx.fade.value,
        t0 = performance.now(),
        f = () => {
          const k = Math.min(1, (performance.now() - t0) / (seconds * 1000));
          if (gone) return ok();
          fx.fade.value = from + (to - from) * k;
          if (k < 1) requestAnimationFrame(f);
          else ok();
        };
      f();
    });
  G.shake(2);
  fx.white.value = kind === 'dive' ? 0.55 : 0.8;
  if (kind === 'dive') {
    audio.play('sfx/splash', { vol: 1.2, rate: 0.8 });
    G.fx.emit('spray', me.pos, [0, 12, 0], { n: 40, size: 3.4, spread: 7, a: 0.85, color: [0.9, 0.95, 0.96] });
  } else blast(null, { kind: 'air', size: 1.4, vol: 1.1 });
  await dim(1, kind === 'dive' ? 0.22 : 0.5);
  if (gone) return;
  if (again === 'chapter') {
    // the whole chapter again, from its beginning
    air.deaths = (air.deaths ?? 0) + 1;
    await failed(kind);
    if (!gone) G.chapters.go(0, true);
    return;
  }
  again();
  air.wound = air.insist = air.hurt = 0;
  air.holes = []; /* a new canopy */
  air.tough = (air.tough ?? TOUGH) + 14; /* whoever goes down once is harder to hit the next time */
  await failed(kind);
  if (gone) return;
  air.again = again;
  air.free = true;
  await dim(0, 0.8);
}
export const TOUGH = 24;
G.failed = failed; // every report can be looked at from the console: G.failed(G.reports[3])
G.reports = Object.keys(FORMS);
