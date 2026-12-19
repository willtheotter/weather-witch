import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import { buildGrid, GRID_SETS, gridSpentToday, pointsOf, refreshCost, runGridRefresh, SHARED_GRID_DAY_BUDGET } from './grids.js';
import { createD1 } from './testing/d1.js';

export function fakeKV() {
  const store = new Map();
  return { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, String(v)), store };
}
function fakeCache() {
  const store = new Map();
  return { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => void store.set(k.url, r) };
}

/** Answers Open-Meteo with one row per requested point. */
function stubOpenMeteo() {
  const calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      calls.push(String(url));
      const n = new URL(url).searchParams.get('latitude').split(',').length;
      const row = { hourly: { time: [1797600000, 1797603600], temperature_2m: [12.34, 11] } };
      return new Response(JSON.stringify(Array.from({ length: n }, () => row)), { headers: { 'Content-Type': 'application/json' } });
    })
  );
  return calls;
}

let env;
let ctx;
beforeEach(() => {
  env = { DB: createD1(), GRIDS: fakeKV(), ALLOWED_ORIGINS: 'https://weatherwitch.app' };
  ctx = { waitUntil: () => {} };
  vi.stubGlobal('caches', { default: fakeCache() });
});
afterEach(() => vi.unstubAllGlobals());

describe('grid sets', () => {
  it('lays points out north first at cell centers', () => {
    const { rows, cols, points } = pointsOf({ south: 30, north: 32, west: -120, east: -117, step: 1 });
    expect([rows, cols]).toEqual([2, 3]);
    expect(points[0]).toEqual({ lat: 31.5, lon: -119.5 });
    expect(points[5]).toEqual({ lat: 30.5, lon: -117.5 });
  });

  it('cost a predictable number of calls a day', () => {
    // 11 × 22 (US, 3°) + 7 × 9 (Southern California, 1°), 12 refreshes a day.
    expect(refreshCost()).toBe(242 + 63);
    expect(refreshCost() * 12).toBeLessThanOrEqual(SHARED_GRID_DAY_BUDGET);
  });

  it('builds a grid with rounded values and gaps for missing ones', () => {
    const set = { id: 't', south: 0, north: 1, west: 0, east: 2, step: 1 };
    const grid = buildGrid(set, [{ hourly: { time: [1, 2], temperature_2m: [1.26, null] } }], 0);
    expect(grid.values).toEqual([[1.3, null], [null, null]]);
    expect(grid.times).toEqual([1, 2]);
  });
});

describe('refresh cron', () => {
  it('stores every set, counts its spend and serves it to visitors', async () => {
    const calls = stubOpenMeteo();
    const status = await runGridRefresh(env, Date.parse('2026-12-18T10:00:00Z'));
    expect(status.cost).toBe(refreshCost());
    expect(Object.values(status.sets).every((s) => s.ok)).toBe(true);
    expect(calls.length).toBe(3 + 1); // 242 points in chunks of 100, then 63
    expect(await gridSpentToday(env, Date.parse('2026-12-18T12:00:00Z'))).toBe(refreshCost());

    const res = await worker.fetch(new Request('https://api.test/grids/temperature?set=socal-1'), env, ctx);
    const grid = await res.json();
    expect(grid.rows * grid.cols).toBe(63);
    expect(grid.values[0]).toEqual([12.3, 11]);
  });

  it('skips a set that would pass the grids’ daily allowance', async () => {
    stubOpenMeteo();
    await env.GRIDS.put('budget:grids:2026-12-18', String(SHARED_GRID_DAY_BUDGET - 100));
    const status = await runGridRefresh(env, Date.parse('2026-12-18T10:00:00Z'));
    expect(status.sets['conus-3']).toMatchObject({ ok: false, reason: 'over budget' });
    expect(status.sets['socal-1'].ok).toBe(true);
  });

  it('says when a grid has not been computed yet', async () => {
    const res = await worker.fetch(new Request(`https://api.test/grids/temperature?set=${GRID_SETS[0].id}`), env, ctx);
    expect(res.status).toBe(404);
  });
});
