import { describe, expect, it } from 'vitest';
import { ICONS, iconSvg } from './Icon.jsx';
import { describeWeather } from '../../utils/weatherCodes.js';

const CODES = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];

describe('weather icons', () => {
  it('gives every weather code a drawn icon, day and night', () => {
    for (const code of CODES) {
      for (const isDay of [true, false]) expect(ICONS[describeWeather(code, isDay).icon], `code ${code}`).toBeDefined();
    }
  });

  it('picks the right family', () => {
    expect(describeWeather(0).icon).toBe('sun');
    expect(describeWeather(0, false).icon).toBe('moon');
    expect(describeWeather(2, false).icon).toBe('partly-night');
    expect(describeWeather(66).icon).toBe('sleet');
    expect(describeWeather(86).icon).toBe('snow');
    expect(describeWeather(95).icon).toBe('thunder');
    expect(describeWeather(1234).icon).toBe('cloud');
  });

  it('renders a decorative SVG string for map markers', () => {
    const svg = iconSvg('rain', 14);
    expect(svg).toMatch(/^<svg class="icon" width="14"/);
    expect(svg).toContain('aria-hidden="true"');
    expect(iconSvg('nope')).not.toContain('<path');
  });
});
