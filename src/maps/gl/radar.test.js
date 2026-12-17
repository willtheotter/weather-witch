import { describe, expect, it } from 'vitest';
import { inConus } from './RadarLayer.jsx';
import { describeFrame } from './TimeSlider.jsx';

describe('radar loop helpers', () => {
  it('uses IEM over the lower 48 and RainViewer elsewhere', () => {
    expect(inConus(47.6, -122.3)).toBe(true); // Seattle
    expect(inConus(25.8, -80.2)).toBe(true); // Miami
    expect(inConus(51.5, -0.13)).toBe(false); // London
    expect(inConus(61.2, -149.9)).toBe(false); // Anchorage: outside the NEXRAD mosaic
  });

  it('says how old or how far ahead each frame is', () => {
    const now = Date.UTC(2026, 11, 17, 16, 0) / 1000;
    expect(describeFrame({ time: now - 20 * 60, kind: 'past' }, now)).toMatch(/, 20 min ago$/);
    expect(describeFrame({ time: now - 4 * 60, kind: 'now' }, now)).toMatch(/, latest radar$/);
    expect(describeFrame({ time: now + 45 * 60, kind: 'forecast' }, now)).toMatch(/, in 45 min \(forecast\)$/);
    expect(describeFrame({ time: now + 3 * 3600, kind: 'forecast' }, now)).toMatch(/, in 3 h \(forecast\)$/);
  });
});
