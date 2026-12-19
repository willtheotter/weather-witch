import { describe, expect, it } from 'vitest';
import { changeLabel, sunCrossing, sunDay } from './sunTimes.js';

const near = (ms, iso, minutes = 3) => expect(Math.abs(ms - Date.parse(iso)) / 60000).toBeLessThan(minutes);

describe('sun times', () => {
  it('matches published sunrise and sunset for Los Angeles', () => {
    // Solstice 2026: about 5:42 AM and 8:08 PM PDT.
    const june = sunCrossing(34.05, -118.24, '2026-06-21');
    near(june.rise, '2026-06-21T12:42:00Z');
    near(june.set, '2026-06-22T03:08:00Z');
    // December 18, 2026: about 6:52 AM and 4:45 PM PST.
    const dec = sunCrossing(34.05, -118.24, '2026-12-18');
    near(dec.rise, '2026-12-18T14:52:00Z');
    near(dec.set, '2026-12-19T00:45:00Z');
  });

  it('works east of Greenwich and south of the equator (Sydney)', () => {
    // December 18, 2026: about 5:39 AM and 8:03 PM AEDT (UTC+11).
    const d = sunCrossing(-33.87, 151.21, '2026-12-18');
    near(d.rise, '2026-12-17T18:39:00Z');
    near(d.set, '2026-12-18T09:03:00Z');
  });

  it('has no sunrise in polar night', () => {
    expect(sunCrossing(78.2, 15.6, '2026-12-18').rise).toBeNull();
  });

  it('puts the golden hours inside the day and measures the change since yesterday', () => {
    const d = sunDay(34.05, -118.24, '2026-12-18');
    expect(d.golden.morning[0]).toBe(d.sunrise);
    expect(d.golden.morning[1]).toBeGreaterThan(d.sunrise);
    expect(d.golden.evening[1]).toBe(d.sunset);
    expect(d.minutes).toBeGreaterThan(590);
    expect(d.minutes).toBeLessThan(600);
    // Days are still shortening slightly before the solstice.
    expect(d.changeSeconds).toBeLessThan(0);
    expect(sunDay(34.05, -118.24, '2026-03-20').changeSeconds).toBeGreaterThan(60);
  });

  it('says the change in words', () => {
    expect(changeLabel(134)).toBe('2 min 14 s longer than yesterday');
    expect(changeLabel(-40)).toBe('40 s shorter than yesterday');
    expect(changeLabel(120)).toBe('2 min longer than yesterday');
    expect(changeLabel(2)).toBe('about the same as yesterday');
    expect(changeLabel(null)).toBeNull();
  });
});
