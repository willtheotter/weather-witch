// Season-ahead outlooks: NOAA CPC three-month outlooks (US) and ENSO status.
import { noaaCpc } from '../data/providers/noaa';
import { weatherWitchApi } from '../data/providers/backend';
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
  const json = await noaaCpc.get(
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
    return weatherWitchApi.get(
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
  return weatherWitchApi.get(`${BACKEND}/enso`, {}, { ttl: DAY, retries: 1, persist: true });
}

export { readOutlook };

// What El Niño and La Niña typically mean in different regions, from NOAA's
// and the World Meteorological Organization's summaries of typical impacts.
// These are tendencies, not promises. First match wins.
const box = (s, w, n, e) => (p) => p.latitude >= s && p.latitude <= n && p.longitude >= w && p.longitude <= e;

const ENSO_IMPACTS = [
  {
    region: 'the Pacific Northwest',
    contains: box(42, -125, 49.5, -116),
    'El Niño': 'winters tend to run warmer and drier, with less mountain snow',
    'La Niña': 'winters tend to run cooler and wetter, with more mountain snow',
  },
  {
    region: 'California and the Southwest',
    contains: box(31, -125, 42, -103),
    'El Niño': 'winters lean wetter, especially in Southern California, though some El Niño winters stay dry',
    'La Niña': 'winters lean drier, which can deepen drought and extend fire season',
  },
  {
    region: 'the Gulf Coast and Southeast',
    contains: box(24, -103, 37, -75),
    'El Niño': 'winters tend to be cooler and wetter, with more storms across the South; Atlantic hurricane seasons tend to be quieter',
    'La Niña': 'winters tend to be warmer and drier; Atlantic hurricane seasons tend to be busier',
  },
  {
    region: 'the Ohio Valley and Great Lakes',
    contains: box(37, -95, 49, -75),
    'El Niño': 'winters tend to be milder with less snow',
    'La Niña': 'winters tend to be colder and stormier, with more rain and snow in the Ohio Valley',
  },
  {
    region: 'the northern Plains and Rockies',
    contains: box(37, -116, 49.5, -95),
    'El Niño': 'winters tend to run milder than usual',
    'La Niña': 'winters tend to run colder than usual',
  },
  {
    region: 'the Northeast',
    contains: box(37, -80, 48, -66),
    'El Niño': 'winters tend to be milder, though strong coastal storms are still possible',
    'La Niña': 'winters are mixed, often with variable snow',
  },
  {
    region: 'Australia',
    contains: box(-45, 110, -10, 155),
    'El Niño': 'conditions tend to be drier and hotter in the east, with higher bushfire risk',
    'La Niña': 'conditions tend to be wetter in the east and north, with higher flood risk',
  },
  {
    region: 'Indonesia and the Philippines',
    contains: box(-11, 94, 20, 142),
    'El Niño': 'the dry season tends to be drier, raising drought and fire risk',
    'La Niña': 'rain tends to be heavier than usual',
  },
  {
    region: 'Peru and Ecuador',
    contains: box(-20, -82, 3, -75),
    'El Niño': 'the coast can see heavy rain and flooding, and warmer seas hurt fisheries',
    'La Niña': 'the coast tends to be drier and cooler',
  },
  {
    region: 'southern Africa',
    contains: box(-35, 10, -10, 41),
    'El Niño': 'the summer rainy season tends to be drier, raising drought risk',
    'La Niña': 'the summer rainy season tends to be wetter',
  },
  {
    region: 'India',
    contains: box(6, 68, 30, 92),
    'El Niño': 'the summer monsoon tends to be weaker, with less rain',
    'La Niña': 'the summer monsoon tends to be stronger',
  },
  {
    region: 'East Africa',
    contains: box(-12, 29, 12, 52),
    'El Niño': 'the October–December short rains tend to be wetter, sometimes with flooding',
    'La Niña': 'the short rains tend to fail, raising drought risk',
  },
];

/** "In {region}, El Niño winters tend to…" for this place and phase, or null. */
export function ensoImpactFor(place, phase) {
  if (!phase || phase === 'Neutral') return null;
  const match = ENSO_IMPACTS.find((r) => r.contains(place));
  return match ? { region: match.region, text: match[phase] } : null;
}
