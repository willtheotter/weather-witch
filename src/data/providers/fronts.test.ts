import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixture, fixtureJSON, freshImport, stubFetch } from './__fixtures__/stub';
import { chartDate, decodePosition, parseCodedSurface, readChart } from './fronts';

type Mod = typeof import('./fronts');
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const bulletin = fixtureJSON<{ productText: string; issuanceTime: string }>('nws-codsus.json');
const issued = Date.parse(bulletin.issuanceTime);

describe('fronts adapter', () => {
  it('decodes 7-digit (tenths) and 5-digit (whole degree) positions, west negative', () => {
    expect(decodePosition('4360953')).toEqual([-95.3, 43.6]);
    expect(decodePosition('3981076')).toEqual([-107.6, 39.8]);
    expect(decodePosition('40108')).toEqual([-108, 40]);
    expect(decodePosition('4593')).toEqual([-93, 45]);
    expect(decodePosition('WK')).toBe(null);
  });

  it('wraps positions past 180 west into the eastern hemisphere', () => {
    expect(decodePosition('5501850')).toEqual([175, 55]);
  });

  it('reads the surface analysis: valid time, highs and lows with pressures, fronts by type', () => {
    const map = parseCodedSurface(bulletin.productText, issued);
    expect(new Date(map.valid).toISOString()).toBe('2026-12-18T12:00:00.000Z');
    expect(map.centers.find((c) => c.kind === 'high')).toEqual({ kind: 'high', lat: 43.6, lon: -95.3, pressure: 1025 });
    // Lines that wrap onto a second row still belong to the record above them.
    expect(map.centers.filter((c) => c.kind === 'high')).toHaveLength(15);
    expect(map.centers).toContainEqual({ kind: 'high', lat: 40.2, lon: -117.5, pressure: 1032 }); // split across a line break
    expect(map.centers.find((c) => c.pressure === 960)).toMatchObject({ kind: 'low', lat: 56.3, lon: -25.4 });
    const types = new Set(map.fronts.map((f) => f.type));
    expect([...types].sort()).toEqual(['cold', 'occluded', 'stationary', 'trough', 'warm']);
    const cold = map.fronts.find((f) => f.type === 'cold' && f.coords[0][1] === 39.8);
    // Drawn from the low outward (symbols on the left of travel point toward the warm air).
    expect(cold?.coords.slice(0, 2)).toEqual([
      [-97.5, 39.8],
      [-97.6, 37.1],
    ]);
  });

  it('skips strength words between the type and the positions', () => {
    const map = parseCodedSurface('VALID 121812Z\nCOLD WK 4360953 4370960\n', issued);
    expect(map.fronts).toEqual([{ type: 'cold', coords: [[-95.3, 43.6], [-96, 43.7]] }]);
  });

  it('reads a forecast day from the chart service, without pressures', () => {
    const map = readChart(1, fixtureJSON('wpc-fronts-day1.json'), fixtureJSON('wpc-centers-day1.json'));
    expect(map).toMatchObject({ step: 1, dateOnly: true, from: Date.UTC(2026, 11, 18, 12) });
    // Placed mid-period, after the 12Z analysis of the same date.
    expect(new Date(map.valid).toISOString()).toBe('2026-12-19T00:00:00.000Z');
    expect(new Set(map.fronts.map((f) => f.type))).toEqual(new Set(['cold', 'warm', 'stationary', 'occluded', 'trough']));
    expect(map.fronts.every((f) => f.coords.length >= 2)).toBe(true);
    expect(map.centers.length).toBe(15);
    expect(map.centers.every((c) => c.pressure === null)).toBe(true);
  });

  it('reads the chart date', () => {
    expect(chartDate('Cold Front Valid: Sat Dec 19 2026')).toBe(Date.UTC(2026, 11, 19, 12));
    expect(chartDate(undefined)).toBe(null);
  });

  it('asks the Worker for the analysis when there is one', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test/fronts/analysis': 'nws-codsus.json' });
    const { getSurfaceAnalysis } = await freshImport<Mod>('../fronts');
    const map = await getSurfaceAnalysis();
    expect(map.centers.length).toBeGreaterThan(30);
    expect(fetch.mock.calls.map(([u]) => String(u))).toEqual(['https://api.example.test/fronts/analysis']);
  });

  it('falls back to api.weather.gov when the Worker fails', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test');
    const fetch = stubFetch({ 'api.example.test': { status: 500 }, 'locations/SUS': 'nws-codsus-list.json', 'products/fbdbb363': 'nws-codsus.json' });
    const { getSurfaceAnalysis } = await freshImport<Mod>('../fronts');
    expect((await getSurfaceAnalysis()).fronts.length).toBeGreaterThan(10);
    expect(fetch.mock.calls.some(([u]) => String(u).startsWith('https://api.weather.gov/products/fbdbb363'))).toBe(true);
  });

  it('finds the newest 3-hourly analysis (ASUS02) and parses it', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    const fetch = stubFetch({ 'locations/SUS': 'nws-codsus-list.json', 'products/fbdbb363': 'nws-codsus.json' });
    const { getSurfaceAnalysis } = await freshImport<Mod>('../fronts');
    const map = await getSurfaceAnalysis();
    expect(map.step).toBe('now');
    expect(map.fronts.length).toBeGreaterThan(10);
    expect(fetch.mock.calls.map(([u]) => String(u))).toEqual([
      'https://api.weather.gov/products/types/COD/locations/SUS',
      'https://api.weather.gov/products/fbdbb363-e0bc-448f-80c0-a254eacdd2ce',
    ]);
  });

  it('still shows the forecast days when the analysis fails', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    stubFetch({ 'locations/SUS': { status: 503 }, '/2/query': 'wpc-fronts-day1.json', '/14/query': 'wpc-fronts-day1.json', '/26/query': 'wpc-fronts-day1.json', '/query': 'wpc-centers-day1.json' });
    const { getFrontSteps } = await freshImport<Mod>('../fronts');
    const steps = await getFrontSteps();
    expect(steps.map((s) => s.step)).toEqual([1, 2, 3]);
  });

  it('keeps the bulletin text it parses', () => {
    expect(fixture('nws-codsus.json')).toContain('CODED SURFACE FRONTAL POSITIONS');
  });
});
