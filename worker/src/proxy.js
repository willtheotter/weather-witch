// Caching proxy for Open-Meteo. One upstream request serves every visitor
// asking for the same thing, which keeps the app inside Open-Meteo's limits.
// With OPEN_METEO_API_KEY set it switches to the commercial endpoints.
import { httpError } from './http.js';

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

  if (env.OPEN_METEO_API_KEY) params.set('apikey', env.OPEN_METEO_API_KEY);
  const upstream = await fetch(`https://${upstreamHost}.open-meteo.com/${rest.join('/')}?${params}`);
  const response = new Response(upstream.body, upstream);
  response.headers.delete('Set-Cookie');
  if (upstream.ok) {
    response.headers.set('Cache-Control', `public, max-age=${ttl}`);
    ctx.waitUntil(cache.put(publicKey, response.clone()));
  }
  return response;
}
