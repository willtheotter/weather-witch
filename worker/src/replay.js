// Archives for storm replays on the Past page. History doesn't change, so
// every answer is cached for 30 days and one copy serves every reader.
//
// GET /fronts/archive?time=2024-02-04T18:00Z
//   The WPC coded surface analysis (CODSUS) in effect at that time, from the
//   Iowa Environmental Mesonet's text-product archive. Same shape as
//   /fronts/analysis, so the app's parser reads both.
// GET /fires/archive?west=&south=&east=&north=&date=2025-01-07&days=3
//   NASA FIRMS VIIRS (Suomi NPP, standard processing) detections for those
//   days in that box. Needs FIRMS_MAP_KEY.
import { httpError, json } from './http.js';
import { readBox } from './shared.js';
import { toPoints } from './fires.js';

const IEM_AFOS = 'https://mesonet.agron.iastate.edu/cgi-bin/afos/retrieve.py';
const MONTH = 30 * 24 * 3600;
const MAX_DAYS = 10; // FIRMS area API limit per request

async function cached(request, ctx, build) {
  const cache = caches.default;
  const key = new Request(new URL(request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = json(await build(), 200, { 'Cache-Control': `public, max-age=${MONTH}` });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

/** The synoptic analysis time at or before `t` (00, 03, … 21 UTC). */
export function analysisTime(t) {
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) throw httpError(400, 'time must be an ISO date and time');
  d.setUTCMinutes(0, 0, 0);
  d.setUTCHours(d.getUTCHours() - (d.getUTCHours() % 3));
  return d;
}

const iemTime = (d) => d.toISOString().slice(0, 16) + 'Z';

export async function handleFrontsArchive(request, env, ctx) {
  const url = new URL(request.url);
  const at = analysisTime(url.searchParams.get('time'));
  if (at.getTime() > Date.now() - 6 * 3600 * 1000) throw httpError(400, 'Use /fronts/analysis for recent times');
  if (at.getUTCFullYear() < 2008) throw httpError(400, 'The archive starts in 2008');
  // Canonical URL (snapped time) so nearby frames share one cached copy.
  const canonical = new Request(`${url.origin}/fronts/archive?time=${iemTime(at)}`);
  return cached(canonical, ctx, async () => {
    // Analyses are issued about 1.5 hours after their valid time.
    const from = new Date(at.getTime());
    const to = new Date(at.getTime() + 3 * 3600 * 1000);
    const params = new URLSearchParams({ pil: 'CODSUS', sdate: iemTime(from), edate: iemTime(to), fmt: 'text', limit: '1', order: 'asc' });
    const res = await fetch(`${IEM_AFOS}?${params}`, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw httpError(502, `The fronts archive answered ${res.status}`);
    const text = (await res.text()).trim();
    if (!/CODSUS/.test(text)) throw httpError(404, 'No surface analysis was archived for that time');
    return { id: `iem-codsus-${iemTime(at)}`, issuanceTime: at.toISOString(), productText: text, source: 'Iowa Environmental Mesonet text archive' };
  });
}

export async function handleFiresArchive(request, env, ctx) {
  const url = new URL(request.url);
  const { south, west, north, east } = readBox(url.searchParams, 400);
  const date = url.searchParams.get('date') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw httpError(400, 'date must be YYYY-MM-DD');
  const days = Math.min(MAX_DAYS, Math.max(1, Number(url.searchParams.get('days')) || 1));
  if (!env.FIRMS_MAP_KEY) throw httpError(503, 'Fire detections are not configured on this server');
  return cached(request, ctx, async () => {
    const area = [west, south, east, north].map((n) => n.toFixed(2)).join(',');
    const res = await fetch(`https://firms.modaps.eosdis.nasa.gov/api/area/csv/${env.FIRMS_MAP_KEY}/VIIRS_SNPP_SP/${area}/${days}/${date}`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw httpError(502, `FIRMS answered ${res.status}`);
    const text = await res.text();
    if (/invalid|error/i.test(text.slice(0, 80))) throw httpError(502, 'FIRMS refused the request');
    return { source: 'VIIRS_SNPP_SP', date, days, detections: toPoints(text, 'VIIRS_SNPP_SP') };
  });
}
