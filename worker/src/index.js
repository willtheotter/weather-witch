// Weather Witch API (api.weatherwitch.app).
// Routes are matched by path; CORS comes from ALLOWED_ORIGINS via http.js.
import { corsHeaders, HttpError, json, withHeaders } from './http.js';
import { handleCo2 } from './co2.js';
import { handleConditions } from './conditions.js';
import { handleEventsNear, handleEventsOnThisDay } from './events.js';
import { handleHotspots } from './fires.js';
import { handleDroughtHistory, handleTracksNear } from './history.js';
import { handleEnso, handleOutlook } from './outlooks.js';
import { handleProxy } from './proxy.js';
import { handleAlertHistory, handleVerification, runDailyTracking } from './tracking.js';
import { handlePush } from './push.js';
import { runAlertWatch } from './alertWatch.js';
import { handleMaps } from './maps.js';
import { handleTropical } from './tropical.js';
import { handleDisasterHistory } from './disasterHistory.js';
import { handleFeedback } from './feedback.js';
import { handleAlerts } from './nws.js';
import { handleFrontsAnalysis } from './fronts.js';
import { handleRecords, runRecordsBackfill } from './records.js';
import { handleDrought } from './drought.js';
import { handleGfsWind } from './gfs.js';
import { handleGrids, REFRESH_CRON, runGridRefresh } from './grids.js';
import { handleFiresArchive, handleFrontsArchive } from './replay.js';
import { checkBudget, handleHealth, noteSuccess } from './health.js';

// Every upstream answer that comes back OK is noted for /api/health (when it
// last worked, per source). Installed once per isolate, around the runtime's fetch.
let current = null;
let observing = false;
function observeUpstreams(env, ctx) {
  current = { env, ctx };
  if (observing || !env.GRIDS) return;
  observing = true;
  const base = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const res = await base(input, init);
    if (res.ok && current) noteSuccess(current.env, current.ctx, typeof input === 'string' ? input : input?.url ?? String(input));
    return res;
  };
}

const ROUTES = {
  '/co2': handleCo2,
  '/conditions': handleConditions,
  '/drought/history': handleDroughtHistory,
  '/enso': handleEnso,
  '/events/near': handleEventsNear,
  '/events/on-this-day': handleEventsOnThisDay,
  '/fires/hotspots': handleHotspots,
  '/outlook': handleOutlook,
  '/tracks/near': handleTracksNear,
  '/verification': handleVerification,
  '/alerts/history': handleAlertHistory,
  '/disasters/history': handleDisasterHistory,
  '/feedback': handleFeedback,
  '/alerts': handleAlerts,
  '/fronts/analysis': handleFrontsAnalysis,
  '/fronts/archive': handleFrontsArchive,
  '/fires/archive': handleFiresArchive,
  '/records': handleRecords,
  '/drought': handleDrought,
  '/gfs/wind': handleGfsWind,
};

async function route(request, env, ctx) {
  const { pathname } = new URL(request.url);

  if (pathname === '/api/health' || pathname === '/health') return handleHealth(request, env);

  if (pathname === '/') {
    // Health check: which features are configured (never the values).
    return json({
      ok: true,
      db: Boolean(env.DB),
      keys: {
        airnow: Boolean(env.AIRNOW_API_KEY),
        firms: Boolean(env.FIRMS_MAP_KEY),
        openMeteo: Boolean(env.OPEN_METEO_API_KEY),
        push: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
        usgs: Boolean(env.USGS_API_KEY),
      },
    });
  }

  if (pathname.startsWith('/water/') || pathname.startsWith('/air/')) {
    const maps = await handleMaps(request, env, ctx);
    if (maps) return maps;
  }

  if (pathname.startsWith('/om/')) return handleProxy(request, env, ctx);

  if (pathname === '/grids' || pathname.startsWith('/grids/')) return handleGrids(request, env, ctx);

  if (pathname === '/tropical') return handleTropical(request, env, ctx);

  if (pathname.startsWith('/push/')) return handlePush(request, env);

  const handler = ROUTES[pathname];
  if (handler) return handler(request, env, ctx);

  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    observeUpstreams(env, ctx);

    try {
      return withHeaders(await route(request, env, ctx), cors);
    } catch (err) {
      const status = err instanceof HttpError || Number.isInteger(err?.status) ? err.status : 500;
      // err.expose: an expected refusal (say, the Open-Meteo budget guard) whose message is for the visitor.
      if (status >= 500 && !err.expose) console.error(err);
      const message = status >= 500 && !err.expose ? 'Something went wrong' : err.message;
      return withHeaders(json({ error: message }, status, err.headers ?? {}), cors);
    }
  },

  // Scheduled jobs (see [triggers] in wrangler.toml):
  //   "0 */2 * * *"   every 2 hours: shared map grids (grids.js)
  //   "0 14 * * *"    daily: scores past forecasts against what happened
  //   "*/5 * * * *"   every 5 minutes: alerts for push (air quality and the
  //                   records backfill every 15 minutes)
  //                   notifications (and, on the hour, alert history for
  //                   every tracked place)
  async scheduled(event, env, ctx) {
    observeUpstreams(env, ctx);
    // Budget alert: a warning in the logs once a day past 80% of the free tier.
    ctx.waitUntil(checkBudget(env).catch((err) => console.error('budget check', err)));
    if (event.cron === REFRESH_CRON || (env.ENVIRONMENT === 'preview' && event.cron === '0 */6 * * *')) {
      ctx.waitUntil(runGridRefresh(env).then((s) => console.log('grid refresh', JSON.stringify(s))));
      return;
    }
    // The preview copy shares the database with production: it refreshes its
    // own grids but never sends pushes or writes tracking rows.
    if (env.ENVIRONMENT === 'preview') return;
    if (event.cron === '0 14 * * *') {
      ctx.waitUntil(runDailyTracking(env));
      return;
    }
    // Every 5 minutes: alerts. Every 15: air quality and the records backfill. On the hour: tracked places.
    const minute = new Date(event.scheduledTime).getUTCMinutes();
    const quarter = minute % 15 === 0;
    ctx.waitUntil(runAlertWatch(env, { includeTracked: minute === 0, includeAir: quarter }));
    // Fill in older decades of climate records while the Open-Meteo budget allows.
    if (quarter) ctx.waitUntil(runRecordsBackfill(env).catch((err) => console.error('records backfill', err)));
  },
};
