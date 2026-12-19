// Monitoring: GET /api/health (counters and when each upstream source last
// answered, never keys or values of secrets) and the Open-Meteo budget alert.
import { json } from './http.js';
import { spentToday } from './proxy.js';
import { gridSpentToday, GRID_SETS, refreshCost, SHARED_GRID_DAY_BUDGET } from './grids.js';

/** Open-Meteo's free tier: 10,000 calls a day, shared by everything the Worker does. */
export const OPEN_METEO_DAY_LIMIT = 10_000;
export const ALERT_AT = 0.8;

// Upstream hosts → the source names /api/health reports.
const SOURCES = {
  'open-meteo.com': 'open-meteo',
  'api.weather.gov': 'nws',
  'airnowapi.org': 'airnow',
  'firms.modaps.eosdis.nasa.gov': 'firms',
  'waterservices.usgs.gov': 'usgs-water',
  'api.waterdata.usgs.gov': 'usgs-water',
  'earthquake.usgs.gov': 'usgs-quakes',
  'nomads.ncep.noaa.gov': 'noaa-gfs',
  'mapservices.weather.noaa.gov': 'noaa-maps',
  'www.nhc.noaa.gov': 'nhc',
  'mesonet.agron.iastate.edu': 'iem',
  'droughtmonitor.unl.edu': 'drought-monitor',
  'gml.noaa.gov': 'noaa-co2',
  'www.cpc.ncep.noaa.gov': 'noaa-cpc',
  'tidesandcurrents.noaa.gov': 'noaa-tides',
  'api.tidesandcurrents.noaa.gov': 'noaa-tides',
  'data.rcc-acis.org': 'acis',
};

export function sourceOf(url) {
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  for (const [suffix, name] of Object.entries(SOURCES)) if (host === suffix || host.endsWith(`.${suffix}`)) return name;
  return null;
}

// KV allows about 1,000 writes a day on the free plan, so each isolate
// writes a source's time at most once an hour.
const WRITE_EVERY_MS = 60 * 60 * 1000;
const written = new Map();

/** Notes that `url` answered successfully (throttled). Safe without a GRIDS binding. */
export function noteSuccess(env, ctx, url, now = Date.now()) {
  const source = sourceOf(url);
  if (!source || !env?.GRIDS) return;
  if (now - (written.get(source) ?? -Infinity) < WRITE_EVERY_MS) return;
  written.set(source, now);
  const write = env.GRIDS.put(`health:last:${source}`, new Date(now).toISOString()).catch(() => {});
  if (ctx?.waitUntil) ctx.waitUntil(write);
}

/** Test hook: forget the throttle. */
export const resetHealthThrottle = () => written.clear();

/** Today's Open-Meteo use against the free tier, and whether it's past the alert mark. */
export async function budgetStatus(env, now = Date.now()) {
  const used = env.DB ? Math.round(await spentToday(env, now)) : null;
  const percent = used === null ? null : Math.round((used / OPEN_METEO_DAY_LIMIT) * 1000) / 10;
  return { used, limit: OPEN_METEO_DAY_LIMIT, percent, warning: used !== null && used / OPEN_METEO_DAY_LIMIT >= ALERT_AT, keyed: Boolean(env.OPEN_METEO_API_KEY) };
}

/**
 * Cron: logs a warning once a day when Open-Meteo use passes 80% of the free
 * tier (Workers Logs / `wrangler tail` show it). Returns the status.
 */
export async function checkBudget(env, now = Date.now()) {
  const status = await budgetStatus(env, now);
  if (!status.warning) return status;
  const day = new Date(now).toISOString().slice(0, 10);
  const flag = `health:warned:${day}`;
  if (env.GRIDS && (await env.GRIDS.get(flag))) return status;
  console.warn(`Open-Meteo budget: ${status.used} of ${status.limit} calls used today (${status.percent}%), past the ${ALERT_AT * 100}% mark`);
  if (env.GRIDS) await env.GRIDS.put(flag, '1', { expirationTtl: 2 * 86400 });
  return status;
}

/** GET /api/health */
export async function handleHealth(request, env) {
  const now = Date.now();
  const last = {};
  if (env.GRIDS) {
    const names = [...new Set(Object.values(SOURCES))];
    const times = await Promise.all(names.map((n) => env.GRIDS.get(`health:last:${n}`)));
    names.forEach((n, i) => (last[n] = times[i]));
  }
  const grids = env.GRIDS ? JSON.parse((await env.GRIDS.get('grid:status')) ?? 'null') : null;
  return json({
    ok: true,
    time: new Date(now).toISOString(),
    environment: env.ENVIRONMENT ?? 'production',
    configured: {
      db: Boolean(env.DB),
      kv: Boolean(env.GRIDS),
      airnow: Boolean(env.AIRNOW_API_KEY),
      firms: Boolean(env.FIRMS_MAP_KEY),
      openMeteoKey: Boolean(env.OPEN_METEO_API_KEY),
      push: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    },
    counters: {
      openMeteo: await budgetStatus(env, now),
      sharedGrids: {
        usedToday: env.GRIDS ? await gridSpentToday(env, now) : null,
        dailyAllowance: SHARED_GRID_DAY_BUDGET,
        costPerRefresh: refreshCost(),
        sets: GRID_SETS.map((s) => s.id),
        lastRefresh: grids?.ranAt ?? null,
      },
    },
    lastSuccess: last,
  });
}
