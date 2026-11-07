// Calls to the weather-witch-api Worker. Every function returns null when no
// backend is configured, so callers can fall back gracefully.
import { getJSON, sendJSON } from './http.js';
import { BACKEND } from '../config.js';

export const hasBackend = Boolean(BACKEND);

export async function getAIReading(facts) {
  if (!BACKEND) return null;
  return sendJSON(`${BACKEND}/reading`, { body: facts });
}

export async function getEventsNear(place, { radiusKm = 200, limit = 12 } = {}) {
  if (!BACKEND) return null;
  return getJSON(
    `${BACKEND}/events/near`,
    { lat: place.latitude.toFixed(3), lon: place.longitude.toFixed(3), radiusKm, limit },
    { ttl: 60 * 60 * 1000, retries: 1 }
  );
}

export async function getEventsOnThisDay(place, monthDay, { radiusKm = 600, limit = 6 } = {}) {
  if (!BACKEND) return null;
  const [month, day] = monthDay.split('-');
  return getJSON(
    `${BACKEND}/events/on-this-day`,
    { lat: place.latitude.toFixed(3), lon: place.longitude.toFixed(3), month, day, radiusKm, limit },
    { ttl: 60 * 60 * 1000, retries: 1 }
  );
}

export async function getSavedPlaces(token) {
  if (!BACKEND) return null;
  return getJSON(`${BACKEND}/places`, {}, { headers: { Authorization: `Bearer ${token}` }, retries: 1 });
}

export async function putSavedPlaces(token, places) {
  if (!BACKEND) return null;
  return sendJSON(`${BACKEND}/places`, {
    method: 'PUT',
    body: { places },
    headers: { Authorization: `Bearer ${token}` },
  });
}

/** Forecast accuracy for this place (and registers it for daily tracking). */
export async function getTrackRecord(place) {
  if (!BACKEND) return null;
  return getJSON(
    `${BACKEND}/verification`,
    { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2), name: place.name },
    { ttl: 60 * 60 * 1000, retries: 1 }
  );
}
