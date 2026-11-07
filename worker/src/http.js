export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const httpError = (status, message) => new HttpError(status, message);

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

export function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = allowedOrigins(env);
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && (allowed.includes(origin) || allowed.includes('*'))) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

export function withHeaders(response, headers) {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}

/** Cache-API key on this Worker's own origin. */
export const cacheKey = (request, path) => new Request(`${new URL(request.url).origin}/__cache/${path}`);

/** Fetch JSON through the edge cache. */
export async function cachedJSON(request, ctx, url, ttlSeconds, init) {
  const key = cacheKey(request, `fetch/${encodeURIComponent(url)}`);
  const hit = await caches.default.match(key);
  if (hit) return hit.json();
  const res = await fetch(url, init);
  if (!res.ok) throw httpError(502, `${new URL(url).hostname} responded with ${res.status}`);
  const body = await res.text();
  ctx.waitUntil(
    caches.default.put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttlSeconds}` } }))
  );
  return JSON.parse(body);
}

export async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function numberParam(url, name, { min = -Infinity, max = Infinity, fallback } = {}) {
  const raw = url.searchParams.get(name);
  const n = raw === null ? fallback : Number(raw);
  if (n === undefined || !Number.isFinite(n) || n < min || n > max) throw httpError(400, `Invalid ${name}`);
  return n;
}
