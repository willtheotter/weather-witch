import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixture, freshImport } from './__fixtures__/stub';
import { fetchGfsWind, gfsAttempts, gfsFileUrl, windRange } from './gfsIndex';

const bytes = (name: string) => new Uint8Array(readFileSync(fileURLToPath(new URL(`./__fixtures__/${name}`, import.meta.url))));
const windBytes = () => {
  const u = bytes('gfs-u10.grib2');
  const v = bytes('gfs-v10.grib2');
  const out = new Uint8Array(u.length + v.length);
  out.set(u);
  out.set(v, u.length);
  return out.buffer;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('GFS index', () => {
  it('finds one byte range covering the U and V wind messages', () => {
    expect(windRange(fixture('gfs-idx.txt'))).toEqual({ start: 34598211, end: 34754875 });
    expect(windRange('1:0:d=x:TMP:2 m above ground:anl:\n')).toBeNull();
  });

  it('tries the newest published run at the hour nearest now, then older runs', () => {
    const now = Date.UTC(2026, 11, 17, 16, 5);
    const tries = gfsAttempts(now).map(({ run, fh }) => [new Date(run).toISOString().slice(0, 13), fh]);
    expect(tries).toEqual([
      ['2026-12-17T12', 3],
      ['2026-12-17T06', 9],
      ['2026-12-17T00', 15],
    ]);
    expect(gfsFileUrl(Date.UTC(2026, 11, 17, 6), 9)).toBe(
      'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.20261217/06/atmos/gfs.t06z.pgrb2.1p00.f009'
    );
  });

  it('falls back to the run before when the newest is not out yet', async () => {
    const calls: string[] = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${url}${init?.headers ? ' (range)' : ''}`);
      if (url.includes('/12/') && url.endsWith('.idx')) return new Response('', { status: 404 });
      if (url.endsWith('.idx')) return new Response(fixture('gfs-idx.txt'));
      expect((init?.headers as Record<string, string>).Range).toBe('bytes=34598211-34754875');
      return new Response(windBytes(), { status: 206 });
    });
    const wind = await fetchGfsWind(Date.UTC(2026, 11, 17, 16, 5), fetcher as unknown as typeof fetch);
    expect(new Date(wind.run).toISOString()).toBe('2026-12-17T06:00:00.000Z');
    expect(wind.fh).toBe(9);
    expect(calls).toHaveLength(3);
  });

  it('never accepts a whole file in place of the range', async () => {
    const fetcher = vi.fn(async (url: string) => (url.endsWith('.idx') ? new Response(fixture('gfs-idx.txt')) : new Response('GRIB…', { status: 200 })));
    await expect(fetchGfsWind(Date.now(), fetcher as unknown as typeof fetch)).rejects.toThrow(/GFS data 200/);
  });
});

describe('GFS wind adapter', () => {
  it('reads the Worker copy, decodes U and V, and shares one request', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = vi.fn(async (_url: string) => new Response(windBytes()));
    vi.stubGlobal('fetch', fetch);
    const { getGfsWind } = await freshImport<typeof import('./gfs')>('../gfs');
    const [a, b] = await Promise.all([getGfsWind(), getGfsWind()]);
    expect(a).toBe(b);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.example.test/gfs/wind');
    expect(a.u.nx * a.u.ny).toBe(65160);
    expect(a.v.parameter).toBe(3);
  });

  it('records a failure and lets the next call try again', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = vi.fn(async () => new Response('', { status: 502 }));
    vi.stubGlobal('fetch', fetch);
    const { getGfsWind } = await freshImport<typeof import('./gfs')>('../gfs');
    await expect(getGfsWind()).rejects.toThrow(/502/);
    await expect(getGfsWind()).rejects.toThrow(/502/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
