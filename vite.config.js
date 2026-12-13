import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base ensures assets resolve cleanly on both localhost and GitHub Pages (/eyes-on-radar/)
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
  server: {
    port: 5173,
    open: false,
  },
});
