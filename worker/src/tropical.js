// Active tropical storms from the National Hurricane Center (Atlantic, eastern
// and central Pacific). NHC's feed doesn't allow browser requests from other
// sites, so the Worker fetches it and caches it for everyone for 10 minutes.
//
//   GET /tropical  →  { storms: [...], updated }

import { httpError, json } from './http.js';

const FEED = 'https://www.nhc.noaa.gov/CurrentStorms.json';
const TTL = 600;
const BASIN = { al: 'AT', ep: 'EP', cp: 'CP' };

// NHC's official 5-day cone graphic for a storm id like "al052026".
function coneImage(id) {
  const m = /^(al|ep|cp)(\d{2})(\d{4})$/i.exec(id ?? '');
  if (!m) return null;
  const basin = BASIN[m[1].toLowerCase()];
  return `https://www.nhc.noaa.gov/storm_graphics/${basin}${m[2]}/${id.toUpperCase()}_5day_cone_with_line_and_wind_sm2.png`;
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export async function handleTropical(request, env, ctx) {
  const cache = caches.default;
  const key = new Request('https://cache.weatherwitch.internal/tropical');
  const hit = await cache.match(key);
  if (hit) return hit;

  const res = await fetch(FEED, { headers: { 'User-Agent': 'WeatherWitch (weatherwitch.app)', Accept: 'application/json' } });
  if (!res.ok) throw httpError(502, `The hurricane center answered ${res.status}`);
  const data = await res.json();

  const storms = (data?.activeStorms ?? [])
    .map((s) => ({
      id: s.id,
      name: s.name,
      classification: s.classification,
      intensityKt: num(s.intensity),
      pressureMb: num(s.pressure),
      latitude: num(s.latitudeNumeric),
      longitude: num(s.longitudeNumeric),
      movementDir: num(s.movementDir),
      lastUpdate: s.lastUpdate ?? null,
      advisoryUrl: s.publicAdvisory?.url ?? null,
      graphicsUrl: s.binNumber ? `https://www.nhc.noaa.gov/graphics_${String(s.binNumber).toLowerCase()}.shtml` : null,
      coneImage: coneImage(s.id),
    }))
    .filter((s) => s.latitude !== null && s.longitude !== null);

  const response = json({ storms, updated: new Date().toISOString() }, 200, { 'Cache-Control': `public, max-age=${TTL}` });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
