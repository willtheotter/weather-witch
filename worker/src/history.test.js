import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countyLabel, usdmWeek } from './history.js';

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
});
