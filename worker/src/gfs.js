// GET /gfs/wind
// NOAA GFS 10 m wind for the whole globe (1°, about 157 kB of GRIB2), for
// the map's wind particles. Fetched from AWS Open Data by byte range (no
// key, no rate limit) and cached here for everyone for 30 minutes, so the
// browser doesn't need the 70 kB index. Costs no Open-Meteo calls.
import { fetchGfsWind } from '../../src/data/providers/gfsIndex.ts';
import { httpError } from './http.js';

const TTL = 30 * 60;

export async function handleGfsWind(request, env, ctx) {
  const key = new Request(`${new URL(request.url).origin}/__cache/gfs-wind`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;

  let wind;
  try {
    wind = await fetchGfsWind();
  } catch (err) {
    console.error('GFS wind failed', err);
    throw httpError(502, 'NOAA GFS wind is not available right now');
  }
  const response = new Response(wind.bytes, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Cache-Control': `public, max-age=${TTL}`,
      'X-GFS-Run': new Date(wind.run).toISOString(),
      'X-GFS-Forecast-Hour': String(wind.fh),
    },
  });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
