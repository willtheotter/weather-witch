import { describe, expect, it } from 'vitest';
import { replayPixels } from './MiniMap.jsx';
import { colorAt } from '../../lib/colorScales.js';

// A 2×2 grid: rows run south to north in getGrid(), pictures run north to south.
const grid = (values) => ({ south: 30, west: -120, dLat: 1, dLon: 1, size: 2, values: { gusts: [values] } });

describe('replayPixels', () => {
  it('puts the northern row at the top of the picture', () => {
    // index = row * size + col; row 0 is the south edge.
    const px = replayPixels(grid(Float32Array.from([0, 0, 40, 40])), 'gusts', 'gusts', 0);
    const strong = colorAt('gusts', 40);
    expect([...px.slice(0, 3)]).toEqual(strong.slice(0, 3)); // top-left: north-west
    expect([...px.slice(8, 11)]).not.toEqual(strong.slice(0, 3)); // bottom-left: south-west
  });

  it('leaves missing values transparent and returns null when nothing is drawn', () => {
    const px = replayPixels(grid(Float32Array.from([NaN, 10, NaN, NaN])), 'gusts', 'gusts', 0);
    // Only the south-east value (bottom-right pixel) is drawn.
    expect(px[3]).toBe(0);
    expect(px[8 + 3]).toBe(0);
    expect(px[12 + 3]).toBeGreaterThan(0);
    expect(replayPixels(grid(Float32Array.from([NaN, NaN, NaN, NaN])), 'gusts', 'gusts', 0)).toBeNull();
    expect(replayPixels(grid(Float32Array.from([1, 1, 1, 1])), 'gusts', 'gusts', 5)).toBeNull();
  });
});
