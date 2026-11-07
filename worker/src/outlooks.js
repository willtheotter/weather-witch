// El Niño / La Niña (Oceanic Niño Index) and NOAA CPC three-month outlooks.
import { cacheKey, json, numberParam } from './http.js';

const ONI_URL = 'https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt';
const CPC = 'https://mapservices.weather.noaa.gov/vector/rest/services/outlooks';

export const phaseOf = (a) => (a >= 0.5 ? 'El Niño' : a <= -0.5 ? 'La Niña' : 'Neutral');

/** Parses lines like "DJF 1950  24.72  -1.53". */
export function parseOni(text) {
  return text
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length >= 4 && /^[A-Z]{3}$/.test(parts[0]) && /^\d{4}$/.test(parts[1]))
    .map(([season, year, , anomaly]) => ({ season, year: Number(year), anomaly: Number(anomaly) }))
    .filter((r) => Number.isFinite(r.anomaly));
}

export async function handleEnso(request, env, ctx) {
  const key = cacheKey(request, 'enso');
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const res = await fetch(ONI_URL);
  if (!res.ok) return json({ error: 'The ENSO index is unavailable' }, 502);
  const seasons = parseOni(await res.text());
  const latest = seasons[seasons.length - 1];
  const response = json(
    { current: latest ? { ...latest, phase: phaseOf(latest.anomaly) } : null, seasons },
    200,
    { 'Cache-Control': 'public, max-age=86400' }
  );
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}

function readOutlook(body) {
  const attrs = body?.features?.[0]?.attributes;
  if (!attrs) return null;
  const entries = Object.entries(attrs);
  const find = (re) => entries.find(([k]) => re.test(k))?.[1];
  const cat = String(find(/^cat/i) ?? find(/categ/i) ?? '').trim();
  const prob = Number(find(/^prob/i) ?? find(/prob/i));
  const season = find(/valid_seas|season|valid/i);
  return {
    category: /^a/i.test(cat) ? 'above' : /^b/i.test(cat) ? 'below' : /^n/i.test(cat) ? 'normal' : 'equal',
    probability: Number.isFinite(prob) ? prob : null,
    season: season ? String(season) : null,
  };
}

async function queryLayer(service, lat, lon) {
  const url =
    `${CPC}/${service}/MapServer/0/query?geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326` +
    '&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json';
  const res = await fetch(url);
  if (!res.ok) return null;
  return readOutlook(await res.json());
}

export async function handleOutlook(request, env, ctx) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 }).toFixed(2);
  const lon = numberParam(url, 'lon', { min: -180, max: 180 }).toFixed(2);
  const key = cacheKey(request, `outlook/${lat},${lon}`);
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const [precipitation, temperature] = await Promise.all([
    queryLayer('cpc_sea_precip_outlk', lat, lon).catch(() => null),
    queryLayer('cpc_sea_temp_outlk', lat, lon).catch(() => null),
  ]);
  const response = json({ precipitation, temperature }, 200, { 'Cache-Control': 'public, max-age=21600' });
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}
