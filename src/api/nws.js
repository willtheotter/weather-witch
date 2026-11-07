import { getJSON } from './http.js';
import { SOURCES } from '../config.js';

// National Weather Service alerts. US locations only.
export async function getAlerts(place) {
  const point = `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;
  const data = await getJSON(
    SOURCES.nwsAlerts,
    { point },
    { ttl: 5 * 60 * 1000, retries: 1, headers: { Accept: 'application/geo+json' } }
  );
  return (data.features ?? []).map((f) => ({
    id: f.id,
    event: f.properties.event,
    headline: f.properties.headline,
    severity: f.properties.severity,
    description: f.properties.description,
    instruction: f.properties.instruction,
    ends: f.properties.ends ?? f.properties.expires,
  }));
}
