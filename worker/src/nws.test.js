import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleAlerts, parsePoint, slimAlerts, USER_AGENT } from './nws.js';

const raw = JSON.parse(readFileSync(new URL('../../src/data/providers/__fixtures__/nws-alerts-raw.json', import.meta.url), 'utf8'));

function fakeCache() {
  const store = new Map();
  return {
    store,
    match: async (req) => store.get(req.url)?.clone(),
    put: async (req, res) => void store.set(req.url, res),
  };
}

describe('NWS alerts route', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates and rounds the point', () => {
    expect(parsePoint('34.05223,-118.24368')).toBe('34.052,-118.244');
    expect(() => parsePoint('abc')).toThrow(/lat,lon/);
    expect(() => parsePoint('95,10')).toThrow(/range/);
  });

  it('keeps only the fields the app shows and drops geometry', () => {
    const out = slimAlerts(raw);
    expect(out.features).toHaveLength(2);
    expect(out.features[0].geometry).toBeNull();
    expect(out.features[0].properties).toHaveProperty('event');
    expect(out.features[0].properties).not.toHaveProperty('parameters');
  });

  it('sends a User-Agent, caches for 60 s and serves the second request from cache', async () => {
    const cache = fakeCache();
    vi.stubGlobal('caches', { default: cache });
    const fetch = vi.fn(async () => new Response(JSON.stringify(raw), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const waits = [];
    const ctx = { waitUntil: (p) => waits.push(p) };
    const req = new Request('https://api.weatherwitch.app/alerts?point=36.4,-84.1');

    const res = await handleAlerts(req, {}, ctx);
    await Promise.all(waits);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=60');
    expect(fetch.mock.calls[0][1].headers['User-Agent']).toBe(USER_AGENT);
    expect((await res.json()).features).toHaveLength(2);

    await handleAlerts(req, {}, ctx);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('answers 504, not a crash, when NWS times out', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' }))));
    await expect(handleAlerts(new Request('https://x/alerts?point=36.4,-84.1'), {}, { waitUntil() {} })).rejects.toMatchObject({ status: 504 });
  });

  it('treats points outside NWS coverage as no alerts', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 400 })));
    const res = await handleAlerts(new Request('https://x/alerts?point=51.5,-0.12'), {}, { waitUntil() {} });
    expect(res.status).toBe(200);
    expect((await res.json()).features).toEqual([]);
  });
});
