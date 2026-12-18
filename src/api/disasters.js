// Disaster history: NOAA Storm Events near a place (US, through the Worker),
// and NASA's event archive for everywhere else.
import { EONET, nasaEonet } from '../data/providers/eonet';
import { weatherWitchApi } from '../data/providers/backend';
import { BACKEND } from '../config.js';
import { EONET_CATEGORIES } from './eonet.js';

const DAY = 24 * 60 * 60 * 1000;
export const HISTORY_RADIUS_KM = 150;

export function getDisasterHistory(place) {
  if (!BACKEND) return Promise.resolve(null);
  return weatherWitchApi.get(
    `${BACKEND}/disasters/history`,
    { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2), radiusKm: HISTORY_RADIUS_KM },
    { ttl: DAY, retries: 1, timeout: 30000 }
  );
}

/** NASA EONET events within about radiusKm since 2000, open and closed. */
/** How far around a place the NASA event history looks. */
export const EONET_HISTORY_KM = 600;

export async function getEonetHistory(place, radiusKm = EONET_HISTORY_KM) {
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(0.2, Math.cos((place.latitude * Math.PI) / 180)));
  const bbox = [place.longitude - dLon, place.latitude + dLat, place.longitude + dLon, place.latitude - dLat].map((v) => v.toFixed(2)).join(',');
  const data = await nasaEonet.get(
    EONET,
    { status: 'all', start: '2000-01-01', bbox, limit: 300 },
    { ttl: DAY, retries: 1, timeout: 30000 }
  );
  return (data?.events ?? [])
    .map((e) => {
      const point = (e.geometry ?? []).find((g) => g.type === 'Point');
      return point
        ? {
            id: e.id,
            title: e.title,
            category: e.categories?.[0]?.id,
            categoryLabel: EONET_CATEGORIES[e.categories?.[0]?.id] ?? e.categories?.[0]?.title,
            date: point.date,
            longitude: point.coordinates[0],
            latitude: point.coordinates[1],
            url: e.sources?.[0]?.url ?? null,
          }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
