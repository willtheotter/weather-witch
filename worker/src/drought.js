// GET /drought
// The current US Drought Monitor map (D0–D4 polygons), released weekly on
// Thursday. Official source: the USDM ArcGIS feature service, simplified
// to ~1 km (about 100 kB). If it fails, IEM's copy of the same map (about
// 4 MB, unsimplified). One cached copy serves every visitor for 12 hours.
import { httpError, json } from './http.js';

export const USDM =
  'https://services5.arcgis.com/0OTVzJS4K09zlixn/arcgis/rest/services/USDM_current/FeatureServer/0/query' +
  '?where=1%3D1&outFields=DM,ValidStart,ValidEnd&outSR=4326&geometryPrecision=3&maxAllowableOffset=0.01&f=geojson';
export const IEM_USDM = 'https://mesonet.agron.iastate.edu/geojson/usdm.py';
const TTL = 12 * 3600;

const isoDay = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null);

/** Same shape from either source: properties { DM, validStart, validEnd }, plus the source's credit. */
export function normalize(geojson, source) {
  const features = (geojson?.features ?? []).map((f) => {
    const p = f.properties ?? {};
    const dm = Number(p.DM ?? p.dm);
    return {
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        DM: dm,
        validStart: p.ValidStart ? isoDay(p.ValidStart) : p.date ?? null,
        validEnd: p.ValidEnd ? isoDay(p.ValidEnd) : null,
      },
    };
  });
  if (!features.length || features.some((f) => !(f.properties.DM >= 0 && f.properties.DM <= 4))) {
    throw httpError(502, `${source} sent an unexpected drought map`);
  }
  return {
    type: 'FeatureCollection',
    source,
    validStart: features[0].properties.validStart,
    validEnd: features[0].properties.validEnd,
    features,
  };
}

async function load(url, source) {
  const res = await fetch(url, { headers: { Accept: 'application/geo+json, application/json' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw httpError(502, `${source} answered ${res.status}`);
  return normalize(await res.json(), source);
}

export async function handleDrought(request, env, ctx) {
  const key = new Request(`${new URL(request.url).origin}/__cache/drought`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;

  let map;
  try {
    map = await load(USDM, 'usdm');
  } catch (err) {
    console.error('USDM feature service failed, using IEM', err);
    map = await load(IEM_USDM, 'iem');
  }
  const response = json(map, 200, { 'Cache-Control': `public, max-age=${TTL}` });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
