// Fails if a file under public/ has no line in the credits files.
import fs from 'node:fs';
import path from 'node:path';
const text = fs.readFileSync('CREDITS.md', 'utf8') + fs.readFileSync('AUDIO_CREDITS.md', 'utf8');
const pats = [...text.matchAll(/`([\w./{},*-]+)`/g)]
  .map((m) => m[1])
  .filter((p) => p.includes('/') || p.includes('.'))
  .flatMap(function ex(p) {
    const m = p.match(/^(.*?)\{([^}]+)\}(.*)$/);
    return m ? m[2].split(',').flatMap((o) => ex(m[1] + o + m[3])) : [p];
  });
const re = pats.map(
  (p) => new RegExp('^' + p.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*') + (p.endsWith('/') ? '.*' : '') + '$'),
);
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.posix.join(d, e.name)) : [path.posix.join(d, e.name)]));
const files = walk('public'),
  bad = files.map((f) => f.slice(7)).filter((f) => !f.endsWith('/manifest.json') && !re.some((r) => r.test(f)));
console.log(files.length, 'files,', bad.length, 'without credit', bad.join('\n'));
console.log('public size', (files.reduce((a, f) => a + fs.statSync(f).size, 0) / 1e6).toFixed(1) + 'MB');
process.exit(bad.length ? 1 : 0);
