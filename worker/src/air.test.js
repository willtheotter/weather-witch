import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleAir } from './air.js';

// Built in the field shape the AirNow /aq/data/ feed returns with verbose=1
// (the fields the sensors route already reads), not recorded: the key isn't
// available locally.
const fixture = readFileSync(new URL('../../src/data/providers/__fixtures__/airnow-data.json', import.meta.url), 'utf8');
const cache = () => {
  const store = new Map();
  return { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => void store.set(r.url, res) };
};
const env = { AIRNOW_API_KEY: 'test-key' };
const ctx = { waitUntil() {} };

describe('/air/now', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the nearest monitor, worst pollutant, and shares one cached answer per 0.1°', async () => {
    vi.stubGlobal('caches', { default: cache() });
    const fetch = vi.fn(async () => new Response(fixture));
    vi.stubGlobal('fetch', fetch);
    const res = await handleAir(new Request('https://api.x/air/now?lat=39.7392&lon=-104.9903'), env, ctx);
    const body = await res.json();
    expect(body).toMatchObject({ name: 'Denver - Camp', aqi: 61, parameter: 'Ozone', time: '2026-12-17T21:00', distanceKm: 6 });
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=1200');

    await handleAir(new Request('https://api.x/air/now?lat=39.71&lon=-104.98'), env, ctx);
    expect(fetch).toHaveBeenCalledTimes(1);
    const box = new URL(String(fetch.mock.calls[0][0])).searchParams.get('BBOX').split(',').map(Number);
    expect(box[1]).toBeCloseTo(39.7 - 50 / 111, 3);
  });

  it('says so when no monitor is within 50 km', async () => {
    vi.stubGlobal('caches', { default: cache() });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(fixture)));
    const res = await handleAir(new Request('https://api.x/air/now?lat=39&lon=-104'), env, ctx);
    expect(await res.json()).toEqual({ aqi: null });
  });

  it('rejects a missing place and reports a missing key', async () => {
    await expect(handleAir(new Request('https://api.x/air/now?lat=abc'), env, ctx)).rejects.toThrow(/lat and lon/);
    vi.stubGlobal('caches', { default: cache() });
    const res = await handleAir(new Request('https://api.x/air/now?lat=40&lon=-105'), {}, ctx);
    expect(res.status).toBe(501);
  });
});
