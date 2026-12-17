import { describe, expect, it } from 'vitest';
import { annualHighs, dateHistory, dateNormal, dateRecords, dayOfYear, decadeTrend, percentileRank, rainSeason, seasonalWindow, monthlyComparison } from './climate.js';
import { addDays, isoDate } from '../utils/format.js';

function makeRecord(startYear, endYear, fn) {
  const dates = [];
  const tmax = [];
  const tmin = [];
  const precip = [];
  for (let d = new Date(startYear, 0, 1, 12); d.getFullYear() <= endYear; d = addDays(d, 1)) {
    const date = isoDate(d);
    const v = fn(date);
    dates.push(date);
    tmax.push(v.tmax);
    tmin.push(v.tmin);
    precip.push(v.precip);
  }
  return { dates, tmax, tmin, precip };
}

describe('dayOfYear', () => {
  it('counts from zero and folds Feb 29 into Feb 28', () => {
    expect(dayOfYear('01-01')).toBe(0);
    expect(dayOfYear('12-31')).toBe(364);
    expect(dayOfYear('02-29')).toBe(dayOfYear('02-28'));
  });
});

describe('percentileRank', () => {
  it('splits ties evenly', () => {
    expect(percentileRank([1, 2, 3, 4], 5)).toBe(100);
    expect(percentileRank([1, 2, 3, 4], 0)).toBe(0);
    expect(percentileRank([1, 2, 2, 3], 2)).toBe(50);
  });
});

describe('records and windows', () => {
  const record = makeRecord(1990, 1999, (date) => {
    const year = Number(date.slice(0, 4));
    return { tmax: year, tmin: -year, precip: date.endsWith('10-27') && year === 1995 ? 30 : 0 };
  });

  it('finds date records with their years', () => {
    const r = dateRecords(record, '10-27');
    expect(r.hottest).toEqual({ value: 1999, year: 1999 });
    expect(r.coldest).toEqual({ value: -1999, year: 1999 });
    expect(r.wettest).toEqual({ value: 30, year: 1995 });
    expect(r.years).toBe(10);
  });

  it('collects a ±3 day window across years, wrapping the new year', () => {
    expect(seasonalWindow(record, 'tmax', '10-27')).toHaveLength(70);
    expect(seasonalWindow(record, 'tmax', '01-01').length).toBeGreaterThanOrEqual(66);
  });
});

describe('annual trend', () => {
  it('measures a steady warming rate per decade', () => {
    const record = makeRecord(1960, 1999, (date) => ({ tmax: 20 + (Number(date.slice(0, 4)) - 1960) * 0.05, tmin: 10, precip: 0 }));
    const series = annualHighs(record);
    expect(series).toHaveLength(40);
    expect(decadeTrend(series)).toBeCloseTo(0.5, 2);
    expect(series[9].trend).not.toBeNull();
    expect(series[8].trend).toBeNull();
  });
});

describe('rainSeason', () => {
  it('compares season-to-date rain with the 1991–2020 normal', () => {
    // 1 mm every day since 1989; this season gets 2 mm a day.
    const record = makeRecord(1989, 2026, (date) => ({ tmax: 20, tmin: 10, precip: date >= '2026-10-01' ? 2 : 1 }));
    const season = rainSeason(record, null, new Date(2026, 9, 10, 12));
    expect(season.startYear).toBe(2026);
    expect(season.toDate).toBe(20);
    expect(season.normalToDate).toBe(10);
    expect(season.percentOfNormal).toBe(200);
    expect(Math.round(season.normalTotal)).toBe(365);
  });
});

describe('monthlyComparison', () => {
  // Every day from 1991 to mid-March 2026: 1991–2020 Januaries have highs of
  // 10 and 1 mm of rain a day; 2026 is 2° warmer and twice as wet.
  const dates = [];
  const tmax = [];
  const precip = [];
  for (let d = Date.UTC(1991, 0, 1); d <= Date.UTC(2026, 2, 15); d += 864e5) {
    const iso = new Date(d).toISOString().slice(0, 10);
    const now = iso.startsWith('2026');
    dates.push(iso);
    tmax.push(now ? 12 : 10);
    precip.push(now ? 2 : 1);
  }
  const rows = monthlyComparison({ dates, tmax, precip }, 2026);

  it('compares each month this year with its 1991–2020 normal', () => {
    expect(rows.map((r) => r.month)).toEqual(['Jan', 'Feb', 'Mar']);
    expect(rows[0]).toMatchObject({ high: 12, normalHigh: 10, rain: 62, normalRain: 31, partial: false });
  });

  it('marks a month still in progress', () => {
    expect(rows[2]).toMatchObject({ partial: true, rain: 30 });
  });

  it('handles an empty record', () => {
    expect(monthlyComparison(null, 2026)).toEqual([]);
  });
});

describe('this date against normal', () => {
  // 1985–2024, Dec 14–20: highs rise 1° a year and 1° a day; lows are highs − 10.
  const dates = [];
  const tmax = [];
  const tmin = [];
  const precip = [];
  for (let y = 1985; y <= 2024; y++) {
    for (let d = 14; d <= 20; d++) {
      dates.push(`${y}-12-${d}`);
      tmax.push(y - 1985 + (d - 17));
      tmin.push(y - 1985 + (d - 17) - 10);
      precip.push(0);
    }
  }
  tmax[dates.indexOf('2000-12-17')] = null;
  const record = { dates, tmax, tmin, precip };

  it('lists each year on the date, skipping nothing but missing values', () => {
    const h = dateHistory(record, '12-17');
    expect(h).toHaveLength(40);
    expect(h[0]).toEqual({ year: 1985, high: 0, low: -10 });
    expect(h.find((r) => r.year === 2000)).toEqual({ year: 2000, high: null, low: 5 });
  });

  it('averages 1991–2020 over the surrounding week', () => {
    const n = dateNormal(record, '12-17');
    expect(n.years).toBe(30);
    // Mean of (year − 1985) over 1991–2020 is 20.5; the ±3-day offsets cancel.
    expect(n.high).toBeCloseTo(20.5, 1);
    expect(n.low).toBeCloseTo(10.5, 5);
  });

  it('needs at least 20 normal years', () => {
    expect(dateNormal(record, '12-17', { from: 2015, to: 2020 })).toBeNull();
  });
});
