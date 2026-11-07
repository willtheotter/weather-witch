// Weather Witch API (api.weatherwitch.app).
// Routes are matched by path; CORS comes from ALLOWED_ORIGINS via http.js.
import { corsHeaders, HttpError, json, withHeaders } from './http.js';
import { handleCo2 } from './co2.js';
import { handleConditions } from './conditions.js';
import { handleEventsNear, handleEventsOnThisDay } from './events.js';
import { handleHotspots } from './fires.js';
import { handleDroughtHistory, handleTracksNear } from './history.js';
import { handleEnso, handleOutlook } from './outlooks.js';
import { handleGetPlaces, handlePutPlaces } from './places.js';
import { handleProxy } from './proxy.js';
import { handleReading } from './reading.js';
import { handleVerification, runDailyTracking } from './tracking.js';
import { handleMaps } from './maps.js';

const ROUTES = {
  '/co2': handleCo2,
  '/conditions': handleConditions,
  '/drought/history': handleDroughtHistory,
  '/enso': handleEnso,
  '/events/near': handleEventsNear,
  '/events/on-this-day': handleEventsOnThisDay,
  '/fires/hotspots': handleHotspots,
  '/outlook': handleOutlook,
  '/reading': handleReading,
  '/tracks/near': handleTracksNear,
  '/verification': handleVerification,
};

async function route(request, env, ctx) {
  const { pathname } = new URL(request.url);

  if (pathname === '/') {
    // Health check: which features are configured (never the values).
    return json({
      ok: true,
      db: Boolean(env.DB),
      keys: {
        airnow: Boolean(env.AIRNOW_API_KEY),
        anthropic: Boolean(env.ANTHROPIC_API_KEY),
        clerk: Boolean(env.CLERK_SECRET_KEY),
        firms: Boolean(env.FIRMS_MAP_KEY),
        openMeteo: Boolean(env.OPEN_METEO_API_KEY),
        usgs: Boolean(env.USGS_API_KEY),
      },
    });
  }

  if (pathname.startsWith('/water/') || pathname.startsWith('/air/')) {
    const maps = await handleMaps(request, env, ctx);
    if (maps) return maps;
  }

  if (pathname.startsWith('/om/')) return handleProxy(request, env, ctx);

  if (pathname === '/places') {
    return request.method === 'GET' ? handleGetPlaces(request, env) : handlePutPlaces(request, env);
  }

  const handler = ROUTES[pathname];
  if (handler) return handler(request, env, ctx);

  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      return withHeaders(await route(request, env, ctx), cors);
    } catch (err) {
      const status = err instanceof HttpError || Number.isInteger(err?.status) ? err.status : 500;
      if (status >= 500) console.error(err);
      return withHeaders(json({ error: status >= 500 ? 'Something went wrong' : err.message }, status), cors);
    }
  },

  // Daily job: scores yesterday's predictions against what happened.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDailyTracking(env));
  },
};
