// Every 5 minutes: check official alerts at every place a device subscribed
// to, record them in the alert history, queue new notices and wake the
// devices. Air quality is checked every 15 minutes. Once an hour it also
// records alerts at tracked places so the history builds up for everyone.
//
// No spam: each alert is sent to a device once (weather_push_sent), at most
// 5 notices a run, and during a device's quiet hours only the most dangerous
// alerts (NWS severity Extreme) go out; the rest wait until quiet hours end,
// and are sent then only if the alert is still in effect.

import { sendTickle } from './push.js';
import { USER_AGENT } from './nws.js';

const NWS = 'https://api.weather.gov/alerts/active';
const HEADERS = { 'User-Agent': USER_AGENT, Accept: 'application/geo+json' };
const keyFor = (lat, lon) => `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
const inUS = (p) => p.latitude >= 17 && p.latitude <= 72 && p.longitude >= -180 && p.longitude <= -64;

// Alerts worth a notification even when NWS marks them only "Moderate".
const IMPORTANT = /tornado|hurricane|tropical storm|storm surge|flash flood|flood warning|red flag|heat warning|excessive heat|extreme heat|blizzard|ice storm|winter storm warning|tsunami|severe thunderstorm warning|dust storm|extreme wind|high wind warning|fire warning|evacuation/i;
const notifiable = (a) => a.severity === 'Extreme' || a.severity === 'Severe' || IMPORTANT.test(a.event);

async function pool(items, size, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      try {
        await fn(item);
      } catch (err) {
        console.error('alert watch:', err?.message ?? err);
      }
    }
  });
  await Promise.all(workers);
}

async function alertsAt(p) {
  const res = await fetch(`${NWS}?point=${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`, { headers: HEADERS });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.features ?? [])
    .map((f) => f.properties ?? {})
    .filter((a) => a.id && a.event && a.status !== 'Test')
    .map((a) => ({ id: a.id, event: a.event, severity: a.severity, headline: a.headline, onset: a.onset ?? a.effective, ends: a.ends ?? a.expires }));
}

async function aqiAt(env, locations) {
  const out = new Map();
  for (let k = 0; k < locations.length; k += 50) {
    const group = locations.slice(k, k + 50);
    const host = env.OPEN_METEO_API_KEY ? 'customer-air-quality-api' : 'air-quality-api';
    const url = new URL(`https://${host}.open-meteo.com/v1/air-quality`);
    url.searchParams.set('latitude', group.map((l) => l.latitude.toFixed(2)).join(','));
    url.searchParams.set('longitude', group.map((l) => l.longitude.toFixed(2)).join(','));
    url.searchParams.set('current', 'us_aqi');
    if (env.OPEN_METEO_API_KEY) url.searchParams.set('apikey', env.OPEN_METEO_API_KEY);
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json();
    (Array.isArray(data) ? data : [data]).forEach((row, i) => out.set(group[i].key, row?.current?.us_aqi ?? null));
  }
  return out;
}

const aqiLabel = (aqi) => (aqi > 300 ? 'hazardous' : aqi > 200 ? 'very unhealthy' : aqi > 150 ? 'unhealthy' : 'unhealthy for sensitive groups');
/**
 * "Red Flag Warning for Los Angeles until 8 PM" (the end time as the alert
 * gives it, in the place's own time zone; "until Sat 8 PM" past today).
 */
