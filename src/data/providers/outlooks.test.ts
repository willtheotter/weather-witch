import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureJSON, freshImport, stubFetch } from './__fixtures__/stub';
import { levelOf, parseCenterTime, readOutlook } from './outlooks';

type Mod = typeof import('./outlooks');
afterEach(() => vi.unstubAllGlobals());

describe('outlooks adapter', () => {
  it('reads both centers’ time formats as UTC', () => {
    expect(parseCenterTime('202612181300')).toBe(Date.UTC(2026, 11, 18, 13));
    expect(parseCenterTime('2026-12-19 12:00:00')).toBe(Date.UTC(2026, 11, 19, 12));
    expect(parseCenterTime(null)).toBe(null);
  });

  it('reads the SPC convective outlook: level, period and issue time', () => {
    const day = readOutlook('severe', 1, [fixtureJSON('spc-cat-day1.json')]);
    expect(day.areas.map((a) => a.properties.code)).toEqual(['TSTM']);
    expect(day.from).toBe(Date.UTC(2026, 11, 18, 13));
    expect(day.to).toBe(Date.UTC(2026, 11, 19, 12));
    expect(day.issued).toBe(Date.UTC(2026, 11, 18, 12, 44));
  });

  it('sorts nested areas lowest risk first, so higher risks draw on top', () => {
    const poly = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
    const day = readOutlook('severe', 1, [
      {
        features: [
          { geometry: poly, properties: { label: 'ENH', valid: '202612181300', expire: '202612191200' } },
          { geometry: poly, properties: { label: 'TSTM' } },
          { geometry: poly, properties: { label: 'SLGT' } },
        ],
      },
    ]);
    expect(day.areas.map((a) => a.properties.level)).toEqual([1, 3, 4]);
  });

  it('reads the excessive rainfall outlook from its wording', () => {
    const day = readOutlook('rain', 1, [fixtureJSON('wpc-ero-day1.json')]);
    expect(day.areas).toHaveLength(2);
    expect(day.areas[0].properties).toMatchObject({ code: 'MRGL', label: 'Marginal (1 of 4)' });
    expect(day.from).toBe(Date.UTC(2026, 11, 18, 12));
    expect(day.valid).toBe(Date.UTC(2026, 11, 19, 0));
    expect(levelOf('rain', { outlook: 'Moderate (At Least 40%)' })?.code).toBe('MDT');
  });

  it('treats an empty fire outlook as no areas, but keeps its period', () => {
    const day = readOutlook('fire', 1, [fixtureJSON('spc-fire-day1.json'), { features: [] }]);
    expect(day.areas).toEqual([]);
    expect(day.from).toBe(Date.UTC(2026, 11, 18, 12));
  });

  it('names fire categories by code or wording, and marks dry thunderstorms', () => {
    expect(levelOf('fire', { label: 'CRIT' })?.label).toBe('Critical');
    expect(levelOf('fire', { label2: 'Extremely Critical Fire Weather Area' })?.code).toBe('EXTM');
    expect(levelOf('fire', { label2: 'Elevated Fire Weather Area' })?.code).toBe('ELEV');
    expect(levelOf('fire', { dn: 0 })).toBe(null);
    const poly = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
    const day = readOutlook('fire', 2, [{ features: [] }, { features: [{ geometry: poly, properties: { label: 'IDRT' } }] }]);
    expect(day.areas[0].properties).toMatchObject({ code: 'IDRT', dry: true });
  });

  it('asks each day’s sublayer and keeps the days that answer', async () => {
    const fetch = stubFetch({ 'MapServer/1/query': 'spc-cat-day1.json', 'MapServer/9/query': 'spc-cat-day2.json', 'MapServer/17/query': { status: 500 } });
    const { getOutlook } = await freshImport<Mod>('../outlooks');
    const days = await getOutlook('severe');
    expect(days.map((d) => d.day)).toEqual([1, 2]);
    expect(String(fetch.mock.calls[0][0])).toContain('/outlooks/SPC_wx_outlks/MapServer/1/query');
  });
});
