// Pictures for the walls of the cabin and the mess: a chart for telling planes apart, snapshots from home, a pennant and
// the rules of the ice-cream counter. Run by hand: node tools/ship/keepsakes.mjs
import sharp from 'sharp';

const OUT = 'public/textures/ship';
const T = (x, y, t, o = {}) =>
  `<text x="${x}" y="${y}" font-family="${o.f || 'Georgia'}" font-size="${o.s || 20}" fill="${o.c || '#2a2620'}" text-anchor="${o.a || 'middle'}" ${o.b === false ? '' : 'font-weight="bold"'} ${o.l ? `letter-spacing="${o.l}"` : ''} ${o.r ? `transform="rotate(${o.r} ${x} ${y})"` : ''}>${t}</text>`;
const worn = `<defs><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.013 0.017" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 0.26  0 0 0 0 0.18  0 0 0 0 0.08  0 0 0 0.5 -0.2"/></filter></defs>`;
const save = (n, w, h, body, q = 82) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}${worn}<rect width="${w}" height="${h}" filter="url(#n)" opacity=".55"/></svg>`,
    ),
  )
    .webp({ quality: q })
    .toFile(`${OUT}/${n}.webp`);

// How to tell friends from enemies, and both from birds.
{
  const ink = '#1d2733',
    plane = {
      wildcat: `<path d="M-9 -54Q0 -66 9 -54L12 -30L82 -27V-1L12 5L7 46L28 52V63H-28V52L-7 46L-12 5L-82 -1V-27L-12 -30Z"/>`,
      spitfire: `<path d="M0 -76Q9 -60 9 -22L4 60H-4L-9 -22Q-9 -60 0 -76Z"/><ellipse cy="-12" rx="86" ry="17"/><ellipse cy="55" rx="28" ry="9"/>`,
      zero: `<path d="M0 -62Q12 -56 11 -20L5 64H-5L-11 -20Q-12 -56 0 -62Z"/><path d="M-92 -7Q-95 -17 -82 -20L-8 -33H8L82 -20Q95 -17 92 -7L8 3H-8Z"/><path d="M-32 55Q-31 47 -22 46H22Q31 47 32 55L22 61H-22Z"/>`,
      gull: `<path d="M0 -14Q-26 -46 -88 -20Q-46 -22 -17 6L-7 32L0 25L7 32L17 6Q46 -22 88 -20Q26 -46 0 -14Z"/>`,
    };
  let o =
    `<rect width="512" height="716" fill="#e6dcc0"/><rect width="512" height="104" fill="${ink}"/>` +
    T(256, 52, 'KNOW YOUR PLANES', { s: 40, c: '#f0e4c4', l: 2 }) +
    T(256, 84, 'WHEN IN DOUBT, LOOK AGAIN', { s: 18, c: '#e2a94e', l: 3 });
  [
    ['wildcat', 'WILDCAT', 'Ours.'],
    ['spitfire', 'SPITFIRE', 'Also ours. Be polite.'],
    ['zero', 'ZERO', 'Not ours.'],
    ['gull', 'SEAGULL', 'Do not shoot. Again.'],
  ].forEach(([k, name, note], i) => {
    const x = 134 + (i % 2) * 244,
      y = 208 + (i >> 1) * 270;
    o +=
      `<rect x="${x - 112}" y="${y - 90}" width="224" height="248" fill="none" stroke="${ink}" stroke-width="3"/>` +
      `<g transform="translate(${x} ${y})" fill="${k === 'zero' ? '#a5321f' : ink}">${plane[k]}</g>` +
      T(x, y + 108, name, { s: 27, l: 2 }) +
      T(x, y + 138, note, { s: 18, b: false, c: '#5a4c34' });
  });
  o +=
    T(434, 410, 'sorry!', { s: 25, f: 'Segoe Script', c: '#a5321f', r: -14 }) +
    T(446, 436, 'R. Carter', { s: 17, f: 'Segoe Script', c: '#a5321f', r: -14 }) +
    T(256, 700, 'U.S.S. RESOLUTE  ·  GUNNERY', { s: 17, l: 3, c: '#5a4c34' });
  await save('spotter', 512, 716, o);
}

// Four snapshots on one sheet: a postcard, two friends and a car, a dog, a very young ship's cat.
{
  const card = (i, bg, art, text, dark) => {
    const x = (i % 2) * 256,
      y = (i >> 1) * 256;
    return `<svg x="${x}" y="${y}" width="256" height="256"><rect width="256" height="256" fill="#ece4cf"/><svg x="14" y="14" width="228" height="188" viewBox="0 0 228 188"><rect width="228" height="188" fill="${bg}"/>${art}</svg>${T(128, 234, text, { s: 21, f: 'Segoe Script', b: false, c: dark ?? '#3a2f22' })}</svg>`;
  };
  const man = (x, h, k) =>
    `<g transform="translate(${x} 170) scale(${h / 100})" fill="${k}"><circle cy="-92" r="9"/><path d="M-9 -95Q-10 -104 0 -104Q10 -104 9 -95Z" fill="#1c1510"/><path d="M-15 -80H15L17 -40H9L8 0H1V-38H-1V0H-8L-9 -40H-17Z"/></g>`;
  await save(
    'snaps',
    512,
    512,
    card(
      0,
      '#eba96a',
      `<rect y="96" width="228" height="92" fill="#2f6f86"/><circle cx="58" cy="78" r="24" fill="#f7dc9a"/><path d="M0 104H228" stroke="#f7dc9a" stroke-width="3" stroke-dasharray="30 9" opacity=".6"/><path d="M228 118L176 112L128 122L112 146L88 188H228Z" fill="#5a4a34"/>` +
        [0, 1, 2, 3, 4, 5]
          .map(
            (k) =>
              `<path d="M${154 + k * 1.2} ${116 - k * 15}H${190 - k * 1.2}L${189 - k * 1.2} ${101 - k * 15}H${155 + k * 1.2}Z" fill="${k % 2 ? '#f4efe2' : '#1f2328'}"/>`,
          )
          .join('') +
        `<rect x="160" y="12" width="24" height="15" fill="#f4efe2"/><path d="M157 12H187L172 1Z" fill="#a5321f"/><path d="M160 20L34 4L34 34Z" fill="#fff1c4" opacity=".55"/>`,
      'Greetings from Şile',
    ) +
      card(
        1,
        '#cdb98d',
        `<rect y="132" width="228" height="56" fill="#a08a5e"/><path d="M96 148Q98 118 128 116L142 92H188L204 118Q222 120 222 148Z" fill="#4c3d2a"/><circle cx="124" cy="150" r="17" fill="#241c13"/><circle cx="196" cy="150" r="17" fill="#241c13"/><path d="M148 98H164V114H140Z M170 98H184L194 114H170Z" fill="#d8c79c"/>` +
          man(44, 100, '#574733') +
          man(78, 104, '#7b6747') +
          `<path d="M40 92Q62 82 84 92" stroke="#574733" stroke-width="8" fill="none"/>`,
        "summer '39",
      ) +
      card(
        2,
        '#d3c096',
        `<rect y="126" width="228" height="62" fill="#8f7b52"/><path d="M0 30H60V126H0Z" fill="#b7a274"/><path d="M14 52H44V126H14Z" fill="#6d5b3b"/><path d="M88 160Q84 116 108 108L112 76Q108 58 118 48L128 60Q146 56 150 66L170 74Q172 86 152 88L148 108Q160 130 152 160H138L134 134L120 160Z" fill="#33291b"/><path d="M90 150Q70 146 66 124" stroke="#33291b" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="139" cy="69" r="2.6" fill="#e9dcbb"/>`,
        'He misses you too',
      ) +
      card(
        3,
        '#8fa39a',
        `<rect y="140" width="228" height="48" fill="#5b6d66"/><path d="M70 188Q62 128 114 122Q166 128 158 188Z" fill="#9a7650"/><circle cx="114" cy="96" r="40" fill="#a98359"/><path d="M58 88Q58 40 114 38Q170 40 170 88Q114 70 58 88Z" fill="#4d5a43"/><path d="M52 90Q114 66 176 90L172 98Q114 78 56 98Z" fill="#3d4936"/><circle cx="99" cy="101" r="6" fill="#1d1712"/><circle cx="129" cy="101" r="6" fill="#1d1712"/><path d="M109 113H119L114 119Z" fill="#8a4a40"/><path d="M92 118L58 112M92 122L60 126M136 118L170 112M136 122L168 126" stroke="#efe6d2" stroke-width="1.6"/>`,
        'Radar, first watch',
      ),
  );
}

// A felt pennant. The triangle is cut out by the geometry.
await save(
  'pennant',
  640,
  288,
  `<rect width="640" height="288" fill="#22314d"/><rect width="34" height="288" fill="#d8a24c"/>` +
    [...'RESOLUTE']
      .reduce(
        ([x, out], ch, i) => {
          const s = 124 - i * 11;
          return [x + s * 0.73, out + T(x + s * 0.36, 144 + s * 0.35, ch, { s, c: '#eadfbf' })];
        },
        [48, ''],
      )
      .at(-1),
);

// Rules of the ice-cream counter. Admirals really did stand in line for it.
await save(
  'icecream',
  720,
  480,
  `<rect width="720" height="480" fill="#eadfc3"/><rect x="16" y="16" width="688" height="448" fill="none" stroke="#27466b" stroke-width="7"/>` +
    `<g transform="translate(132 254)"><path d="M-52 -4L0 158L52 -4Z" fill="#c08a4a"/><path d="M-38 38L22 -4M-24 82L46 14M-12 120L38 48M38 38L-22 -4M24 82L-46 14M12 120L-38 48" stroke="#94632c" stroke-width="4"/><circle cx="-26" cy="-30" r="38" fill="#f4eee0"/><circle cx="26" cy="-30" r="38" fill="#d98f8a"/><circle cy="-76" r="38" fill="#7d5236"/><circle cx="4" cy="-120" r="11" fill="#a5321f"/></g>` +
    T(452, 128, 'ICE CREAM', { s: 78, c: '#a5321f', l: 1 }) +
    T(452, 186, '1600 to 1605', { s: 44, c: '#27466b' }) +
    `<path d="M236 212H668" stroke="#27466b" stroke-width="4"/>` +
    T(452, 268, 'Officers wait in line.', { s: 38, b: false }) +
    T(452, 320, 'Admirals wait in line.', { s: 38, b: false }) +
    T(452, 372, 'The cat does not wait.', { s: 38, b: false }) +
    T(452, 432, 'ONE SCOOP PER WAR', { s: 27, c: '#a5321f', l: 4 }),
);
console.log('4 pictures');
