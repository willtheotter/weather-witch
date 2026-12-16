import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Big libraries get their own files, so a deploy that only changes app code
// doesn't make returning visitors download React, Leaflet or Recharts again.
const VENDOR_CHUNKS = [
  ['react', /node_modules\/(react|react-dom|scheduler)\//],
  ['map', /node_modules\/(leaflet|react-leaflet|@react-leaflet)\//],
  ['charts', /node_modules\/(recharts|d3-[^/]+|victory-vendor|recharts-scale|decimal\.js-light)\//],
  ['auth', /node_modules\/@clerk\//],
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
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const hit = VENDOR_CHUNKS.find(([, pattern]) => pattern.test(id));
          return hit ? hit[0] : undefined;
        },
      },
    },
    // The 3D view's MapLibre file is about 1 MB on its own and only loads when
    // someone opens 3D, so the default 500 kB warning would always fire for it.
    chunkSizeWarningLimit: 1200,
  },
});
