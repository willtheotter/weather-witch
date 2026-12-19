// Shared temperature grids for the Maps page. A cron (every 2 hours) asks
// Open-Meteo for each grid set once and keeps the answer in KV; every visitor
// then reads that copy, so a busy day costs the same as a quiet one. Visitors
// only spend live calls on views no shared set covers (the app falls back to
// its own lattice request through /om/).
//
// The Wind map needs no grid here: it draws NOAA's GFS field from /gfs/wind,
// which is already one shared download and costs no Open-Meteo calls.
import { json } from './http.js';
import { recordOpenMeteo, spentToday } from './proxy.js';

/** Grid sets, finest last. `step` is the spacing in degrees; points sit at cell centers. */
export const GRID_SETS = [
  // National views (the map at zoom 5 and out): the lower 48 with the borders.
  { id: 'conus-3', label: 'United States', south: 21, north: 54, west: -129, east: -63, step: 3 },
  // Regional views (zoom 6): Southern California, the app's home region.
  { id: 'socal-1', label: 'Southern California', south: 31, north: 38, west: -122, east: -113, step: 1 },
];

export const REFRESH_CRON = '0 */2 * * *';
// The shared grids' own daily allowance, apart from forecasts and records
// (they also count toward the proxy's shared total, which every guard reads).
export const SHARED_GRID_DAY_BUDGET = 4000;
// Don't start a refresh that would take the whole free tier past this mark.
const TOTAL_DAY_CEILING = 9000;
const CHUNK = 100; // locations per upstream request
const FRESH_SECONDS = 10 * 60; // edge cache for visitors
const STALE_AFTER_MS = 6 * 3600 * 1000;

const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

/** The set's points, row by row from the north, and its shape. */
export function pointsOf(set) {
  const rows = Math.round((set.north - set.south) / set.step);
  const cols = Math.round((set.east - set.west) / set.step);
  const points = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      points.push({ lat: +(set.north - (r + 0.5) * set.step).toFixed(2), lon: +(set.west + (c + 0.5) * set.step).toFixed(2) });
    }
  }
  return { rows, cols, points };
}

/** Calls one refresh of every set costs (one per point). */
export const refreshCost = (sets = GRID_SETS) => sets.reduce((n, s) => n + pointsOf(s).points.length, 0);

/** Open-Meteo answers (one per point, in order) → the stored grid. */
export function buildGrid(set, answers, now = Date.now()) {
  const { rows, cols, points } = pointsOf(set);
  const times = answers.find((a) => a?.hourly?.time)?.hourly.time ?? [];
  const values = points.map((_, i) => {
    const t = answers[i]?.hourly?.temperature_2m ?? [];
    return times.map((_, k) => (typeof t[k] === 'number' ? Math.round(t[k] * 10) / 10 : null));
  });
  return { set: set.id, label: set.label, south: set.south, north: set.north, west: set.west, east: set.east, step: set.step, rows, cols, units: '°C', times, values, updated: new Date(now).toISOString() };
}

const kvKey = (id) => `grid:temperature:${id}`;
const budgetKey = (day) => `budget:grids:${day}`;

async function fetchSet(env, set) {
  const { points } = pointsOf(set);
  const host = env.OPEN_METEO_API_KEY ? 'customer-api' : 'api';
  const answers = [];
  for (let i = 0; i < points.length; i += CHUNK) {
    const part = points.slice(i, i + CHUNK);
    const params = new URLSearchParams({
      latitude: part.map((p) => p.lat).join(','),
      longitude: part.map((p) => p.lon).join(','),
      hourly: 'temperature_2m',
      forecast_days: '2',
      timezone: 'GMT',
      timeformat: 'unixtime',
    });
    if (env.OPEN_METEO_API_KEY) params.set('apikey', env.OPEN_METEO_API_KEY);
    const res = await fetch(`https://${host}.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`Open-Meteo answered ${res.status} for ${set.id}`);
    const body = await res.json();
    answers.push(...(Array.isArray(body) ? body : [body]));
  }
  return answers;
}

/** Spent by the shared grids today (their own counter, in KV). */
export async function gridSpentToday(env, now = Date.now()) {
  return Number((await env.GRIDS?.get(budgetKey(dayOf(now)))) ?? 0);
}

/**
 * Cron: refreshes every set that fits today's allowances. Returns a summary
 * (also stored as `grid:status` for /api/health).
 */
export async function runGridRefresh(env, now = Date.now()) {
  if (!env.GRIDS) return { skipped: 'no GRIDS binding' };
  const status = { ranAt: new Date(now).toISOString(), sets: {}, cost: 0 };
  let used = await gridSpentToday(env, now);
  const total = env.DB ? await spentToday(env, now) : 0;
  for (const set of GRID_SETS) {
    const cost = pointsOf(set).points.length;
    if (used + cost > SHARED_GRID_DAY_BUDGET || total + status.cost + cost > TOTAL_DAY_CEILING) {
      status.sets[set.id] = { ok: false, reason: 'over budget' };
      continue;
    }
    try {
      const grid = buildGrid(set, await fetchSet(env, set), now);
      await env.GRIDS.put(kvKey(set.id), JSON.stringify(grid));
      used += cost;
      status.cost += cost;
      status.sets[set.id] = { ok: true, updated: grid.updated, points: cost };
    } catch (err) {
      status.sets[set.id] = { ok: false, reason: String(err.message ?? err) };
    }
  }
  if (status.cost) {
    await env.GRIDS.put(budgetKey(dayOf(now)), String(used), { expirationTtl: 3 * 86400 });
    if (env.DB && !env.OPEN_METEO_API_KEY) await recordOpenMeteo(env, status.cost, now);
  }
  status.usedToday = used;
  await env.GRIDS.put('grid:status', JSON.stringify(status));
  return status;
}

/**
 * GET /grids              → the sets, their bounds and when each was updated
 * GET /grids/temperature?set=socal-1 → one stored grid (404 until the cron has run)
 */
export async function handleGrids(request, env, ctx) {
  const url = new URL(request.url);
  if (!env.GRIDS) return json({ error: 'Shared grids are not set up' }, 404);
  const cache = caches.default;
  const cacheKey = new Request(url.toString());
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let body;
  if (url.pathname === '/grids') {
    const status = JSON.parse((await env.GRIDS.get('grid:status')) ?? 'null');
    body = {
      sets: GRID_SETS.map((s) => ({ ...s, updated: status?.sets?.[s.id]?.updated ?? null })),
      refresh: 'every 2 hours',
      costPerRefresh: refreshCost(),
    };
  } else if (url.pathname === '/grids/temperature') {
    const id = url.searchParams.get('set');
    if (!GRID_SETS.some((s) => s.id === id)) return json({ error: 'Unknown grid set' }, 400);
    const raw = await env.GRIDS.get(kvKey(id));
    if (!raw) return json({ error: 'This grid has not been computed yet' }, 404);
    body = JSON.parse(raw);
    body.stale = Date.now() - Date.parse(body.updated) > STALE_AFTER_MS;
  } else {
    return json({ error: 'Not found' }, 404);
  }
  const res = new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${FRESH_SECONDS}` },
  });
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
