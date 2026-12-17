import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureJSON, freshImport, stubFetch } from './__fixtures__/stub';
import { AQI_BANDS, airQualityNow, aqiBand } from './air';

type Mod = typeof import('./air');
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('air adapter', () => {
  const model = fixtureJSON<{ current: { us_aqi: number; time: string } }>('om-air.json');
  const airnow = fixtureJSON<{ aqi: number; name: string }>('airnow-now.json');

  it('places AQI values in the EPA categories, edges included', () => {
    expect(aqiBand(0).label).toBe('Good');
    expect(aqiBand(50).label).toBe('Good');
    expect(aqiBand(51).label).toBe('Moderate');
    expect(aqiBand(151).label).toBe('Unhealthy');
    expect(aqiBand(500).label).toBe('Hazardous');
    expect(AQI_BANDS).toHaveLength(6);
  });

  it('prefers a measured AirNow reading over the model', () => {
    expect(airQualityNow(airnow, model)).toMatchObject({ aqi: 61, source: 'airnow', station: 'Denver - Camp', band: { label: 'Moderate' } });
  });

  it('falls back to the model when no monitor is near or AirNow is unavailable', () => {
    expect(airQualityNow({ aqi: null }, model)).toMatchObject({ aqi: 63, source: 'model', station: null });
    expect(airQualityNow(null, model)?.source).toBe('model');
    expect(airQualityNow(null, null)).toBeNull();
  });

  it('asks the Worker with the place rounded to 0.1°, so nearby visitors share a cache entry', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/air/now': 'airnow-now.json' });
    const { getAirNow } = await freshImport<Mod>('../air');
    expect((await getAirNow({ latitude: 39.7392, longitude: -104.9903 }))?.aqi).toBe(61);
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.example.test/air/now?lat=39.7&lon=-105.0');
  });

  it('resolves to null without a Worker', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    const { getAirNow } = await freshImport<Mod>('../air');
    expect(await getAirNow({ latitude: 39.7, longitude: -105 })).toBeNull();
  });
});
