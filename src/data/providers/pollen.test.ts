import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureJSON, freshImport, stubFetch } from './__fixtures__/stub';
import { getPollen, readOpenMeteoPollen, UNAVAILABLE, type PollenProvider } from './pollen';
import type { OMSeries } from './openMeteo';

type Mod = typeof import('./pollen');
afterEach(() => vi.unstubAllGlobals());

const paris = fixtureJSON<{ hourly: OMSeries }>('om-pollen-paris.json').hourly;
const la = fixtureJSON<{ hourly: OMSeries }>('om-pollen-la.json').hourly;
const day = (h: OMSeries) => String(h.time[0]).slice(0, 10);

describe('pollen adapter', () => {
  it('says unavailable (not zero) where the source has no coverage', () => {
    expect(readOpenMeteoPollen(la, day(la))).toEqual(UNAVAILABLE);
    expect(UNAVAILABLE).toMatchObject({ message: 'Pollen data isn’t available for this region.' });
  });

  it('reports real zeros inside coverage as "none", not as unavailable', () => {
    expect(readOpenMeteoPollen(paris, day(paris))).toEqual({ status: 'none', source: 'open-meteo-air' });
  });

  it('lists types with their peak and level, highest first', () => {
    const h = { ...paris, grass_pollen: paris.grass_pollen.map((_, i) => (i === 3 ? 60 : 1)), birch_pollen: paris.birch_pollen.map(() => 12) };
    const r = readOpenMeteoPollen(h as OMSeries, day(paris));
    expect(r.status).toBe('available');
    if (r.status === 'available') {
      expect(r.types.map((t) => [t.name, t.level])).toEqual([['grass', 'High'], ['birch', 'Moderate']]);
    }
  });

  it('skips the request entirely outside every provider’s coverage', async () => {
    const fetch = stubFetch({});
    const { getPollen: get } = await freshImport<Mod>('../pollen');
    expect(await get({ latitude: 34.05, longitude: -118.24 }, '2026-12-17')).toEqual(UNAVAILABLE);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks Open-Meteo for European places', async () => {
    stubFetch({ '/v1/air-quality': 'om-pollen-paris.json' });
    const { getPollen: get } = await freshImport<Mod>('../pollen');
    expect((await get({ latitude: 48.85, longitude: 2.35 }, day(paris))).status).toBe('none');
  });

  it('lets a new provider take over where it covers', async () => {
    const extra: PollenProvider = {
      id: 'pollen',
      name: 'Test',
      covers: (p) => p.latitude < 50 && p.longitude < -60,
      read: async () => ({ status: 'available', source: 'pollen', types: [{ id: 'oak', name: 'oak', peak: 80, level: 'High' }] }),
    };
    const r = await getPollen({ latitude: 34, longitude: -118 }, '2026-12-17', [extra]);
    expect(r.status).toBe('available');
  });
});
