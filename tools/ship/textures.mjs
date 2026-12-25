// Surface photos (Poly Haven, CC0) and drawn decals (charts, letters, signs) for the ship. Usage: npm run shiptex [-- decals]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const OUT = 'public/textures/ship',
  IN = '_incoming/ship/tex';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(IN, { recursive: true });
export const PHOTO = {
  deck: 'linoleum_brown',
  grip: 'metal_plate',
  wood: 'wood_table_001',
  linen: 'rough_linen',
  planks: 'weathered_planks',
  steel: 'metal_plate_02',
};
export const SKY = 'kloofendal_misty_morning_puresky';
const get = async (u, f) => {
  if (fs.existsSync(f)) return;
  for (let i = 0; i < 5; i++)
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'asset-fetch' }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw Error(r.status + ' ' + u);
      return fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      if (i === 4) throw e;
    }
};
if (!process.argv.includes('decals')) {
  await Promise.all(
    Object.entries(PHOTO).map(async ([k, id]) => {
      const m = await (
          await fetch('https://api.polyhaven.com/files/' + id, { headers: { 'user-agent': 'asset-fetch' } })
        ).json(),
        c = m.Diffuse || m.diff || m.Color,
        n = m.nor_gl;
      await get(c['1k'].jpg.url, `${IN}/${k}_c.jpg`);
      await get(n['1k'].jpg.url, `${IN}/${k}_n.jpg`);
      await sharp(`${IN}/${k}_c.jpg`).resize(1024).webp({ quality: 74 }).toFile(`${OUT}/${k}_c.webp`);
      await sharp(`${IN}/${k}_n.jpg`)
        .resize(k === 'planks' ? 1024 : 768)
        .webp({ quality: 80 })
        .toFile(`${OUT}/${k}_n.webp`);
    }),
  );
  const m = await (
    await fetch('https://api.polyhaven.com/files/' + SKY, { headers: { 'user-agent': 'asset-fetch' } })
  ).json();
  await get(m.hdri['1k'].hdr.url, 'public/textures/sky.hdr');
}
let s = 77;
const R = (a = 1, b) => {
  s = (s * 16807) % 2147483647;
  const v = s / 2147483647;
  return b === undefined ? v * a : a + v * (b - a);
};
const T = (x, y, t, o = {}) =>
  `<text x="${x}" y="${y}" font-family="${o.f || 'Courier New'}" font-size="${o.s || 20}" fill="${o.c || '#2a2620'}" text-anchor="${o.a || 'start'}" ${o.b ? 'font-weight="bold"' : ''} ${o.i ? 'font-style="italic"' : ''} ${o.r ? `transform="rotate(${o.r} ${x} ${y})"` : ''} letter-spacing="${o.l || 0}" opacity="${o.o ?? 1}">${t.replace(/&/g, '&amp;')}</text>`;
const paper = (w, h, c, k = 0.035) =>
  `<defs><filter id="p" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="5" seed="4"/><feColorMatrix values="0 0 0 0 0.28  0 0 0 0 0.19  0 0 0 0 0.08  0 0 0 ${k * 14} ${-k * 5.6}"/></filter><filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0.2 0 0 0 0 0.15 0 0 0 0 0.1 0 0 0 0.5 -0.2"/></filter></defs><rect width="${w}" height="${h}" fill="${c}"/><rect width="${w}" height="${h}" filter="url(#p)"/><rect width="${w}" height="${h}" filter="url(#g)" opacity="0.35"/>`;
const save = (n, w, h, body, q = 80) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
    ),
  )
    .webp({ quality: q })
    .toFile(`${OUT}/${n}.webp`);
// Irregular coast outline.
const blob = (cx, cy, r, rough = 0.35, n = 72) => {
  const k = Array.from({ length: 6 }, (_, i) => [R(-1, 1) / (i + 1), R(6.283)]);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 6.2832;
    let q = 1;
    k.forEach(([m, p], j) => (q += m * rough * Math.sin((j + 2) * a + p)));
    q += R(-0.03, 0.03);
    return [cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q * 0.8];
  });
};
const poly = (P, at) => `<path d="M${P.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z" ${at}/>`,
  grow = (P, cx, cy, k) => P.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
