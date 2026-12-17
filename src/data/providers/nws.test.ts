import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, stubFetch } from './__fixtures__/stub';

type Mod = typeof import('./nws');
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('NWS adapter', () => {
  it('asks api.weather.gov directly when no API Worker is set, and shapes alerts', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    const fetch = stubFetch({ 'api.weather.gov/alerts/active': 'nws-alerts-raw.json' });
    const { getAlerts } = await freshImport<Mod>('../nws');
    const alerts = await getAlerts({ latitude: 36.41234, longitude: -84.12345 });
    const url = new URL(String(fetch.mock.calls[0][0]));
    expect(url.searchParams.get('point')).toBe('36.4123,-84.1235');
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({ event: expect.any(String), id: expect.any(String) });
    expect(alerts[0].ends === null || typeof alerts[0].ends === 'string').toBe(true);
  });

  it('goes through the Worker when one is configured', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/alerts': 'nws-alerts-raw.json' });
    const { getAlertPropsAtPoint } = await freshImport<Mod>('../nws');
    const props = await getAlertPropsAtPoint(36.4, -84.1);
    expect(String(fetch.mock.calls[0][0])).toMatch(/^https:\/\/api\.example\.test\/alerts\?point=/);
    expect(props[0].event).toBeTruthy();
  });

  it('falls back to api.weather.gov when the Worker route fails', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/alerts': { status: 404 }, 'api.weather.gov': 'nws-alerts-raw.json' });
    const { getAlerts } = await freshImport<Mod>('../nws');
    expect(await getAlerts({ latitude: 36.4, longitude: -84.1 })).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('caches for one minute', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    const fetch = stubFetch({ 'api.weather.gov': 'nws-alerts-raw.json' });
    const { getAlerts, nwsAlerts } = await freshImport<Mod>('../nws');
    expect(nwsAlerts.policy.ttl).toBe(60_000);
    await getAlerts({ latitude: 36.4, longitude: -84.1 });
    await getAlerts({ latitude: 36.4, longitude: -84.1 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
