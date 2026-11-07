// Historical overlays: past fire perimeters, hurricane tracks, drought timeline.
import { getJSON } from './http.js';
import { BACKEND, SOURCES } from '../config.js';

const DAY = 24 * 60 * 60 * 1000;

/** WFIGS perimeters (US, mainly 2021 onward plus certified older fires) near a place. */
export function getFireHistory(place, degrees = 1.5) {
  const { latitude: lat, longitude: lon } = place;
  return getJSON(
    SOURCES.firePerimeterHistory,
    {
      where: '1=1',
      geometry: `${lon - degrees},${lat - degrees},${lon + degrees},${lat + degrees}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      outSR: 4326,
      geometryPrecision: 3,
      maxAllowableOffset: 0.004,
      resultRecordCount: 2000,
      f: 'geojson',
    },
    { ttl: DAY, timeout: 45000 }
  );
}

export function fireYear(props = {}) {
  const raw =
    props.attr_FireDiscoveryDateTime ??
    props.FireDiscoveryDateTime ??
    props.poly_PolygonDateTime ??
    props.poly_CreateDate ??
    props.CreateDate;
  if (raw === undefined || raw === null) return null;
  const date = new Date(typeof raw === 'number' ? raw : Date.parse(raw));
  return Number.isNaN(date.getTime()) ? null : date.getUTCFullYear();
}

export async function getTracksNear(place, radiusKm = 300) {
  if (!BACKEND) return null;
  return getJSON(
    `${BACKEND}/tracks/near`,
    { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2), radiusKm, limit: 40 },
    { ttl: DAY, retries: 1 }
  );
}

export async function getDroughtHistory(place) {
  if (!BACKEND) return null;
  return getJSON(
    `${BACKEND}/drought/history`,
    { lat: place.latitude.toFixed(3), lon: place.longitude.toFixed(3) },
    { ttl: DAY, retries: 1 }
  );
}
