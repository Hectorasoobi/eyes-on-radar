// Multi-Nation FGAddon Harvester (GNU GPL v2+ source models)
// Pulls ONLY from https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/
// Converts iconic USA / Great Britain / Japan WW2 fighters (.ac -> .glb) into public/models/.
// Textures (.png or SGI .rgb) are decoded + downscaled to 256px via ffmpeg.
// Any model that fails or exceeds the web budget after pruning is skipped gracefully.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  fetchBuffer,
  parseAc3d,
  flattenObjects,
  buildMeshPrimitives,
  packGlb,
} from './harvest-fgaddon.mjs';

const ROOT = process.cwd();
const OUT_MODELS = path.join(ROOT, 'public', 'models');
const TMP = path.join(ROOT, '.tmp_nations');
const MAX_GLB = 2.6 * 1024 * 1024;
fs.mkdirSync(TMP, { recursive: true });

const INTERIOR_RE =
  /(cockpit|pilot|panel|instrument|needle|gauge|seat|stick|pedal|switch|knob|lever|screw|placard|throttle|trim|compass|magneto|primer|gunsight|reflector|rgs|harness|oxygen|dial|bezel|hotspot|light|shadow|propdisc|propdisk|pdisk|blur|disc\b|disk\b)/i;
const PROP_RE = /(prop|spinner|blade|helice|hub)/i;
const GEAR_RE = /(wheel|gear|strut|tyre|tire|oleo|roue|uc[-_ ]|leg|door|tailwheel)/i;
const GLASS_RE = /(canopy|glass|windscreen|windshield|hood|vitre|transparent)/i;

const SPECS = [
  { out: 'p51d-mustang.glb', dir: 'p51d/Models', ac: 'P-51D-25NA.ac' },
  { out: 'f4u-corsair.glb', dir: 'F4U/Models', ac: 'f4u.ac', extraBody: ['lwing.ac', 'rwing.ac'] },
  { out: 'spitfire-mk9.glb', dir: 'spitfireIX/Models', ac: 'spitfire9.ac', extraProp: 'Propeller/propeller.ac' },
  { out: 'hurricane-mk2.glb', dir: 'Hurricane/Models', ac: 'hurricane-ver-27.ac' },
  { out: 'a6m2-zero.glb', dir: 'A6M2/Models', ac: 'a6m2.ac' },
  { out: 'ki84-hayate.glb', dir: 'Ki-84/Models', ac: 'ki-84.ac' },
  { out: 'p47-thunderbolt.glb', dir: 'P47/Models', ac: 'p47d-30.ac' },
];

// Authentic Rolls-Royce Merlin V12 loop for Spitfire / Hurricane (FGAddon spitfireIX/Hurricane Sounds)
const AUDIO_JOBS = [
  {
    out: 'engine_merlin.mp3',
    candidates: ['spitfireIX/Sounds/merlin_rpm2.wav', 'Hurricane/Sounds/merlin_rpm2.wav', 'Spitfire/Sounds/merlin_rpm2.wav'],
    args: ['-t', '6', '-ac', '1', '-ar', '22050', '-b:a', '80k'],
  },
];

async function harvestAudio() {
  const outDir = path.join(ROOT, 'public', 'audio');
  for (const j of AUDIO_JOBS) {
    const dst = path.join(outDir, j.out);
    if (fs.existsSync(dst)) continue;
    for (const c of j.candidates) {
      try {
        const buf = await fetchBuffer(c);
        if (buf.length < 10240 || buf.subarray(0, 4).toString('ascii') !== 'RIFF') continue;
        const tmp = path.join(TMP, `${j.out}.wav`);
        fs.writeFileSync(tmp, buf);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, ...j.args, dst], { stdio: 'ignore' });
        console.log(`OK   AUDIO ${j.out} <- ${c} (${(fs.statSync(dst).size / 1024).toFixed(0)} KB)`);
        break;
      } catch (err) {
        console.warn(`  .. audio ${c}: ${err.message}`);
      }
    }
  }
}

