// /og/card.png?… : renders a share card to PNG with resvg (WebAssembly),
// caches it at the edge for an hour (its weather line changes hourly).
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import inter from './fonts/inter.ttf';
import fraunces from './fonts/fraunces.ttf';
import { cardSvg, weatherLine } from './ogCard.js';
import { describeWeather } from '../src/utils/weatherCodes.js';

let ready;
const fonts = [new Uint8Array(inter), new Uint8Array(fraunces)];

export function renderPng(svg) {
  const png = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: 'Inter' },
  }).render();
  return png.asPng();
}

/**
 * Current conditions through the API Worker (counted and cached there); null
 * if slow or down. Uses the `API` service binding when there is one (Workers
 * on one account can't fetch each other's workers.dev URLs).
 */
async function current(env, lat, lon, units) {
  if (!env.API_BASE || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const p = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    current: 'temperature_2m,weather_code,is_day',
    timezone: 'auto',
  });
  if (units !== 'metric') p.set('temperature_unit', 'fahrenheit');
  try {
    const get = env.API ? (u, o) => env.API.fetch(u, o) : fetch;
    const r = await get(`${env.API_BASE}/om/api/v1/forecast?${p}`, { signal: AbortSignal.timeout(2000) });
    return r.ok ? (await r.json()).current : null;
  } catch {
    return null;
  }
}

export async function handleCard(request, env, ctx) {
  const url = new URL(request.url);
  const cache = caches.default;
  const key = new Request(url.toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  ready ??= initWasm(wasm);
  await ready;
  const q = url.searchParams;
  const units = q.get('units') === 'metric' ? 'metric' : 'imperial';
  const unit = units === 'metric' ? '°C' : '°F';
  const lat = Number.parseFloat(q.get('lat'));
  const lon = Number.parseFloat(q.get('lon'));
  const card = q.get('a')
    ? { kind: 'compare', a: q.get('a'), b: q.get('b') ?? '' }
    : { kind: 'place', name: q.get('name') || 'Your sky', region: q.get('region') || '', tab: q.get('tab') || 'now' };
  if (card.kind === 'place' && ['now', 'forecast'].includes(card.tab)) card.line = weatherLine(await current(env, lat, lon, units), unit, describeWeather);

  const response = new Response(renderPng(cardSvg(card)), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' },
  });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
