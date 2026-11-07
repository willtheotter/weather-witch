import { describe, expect, it } from 'vitest';
import { buildScene, layersFor, periodOf, sceneFrom, sceneOverride, skyFor } from './scene.js';

const forecast = (over = {}) => ({
  current: { time: '2026-10-27T14:00', weather_code: 0, is_day: 1, temperature_2m: 84, wind_gusts_10m: 10, cloud_cover: 5, wind_direction_10m: 250, ...over },
  daily: { sunrise: ['2026-10-27T07:05'], sunset: ['2026-10-27T18:05'] },
});

describe('scene', () => {
  it('reads a sunny warm afternoon', () => {
    const s = sceneFrom(forecast(), 'imperial');
    expect(s.condition).toBe('clear');
    expect(s.temp).toBe('warm');
    expect(s.period).toBe('day');
    expect(s.tone).toBe('light');
    expect(s.phrase).toBe('Clear and warm');
    expect(layersFor(s).sun).toBe(true);
  });
  it('reads a cold rainy night in metric', () => {
    const s = sceneFrom(forecast({ time: '2026-10-27T22:00', is_day: 0, weather_code: 63, temperature_2m: 6 }), 'metric');
    expect(s.condition).toBe('rain');
    expect(s.temp).toBe('cold');
    expect(s.isNight).toBe(true);
    expect(s.tone).toBe('dark');
    expect(layersFor(s).rain).toBe('medium');
    expect(layersFor(s).moon).toBe(false);
  });
  it('detects dawn and dusk', () => {
    expect(periodOf('2026-10-27T07:20', '2026-10-27T07:05', '2026-10-27T18:05')).toBe('dawn');
    expect(periodOf('2026-10-27T17:50', '2026-10-27T07:05', '2026-10-27T18:05')).toBe('dusk');
    expect(periodOf('2026-10-27T02:00', '2026-10-27T07:05', '2026-10-27T18:05')).toBe('night');
  });
  it('turns on heat shimmer only for hot sunny days, frost for freezing', () => {
    expect(layersFor(buildScene({ condition: 'clear', temp: 'hot', period: 'day' })).heat).toBe(true);
    expect(layersFor(buildScene({ condition: 'rain', temp: 'hot', period: 'day' })).heat).toBe(false);
    expect(layersFor(buildScene({ condition: 'snow', temp: 'freezing', period: 'day' })).frost).toBe(true);
  });
  it('phrases nights', () => {
    expect(buildScene({ condition: 'clear', temp: 'cool', period: 'night' }).phrase).toBe('Clear and cool tonight');
  });
  it('supports preview overrides', () => {
    const s = sceneOverride('?sky=storm&time=night&temp=cold', null);
    expect(s.condition).toBe('storm');
    expect(s.isNight).toBe(true);
    expect(layersFor(s).lightning).toBe(true);
    expect(sceneOverride('?sky=nonsense', null)).toBeNull();
  });
  it('gives every scene a sky', () => {
    for (const condition of ['clear', 'partly-cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'heavy-rain', 'snow', 'storm']) {
      for (const period of ['dawn', 'day', 'dusk', 'night']) {
        const sky = skyFor(buildScene({ condition, temp: 'mild', period }));
        expect(sky.stops).toHaveLength(3);
        expect(sky.accent).toMatch(/^#/);
      }
    }
  });
});