function convertTexture(buf, rawName, key) {
  const ext = path.extname(rawName).toLowerCase();
  const inExt = ext === '.rgb' || ext === '.rgba' || ext === '.sgi' ? '.sgi' : ext || '.png';
  const inPath = path.join(TMP, `${key}_in${inExt}`);
  const outPath = path.join(TMP, `${key}_out.png`);
  fs.writeFileSync(inPath, buf);
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', inPath, '-vf', "scale='min(256,iw)':'min(256,ih)':flags=area", '-frames:v', '1', outPath],
    { stdio: 'ignore' }
  );
  const png = fs.readFileSync(outPath);
  if (png.length < 512 || png[0] !== 0x89) throw new Error('bad png output');
  return png;
}

async function fetchTexture(dir, texPath, key) {
  const base = texPath.replace(/\\/g, '/');
  const stem = base.replace(/\.[^.]+$/, '');
  const candidates = [base, `${stem}.png`, `${stem}.rgb`, path.posix.basename(base)];
  for (const c of [...new Set(candidates)]) {
    try {
      const buf = await fetchBuffer(`${dir}/${c}`);
      if (buf.length < 1024 || buf.subarray(0, 15).toString('ascii').includes('<')) continue;
      return convertTexture(buf, c, key);
    } catch {
      // try next candidate
    }
  }
  return null;
}

function objDiag(o) {
  let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
  for (const [x, y, z] of o.vertices) {
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (y < mny) mny = y; if (y > mxy) mxy = y;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  }
  return Math.hypot(mxx - mnx, mxy - mny, mxz - mnz);
}

