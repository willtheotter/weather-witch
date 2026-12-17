// Calls to the weather-witch-api Worker. Every function returns null when no
// backend is configured, so callers can fall back gracefully.
import { getJSON, sendJSON } from './http.js';
import { BACKEND } from '../config.js';

export const hasBackend = Boolean(BACKEND);

/** Sends a message from the About page's feedback form. */
export async function sendFeedback({ topic, message, contact, website }) {
  if (!BACKEND) throw new Error('Feedback isn’t available in this build.');
  // One attempt, no retries, so a message is never sent twice; the server's
  // own wording ("Please write a message") is passed on to the form.
  const res = await fetch(`${BACKEND}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, message, contact, website }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error && res.status < 500 ? data.error : 'Something went wrong. Please try again later.');
  return data;
}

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

/** Forecast accuracy for this place (and registers it for daily tracking). */
export async function getTrackRecord(place) {
  if (!BACKEND) return null;
  return getJSON(
    `${BACKEND}/verification`,
    { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2), name: place.name },
    { ttl: 60 * 60 * 1000, retries: 1 }
  );
}
