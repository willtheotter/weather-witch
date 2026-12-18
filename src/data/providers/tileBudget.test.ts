import { describe, expect, it } from 'vitest';
import { freshTiles, RequestBudget, tilesCovering, tileZoom } from './tileBudget';

describe('tileZoom', () => {
  it('asks a 256-pixel source one level deeper, capped at its max zoom', () => {
    expect(tileZoom(4, 7)).toBe(5);
    expect(tileZoom(4.6, 7)).toBe(6);
    expect(tileZoom(9, 7)).toBe(7);
    expect(tileZoom(0, 7)).toBe(1);
  });
});

describe('tilesCovering', () => {
  it('covers a small view with a few tiles', () => {
    // Around London at zoom 5: one tile column either side of 0°.
    const t = tilesCovering({ west: -5, south: 49, east: 3, north: 55 }, 5);
    expect(t).toEqual(expect.arrayContaining(['5/15/10', '5/16/10']));
    expect(t.length).toBeLessThanOrEqual(6);
  });

  it('wraps across the antimeridian and never repeats a tile', () => {
    const t = tilesCovering({ west: 170, south: -50, east: 190, north: -30 }, 3);
    expect(t.some((k) => k.startsWith('3/7/'))).toBe(true);
    expect(t.some((k) => k.startsWith('3/0/'))).toBe(true);
    expect(new Set(t).size).toBe(t.length);
  });

  it('covers the whole world once when zoomed far out', () => {
    expect(tilesCovering({ west: -400, south: -90, east: 400, north: 90 }, 1)).toHaveLength(4);
  });
});

describe('RequestBudget', () => {
  it('allows up to the limit in a minute, then frees as the window slides', () => {
    const b = new RequestBudget(80);
    b.spend(50, 0);
    expect(b.allows(30, 1000)).toBe(true);
    expect(b.allows(31, 1000)).toBe(false);
    b.spend(30, 20_000);
    expect(b.room(30_000)).toBe(0);
    expect(b.waitMs(10, 30_000)).toBe(30_050); // the first 50 expire at 60 s
    expect(b.allows(10, 60_001)).toBe(true);
  });

  it('lets one oversized batch through an empty window so nothing waits forever', () => {
    const b = new RequestBudget(80);
    expect(b.allows(120, 0)).toBe(true);
    b.spend(120, 0);
    expect(b.allows(1, 59_000)).toBe(false);
    expect(b.allows(1, 60_000)).toBe(true);
  });
});

describe('freshTiles', () => {
  it('counts only tiles this frame has not fetched', () => {
    const seen = new Set(['a|5/1/1', 'b|5/1/2']);
    expect(freshTiles(seen, 'a', ['5/1/1', '5/1/2'])).toEqual(['5/1/2']);
  });
});
