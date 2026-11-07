import { describe, expect, it } from 'vitest';
import { currentSlot, summarizeNowcast } from './nowcast.js';

const offset = -7 * 3600; // Los Angeles in October
const now = new Date(Date.UTC(2026, 9, 27, 21, 7)); // 2:07 PM local

function data(values) {
  const time = values.map((_, i) => {
    const d = new Date(Date.UTC(2026, 9, 27, 14, 0) + i * 15 * 60000);
    return d.toISOString().slice(0, 16);
  });
  return { utc_offset_seconds: offset, minutely_15: { time, precipitation: values } };
}

describe('nowcast', () => {
  it('finds the current 15-minute slot in local time', () => {
    expect(currentSlot(now, offset * 1000)).toBe('2026-10-27T14:00');
  });
  it('reports dry hours', () => {
    expect(summarizeNowcast(data([0, 0, 0, 0]), 'metric', now).status).toBe('dry');
  });
  it('predicts when rain starts and how long it lasts', () => {
    const s = summarizeNowcast(data([0, 0, 0.5, 1, 0.4, 0]), 'metric', now);
    expect(s.status).toBe('starting');
    expect(s.message).toMatch(/2:30 PM \(in about 23 minutes\), lasting about 45 minutes/);
  });
  it('reports rain now and when it eases', () => {
    const s = summarizeNowcast(data([0.8, 0.5, 0, 0]), 'metric', now);
    expect(s.status).toBe('raining');
    expect(s.message).toMatch(/easing around 2:30 PM/);
  });
});
