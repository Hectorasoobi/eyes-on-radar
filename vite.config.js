import fs from 'node:fs';
import { defineConfig } from 'vite';

// Only while developing: the face editor (face.html) saves its numbers into src/story/faces.json.
const saveFace = {
  name: 'save-face',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__face', (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        return res.end();
      }
      let body = '';
      req.on('data', (c) => {
        if (body.length < 1e4) body += c;
      });
      req.on('end', () => {
        try {
          const { who, face } = JSON.parse(body),
            F = JSON.parse(fs.readFileSync('src/story/faces.json', 'utf8'));
          if (!/^[a-z]{2,20}$/.test(who)) throw new Error('unknown name');
          F[who] = Object.fromEntries(
            Object.entries(face).filter(([k, v]) => /^[a-zA-Z]{2,12}$/.test(k) && Number.isFinite(v)),
          );
          if (!Object.keys(F[who]).length) delete F[who];
          fs.writeFileSync('src/story/faces.json', JSON.stringify(F, null, 1) + '\n');
          res.end('ok');
        } catch (e) {
          res.statusCode = 400;
          res.end(e.message);
        }
      });
    });
  },
};

export default defineConfig({
  // Relative base ensures assets resolve cleanly on both localhost and GitHub Pages (/eyes-on-radar/)
  base: './',
  plugins: [saveFace],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2022',
  },
  server: {
    port: 5173,
    open: false,
  },
});
