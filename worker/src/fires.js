// NASA FIRMS satellite heat detections (VIIRS, last 24 hours) for a map view.
// Needs a free MAP_KEY from https://firms.modaps.eosdis.nasa.gov/api/map_key/
// (5,000 transactions per 10 minutes; each source asked is one transaction).
//
// VIIRS flies on three satellites. NOAA-20 and NOAA-21 are asked together
// and merged; Suomi NPP is the fallback (in December 2026 its feed had no
// detections at all for a day, while the other two had ~108,000 each).
export const SOURCES = ['VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT'];
export const FALLBACK = 'VIIRS_SNPP_NRT';
import { cacheKey, httpError, json, numberParam } from './http.js';

export function parseCsv(text) {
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

  const area = `${west},${south},${east},${north}`;
  const ask = async (source) => {
    const res = await fetch(`https://firms.modaps.eosdis.nasa.gov/api/area/csv/${env.FIRMS_MAP_KEY}/${source}/${area}/1`, {
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw httpError(502, 'NASA FIRMS is unavailable');
    return toPoints(await res.text(), source);
  };
  const results = await Promise.allSettled(SOURCES.map(ask));
  let points = mergePoints(results.filter((r) => r.status === 'fulfilled').map((r) => r.value));
  if (results.every((r) => r.status === 'rejected')) {
    points = await ask(FALLBACK); // throws a 502 if FIRMS is down altogether
  }

  const response = json({ points }, 200, { 'Cache-Control': 'public, max-age=900' });
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}

/** FIRMS CSV → points. A non-CSV answer (an error message) gives no points. */
export function toPoints(text, source = '') {
  if (!text.trim().startsWith('latitude')) return [];
  return parseCsv(text).map((r) => ({
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    date: r.acq_date,
    time: r.acq_time ? `${r.acq_time.padStart(4, '0').slice(0, 2)}:${r.acq_time.padStart(4, '0').slice(2)}` : '',
    frp: r.frp ? Number(r.frp) : null,
    satellite: r.satellite || source,
  }));
}

/** Merges detections from several satellites, dropping near-duplicates (same ~100 m spot, same day). */
export function mergePoints(lists) {
  const seen = new Set();
  const out = [];
  for (const p of lists.flat()) {
    const key = `${p.latitude.toFixed(3)},${p.longitude.toFixed(3)},${p.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}
