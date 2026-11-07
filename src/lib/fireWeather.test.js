import { describe, expect, it } from 'vitest';
import { fireRating, fosbergIndex } from './fireWeather.js';

describe('fosbergIndex', () => {
  it('is low for cool, humid, calm weather', () => {
    expect(fosbergIndex(60, 80, 3)).toBeLessThan(10);
  });
  it('is extreme for a hot, bone-dry Santa Ana', () => {
    expect(fosbergIndex(90, 8, 40)).toBeGreaterThan(60);
  });
  it('never exceeds 100', () => {
    expect(fosbergIndex(110, 2, 90)).toBeLessThanOrEqual(100);
  });
  it('rises with wind', () => {
    expect(fosbergIndex(80, 20, 30)).toBeGreaterThan(fosbergIndex(80, 20, 5));
  });
});

describe('fireRating', () => {
  it('maps index bands to labels', () => {
    expect(fireRating(5).label).toBe('Low');
    expect(fireRating(25).label).toBe('Moderate');
    expect(fireRating(45).label).toBe('High');
    expect(fireRating(75).label).toBe('Extreme');
  });
});
