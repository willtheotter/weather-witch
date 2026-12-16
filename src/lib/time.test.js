import { describe, expect, it } from 'vitest';
import { localClock } from './time.js';

describe('localClock', () => {
  const noonUtc = Date.UTC(2026, 11, 16, 12, 5);
  it('shows the place’s time, not the device’s', () => {
    expect(localClock(0, noonUtc)).toBe('12:05 PM');
    expect(localClock(-8 * 3600, noonUtc)).toBe('4:05 AM'); // Los Angeles
    expect(localClock(5.5 * 3600, noonUtc)).toBe('5:35 PM'); // India, half-hour offset
  });
  it('wraps past midnight and treats a missing offset as UTC', () => {
    expect(localClock(13 * 3600, noonUtc)).toBe('1:05 AM');
    expect(localClock(undefined, noonUtc)).toBe('12:05 PM');
  });
});
