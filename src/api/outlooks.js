// Season-ahead outlooks: NOAA CPC three-month outlooks (US) and ENSO status.
import { getJSON } from './http.js';
import { BACKEND, SOURCES } from '../config.js';

const DAY = 24 * 60 * 60 * 1000;

function readOutlook(json) {
  const attrs = json?.features?.[0]?.attributes;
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

async function queryOutlook(base, place) {
  const json = await getJSON(
    base,
    {
      geometry: `${place.longitude},${place.latitude}`,
      geometryType: 'esriGeometryPoint',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      returnGeometry: false,
      f: 'json',
    },
    { ttl: DAY, retries: 1 }
  );
  return readOutlook(json);
}

/** { precipitation, temperature } for the next three-month season. */
export async function getSeasonalOutlook(place) {
  if (BACKEND) {
    return getJSON(
      `${BACKEND}/outlook`,
      { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2) },
      { ttl: DAY, retries: 1 }
    );
  }
  const [precipitation, temperature] = await Promise.all([
    queryOutlook(SOURCES.cpcPrecipOutlook, place).catch(() => null),
    queryOutlook(SOURCES.cpcTempOutlook, place).catch(() => null),
  ]);
  return { precipitation, temperature };
}

/** Oceanic Niño Index history and current phase (through the Worker). */
export async function getEnso() {
  if (!BACKEND) return null;
  return getJSON(`${BACKEND}/enso`, {}, { ttl: DAY, retries: 1, persist: true });
}

export { readOutlook };
