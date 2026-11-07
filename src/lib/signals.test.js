import { describe, expect, it } from 'vitest';
import { detectSignals, inRegion, marineLayer, santaAna } from './signals.js';

const LA = { name: 'Los Angeles', latitude: 34.05, longitude: -118.24, countryCode: 'US' };
const CHICAGO = { name: 'Chicago', latitude: 41.88, longitude: -87.63, countryCode: 'US' };

function forecast({ hours = 96, at = () => ({}) } = {}) {
  const time = [];
  const fields = {
    temperature_2m: [],
    relative_humidity_2m: [],
    wind_speed_10m: [],
    wind_direction_10m: [],
    wind_gusts_10m: [],
    cloud_cover_low: [],
    snowfall: [],
    weather_code: [],
    precipitation_probability: [],
  };
  for (let h = 0; h < hours; h++) {
    const day = 27 + Math.floor(h / 24);
    const stamp = `2026-10-${String(day).padStart(2, '0')}T${String(h % 24).padStart(2, '0')}:00`;
    time.push(stamp);
    const v = {
      temperature_2m: 70,
      relative_humidity_2m: 60,
      wind_speed_10m: 5,
      wind_direction_10m: 250,
      wind_gusts_10m: 10,
      cloud_cover_low: 0,
      snowfall: 0,
      weather_code: 1,
      precipitation_probability: 0,
      ...at(h, stamp),
    };
    for (const k of Object.keys(fields)) fields[k].push(v[k]);
  }
  return {
    current: { time: '2026-10-27T00:15' },
    hourly: { time, ...fields },
    daily: {
      time: ['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'],
      temperature_2m_max: [75, 75, 75, 75, 75, 75],
      temperature_2m_min: [55, 55, 55, 55, 55, 55],
    },
  };
}

describe('regions', () => {
  it('places LA in Southern California and Chicago in the Great Lakes', () => {
    expect(inRegion(LA, 'socal')).toBe(true);
    expect(inRegion(CHICAGO, 'greatLakes')).toBe(true);
    expect(inRegion(CHICAGO, 'socal')).toBe(false);
  });
});

describe('santaAna', () => {
  it('stays quiet with onshore breezes', () => {
    expect(santaAna(forecast(), 'imperial').level).toBe('none');
  });

  it('flags dry, gusty offshore wind', () => {
    const f = forecast({
      at: (h) =>
        h >= 20 && h <= 40 ? { wind_direction_10m: 45, wind_gusts_10m: 55, wind_speed_10m: 30, relative_humidity_2m: 8 } : {},
    });
    const signal = santaAna(f, 'imperial');
    expect(signal.level).toBe('high');
    expect(signal.summary).toMatch(/gusting to 55 mph/);
  });

  it('applies mph thresholds to metric data', () => {
    const f = forecast({
      at: (h) => (h >= 20 && h <= 30 ? { wind_direction_10m: 60, wind_gusts_10m: 50, relative_humidity_2m: 20 } : {}),
    });
    // 50 km/h is about 31 mph: an event, but not a high one.
    expect(santaAna(f, 'metric').level).toBe('moderate');
  });
});

describe('marineLayer', () => {
  it('finds the burn-off hour', () => {
    const f = forecast({
      at: (h, stamp) => {
        if (!stamp.startsWith('2026-10-28')) return {};
        const hour = h % 24;
        return { cloud_cover_low: hour < 11 ? 90 : 10 };
      },
    });
    expect(marineLayer(f).summary).toMatch(/tomorrow, clearing around 11:00 AM/);
  });
});

describe('detectSignals', () => {
  it('raises fire weather to high under a red flag warning', () => {
    const signals = detectSignals(LA, forecast(), 'imperial', [{ event: 'Red Flag Warning' }]);
    const fire = signals.find((s) => s.id === 'fire-weather');
    expect(fire.level).toBe('high');
    expect(signals[0].id).toBe('fire-weather');
  });

  it('only runs regional detectors where they apply', () => {
    const ids = detectSignals(CHICAGO, forecast(), 'imperial').map((s) => s.id);
    expect(ids).toContain('lake-effect');
    expect(ids).not.toContain('santa-ana');
  });
});
