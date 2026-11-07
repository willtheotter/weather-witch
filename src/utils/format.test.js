import { describe, expect, it } from 'vitest';
import { compass, formatClock, formatHour, round } from './format.js';

describe('format', () => {
  it('formats local clock times without timezone shifts', () => {
    expect(formatClock('2026-10-27T00:05')).toBe('12:05 AM');
    expect(formatClock('2026-10-27T12:30')).toBe('12:30 PM');
    expect(formatClock('2026-10-27T18:45')).toBe('6:45 PM');
    expect(formatHour('2026-10-27T15:00')).toBe('3p');
  });
  it('names compass directions', () => {
    expect(compass(0)).toBe('N');
    expect(compass(350)).toBe('N');
    expect(compass(225)).toBe('SW');
  });
  it('rounds safely', () => {
    expect(round(2.345, 2)).toBe('2.35');
    expect(round(null)).toBe('–');
  });
});