export function alertTitle(a, place, now = new Date()) {
  const base = `${a.event} for ${place}`;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(a.ends ?? '');
  if (!m) return base;
  const offset = /([+-]\d{2}):?(\d{2})$/.exec(a.ends);
  const hour = Number(m[2]);
  const clock = `${hour % 12 || 12}${m[3] === '00' ? '' : `:${m[3]}`} ${hour < 12 ? 'AM' : 'PM'}`;
  // Today, in the alert's own offset?
  const shift = offset ? (Number(offset[1]) * 60 + Math.sign(Number(offset[1]) || 1) * Number(offset[2])) * 60000 : 0;
  const localToday = new Date(now.getTime() + shift).toISOString().slice(0, 10);
  const day = m[1] === localToday ? '' : `${new Date(`${m[1]}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} `;
  return `${base} until ${day}${clock}`;
}

/**
 * Is `now` inside the device's quiet hours? prefs.quiet = { start, end, tz }
 * with hours 0–23 in the device's time zone (start 22, end 7: 10 PM to 7 AM).
 */
export function inQuietHours(prefs, now = new Date()) {
  const q = prefs?.quiet;
  if (!q || !Number.isInteger(q.start) || !Number.isInteger(q.end) || q.start === q.end) return false;
  let hour;
  try {
    hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: q.tz || 'UTC' }).format(now));
  } catch {
    hour = now.getUTCHours();
  }
  return q.start < q.end ? hour >= q.start && hour < q.end : hour >= q.start || hour < q.end;
}

export const breaksQuiet = (a) => a.severity === 'Extreme';

/** A device's preferences (quiet hours), kept in KV by subscription id. */
export async function prefsFor(env, id) {
  if (!env.PREFS) return null;
  try {
    return JSON.parse((await env.PREFS.get(`push:prefs:${id}`)) ?? 'null');
  } catch {
    return null;
  }
}

const trim = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? '');

export async function runAlertWatch(env, { includeTracked = false, includeAir = true, now = new Date() } = {}) {
  if (!env.DB) return;
  const { results: subs = [] } = await env.DB.prepare('SELECT id, endpoint, places FROM weather_push_subscriptions LIMIT 500').all();

  // Every unique place to check.
  const places = new Map();
  const subPlaces = subs.map((s) => {
    let list = [];
    try {
      list = JSON.parse(s.places);
    } catch {
      // ignore a bad row
    }
    return { ...s, list: list.map((p) => ({ ...p, key: keyFor(p.latitude, p.longitude) })) };
  });
  for (const s of subPlaces) for (const p of s.list) places.set(p.key, p);
  const subscribedKeys = new Set(places.keys());
  if (includeTracked) {
    const { results: tracked = [] } = await env.DB.prepare(
      `SELECT location_key AS key, name, latitude, longitude FROM weather_tracked_locations
        WHERE last_requested >= datetime('now', '-30 days') ORDER BY last_requested DESC LIMIT 200`
    ).all();
    for (const t of tracked) if (!places.has(t.key)) places.set(t.key, t);
  }
  if (!places.size) return;

  // 1. Official alerts (US), a few at a time to be polite to the NWS.
  const alerts = new Map();
  await pool([...places.values()].filter(inUS), 6, async (p) => alerts.set(p.key, await alertsAt(p)));

  // 2. Record everything in the alert history.
  const history = [];
  for (const [key, list] of alerts) {
    for (const a of list) {
      history.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO weather_alert_history (location_key, alert_id, event, severity, headline, onset, ends)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(key, a.id, a.event, a.severity ?? null, trim(a.headline, 300) || null, a.onset ?? null, a.ends ?? null)
      );
    }
  }
  for (let k = 0; k < history.length; k += 50) await env.DB.batch(history.slice(k, k + 50));

  // 3. Air quality at subscribed places (worldwide).
  const aqi = includeAir && subscribedKeys.size ? await aqiAt(env, [...subscribedKeys].map((key) => places.get(key))) : new Map();
  const today = now.toISOString().slice(0, 10);

  // 4. New notices per device.
  for (const s of subPlaces) {
    const notices = [];
    const quiet = inQuietHours(await prefsFor(env, s.id), now);
    for (const p of s.list) {
      for (const a of alerts.get(p.key) ?? []) {
        if (!notifiable(a)) continue;
        // Quiet hours: hold it (not marked sent), unless it's among the most dangerous.
        if (quiet && !breaksQuiet(a)) continue;
        notices.push({ id: `alert:${a.id}`, title: alertTitle(a, p.name, now), body: trim(a.headline || a.event, 180), tag: a.id, url: '/?tab=hazards' });
      }
      const value = aqi.get(p.key);
      if (!quiet && Number.isFinite(value) && value > 100) {
        notices.push({
          id: `aqi:${today}:${p.key}`,
          title: `Unhealthy air: ${p.name}`,
          body: `Air quality index ${Math.round(value)}, ${aqiLabel(value)}. Consider limiting time outdoors.`,
          tag: `aqi-${p.key}`,
          url: '/?tab=earth',
        });
      }
    }
    if (!notices.length) continue;

    const marks = notices.map(() => '?').join(',');
    const { results: seen = [] } = await env.DB.prepare(
      `SELECT notice_id FROM weather_push_sent WHERE subscription_id = ? AND notice_id IN (${marks})`
    )
      .bind(s.id, ...notices.map((n) => n.id))
      .all();
    const already = new Set(seen.map((r) => r.notice_id));
    const fresh = notices.filter((n) => !already.has(n.id)).slice(0, 5);
    if (!fresh.length) continue;

    await env.DB.batch(
      fresh.flatMap((n) => [
        env.DB.prepare('INSERT INTO weather_push_queue (subscription_id, title, body, tag, url) VALUES (?, ?, ?, ?, ?)').bind(s.id, n.title, n.body, n.tag, n.url),
        env.DB.prepare('INSERT OR IGNORE INTO weather_push_sent (subscription_id, notice_id) VALUES (?, ?)').bind(s.id, n.id),
      ])
    );

    const result = await sendTickle(env, s.endpoint, { urgent: fresh.some((n) => n.id.startsWith('alert:')) }).catch(() => 'error');
    if (result === 'gone') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM weather_push_subscriptions WHERE id = ?').bind(s.id),
        env.DB.prepare('DELETE FROM weather_push_queue WHERE subscription_id = ?').bind(s.id),
      ]);
    } else if (result === 'ok') {
      await env.DB.prepare(`UPDATE weather_push_subscriptions SET last_ok = datetime('now'), failures = 0 WHERE id = ?`).bind(s.id).run();
    } else {
      await env.DB.prepare('UPDATE weather_push_subscriptions SET failures = failures + 1 WHERE id = ?').bind(s.id).run();
    }
  }

  // 5. Housekeeping.
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM weather_push_sent WHERE sent_at < datetime('now', '-14 days')`),
    env.DB.prepare(`DELETE FROM weather_push_queue WHERE created_at < datetime('now', '-2 days')`),
    env.DB.prepare(`DELETE FROM weather_push_subscriptions WHERE failures >= 20`),
    env.DB.prepare(`DELETE FROM weather_alert_history WHERE first_seen < datetime('now', '-400 days')`),
  ]);
}
