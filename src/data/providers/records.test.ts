import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, stubFetch } from './__fixtures__/stub';

type Mod = typeof import('./records');
type Status = typeof import('./core/status');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const acisBody = JSON.stringify({
  source: 'acis',
  station: { name: 'LOS ANGELES DOWNTOWN', state: 'CA', distanceKm: 2, threaded: false, from: '1877-07-01' },
  daily: { time: ['2026-12-01'], temperature_2m_max: [20], temperature_2m_min: [10], precipitation_sum: [0] },
});

describe('records adapter', () => {
  it('asks the Worker and credits the source it used', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(acisBody, { status: 200 })));
    const { getClimateRecord } = await freshImport<Mod>('../records');
    const { getStatus } = (await import('./core/status')) as Status;
    const r = await getClimateRecord({ latitude: 34.05, longitude: -118.24 });
    expect(r.source).toBe('acis');
    expect(getStatus('rcc-acis').lastSuccess).toBeTypeOf('number');
  });

  it('falls back to Open-Meteo only when the route is missing', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    stubFetch({ 'api.example.test/records': { status: 404 }, '/v1/archive': 'om-forecast.json' });
    const { getClimateRecord } = await freshImport<Mod>('../records');
    expect((await getClimateRecord({ latitude: 51.5, longitude: -0.1 })).source).toBe('open-meteo');
  });

  it('does not go around the Worker budget', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/records': { status: 503 } });
    const { getClimateRecord } = await freshImport<Mod>('../records');
    await expect(getClimateRecord({ latitude: 51.5, longitude: -0.1 })).rejects.toThrow(/503/);
    expect(fetch.mock.calls.every(([u]) => String(u).includes('api.example.test'))).toBe(true);
  });

  it('describes the source in plain words', async () => {
    const { describeSource } = await freshImport<Mod>('../records');
    expect(describeSource(JSON.parse(acisBody))).toMatch(/Los Angeles Downtown weather station, 2 km away .* since 1877/);
    expect(describeSource({ source: 'open-meteo', coverage: { from: '1997-01-01', to: '2026-12-11', complete: false } })).toMatch(/start in 1997/);
    expect(describeSource(JSON.parse(acisBody), 'imperial')).toMatch(/Los Angeles Downtown weather station, 1 mile away /);
    const denver = { source: 'acis', station: { name: 'Denver Area', state: 'CO', distanceKm: 11, threaded: true, from: '1872-01-01' } } as const;
    expect(describeSource(denver, 'imperial')).toBe('Records are the official Denver record, which joins the area’s weather stations into one history kept since 1872 (NOAA ThreadEx, via ACIS).');
  });
});
