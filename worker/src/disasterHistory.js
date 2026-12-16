// NOAA Storm Events near a place, from the episodes imported into D1 by
// scripts/import-storm-events.mjs (table weather_storm_events).
//
//   GET /disasters/history?lat&lon&radiusKm=150
//   → { radiusKm, count, truncated, episodes: [{ id, start, end, state, location,
//        types, title, deaths, injuries, damage, lat, lon, distanceKm }] }
//
// The app sorts episodes into tornadoes, floods and so on (src/lib/disasters.js).

import { httpError, json, numberParam } from './http.js';

const LIMIT = 3000;
const DAY = 86400;

function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export async function handleDisasterHistory(request, env, ctx) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 });
  const lon = numberParam(url, 'lon', { min: -180, max: 180 });
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw httpError(400, 'Invalid location');
  const radiusKm = Math.min(Math.max(Number(url.searchParams.get('radiusKm')) || 150, 25), 300);

  const cache = caches.default;
  const key = new Request(`https://cache.weatherwitch.internal/disasters/${lat.toFixed(2)},${lon.toFixed(2)},${radiusKm}`);
  const hit = await cache.match(key);
  if (hit) return hit;

  // A box around the circle first (uses the lat/lon index), then the exact distance.
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const { results = [] } = await env.DB.prepare(
    `SELECT episode_id AS id, begin_date AS start, end_date AS end, state, location_name AS location,
            event_types AS types, title, deaths, injuries, damage_usd AS damage, latitude AS lat, longitude AS lon
       FROM weather_storm_events
      WHERE latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
      ORDER BY impact DESC
      LIMIT ${LIMIT}`
  )
    .bind(lat - dLat, lat + dLat, lon - dLon, lon + dLon)
    .all();

  const episodes = results
    .map((r) => ({ ...r, distanceKm: Math.round(distanceKm(lat, lon, r.lat, r.lon)) }))
    .filter((r) => r.distanceKm <= radiusKm);

  const response = json({ radiusKm, count: episodes.length, truncated: results.length >= LIMIT, episodes }, 200, {
    'Cache-Control': `public, max-age=${DAY}`,
  });
  if (episodes.length) ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