async function harvestModel(spec) {
  const outPath = path.join(OUT_MODELS, spec.out);
  const acBuf = await fetchBuffer(`${spec.dir}/${spec.ac}`);
  const acTxt = acBuf.toString('utf8');
  if (!acTxt.startsWith('AC3D')) throw new Error('not AC3D');
  const parsed = parseAc3d(acTxt);
  const all = flattenObjects(parsed.root).filter((o) => !INTERIOR_RE.test(o.name || ''));
  if (all.length === 0) throw new Error('no geometry');

  for (const eb of spec.extraBody || []) {
    const exb = await fetchBuffer(`${spec.dir}/${eb}`);
    const exp = parseAc3d(exb.toString('utf8'));
    all.push(...flattenObjects(exp.root).filter((o) => !INTERIOR_RE.test(o.name || '')));
  }

  // Textures
  const texBuffers = new Map();
  const texNames = [...new Set(all.map((o) => o.texture).filter(Boolean))];
  let ti = 0;
  for (const t of texNames) {
    const key = path.posix.basename(t.replace(/\\/g, '/'));
    if (texBuffers.has(key)) continue;
    const png = await fetchTexture(spec.dir, t, `${spec.out}_${ti++}`);
    if (png) texBuffers.set(key, png);
  }

  // Nose orientation (same convention as harvest-fgaddon.mjs)
  let minX = 1e9, maxX = -1e9, noseSum = 0, noseN = 0;
  for (const o of all) {
    let cx = 0;
    for (const [x] of o.vertices) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      cx += x;
    }
    cx /= o.vertices.length || 1;
    if (PROP_RE.test(o.name || '')) {
      noseSum += cx;
      noseN += 1;
    }
  }
  const mid = (minX + maxX) * 0.5;
  const noseAvg = noseN > 0 ? noseSum / noseN : minX;
  const mapCoord = noseAvg < mid ? ([x, y, z]) => [-z, y, x] : ([x, y, z]) => [z, y, -x];

  // Optional separate propeller blade mesh (centred on the spinner)
  const extraObjs = [];
  if (spec.extraProp) {
    const exBuf = await fetchBuffer(`${spec.dir}/${spec.extraProp}`);
    const exParsed = parseAc3d(exBuf.toString('utf8'));
    const ex = flattenObjects(exParsed.root);
    const exDir = `${spec.dir}/${path.posix.dirname(spec.extraProp)}`;
    for (const o of ex) {
      if (o.texture) {
        const key = path.posix.basename(o.texture.replace(/\\/g, '/'));
        if (!texBuffers.has(key)) {
          const png = await fetchTexture(exDir, o.texture, `${spec.out}_x${ti++}`);
          if (png) texBuffers.set(key, png);
        }
      }
    }
    const centroid = (list) => {
      let s = [0, 0, 0], n = 0;
      for (const o of list) for (const v of o.vertices) { s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; n++; }
      return s.map((v) => v / (n || 1));
    };
    const spin = all.filter((o) => PROP_RE.test(o.name || ''));
    const sc = centroid(spin.length ? spin : all);
    const ec = centroid(ex);
    for (const o of ex) {
      o.vertices = o.vertices.map(([x, y, z]) => [x - ec[0] + sc[0], y - ec[1] + sc[1], z - ec[2] + sc[2]]);
      extraObjs.push(o);
    }
  }

  const resolveTex = (raw) => (raw && texBuffers.has(raw) ? raw : '');
  const isGlassObj = (o) => GLASS_RE.test(o.name || '') && !o.texture;

  for (const minDiag of [0, 0.05, 0.1, 0.18, 0.3, 0.45]) {
    const objs = all.filter((o) => minDiag === 0 || objDiag(o) >= minDiag);
    const isNoseProp = (o) => {
      if (!PROP_RE.test(o.name || '')) return false;
      let cx = 0;
      for (const [x] of o.vertices) cx += x;
      cx /= o.vertices.length || 1;
      const edge = noseAvg < mid ? minX : maxX;
      return Math.abs(cx - edge) < 0.3 * (maxX - minX);
    };
    const props = objs.filter(isNoseProp);
    if (extraObjs.length && props.length) props.push(...extraObjs);
    const gear = objs.filter((o) => !isNoseProp(o) && GEAR_RE.test(o.name || ''));
    const body = objs.filter((o) => !isNoseProp(o) && !GEAR_RE.test(o.name || ''));
    const opts = { resolveTex, isGlassObj };
    const groups = [{ name: 'airframe', ...buildMeshPrimitives(body, parsed.materials, mapCoord, { ...opts, centerPivot: false }) }];
    if (gear.length) groups.push({ name: 'gear', ...buildMeshPrimitives(gear, parsed.materials, mapCoord, { ...opts, centerPivot: false }) });
    if (props.length) {
      const pb = buildMeshPrimitives(props, parsed.materials, mapCoord, { ...opts, centerPivot: true });
      groups.push({ name: 'propeller', buckets: pb.buckets, translation: pb.pivotTranslation });
    }
    const glb = packGlb({ groups, texBuffers });
    if (glb.length <= MAX_GLB && glb.length > 20480) {
      fs.writeFileSync(outPath, glb);
      return {
        bytes: glb.length,
        textures: texBuffers.size,
        objs: objs.length,
        gear: gear.length,
        props: props.length,
        minDiag,
      };
    }
    console.log(`  .. ${spec.out} ${(glb.length / 1024).toFixed(0)} KB at minDiag=${minDiag}, pruning`);
  }
  throw new Error('over web budget after pruning');
}

async function main() {
  await harvestAudio();
  const only = process.argv.slice(2);
  const ok = [];
  for (const spec of SPECS) {
    if (only.length && !only.some((o) => spec.out.includes(o))) continue;
    try {
      const r = await harvestModel(spec);
      ok.push(spec.out);
      console.log(
        `OK   ${spec.out.padEnd(20)} <- ${spec.dir}/${spec.ac} (${(r.bytes / 1024).toFixed(0)} KB, tex ${r.textures}, objs ${r.objs}, gear ${r.gear}, prop ${r.props}, prune ${r.minDiag})`
      );
    } catch (err) {
      console.warn(`SKIP ${spec.out}: ${err.message}`);
    }
  }
  console.log(`\nNations harvest: ${ok.length}/${SPECS.length} models -> ${ok.join(', ')}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.rmSync(path.join(ROOT, '.tmp_fgaddon'), { recursive: true, force: true });
  });
