import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureJSON, freshImport, stubFetch } from '../data/providers/__fixtures__/stub';
import { nextTides, readCurve } from './tides.js';

afterEach(() => vi.unstubAllGlobals());

describe('tides', () => {
  it('finds the stations in view', async () => {
    stubFetch({ 'stations.json': 'coops-stations.json' });
    const { getTideStationsInView } = await freshImport('../../../api/tides.js');
    const bay = await getTideStationsInView({ south: 37, west: -123, north: 38.5, east: -121.5 });
    expect(bay.map((s) => s.id).sort()).toEqual(['9414290', '9414750', '9415020']);
    expect(bay.find((s) => s.id === '9414290')).toMatchObject({ name: 'SAN FRANCISCO (Golden Gate)', state: 'CA', reference: true });
  });

  it('gives the tides after now, and the one before', () => {
    // GMT times; 13:00 GMT sits between the 12:53 low and the 19:04 high.
    const { predictions } = fixtureJSON('coops-hilo.json');
    const { last, next } = nextTides(predictions, Date.parse('2026-12-18T13:00:00Z'));
    expect(last).toMatchObject({ high: false, height: 1.277 });
    expect(next[0]).toMatchObject({ high: true, height: 3.688, time: Date.parse('2026-12-18T19:04:00Z') });
    expect(next).toHaveLength(4);
  });

  it('copes with no tides ahead', () => {
    expect(nextTides([{ t: '2026-12-18 06:07', v: '5.6', type: 'H' }], Date.parse('2026-12-19T00:00:00Z'))).toMatchObject({ last: { high: true }, next: [] });
  });

  it('reads an hourly tide curve in GMT', () => {
    expect(readCurve([{ t: '2026-12-18 06:00', v: '5.5' }, { t: 'bad', v: '1' }])).toEqual([{ t: Date.parse('2026-12-18T06:00:00Z'), height: 5.5 }]);
  });
});
