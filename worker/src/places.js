// Saved places, synced per Clerk user.
import { httpError, json } from './http.js';
import { requireUser } from './auth.js';

const MAX_PLACES = 25;
const placeKey = (p) => `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
const text = (v, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export async function handleGetPlaces(request, env) {
  const userId = await requireUser(request, env);
  const { results } = await env.DB.prepare(
    `SELECT name, admin1, country, country_code AS countryCode, latitude, longitude
       FROM weather_saved_places WHERE user_id = ? ORDER BY position`
  )
    .bind(userId)
    .all();
  return json({ places: results ?? [] }, 200, { 'Cache-Control': 'private, no-store' });
}

export async function handlePutPlaces(request, env) {
  const userId = await requireUser(request, env);
  let body;
  try {
    body = await request.json();
  } catch {
    throw httpError(400, 'Invalid JSON');
  }
  if (!Array.isArray(body?.places) || body.places.length > MAX_PLACES) throw httpError(400, `Send up to ${MAX_PLACES} places`);

  const places = body.places.map((p) => {
    const latitude = Number(p.latitude);
    const longitude = Number(p.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw httpError(400, 'Invalid coordinates');
    }
    return {
      name: text(p.name) ?? 'Saved place',
      admin1: text(p.admin1),
      country: text(p.country),
      countryCode: text(p.countryCode, 4),
      latitude,
      longitude,
    };
  });

  const seen = new Set();
  const statements = [env.DB.prepare('DELETE FROM weather_saved_places WHERE user_id = ?').bind(userId)];
  places.forEach((p, position) => {
    const key = placeKey(p);
    if (seen.has(key)) return;
    seen.add(key);
    statements.push(
      env.DB.prepare(
        `INSERT INTO weather_saved_places
           (user_id, place_key, name, admin1, country, country_code, latitude, longitude, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(userId, key, p.name, p.admin1, p.country, p.countryCode, p.latitude, p.longitude, position)
    );
  });
  await env.DB.batch(statements);
  return json({ places }, 200, { 'Cache-Control': 'private, no-store' });
}
