import { describe, expect, it } from 'vitest';
import { dayConfidence, modelConfidence } from './confidence.js';

describe('dayConfidence', () => {
  it('is high when models agree', () => {
    expect(dayConfidence([80, 81, 82], [0, 0, 0], 'imperial').level).toBe('high');
  });
  it('is low when highs spread widely', () => {
    expect(dayConfidence([70, 80, 84], [0, 0, 0], 'imperial').level).toBe('low');
  });
  it('is low when models split on rain', () => {
    expect(dayConfidence([70, 71], [0, 0.5], 'imperial').level).toBe('low');
  });
  it('treats metric spreads in Fahrenheit terms', () => {
    // 3 °C = 5.4 °F spread -> medium
    expect(dayConfidence([20, 23], [0, 0], 'metric').level).toBe('medium');
  });
  it('reports limited data with one model', () => {
    expect(dayConfidence([70], [0], 'imperial').level).toBe('limited');
  });
});

describe('modelConfidence', () => {
  it('reads model-suffixed columns', () => {
    const data = {
      daily: {
        time: ['2026-10-27'],
        temperature_2m_max_ecmwf_ifs025: [80],
        temperature_2m_max_gfs_seamless: [81],
        temperature_2m_max_icon_seamless: [null],
        precipitation_sum_ecmwf_ifs025: [0],
        precipitation_sum_gfs_seamless: [0],
      },
    };
    const [day] = modelConfidence(data, 'imperial');
    expect(day.models).toHaveLength(2);
    expect(day.level).toBe('high');
  });
});
