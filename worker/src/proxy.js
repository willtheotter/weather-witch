// Caching proxy for Open-Meteo. One upstream request serves every visitor
// asking for the same thing, which keeps the app inside Open-Meteo's limits.
// With OPEN_METEO_API_KEY set it switches to the commercial endpoints.
import { httpError } from './http.js';

// Map grids ask for many places at once and cost one call per place (a
// 12×12 grid is 144). They may use the free tier only up to these marks,
// so single-place forecasts always have room (limits: 10,000 a day, 5,000
// an hour). The day mark sits 1,000 under records' DAILY_BUDGET (6,000, in
// records.js, which counts the same spend) so grids can't starve records.
export const GRID_DAY_LIMIT = 5000;
export const GRID_HOUR_LIMIT = 3000;

const dayOf = (now) => new Date(now).toISOString().slice(0, 10);
const hourOf = (now) => new Date(now).toISOString().slice(0, 13);

/** How many places a request asks for ("latitude=1,2,3" is three). */
export const placesIn = (params) => (params.get('latitude') ?? '').split(',').filter(Boolean).length;

/** Spent so far today and this hour (weighted calls). */
async function spent(env, now) {
  const [day, hour] = await env.DB.batch([
    env.DB.prepare('SELECT used FROM weather_om_budget WHERE day = ?').bind(dayOf(now)),
    env.DB.prepare('SELECT used FROM weather_om_hourly WHERE hour = ?').bind(hourOf(now)),
  ]);
  return { day: day.results[0]?.used ?? 0, hour: hour.results[0]?.used ?? 0 };
}

/** Weighted Open-Meteo calls spent today by everything (forecasts, grids, records). */
export async function spentToday(env, now = Date.now()) {
  return (await spent(env, now)).day;
}

/** Adds `cost` to today's and this hour's shared counters (the cron's grids use it too). */
export const recordOpenMeteo = (env, cost, now = Date.now()) => record(env, cost, now);

async function record(env, cost, now) {
  await env.DB.batch([
    env.DB.prepare('INSERT INTO weather_om_budget (day, used) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET used = used + excluded.used').bind(dayOf(now), cost),
    env.DB.prepare('INSERT INTO weather_om_hourly (hour, used) VALUES (?, ?) ON CONFLICT(hour) DO UPDATE SET used = used + excluded.used').bind(hourOf(now), cost),
  ]);
}

/** Refuses a grid that would take the shared budget past its marks. */
async function guardGrid(env, places, now) {
  const used = await spent(env, now);
  if (used.day + places > GRID_DAY_LIMIT || used.hour + places > GRID_HOUR_LIMIT) {
    const err = httpError(503, 'Map grids are paused for a while so forecasts keep working');
    err.expose = true;
    err.headers = { 'Retry-After': String(3600 - Math.floor((now / 1000) % 3600)) };
    throw err;
  }
}

const HOSTS = {
  api: 10 * 60, // forecasts: 10 minutes
  'air-quality-api': 30 * 60,
  'geocoding-api': 30 * 24 * 3600,
  'archive-api': 7 * 24 * 3600,
  'ensemble-api': 3 * 3600, // ensembles update a few times a day
  'marine-api': 3600,
  'flood-api': 6 * 3600,
  'climate-api': 30 * 24 * 3600, // CMIP6 projections never change
};

// Paths on a host that change far less often than the host's default.
const PATH_TTL = { '/v1/elevation': 30 * 24 * 3600 };

// Snap the end of long climate-record requests to the previous Sunday so the
// cache key changes weekly, not daily.
function snapLongArchive(params) {
  const start = params.get('start_date');
  const end = params.get('end_date');
  if (!start || !end || start > '1960-01-01') return;
  const d = new Date(`${end}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  params.set('end_date', d.toISOString().slice(0, 10));
}

export async function handleProxy(request, env, ctx) {
  const url = new URL(request.url);
  const [, , host, ...rest] = url.pathname.split('/');
  const ttl = PATH_TTL[`/${rest.join('/')}`] ?? HOSTS[host];
  if (!HOSTS[host]) throw httpError(404, 'Unknown data source');

  const params = new URLSearchParams(url.search);
  params.delete('apikey');
  if (host === 'archive-api') snapLongArchive(params);
  params.sort();

  const upstreamHost = env.OPEN_METEO_API_KEY ? `customer-${host}` : host;
  const publicKey = new Request(`https://${upstreamHost}.open-meteo.com/${rest.join('/')}?${params}`);
  const cache = caches.default;
  const hit = await cache.match(publicKey);
  if (hit) return hit;

  // The free tier is shared by every visitor: count what each miss costs, and
  // stop grids before they eat the room single forecasts need.
  const metered = env.DB && !env.OPEN_METEO_API_KEY;
  const now = Date.now();
  const places = placesIn(params);
  if (metered && places > 1) await guardGrid(env, places, now);

  if (env.OPEN_METEO_API_KEY) params.set('apikey', env.OPEN_METEO_API_KEY);
  const upstream = await fetch(`https://${upstreamHost}.open-meteo.com/${rest.join('/')}?${params}`);
  if (metered && upstream.ok) {
    const cost = Number(upstream.headers.get('X-RateLimit-Cost')) || Math.max(1, places);
    ctx.waitUntil(record(env, cost, now).catch((err) => console.error('Open-Meteo budget not recorded', err)));
  }
  const response = new Response(upstream.body, upstream);
  response.headers.delete('Set-Cookie');
  if (upstream.ok) {
    response.headers.set('Cache-Control', `public, max-age=${ttl}`);
    ctx.waitUntil(cache.put(publicKey, response.clone()));
  }
  return response;
}
