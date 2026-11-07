// NASA FIRMS satellite heat detections (VIIRS, last 24 hours) for a map view.
// Needs a free MAP_KEY from https://firms.modaps.eosdis.nasa.gov/api/map_key/
import { cacheKey, httpError, json, numberParam } from './http.js';

function parseCsv(text) {
  const [header, ...lines] = text.trim().split('\n');
  const cols = header.split(',');
  return lines.map((line) => {
    const values = line.split(',');
    return Object.fromEntries(cols.map((c, i) => [c, values[i]]));
  });
}

export async function handleHotspots(request, env, ctx) {
  if (!env.FIRMS_MAP_KEY) throw httpError(501, 'Fire detections are not configured');
  const url = new URL(request.url);
  const round = (n) => Math.round(n * 10) / 10;
  const south = round(numberParam(url, 'south', { min: -90, max: 90 }));
  const north = round(numberParam(url, 'north', { min: -90, max: 90 }));
  const west = round(numberParam(url, 'west', { min: -180, max: 180 }));
  const east = round(numberParam(url, 'east', { min: -180, max: 180 }));
  if (north <= south || east <= west) throw httpError(400, 'Invalid bounds');
  if ((north - south) * (east - west) > 1600) {
    return json({ points: [], note: 'Zoom in to see heat detections.' }, 200, { 'Cache-Control': 'public, max-age=900' });
  }

  const key = cacheKey(request, `hotspots/${south},${west},${north},${east}`);
  const hit = await caches.default.match(key);
  if (hit) return hit;

  const res = await fetch(
    `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${env.FIRMS_MAP_KEY}/VIIRS_SNPP_NRT/${west},${south},${east},${north}/1`
  );
  if (!res.ok) throw httpError(502, 'NASA FIRMS is unavailable');
  const text = await res.text();
  const points = text.trim().startsWith('latitude')
    ? parseCsv(text).map((r) => ({
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        date: r.acq_date,
        time: r.acq_time ? `${r.acq_time.padStart(4, '0').slice(0, 2)}:${r.acq_time.padStart(4, '0').slice(2)}` : '',
        frp: r.frp ? Number(r.frp) : null,
      }))
    : [];

  const response = json({ points }, 200, { 'Cache-Control': 'public, max-age=900' });
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}
