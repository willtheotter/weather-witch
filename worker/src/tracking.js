// Forecast track record: log each day's forecast, record what happened,
// and report accuracy by lead time.
import { httpError, json, numberParam } from './http.js';

const CHUNK = 50; // locations per Open-Meteo request
const FORECAST_DAYS = 8;

const keyFor = (lat, lon) => `${lat.toFixed(2)},${lon.toFixed(2)}`;
const isoDaysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

function openMeteo(env, host, path, params) {
  const prefix = env.OPEN_METEO_API_KEY ? 'customer-' : '';
  const url = new URL(`https://${prefix}${host}.open-meteo.com${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (env.OPEN_METEO_API_KEY) url.searchParams.set('apikey', env.OPEN_METEO_API_KEY);
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${host} responded with ${r.status}`);
    return r.json();
  });
}

function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const coords = (group) => ({
  latitude: group.map((l) => l.latitude).join(','),
  longitude: group.map((l) => l.longitude).join(','),
});

/** Cron entry point. */
export async function runDailyTracking(env) {
  const { results: locations } = await env.DB.prepare(
    `SELECT location_key, latitude, longitude FROM weather_tracked_locations
      WHERE last_requested >= datetime('now', '-30 days')
      ORDER BY last_requested DESC LIMIT 200`
  ).all();
  if (!locations?.length) return;

  // 1. Log today's forecast for days 1–7.
  for (const group of chunks(locations, CHUNK)) {
    const data = await openMeteo(env, 'api', '/v1/forecast', {
      ...coords(group),
      timezone: 'auto',
      forecast_days: FORECAST_DAYS,
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
    });
    const rows = Array.isArray(data) ? data : [data];
    const statements = [];
    rows.forEach((row, i) => {
      const d = row.daily;
      for (let lead = 1; lead < d.time.length; lead++) {
        statements.push(
          env.DB.prepare(
            `INSERT OR IGNORE INTO weather_forecast_log
               (location_key, issued_date, target_date, lead_days, high_c, low_c, precip_mm)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(group[i].location_key, d.time[0], d.time[lead], lead, d.temperature_2m_max[lead], d.temperature_2m_min[lead], d.precipitation_sum[lead])
        );
      }
    });
    if (statements.length) await env.DB.batch(statements);
  }

  // 2. Record what happened once the archive has caught up (about 5 days).
  const start = isoDaysAgo(14);
  const end = isoDaysAgo(6);
  for (const group of chunks(locations, CHUNK)) {
    const data = await openMeteo(env, 'archive-api', '/v1/archive', {
      ...coords(group),
      timezone: 'auto',
      start_date: start,
      end_date: end,
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
    });
    const rows = Array.isArray(data) ? data : [data];
    const statements = [];
    rows.forEach((row, i) => {
      const d = row.daily;
      d.time.forEach((date, k) => {
        if (d.temperature_2m_max[k] === null) return;
        statements.push(
          env.DB.prepare(
            `INSERT OR REPLACE INTO weather_observations (location_key, date, high_c, low_c, precip_mm)
             VALUES (?, ?, ?, ?, ?)`
          ).bind(group[i].location_key, date, d.temperature_2m_max[k], d.temperature_2m_min[k], d.precipitation_sum[k])
        );
      });
    });
    if (statements.length) await env.DB.batch(statements);
  }

  // 3. Keep a rolling year.
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM weather_forecast_log WHERE target_date < date('now', '-400 days')`),
    env.DB.prepare(`DELETE FROM weather_observations WHERE date < date('now', '-400 days')`),
  ]);
}

/** GET /verification?lat&lon&name: accuracy by lead, and registers the place. */
export async function handleVerification(request, env) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 });
  const lon = numberParam(url, 'lon', { min: -180, max: 180 });
  const name = (url.searchParams.get('name') ?? '').slice(0, 80) || null;
  const key = keyFor(lat, lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw httpError(400, 'Invalid location');

  await env.DB.prepare(
    `INSERT INTO weather_tracked_locations (location_key, name, latitude, longitude, last_requested)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(location_key) DO UPDATE SET
       last_requested = MAX(weather_tracked_locations.last_requested, excluded.last_requested)`
  )
    .bind(key, name, Number(lat.toFixed(4)), Number(lon.toFixed(4)))
    .run();

  const { results } = await env.DB.prepare(
    `SELECT f.lead_days AS lead,
            COUNT(*) AS n,
            AVG(ABS(f.high_c - o.high_c)) AS maeC,
            AVG(f.high_c - o.high_c) AS biasC,
            AVG(CASE WHEN ABS(f.high_c - o.high_c) <= 1.6667 THEN 1.0 ELSE 0.0 END) AS within3f,
            AVG(CASE WHEN (f.precip_mm >= 1.0) = (o.precip_mm >= 1.0) THEN 1.0 ELSE 0.0 END) AS rainAccuracy
       FROM weather_forecast_log f
       JOIN weather_observations o ON o.location_key = f.location_key AND o.date = f.target_date
      WHERE f.location_key = ? AND f.target_date >= date('now', '-90 days')
        AND f.high_c IS NOT NULL AND o.high_c IS NOT NULL
      GROUP BY f.lead_days
      ORDER BY f.lead_days`
  )
    .bind(key)
    .all();
  const since = await env.DB.prepare(`SELECT MIN(issued_date) AS since FROM weather_forecast_log WHERE location_key = ?`)
    .bind(key)
    .first();

  return json({ location: key, since: since?.since ?? null, leads: results ?? [] }, 200, { 'Cache-Control': 'public, max-age=3600' });
}

/**
 * GET /alerts/history?lat&lon&name: official alerts recorded here over the
 * past year. Asking also registers the place, so its history starts building.
 */
export async function handleAlertHistory(request, env) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 });
  const lon = numberParam(url, 'lon', { min: -180, max: 180 });
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw httpError(400, 'Invalid location');
  const name = (url.searchParams.get('name') ?? '').slice(0, 80) || null;
  const key = keyFor(lat, lon);

  await env.DB.prepare(
    `INSERT INTO weather_tracked_locations (location_key, name, latitude, longitude, last_requested)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(location_key) DO UPDATE SET
       last_requested = MAX(weather_tracked_locations.last_requested, excluded.last_requested)`
  )
    .bind(key, name, Number(lat.toFixed(4)), Number(lon.toFixed(4)))
    .run();

  const { results } = await env.DB.prepare(
    `SELECT alert_id AS id, event, severity, headline, onset, ends, first_seen AS firstSeen
       FROM weather_alert_history
      WHERE location_key = ? AND first_seen >= datetime('now', '-365 days')
      ORDER BY COALESCE(onset, first_seen) DESC
      LIMIT 500`
  )
    .bind(key)
    .all();
  const since = await env.DB.prepare(`SELECT MIN(first_seen) AS since FROM weather_alert_history WHERE location_key = ?`).bind(key).first();

  return json({ location: key, since: since?.since ?? null, alerts: results ?? [] }, 200, { 'Cache-Control': 'public, max-age=900' });
}
