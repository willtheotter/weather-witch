// GET /fronts/analysis
// The latest WPC coded surface analysis (CODSUS, WMO ASUS02) from
// api.weather.gov: fronts, highs and lows, issued every 3 hours. NWS asks
// clients to send an identifying User-Agent, which browsers can't, and one
// cached copy here serves every reader, so the app comes through this route.
// The app parses the bulletin itself (src/data/providers/fronts.ts).
import { httpError, json } from './http.js';
import { USER_AGENT } from './nws.js';

const LIST = 'https://api.weather.gov/products/types/COD/locations/SUS';
// New analyses land every 3 hours; checking every 15 minutes catches each one soon.
const TTL = 15 * 60;

async function nws(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/ld+json' },
    signal: AbortSignal.timeout(15000),
  }).catch((err) => {
    throw httpError(504, err?.name === 'TimeoutError' ? 'api.weather.gov took too long to answer' : 'api.weather.gov could not be reached');
  });
  if (!res.ok) throw httpError(502, `api.weather.gov answered ${res.status}`);
  return res.json();
}

export async function handleFrontsAnalysis(request, env, ctx) {
  const key = new Request(`${new URL(request.url).origin}/fronts/analysis`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;

  const list = await nws(LIST);
  const latest = (list['@graph'] ?? []).find((p) => p.wmoCollectiveId === 'ASUS02');
  if (!latest) throw httpError(502, 'No surface analysis has been issued lately');
  const product = await nws(latest['@id']);
  if (!product.productText) throw httpError(502, 'The surface analysis was empty');

  const body = { id: product.id ?? null, issuanceTime: product.issuanceTime ?? latest.issuanceTime ?? null, productText: product.productText };
  const response = json(body, 200, { 'Cache-Control': `public, max-age=${TTL}` });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
