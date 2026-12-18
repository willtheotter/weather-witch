import { describe, expect, it } from 'vitest';
import { pageMeta } from './pageMeta.js';

const denver = { name: 'Denver', admin1: 'Colorado', latitude: 39.74, longitude: -104.98 };
const current = { temperature_2m: 53.6, weather_code: 2, is_day: 1 };

describe('pageMeta', () => {
  it('titles each page with its plain label, then the place', () => {
    expect(pageMeta({ place: denver, tab: 'now', current, tempUnit: '°F' }).title).toBe('Now · Denver, Colorado — Weather Witch');
    expect(pageMeta({ place: denver, tab: 'data' }).title).toBe('APIs & Data — Weather Witch');
    expect(pageMeta({ place: denver, tab: 'forecast', tempUnit: '°C' }).title).toBe('Future · Denver, Colorado — Weather Witch');
    expect(pageMeta({ place: denver, tab: 'hazards', tempUnit: '°F' }).title).toBe('Disasters · Denver, Colorado — Weather Witch');
    expect(pageMeta({ place: denver, tab: 'earth', tempUnit: '°F' }).title).toBe('Environment · Denver, Colorado — Weather Witch');
  });

  it('names the region in every description', () => {
    for (const tab of ['now', 'forecast', 'past', 'maps', 'hazards', 'earth', 'learn']) {
      expect(pageMeta({ place: denver, tab, tempUnit: '°F' }).description).toContain('Denver, Colorado');
    }
  });

  it('puts the current weather in the Now description once it arrives', () => {
    expect(pageMeta({ place: denver, tab: 'now', current, tempUnit: '°F' }).description).toContain(
      'Right now in Denver, Colorado: 54°F, partly cloudy.'
    );
    expect(pageMeta({ place: denver, tab: 'now', current: null, tempUnit: '°F' }).description).toContain('Current weather for Denver, Colorado');
  });

  it('keeps Learn general and drops a region that repeats the name', () => {
    expect(pageMeta({ place: denver, tab: 'learn', tempUnit: '°F' }).title).toBe('Learn — Weather Witch');
    expect(pageMeta({ place: { name: 'Singapore', admin1: 'Singapore' }, tab: 'now', tempUnit: '°C' }).title).toBe('Now · Singapore — Weather Witch');
  });
});

describe('pageMeta for About', () => {
  it('has no place in its title', () => {
    expect(pageMeta({ place: denver, tab: 'about', tempUnit: '°F' }).title).toBe('About — Weather Witch');
  });
});
