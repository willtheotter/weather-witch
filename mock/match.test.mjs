import { describe, expect, it } from 'vitest';
import { canonical, dayDelta, fitLocations, isPassthrough, pickRecording, present, shiftTimes, signature } from './match.mjs';

const OM = 'https://api.open-meteo.com/v1/forecast';

describe('signature', () => {
  it('ignores coordinates and dates, keeps the variables', () => {
    const a = signature(`${OM}?latitude=34.05&longitude=-118.24&hourly=temperature_2m&start_date=2026-12-01`);
    const b = signature(`${OM}?longitude=-74&latitude=40.7&hourly=temperature_2m&start_date=2025-01-01`);
    expect(a).toBe(b);
    expect(a).toBe('api.open-meteo.com/v1/forecast?hourly=temperature_2m');
  });

  it('treats the Worker proxy and Open-Meteo itself as one source', () => {
    expect(signature('https://api.weatherwitch.app/om/api/v1/forecast?hourly=x')).toBe(signature(`${OM}?hourly=x`));
  });

  it('blanks coordinates in paths', () => {
    expect(canonical('https://api.weather.gov/points/34.05,-118.24').path).toBe('/points/*');
  });
});

describe('pickRecording', () => {
  const entries = [
    { signature: signature(`${OM}?hourly=a,b`), url: `${OM}?latitude=1&longitude=2&hourly=a,b` },
    { signature: signature(`${OM}?daily=c`), url: `${OM}?latitude=1&longitude=2&daily=c` },
    { signature: signature('https://api.weather.gov/alerts/active?point=1,2'), url: 'https://api.weather.gov/alerts/active?point=1,2' },
  ];

  it('prefers an exact signature', () => {
    expect(pickRecording(`${OM}?latitude=9&longitude=9&daily=c`, entries)).toBe(entries[1]);
  });

  it('falls back to the closest variables on the same path', () => {
    expect(pickRecording(`${OM}?latitude=9&longitude=9&hourly=b,a&models=x`, entries)).toBe(entries[0]);
  });

  it('never guesses across hosts or unrelated paths', () => {
    expect(pickRecording('https://example.com/v1/forecast', entries)).toBeNull();
    expect(pickRecording('https://api.weather.gov/zones/forecast/CAZ041/observations', entries)).toBeNull();
  });
});

describe('making a recording current', () => {
  it('counts whole days', () => {
    expect(dayDelta('2026-12-18T23:00:00Z', '2026-12-20')).toBe(2 * 864e5);
  });

  it('moves ISO dates and epoch seconds under time keys, not other numbers', () => {
    const out = shiftTimes(
      { hourly: { time: ['2026-12-18T00:00', 1797521400], temperature_2m: [1797521400] }, expires: '2026-12-18T20:00:00-08:00', day: '2026-12-18' },
      864e5
    );
    expect(out.hourly.time).toEqual(['2026-12-19T00:00', 1797521400 + 86400]);
    expect(out.hourly.temperature_2m).toEqual([1797521400]);
    expect(out.expires).toBe('2026-12-19T20:00:00-08:00');
    expect(out.day).toBe('2026-12-19');
  });

  it('answers as many points as were asked for, at the requested coordinates', () => {
    const body = [{ latitude: 0, longitude: 0, v: 1 }, { latitude: 0, longitude: 0, v: 2 }];
    const out = fitLocations(body, `${OM}?latitude=1,2,3&longitude=4,5,6`);
    expect(out.map((p) => [p.latitude, p.longitude, p.v])).toEqual([[1, 4, 1], [2, 5, 2], [3, 6, 1]]);
  });

  it('lines an archive recording up with the dates requested', () => {
    const entry = { url: 'https://archive-api.open-meteo.com/v1/archive?start_date=2026-01-01', recordedAt: '2026-12-18' };
    const out = present(entry, { daily: { time: ['2026-01-01'] } }, 'https://archive-api.open-meteo.com/v1/archive?start_date=2025-07-04', new Date('2026-12-20'));
    expect(out.daily.time).toEqual(['2025-07-04']);
  });
});

describe('isPassthrough', () => {
  it('lets map tiles and fonts go live', () => {
    expect(isPassthrough('https://tiles.openfreemap.org/planet/1/2/3.pbf')).toBe(true);
    expect(isPassthrough('https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad/1/2/3.png')).toBe(true);
    expect(isPassthrough(`${OM}?hourly=a`)).toBe(false);
  });
});
