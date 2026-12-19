import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config.js', async (orig) => ({ ...(await orig()), BACKEND: 'https://api.test' }));
const { sample, setFor, sharedTemperature, spacingOf } = await import('./sharedGrids.js');

const lattice = (south, west, n, step) =>
  Array.from({ length: n * n }, (_, i) => ({ lat: south + Math.floor(i / n) * step, lon: west + (i % n) * step }));

describe('choosing a shared grid', () => {
  it('uses the Southern California grid for a regional view there', () => {
    expect(setFor(lattice(33, -119, 4, 0.99))?.id).toBe('socal-1');
  });

  it('uses the national grid for a wide view', () => {
    expect(setFor(lattice(30, -110, 5, 1.98))?.id).toBe('conus-3');
  });

  it('goes live for close-up views and places outside the sets', () => {
    expect(setFor(lattice(33, -119, 4, 0.25))).toBeNull();
    expect(setFor(lattice(48, 2, 3, 2))).toBeNull(); // Paris
    expect(setFor(lattice(33, -119, 4, 0.25), { loose: true })?.id).toBe('socal-1');
  });

  it('fills points past the regional edge from the national grid', async () => {
    const { plan } = await import('./sharedGrids.js');
    const which = plan(lattice(32, -123, 4, 0.99)); // west edge at -123, past socal's -122
    expect(which.map((s) => s.id)).toContain('conus-3');
    expect(which[0].id).toBe('conus-3'); // lon -123
    expect(which[2].id).toBe('socal-1'); // lon -121.02
  });

  it('measures lattice spacing', () => {
    expect(spacingOf(lattice(0, 0, 3, 0.5))).toBeCloseTo(0.5);
  });
});

describe('sampling', () => {
  const grid = { north: 2, west: 0, step: 1, rows: 2, cols: 2, values: [[0], [10], [20], [null]] };
  it('interpolates between cell centers and skips gaps', () => {
    expect(sample(grid, 1.5, 0.5, 0)).toBe(0);
    expect(sample(grid, 1.5, 1, 0)).toBeCloseTo(5);
    expect(sample(grid, 0.5, 1.25, 0)).toBe(20); // the missing corner drops out of the weights
    expect(sample(grid, 0.5, 1.5, 0)).toBeNull(); // right on a missing cell
  });
});

describe('sharedTemperature', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('turns the Worker grid into the next 24 hours for each point', async () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    const t0 = now / 1000 - 7200;
    const grid = { set: 'socal-1', north: 38, south: 31, west: -122, east: -113, step: 1, rows: 7, cols: 9, updated: '2026-12-18T10:00:00Z',
      times: Array.from({ length: 48 }, (_, i) => t0 + i * 3600), values: Array.from({ length: 63 }, () => Array.from({ length: 48 }, (_, i) => i)) };
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      expect(String(url)).toContain('/grids/temperature?set=socal-1');
      return new Response(JSON.stringify(grid), { headers: { 'Content-Type': 'application/json' } });
    }));
    const out = await sharedTemperature(lattice(33, -119, 3, 1), { now });
    expect(out.times).toHaveLength(24);
    expect(out.times[0]).toBe(now / 1000 - 3600);
    expect(out.values[0][0]).toBe(1);
    expect(out.shared.sets).toEqual(['socal-1']);
  });

  it('answers null when the Worker has no grid yet', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"not yet"}', { status: 404 })));
    // (The national set: the regional one is cached by the test above.)
    expect(await sharedTemperature(lattice(30, -110, 5, 1.98))).toBeNull();
  });
});
