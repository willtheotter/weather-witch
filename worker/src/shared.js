// Helpers shared by the Weather Witch map routes.

export const DAY_MS = 24 * 60 * 60 * 1000;

export async function withCache(request, ctx, maxAge, build) {
  const cache = caches.default;
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const res = json(await build(), 200, maxAge);
    ctx.waitUntil(cache.put(request, res.clone()));
    return res;
  } catch (err) {
    return json({ error: err.message || 'Upstream error' }, err.status || 502, 0);
  }
}

// CORS headers are added by index.js for every response.
export function json(body, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    },
  });
}

export const httpError = (status, message) => Object.assign(new Error(message), { status });

export async function fetchJSON(url, headers = {}) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WeatherWitch (weatherwitch.app)', ...headers },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw httpError(502, `${new URL(url).hostname} answered ${res.status}`);
  return res.json();
}

export const qs = (params) => new URLSearchParams(params).toString();
export const isoDay = (d) => d.toISOString().slice(0, 10);
export const daysAgo = (n) => new Date(Date.now() - n * DAY_MS);

export function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// Runs async jobs a few at a time to stay polite to upstream APIs.
export async function pool(items, limit, job) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await job(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export const titleCase = (s) =>
  s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s;

/** Reads south/west/north/east from the query string and rejects oversized boxes. */
export function readBox(params, maxDeg2) {
  const [south, west, north, east] = ['south', 'west', 'north', 'east'].map((k) => num(params.get(k)));
  if ([south, west, north, east].some((v) => v === null)) throw httpError(400, 'south, west, north and east are required');
  if ((north - south) * (east - west) > maxDeg2) throw httpError(400, 'this view is too large, so zoom in');
  return { south, west, north, east };
}
