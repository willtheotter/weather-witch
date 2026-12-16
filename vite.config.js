import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Big libraries get their own files, so a deploy that only changes app code
// doesn't make returning visitors download React, Leaflet or Recharts again.
// Higher priority wins: React is claimed first, so it never ends up inside a
// library chunk that happens to import it (Clerk did, which made every page
// download Clerk along with React).
const VENDOR_CHUNKS = [
  { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 40 },
  { name: 'map', test: /[\\/]node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/].*\.js$/, priority: 30 },
  { name: 'charts', test: /[\\/]node_modules[\\/](recharts|d3-[^/\\]+|victory-vendor|recharts-scale|decimal\.js-light)[\\/]/, priority: 20 },
  { name: 'auth', test: /[\\/]node_modules[\\/]@clerk[\\/]/, priority: 10 },
];

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // MapLibre 6 loads a separate worker file that Vite's dev pre-bundler
    // doesn't copy, which breaks the 3D view under `npm run dev`. Serving it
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
  },
});
