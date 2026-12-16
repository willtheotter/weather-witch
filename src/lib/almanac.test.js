import { describe, expect, it } from 'vitest';
import { buildAlmanac, monthNormals } from './almanac.js';

const LA = { latitude: 34.05, longitude: -118.24, name: 'Los Angeles' };
const PST = -8 * 3600;
const localMinutes = (date) => {
  const d = new Date(date.getTime() + PST * 1000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

describe('January 2025 in Los Angeles', () => {
  const al = buildAlmanac(LA, 2025, 0, { offsetSeconds: PST });

  it('puts the moon’s four phases on the right local days', () => {
    expect(al.phases.map((p) => [p.quarter, p.day])).toEqual([
      [1, 6],
      [2, 13],
      [3, 21],
      [0, 29],
    ]);
    expect(al.phases[1].name).toMatch(/Wolf Moon/);
  });

  it('times sunrise and sunset on January 1 (about 6:58 AM and 4:55 PM)', () => {
    expect(Math.abs(localMinutes(al.days[0].sunrise) - (6 * 60 + 58))).toBeLessThanOrEqual(5);
    expect(Math.abs(localMinutes(al.days[0].sunset) - (16 * 60 + 55))).toBeLessThanOrEqual(5);
  });

  it('notes the days getting longer', () => {
    expect(al.daylight.change).toBeGreaterThan(30);
  });

  it('marks the Quadrantid peak on the 3rd', () => {
    const q = al.showers.find((s) => s.id === 'quadrantids');
    expect(q.peakDay).toBe(3);
    expect(al.days[2].marks.some((m) => m.kind === 'meteors')).toBe(true);
  });

  it('records the Sun entering Aquarius on January 19, and Mars retrograde', () => {
    const [change] = al.zodiac.sunChanges;
    expect(change.sign.name).toBe('Aquarius');
    expect([19, 20]).toContain(change.day);
    expect(al.zodiac.sunStart.name).toBe('Capricorn');
    expect(al.zodiac.planets.find((p) => p.name === 'Mars').retrograde).toBe(true);
    expect(al.days[18].marks.some((m) => m.kind === 'zodiac') || al.days[19].marks.some((m) => m.kind === 'zodiac')).toBe(true);
  });

  it('gives the Moon a sign every day, changing every two or three days', () => {
    expect(al.days.every((d) => d.moonSign?.name)).toBe(true);
    let changes = 0;
    for (let i = 1; i < al.days.length; i++) if (al.days[i].moonSign !== al.days[i - 1].moonSign) changes += 1;
    expect(changes).toBeGreaterThanOrEqual(10);
    expect(changes).toBeLessThanOrEqual(15);
  });

  it('lays out the calendar from the right weekday', () => {
    expect(al.firstWeekday).toBe(3); // January 1, 2025 was a Wednesday
    expect(al.days).toHaveLength(31);
  });
});

describe('typical weather', () => {
  it('averages 1991–2020 and keeps all-time records', () => {
    const dates = [];
    const tmax = [];
    const tmin = [];
    const precip = [];
    for (let y = 1985; y <= 2024; y++) {
      for (let d = 1; d <= 31; d++) {
        const date = `${y}-01-${String(d).padStart(2, '0')}`;
        dates.push(date);
        tmax.push(date === '2010-01-15' ? 30 : 20);
        tmin.push(date === '1987-01-10' ? -5 : 10);
        precip.push(1);
      }
    }
    const n = monthNormals({ dates, tmax, tmin, precip }, 0, 31, 0.25);
    expect(n.days[10].high).toBeCloseTo(20, 0);
    expect(n.rain).toBeCloseTo(31, 5);
    expect(n.wetDays).toBeCloseTo(31, 5);
    expect(n.recordHigh).toEqual({ value: 30, year: 2010 });
    expect(n.recordLow).toEqual({ value: -5, year: 1987 });
  });
});
