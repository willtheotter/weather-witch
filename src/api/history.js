// Historical overlays: past fire perimeters, hurricane tracks, drought timeline.
import { weatherWitchApi } from '../data/providers/backend';
import { BACKEND } from '../config.js';

const DAY = 24 * 60 * 60 * 1000;

export { getFireHistory } from '../data/providers/fires';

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
  return weatherWitchApi.get(
    `${BACKEND}/tracks/near`,
    { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2), radiusKm, limit: 40 },
    { ttl: DAY, retries: 1 }
  );
}

export async function getDroughtHistory(place) {
  if (!BACKEND) return null;
  return weatherWitchApi.get(
    `${BACKEND}/drought/history`,
    { lat: place.latitude.toFixed(3), lon: place.longitude.toFixed(3) },
    { ttl: DAY, retries: 1 }
  );
}
