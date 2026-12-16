import { describe, expect, it } from 'vitest';
import { nextHours, tempLine } from './hourly.js';

// Two days of hourly data starting at midnight local time.
const hoursOf = (n) => Array.from({ length: n }, (_, i) => `2026-12-${String(16 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00`);
const forecast = (now = '2026-12-16T14:45') => {
  const time = hoursOf(48);
  return {
    current: { time: now },
    hourly: {
      time,
      temperature_2m: time.map((_, i) => 50 + i),
      apparent_temperature: time.map((_, i) => 48 + i),
      precipitation_probability: time.map((_, i) => i % 100),
      weather_code: time.map(() => 1),
    },
    daily: {
      time: ['2026-12-16', '2026-12-17'],
      sunrise: ['2026-12-16T06:51', '2026-12-17T06:52'],
      sunset: ['2026-12-16T16:45', '2026-12-17T16:46'],
    },
  };
};

describe('nextHours', () => {
  it('starts at the current hour and returns 24 hours', () => {
    const hours = nextHours(forecast());
    expect(hours).toHaveLength(24);
    expect(hours[0].time).toBe('2026-12-16T14:00');
    expect(hours[0].temp).toBe(64);
    expect(hours[23].time).toBe('2026-12-17T13:00');
  });

  it('stops at the end of the data', () => {
    expect(nextHours(forecast('2026-12-17T20:10'))).toHaveLength(4);
  });

  it('marks day and night from sunrise and sunset', () => {
    const byTime = Object.fromEntries(nextHours(forecast()).map((h) => [h.time.slice(11), h.isDay]));
    expect(byTime['16:00']).toBe(true); // sunset 4:45, the hour's middle is still light
    expect(byTime['17:00']).toBe(false);
    expect(byTime['03:00']).toBe(false);
    expect(byTime['06:00']).toBe(false); // sunrise 6:51
    expect(byTime['07:00']).toBe(true);
  });

  it('flags the hours with a sunrise or sunset', () => {
    const suns = nextHours(forecast()).filter((h) => h.sun);
    expect(suns.map((h) => [h.time.slice(11), h.sun.kind, h.sun.time.slice(11)])).toEqual([
      ['16:00', 'sunset', '16:45'],
      ['06:00', 'sunrise', '06:52'],
    ]);
  });

  it('copes with missing data', () => {
    expect(nextHours(null)).toEqual([]);
    expect(nextHours({ current: { time: '2026-12-16T10:00' }, hourly: { time: [] } })).toEqual([]);
  });
});

describe('tempLine', () => {
  it('spans the box with the warmest hour at the top', () => {
    const pts = tempLine([{ temp: 50 }, { temp: 60 }], 100, 40, 4).split(' ');
    expect(pts).toEqual(['25,36', '75,4']);
  });

  it('keeps small changes small', () => {
    // 2° apart on a 10° minimum scale: centred, a fifth of the height apart.
    const ys = tempLine([{ temp: 42 }, { temp: 44 }], 100, 104, 2).split(' ').map((p) => Number(p.split(',')[1]));
    expect(ys).toEqual([62, 42]);
  });

  it('skips missing temperatures and needs two points', () => {
    expect(tempLine([{ temp: 50 }, { temp: null }, { temp: 60 }], 90, 20, 0).split(' ')).toHaveLength(2);
    expect(tempLine([{ temp: 50 }], 90, 20)).toBe('');
  });
});
