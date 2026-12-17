import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, stubFetch } from './__fixtures__/stub';

type Mod = typeof import('./fires');
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('fires adapter', () => {
  it('reads current WFIGS perimeters as GeoJSON', async () => {
    const fetch = stubFetch({ 'WFIGS_Interagency_Perimeters_Current': 'wfigs-perimeters.json' });
    const { getFirePerimeters } = await freshImport<Mod>('../fires');
    const data = await getFirePerimeters();
    expect(data.features.length).toBeGreaterThan(0);
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get('f')).toBe('geojson');
  });

  it('asks for incidents in a box around the place', async () => {
    const fetch = stubFetch({ 'WFIGS_Incident_Locations_Current': 'wfigs-incidents.json' });
    const { getIncidentsNear } = await freshImport<Mod>('../fires');
    const data = await getIncidentsNear({ latitude: 29, longitude: -82 }, 100);
    expect(data.features[0].properties.IncidentName).toBeTruthy();
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get('geometry')).toBe('-83.3,28,-80.7,30');
  });

  it('gets FIRMS detections only through the Worker (the key lives there)', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    let mod = await freshImport<Mod>('../fires');
    expect(await mod.getHotspots({ south: 48, west: 14, north: 49, east: 15 })).toBeNull();

    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/fires/hotspots': 'firms-points.json' });
    mod = await freshImport<Mod>('../fires');
    const res = await mod.getHotspots({ south: 48, west: 14, north: 49, east: 15 });
    expect(res?.points).toHaveLength(4);
    expect(String(fetch.mock.calls[0][0])).not.toMatch(/firms\.modaps/);
  });
});
