// Major weather events from the NOAA Storm Events Database (US), imported
// into D1 by scripts/import-storm-events.mjs.
import { httpError, json, numberParam } from './http.js';

const toEvent = (row) => ({
  id: `noaa-${row.episode_id}`,
  title: row.title,
  kind: row.event_types,
  start: row.begin_date,
  end: row.end_date,
  place: { latitude: row.latitude, longitude: row.longitude, name: row.location_name ?? row.state },
  summary: row.narrative || `${row.event_types} reported in ${row.location_name ?? row.state}.`,
  deaths: row.deaths,
  injuries: row.injuries,
  damageUsd: row.damage_usd,
  source: 'NOAA Storm Events Database',
});

function box(lat, lon, radiusKm) {
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  return [lat - dLat, lat + dLat, lon - dLon, lon + dLon];
}

export async function handleEventsNear(request, env) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 });
  const lon = numberParam(url, 'lon', { min: -180, max: 180 });
  const radiusKm = numberParam(url, 'radiusKm', { min: 10, max: 1000, fallback: 200 });
  const limit = numberParam(url, 'limit', { min: 1, max: 50, fallback: 12 });
  const { results } = await env.DB.prepare(
    `SELECT * FROM weather_storm_events
      WHERE latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
      ORDER BY impact DESC LIMIT ?`
  )
    .bind(...box(lat, lon, radiusKm), limit)
    .all();
  const events = (results ?? []).map(toEvent).sort((a, b) => b.start.localeCompare(a.start));
  return json({ events }, 200, { 'Cache-Control': 'public, max-age=3600' });
}

export async function handleEventsOnThisDay(request, env) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 });
  const lon = numberParam(url, 'lon', { min: -180, max: 180 });
  const month = numberParam(url, 'month', { min: 1, max: 12 });
  const day = numberParam(url, 'day', { min: 1, max: 31 });
  const radiusKm = numberParam(url, 'radiusKm', { min: 10, max: 2000, fallback: 600 });
  const limit = numberParam(url, 'limit', { min: 1, max: 20, fallback: 6 });
  if (!Number.isInteger(month) || !Number.isInteger(day)) throw httpError(400, 'Invalid date');
  const md = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const { results } = await env.DB.prepare(
    `SELECT * FROM weather_storm_events
      WHERE ? BETWEEN begin_md AND end_md
        AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
      ORDER BY impact DESC LIMIT ?`
  )
    .bind(md, ...box(lat, lon, radiusKm), limit)
    .all();
  return json({ events: (results ?? []).map(toEvent) }, 200, { 'Cache-Control': 'public, max-age=3600' });
}
