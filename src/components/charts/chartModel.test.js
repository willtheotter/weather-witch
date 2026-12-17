import { describe, expect, it } from 'vitest';
import { axisRange, categoryTicks, extent, niceRange, resolveEnd, stackTotals, tableOf, toAligned } from './chartModel.js';

describe('chart model', () => {
  const rows = [
    { t: 'a', hi: 10, lo: 2, pop: 30 },
    { t: 'b', hi: null, lo: 3, pop: 0 },
    { t: 'c', hi: 14, lo: 5, pop: 90 },
  ];

  it('aligns rows into uPlot columns, with gaps as null and band lows last', () => {
    const data = toAligned(rows, {}, [{ key: 'pop' }, { key: 'hi', type: 'band', lowKey: 'lo' }]);
    expect(data).toEqual([[0, 1, 2], [30, 0, 90], [10, null, 14], [2, 3, 5]]);
  });

  it('uses a numeric x when asked', () => {
    expect(toAligned([{ yr: 1990, v: 1 }], { type: 'number', key: 'yr' }, [{ key: 'v' }])[0]).toEqual([1990]);
  });

  it('resolves axis ends like the old domains: numbers, functions of the data, or nice defaults', () => {
    expect(resolveEnd(0, 7, 5)).toBe(0);
    expect(resolveEnd((max) => Math.ceil(max / 5) * 5, 12, 99)).toBe(15);
    expect(resolveEnd(undefined, 12, 99)).toBe(99);
    expect(axisRange({ min: 0, max: 100 }, [[30, 90]])).toEqual([0, 100]);
    expect(axisRange({ min: 0 }, [[3, 47]])).toEqual([0, 50]);
    expect(niceRange(3, 47)).toEqual([0, 50]);
    expect(niceRange(5, 5)).toEqual([4.5, 5.5]);
    expect(extent([[null, 4], [-2, null]])).toEqual([-2, 4]);
    expect(extent([[null]])).toEqual([null, null]);
  });

  it('spaces category ticks by width, or every n rows', () => {
    expect(categoryTicks(48, 300, { every: 6 })).toEqual([0, 6, 12, 18, 24, 30, 36, 42]);
    expect(categoryTicks(10, 560)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(categoryTicks(100, 280)).toEqual([0, 20, 40, 60, 80]);
    // Ticks at each new day in hourly rows that start mid-afternoon.
    const hours = Array.from({ length: 60 }, (_, i) => ({ t: new Date(Date.UTC(2026, 11, 17, 16 + i)).toISOString() }));
    const midnight = (r, i, rows) => i > 0 && r.t.slice(0, 10) !== rows[i - 1].t.slice(0, 10);
    expect(categoryTicks(60, 600, { at: midnight }, hours)).toEqual([8, 32, 56]);
    expect(categoryTicks(60, 130, { at: midnight }, hours)).toEqual([8, 56]);
  });

  it('builds the table fallback with formatted values and band ranges', () => {
    const { head, body } = tableOf(rows, { key: 't', label: 'Day' }, [
      { key: 'pop', label: 'Rain', format: (v) => `${v}%` },
      { key: 'hi', label: 'Range', type: 'band', lowKey: 'lo', unit: '°' },
      { key: 'x', label: 'Hidden', hideInTable: true },
    ]);
    expect(head).toEqual(['Day', 'Rain', 'Range']);
    expect(body).toEqual([
      ['a', '30%', '2° to 10°'],
      ['b', '0%', '–'],
      ['c', '90%', '5° to 14°'],
    ]);
  });

  it('totals stacked bars per row, ignoring unstacked series and gaps', () => {
    const series = [
      { key: 'a', type: 'bars', stack: 's' },
      { key: 'b', type: 'bars', stack: 's' },
      { key: 'c', type: 'line' },
    ];
    const data = toAligned([{ a: 1, b: 2, c: 50 }, { a: null, b: 4, c: 60 }], {}, series);
    expect(stackTotals(series, data, 2)).toEqual([[3, 4]]);
    expect(axisRange({ min: 0 }, [...stackTotals(series, data, 2)])).toEqual([0, 4]);
  });
});
