import { describe, expect, it } from 'vitest';
import { chanceAtLeast, dailyEnsemble, hourlyMembersToDaily, membersOf, quantile, santaAnaOdds, spread } from './ensemble.js';

describe('membersOf', () => {
  it('orders the control run first, then members, ignoring other variables', () => {
    const block = { t_member02: [2], t: [0], t_member01: [1], t_max: [9] };
    expect(membersOf(block, 't')).toEqual([[0], [1], [2]]);
  });
});

describe('spread and chances', () => {
  it('computes quantiles', () => {
    expect(quantile([0, 10], 0.5)).toBe(5);
    const s = spread([5, 1, 3, 2, 4]);
    expect(s.p50).toBe(3);
    expect(s.min).toBe(1);
    expect(s.max).toBe(5);
  });
  it('counts exceedance', () => {
    expect(chanceAtLeast([0, 0.1, 0.3, 0.5], 0.25)).toBe(0.5);
    expect(chanceAtLeast([], 1)).toBeNull();
  });
});

describe('dailyEnsemble', () => {
  it('builds per-day distributions', () => {
    const data = {
      daily: {
        time: ['2026-10-28'],
        temperature_2m_max: [80],
        temperature_2m_max_member01: [84],
        temperature_2m_max_member02: [76],
        temperature_2m_min: [60],
        temperature_2m_min_member01: [61],
        temperature_2m_min_member02: [59],
        precipitation_sum: [0],
        precipitation_sum_member01: [0.2],
        precipitation_sum_member02: [0],
      },
    };
    const [day] = dailyEnsemble(data);
    expect(day.members).toBe(3);
    expect(day.high.p50).toBe(80);
    expect(chanceAtLeast(day.rain.values, 0.1)).toBeCloseTo(0.333, 2);
  });
});

describe('hourlyMembersToDaily', () => {
  it('aggregates hourly members by local date', () => {
    const hourly = {
      time: ['2026-10-28T00:00', '2026-10-28T12:00', '2026-10-29T00:00'],
      temperature_2m: [10, 20, 5],
      temperature_2m_member01: [11, 22, 6],
      precipitation: [1, 2, 0],
      precipitation_member01: [0, 0, 3],
    };
    const daily = hourlyMembersToDaily(hourly);
    expect(daily.time).toEqual(['2026-10-28', '2026-10-29']);
    expect(daily.temperature_2m_max_member01).toEqual([22, 6]);
    expect(daily.precipitation_sum).toEqual([3, 0]);
  });
});

describe('santaAnaOdds', () => {
  it('reports the share of members with an offshore day', () => {
    const time = Array.from({ length: 24 }, (_, h) => `2026-10-28T${String(h).padStart(2, '0')}:00`);
    const calm = { dir: 250, gust: 10, rh: 60 };
    const santaAna = { dir: 45, gust: 40, rh: 10 };
    const series = (cfg) => ({ dir: time.map(() => cfg.dir), gust: time.map(() => cfg.gust), rh: time.map(() => cfg.rh) });
    const a = series(santaAna);
    const b = series(calm);
    const data = {
      hourly: {
        time,
        wind_direction_10m: a.dir,
        wind_direction_10m_member01: b.dir,
        wind_gusts_10m: a.gust,
        wind_gusts_10m_member01: b.gust,
        wind_speed_10m: a.gust,
        wind_speed_10m_member01: b.gust,
        relative_humidity_2m: a.rh,
        relative_humidity_2m_member01: b.rh,
      },
    };
    const [day] = santaAnaOdds(data);
    expect(day.probability).toBe(0.5);
    expect(day.members).toBe(2);
  });
});
