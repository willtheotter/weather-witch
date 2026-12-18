import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureJSON, freshImport, stubFetch } from './__fixtures__/stub';
import { readReport, readStation, reportKind, stationLevel } from './observations';

type Mod = typeof import('./observations');
afterEach(() => vi.unstubAllGlobals());

describe('observations adapter', () => {
  it('reads an airport observation in metric units', () => {
    const f = fixtureJSON<{ features: Parameters<typeof readStation>[0][] }>('nws-surface-obs.json').features.find((x) => x.properties.stationname === 'KOFK')!;
    expect(readStation(f)).toMatchObject({ id: 'KOFK', name: 'NORFOLK/STEFAN FLD', kind: 'land', temperature: -5.6, dewpoint: -8.3, windSpeed: 0, windGust: null, pressure: 1023.9, seaTemperature: null, lat: 41.98, lon: -97.43 });
  });

  it('treats the service’s 9999 as missing', () => {
    const s = readStation({ geometry: { type: 'Point', coordinates: [0, 0] }, properties: { stationname: 'X', temperature: 9999, preschange: 9999, windspeed: null } });
    expect(s).toMatchObject({ temperature: null, windSpeed: null });
  });

  it('reads a buoy’s sea temperature and waves', () => {
    const f = fixtureJSON<{ features: Parameters<typeof readStation>[0][] }>('nws-marine-obs.json').features[0];
    expect(readStation(f)).toMatchObject({ id: '41113', kind: 'marine', seaTemperature: 21.3, waveHeight: 0.9 });
  });

  it('asks a denser level as the map zooms in', () => {
    expect([2, 4, 6, 8, 12].map(stationLevel)).toEqual([1, 2, 4, 6, 6]);
  });

  it('sorts report events into kinds', () => {
    expect(reportKind('Tornado')).toBe('tornado');
    expect(reportKind('Hail')).toBe('hail');
    expect(reportKind('Non-Tstm Wnd Gst')).toBe('wind');
    expect(reportKind('Tstm Wnd Dmg')).toBe('wind');
    expect(reportKind('Freezing Rain')).toBe('winter');
    expect(reportKind('Heavy Rain')).toBe('flood');
    expect(reportKind('Flash Flood')).toBe('flood');
    expect(reportKind('Snow')).toBe('winter');
    expect(reportKind('Fog')).toBe('other');
  });

  it('reads a storm report: magnitude, place, time', () => {
    const raw = fixtureJSON<{ features: Parameters<typeof readReport>[0][] }>('nws-lsr-24h.json').features[1];
    expect(readReport(raw)).toMatchObject({ kind: 'wind', event: 'Non-Tstm Wnd Gst', magnitude: 52, units: 'mph', place: 'Craig, AK', time: 1797521040000, office: 'Juneau AK' });
  });

  it('loads every report, newest first, dropping ones without an event', async () => {
    stubFetch({ nws_local_storm_reports: 'nws-lsr-24h.json' });
    const { getStormReports } = await freshImport<Mod>('../observations');
    const reports = await getStormReports();
    expect(reports.length).toBe(236);
    expect(reports[0].time).toBeGreaterThanOrEqual(reports[reports.length - 1].time);
  });

  it('asks the density level for the zoom, within the view', async () => {
    const fetch = stubFetch({ surface_obs: 'nws-surface-obs.json' });
    const { getStationsInView } = await freshImport<Mod>('../observations');
    const stations = await getStationsInView({ south: 40.5, west: -97.5, north: 42, east: -95, zoom: 8 });
    expect(stations.length).toBe(19);
    const url = String(fetch.mock.calls[0][0]);
    expect(url).toContain('/surface_obs/MapServer/60/query');
    expect(url).toContain('geometry=-97.50%2C40.50%2C-95.00%2C42.00');
  });
});
