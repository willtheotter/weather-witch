// GET /alerts?point=lat,lon
// Active NWS watches, warnings and advisories at a point (US only), from
// api.weather.gov. The NWS asks every client to send an identifying
// User-Agent, which browsers can't set, so the app comes through here. One
// cached answer per ~100 m cell serves every visitor for 60 seconds, which
// keeps us far below NWS's (unpublished) rate limit.
import { httpError, json } from './http.js';

const NWS = 'https://api.weather.gov/alerts/active';
export const USER_AGENT = 'WeatherWitch/1.0 (weatherwitch.app; https://weatherwitch.app/?tab=about)';
const TTL = 60;

// Only what the app shows. Geometry is dropped: the map draws alert areas
// from the NWS GIS service, which already joins zone outlines.
const KEEP = ['id', 'event', 'headline', 'severity', 'urgency', 'certainty', 'description', 'instruction', 'areaDesc', 'onset', 'effective', 'ends', 'expires', 'senderName', 'messageType'];

export function parsePoint(value) {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(value ?? '');
  if (!m) throw httpError(400, 'point must be lat,lon');
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw httpError(400, 'point is out of range');
  return `${lat.toFixed(3)},${lon.toFixed(3)}`;
}

export function slimAlerts(geojson) {
  return {
    type: 'FeatureCollection',
    updated: geojson?.updated ?? null,
    features: (geojson?.features ?? []).map((f) => ({
      type: 'Feature',
      id: f.id,
      geometry: null,
      properties: Object.fromEntries(KEEP.filter((k) => f.properties?.[k] !== undefined).map((k) => [k, f.properties[k]])),
    })),
  };
}

export async function handleAlerts(request, env, ctx) {
  const url = new URL(request.url);
  const point = parsePoint(url.searchParams.get('point'));
  const key = new Request(`${url.origin}/alerts?point=${point}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;

  const upstream = await fetch(`${NWS}?point=${point}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/geo+json' },
    signal: AbortSignal.timeout(15000),
  }).catch((err) => {
    throw httpError(504, err?.name === 'TimeoutError' ? 'api.weather.gov took too long to answer' : 'api.weather.gov could not be reached');
  });
  // A point outside NWS coverage (e.g. over the ocean or abroad) is a 400 from
  // NWS; that's "no alerts here", not an error.
  if (upstream.status === 400 || upstream.status === 404) {
    return json(slimAlerts(null), 200, { 'Cache-Control': `public, max-age=${TTL}` });
  }
  if (!upstream.ok) throw httpError(502, `api.weather.gov answered ${upstream.status}`);

  const response = json(slimAlerts(await upstream.json()), 200, { 'Cache-Control': `public, max-age=${TTL}` });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
