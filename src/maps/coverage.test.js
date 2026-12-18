import { describe, expect, it } from 'vitest';
import { covers, uncovered } from './coverage.js';

// The shape GLMap's onView gives.
const around = (lat, lon) => ({ lat, lon, zoom: 6, bounds: { south: lat - 2, north: lat + 2, west: lon - 3, east: lon + 3 } });

describe('layer coverage', () => {
  it('knows the US, Alaska, Hawaii and Puerto Rico', () => {
    for (const [lat, lon] of [[41.26, -95.93], [61.2, -149.9], [21.3, -157.8], [18.4, -66.1]]) expect(covers('severe', lat, lon)).toBe(true);
    expect(covers('severe', 51.5, -0.1)).toBe(false);
  });

  it('treats layers with no entry as global', () => {
    expect(covers('rain', 51.5, -0.1)).toBe(true);
    expect(covers('temperature', -33.9, 151.2)).toBe(true);
  });

  it('gives fronts all of North America', () => {
    expect(covers('fronts', 45.4, -75.7)).toBe(true); // Ottawa
    expect(covers('fronts', 48.9, 2.35)).toBe(false); // Paris
  });

  it('lists the layers with nothing at the view, with what to try instead', () => {
    expect(uncovered(['rain', 'severe', 'fronts', 'alerts'], around(48.9, 2.35))).toEqual([
      { id: 'severe', where: 'the US', instead: 'rain' },
      { id: 'fronts', where: 'North America', instead: 'wind' },
      { id: 'alerts', where: 'the US', instead: null },
    ]);
    expect(uncovered(['severe', 'fronts', 'alerts', 'stations', 'tides'], around(41.26, -95.93))).toEqual([]);
    expect(uncovered(['alerts', 'fireOutlook'], around(40, -110))).toEqual([]);
    expect(uncovered(['severe'], null)).toEqual([]);
  });

  it('copes with a view across the date line', () => {
    // MapLibre's center can run past 180 after panning: 185°E is 175°W, the Aleutians, in Alaska.
    expect(uncovered(['stations'], around(53, 185))).toEqual([]);
    // Kamchatka, just across.
    expect(uncovered(['stations'], around(55, 160))).toEqual([{ id: 'stations', where: 'the US', instead: 'temperature' }]);
    expect(uncovered(['stations'], { bounds: {} })).toEqual([]);
  });
});
