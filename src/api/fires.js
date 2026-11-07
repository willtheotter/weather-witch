import { getJSON } from './http.js';
import { BACKEND, SOURCES } from '../config.js';

// Current wildfire perimeters from NIFC (US). Field names vary between
// service versions, so read them defensively. Outlines are simplified to about
// 500 m, which is invisible at map zoom levels but cuts the download a lot.
export async function getFirePerimeters() {
  const data = await getJSON(
    SOURCES.firePerimeters,
    { where: '1=1', outFields: '*', outSR: 4326, geometryPrecision: 3, maxAllowableOffset: 0.005, f: 'geojson' },
    { ttl: 15 * 60 * 1000 }
  );
  return data;
}

export function describeFire(props = {}) {
  const name = props.poly_IncidentName ?? props.attr_IncidentName ?? props.IncidentName ?? 'Unnamed fire';
  const acres = props.poly_GISAcres ?? props.attr_IncidentSize ?? props.GISAcres;
  const contained = props.attr_PercentContained ?? props.PercentContained;
  return { name, acres, contained };
}

// Satellite heat detections from NASA FIRMS, through the Worker (needs a FIRMS key).
export async function getHotspots(bounds) {
  if (!BACKEND) return null;
  const { south, west, north, east } = bounds;
  return getJSON(
    `${BACKEND}/fires/hotspots`,
    { south: south.toFixed(2), west: west.toFixed(2), north: north.toFixed(2), east: east.toFixed(2) },
    { ttl: 15 * 60 * 1000, retries: 1 }
  );
}
