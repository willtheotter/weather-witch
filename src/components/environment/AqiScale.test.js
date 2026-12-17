import { describe, expect, it } from 'vitest';
import { aqiPosition } from './AqiScale.jsx';

describe('aqiPosition', () => {
  it('spreads the six bands evenly', () => {
    expect(aqiPosition(0)).toBe(0);
    expect(aqiPosition(50)).toBeCloseTo(100 / 6);
    expect(aqiPosition(75)).toBeCloseTo(25);
    expect(aqiPosition(250)).toBeCloseTo((4.5 / 6) * 100);
  });

  it('stays on the bar for extreme values', () => {
    expect(aqiPosition(900)).toBe(100);
    expect(aqiPosition(-5)).toBe(0);
  });
});
