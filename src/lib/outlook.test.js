import { describe, expect, it } from 'vitest';
import { confidenceNote, weekendOutlook } from './outlook.js';

// 2026-12-16 is a Wednesday.
const daily = (start, pops, highs = pops.map(() => 70)) => {
  const time = pops.map((_, i) => new Date(Date.parse(`${start}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
  return {
    time,
    temperature_2m_max: highs,
    temperature_2m_min: highs.map((h) => h - 15),
    precipitation_probability_max: pops,
    weather_code: pops.map(() => 1),
  };
};

describe('weekendOutlook', () => {
  it('finds Saturday and Sunday and calls a dry weekend', () => {
    const w = weekendOutlook(daily('2026-12-16', [0, 0, 0, 10, 20, 0, 0], [60, 60, 60, 71, 68, 60, 60]));
    expect(w.days.map((d) => d.name)).toEqual(['Saturday', 'Sunday']);
    expect(w.summary).toBe('A dry weekend, with highs of 71° and 68°.');
    expect(weekendOutlook(daily('2026-12-16', [0, 0, 0, 0, 0], [60, 60, 60, 56, 56])).summary).toBe('A dry weekend, with highs around 56°.');
  });

  it('picks the better day when they differ', () => {
    const w = weekendOutlook(daily('2026-12-16', [0, 0, 0, 70, 10, 0, 0]));
    expect(w.summary).toBe('Sunday looks better: 10% chance of rain against 70% on Saturday.');
  });

  it('says when both days are wet', () => {
    expect(weekendOutlook(daily('2026-12-16', [0, 0, 0, 60, 80, 0])).summary).toBe('A wet weekend: rain is likely on both days.');
  });

  it('uses Today and Tomorrow once the weekend has started', () => {
    const w = weekendOutlook(daily('2026-12-19', [10, 60, 0]));
    expect(w.days.map((d) => d.name)).toEqual(['Today', 'Tomorrow']);
    expect(w.summary).toBe('Today looks better: 10% chance of rain against 60% tomorrow.');
    expect(weekendOutlook(daily('2026-12-20', [55, 0])).days).toHaveLength(1);
  });

  it('warns when the weekend is far off or the models disagree', () => {
    expect(weekendOutlook(daily('2026-12-14', [0, 0, 0, 0, 0, 0, 0, 0])).summary).toContain('expect changes');
    const conf = [{}, {}, {}, { level: 'low' }];
    expect(weekendOutlook(daily('2026-12-16', [0, 0, 0, 0, 0]), conf).summary).toContain('expect changes');
    expect(weekendOutlook(daily('2026-12-16', [0, 0, 0, 0, 0])).summary).not.toContain('expect changes');
  });

  it('returns null with no weekend in range', () => {
    expect(weekendOutlook(daily('2026-12-14', [0, 0, 0]))).toBeNull();
  });
});

describe('confidenceNote', () => {
  const conf = (levels) => levels.map((level, i) => ({ level, date: `2026-12-${16 + i}` }));

  it('names the last firm day', () => {
    expect(confidenceNote(conf(['high', 'high', 'medium', 'high', 'low', 'high']))).toBe(
      'The forecast is fairly firm through Saturday; after that, treat it as a rough guide.'
    );
  });

  it('covers all-agree, early disagreement and missing data', () => {
    expect(confidenceNote(conf(Array(12).fill('high')))).toBe('The forecast models agree well for the next 10 days.');
    expect(confidenceNote(conf(['high', 'low']))).toContain('already disagree about tomorrow');
    expect(confidenceNote([])).toBeNull();
    expect(confidenceNote(conf(['limited', 'limited']))).toBeNull();
  });
});
