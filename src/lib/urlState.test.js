import { describe, expect, it } from 'vitest';
import { readUrlState } from './urlState.js';
import { normalizeTab } from '../components/TimeNav.jsx';

const LA = 'name=Los+Angeles&admin1=California&country=United+States&cc=US&lat=34.0522&lon=-118.2437';
const tabOf = (search) => normalizeTab(readUrlState(search).tab ?? 'now');

describe('readUrlState', () => {
  it('reads the place and units from a shared link', () => {
    const s = readUrlState(`?${LA}&tab=now&units=metric`);
    expect(s.place).toMatchObject({ name: 'Los Angeles', admin1: 'California', countryCode: 'US', latitude: 34.0522, longitude: -118.2437 });
    expect(s.units).toBe('metric');
  });

  it('opens every current tab from a shared link', () => {
    for (const tab of ['now', 'forecast', 'past', 'maps', 'hazards', 'earth', 'learn']) {
      expect(tabOf(`?${LA}&tab=${tab}`)).toBe(tab);
    }
  });

  it('sends old tab names to their new homes', () => {
    expect(tabOf(`?${LA}&tab=fire`)).toBe('hazards');
    expect(tabOf(`?${LA}&tab=disasters`)).toBe('hazards');
    expect(tabOf(`?${LA}&tab=environment`)).toBe('earth');
  });

  it('falls back to Present for unknown or missing tabs', () => {
    expect(tabOf(`?${LA}&tab=nope`)).toBe('now');
    expect(tabOf(`?${LA}`)).toBe('now');
  });

  it('ignores out-of-range coordinates and unknown units', () => {
    const s = readUrlState('?lat=123&lon=0&units=kelvin');
    expect(s.place).toBeNull();
    expect(s.units).toBeNull();
  });
});
