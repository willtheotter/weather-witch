import { describe, expect, it } from 'vitest';
import { annualHighs, dateRecords, dayOfYear, decadeTrend, percentileRank, rainSeason, seasonalWindow } from './climate.js';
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
