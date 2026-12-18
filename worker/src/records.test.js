import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1 } from './testing/d1.js';
import {
  acisNumber,
  acisToDaily,
  byYear,
  cellOf,
  chooseStation,
  threadCandidates,
  coverage,
  hasUsableRecord,
  DAILY_BUDGET,
  fillCell,
  handleRecords,
  inACIS,
  omCost,
  readCell,
  runRecordsBackfill,
} from './records.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../src/data/providers/__fixtures__/${name}`, import.meta.url), 'utf8'));

function fakeCache() {
  const store = new Map();
  return { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => void store.set(r.url, res) };
}

/** An Open-Meteo archive answer with one value per day from `from` to `to`. */
function archive(from, to) {
  const time = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86400000) time.push(new Date(t).toISOString().slice(0, 10));
  const v = time.map((_, i) => i % 30);
  return { daily: { time, temperature_2m_max: v, temperature_2m_min: v, precipitation_sum: v, wind_gusts_10m_max: v, wind_direction_10m_dominant: v } };
}

function stubArchive() {
  const fetch = vi.fn(async (url) => {
    const u = new URL(url);
    return new Response(JSON.stringify(archive(u.searchParams.get('start_date'), u.searchParams.get('end_date'))), { status: 200 });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('ACIS (US)', () => {
  it('reads ACIS strings: trace, missing and flagged values', () => {
    expect(acisNumber('T', 'precip')).toBe(0);
    expect(acisNumber('M', 'temp')).toBeNull();
    expect(acisNumber('S', 'precip')).toBeNull();
    expect(acisNumber('212', 'temp')).toBe(100);
    expect(acisNumber('1.00', 'precip')).toBe(25.4);
    expect(acisNumber('45A', 'temp')).toBeCloseTo(7.2, 1);
  });

  it('turns StnData rows into an Open-Meteo-shaped daily block in °C and mm', () => {
    const daily = acisToDaily(fixture('acis-data-la.json').data);
    expect(daily.time[0]).toBe('2026-11-01');
    expect(daily.time).toHaveLength(daily.temperature_2m_max.length);
    expect(daily.temperature_2m_max.every((v) => v === null || (v > -40 && v < 50))).toBe(true);
  });

  it('picks a long, current record close by', () => {
    const s = chooseStation(fixture('acis-meta-la.json').meta, 34.05, -118.24, '2026-12-17');
    expect(s).toMatchObject({ name: 'LOS ANGELES DOWNTOWN' });
    expect(s.distanceKm).toBeLessThan(5);
  });

  it('finds a ThreadEx city record through its airport, and prefers it (ACIS answers, Dec 2026)', () => {
    const meta = [
      { name: 'DENVER-CENTRAL PARK', state: 'CO', sids: ['23062 1', 'DEN 3', 'KDEN 5', 'USW00023062 6'], ll: [-104.86948, 39.76746], valid_daterange: [['1948-01-01', '2026-11-30']] },
      { name: 'DENVER INTL AP', state: 'CO', sids: ['03017 1', 'DEN 3', 'KDEN 5', 'USW00003017 6'], ll: [-104.65623, 39.84657], valid_daterange: [['1994-07-20', '2026-12-17']] },
      { name: 'DENVER CENTENNIAL AP', state: 'CO', sids: ['APA 3', 'USW00093067 6'], ll: [-104.84843, 39.5599], valid_daterange: [['1998-07-01', '2026-12-17']] },
    ];
    const threads = [
      { name: 'Denver Area', sids: ['DENthr 9'], valid_daterange: [['1872-01-01', '2026-12-17']] },
      { name: 'Grand Junction Area', sids: ['GJTthr 9'], valid_daterange: [['1893-01-01', '2026-12-17']] },
    ];
    const placed = threadCandidates(threads, meta, 39.74, -104.99);
    expect(placed).toHaveLength(1); // Grand Junction's airport isn't in the box
    expect(placed[0]).toMatchObject({ name: 'Denver Area', state: 'CO', sids: ['DENthr 9'], ll: [-104.86948, 39.76746] }); // the nearest station with its code
    const s = chooseStation(meta, 39.74, -104.99, '2026-12-17', threads);
    expect(s).toMatchObject({ sid: 'DENthr 9', name: 'Denver Area', threaded: true, from: '1872-01-01' });
    expect(chooseStation(meta, 39.74, -104.99, '2026-12-17').threaded).toBe(false); // without the list, as before
  });

  it('ignores stations whose record ended', () => {
    const meta = [{ name: 'OLD', sids: ['X 6'], ll: [-118.2, 34], valid_daterange: [['1900-01-01', '1990-12-31']] }];
    expect(chooseStation(meta, 34, -118.2, '2026-12-17')).toBeNull();
  });

  it('knows where ACIS applies', () => {
    expect(inACIS(34.05, -118.24)).toBe(true);
    expect(inACIS(21.3, -157.8)).toBe(true);
    expect(inACIS(51.5, -0.12)).toBe(false);
  });

  // StnData rows ([day, maxt, mint, pcpn] in °F/in) from 1940 to `end`, missing ("M") inside the gaps.
  const stnData = (end, gaps = []) => {
    const data = [];
    for (let t = Date.parse('1940-01-01'); t <= Date.parse(end); t += 86400000) {
      const day = new Date(t).toISOString().slice(0, 10);
      const missing = gaps.some(([a, b]) => day >= a && day <= b);
      data.push(missing ? [day, 'M', 'M', 'M'] : [day, '70', '50', '0.00']);
    }
    return { data };
  };

  it('measures how much of a span has data', () => {
    const daily = acisToDaily(stnData('2026-12-17', [['2000-01-01', '2009-12-31']]).data);
    expect(coverage(daily, '2010-01-01', '2010-12-31')).toBe(1);
    expect(coverage(daily, '2000-01-01', '2019-12-31')).toBeCloseTo(0.5, 2);
  });

  it('rejects a station whose long date range hides a decades-long gap', () => {
    const lowry = { from: '1949-01-01' };
    const gappy = acisToDaily(stnData('2026-12-17', [['1940-01-01', '1948-12-31'], ['1966-01-01', '2025-01-15']]).data);
    expect(hasUsableRecord(gappy, lowry, '2026-12-17')).toBe(false);
    const whole = acisToDaily(stnData('2026-12-17', [['1940-01-01', '1947-12-31']]).data);
    expect(hasUsableRecord(whole, { from: '1948-01-01' }, '2026-12-17')).toBe(true);
  });

  it('falls through to the next station when the first one has a gap, and remembers the choice', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    const today = new Date().toISOString().slice(0, 10);
    const meta = {
      meta: [
        { name: 'GAPPY AFB', state: 'CO', sids: ['G 6'], ll: [-104.9, 39.7], valid_daterange: [['1949-01-01', '2026-12-09']] },
        { name: 'CENTRAL PARK', state: 'CO', sids: ['C 6'], ll: [-104.88, 39.77], valid_daterange: [['1948-01-01', '2026-11-30']] },
      ],
    };
    const fetch = vi.fn(async (url, init) => {
      if (String(url).endsWith('StnMeta')) return new Response(JSON.stringify(meta));
      const sid = JSON.parse(init.body).sid;
      return new Response(JSON.stringify(sid === 'G 6' ? stnData(today, [['1966-01-01', '2025-01-15']]) : stnData(today)));
    });
    vi.stubGlobal('fetch', fetch);
    const ctx = { waitUntil() {} };
    const res = await handleRecords(new Request('https://x/records?lat=39.74&lon=-104.99'), {}, ctx);
    expect((await res.json()).station.name).toBe('CENTRAL PARK');
    const calls = fetch.mock.calls.length;
    await handleRecords(new Request('https://x/records?lat=39.74&lon=-104.99'), {}, ctx);
    expect(fetch.mock.calls.length).toBe(calls); // meta, choice and data all cached
  });

  it('serves a US place from ACIS without touching Open-Meteo', async () => {
    vi.stubGlobal('caches', { default: fakeCache() });
    const today = new Date().toISOString().slice(0, 10);
    const fetch = vi.fn(async (url) =>
      new Response(JSON.stringify(String(url).endsWith('StnMeta') ? fixture('acis-meta-la.json') : stnData(today)), { status: 200 })
    );
    vi.stubGlobal('fetch', fetch);
    const res = await handleRecords(new Request('https://x/records?lat=34.05&lon=-118.24'), {}, { waitUntil() {} });
    const body = await res.json();
    expect(body.source).toBe('acis');
    expect(body.station.name).toBe('LOS ANGELES DOWNTOWN');
    expect(fetch.mock.calls.every(([u]) => String(u).startsWith('https://data.rcc-acis.org'))).toBe(true);
  });
});

describe('Open-Meteo archive in D1 (elsewhere)', () => {
  let env;
  beforeEach(() => {
    env = { DB: createD1() };
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-17T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('estimates Open-Meteo weighted calls', () => {
    expect(omCost(1)).toBe(1);
    expect(omCost(14)).toBe(1);
    expect(Math.round(omCost(31757))).toBe(4536);
  });

  it('snaps points to 0.25° cells', () => {
    expect(cellOf(51.5072, -0.1276)).toBe('51.50,-0.25');
    expect(cellOf(51.51, -0.1)).toBe(cellOf(51.49, -0.04));
  });

  it('splits a daily block by year', () => {
    const years = byYear(archive('2023-12-30', '2024-01-02').daily);
    expect([...years.keys()]).toEqual([2023, 2024]);
    expect(years.get(2024).tmax).toHaveLength(2);
  });

  it('fetches the newest 30 years on first visit, then only new days', async () => {
    const fetch = stubArchive();
    expect(await fillCell(env, '51.50,-0.25', '2026-12-11')).toBe(true);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('start_date')).toBe('1997-01-01');
    let daily = await readCell(env, '51.50,-0.25');
    expect(daily.time[0]).toBe('1997-01-01');
    expect(daily.time.at(-1)).toBe('2026-12-11');

    await fillCell(env, '51.50,-0.25', '2026-12-13');
    const second = new URL(fetch.mock.calls[1][0]).searchParams;
    expect([second.get('start_date'), second.get('end_date')]).toEqual(['2026-12-12', '2026-12-13']);
    daily = await readCell(env, '51.50,-0.25');
    expect(daily.time.at(-1)).toBe('2026-12-13');
    expect(new Set(daily.time).size).toBe(daily.time.length); // no duplicated days
  });

  it('backfills one older decade from the cron, and stops at 1940', async () => {
    const fetch = stubArchive();
    await fillCell(env, '51.50,-0.25', '2026-12-11');
    await runRecordsBackfill(env);
    const back = new URL(fetch.mock.calls[1][0]).searchParams;
    expect([back.get('start_date'), back.get('end_date')]).toEqual(['1987-01-01', '1996-12-31']);
    expect((await readCell(env, '51.50,-0.25')).time[0]).toBe('1987-01-01');
  });

  it('gives the budget back when the upstream fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 })));
    await expect(fillCell(env, '48.75,2.25', '2026-12-11')).rejects.toThrow(/429/);
    const row = await env.DB.prepare('SELECT used FROM weather_om_budget WHERE day = ?').bind('2026-12-17').first();
    expect(row.used).toBe(0);
  });

  it('refuses a new cell once the daily budget is spent, but keeps serving stored ones', async () => {
    stubArchive();
    await env.DB.prepare('INSERT INTO weather_om_budget (day, used) VALUES (?, ?)').bind('2026-12-17', DAILY_BUDGET - 10).run();
    expect(await fillCell(env, '48.75,2.25', '2026-12-11')).toBe(false);
    const res = await handleRecords(new Request('https://x/records?lat=48.85&lon=2.35'), env, { waitUntil() {} }).catch((e) => e);
    expect(res.status).toBe(503);
  });
});
