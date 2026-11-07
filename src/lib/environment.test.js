import { describe, expect, it } from 'vitest';
import { aqiBand, marineStatus, pollenToday, pollutantToday, riverStatus, soilStatus, stripeColor, uvWindow, warmingStripes, waterBalance } from './environment.js';

const hours = (date, fn) => Array.from({ length: 24 }, (_, h) => fn(h, `${date}T${String(h).padStart(2, '0')}:00`));

describe('air', () => {
  const time = hours('2026-10-27', (h, t) => t);
  const hourly = {
    time,
    pm2_5: time.map(() => 30),
    ozone: time.map((_, h) => (h >= 12 && h < 20 ? 120 : 40)),
    uv_index: time.map((_, h) => (h >= 10 && h <= 14 ? 7 : 2)),
    grass_pollen: time.map(() => 60),
    birch_pollen: time.map(() => null),
  };
  it('compares pollutants to WHO guidelines, using peak 8-hour ozone', () => {
    const p = pollutantToday(hourly, '2026-10-27');
    expect(p.find((x) => x.id === 'pm2_5').ratio).toBe(2);
    expect(p.find((x) => x.id === 'ozone').value).toBe(120);
    expect(p.find((x) => x.id === 'pm10').value).toBeNull();
  });
  it('finds the high-UV window and pollen present', () => {
    expect(uvWindow(hourly, '2026-10-27').start).toBe('2026-10-27T10:00');
    expect(pollenToday(hourly, '2026-10-27', ['grass_pollen', 'birch_pollen'])).toHaveLength(1);
  });
  it('bands AQI', () => {
    expect(aqiBand(42).label).toBe('Good');
    expect(aqiBand(160).label).toBe('Unhealthy');
  });
});

describe('water', () => {
  it('balances rain against evaporation demand before today', () => {
    const daily = { time: ['2026-10-25', '2026-10-26', '2026-10-27'], precipitation_sum: [1, 0, 9], et0_fao_evapotranspiration: [3, 4, 9] };
    expect(waterBalance(daily, '2026-10-27')).toEqual({ rain: 1, demand: 7, balance: -6 });
  });
  it('places topsoil moisture within its recent range', () => {
    const s = soilStatus({ time: ['a1', 'a2', 'a3'], soil_moisture_0_to_1cm: [0.3, 0.1, 0.05], soil_moisture_9_to_27cm: [0.2, 0.2, 0.2] }, 'a3');
    expect(s.label).toBe('very dry');
    expect(s.position).toBe(0);
  });
  it('compares river flow with its 30-day average', () => {
    const daily = {
      time: ['2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28'],
      river_discharge: [10, 10, 30, 20],
      river_discharge_max: [10, 10, 35, 50],
    };
    const r = riverStatus(daily, '2026-10-27');
    expect(r.ratio).toBe(3);
    expect(r.peak.value).toBe(50);
  });
});

describe('ocean', () => {
  it('treats calm inland points as inland', () => {
    expect(marineStatus({ time: ['t'], wave_height: [0], sea_surface_temperature: [null] }, 't')).toBeNull();
  });
  it('reports coastal conditions', () => {
    const m = marineStatus({ time: ['t1', 't2'], wave_height: [1.2, 2], sea_surface_temperature: [17, 17] }, 't1');
    expect(m.waveNow).toBe(1.2);
    expect(m.peak.time).toBe('t2');
  });
});

describe('climate stripes', () => {
  it('computes anomalies against 1961–1990', () => {
    const dates = [];
    const tmax = [];
    const tmin = [];
    for (let y = 1950; y <= 2020; y++) {
      for (let d = 0; d < 365; d++) {
        dates.push(`${y}-01-01`);
        tmax.push(20 + (y >= 2000 ? 1 : 0));
        tmin.push(10 + (y >= 2000 ? 1 : 0));
      }
    }
    const s = warmingStripes({ dates, tmax, tmin });
    expect(s.baseline).toBe(15);
    expect(s.years.at(-1).anomaly).toBe(1);
    expect(stripeColor(2)).toMatch(/^rgb/);
  });
});
