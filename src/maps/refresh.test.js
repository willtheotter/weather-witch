import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJSON, invalidateCache } from '../api/http.js';
import { MATCH, agoText } from './refresh.js';

describe('refresh', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('skips cached answers older than a refresh, only for matching URLs', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ n: ++calls }) }))
    );
    const radar = 'https://mesonet.agron.iastate.edu/test-refresh.json';
    const other = 'https://example.com/test-refresh.json';
    expect(await getJSON(radar, {}, { ttl: 60000 })).toEqual({ n: 1 });
    expect(await getJSON(other, {}, { ttl: 60000 })).toEqual({ n: 2 });
    expect(await getJSON(radar, {}, { ttl: 60000 })).toEqual({ n: 1 }); // cached

    invalidateCache('test-radar', (url) => url.includes('mesonet'));
    expect(await getJSON(radar, {}, { ttl: 60000 })).toEqual({ n: 3 }); // asked again
    expect(await getJSON(other, {}, { ttl: 60000 })).toEqual({ n: 2 }); // still cached
    expect(await getJSON(radar, {}, { ttl: 60000 })).toEqual({ n: 3 }); // the new answer is cached
  });

  it('matches every alerts and radar source the map uses', () => {
    expect(MATCH.alerts('https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query?f=geojson')).toBe(true);
    expect(MATCH.alerts('https://api.weather.gov/alerts/active?point=1,2')).toBe(true);
    expect(MATCH.alerts('https://api.example.workers.dev/alerts?point=1,2')).toBe(true);
    expect(MATCH.alerts('https://api.weather.gov/points/1,2')).toBe(false);
    expect(MATCH.radar('https://mesonet.agron.iastate.edu/data/gis/images/4326/USCOMP/n0q_0.json')).toBe(true);
    expect(MATCH.radar('https://api.rainviewer.com/public/weather-maps.json')).toBe(true);
  });

  it('says how long ago the data was updated', () => {
    const now = Date.UTC(2026, 11, 18, 12);
    expect(agoText(now - 20 * 1000, now)).toBe('just now');
    expect(agoText(now - 2 * 60 * 1000, now)).toBe('2 min ago');
    expect(agoText(now - 90 * 60 * 1000, now)).toBe('1 h ago');
  });
});
