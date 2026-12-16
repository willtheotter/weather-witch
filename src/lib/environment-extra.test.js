import { describe, expect, it } from 'vitest';
import { aqiSummary, dailyMaxAqi, seaTrend, yearToDateAnomaly } from './environment.js';
import { summarizeProjection } from '../api/projections.js';

describe('air history', () => {
  it('keeps each past day’s worst hour and counts the bands', () => {
    const hourly = {
      time: ['2026-11-01T00:00', '2026-11-01T12:00', '2026-11-02T00:00', '2026-11-03T00:00', '2026-11-08T00:00'],
      us_aqi: [30, 45, 120, 70, 300],
    };
    const days = dailyMaxAqi(hourly, '2026-11-08');
    expect(days).toEqual([
      { date: '2026-11-01', aqi: 45 },
      { date: '2026-11-02', aqi: 120 },
      { date: '2026-11-03', aqi: 70 },
    ]);
    const s = aqiSummary(days);
    expect([s.good, s.moderate, s.unhealthy]).toEqual([1, 1, 1]);
    expect(s.worst.date).toBe('2026-11-02');
  });
});

describe('sea trend', () => {
  it('compares now with the start of the record', () => {
    const time = [];
    const sst = [];
    for (let d = 0; d <= 30; d++) {
      time.push(`2026-10-${String(9 + Math.min(d, 22)).padStart(2, '0')}T00:00`);
      sst.push(18 + d * 0.1);
    }
    time[30] = '2026-11-08T00:00';
    const t = seaTrend({ time, sea_surface_temperature: sst }, '2026-11-08T00:00');
    expect(t.change).toBeCloseTo(3, 5);
    expect(t.days).toBe(30);
  });
});

describe('year to date', () => {
  it('measures this year against the same dates in 1991–2020', () => {
    const dates = [];
    const tmax = [];
    const tmin = [];
    for (let y = 1991; y <= 2026; y++) {
      for (let m = 1; m <= 3; m++) {
        for (let d = 1; d <= 28; d++) {
          dates.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
          tmax.push(y === 2026 ? 22 : 20);
          tmin.push(y === 2026 ? 12 : 10);
        }
      }
    }
    const a = yearToDateAnomaly({ dates, tmax, tmin });
    expect(a.year).toBe(2026);
    expect(a.anomaly).toBeCloseTo(2, 5);
  });
});

describe('projection summary', () => {
  it('never throws on missing data and reads each model', () => {
    expect(summarizeProjection(null)).toEqual([]);
    expect(summarizeProjection({ daily: {} })).toEqual([]);
    const time = [];
    for (let y = 1991; y <= 2050; y++) time.push(`${y}-07-01`, `${y}-01-01`);
    const series = (base, warm) => time.map((t) => (Number(t.slice(0, 4)) >= 2031 ? base + warm : base));
    const daily = {
      time,
      temperature_2m_max_MRI_AGCM3_2_S: series(30, 2),
      temperature_2m_min_MRI_AGCM3_2_S: series(15, 2),
      precipitation_sum_MRI_AGCM3_2_S: series(1, 0),
      temperature_2m_max_EC_Earth3P_HR: series(30, 1),
      temperature_2m_min_EC_Earth3P_HR: series(15, 1),
      precipitation_sum_EC_Earth3P_HR: series(1, 0),
    };
    const [mri, ec] = summarizeProjection({ daily });
    expect(mri.future.meanHighC - mri.baseline.meanHighC).toBeCloseTo(2, 5);
    expect(ec.future.meanHighC - ec.baseline.meanHighC).toBeCloseTo(1, 5);
    expect(mri.future.hotDays).toBe(2); // both sample days a year reach 32 °C
    expect(mri.baseline.hotDays).toBe(0);
  });
});
