import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readUrlState, writeUrlState } from './urlState.js';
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
    for (const tab of ['now', 'forecast', 'past', 'maps', 'hazards', 'earth', 'learn', 'about']) {
      expect(tabOf(`?${LA}&tab=${tab}`)).toBe(tab);
    }
  });

  it('sends old tab names to their new homes', () => {
    expect(tabOf(`?${LA}&tab=fire`)).toBe('hazards');
    expect(tabOf(`?${LA}&tab=fires`)).toBe('hazards');
    expect(tabOf(`?${LA}&tab=disasters`)).toBe('hazards');
    expect(tabOf(`?${LA}&tab=environment`)).toBe('earth');
    expect(tabOf(`?${LA}&tab=sources`)).toBe('data');
  });

  it('falls back to Now for unknown or missing tabs', () => {
    expect(tabOf(`?${LA}&tab=nope`)).toBe('now');
    expect(tabOf(`?${LA}`)).toBe('now');
  });

  it('ignores out-of-range coordinates and unknown units', () => {
    const s = readUrlState('?lat=123&lon=0&units=kelvin');
    expect(s.place).toBeNull();
    expect(s.units).toBeNull();
  });
});

describe('writeUrlState', () => {
  let written;
  beforeEach(() => {
    written = null;
    globalThis.window = {
      location: { pathname: '/' },
      history: { replaceState: (_state, _title, url) => (written = url) },
    };
  });
  afterEach(() => {
    delete globalThis.window;
  });

  const denver = { name: 'Denver', admin1: 'Colorado', country: 'United States', countryCode: 'US', latitude: 39.739236, longitude: -104.984862 };

  it('writes every shared-link parameter', () => {
    writeUrlState({ place: denver, tab: 'hazards', units: 'metric' });
    expect(written).toBe('/?name=Denver&admin1=Colorado&country=United+States&cc=US&lat=39.7392&lon=-104.9849&tab=hazards&units=metric');
  });

  it('round-trips through readUrlState', () => {
    writeUrlState({ place: denver, tab: 'forecast', units: 'imperial' });
    const back = readUrlState(written.slice(1));
    expect(back.place).toMatchObject({ name: 'Denver', admin1: 'Colorado', country: 'United States', countryCode: 'US', latitude: 39.7392, longitude: -104.9849 });
    expect(back.tab).toBe('forecast');
    expect(back.units).toBe('imperial');
  });

  it('leaves out region and country when a place has none', () => {
    writeUrlState({ place: { name: 'Here', latitude: 1, longitude: 2 }, tab: 'now', units: 'imperial' });
    expect(written).toBe('/?name=Here&lat=1.0000&lon=2.0000&tab=now&units=imperial');
  });

  it('keeps sky-preview parameters only while previewing', () => {
    writeUrlState({ place: denver, tab: 'now', units: 'imperial', keep: '?sky=storm&time=night&junk=1' });
    expect(written).toMatch(/^\/\?sky=storm&time=night&name=Denver/);
    expect(written).not.toContain('junk');
  });

  it('keeps a shared map view on the Maps page only', () => {
    window.location.search = '?name=X&tab=maps&map=temperature~standard~39.739~-104.990~6';
    writeUrlState({ place: denver, tab: 'maps', units: 'imperial' });
    expect(written).toMatch(/&map=temperature%7Estandard%7E39\.739/);
    writeUrlState({ place: denver, tab: 'now', units: 'imperial' });
    expect(written).not.toContain('map=');
  });

  it('keeps the rest of the map state, including full screen, on the Maps page only', () => {
    window.location.search = '?tab=maps&map=rain~standard~1~2~6&fs=1&junk=1';
    writeUrlState({ place: denver, tab: 'maps', units: 'imperial' });
    expect(written).toContain('&fs=1');
    expect(written).not.toContain('junk');
    writeUrlState({ place: denver, tab: 'now', units: 'imperial' });
    expect(written).not.toContain('fs=');
  });
});
