import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureJSON, freshImport, stubFetch } from './__fixtures__/stub';
import { droughtLevelAt, pointInGeometry, type DroughtMap } from './drought';

type Mod = typeof import('./drought');
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('drought adapter', () => {
  const map = fixtureJSON<DroughtMap>('usdm.json');

  it('finds the drought level at a point (the fixture has one square per level)', () => {
    expect(droughtLevelAt(map, 40.25, -99.75)).toBe(0);
    expect(droughtLevelAt(map, 40.25, -97.75)).toBe(2);
    expect(droughtLevelAt(map, 45, -90)).toBe(-1);
  });

  it('respects polygon holes', () => {
    const square = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const hole = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]];
    expect(pointInGeometry(5, 5, { type: 'Polygon', coordinates: [square, hole] })).toBe(false);
    expect(pointInGeometry(2, 2, { type: 'Polygon', coordinates: [square, hole] })).toBe(true);
  });

  it('reads the official feed directly when there is no Worker, cached for a day', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    const fetch = stubFetch({ USDM_current: 'usdm.json' });
    const { getDroughtMap, usdm } = await freshImport<Mod>('../drought');
    expect(usdm.policy.ttl).toBe(24 * 3600 * 1000);
    expect((await getDroughtMap()).features).toHaveLength(5);
    await getDroughtMap();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('goes through the Worker when configured', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/drought': 'usdm.json' });
    const { getDroughtMap } = await freshImport<Mod>('../drought');
    await getDroughtMap();
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.example.test/drought');
  });
});
