// Some of the free models carry Polish, Russian or Korean labels, and one inspection tag says 2019.
// This is an American ship in May 1942, so their textures get new labels. Coordinates are for a 2048 px picture.
import sharp from 'sharp';
const S = 2048,
  F = { sans: 'Bahnschrift, Arial Narrow, Arial', type: 'Courier New', hand: 'Segoe Print, Comic Sans MS' };
const R = (x0, y0, x1, y1, fill, more = '') =>
  `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${fill}" ${more}/>`;
const T = (x, y, s, t, fill, { f = 'sans', w = 700, sp = 0, r = 0, m = '', o = 1 } = {}) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) ${m}"><text x="0" y="${s * 0.36}" font-family="${F[f]}" font-weight="${w}" font-size="${s}" letter-spacing="${sp}" fill="${fill}" fill-opacity="${o}" text-anchor="middle">${t}</text></g>`;
const specks = (x0, y0, x1, y1, n, fill, seed = 7) => {
  let q = seed,
    o = '';
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const a = 1.5 + r() ** 3 * 9;
    o += `<ellipse cx="${x0 + r() * (x1 - x0)}" cy="${y0 + r() * (y1 - y0)}" rx="${a}" ry="${a * (0.4 + r() * 0.8)}" fill="${fill}" opacity="${0.25 + r() * 0.6}"/>`;
  }
  return o;
};
const grad = (id, a, b, v = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const G = '#3c4736',
  INK = '#0c0c12',
  PALE = '#a9aaa8';
// Each entry: material name, whether the picture is stored upside down, and the new paint.
const LABELS = {
  switchboard: [
    [
      /./,
      true,
      () =>
        grad('a', '#dedbe0', '#e9e8ee', 0) +
        R(984, 616, 1192, 750, 'url(#a)') +
        specks(984, 616, 1192, 750, 26, '#8b7466') +
        T(1088, 640, 40, 'DANGER', '#a3222b') +
        T(1088, 682, 40, 'HIGH', '#1b1d26') +
        T(1088, 724, 40, 'VOLTAGE', '#1b1d26') +
        grad('b', '#e5c51d', '#a4aa1c') +
        R(1282, 346, 1328, 738, 'url(#b)') +
        T(1306, 540, 40, 'LIGHTING  120 V', '#17170f', { r: -90, w: 600 }) +
        R(28, 362, 84, 388, '#75736f'),
    ],
  ],
  cans: [
    [
      /./,
      false,
      () => {
        const P = '#9d968f',
          B = '#3f708f',
          K = '#4a4642',
          M = '#2c9fd6',
          N = '#28508f',
          W = '#f1f1ec',
          D = '#66473d';
        return (
          R(92, 284, 246, 340, P) +
          T(168, 312, 44, '2 LB', '#4a6896') +
          R(20, 714, 318, 830, B) +
          T(168, 772, 82, 'SALT', '#bdb9b3', { sp: 8 }) +
          R(330, 545, 564, 605, P) +
          T(446, 574, 25, 'PACKED IN U.S.A.', K) +
          R(390, 618, 506, 714, P) +
          R(344, 738, 554, 900, P) +
          T(446, 790, 34, 'NET WT.', K) +
          T(446, 836, 34, '2 LB', K) +
          R(36, 950, 306, 1158, P) +
          T(168, 1054, 40, 'KEEP DRY', K) +
          R(716, 60, 900, 134, P) +
          T(808, 98, 56, '2 LB', '#4a6896') +
          R(612, 616, 988, 762, B) +
          T(806, 690, 128, 'SALT', '#bdb9b3', { sp: 10 }) +
          R(1054, 134, 1240, 172, '#6d6863') +
          T(1147, 153, 25, 'GOLDEN GOOSE', '#b9b2a9') +
          R(1054, 212, 1242, 292, P) +
          T(1148, 236, 27, 'IODIZED', K) +
          T(1148, 270, 27, 'TABLE SALT', K) +
          R(1008, 562, 1280, 866, P) +
          ['FREE RUNNING', 'FOR TABLE AND', 'COOKING USE.', 'STORE IN A', 'DRY LOCKER.', 'GALLEY STORES']
            .map((t, i) => T(1146, 592 + i * 46 + (i > 4 ? 14 : 0), 27, t, K))
            .join('') +
          R(300, 1236, 492, 1492, M) +
          R(205, 1236, 310, 1492, M) +
          ['MADE FROM', 'WHOLE MILK', 'AND SUGAR.', 'NO WATER', 'ADDED.']
            .map((t, i) => T(348, 1268 + i * 46, 30, t, '#d9eef7'))
            .join('') +
          R(244, 1628, 450, 1680, N) +
          T(347, 1654, 29, 'GOLDEN GOOSE', '#c9d3df') +
          R(842, 1262, 1212, 1484, M) +
          T(1024, 1298, 54, 'CONDENSED', W) +
          T(1024, 1376, 98, 'MILK', W, { sp: 6 }) +
          T(1024, 1452, 48, 'WITH SUGAR', W) +
          R(964, 1540, 1084, 1600, N) +
          T(1024, 1572, 42, '14 OZ', '#b9c4d6') +
          R(1512, 1296, 1866, 1438, M) +
          T(1690, 1326, 32, 'NET WT. 14 OZ', '#dff1f8') +
          T(1690, 1368, 32, 'PACKED FOR', '#dff1f8') +
          T(1690, 1410, 32, 'U.S. NAVY', '#dff1f8') +
          R(1610, 1548, 1780, 1674, N) +
          T(1695, 1612, 40, '1942', '#b9c4d6') +
          R(410, 1874, 836, 1962, '#6a4a40') +
          T(622, 1918, 86, 'SARDINES', '#e4ded6', { sp: 3 }) +
          R(1440, 1860, 1808, 1980, D) +
          T(1624, 1892, 32, 'PACKED IN OIL', '#d5c7be') +
          T(1624, 1940, 32, 'NET WT. 8 OZ', '#d5c7be') +
          R(1238, 1940, 1382, 1974, D) +
          R(1876, 1874, 2036, 1986, D) +
          T(1956, 1930, 44, '8 OZ', '#d5c7be') +
          specks(842, 1262, 1212, 1484, 40, '#1d2a33', 3) +
          specks(410, 1874, 836, 1962, 26, '#2a1c17', 5)
        );
      },
    ],
  ],
  barrel: [
    [
      /./,
      false,
      () =>
        [270, 1210]
          .map(
            (y, i) =>
              R(360, y - 142, 664, y + 142, '#98191a') +
              T(560, y, 150, 'OIL', '#d8d2c4', { r: 90, sp: 10 }) +
              T(430, y, 42, 'KEEP CLOSED', '#d8d2c4', { r: 90 }) +
              specks(360, y - 142, 664, y + 142, 60, '#6d1414', 17 + i),
          )
          .join(''),
    ],
  ],
  extinguisher: [
    [
      /body/,
      false,
      () =>
        grad('a', '#7e1c1b', '#6f1716') +
        R(60, 72, 618, 198, 'url(#a)') +
        T(338, 134, 150, 'FIRE', '#c4c0b9', { sp: 46 }) +
        specks(80, 74, 600, 196, 90, '#6f1716', 11) +
        R(390, 1198, 868, 1380, '#cbc6b6') +
        R(398, 1206, 860, 1372, 'none', 'stroke="#2b2b2b" stroke-width="3"') +
        R(398, 1206, 860, 1256, '#23314f') +
        T(629, 1231, 34, 'FIRE EXTINGUISHER', '#e6e2d4', { sp: 2 }) +
        ['PULL THE PIN. AIM LOW.', 'SWEEP FROM SIDE TO SIDE.', 'U.S.S. RESOLUTE']
          .map((t, i) => T(629, 1284 + i * 34, 25, t, '#26262a'))
          .join(''),
    ],
    [
      /paper/,
      false,
      () => {
        const k = 1 / 1.4,
          q = (...a) => a.map((v) => v * k),
          P = '#dfdedc',
          K = '#23211f',
          ink = ['#20242c', '#5d646c', '#24395c'];
        let o =
          R(...q(230, 225, 1190, 345), '#cd4a4a') +
          T(700 * k, 288 * k, 74 * k, 'INSPECTION RECORD', '#eceae6', { sp: 2 });
        const cell = (x0, y0, x1, y1) => R(...q(x0 + 5, y0 + 5, x1 - 5, y1 - 5), P),
          put = (x, y, s, t, c, m) => T(x * k, y * k, s * k, t, c, m);
        for (const [x0, x1, y0, y1, t, h] of [
          [197, 442, 386, 525, 'YEAR'],
          [443, 696, 386, 525, '1942', 1],
          [698, 956, 386, 525, 'DECK'],
          [958, 1200, 386, 525, 'MAIN', 1],
          [197, 442, 527, 657, 'UNIT NO.'],
          [443, 696, 527, 657, '14-B', 1],
          [698, 956, 527, 657, 'TYPE'],
          [958, 1200, 527, 657, 'CO2'],
        ])
          o +=
            cell(x0, y0, x1, y1) +
            put((x0 + x1) / 2, (y0 + y1) / 2, h ? 62 : 46, t, h ? ink[0] : K, h ? { f: 'hand', r: -4 } : {});
        for (const [x0, x1, t] of [
          [197, 388, 'DATE'],
          [390, 709, 'CHECKED BY'],
          [711, 893, 'STATE'],
          [895, 1202, 'CHECK FOR'],
        ])
          o += cell(x0, 676, x1, 824) + put((x0 + x1) / 2, 750, 46, t, K);
        [
          ['1/5', 'J. Parker'],
          ['2/2', 'S. Cooper'],
          ['3/4', 'J. Parker'],
          ['4/6', 'D. Reed'],
          ['5/4', 'J. Parker'],
          ['', ''],
          ['', ''],
          ['', ''],
          ['', ''],
        ].forEach(([d, n], i) => {
          const y0 = 826 + i * 90.2,
            y1 = y0 + 89;
          o += cell(197, y0, 388, y1) + cell(390, y0, 709, y1) + cell(711, y0, 893, y1);
          if (d)
            o +=
              put(292, (y0 + y1) / 2, 56, d, ink[i % 3], { f: 'hand', r: -5 }) +
              put(550, (y0 + y1) / 2, 50, n, ink[i % 3], { f: 'hand', r: -3 }) +
              put(802, (y0 + y1) / 2, 50, 'OK', ink[i % 3], { f: 'hand', r: -6 });
        });
        o += cell(895, 828, 1202, 1634);
        ['SEAL', 'PIN', 'HOSE', 'HORN', 'WEIGHT', 'LEVER', 'BRACKET'].forEach(
          (t, i) => (o += put(1048, 900 + i * 98, 42, t, K)),
        );
        return o + specks(...q(200, 390, 1200, 1700), 150, '#b9a48e', 13);
      },
    ],
  ],
  p305: [
    [
      /./,
      true,
      () => {
        const k = 1 / 1.1667,
          g = (x0, y0, x1, y1, c) => R(x0 * k, y0 * k, x1 * k, y1 * k, c),
          t = (x, y, s, w, m) => T(x * k, y * k, s * k, w, PALE, { w: 500, ...m });
        return (
          g(100, 780, 325, 818, G) +
          t(212, 799, 30, 'ON   LIGHT   OFF') +
          g(108, 850, 310, 888, G) +
          t(210, 869, 30, 'I - HEATER - II') +
          g(120, 930, 292, 968, G) +
          t(206, 948, 30, 'CW - VOICE') +
          g(414, 990, 506, 1032, G) +
          t(458, 1012, 22, 'METER') +
          g(1030, 774, 1136, 808, INK) +
          t(1083, 791, 28, 'BAND') +
          g(1032, 930, 1134, 980, INK) +
          t(1083, 955, 26, 'TRIM', { r: 172 }) +
          g(1058, 1072, 1108, 1174, INK) +
          t(1083, 1123, 24, 'VOLUME', { r: 255 }) +
          g(1168, 1336, 1200, 1450, INK) +
          t(1184, 1394, 25, 'BALANCE', { r: -90 }) +
          g(1282, 1672, 1346, 1820, INK) +
          t(1314, 1746, 34, 'TUNING', { r: 76 }) +
          g(304, 32, 390, 64, G) +
          g(632, 326, 722, 374, G) +
          g(450, 446, 522, 468, G) +
          R(1408, 760, 1520, 806, '#38432f') +
          T(1464, 784, 24, 'CALIBRATION', PALE, { w: 500 }) +
          [
            [1074, 788],
            [1074, 848],
            [1074, 906],
            [1072, 938],
            [872, 1101],
            [872, 1127],
            [872, 1170],
            [872, 1216],
          ]
            .map(([x, y]) => R(x * 1.463, y * 1.463, (x + 42) * 1.463, (y + 16) * 1.463, G))
            .join('') +
          R(1840, 1770, 1980, 1816, G) +
          R(1540, 1720, 1670, 1766, '#3b4433') +
          // the printed card is mirrored, so mirror the new text as well (the picture itself is upside down here)
          R(1398, 34, 1604, 366, '#101113') +
          T(1500, 350, 30, 'RADIO SET', '#c9cbc9', { m: 'scale(-1,-1)', w: 500 }) +
          [
            'SWITCH ON. WAIT',
            'FOR THE TUBES',
            'TO WARM UP.',
            'CHOOSE A BAND.',
            'TUNE SLOWLY.',
            'LISTEN BEFORE',
            'YOU TRANSMIT.',
            'KEEP IT SHORT.',
          ]
            .map((q, i) => T(1500, 308 - i * 34, 20, q, '#9fa19f', { m: 'scale(-1,-1)', w: 400 }))
            .join('')
        );
      },
    ],
  ],
};
export async function relabel(id, doc) {
  if (!LABELS[id]) return;
  const done = new Set();
  for (const m of doc.getRoot().listMaterials())
    for (const [name, flip, paint] of LABELS[id]) {
      const t = m.getBaseColorTexture();
      if (!t || !name.test(m.getName()) || done.has(t)) continue;
      done.add(t);
      let s = sharp(Buffer.from(t.getImage())).resize(S, S, { fit: 'fill' });
      if (flip) s = sharp(await s.flip().png().toBuffer());
      const b = await s
        .composite([
          { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${paint()}</svg>`) },
        ])
        .png()
        .toBuffer();
      t.setImage(flip ? await sharp(b).flip().png().toBuffer() : b).setMimeType('image/png');
    }
}
