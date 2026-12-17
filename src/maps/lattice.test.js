import { describe, expect, it } from 'vitest';
import { lattice, latticeFor, MAX_COLS, MAX_ROWS } from './lattice.js';

const denver = { zoom: 6, west: -110, east: -100, south: 35, north: 44 };

describe('map grid lattice', () => {
  it('stays within 12 × 9 points', () => {
    for (const zoom of [1, 3, 5, 7, 9]) {
      const g = lattice({ ...denver, zoom, west: -180, east: 180, south: -80, north: 80 }, 512);
      expect(g.cols).toBeLessThanOrEqual(MAX_COLS);
      expect(g.rows).toBeLessThanOrEqual(MAX_ROWS);
      expect(g.points).toHaveLength(g.cols * g.rows);
    }
  });

  it('gives the same points after a small pan, so the request is cached', () => {
    const a = lattice(denver, 512);
    const b = lattice({ ...denver, west: denver.west + 0.3, east: denver.east + 0.3, south: 35.2, north: 44.2 }, 512);
    expect(b.key).toBe(a.key);
    expect(b.points).toEqual(a.points);
  });

  it('covers the view and keeps sample points on the globe across the antimeridian', () => {
    const g = lattice({ zoom: 5, west: 170, east: -170, south: -50, north: -30 }, 512);
    expect(g.west).toBeLessThanOrEqual(170);
    expect(g.east).toBeGreaterThanOrEqual(190);
    expect(g.points.every((p) => p.lon >= -180 && p.lon <= 180)).toBe(true);
  });

  it('never goes past the Mercator limit', () => {
    const g = lattice({ zoom: 1, west: -180, east: 180, south: -89, north: 89 }, 512);
    expect(g.north).toBeLessThanOrEqual(85.05);
    expect(g.south).toBeGreaterThanOrEqual(-85.05);
  });
});

describe('reusing a lattice while panning', () => {
  it('keeps the loaded points for pans inside it, and moves on past its edge', () => {
    const first = latticeFor(denver, null, 512);
    expect(first.west).toBeLessThan(denver.west);
    const nudged = { ...denver, west: denver.west + 0.6, east: denver.east + 0.6, north: 44.4, south: 35.4 };
    expect(latticeFor(nudged, first, 512)).toBe(first);
    const far = { ...denver, west: denver.west + 6, east: denver.east + 6 };
    expect(latticeFor(far, first, 512)).not.toBe(first);
  });

  it('starts again at a new zoom', () => {
    const first = latticeFor(denver, null, 512);
    expect(latticeFor({ ...denver, zoom: 8, west: -106, east: -104, south: 39, north: 41 }, first, 512)).not.toBe(first);
  });
});
