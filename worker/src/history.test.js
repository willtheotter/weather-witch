import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { censusCounty, countyLabel, usdmSpans, usdmWeek } from './history.js';

const fixture = (n) => JSON.parse(readFileSync(new URL(`../../src/data/providers/__fixtures__/${n}`, import.meta.url), 'utf8'));

describe('county drought timeline', () => {
  it('reads the current lowercase USDM keys (recorded Feb 2021, Denver County)', () => {
    const weeks = fixture('usdm-county-stats.json').map(usdmWeek);
    expect(weeks[0]).toEqual({ date: '2021-02-23', d1: 100, d2: 100, d3: 100, d4: 0 });
    expect(weeks.some((w) => w.d4 > 0)).toBe(true);
  });

  it('still reads the older uppercase keys', () => {
    expect(usdmWeek({ MapDate: '20020702', D1: '100', D2: '100', D3: '87.5', D4: '12' })).toEqual({ date: '2002-07-02', d1: 100, d2: 100, d3: 87.5, d4: 12 });
  });

  it('does not double the county suffix', () => {
    expect(countyLabel({ county_name: 'Denver County', state_code: 'CO' })).toBe('Denver County, CO');
    expect(countyLabel({ county_name: 'Orleans Parish', state_code: 'LA' })).toBe('Orleans Parish, LA');
    expect(countyLabel({ county_name: 'Marion', state_code: 'FL' })).toBe('Marion County, FL');
  });

  it('splits the years into cacheable finished blocks plus this year', () => {
    const spans = usdmSpans(new Date(2026, 11, 17));
    expect(spans.map((x) => `${x.start}-${x.end}`)).toEqual([
      '1/1/2000-12/31/2005',
      '1/1/2006-12/31/2011',
      '1/1/2012-12/31/2017',
      '1/1/2018-12/31/2023',
      '1/1/2024-12/31/2025',
      '1/1/2026-12/17/2026',
    ]);
    expect(spans.at(-1).ttl).toBeLessThan(spans[0].ttl);
  });

  it('still asks for this year on New Year’s Day', () => {
    expect(usdmSpans(new Date(2027, 0, 1)).at(-1)).toMatchObject({ start: '1/1/2027', end: '1/1/2027' });
  });

  it('reads the county from the Census geocoder, and nothing at sea', () => {
    const answer = { result: { geographies: { States: [{ STUSAB: 'LA', NAME: 'Louisiana' }], Counties: [{ GEOID: '22071', NAME: 'Orleans Parish' }] } } };
    const county = censusCounty(answer);
    expect(county).toEqual({ county_fips: '22071', county_name: 'Orleans Parish', state_code: 'LA' });
    expect(countyLabel(county)).toBe('Orleans Parish, LA');
    expect(censusCounty({ result: { geographies: {} } })).toBeNull();
  });
});
