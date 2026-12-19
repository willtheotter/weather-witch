import { describe, expect, it } from 'vitest';
import { compareHref, compareRows, headline, parsePlaceParam } from './compareUrl.js';

describe('compare URLs', () => {
  it('reads coordinates with or without a name, or a name to look up', () => {
    expect(parsePlaceParam('34.0522,-118.2437,Los Angeles')).toEqual({ latitude: 34.0522, longitude: -118.2437, name: 'Los Angeles' });
    expect(parsePlaceParam('39.74, -104.99')).toEqual({ latitude: 39.74, longitude: -104.99, name: '39.74, -104.99' });
    expect(parsePlaceParam('Denver')).toEqual({ query: 'Denver' });
    expect(parsePlaceParam('95,10')).toBeNull();
    expect(parsePlaceParam('')).toBeNull();
    expect(parsePlaceParam('x')).toBeNull();
  });

  it('writes links that read back the same', () => {
    const la = { latitude: 34.0522, longitude: -118.2437, name: 'Los Angeles' };
    const den = { latitude: 39.7392, longitude: -104.9903, name: 'Denver' };
    const url = new URL(compareHref(la, den, 'metric'), 'https://weatherwitch.app');
    expect(url.pathname).toBe('/compare');
    expect(parsePlaceParam(url.searchParams.get('a'))).toEqual(la);
    expect(parsePlaceParam(url.searchParams.get('b')).name).toBe('Denver');
    expect(url.searchParams.get('units')).toBe('metric');
  });
});

describe('compare rows', () => {
  const t0 = Date.UTC(2026, 11, 18, 0) / 1000;
  const hourly = (base) => ({
    time: Array.from({ length: 48 }, (_, i) => t0 + i * 3600),
    temperature_2m: Array.from({ length: 48 }, (_, i) => base + i / 10),
    precipitation_probability: Array(48).fill(10),
  });
  const daily = (hi) => ({ time: ['2026-12-18', '2026-12-19'], temperature_2m_max: [hi, hi + 1.4], temperature_2m_min: [hi - 15, hi - 14], precipitation_probability_max: [0, 40], weather_code: [0, 61] });

  it('lines both places up on the same 24 hours from now', () => {
    const { hours, days } = compareRows({ hourly: hourly(60), daily: daily(70) }, { hourly: hourly(40), daily: daily(45) }, Date.UTC(2026, 11, 18, 5, 30));
    expect(hours).toHaveLength(24);
    expect(new Date(hours[0].t).toISOString()).toBe('2026-12-18T05:00:00.000Z');
    expect(hours[0].a - hours[0].b).toBeCloseTo(20);
    expect(days).toHaveLength(2);
    expect(days[1].a.high).toBe(71);
    expect(days[1].b.rain).toBe(40);
    expect(days[1].a.date).toBe('2026-12-19');
  });

  it('reads local ISO times too, lining places in different time zones up on the same instant', () => {
    const iso = (offsetHours) => ({
      utc_offset_seconds: offsetHours * 3600,
      hourly: {
        time: Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 11, 18, i + offsetHours)).toISOString().slice(0, 16)),
        temperature_2m: Array.from({ length: 30 }, (_, i) => i),
      },
      daily: { time: ['2026-12-18'], temperature_2m_max: [1], temperature_2m_min: [0] },
    });
    const { hours, days } = compareRows(iso(-8), iso(-7), Date.UTC(2026, 11, 18, 2));
    expect(new Date(hours[0].t).toISOString()).toBe('2026-12-18T02:00:00.000Z');
    expect(hours[0].a).toBe(hours[0].b);
    expect(days[0].a.date).toBe('2026-12-18');
  });

  it('says which is warmer in plain words', () => {
    expect(headline('LA', 'Denver', { current: { temperature_2m: 68 } }, { current: { temperature_2m: 41.4 } }, '°F')).toBe('LA is 27°F warmer than Denver right now.');
    expect(headline('LA', 'Denver', { current: { temperature_2m: 50 } }, { current: { temperature_2m: 51 } }, '°F')).toMatch(/about the same/);
    expect(headline('LA', 'Denver', {}, {}, '°F')).toBeNull();
  });
});
