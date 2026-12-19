import { describe, expect, it } from 'vitest';
import { cardSvg, weatherLine } from './ogCard.js';

describe('share card', () => {
  it('draws the place, page and weather line', () => {
    const svg = cardSvg({ kind: 'place', name: 'Denver', region: 'Colorado, United States', tab: 'forecast', line: '41°F, clear sky right now' });
    expect(svg).toContain('width="1200" height="630"');
    expect(svg).toContain('>Denver<');
    expect(svg).toContain('FUTURE · WHAT WILL BE');
    expect(svg).toContain('41°F, clear sky right now');
  });

  it('escapes names so a link cannot add markup', () => {
    const svg = cardSvg({ kind: 'place', name: '<script>&"', tab: 'now' });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;&amp;&quot;');
  });

  it('draws compare cards and shrinks long names', () => {
    const svg = cardSvg({ kind: 'compare', a: 'Los Angeles', b: 'Llanfairpwllgwyngyllgogerychwyrndrobwll' });
    expect(svg).toContain('COMPARE PLACES');
    expect(svg).toMatch(/Los Angeles vs Llanfair[^<]*…</);
    const size = Number(svg.match(/font-family="Fraunces" font-size="(\d+)"/)[1]);
    expect(size).toBeLessThan(96);
  });

  it('writes the weather line from current conditions', () => {
    const describe = () => ({ label: 'Clear sky' });
    expect(weatherLine({ temperature_2m: 68.4, weather_code: 0, is_day: 1 }, '°F', describe)).toBe('68°F, clear sky right now');
    expect(weatherLine(null, '°F', describe)).toBeNull();
  });
});
