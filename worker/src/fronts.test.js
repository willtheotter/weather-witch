import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleFrontsAnalysis } from './fronts.js';
import { USER_AGENT } from './nws.js';

const fixture = (name) => readFileSync(new URL(`../../src/data/providers/__fixtures__/${name}`, import.meta.url), 'utf8');

function fakeCache() {
  const store = new Map();
  return { match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => void store.set(req.url, res) };
}

describe('fronts analysis route', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('finds the newest ASUS02, sends a User-Agent, caches 15 minutes', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    const fetch = vi.fn(async (url) => new Response(String(url).includes('locations/SUS') ? fixture('nws-codsus-list.json') : fixture('nws-codsus.json')));
    vi.stubGlobal('fetch', fetch);
    const waits = [];
    const ctx = { waitUntil: (p) => waits.push(p) };
    const req = new Request('https://api.weatherwitch.app/fronts/analysis');

    const res = await handleFrontsAnalysis(req, {}, ctx);
    await Promise.all(waits);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=900');
    expect(fetch.mock.calls[1][0]).toBe('https://api.weather.gov/products/fbdbb363-e0bc-448f-80c0-a254eacdd2ce');
    expect(fetch.mock.calls[0][1].headers['User-Agent']).toBe(USER_AGENT);
    const body = await res.json();
    expect(body.issuanceTime).toBe('2026-12-18T12:00:00+00:00');
    expect(body.productText).toContain('CODED SURFACE FRONTAL POSITIONS');

    await handleFrontsAnalysis(req, {}, ctx);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('answers 502 when NWS fails', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
    await expect(handleFrontsAnalysis(new Request('https://x/fronts/analysis'), {}, { waitUntil() {} })).rejects.toMatchObject({ status: 502 });
  });
});
