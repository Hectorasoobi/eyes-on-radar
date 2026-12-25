// node tools/blanket/bake.mjs   (the dev server must be running on port 5173)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import zlib from 'node:zlib';
const r = spawnSync(
    'node',
    [
      '_incoming/film/eval.mjs',
      'tools/blanket/bake.js',
      `BAKE(${process.argv[2] ?? ''})`,
      'low',
      '640,400',
      '6',
      '1',
      '170',
      'http://localhost:5173/',
    ],
    { encoding: 'utf8', maxBuffer: 1 << 28 },
  ),
  line = r.stdout.split('\n').find((l) => l.startsWith('{"info"'));
if (!line) {
  console.log(r.stdout.slice(0, 2000), r.stderr);
  process.exit(1);
}
const { info, data } = JSON.parse(line),
  gz = zlib.gzipSync(Buffer.from(data, 'base64'), { level: 9 });
fs.writeFileSync('public/models/blanket.glz', gz);
console.log(info, 'file', gz.length);
