import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleGfsWind } from './gfs.js';

const fx = (name) => readFileSync(new URL(`../../src/data/providers/__fixtures__/${name}`, import.meta.url));

function fakeCache() {
  const store = new Map();
  return { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => void store.set(k.url, r) };
}

afterEach(() => vi.unstubAllGlobals());

describe('GET /gfs/wind', () => {
  it('serves the U and V messages from one byte range and caches them for everyone', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    const grib = Buffer.concat([fx('gfs-u10.grib2'), fx('gfs-v10.grib2')]);
    const fetch = vi.fn(async (url) => (url.endsWith('.idx') ? new Response(fx('gfs-idx.txt').toString()) : new Response(grib, { status: 206 })));
    vi.stubGlobal('fetch', fetch);
    const waits = [];
    const ctx = { waitUntil: (p) => waits.push(p) };
    const res = await handleGfsWind(new Request('https://x/gfs/wind'), {}, ctx);
    await Promise.all(waits);
    expect(res.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(res.headers.get('X-GFS-Run')).toMatch(/T(00|06|12|18):00:00/);
    expect((await res.arrayBuffer()).byteLength).toBe(grib.length);

    await handleGfsWind(new Request('https://x/gfs/wind'), {}, ctx);
    expect(fetch).toHaveBeenCalledTimes(2); // index + range, once
  });

  it('answers 502 when no run can be read', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(handleGfsWind(new Request('https://x/gfs/wind'), {}, { waitUntil() {} })).rejects.toMatchObject({ status: 502 });
  });
});
