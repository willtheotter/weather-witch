import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import { GRID_DAY_LIMIT, GRID_HOUR_LIMIT, handleProxy, placesIn } from './proxy.js';
import { createD1 } from './testing/d1.js';

function fakeCache() {
  const store = new Map();
  return { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => void store.set(k.url, r) };
}
const grid = (n) => Array.from({ length: n }, (_, i) => (10 + i * 0.5).toFixed(1)).join(',');
const req = (q) => new Request(`https://api.test/om/api/v1/forecast?${q}`);
const used = async (env, table, key) => (await env.DB.prepare(`SELECT used FROM ${table} WHERE ${table === 'weather_om_budget' ? 'day' : 'hour'} = ?`).bind(key).first())?.used ?? 0;

let env;
let waits;
let ctx;
beforeEach(() => {
  env = { DB: createD1(), ALLOWED_ORIGINS: 'https://weatherwitch.app' };
  waits = [];
  ctx = { waitUntil: (p) => waits.push(p) };
  vi.stubGlobal('caches', { default: fakeCache() });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-17T14:20:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Open-Meteo proxy budget', () => {
  it('counts places', () => {
    expect(placesIn(new URLSearchParams('latitude=1,2,3&longitude=4,5,6'))).toBe(3);
    expect(placesIn(new URLSearchParams('latitude=1'))).toBe(1);
  });

  it('records what each uncached request cost, by day and hour, and nothing for cache hits', async () => {
    const fetch = vi.fn(async () => new Response('{}', { headers: { 'X-RateLimit-Cost': '144.0' } }));
    vi.stubGlobal('fetch', fetch);
    const q = `latitude=${grid(144)}&longitude=${grid(144)}&current=wind_speed_10m`;
    await handleProxy(req(q), env, ctx);
    await Promise.all(waits);
    await handleProxy(req(q), env, ctx);
    await Promise.all(waits);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await used(env, 'weather_om_budget', '2026-12-17')).toBe(144);
    expect(await used(env, 'weather_om_hourly', '2026-12-17T14')).toBe(144);
  });

  it('refuses a grid near the hourly mark, with a reason and when to retry', async () => {
    await env.DB.prepare('INSERT INTO weather_om_hourly (hour, used) VALUES (?, ?)').bind('2026-12-17T14', GRID_HOUR_LIMIT - 100).run();
    const fetch = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    const res = await worker.fetch(req(`latitude=${grid(144)}&longitude=${grid(144)}`), env, ctx);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/paused/);
    expect(res.headers.get('Retry-After')).toBe(String(40 * 60));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses a grid near the daily mark, but never a single place', async () => {
    await env.DB.prepare('INSERT INTO weather_om_budget (day, used) VALUES (?, ?)').bind('2026-12-17', GRID_DAY_LIMIT).run();
    const fetch = vi.fn(async () => new Response('{}', { headers: { 'X-RateLimit-Cost': '1.0' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(handleProxy(req(`latitude=1,2&longitude=3,4`), env, ctx)).rejects.toMatchObject({ status: 503 });
    const one = await handleProxy(req('latitude=40&longitude=-105'), env, ctx);
    expect(one.status).toBe(200);
    await Promise.all(waits);
    expect(await used(env, 'weather_om_budget', '2026-12-17')).toBe(GRID_DAY_LIMIT + 1);
  });

  it('does not meter a paid key or a Worker without a database', async () => {
    const fetch = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await env.DB.prepare('INSERT INTO weather_om_budget (day, used) VALUES (?, ?)').bind('2026-12-17', 99999).run();
    const paid = await handleProxy(req(`latitude=1,2&longitude=3,4`), { ...env, OPEN_METEO_API_KEY: 'k' }, ctx);
    expect(paid.status).toBe(200);
    const nodb = await handleProxy(req(`latitude=1,3&longitude=3,5`), {}, ctx);
    expect(nodb.status).toBe(200);
  });
});
