import { describe, expect, it } from 'vitest';
import { acresByYear, dailyFireIndex, fireDangerOutlook, fuelStatus, levelFromIndex, spreadOutlook } from './wildfire.js';
import { bearing, destination, haversineKm } from './geo.js';
import { addDays, isoDate } from '../utils/format.js';

function hourly(hours, at) {
  const out = { time: [], temperature_2m: [], relative_humidity_2m: [], wind_speed_10m: [], wind_direction_10m: [], wind_gusts_10m: [] };
  for (let h = 0; h < hours; h++) {
    const t = `2026-10-${String(27 + Math.floor(h / 24)).padStart(2, '0')}T${String(h % 24).padStart(2, '0')}:00`;
    const v = { temperature_2m: 70, relative_humidity_2m: 50, wind_speed_10m: 5, wind_direction_10m: 270, wind_gusts_10m: 10, ...at(h) };
    out.time.push(t);
    for (const k of Object.keys(v)) out[k].push(v[k]);
  }
  return out;
}

describe('geo', () => {
  it('measures distance and bearing', () => {
    expect(Math.round(haversineKm(0, 0, 0, 1))).toBe(111);
    expect(Math.round(bearing(0, 0, 1, 0))).toBe(0);
    expect(Math.round(bearing(0, 0, 0, 1))).toBe(90);
    const [lat, lon] = destination(0, 0, 90, 111.2);
    expect(Math.round(lat * 10)).toBe(0);
    expect(Math.round(lon)).toBe(1);
  });
});

describe('daily fire index and outlook', () => {
  const forecast = {
    daily: { time: ['2026-10-27', '2026-10-28'] },
    hourly: hourly(48, (h) => (h >= 24 && h < 30 ? { temperature_2m: 92, relative_humidity_2m: 8, wind_speed_10m: 35, wind_gusts_10m: 60 } : {})),
  };
  const days = dailyFireIndex(forecast, 'imperial', 2);

  it('finds the dangerous day', () => {
    expect(days[1].index).toBeGreaterThan(days[0].index);
    expect(days[1].minRh).toBe(8);
    expect(days[1].maxGust).toBe(60);
  });
  it('raises danger after two dry months and under a red flag', () => {
    const base = fireDangerOutlook(days, { daysSinceRain: 10, rain3: 0 });
    const dry = fireDangerOutlook(days, { daysSinceRain: 90, rain3: 0 });
    expect(dry[0].level).toBe(Math.min(4, base[0].level + 1));
    const flagged = fireDangerOutlook(days, null, { redFlag: true });
    expect(flagged[0].level).toBeGreaterThanOrEqual(3);
    expect(flagged[0].reasons[0]).toBe('Red Flag Warning in effect');
  });
  it('maps index to levels', () => {
    expect(levelFromIndex(5)).toBe(0);
    expect(levelFromIndex(70)).toBe(4);
  });
});

describe('fuelStatus', () => {
  it('counts days since meaningful rain', () => {
    const dates = [];
    const precip = [];
    for (let d = new Date(1990, 0, 1, 12); d <= new Date(2026, 9, 27, 12); d = addDays(d, 1)) {
      const iso = isoDate(d);
      dates.push(iso);
      precip.push(iso === '2026-10-07' ? 5 : iso.endsWith('-15') ? 3 : 0);
    }
    const record = { dates, precip, tmax: [], tmin: [] };
    const s = fuelStatus(record, null, new Date(2026, 9, 27, 12));
    expect(s.lastRainDate).toBe('2026-10-15');
    expect(s.daysSinceRain).toBe(12);
    expect(s.normal30).toBeGreaterThan(0);
  });
});

describe('spreadOutlook', () => {
  it('points downwind for a steady northeast wind', () => {
    const s = spreadOutlook({ hourly: hourly(24, () => ({ wind_direction_10m: 45, wind_speed_10m: 20, wind_gusts_10m: 40 })) }, 'imperial');
    expect(Math.round(s.from)).toBe(45);
    expect(Math.round(s.toward)).toBe(225);
    expect(s.steady).toBe(true);
    expect(s.maxGust).toBe(40);
  });
  it('flags shifting winds', () => {
    const s = spreadOutlook({ hourly: hourly(24, (h) => ({ wind_direction_10m: (h * 90) % 360, wind_speed_10m: 10 })) }, 'imperial');
    expect(s.steady).toBe(false);
  });
});

describe('acresByYear', () => {
  it('sums acres for nearby fires', () => {
    const features = [
      { geometry: { type: 'Polygon', coordinates: [[[-118.3, 34.1]]] }, properties: { y: 2021, a: 100 } },
      { geometry: { type: 'Polygon', coordinates: [[[-118.2, 34.0]]] }, properties: { y: 2021, a: 50 } },
      { geometry: { type: 'Polygon', coordinates: [[[-100, 40]]] }, properties: { y: 2021, a: 999 } },
    ];
    const out = acresByYear(features, { latitude: 34.05, longitude: -118.24 }, { yearOf: (p) => p.y, acresOf: (p) => p.a });
    expect(out).toEqual([{ year: 2021, acres: 150, fires: 2 }]);
  });
});
