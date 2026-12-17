import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FALLBACK, handleHotspots, mergePoints, SOURCES, toPoints } from './fires.js';

const csv = readFileSync(new URL('../../src/data/providers/__fixtures__/firms-sample.csv', import.meta.url), 'utf8');
const cache = () => {
  const store = new Map();
  return { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => void store.set(r.url, res) };
};
const req = new Request('https://api.x/fires/hotspots?south=48&west=14&north=49&east=15');

describe('FIRMS hotspots', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('parses FIRMS CSV into points', () => {
    const points = toPoints(csv, 'VIIRS_NOAA20_NRT');
    expect(points).toHaveLength(4);
    expect(points[0]).toMatchObject({ latitude: 48.27835, longitude: 14.33495, date: '2026-12-16', time: '00:30', frp: 1.54, satellite: 'N20' });
    expect(toPoints('Invalid MAP_KEY.')).toEqual([]);
  });

  it('drops the same spot seen by two satellites', () => {
    const a = toPoints(csv);
    expect(mergePoints([a, a])).toHaveLength(4);
  });

  it('asks NOAA-20 and NOAA-21, never sending the key anywhere else', async () => {
    vi.stubGlobal('caches', { default: cache() });
    const fetch = vi.fn(async () => new Response(csv, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const res = await handleHotspots(req, { FIRMS_MAP_KEY: 'k' }, { waitUntil() {} });
    expect((await res.json()).points).toHaveLength(4);
    const urls = fetch.mock.calls.map(([u]) => String(u));
    expect(urls.map((u) => u.split('/')[7])).toEqual(SOURCES);
    expect(urls.every((u) => u.startsWith('https://firms.modaps.eosdis.nasa.gov/api/area/csv/k/'))).toBe(true);
  });

  it('falls back to Suomi NPP when both NOAA satellites fail', async () => {
    vi.stubGlobal('caches', { default: cache() });
    const fetch = vi.fn(async (u) => (String(u).includes(FALLBACK) ? new Response(csv) : new Response('', { status: 500 })));
    vi.stubGlobal('fetch', fetch);
    const res = await handleHotspots(req, { FIRMS_MAP_KEY: 'k' }, { waitUntil() {} });
    expect((await res.json()).points).toHaveLength(4);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
