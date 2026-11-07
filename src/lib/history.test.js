import { describe, expect, it } from 'vitest';
import { findExtremes, streaks, topDays, wettestStorms } from './extremes.js';
import { eventRanks, ordinal, windowRank } from './ranks.js';
import { findAnalogs } from './analogs.js';
import { ensoComposites, waterYearTotals } from './climate.js';
import { addDays, isoDate } from '../utils/format.js';

function makeRecord(startYear, endYear, fn) {
  const r = { dates: [], tmax: [], tmin: [], precip: [], gust: [], dir: [] };
  let i = 0;
  for (let d = new Date(startYear, 0, 1, 12); d.getFullYear() <= endYear; d = addDays(d, 1), i++) {
    const date = isoDate(d);
    const v = fn(date, i);
    r.dates.push(date);
    r.tmax.push(v.tmax);
    r.tmin.push(v.tmin);
    r.precip.push(v.precip ?? 0);
    r.gust.push(v.gust ?? 20);
    r.dir.push(v.dir ?? 250);
  }
  return r;
}

describe('extremes', () => {
  const record = makeRecord(2000, 2009, (date) => {
    const doy = Number(date.slice(5, 7)) * 30 + Number(date.slice(8, 10));
    const heat = date >= '2005-08-01' && date <= '2005-08-06' ? 25 : 0;
    const rain = date >= '2004-01-10' && date <= '2004-01-12' ? 30 : date === '2007-02-01' ? 50 : 0;
    return { tmax: 20 + 8 * Math.sin((doy / 365) * 2 * Math.PI) + heat, tmin: 10, precip: rain };
  });

  it('keeps top days a week apart', () => {
    const top = topDays(record, 'tmax', { n: 3 });
    expect(top[0].date >= '2005-08-01' && top[0].date <= '2005-08-06').toBe(true);
    expect(Math.abs(top[0].index - top[1].index)).toBeGreaterThanOrEqual(7);
  });
  it('ranks storms by total rain', () => {
    const storms = wettestStorms(record);
    expect(storms[0].total).toBe(90);
    expect(storms[0].length).toBe(3);
    expect(storms[1].total).toBe(50);
  });
  it('finds runs', () => {
    const runs = streaks(record, (i) => record.tmax[i] > 30, { minLength: 3 });
    expect(runs[0].start).toBe('2005-08-01');
  });
  it('assembles all lists', () => {
    const ex = findExtremes(record);
    expect(ex.firstYear).toBe(2000);
    expect(ex.heatWaves.list.length).toBeGreaterThan(0);
  });
});

describe('ranks', () => {
  it('writes ordinals', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(11)).toBe('11th');
    expect(ordinal(23)).toBe('23rd');
  });
  it('ranks an event against the record', () => {
    const record = makeRecord(2000, 2009, (date) => ({
      tmax: 20,
      tmin: 10,
      precip: date === '2004-01-11' ? 40 : date === '2007-02-01' ? 60 : 0,
      gust: date === '2004-01-11' ? 90 : 20,
    }));
    const facts = eventRanks(record, '2004-01-10', '2004-01-12');
    const wet = facts.find((f) => f.kind === 'wettest');
    expect(wet.rank).toBe(2);
    expect(facts.find((f) => f.kind === 'windiest').rank).toBe(1);
    expect(windowRank(record, 40, 3)).toBe(2);
  });
});

describe('analogs', () => {
  it('returns the closest past days and what followed', () => {
    const record = makeRecord(1990, 2020, (date, i) => ({ tmax: 20 + (i % 7), tmin: 10, precip: i % 5 === 0 ? 3 : 0 }));
    const result = findAnalogs(record, { tmax: 26, tmin: 10, gust: 20, dir: 250, precip: 0 }, { monthDay: '06-15', n: 4 });
    expect(result.analogs).toHaveLength(4);
    result.analogs.forEach((a) => expect(a.day.tmax).toBe(26));
    expect(result.summary.cooler).toBe(4);
  });
});

describe('ENSO composites', () => {
  it('groups water-year rain by winter phase', () => {
    const record = makeRecord(1950, 1990, (date) => {
      const y = Number(date.slice(0, 4));
      const m = Number(date.slice(5, 7));
      const wy = m >= 10 ? y : y - 1;
      return { tmax: 20, tmin: 10, precip: wy % 2 === 0 ? 2 : 1 };
    });
    expect(waterYearTotals(record)[0].startYear).toBe(1950);
    const seasons = [];
    for (let y = 1951; y <= 1991; y++) seasons.push({ season: 'DJF', year: y, anomaly: (y - 1) % 2 === 0 ? 1.2 : -1.0 });
    const c = ensoComposites(record, seasons);
    expect(c.phases['El Niño'].percentOfMean).toBeGreaterThan(c.phases['La Niña'].percentOfMean);
    expect(c.firstYear).toBe(1950);
  });
});
