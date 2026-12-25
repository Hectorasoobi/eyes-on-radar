// Optimises _incoming/models/** into public/models/** and writes CREDITS.md. Usage: npm run models [-- name]
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  simplify,
  textureCompress,
  meshopt,
  join,
  flatten,
  resample,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const IN = '_incoming/models',
  OUT = 'public/models',
  only = process.argv.slice(2);
const SF = (uid) => `https://sketchfab.com/3d-models/${uid}`;
// Sketchfab models (CC-BY) come from the Objaverse research mirror, saved as _incoming/models/<n>.glb. hi/lo: triangle budgets, tex: texture size.
export const HAND = [
  // The two planes that are seen up close are built by tools/build-planes.mjs; only their credit lines come from here.
  {
    n: 'spitfire',
    t: 'Supermarine Spitfire Mk.IIa',
    by: 'barking_dogo',
    uid: 'a49be5ab6d624e75b55231948a31b1b3',
    ext: 'Moving parts separated, cockpit instruments and engine-cover art replaced by project-made ones, simplified, textures resized to WebP, compressed',
  },
  {
    n: 'wildcat',
    t: 'Grumman F4F Wildcat Airplane',
    by: 'Kohl 3D (rojatsu)',
    uid: 'ac26b8bf6be44ba7b903ca7fbdedf7e4',
    ext: 'Moving parts separated, repainted markings, simplified, textures resized to WebP, compressed',
  },
  {
    n: 'zero',
    t: 'A6m3',
    by: 'manilov.ap',
    uid: '5db42f9a1fda4c5492561b61f87a9058',
    hi: 24000,
    lo: 9000,
    tex: [1024, 1024],
  },
  {
    n: 'destroyer',
    t: 'Samidare destroyer',
    by: 'everlastinggrey',
    uid: 'b37939147c854e61857f5b248f9efd29',
    hi: 30000,
    lo: 9000,
    tex: [1024, 512],
  },
  {
    n: 'titan',
    t: 'Golem Rigged',
    by: 'FourthGreen',
    uid: 'd10636462a4643898cf9b139b322d271',
    hi: 6000,
    lo: 6000,
    tex: [2048, 1024],
  },
];
const tris = (d) =>
  d
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
const kb = (f) => Math.round(fs.statSync(f).size / 1024) + 'KB';
const want = (n) => !only.length || only.includes(n);
const rows = [],
  manifest = [];
async function save(d, f) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  await io.write(f, d);
}

// 1. CC0 kits: small, keep node names because their open/close/spin clips are used in game.
for (const [dir, pack, slug] of [['isl', 'Tropical Island and Palm Trees', 'tropical-island-ecology']]) {
  const names = fs
    .readdirSync(`${IN}/${dir}`)
    .filter((f) => f.endsWith('.glb'))
    .map((f) => f.slice(0, -4));
  for (const n of names) {
    const meta = JSON.parse(fs.readFileSync(`${IN}/${dir}/${n}.json`)),
      out = `${OUT}/${dir}/${n}.glb`;
    if (want(dir)) {
      const d = await io.read(`${IN}/${dir}/${n}.glb`);
      const anim = d.getRoot().listAnimations().length;
      await d.transform(
        dedup(),
        ...(anim ? [] : [flatten(), join()]),
        weld(),
        prune(),
        meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
      );
      await save(d, out);
    }
    manifest.push({
      id: `${dir}/${n}`,
      label: meta.title.split(' (')[0],
      url: `models/${dir}/${n}.glb`,
      group: 'Island',
    });
  }
  rows.push(
    `| \`models/${dir}/*.glb\` (${names.length}) | [${pack}](https://3dassets.dev/packs/${slug}) | 3dassets.dev contributors (models reported as AI-generated with Claude Opus) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Selected files, merged static meshes, compressed |`,
  );
  console.log(dir, names.length, 'models');
}
// 2. Crew and ship are built by tools/build-crew.mjs and tools/build-ship.mjs; list them here.
for (const [n, label] of [
  ['commander', 'Commander'],
  ['officer', 'Officer'],
  ['helmsman', 'Helmsman'],
  ['navigator', 'Navigator'],
  ['sailor', 'Sailor'],
])
  manifest.push({ id: `crew/${n}`, label, url: `models/crew/${n}.glb`, group: 'Crew' });
rows.push(
  '| `models/crew/*.glb` | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox): Pilot_Male_01, Pilot_Male_02, Pilot_Male_03, Police_Male_05, Wood_Male_01, Security_Male_01, several Male_Adult avatars (full list in `tools/build-crew.mjs`) and motion clips | Microsoft | [MIT](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md), text in [licenses/rocketbox.txt](licenses/rocketbox.txt) | Converted to glTF, dressed and recoloured as 1942 navy crew, modern badges and logos removed, some faces reshaped in the game, textures resized to WebP, clips resampled |',
);
const shipProps = JSON.parse(fs.readFileSync('tools/ship/credits.json'));
rows.push(
  "| `models/ship-a.glz`, `models/ship-b.glz` (walls, doorways, pipes, berths, lockers, radar set, tables, baked light) | Made for this project | Project | Project's own | |",
);
for (const [by, url, lic, t] of shipProps)
  rows.push(
    `| \`models/ship-{a,b}.glz\` (part) | [${t}](${url}) | ${by} | ${lic} | Simplified, resized, ${/russian_food|korean_fire|Barrel_01|P-305|Electrical Switchboard/.test(t) ? 'labels repainted in English, ' : ''}merged into the ship |`,
  );
