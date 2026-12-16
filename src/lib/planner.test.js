import { describe, expect, it } from 'vitest';
import { bestWindows, windowReason } from './planner.js';
import { localeOf } from './locale.js';
import { localizeLesson } from '../data/curriculumLocal.js';
import { LESSONS } from '../data/curriculum.js';
import { explainersFor } from '../data/explainers.js';

// Two days in °F: day one hot with midday rain, day two mild and dry; clear nights.
function sampleForecast() {
  const hourly = { time: [], temperature_2m: [], apparent_temperature: [], precipitation_probability: [], weather_code: [], relative_humidity_2m: [], wind_speed_10m: [], wind_gusts_10m: [], cloud_cover_low: [] };
  for (let d = 0; d < 2; d++) {
    for (let h = 0; h < 24; h++) {
      const mild = d === 1;
      const midday = h > 10 && h < 16;
      const t = mild ? 55 + (h > 6 && h < 18 ? 10 : 0) : 85;
      hourly.time.push(`2026-11-0${8 + d}T${String(h).padStart(2, '0')}:00`);
      hourly.temperature_2m.push(t);
      hourly.apparent_temperature.push(t);
      hourly.precipitation_probability.push(mild ? 0 : midday ? 70 : 10);
      hourly.weather_code.push(mild ? (h < 6 || h > 19 ? 0 : 1) : midday ? 61 : 2);
      hourly.relative_humidity_2m.push(mild ? 40 : 75);
      hourly.wind_speed_10m.push(6);
      hourly.wind_gusts_10m.push(10);
      hourly.cloud_cover_low.push(mild ? 0 : 50);
    }
  }
  return {
    current: { time: '2026-11-08T00:00' },
    hourly,
    daily: { time: ['2026-11-08', '2026-11-09'], sunrise: ['2026-11-08T06:20', '2026-11-09T06:21'], sunset: ['2026-11-08T16:55', '2026-11-09T16:54'] },
  };
}

describe('best time planner', () => {
  const forecast = sampleForecast();

  it('picks the mild, dry day for a hike', () => {
    const [best] = bestWindows(forecast, 'imperial', 'hike');
    expect(best.start.startsWith('2026-11-09')).toBe(true);
    expect(best.hours).toBeGreaterThanOrEqual(3);
  });

  it('picks the hot morning, before the rain, for the beach', () => {
    const [best] = bestWindows(forecast, 'imperial', 'beach');
    expect(best.start.startsWith('2026-11-08T07')).toBe(true);
  });

  it('only stargazes in the dark', () => {
    for (const w of bestWindows(forecast, 'imperial', 'stargaze')) {
      const hour = Number(w.start.slice(11, 13));
      expect(hour < 7 || hour > 17).toBe(true);
    }
  });

  it('keeps at most one window per day', () => {
    const days = bestWindows(forecast, 'imperial', 'run').map((w) => w.start.slice(0, 10));
    expect(new Set(days).size).toBe(days.length);
  });

  it('explains a window in plain words', () => {
    const [best] = bestWindows(forecast, 'imperial', 'hike');
    expect(windowReason(best, 'imperial')).toMatch(/feels like \d+°, dry/);
  });
});

describe('regional lessons and explainers', () => {
  const place = (latitude, longitude, countryCode = 'US') => ({ latitude, longitude, countryCode });

  it('keeps the original wording in Los Angeles', () => {
    const l = localeOf(place(34.05, -118.24), { us: true, hazards: [] });
    expect(localizeLesson('wind-and-pressure', LESSONS['wind-and-pressure'], l)).toBe(LESSONS['wind-and-pressure']);
  });

  it('teaches chinooks in Denver but not nor’easters as downslope winds in Boston', () => {
    const denver = localizeLesson('wind-and-pressure', LESSONS['wind-and-pressure'], localeOf(place(39.74, -104.99), { us: true, hazards: [] }));
    const boston = localizeLesson('wind-and-pressure', LESSONS['wind-and-pressure'], localeOf(place(42.36, -71.06), { us: true, hazards: [] }));
    expect(denver.title).toMatch(/Chinook/);
    expect(boston.title).toMatch(/downslope winds/);
  });

  it('keeps every quiz answer valid everywhere', () => {
    const l = localeOf(place(35.68, 139.69, 'JP'), { us: false, hazards: [] });
    for (const [id, lesson] of Object.entries(LESSONS)) {
      for (const q of localizeLesson(id, lesson, l).quiz) expect(q.answer).toBeLessThan(q.options.length);
    }
  });

  it('shows regional explainers first', () => {
    const { local } = explainersFor(localeOf(place(34.05, -118.24), { us: true, hazards: [] }));
    expect(local.map((e) => e.id)).toEqual(expect.arrayContaining(['santa-ana', 'marine-layer']));
  });
});
