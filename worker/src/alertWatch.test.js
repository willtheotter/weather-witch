// Push alerts with a mock NWS alert: wording, sent once, quiet hours.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1 } from './testing/d1.js';
import { fakeKV } from './grids.test.js';

vi.mock('./push.js', async (orig) => ({ ...(await orig()), sendTickle: vi.fn(async () => 'ok') }));
const { alertTitle, inQuietHours, runAlertWatch } = await import('./alertWatch.js');
const { sendTickle } = await import('./push.js');

const RED_FLAG = {
  id: 'urn:oid:2.49.0.1.840.0.mock-red-flag',
  event: 'Red Flag Warning',
  severity: 'Severe',
  status: 'Actual',
  headline: 'Red Flag Warning issued December 18 at 9:00AM PST until December 18 at 8:00PM PST by NWS Los Angeles CA',
  onset: '2026-12-18T09:00:00-08:00',
  ends: '2026-12-18T20:00:00-08:00',
};
const TORNADO = { ...RED_FLAG, id: 'urn:mock-tornado', event: 'Tornado Warning', severity: 'Extreme', ends: '2026-12-18T23:30:00-08:00' };

let env;
let nws;
beforeEach(async () => {
  env = { DB: createD1(), PREFS: fakeKV() };
  nws = [RED_FLAG];
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (String(url).startsWith('https://api.weather.gov/alerts/active')) {
      return new Response(JSON.stringify({ features: nws.map((p) => ({ properties: p })) }), { headers: { 'Content-Type': 'application/geo+json' } });
    }
    throw new Error(`unexpected ${url}`);
  }));
  sendTickle.mockClear();
  await env.DB.prepare('INSERT INTO weather_push_subscriptions (id, endpoint, places) VALUES (?, ?, ?)')
    .bind('dev1', 'https://push.example/abc', JSON.stringify([{ name: 'Los Angeles', latitude: 34.05, longitude: -118.24 }]))
    .run();
});
afterEach(() => vi.unstubAllGlobals());

const queued = async () => (await env.DB.prepare('SELECT title, body FROM weather_push_queue ORDER BY id').all()).results;
const afternoon = new Date('2026-12-18T22:00:00Z'); // 2 PM in Los Angeles
const night = new Date('2026-12-19T07:00:00Z'); // 11 PM in Los Angeles

describe('alert wording', () => {
  it('says what, where and until when, in the alert’s own time', () => {
    expect(alertTitle(RED_FLAG, 'Los Angeles', afternoon)).toBe('Red Flag Warning for Los Angeles until 8 PM');
    expect(alertTitle({ ...RED_FLAG, ends: '2026-12-19T06:30:00-08:00' }, 'Los Angeles', afternoon)).toBe('Red Flag Warning for Los Angeles until Sat 6:30 AM');
    expect(alertTitle({ ...RED_FLAG, ends: null }, 'Los Angeles', afternoon)).toBe('Red Flag Warning for Los Angeles');
  });
});

describe('quiet hours', () => {
  const prefs = { quiet: { start: 22, end: 7, tz: 'America/Los_Angeles' } };
  it('wrap past midnight in the device’s time zone', () => {
    expect(inQuietHours(prefs, night)).toBe(true);
    expect(inQuietHours(prefs, afternoon)).toBe(false);
    expect(inQuietHours({ quiet: { start: 13, end: 15, tz: 'America/Los_Angeles' } }, afternoon)).toBe(true);
    expect(inQuietHours(null, night)).toBe(false);
  });
});

describe('runAlertWatch with a mock alert', () => {
  it('sends a new alert once, worded for the place', async () => {
    await runAlertWatch(env, { includeAir: false, now: afternoon });
    await runAlertWatch(env, { includeAir: false, now: afternoon });
    expect(await queued()).toEqual([{ title: 'Red Flag Warning for Los Angeles until 8 PM', body: RED_FLAG.headline }]);
    expect(sendTickle).toHaveBeenCalledTimes(1);
  });

  it('holds alerts during quiet hours and sends them after', async () => {
    nws = [{ ...RED_FLAG, ends: '2026-12-19T20:00:00-08:00' }]; // still in effect the next morning
    await env.PREFS.put('push:prefs:dev1', JSON.stringify({ quiet: { start: 22, end: 7, tz: 'America/Los_Angeles' } }));
    await runAlertWatch(env, { includeAir: false, now: night });
    expect(await queued()).toEqual([]);
    await runAlertWatch(env, { includeAir: false, now: new Date('2026-12-19T15:05:00Z') }); // 7:05 AM
    expect((await queued()).map((m) => m.title)).toEqual(['Red Flag Warning for Los Angeles until 8 PM']);
  });

  it('lets the most dangerous alerts through quiet hours', async () => {
    nws = [RED_FLAG, TORNADO];
    await env.PREFS.put('push:prefs:dev1', JSON.stringify({ quiet: { start: 22, end: 7, tz: 'America/Los_Angeles' } }));
    await runAlertWatch(env, { includeAir: false, now: night });
    expect((await queued()).map((m) => m.title)).toEqual(['Tornado Warning for Los Angeles until 11:30 PM']);
  });

  it('ignores test messages and minor alerts', async () => {
    nws = [{ ...RED_FLAG, status: 'Test' }, { ...RED_FLAG, id: 'x', event: 'Special Weather Statement', severity: 'Minor' }];
    await runAlertWatch(env, { includeAir: false, now: afternoon });
    expect(await queued()).toEqual([]);
  });
});
