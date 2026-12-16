import { describe, expect, it } from 'vitest';
import { pageMeta } from './pageMeta.js';

const denver = { name: 'Denver', admin1: 'Colorado', latitude: 39.74, longitude: -104.98 };
const current = { temperature_2m: 53.6, weather_code: 2, is_day: 1 };

describe('pageMeta', () => {
  it('puts the current weather in the Present title', () => {
    const m = pageMeta({ place: denver, tab: 'now', current, tempUnit: '°F' });
    expect(m.title).toBe('Denver, Colorado: 54°F, partly cloudy · Weather Witch');
    expect(m.description).toContain('Right now in Denver, Colorado: 54°F, partly cloudy.');
  });

  it('names the page on other tabs', () => {
    expect(pageMeta({ place: denver, tab: 'forecast', current, tempUnit: '°C' }).title).toBe('Forecast for Denver, Colorado · Weather Witch');
    expect(pageMeta({ place: denver, tab: 'hazards', tempUnit: '°F' }).title).toBe('Natural hazards near Denver, Colorado · Weather Witch');
  });

  it('works before the forecast arrives', () => {
    const m = pageMeta({ place: denver, tab: 'now', current: null, tempUnit: '°F' });
    expect(m.title).toBe('Denver, Colorado weather · Weather Witch');
    expect(m.description).toContain('for Denver, Colorado');
  });

  it("doesn't repeat a region that matches the name", () => {
    const m = pageMeta({ place: { name: 'Singapore', admin1: 'Singapore' }, tab: 'now', tempUnit: '°C' });
    expect(m.title).toBe('Singapore weather · Weather Witch');
  });
});
