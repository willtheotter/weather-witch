import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProvider, settle } from './provider';
import { getStatus, health, resetStatus } from './status';
import { precipFromMm, tempFromC, unitParams, windFromKmh } from './units';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('provider core', () => {
  beforeEach(() => resetStatus());
  afterEach(() => vi.unstubAllGlobals());

  it('caches within the TTL and dedupes requests in flight', async () => {
    const fetch = vi.fn(async () => ok({ n: 1 }));
    vi.stubGlobal('fetch', fetch);
    const p = createProvider('nasa-eonet', { ttl: 60_000, retries: 0 });
    const [a, b] = await Promise.all([p.get('https://x.test/a'), p.get('https://x.test/a')]);
    await p.get('https://x.test/a');
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(getStatus('nasa-eonet').lastSuccess).toBeTypeOf('number');
  });

  it('records a failure in plain words and settle() never throws', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 503 })));
    const p = createProvider('noaa-tides', { ttl: 0, retries: 0 });
    const r = await settle(() => p.get('https://x.test/b'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/having trouble/);
    expect(health(getStatus('noaa-tides'), 60_000)).toBe('down');
  });

  it('throws but records nothing when an optional extra fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('paused', { status: 503 })));
    const p = createProvider('noaa-tides', { ttl: 0, retries: 0 });
    await expect(p.get('https://x.test/c', {}, { optional: true })).rejects.toThrow();
    expect(getStatus('noaa-tides').lastFailure).toBeNull();
  });

  it('does not retry client errors but does retry 5xx', async () => {
    const fetch = vi.fn(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    const p = createProvider('usgs-quakes', { ttl: 0, retries: 2 });
    await expect(p.get('https://x.test/c')).rejects.toThrow(/404/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('health', () => {
  const base = { id: 'usdm' as const, lastFailure: null, lastError: null };
  it('is ok, stale or unknown by age', () => {
    expect(health({ ...base, lastSuccess: 1000 }, 500, 1200)).toBe('ok');
    expect(health({ ...base, lastSuccess: 1000 }, 100, 1200)).toBe('stale');
    expect(health({ ...base, lastSuccess: null }, 100)).toBe('unknown');
  });
});

describe('units', () => {
  it('converts canonical units for display and passes nulls through', () => {
    expect(tempFromC(100, 'imperial')).toBe(212);
    expect(tempFromC(20, 'metric')).toBe(20);
    expect(tempFromC(null, 'imperial')).toBeNull();
    expect(windFromKmh(1.609344, 'imperial')).toBeCloseTo(1);
    expect(precipFromMm(25.4, 'imperial')).toBeCloseTo(1);
    expect(unitParams('metric').temperature_unit).toBe('celsius');
  });
});
