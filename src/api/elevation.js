import { getJSON } from './http.js';

const ELEVATION = 'https://api.open-meteo.com/v1/elevation';

/** Ground elevation in meters (90 m terrain model), or null over open water or on a miss. */
export async function getElevation(lat, lon) {
  const data = await getJSON(
    ELEVATION,
    { latitude: lat.toFixed(4), longitude: lon.toFixed(4) },
    { ttl: 24 * 60 * 60 * 1000 }
  );
  const value = data?.elevation?.[0];
  return Number.isFinite(value) ? value : null;
}
