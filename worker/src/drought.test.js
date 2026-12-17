import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleDrought, IEM_USDM, normalize, USDM } from './drought.js';

const fixture = (n) => readFileSync(new URL(`../../src/data/providers/__fixtures__/${n}`, import.meta.url), 'utf8');
const cache = () => {
  const store = new Map();
  return { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => void store.set(r.url, res) };
};

describe('drought route', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('normalizes the official feed and IEM to the same shape', () => {
    const a = normalize(JSON.parse(fixture('usdm.json')), 'usdm');
    expect(a.features.map((f) => f.properties.DM)).toEqual([0, 1, 2, 3, 4]);
    expect(a.validStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const b = normalize(JSON.parse(fixture('usdm-iem.json')), 'iem');
    expect(b.features[1].properties).toMatchObject({ DM: 1, validStart: '2026-12-15' });
  });

  it('rejects a map without drought levels', () => {
    expect(() => normalize({ features: [{ properties: {} }] }, 'usdm')).toThrow(/unexpected/);
  });

  it('falls back to IEM when the official feed fails, and caches 12 h', async () => {
    vi.stubGlobal('caches', { default: cache() });
    const fetch = vi.fn(async (u) => (String(u) === USDM ? new Response('', { status: 500 }) : new Response(fixture('usdm-iem.json'))));
    vi.stubGlobal('fetch', fetch);
    const res = await handleDrought(new Request('https://api.x/drought'), {}, { waitUntil() {} });
    expect((await res.json()).source).toBe('iem');
    expect(fetch.mock.calls.map(([u]) => String(u))).toEqual([USDM, IEM_USDM]);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=43200');
  });
});
