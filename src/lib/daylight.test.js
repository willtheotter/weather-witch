import { describe, expect, it } from 'vitest';
import { dayLengthLabel, daylight, uvLevel } from './daylight.js';

const fc = (now, sunrise = '2026-12-16T06:51', sunset = '2026-12-16T16:45') => ({
  current: { time: now },
  daily: { sunrise: [sunrise], sunset: [sunset] },
});

describe('daylight', () => {
  it('measures the day and where the sun is in it', () => {
    const d = daylight(fc('2026-12-16T11:48'));
    expect(d.minutes).toBe(594);
    expect(d.progress).toBeCloseTo(0.5, 2);
  });

  it('has no sun position before sunrise or after sunset', () => {
    expect(daylight(fc('2026-12-16T05:00')).progress).toBeNull();
    expect(daylight(fc('2026-12-16T20:00')).progress).toBeNull();
  });

  it('gives up on missing times or polar days', () => {
    expect(daylight({ daily: {} })).toBeNull();
    expect(daylight(fc('2026-12-16T12:00', '2026-12-16T00:00', '2026-12-16T00:00'))).toBeNull();
  });
});

describe('dayLengthLabel', () => {
  it('reads hours and minutes', () => {
    expect(dayLengthLabel(594)).toBe('9 h 54 min');
    expect(dayLengthLabel(720)).toBe('12 h');
  });
});

describe('uvLevel', () => {
  it('uses the WHO categories', () => {
    expect(uvLevel(0).label).toBe('Low');
    expect(uvLevel(2.4).label).toBe('Low');
    expect(uvLevel(2.6).label).toBe('Moderate');
    expect(uvLevel(6).label).toBe('High');
    expect(uvLevel(10).label).toBe('Very high');
    expect(uvLevel(11).label).toBe('Extreme');
    expect(uvLevel(null)).toBeNull();
  });
});
