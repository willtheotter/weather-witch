// The service worker's rules for API answers (public/sw.js runs as a classic
// script, so it's loaded into a sandbox here).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const sandbox = { self: { addEventListener() {}, location: { origin: 'https://weatherwitch.app' } }, URL, Headers, Response, Date };
vm.createContext(sandbox);
// Top-level consts aren't properties of the sandbox, so the script hands them back.
const { isFresh, isForecast, regionOf } = vm.runInContext(`${readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')}
;({ isFresh, isForecast, regionOf })`, sandbox);

const saved = (cacheControl, at) => new Response('{}', { headers: { 'Cache-Control': cacheControl, 'sw-fetched-at': String(at) } });

describe('service worker API cache', () => {
  it('reuses an answer only within its max-age', () => {
    expect(isFresh(saved('public, max-age=600', 1_000_000), 1_000_000 + 599_000)).toBe(true);
    expect(isFresh(saved('public, max-age=600', 1_000_000), 1_000_000 + 601_000)).toBe(false);
    expect(isFresh(saved('no-store', 1_000_000), 1_000_000)).toBe(false);
  });

  it('knows the page’s main forecast and its region', () => {
    const main = new URL('https://api.weatherwitch.app/om/api/v1/forecast?latitude=34.05&longitude=-118.24&current=temperature_2m&hourly=x');
    expect(isForecast(main)).toBe(true);
    expect(regionOf(main)).toBe('34.0,-118.2');
    expect(isForecast(new URL('https://api.weatherwitch.app/om/api/v1/forecast?latitude=1,2&longitude=3,4&current=x'))).toBe(false);
    expect(isForecast(new URL('https://api.weatherwitch.app/om/api/v1/forecast?latitude=1&longitude=2&daily=x'))).toBe(false);
  });
});
