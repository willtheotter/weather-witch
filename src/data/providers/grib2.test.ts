import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { decodeGrib2, sampleField } from './grib2';

const bytes = (name: string) => {
  const b = readFileSync(fileURLToPath(new URL(`./__fixtures__/${name}`, import.meta.url)));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

// Recorded from NOAA GFS 2026-12-17 06z, 1° grid, analysis (f000), via AWS Open Data.
// The expected winds were checked against Open-Meteo's GFS for the same hour:
// open-ocean points agree to 0.1 m/s and a degree or two.
describe('GRIB2 decoder (GFS 1° 10 m wind, complex packing with spatial differencing)', () => {
  const [u] = decodeGrib2(bytes('gfs-u10.grib2'));
  const [v] = decodeGrib2(bytes('gfs-v10.grib2'));
  const wind = (lat: number, lon: number) => {
    const uu = sampleField(u, lat, lon);
    const vv = sampleField(v, lat, lon);
    return { speed: Math.hypot(uu, vv), from: (Math.atan2(-uu, -vv) * 180) / Math.PI + 360 };
  };

  it('reads the grid, the parameters and the times', () => {
    expect(u).toMatchObject({ nx: 360, ny: 181, lat1: 90, lon1: 0, dLat: -1, dLon: 1, discipline: 0, category: 2, parameter: 2 });
    expect(v.parameter).toBe(3); // V component
    expect(new Date(u.run).toISOString()).toBe('2026-12-17T06:00:00.000Z');
    expect(new Date(u.valid).toISOString()).toBe('2026-12-17T06:00:00.000Z');
    expect(u.values).toHaveLength(65160);
  });

  it('gives plausible values everywhere', () => {
    const max = [...u.values, ...v.values].reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(max).toBeGreaterThan(10);
    expect(max).toBeLessThan(60);
    expect(u.values.every(Number.isFinite)).toBe(true);
  });

  it('matches independent GFS winds at open-ocean points', () => {
    const trades = wind(10, -30); // Atlantic trade winds: ~10.8 m/s from the ENE
    expect(trades.speed).toBeCloseTo(10.8, 0);
    expect(trades.from % 360).toBeCloseTo(62, -1);
    const roaring40s = wind(-40, 150); // Tasman Sea westerlies: ~10.3 m/s from the W
    expect(roaring40s.speed).toBeCloseTo(10.3, 0);
    expect(roaring40s.from % 360).toBeCloseTo(261, -1);
  });

  it('wraps around the date line and returns NaN off the grid', () => {
    expect(sampleField(u, 0, 179.5)).toBeCloseTo((sampleField(u, 0, 179) + sampleField(u, 0, -180)) / 2, 1);
    expect(sampleField(u, 0, -0.5)).toBeCloseTo(sampleField(u, 0, 359.5), 5);
    expect(sampleField({ ...u, nx: 10, ny: 10 }, 0, 50)).toBeNaN();
  });

  it('decodes two messages back to back', () => {
    const a = new Uint8Array(bytes('gfs-u10.grib2'));
    const b = new Uint8Array(bytes('gfs-v10.grib2'));
    const both = new Uint8Array(a.length + b.length);
    both.set(a, 0);
    both.set(b, a.length);
    expect(decodeGrib2(both.buffer).map((f) => f.parameter)).toEqual([2, 3]);
  });

  it('refuses what it cannot read', () => {
    expect(() => decodeGrib2(new TextEncoder().encode('not grib at all, nope').buffer)).toThrow(/Not a GRIB/);
  });
});
