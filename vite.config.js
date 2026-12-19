import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mockData from './mock/vitePlugin.mjs';

// Big libraries get their own files, so a deploy that only changes app code
// doesn't make returning visitors download React, MapLibre or the chart libraries again.
// Higher priority wins: React is claimed first, so it never ends up inside a
// library chunk that happens to import it (which would make every page
// download that library along with React).
const VENDOR_CHUNKS = [
  { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 40 },
  { name: 'map', test: /[\\/]node_modules[\\/]maplibre-gl[\\/].*\.mjs$/, priority: 30 },
  { name: 'uplot', test: /[\\/]node_modules[\\/]uplot[\\/]/, priority: 25 },
];

export default defineConfig({
  plugins: [react(), mockData()],
  test: {
    // Unit tests never reach a live API: any fetch a test didn't stub fails it.
    setupFiles: ['./test/setup.js'],
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**', 'worker/node_modules/**'],
  },
  optimizeDeps: {
    // MapLibre 6 loads a separate worker file that Vite's dev pre-bundler
    // doesn't copy, which breaks the map under `npm run dev`. Serving it
    // as-is fixes that. Production builds aren't affected either way.
    exclude: ['maplibre-gl'],
  },
  build: {
    rollupOptions: {
      output: {
        codeSplitting: { groups: VENDOR_CHUNKS },
      },
    },
    // The 3D view's MapLibre file is about 1 MB on its own and only loads when
    // someone opens 3D, so the default 500 kB warning would always fire for it.
    chunkSizeWarningLimit: 1200,
    // Source maps let browser tools and error reports point at real code
    // (Lighthouse also checks large scripts have one). Browsers only fetch
    // them when developer tools are open, so readers never download them.
    sourcemap: true,
  },
});
