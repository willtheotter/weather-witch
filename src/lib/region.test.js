import { describe, expect, it } from 'vitest';
import { regionProfile } from './region.js';
import { inBand, windEventOdds, windEventsFor, WIND_EVENTS } from './windEvents.js';
import { rainSeason, seasonStartFor } from './climate.js';
import { hazeFrom } from './scene.js';
import { addDays, isoDate } from '../utils/format.js';

const coast = (elevation) => ({ center: { elevation }, ring: [{ km: 20, elevation: 0 }, { km: 45, elevation: elevation + 500 }] });
const land = (elevation) => ({ center: { elevation }, ring: [{ km: 20, elevation: elevation + 50 }, { km: 45, elevation: elevation + 100 }] });
const top = (r) => r.top.map((h) => h.id);

describe('regionProfile', () => {
  it('leads with quakes, fire and drought in Los Angeles', () => {
    const r = regionProfile({ latitude: 34.05, longitude: -118.24, countryCode: 'US', admin1: 'California' }, { ring: coast(90), quakes: { count: 40 } });
    expect(r.label).toBe('California coast');
    expect(top(r)).toEqual(expect.arrayContaining(['quakes', 'wildfire', 'drought']));
    expect(r.coverage.reservoirs).toBe(true);
  });

  it('leads with hurricanes on the Miami coast', () => {
    const r = regionProfile({ latitude: 25.76, longitude: -80.19, countryCode: 'US', admin1: 'Florida' }, { ring: coast(2), quakes: { count: 0 } });
    expect(top(r)[0]).toBe('hurricane');
  });

  it('puts snow high for Denver', () => {
    const r = regionProfile({ latitude: 39.74, longitude: -104.99, countryCode: 'US', admin1: 'Colorado' }, { ring: land(1600), quakes: { count: 1 } });
    expect(top(r)).toContain('winter');
  });

  it('turns off US-only data outside the US', () => {
    const r = regionProfile({ latitude: 35.68, longitude: 139.69, countryCode: 'JP', admin1: 'Tokyo' }, { ring: coast(40), quakes: { count: 25 } });
    expect(r.us).toBe(false);
    expect(r.coverage.nwsAlerts).toBe(false);
    expect(top(r)[0]).toBe('quakes');
  });
});

describe('wind events', () => {
  it('finds the local wind by region', () => {
    const at = (latitude, longitude) => windEventsFor({ latitude, longitude }).map((e) => e.id);
    expect(at(34.05, -118.24)).toEqual(['santa-ana']);
    expect(at(40.01, -105.27)).toEqual(['chinook']);
    expect(at(43.3, 5.37)).toEqual(['mistral']);
    expect(at(25.76, -80.19)).toEqual([]);
  });

  it('handles direction bands that wrap past north', () => {
    expect(inBand(350, [320, 40])).toBe(true);
    expect(inBand(20, [320, 40])).toBe(true);
    expect(inBand(100, [320, 40])).toBe(false);
  });

  it('counts the share of ensemble members with 3+ qualifying hours', () => {
    const time = ['2026-11-08T00:00', '2026-11-08T01:00', '2026-11-08T02:00', '2026-11-08T03:00'];
    const four = (v) => [v, v, v, v];
    const data = {
      hourly: {
        time,
        wind_direction_10m: four(40),
        wind_direction_10m_member01: four(200),
        wind_gusts_10m: four(30),
        wind_gusts_10m_member01: four(30),
        wind_speed_10m: four(15),
        wind_speed_10m_member01: four(15),
        relative_humidity_2m: four(20),
        relative_humidity_2m_member01: four(20),
      },
    };
    const [day] = windEventOdds(data, WIND_EVENTS.find((e) => e.id === 'santa-ana'));
    expect(day.probability).toBe(0.5);
    expect(day.members).toBe(2);
  });
});

describe('rain season by region', () => {
  it('starts in October, July or January depending on the climate', () => {
    expect(seasonStartFor({ latitude: 34, longitude: -118 })).toBe(9);
    expect(seasonStartFor({ latitude: 40.4, longitude: -3.7 })).toBe(9);
    expect(seasonStartFor({ latitude: -33.9, longitude: 151.2 })).toBe(6);
    expect(seasonStartFor({ latitude: 41.9, longitude: -87.6 })).toBe(0);
  });

  it('counts a Southern Hemisphere season from July 1', () => {
    const dates = [];
    const precip = [];
    for (let d = new Date(1989, 0, 1, 12); d.getFullYear() <= 2026; d = addDays(d, 1)) {
      dates.push(isoDate(d));
      precip.push(1);
    }
    const record = { dates, precip, tmax: dates.map(() => 20), tmin: dates.map(() => 10) };
    const season = rainSeason(record, null, new Date(2026, 6, 10, 12), 6);
    expect(season.startYear).toBe(2026);
    expect(season.startMonth).toBe(6);
    expect(season.toDate).toBe(10);
  });
});

describe('sky haze', () => {
  it('tells smoke from dust by particle size', () => {
    expect(hazeFrom({ pm2_5: 80, pm10: 95 })).toBe('smoke');
    expect(hazeFrom({ pm2_5: 25, pm10: 240 })).toBe('dust');
    expect(hazeFrom({ pm2_5: 6, pm10: 15 })).toBe(null);
    expect(hazeFrom(null)).toBe(null);
  });
});