// 3. Hand-downloaded models, each in a High and a Low version.
const missing = [];
for (const h of HAND) {
  const src = `${IN}/${h.n}.glb`;
  if (h.ext) {
    rows.push(
      `| \`models/${h.n}.{hi,lo}.glb\` | [${h.t}](${SF(h.uid)}) | ${h.by} (Sketchfab) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | ${h.ext} |`,
    );
    continue;
  }
  if (!fs.existsSync(src)) {
    missing.push(h.n);
    continue;
  }
  if (want(h.n))
    for (const [q, budget, size] of [
      ['hi', h.hi, h.tex[0]],
      ['lo', h.lo, h.tex[1]],
    ]) {
      const d = await io.read(src),
        before = tris(d),
        skinned = d.getRoot().listSkins().length;
      await d.transform(
        dedup(),
        ...(skinned ? [] : [flatten(), join({ keepNamed: false })]),
        weld(),
        ...(before > budget
          ? [simplify({ simplifier: MeshoptSimplifier, ratio: budget / before, error: q === 'hi' ? 0.004 : 0.015 })]
          : []),
        prune(),
        textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 82 }),
        meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
      );
      const out = `${OUT}/${h.n}.${q}.glb`;
      await save(d, out);
      console.log(h.n, q, Math.round(before), '->', Math.round(tris(d)), 'tris', kb(out));
    }
  for (const q of ['hi', 'lo'])
    manifest.push({
      id: `${h.n}.${q}`,
      label: `${h.n} (${q === 'hi' ? 'High' : 'Low'})`,
      url: `models/${h.n}.${q}.glb`,
      group: 'Sketchfab',
    });
  rows.push(
    `| \`models/${h.n}.{hi,lo}.glb\` | [${h.t}](${SF(h.uid)}) | ${h.by} (Sketchfab) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Simplified, textures resized to WebP, compressed |`,
  );
}
fs.writeFileSync('public/models/manifest.json', JSON.stringify(manifest));
fs.writeFileSync(
  'CREDITS.md',
  `# Credits

Eyes On Radar v2 uses only third-party models and sounds that allow redistribution. Sounds and voices are listed in [AUDIO_CREDITS.md](AUDIO_CREDITS.md). The model table is generated by \`tools/build-models.mjs\`.

## Models
| File | Source | Author | Licence | Changes |
|---|---|---|---|---|
${rows.join('\n')}

## Textures and terrain
| File | Source | Licence |
|---|---|---|
| \`textures/terrain/{cliff,grass,sand}_*.jpg\`, \`textures/terrain/concrete_diff.jpg\` | [Poly Haven](https://polyhaven.com): cliff_side, aerial_grass_rock, aerial_sand, concrete_floor_02 | CC0 1.0 |
| \`textures/terrain_normal.jpg\`, \`textures/runway_*.jpg\` | [Poly Haven](https://polyhaven.com): rock_ground, asphalt_02 | CC0 1.0 |
| \`textures/ship/{deck,grip,wood,linen,planks,steel}_*.webp\` | [Poly Haven](https://polyhaven.com): linoleum_brown, metal_plate, wood_table_001, rough_linen, weathered_planks, metal_plate_02 | CC0 1.0 |
| \`textures/sky.hdr\` | [Poly Haven](https://polyhaven.com/a/kloofendal_misty_morning_puresky): kloofendal_misty_morning_puresky | CC0 1.0 |
| \`textures/ship/{chart,chartwall,letter,calendar,photo,family,status,clock,dial,board,hull18,menu,poster1,poster2}.webp\`, \`textures/ship/sign_*.webp\` | Drawn for this project (\`tools/ship/textures.mjs\`) | Project's own |
| \`textures/waternormals.jpg\` | [three.js examples](https://github.com/mrdoob/three.js/tree/dev/examples/textures) | MIT |
| \`maps/pacific_island.png\` | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen; sources include USGS, SRTM, GMTED2010, ETOPO1) | Open data, attribution given |
| \`favicon.png\` | Made for this project | Project's own |
| \`share.jpg\` | Picture from the running game, shown when the link is shared | Project's own; models see above |

## Software
three.js (MIT), n8ao (CC0 1.0), Vite (MIT), glTF Transform (MIT), meshoptimizer (MIT), sharp (Apache 2.0).

Fonts: Barlow Condensed (The Barlow Project Authors, SIL Open Font License 1.1), Special Elite (Astigmatic, Apache License 2.0), Homemade Apple (Font Diner, Apache License 2.0).

## AI use
Code, planning and in-game models without a listed source were made with Claude (Anthropic). Voices were generated with Chatterbox and Kokoro-82M; no real person's voice was copied.
`,
);
console.log('waiting for:', missing.join(', ') || 'nothing');
