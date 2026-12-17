import { describe, expect, it } from 'vitest';
import { buildReading, readingLine } from './reading.js';

const place = { name: 'Denver', admin1: 'Colorado' };

// A quiet week starting Wednesday 2026-12-16 at 9 AM, in °F. Override pieces per test.
function forecast({ highs = [50, 51, 52, 50, 49, 51, 50], pops = [0, 0, 0, 0, 0, 0, 0], hourlyPop = () => 0, codes } = {}) {
  const days = highs.length;
  const time = Array.from({ length: days }, (_, i) => `2026-12-${String(16 + i).padStart(2, '0')}`);
  const hours = Array.from({ length: 48 }, (_, i) => `${time[Math.floor(i / 24)]}T${String(i % 24).padStart(2, '0')}:00`);
  return {
    current: { time: '2026-12-16T09:15' },
    hourly: { time: hours, precipitation_probability: hours.map((_, i) => hourlyPop(i)) },
    daily: {
      time,
      weather_code: codes ?? highs.map(() => 0),
      temperature_2m_max: highs,
      temperature_2m_min: highs.map((h) => h - 20),
      precipitation_probability_max: pops,
    },
  };
}

const read = (over = {}, extra = {}) => buildReading({ place, forecast: forecast(over), units: 'imperial', ...extra });

describe('buildReading', () => {
  it('leads with the day: sky, high and low', () => {
    expect(read().headline).toBe('Clear sky in Denver today, with a high of 50° and a low of 30°.');
  });

  it('has nothing more to say about a quiet week', () => {
    expect(read().lines).toEqual([]);
  });

  it('flags rain in the next 12 hours', () => {
    const r = read({ hourlyPop: (i) => (i === 14 ? 60 : 0) });
    expect(r.lines[0]).toBe('Rain chances reach 60% by Wed 2:00 PM.');
  });

  it('ignores rain more than 12 hours out', () => {
    expect(read({ hourlyPop: (i) => (i === 30 ? 90 : 0) }).lines).toEqual([]);
  });

  it('names the first likely-rain day this week', () => {
    expect(read({ pops: [0, 0, 70, 80, 0, 0, 0] }).lines).toEqual(['Rain is likely Friday (70% chance).']);
  });

  it('calls out a big temperature swing', () => {
    expect(read({ highs: [50, 51, 38, 40, 41, 40, 40] }).lines).toEqual(['Friday turns much cooler, about 13° below the day before.']);
  });

  it('measures swings in °F even when showing °C', () => {
    // 5 °C is 9 °F: not enough. 6 °C is 10.8 °F: enough.
    const c = (highs) => buildReading({ place, forecast: forecast({ highs }), units: 'metric' }).lines;
    expect(c([10, 10, 15, 15, 15, 15, 15])).toEqual([]);
    expect(c([10, 10, 16, 16, 16, 16, 16])).toEqual(['Friday turns much warmer, about 6° above the day before.']);
  });

  it('passes on up to two strong local signals', () => {
    const signals = [
      { level: 'high', summary: 'Red flag conditions.' },
      { level: 'low', summary: 'Ignored.' },
      { level: 'moderate', summary: 'Gusty canyon winds.' },
      { level: 'high', summary: 'Third one, dropped.' },
    ];
    expect(read({}, { signals }).lines).toEqual(['Red flag conditions.', 'Gusty canyon winds.']);
  });

  it('warns when the models disagree a few days out, but not tomorrow', () => {
    const confidence = [{ level: 'high' }, { level: 'low', date: '2026-12-17' }, { level: 'high' }, { level: 'low', date: '2026-12-19' }];
    expect(read({}, { confidence }).lines).toEqual(['The models disagree about Saturday, so treat that day as a rough sketch.']);
  });

  it('gives a range when tomorrow is uncertain', () => {
    const ensembleDays = [{}, { high: { p10: 40, p50: 47, p90: 55 } }];
    expect(read({}, { ensembleDays }).lines).toEqual(['Tomorrow’s high could land anywhere from 40° to 55°, most likely near 47°.']);
  });

  it('compares today with history only when it stands out', () => {
    expect(read({}, { context: { percentile: 95, firstYear: 1940 } }).lines).toEqual([
      'Today’s high would be warmer than 95% of days around December 16 since 1940.',
    ]);
    expect(read({}, { context: { percentile: 4, firstYear: 1940 } }).lines[0]).toContain('cooler than 96%');
    expect(read({}, { context: { percentile: 50, firstYear: 1940 } }).lines).toEqual([]);
  });
});

describe('readingLine', () => {
  const line = (over = {}, signals = []) => readingLine({ forecast: forecast(over), signals, units: 'imperial' });

  it('puts rain in the next few hours first', () => {
    expect(line({ hourlyPop: (i) => (i === 14 ? 60 : 0), highs: [50, 30, 30, 30, 30, 30, 30] }, [{ level: 'high', summary: 'X.' }])).toBe(
      'Rain chances reach 60% by Wed 2:00 PM.'
    );
  });

  it('then a strong local signal, then a big change tomorrow, then rain this week', () => {
    expect(line({ highs: [50, 30, 30, 30, 30, 30, 30] }, [{ level: 'high', summary: 'Red flag conditions.' }])).toBe('Red flag conditions.');
    expect(line({ highs: [50, 30, 30, 30, 30, 30, 30], pops: [0, 0, 80, 0, 0, 0, 0] })).toBe(
      'Thursday turns much cooler, about 20° below the day before.'
    );
    expect(line({ pops: [0, 0, 80, 0, 0, 0, 0] })).toBe('Rain is likely Friday (80% chance).');
  });

  it('ignores moderate signals and says when the week looks settled', () => {
    expect(line({}, [{ level: 'moderate', summary: 'Breezy.' }])).toBe('A settled week: no rain or big temperature swings in sight.');
  });
});
