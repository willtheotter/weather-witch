// Fixture tests for the smaller adapters: USGS, NASA EONET, NOAA (tides,
// CPC outlooks, river gauges) and the weather-witch-api Worker. Each runs
// the app's real request-and-shape code against a recorded response.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, stubFetch } from './__fixtures__/stub';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const statusOf = async (id: string) => ((await import('./core/status')) as typeof import('./core/status')).getStatus(id as never);

describe('USGS earthquakes', () => {
  it('merges the week and day feeds into quakes and reports success', async () => {
    stubFetch({ '2.5_week.geojson': 'usgs-week.json', 'all_day.geojson': 'usgs-day.json' });
    const { getQuakes } = await freshImport<typeof import('../../api/quakes.js')>('../../../api/quakes.js');
    const quakes = await getQuakes();
    expect(quakes.length).toBeGreaterThanOrEqual(3);
    expect(quakes[0]).toHaveProperty('mag');
    expect((await statusOf('usgs-quakes')).lastSuccess).toBeTypeOf('number');
  });
});

describe('NASA EONET', () => {
  it('reduces open events to their latest position', async () => {
    stubFetch({ 'eonet.gsfc.nasa.gov': 'eonet.json' });
    const { getEonetEvents } = await freshImport<typeof import('../../api/eonet.js')>('../../../api/eonet.js');
    const events = await getEonetEvents();
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]).toHaveProperty('title');
  });
});

describe('NOAA', () => {
  it('reads high and low tides', async () => {
    stubFetch({ 'tidesandcurrents.noaa.gov/api/prod/datagetter': 'tides.json' });
    const { getTides } = await freshImport<typeof import('../../api/tides.js')>('../../../api/tides.js');
    const tides = await getTides('9410660', 'imperial');
    expect(tides[0]).toMatchObject({ time: expect.any(String), height: expect.any(Number), high: expect.any(Boolean) });
  });

  it('reads the CPC seasonal outlook directly when there is no Worker', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    stubFetch({ cpc_sea_temp_outlk: 'cpc-temp.json', cpc_sea_precip_outlk: 'cpc-temp.json' });
    const { getSeasonalOutlook } = await freshImport<typeof import('../../api/outlooks.js')>('../../../api/outlooks.js');
    const outlook = (await getSeasonalOutlook({ latitude: 34.05, longitude: -118.24 })) as { temperature?: { category: string } };
    expect(outlook.temperature?.category).toMatch(/above|below|normal|equal/);
  });

  it('reads river gauges with flood status', async () => {
    stubFetch({ riv_gauges: 'nws-gauges.json' });
    const { getFloodGauges } = await freshImport<typeof import('../../api/water.js')>('../../../api/water.js');
    const gauges = await getFloodGauges({ south: 33, west: -120, north: 36, east: -116 });
    expect(gauges.length).toBeGreaterThan(0);
  });
});

describe('weather-witch-api Worker', () => {
  it('returns null without a Worker and asks it when there is one', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    let mod = await freshImport<typeof import('./backend')>('../backend');
    expect(await mod.api('/tropical')).toBeNull();

    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/tropical': 'iem-hrrr.json' });
    mod = await freshImport<typeof import('./backend')>('../backend');
    expect(await mod.api('/tropical')).toBeTruthy();
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.example.test/tropical');
  });
});