function chart(W, H, title, big) {
  let o = paper(W, H, '#e3d6b4');
  const g = W / 16;
  for (let x = g; x < W - 10; x += g)
    o += `<path d="M${x} 40V${H - 40}" stroke="#5d6e78" stroke-width="1.2" opacity=".55"/>`;
  for (let y = g; y < H - 10; y += g)
    o += `<path d="M40 ${y}H${W - 40}" stroke="#5d6e78" stroke-width="1.2" opacity=".55"/>`;
  for (const [x, y, r] of [
    [W * 0.16, H * 0.24, W * 0.085],
    [W * 0.86, H * 0.76, W * 0.1],
    [W * 0.9, H * 0.16, W * 0.05],
    [W * 0.1, H * 0.85, W * 0.045],
    [W * 0.7, H * 0.93, W * 0.025],
  ]) {
    const P = blob(x, y, r);
    [2.1, 1.7, 1.38, 1.15].forEach(
      (k, i) =>
        (o += poly(
          grow(P, x, y, k),
          `fill="#8fb3bd" fill-opacity="${0.1 + i * 0.04}" stroke="#48788a" stroke-width="1.4" stroke-dasharray="${i % 2 ? '7 5' : '0'}" stroke-opacity=".7"`,
        )),
    );
    o += poly(P, 'fill="#cdb984" stroke="#3c342a" stroke-width="3"');
    for (const k of [0.75, 0.52, 0.3]) o += poly(grow(P, x, y, k), 'fill="none" stroke="#7a6a48" stroke-width="1.3"');
  }
  for (let i = 0; i < 190; i++)
    o += T(R(60, W - 60), R(60, H - 60), String(Math.round(R(18, 240))), {
      s: W / 130,
      f: 'Georgia',
      c: '#40505a',
      i: 1,
      o: 0.75,
    });
  const cx = W * 0.5,
    cy = H * 0.52;
  if (big) {
    for (let i = 1; i < 6; i++)
      o +=
        `<circle cx="${cx}" cy="${cy}" r="${i * W * 0.062}" fill="none" stroke="#7c2f28" stroke-width="${i % 2 ? 1.6 : 2.6}" opacity=".7"/>` +
        T(cx + 6, cy - i * W * 0.062 - 5, `${i * 5} NM`, { s: W / 110, c: '#7c2f28' });
    for (let a = 0; a < 360; a += 30)
      o +=
        `<path d="M${cx} ${cy}L${cx + Math.sin((a * Math.PI) / 180) * W * 0.325} ${cy - Math.cos((a * Math.PI) / 180) * W * 0.325}" stroke="#7c2f28" stroke-width="1" opacity=".45"/>` +
        T(
          cx + Math.sin((a * Math.PI) / 180) * W * 0.338,
          cy - Math.cos((a * Math.PI) / 180) * W * 0.338 + 6,
          String(a).padStart(3, '0'),
          { s: W / 100, a: 'middle', c: '#7c2f28' },
        );
    o +=
      `<path d="M${W * 0.3} ${H * 0.95}Q${W * 0.36} ${H * 0.7} ${cx} ${cy}" fill="none" stroke="#1f3f63" stroke-width="5" stroke-dasharray="22 10"/><path d="M${cx - 10} ${cy + 16}L${cx} ${cy - 22}L${cx + 10} ${cy + 16}Z" fill="#1f3f63"/>` +
      T(cx + 20, cy + 32, 'RESOLUTE 0600', { s: W / 90, c: '#1f3f63', f: 'Segoe Print' }) +
      T(W * 0.29, H * 0.8, '0200', { s: W / 100, c: '#1f3f63', f: 'Segoe Print' }) +
      T(W * 0.58, H * 0.2, 'fog, coming fast', { s: W / 60, c: '#1f3f63', f: 'Segoe Print', r: -8 }) +
      `<ellipse cx="${W * 0.62}" cy="${H * 0.2}" rx="${W * 0.1}" ry="${H * 0.08}" fill="none" stroke="#1f3f63" stroke-width="3" stroke-dasharray="4 8" transform="rotate(-8 ${W * 0.62} ${H * 0.2})"/>`;
  }
  {
    const x = W * 0.83,
      y = H * 0.43,
      r = W * 0.055;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283,
        l = i % 4 ? (i % 2 ? r * 0.55 : r * 0.75) : r;
      o += `<path d="M${x} ${y}L${x + Math.sin(a - 0.13) * l * 0.3} ${y - Math.cos(a - 0.13) * l * 0.3}L${x + Math.sin(a) * l} ${y - Math.cos(a) * l}Z" fill="${i % 4 ? '#5d6e78' : '#7c2f28'}"/>`;
    }
    o +=
      `<circle cx="${x}" cy="${y}" r="${r * 1.08}" fill="none" stroke="#5d6e78" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r * 1.2}" fill="none" stroke="#5d6e78" stroke-width="5" stroke-dasharray="2 ${(r * 1.2 * 6.283) / 72 - 2}"/>` +
      T(x, y - r * 1.3, 'N', { s: W / 60, a: 'middle', b: 1, f: 'Georgia' });
  }
  o +=
    `<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#2a2620" stroke-width="3"/><rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="#2a2620" stroke-width="12" stroke-dasharray="${g / 2} ${g / 2}"/>` +
    `<rect x="${W * 0.32}" y="52" width="${W * 0.36}" height="${W * 0.052}" fill="#e3d6b4" stroke="#2a2620" stroke-width="2"/>` +
    T(W * 0.5, 52 + W * 0.022, title, { s: W / 62, a: 'middle', b: 1, f: 'Georgia', l: 3 }) +
    T(W * 0.5, 52 + W * 0.042, 'SOUNDINGS IN FATHOMS · NOT TO BE REMOVED FROM COMMAND CENTER', {
      s: W / 135,
      a: 'middle',
      f: 'Georgia',
      l: 1,
    });
  if (big)
    o += `<circle cx="${W * 0.27}" cy="${H * 0.62}" r="${W * 0.024}" fill="none" stroke="#5a3a1c" stroke-width="6" opacity=".32"/><path d="M${W * 0.5} 0V${H}" stroke="#6b5b3c" stroke-width="3" opacity=".25"/>`;
  return o;
}
await save('chart', 2048, 1230, chart(2048, 1230, 'NORTHERN APPROACHES', true), 82);
await save('chartwall', 1024, 748, chart(1024, 748, 'ISLANDS AND ANCHORAGES', false), 80);
{
  const t = [
    'My dear,',
    '',
    'The apricot tree finally bloomed, and',
    'your brother has already broken the',
    'radio again. He says he "improved" it.',
    '',
    'Everyone asks what you do on that big',
    'ship. I tell them you look at a small',
    'green light and keep the others safe.',
    '',
    'Come home when the sea lets you.',
    'And please, eat something other than',
    'biscuits.',
    '',
    '                With all my love,',
    '                Mother',
  ];
  await save(
    'letter',
    512,
    716,
    paper(512, 716, '#ece2c8') +
      `<path d="M0 238H512M0 477H512" stroke="#8c7b58" stroke-width="2" opacity=".35"/>` +
      t.map((l, i) => T(40, 74 + i * 38, l, { f: 'Segoe Script', s: 21, c: '#23304a', r: R(-0.7, 0.3) })).join(''),
  );
}
{
  let o =
    paper(512, 716, '#e9e1cc') +
    `<rect width="512" height="235" fill="#7b8f97"/><path d="M0 190Q130 150 256 178T512 165V235H0Z" fill="#40545d"/><path d="M110 176L150 176L158 150L230 150L238 128L268 128L272 150L330 150L345 172L400 172L385 192H128Z" fill="#26343b"/><circle cx="400" cy="62" r="26" fill="#ead9a8"/>` +
    T(256, 290, 'MAY 1942', { a: 'middle', s: 44, b: 1, f: 'Georgia', c: '#7c2f28', l: 5 });
  'SMTWTFS'.split('').forEach((d, i) => (o += T(62 + i * 65, 340, d, { a: 'middle', s: 24, b: 1, f: 'Georgia' })));
  for (let d = 1; d <= 31; d++) {
    const q = d + 4,
      x = 62 + (q % 7) * 65,
      y = 392 + Math.floor(q / 7) * 58;
    o += T(x, y, String(d), { a: 'middle', s: 28, f: 'Georgia' });
    if (d < 14)
      o += `<path d="M${x - 18} ${y + 8}L${x + 18} ${y - 26}" stroke="#23304a" stroke-width="3.5" opacity=".75"/>`;
  }
  o +=
    `<circle cx="${62 + ((29 + 4) % 7) * 65}" cy="${382 + Math.floor((29 + 4) / 7) * 58}" r="28" fill="none" stroke="#7c2f28" stroke-width="4"/>` +
    T(480, 700, 'home?', { a: 'end', f: 'Segoe Script', s: 22, c: '#7c2f28' });
  await save('calendar', 512, 716, o);
}
{
  let o = `<defs><linearGradient id="k" x2="0" y2="1"><stop stop-color="#d8c9a6"/><stop offset="1" stop-color="#a8946c"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="1.1"/></filter></defs><rect width="768" height="540" fill="#efe6cf"/><g filter="url(#b)"><rect x="26" y="26" width="716" height="488" fill="url(#k)"/><path d="M26 372H742V514H26Z" fill="#7d6c4c"/>`;
  for (let i = 0; i < 60; i++) {
    const y = R(376, 510);
    o += `<path d="M${R(26, 640)} ${y}h${R(20, 110)}" stroke="#cbb88f" stroke-width="${1 + (y - 370) / 60}" opacity=".5"/>`;
  }
  o += `<path d="M92 326L670 318L690 336L650 392H150Z" fill="#3f3524"/><path d="M88 326L672 317V311L88 319Z" fill="#544732"/><path d="M404 318V262H430V232H446V196H452V232H470V262H506V317Z" fill="#33291b"/><path d="M449 196V150M438 172H462M443 160H456" stroke="#33291b" stroke-width="4"/>`;
  for (let i = 0; i < 7; i++) o += `<path d="M${130 + i * 34} ${318 - i * 0.6}l10 -11l14 0l6 10z" fill="#33291b"/>`;
  o +=
    `</g>` +
    T(384, 502, 'U.S.S. RESOLUTE', { a: 'middle', s: 24, b: 1, f: 'Georgia', c: '#f2e8cf', l: 6 }) +
    `<rect x="26" y="26" width="716" height="488" fill="none" stroke="#6b5b3c" stroke-width="2"/>`;
  await save('photo', 768, 540, o);
}
{
  const person = (x, y, h, dress, hat) => {
    const r = h * 0.075,
      k = '#3b2e1f';
    return (
      `<circle cx="${x}" cy="${y - h + r}" r="${r}" fill="#8a7350"/><path d="M${x - r * 1.05} ${y - h + r}a${r * 1.05} ${r * 1.1} 0 0 1 ${r * 2.1} 0l${dress ? r * 0.2 : 0} ${dress ? r * 1.1 : -r * 0.1}h-${dress ? r * 2.5 : r * 2.1}z" fill="${k}"/>` +
      (hat ? `<ellipse cx="${x}" cy="${y - h + r * 0.45}" rx="${r * 1.7}" ry="${r * 0.3}" fill="${k}"/>` : '') +
      (dress
        ? `<path d="M${x - h * 0.09} ${y - h * 0.82}h${h * 0.18}l${h * 0.01} ${h * 0.3}l${h * 0.1} ${h * 0.38}h-${h * 0.4}l${h * 0.1} -${h * 0.38}z" fill="#e4d5b2"/>`
        : `<path d="M${x - h * 0.12} ${y - h * 0.82}h${h * 0.24}l${h * 0.02} ${h * 0.38}h-${h * 0.05}l-${h * 0.01} ${h * 0.44}h-${h * 0.075}l-${h * 0.012} -${h * 0.4}l-${h * 0.012} ${h * 0.4}h-${h * 0.075}l-${h * 0.01} -${h * 0.44}h-${h * 0.05}z" fill="#4c3d2a"/>`)
    );
  };
  let o = `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#dccba4"/><stop offset="1" stop-color="#b9a47a"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="0.9"/></filter><radialGradient id="v"><stop offset=".55" stop-opacity="0"/><stop offset="1" stop-color="#2a1c0c" stop-opacity=".5"/></radialGradient></defs><rect width="256" height="320" fill="#efe6cf"/><g filter="url(#b)"><rect x="14" y="14" width="228" height="292" fill="url(#s)"/><path d="M14 236Q120 222 242 238V306H14Z" fill="#8d7a54"/><path d="M150 232V150l42-34 42 34v84z" fill="#a08a61"/><path d="M144 154l48-42 50 42z" fill="#5c4a31"/><path d="M182 236v-40h20v42z" fill="#4a3b27"/><path d="M62 240q6-60-2-96l10-2q2 40 6 98z" fill="#4a3b27"/>`;
  for (let i = 0; i < 46; i++)
    o += `<circle cx="${66 + R(-46, 46)}" cy="${108 + R(-44, 40)}" r="${R(7, 17)}" fill="${['#6d5b3b', '#8a7650', '#e6d8b8', '#7a6743'][i % 4]}" opacity=".85"/>`;
  o +=
    person(108, 282, 128, true) +
    person(150, 286, 104, false, true) +
    '</g><rect x="14" y="14" width="228" height="292" fill="url(#v)"/>';
  await save('family', 256, 320, o, 84);
}
const plate = (w, h, bg, body) =>
    `<rect width="${w}" height="${h}" fill="${bg}"/><rect x="7" y="7" width="${w - 14}" height="${h - 14}" fill="none" stroke="#f0eadb" stroke-width="4" rx="8"/>` +
    [
      [18, 18],
      [w - 18, 18],
      [18, h - 18],
      [w - 18, h - 18],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#a89a74"/>`)
      .join('') +
    body,
  W2 = { f: 'Arial', c: '#f4efe2', a: 'middle', b: 1 };
await save(
  'sign_cabin',
  384,
  192,
  plate(
    384,
    192,
    '#22303a',
    T(192, 82, 'RADAR OFFICER', { ...W2, s: 36 }) +
      T(192, 122, '02-41-1-L', { ...W2, s: 26 }) +
      T(192, 158, 'PLEASE KNOCK. TWICE.', { ...W2, s: 19 }),
  ),
);
await save(
  'sign_fire',
  384,
  192,
  plate(
    384,
    192,
    '#8e2a20',
    T(192, 92, 'FIRE STATION 3', { ...W2, s: 37 }) + T(192, 140, 'KEEP CLEAR', { ...W2, s: 30 }),
  ),
);
await save(
  'sign_mess',
  384,
  192,
  plate(
    384,
    192,
    '#22303a',
    T(192, 88, '← FORWARD MESS', { ...W2, s: 33 }) + T(192, 136, 'LADDER TO DECK →', { ...W2, s: 28 }),
  ),
);
await save(
  'sign_frame',
  256,
  256,
  `<rect width="256" height="256" fill="#f0e7c9"/>` +
    T(128, 84, '02-88-0', { a: 'middle', s: 48, b: 1, f: 'Arial', c: '#1b1d1e' }) +
    T(128, 142, 'FR 88-104', { a: 'middle', s: 38, b: 1, f: 'Arial', c: '#1b1d1e' }) +
    T(128, 200, 'C-101-L', { a: 'middle', s: 38, b: 1, f: 'Arial', c: '#1b1d1e' }),
);
await save(
  'sign_head',
  512,
  102,
  `<rect width="512" height="102" fill="#1f2a30"/>` + T(256, 66, 'COMMAND CENTER', { ...W2, s: 46, l: 3 }),
);
await save(
  'sign_command',
  256,
  256,
  plate(
    256,
    256,
    '#22303a',
    T(128, 78, 'COMMAND', { ...W2, s: 38 }) +
      T(128, 120, 'CENTER', { ...W2, s: 38 }) +
      T(128, 170, 'AUTHORIZED', { ...W2, s: 24 }) +
      T(128, 200, 'PERSONNEL ONLY', { ...W2, s: 22 }),
  ),
);
{
  const c = (y, a, b, k = '#dfe6dc') =>
    T(50, y, a, { f: 'Segoe Print', s: 34, c: k }) + T(460, y, b, { f: 'Segoe Print', s: 34, c: k });
  let o =
    `<defs><filter id="c" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.02" numOctaves="4" seed="2"/><feColorMatrix values="0 0 0 0 .85 0 0 0 0 .9 0 0 0 0 .86 0 0 0 .7 -.26"/></filter></defs><rect width="1024" height="738" fill="#1d2a26"/><rect width="1024" height="738" filter="url(#c)" opacity=".28"/>` +
    T(512, 76, 'U.S.S. RESOLUTE — STATUS BOARD', { a: 'middle', f: 'Arial', b: 1, s: 40, c: '#e9e3cc', l: 3 }) +
    `<path d="M40 100H984M430 120V690" stroke="#e9e3cc" stroke-width="3"/>`;
  [
    ['FLIGHT OPS', 'STAND BY', '#f0c871'],
    ['WIND', '040°  6 kt'],
    ['WEATHER', 'fog + rain?!  not forecast', '#e9908a'],
    ['FIGHTERS READY', '4'],
    ['RADAR', 'acting up again', '#f0c871'],
    ['LAST CONTACT', 'none'],
    ['COFFEE', 'REAL!  (today only)', '#a9d3a0'],
    ["CAPT'S MUG", 'STILL MISSING', '#e9908a'],
  ].forEach(([a, b, k], i) => (o += c(162 + i * 70, a, b, k)));
  await save('status', 1024, 738, o);
}
{
  let o = `<circle cx="128" cy="128" r="128" fill="#efe9d8"/>`;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 6.2832,
      l = i % 5 ? 6 : 14;
    o += `<path d="M${128 + Math.sin(a) * 118} ${128 - Math.cos(a) * 118}L${128 + Math.sin(a) * (118 - l)} ${128 - Math.cos(a) * (118 - l)}" stroke="#1b1d1e" stroke-width="${i % 5 ? 1.5 : 4}"/>`;
  }
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * 6.2832;
    o +=
      T(128 + Math.sin(a) * 86, 128 - Math.cos(a) * 86 + 10, String(h), { a: 'middle', s: 28, b: 1, f: 'Georgia' }) +
      T(128 + Math.sin(a) * 58, 128 - Math.cos(a) * 58 + 5, String(h + 12), {
        a: 'middle',
        s: 13,
        f: 'Georgia',
        c: '#8e2a20',
      });
  }
  o +=
    T(128, 170, 'U.S. NAVY', { a: 'middle', s: 12, b: 1, f: 'Georgia' }) +
    `<path d="M128 128L128 188" stroke="#1b1d1e" stroke-width="9" stroke-linecap="round"/><path d="M128 128L188 74" stroke="#1b1d1e" stroke-width="5" stroke-linecap="round"/><circle cx="128" cy="128" r="8" fill="#a8842f"/>`;
  await save('clock', 256, 256, o);
}
{
  let o = `<rect width="256" height="256" fill="#14181a"/>`;
  for (let i = 0; i <= 40; i++) {
    const a = -2.3 + (i / 40) * 4.6,
      l = i % 5 ? 10 : 22;
    o += `<path d="M${128 + Math.sin(a) * 112} ${128 - Math.cos(a) * 112}L${128 + Math.sin(a) * (112 - l)} ${128 - Math.cos(a) * (112 - l)}" stroke="#e8e2c8" stroke-width="${i % 5 ? 2 : 4}"/>`;
    if (i % 10 === 0)
      o += T(128 + Math.sin(a) * 74, 128 - Math.cos(a) * 74 + 8, String(i * 10), {
        a: 'middle',
        s: 22,
        f: 'Arial',
        b: 1,
        c: '#e8e2c8',
      });
  }
  o +=
    T(128, 184, 'RANGE', { a: 'middle', s: 17, f: 'Arial', b: 1, c: '#e8e2c8', l: 2 }) +
    `<path d="M120 140L166 48L136 140Z" fill="#e0823c"/><circle cx="128" cy="134" r="14" fill="#2c3235"/>`;
  await save('dial', 256, 256, o);
}
console.log(
  fs
    .readdirSync(OUT)
    .map((f) => f + ' ' + Math.round(fs.statSync(path.join(OUT, f)).size / 1024) + 'K')
    .join(', '),
  fs.existsSync('public/textures/sky.hdr')
    ? 'sky ' + (fs.statSync('public/textures/sky.hdr').size / 1e6).toFixed(2) + 'MB'
    : '',
);
// ---- signs, boards and posters for the new decks ----
{
  const two = (n, bg, a, b, s = 34) =>
      save(n, 384, 192, plate(384, 192, bg, T(192, 90, a, { ...W2, s }) + T(192, 142, b, { ...W2, s: 22 }))),
    BL = '#22303a',
    RD = '#8e2a20',
    GR = '#2f4a3a';
  await two('sign_wet', '#c9a227', 'WET DECK', 'YES, STILL. GO AROUND.', 44);
  await two('sign_radar', '#1d2a26', 'RADAR ROOM', 'LIGHTS OUT. EYES ON.', 40);
  await two('sign_mess2', BL, 'MESS DECK', 'WIPE FEET. MIND THE COOK.', 40);
  await two('sign_weather', RD, 'WEATHER DECK', 'HOLD ON TO YOUR HAT', 36);
  await two('sign_dc', RD, 'DAMAGE CONTROL', 'KEEP THIS DOOR SHUT', 32);
  await two('sign_flight', GR, 'FLIGHT DECK', 'BEWARE OF PROPELLERS', 38);
  await two('sign_lobby', BL, 'COMMAND CENTER', 'AUTHORIZED PERSONNEL ONLY', 32);
  await two('sign_cmd2', BL, 'COMMAND CENTER', 'UP ONE LADDER', 32);
  await two('sign_gun', '#c9a227', '20 MM READY SERVICE', 'NO SMOKING. REALLY.', 27);
  await two('sign_smoke', '#c9a227', 'SMOKING LAMP', 'IS OUT', 36);
  await save(
    'sign_up',
    496,
    160,
    plate(
      496,
      160,
      BL,
      T(248, 72, 'LADDER UP  ▲', { ...W2, s: 38 }) +
        T(248, 122, 'WEATHER DECK · FLIGHT DECK · COMMAND', { ...W2, s: 18 }),
    ),
  );
  await save('hull18', 512, 336, `` + T(256, 286, '18', { a: 'middle', s: 340, b: 1, f: 'Arial', c: '#e4e6e2' }));
  await save(
    'capt',
    256,
    96,
    T(128, 50, 'CAPTAIN', { a: 'middle', s: 50, b: 1, f: 'Stencil', c: '#e0dac6' }) +
      T(128, 84, 'NOT YOU', { a: 'middle', s: 26, b: 1, f: 'Stencil', c: '#e0dac6' }),
  );
}
{
  const ch = (x, y, t, s = 34, o = {}) => T(x, y, t, { f: 'Segoe Print', s, c: '#e6eae2', ...o });
  let o = `<rect width="768" height="430" fill="#23302b"/>`;
  for (let i = 0; i < 60; i++)
    o += `<ellipse cx="${R(768)}" cy="${R(430)}" rx="${R(40, 160)}" ry="${R(8, 30)}" fill="#dfe6dc" opacity="${R(0.008, 0.03)}"/>`;
  o +=
    ch(384, 58, "TODAY'S CHOW", 44, { a: 'middle', c: '#f0d98a' }) +
    `<path d="M210 74H558" stroke="#f0d98a" stroke-width="4" opacity=".7"/>`;
  [
    ['Eggs (powdered)', 'yes'],
    ['Eggs (real)', 'no'],
    ['Bread', 'mostly'],
    ['Coffee', 'black. do not ask'],
    ['Mystery stew', 'classified'],
  ].forEach(([a, b], i) => (o += ch(52, 132 + i * 54, a) + ch(716, 132 + i * 54, b, 32, { a: 'end', c: '#cfe3ea' })));
  o += ch(384, 410, 'Complaints: see the sea.   - Ö. Dindar', 24, { a: 'middle', c: '#d9a08c' });
  await save('menu', 768, 430, o);
}
{
  let o = `<rect width="1160" height="736" fill="#8a6a45"/>`;
  for (let i = 0; i < 2600; i++)
    o += `<circle cx="${R(1160)}" cy="${R(736)}" r="${R(0.8, 2.6)}" fill="${R() > 0.5 ? '#6e5334' : '#a98a5e'}" opacity=".6"/>`;
  let id = 0;
  const sheet = (x, y, w, h, r, body, bg = '#ece4cd') => {
    o += `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="5" y="7" width="${w}" height="${h}" fill="#000" opacity=".28"/><rect width="${w}" height="${h}" fill="${bg}"/>${body}<circle cx="${w / 2}" cy="11" r="8" fill="${['#a8322a', '#2c4f7c', '#c9a227'][id++ % 3]}"/></g>`;
  };
  sheet(
    40,
    40,
    330,
    430,
    -1.5,
    T(165, 48, 'PLAN OF THE DAY', { a: 'middle', s: 27, b: 1 }) +
      T(165, 74, 'USS RESOLUTE (CV-18)', { a: 'middle', s: 17 }) +
      [
        ['0600', 'Reveille'],
        ['0615', 'Breakfast'],
        ['0630', 'Radar watch change'],
        ['0700', 'Flight ops'],
        ['0800', 'Gunnery drill'],
        ['1200', 'Dinner'],
        ['1500', 'Mail (if any)'],
        ['1900', 'Movie: same one'],
        ['2200', 'Taps'],
      ]
        .map(([a, b], i) => T(26, 118 + i * 29, a, { s: 20, b: 1 }) + T(100, 118 + i * 29, b, { s: 20 }))
        .join(''),
  );
  sheet(
    410,
    34,
    330,
    300,
    1.2,
    T(165, 48, 'RADAR WATCH', { a: 'middle', s: 26, b: 1 }) +
      [
        ['0000-0300', 'T. BAKER'],
        ['0300-0600', 'T. TOPAL'],
        ['0600-0900', 'RADAR OFFICER'],
        ['0900-1200', 'T. BAKER'],
      ]
        .map(([a, b], i) => T(24, 98 + i * 42, a, { s: 19 }) + T(150, 98 + i * 42, b, { s: 19, b: 1 }))
        .join('') +
      `<path d="M20 168H312V200H20Z" fill="none" stroke="#a8322a" stroke-width="4"/>` +
      T(165, 276, 'do not be late', { a: 'middle', f: 'Segoe Print', s: 22, c: '#a8322a' }),
  );
  sheet(
    780,
    44,
    330,
    236,
    -1,
    T(165, 46, 'LOST', { a: 'middle', s: 34, b: 1 }) +
      T(165, 84, 'one rubber duck, yellow.', { a: 'middle', s: 19 }) +
      T(165, 112, 'Answers to "Admiral".', { a: 'middle', s: 19 }) +
      T(165, 152, 'Last seen: officers’ bath', { a: 'middle', s: 17 }) +
      T(165, 200, 'Lt. H. Clark, Navigation', { a: 'middle', f: 'Segoe Print', s: 18, c: '#1f3f63' }),
    '#e9dfa9',
  );
  sheet(
    420,
    372,
    300,
    320,
    -2,
    T(150, 46, 'CHESS LADDER', { a: 'middle', s: 25, b: 1 }) +
      ['1. S. S. Göksun', '2. Radar Officer', '3. B. Turner', '4. R. Carter']
        .map((t, i) => T(34, 100 + i * 42, t, { f: 'Segoe Print', s: 23, c: '#1f3f63' }))
        .join('') +
      T(150, 286, '(1 and 2 are NOT talking)', { a: 'middle', s: 16, i: 1 }),
  );
  sheet(
    770,
    326,
    350,
    360,
    1.6,
    `<rect x="0" y="0" width="350" height="150" fill="#33566b"/><path d="M0 120Q90 96 175 116T350 108V150H0Z" fill="#1f3a4a"/>` +
      T(175, 84, 'WRITE HOME', { a: 'middle', s: 36, b: 1, f: 'Arial', c: '#f4e6b8' }) +
      T(175, 200, 'They worry more than', { a: 'middle', s: 20 }) +
      T(175, 228, 'you think.', { a: 'middle', s: 20 }) +
      T(175, 280, 'Mail closes 1500', { a: 'middle', s: 22, b: 1 }) +
      T(175, 326, 'Chaplain’s office, deck 3', { a: 'middle', s: 16 }),
  );
  sheet(
    60,
    508,
    320,
    180,
    1.4,
    T(160, 48, 'NOTICE', { a: 'middle', s: 24, b: 1 }) +
      T(160, 86, 'Whoever painted a moustache', { a: 'middle', s: 17 }) +
      T(160, 110, 'on the bomb: it looks good.', { a: 'middle', s: 17 }) +
      T(160, 134, 'Do not do it again.', { a: 'middle', s: 17 }) +
      T(160, 164, 'Cmdr. M. E. Özkan', { a: 'middle', f: 'Segoe Print', s: 18, c: '#1f3f63' }),
  );
  await save('board', 1160, 736, o, 84);
}
{
  const W = 560,
    H = 800; // poster 1: the radar eye
  let o = `<defs><radialGradient id="r"><stop stop-color="#bff5c8"/><stop offset=".5" stop-color="#3f9a63"/><stop offset="1" stop-color="#123826"/></radialGradient></defs><rect width="${W}" height="${H}" fill="#1d3040"/><path d="M0 520Q140 480 280 512T560 500V800H0Z" fill="#14222e"/>`;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283;
    o += `<path d="M280 290L${280 + Math.cos(a - 0.09) * 620} ${290 + Math.sin(a - 0.09) * 620}L${280 + Math.cos(a + 0.09) * 620} ${290 + Math.sin(a + 0.09) * 620}Z" fill="#e8b64c" opacity=".16"/>`;
  }
  o +=
    `<path d="M60 290Q280 90 500 290Q280 490 60 290Z" fill="#efe3c2"/><circle cx="280" cy="290" r="98" fill="url(#r)"/>` +
    [30, 62, 94]
      .map((r) => `<circle cx="280" cy="290" r="${r}" fill="none" stroke="#c9ffd6" stroke-width="2.5" opacity=".6"/>`)
      .join('') +
    `<path d="M280 290L346 222A98 98 0 0 1 372 262Z" fill="#dfffe6" opacity=".75"/><path d="M60 290Q280 90 500 290" fill="none" stroke="#0e1a22" stroke-width="16"/><path d="M400 300l22 -8l4 -12l10 0l3 12l24 6l-24 7z" fill="#c23a2c"/>` +
    T(280, 612, 'EYES ON', { a: 'middle', f: 'Impact', s: 96, c: '#f2e4ba', l: 4 }) +
    T(280, 712, 'RADAR', { a: 'middle', f: 'Impact', s: 112, c: '#e8b64c', l: 8 }) +
    T(280, 764, 'HE IS NOT LATE. ARE YOU?', { a: 'middle', f: 'Arial', b: 1, s: 24, c: '#f2e4ba', l: 2 }) +
    `<rect x="12" y="12" width="${W - 24}" height="${H - 24}" fill="none" stroke="#f2e4ba" stroke-width="8"/>`;
  await save('poster1', W, H, o, 84);
  // poster 2: loose talk
  o = `<rect width="${W}" height="${H}" fill="#d9c69a"/><path d="M0 470H560V800H0Z" fill="#2b5566"/>`;
  for (let i = 0; i < 7; i++)
    o += `<path d="M0 ${490 + i * 18}Q140 ${474 + i * 18} 280 ${490 + i * 18}T560 ${488 + i * 18}" fill="none" stroke="#8fc0c9" stroke-width="3" opacity="${0.5 - i * 0.05}"/>`;
  o +=
    `<path d="M96 470L120 410H200L212 350H262L268 290H300L306 350H350L362 410H430L476 470Z" fill="#24333c"/><path d="M284 290V214M262 240H306M270 226H298" stroke="#24333c" stroke-width="7"/><path d="M330 120q70 -70 140 0q40 60 -30 90l-20 40l-14 -34q-90 -10 -76 -96z" fill="#a8322a"/>` +
    T(400, 158, 'PSST...', { a: 'middle', f: 'Impact', s: 42, c: '#f7edcf' }) +
    T(280, 640, 'THE SEA', { a: 'middle', f: 'Impact', s: 88, c: '#f2e4ba', l: 4 }) +
    T(280, 722, 'HAS EARS', { a: 'middle', f: 'Impact', s: 88, c: '#f2e4ba', l: 4 }) +
    T(280, 768, 'KEEP POSITIONS TO YOURSELF', { a: 'middle', f: 'Arial', b: 1, s: 22, c: '#f2e4ba', l: 1 }) +
    `<rect x="12" y="12" width="${W - 24}" height="${H - 24}" fill="none" stroke="#24333c" stroke-width="8"/>`;
  for (let i = 0; i < 240; i++)
    o += `<rect x="${R(W)}" y="${R(H)}" width="${R(1, 4)}" height="${R(1, 4)}" fill="#efe2bd" opacity="${R(0.1, 0.5)}"/>`;
  await save('poster2', W, H, o, 84);
}
// Plotting board of the radar room: a polar grid with grease pencil tracks.
{
  const N = 640,
    m = N / 2,
    g = '#6fd6a0',
    P = (a, r) => [m + Math.sin((a * Math.PI) / 180) * r, m - Math.cos((a * Math.PI) / 180) * r];
  let o = `<defs><radialGradient id="b"><stop offset="0" stop-color="#16312a"/><stop offset="1" stop-color="#0b1613"/></radialGradient></defs><rect width="${N}" height="${N}" fill="url(#b)"/>`;
  for (let i = 1; i < 6; i++)
    o +=
      `<circle cx="${m}" cy="${m}" r="${i * 54}" fill="none" stroke="${g}" stroke-width="${i % 2 ? 1.2 : 2}" opacity=".75"/>` +
      T(m + 5, m - i * 54 + 16, String(i * 5), { s: 13, c: g, f: 'Arial' });
  for (let a = 0; a < 360; a += 10) {
    const [x0, y0] = P(a, a % 30 ? 258 : 0),
      [x1, y1] = P(a, 278);
    o += `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="${g}" stroke-width="${a % 30 ? 1 : 1.2}" opacity="${a % 30 ? 0.9 : 0.45}"/>`;
    if (a % 30 === 0) {
      const [x, y] = P(a, 298);
      o += T(x, y + 5, String(a).padStart(3, '0'), { s: 15, a: 'middle', c: g, f: 'Arial', b: 1 });
    }
  }
  const w = '#f3efdc',
    y = '#f2c64e';
  o +=
    `<path d="M${m - 7} ${m + 9}L${m} ${m - 12}L${m + 7} ${m + 9}Z" fill="none" stroke="${w}" stroke-width="3"/>` +
    T(m + 14, m + 22, 'us', { f: 'Segoe Print', s: 19, c: w });
  const tr = [
    [222, 205],
    [218, 182],
    [215, 160],
    [211, 139],
  ];
  o += `<path d="M${tr
    .map(([a, r]) =>
      P(a, r)
        .map((v) => v.toFixed(1))
        .join(' '),
    )
    .join('L')}" fill="none" stroke="${y}" stroke-width="2.6"/>`;
  tr.forEach(([a, r], i) => {
    const [x, z] = P(a, r);
    o +=
      `<path d="M${x - 6} ${z - 6}L${x + 6} ${z + 6}M${x + 6} ${z - 6}L${x - 6} ${z + 6}" stroke="${y}" stroke-width="3"/>` +
      T(x + 10, z + 4, ['0450', '0500', '0510', 'whale?'][i], { f: 'Segoe Print', s: 16, c: y });
  });
  {
    const [x, z] = P(38, 196);
    o +=
      `<ellipse cx="${x}" cy="${z}" rx="62" ry="34" fill="none" stroke="${w}" stroke-width="2.6" stroke-dasharray="7 7" transform="rotate(-24 ${x} ${z})"/>` +
      T(x, z + 6, 'weather', { f: 'Segoe Print', s: 19, c: w, a: 'middle', r: -14 });
  }
  o += T(20, 624, 'T. BAKER, 0600', { f: 'Segoe Print', s: 16, c: w });
  await save('plot', N, N, o, 84);
}
