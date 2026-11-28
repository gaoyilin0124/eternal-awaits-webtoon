import { defineConfig } from 'vite';
import { publicManifest } from './build/public-manifest.js';

export default defineConfig({
  base: '/eternal-awaits-webtoon/',
  build: { target: 'es2022' },
  plugins: [publicManifest()],
});
