import { describe, expect, it } from 'vitest';
import { dewFeel, ensembleRange, frontPassages, pressureTrend, uvLevel } from './weatherMath.js';

const hourly = (values, dirs = []) => values.map((hpa, i) => ({ t: i * 3600e3, hpa, dir: dirs[i] }));

describe('weather card judgments', () => {
  it('calls the pressure trend over 3 hours', () => {
    const rows = hourly([1015, 1014.5, 1013.8, 1013.6, 1013.6]);
    expect(pressureTrend(rows, 3)).toMatchObject({ word: 'falling' });
    expect(pressureTrend(rows, 4).word).toBe('steady');
    expect(pressureTrend(rows, 1)).toBeNull();
  });

  it('finds a front: a pressure trough with a wind shift', () => {
    // Falls 4 hPa to hour 8, then rises 4; wind backs from south to northwest.
    const p = [1016, 1015.5, 1015, 1014.5, 1014, 1013.5, 1013, 1012.5, 1012, 1012.5, 1013, 1013.5, 1014, 1014.5, 1015, 1015.5, 1016];
    const dir = p.map((_, i) => (i < 8 ? 180 : 300));
    const fronts = frontPassages(hourly(p, dir));
    expect(fronts).toHaveLength(1);
    expect(fronts[0]).toMatchObject({ t: 8 * 3600e3, hpa: 1012, windShift: true });
  });

  it('ignores a gentle wobble', () => {
    const p = Array.from({ length: 24 }, (_, i) => 1015 + Math.sin(i / 2) * 0.5);
    expect(frontPassages(hourly(p))).toEqual([]);
  });

  it('names UV levels and dew points', () => {
    expect([0, 3, 6.5, 9, 12].map((u) => uvLevel(u).label)).toEqual(['Low', 'Moderate', 'High', 'Very high', 'Extreme']);
    expect([35, 50, 60, 68, 75].map(dewFeel)).toEqual(['dry', 'comfortable', 'a little sticky', 'muggy', 'oppressive']);
  });

  it('turns ensemble members into a 10–90% range per hour', () => {
    const h = { time: ['a', 'b'], temperature_2m: [10, 0] };
    for (let m = 1; m <= 10; m++) h[`temperature_2m_member${String(m).padStart(2, '0')}`] = [10 + m, m < 3 ? null : 0];
    const r = ensembleRange(h);
    expect(r.a[0]).toBeCloseTo(11);
    expect(r.a[1]).toBeCloseTo(19);
    expect(r.b).toEqual([0, 0]);
  });
});
