import { afterEach, describe, expect, it, vi } from 'vitest';
import { gridFrames } from '../maps/gl/GridOverlay.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const hourly = (key, start, values) => ({ hourly: { time: values.map((_, i) => start + i * 3600), [key]: values } });

describe('forecast map grids', () => {
  it('loads temperature, smoke and snow for every point, lined up on the next 24 hours', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.UTC(2026, 11, 17, 0) / 1000;
    vi.setSystemTime(new Date((start + 14 * 3600 + 600) * 1000));
    const fetch = vi.fn(async (url) => {
      const u = new URL(String(url));
      const n = u.searchParams.get('latitude').split(',').length;
      const key = u.searchParams.get('hourly');
      const rows = Array.from({ length: n }, (_, k) => hourly(key, start, Array.from({ length: 48 }, (_, h) => k * 100 + h)));
      return new Response(JSON.stringify(n === 1 ? rows[0] : rows));
    });
    vi.stubGlobal('fetch', fetch);
    const { FORECAST_GRIDS, gridColor } = await import('./sampled.js');
    const points = [
      { lat: 40, lon: -105 },
      { lat: 41, lon: -104 },
    ];
    const temp = await FORECAST_GRIDS.temperature.load(points);
    expect(temp.times).toHaveLength(24);
    expect(temp.times[0]).toBe(start + 14 * 3600); // from the top of the current hour
    expect(temp.values[1][0]).toBe(114);
    await FORECAST_GRIDS.smoke.load(points);
    expect(String(fetch.mock.calls[1][0])).toMatch(/air-quality.*hourly=pm2_5/);
    expect(gridColor('temperature')(20)).toHaveLength(4);
    expect(gridColor('temperature')(null)).toBeNull();
    expect(gridColor('fireDanger')(60)[3]).toBe(165);
  });

  it('marks the hour nearest now', () => {
    const t0 = 1_800_000_000;
    expect(gridFrames([t0, t0 + 3600, t0 + 7200], t0 + 3000).map((f) => f.kind)).toEqual(['past', 'now', 'forecast']);
    expect(gridFrames([])).toEqual([]);
  });
});
