import { getJSON } from './http.js';
import { SOURCES } from '../config.js';

let cached = null;

// Current US Drought Monitor polygons (updated weekly). DM = 0..4 for D0..D4.
export async function getDroughtMap() {
  if (cached) return cached;
  cached = await getJSON(SOURCES.drought, {
    where: '1=1',
    outFields: 'DM',
    outSR: 4326,
    geometryPrecision: 3,
    maxAllowableOffset: 0.01,
    f: 'geojson',
  });
  return cached;
}

export const DROUGHT_LEVELS = [
  { dm: 0, label: 'Abnormally dry', color: '#f5e663' },
  { dm: 1, label: 'Moderate drought', color: '#f6c66e' },
  { dm: 2, label: 'Severe drought', color: '#ef9a2f' },
  { dm: 3, label: 'Extreme drought', color: '#d6402b' },
  { dm: 4, label: 'Exceptional drought', color: '#7d1b17' },
];
