// Copies MapLibre's web worker into public/vendor (runs before `dev` and `build`).
// MapLibre 6 finds its worker next to its own module (import.meta.url), which
// does not exist once the bundler has merged it into a chunk; the map then
// fails with "Worker failed to load". Serving the worker from our own origin
// also keeps the CSP at worker-src 'self' blob:.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/vendor', { recursive: true });
copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/vendor/maplibre-gl-worker.mjs');
