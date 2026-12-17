import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, stubFetch } from './__fixtures__/stub';

type Mod = typeof import('./openMeteo');
const load = () => freshImport<Mod>('../openMeteo');

afterEach(() => vi.unstubAllGlobals());

describe('Open-Meteo adapter', () => {
  it('fetches the forecast in the user units and caches it', async () => {
    const fetch = stubFetch({ '/v1/forecast': 'om-forecast.json' });
    const { getForecast } = await load();
    const place = { latitude: 34.0522, longitude: -118.2437 };
    const data = await getForecast(place, 'imperial');
    await getForecast({ latitude: 34.0499, longitude: -118.2401 }, 'imperial'); // rounds to the same cell
    expect(fetch).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetch.mock.calls[0][0]));
    expect(url.searchParams.get('temperature_unit')).toBe('fahrenheit');
    expect(url.searchParams.get('latitude')).toBe('34.05');
    expect(data.daily?.temperature_2m_max).toHaveLength(2);
    expect(typeof data.current?.temperature_2m).toBe('number');
  });

  it('maps geocoding results to places', async () => {
    stubFetch({ '/v1/search': 'om-geocoding.json' });
    const { searchPlaces } = await load();
    const [first] = await searchPlaces('Pasadena');
    expect(first).toMatchObject({ name: 'Pasadena', countryCode: expect.any(String) });
    expect(typeof first.latitude).toBe('number');
    expect(await searchPlaces('P')).toEqual([]);
  });

  it('reads the current US AQI', async () => {
    stubFetch({ '/v1/air-quality': 'om-air.json' });
    const { getAirQuality } = await load();
    const data = await getAirQuality({ latitude: 34.05, longitude: -118.24 });
    expect(typeof data.current?.us_aqi).toBe('number');
  });

  it('turns a grid of wind speed and direction into u/v components', async () => {
    stubFetch({ '/v1/forecast': 'om-grid.json' });
    const { getWindGrid } = await load();
    const grid = await getWindGrid({ south: 34, west: -118, north: 35, east: -117 }, 2);
    expect(grid.u).toHaveLength(2);
    expect(Number.isNaN(grid.u[0])).toBe(false);
  });

  it('returns elevation in meters', async () => {
    stubFetch({ '/v1/elevation': 'om-elevation.json' });
    const { getElevation } = await load();
    expect(await getElevation(34.2, -118.1)).toBeTypeOf('number');
  });
});
