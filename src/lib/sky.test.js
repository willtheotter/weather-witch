// Checked against well-documented events, so a wrong use of astronomy-engine
// shows up here rather than in the app.
import { describe, expect, it } from 'vitest';
import { conjunctionsAhead, direction, lunarEclipsesSeen, moonAt, moonPhasesAhead, planetEventsAhead, solarEclipsesSeen, tonight } from './sky.js';
import { nextPeaks, showersOn } from '../data/meteorShowers.js';

const LA = { latitude: 34.05, longitude: -118.24 };
const DALLAS = { latitude: 32.78, longitude: -96.8 };
const utc = (s) => new Date(`${s}Z`);
const sameDay = (date, iso) => date.toISOString().slice(0, 10) === iso;

describe('moon', () => {
  it('finds the January 2025 full moon (Jan 13, 22:27 UTC)', () => {
    const full = moonPhasesAhead(utc('2025-01-10T00:00'), 10).find((e) => e.kind === 'full-moon');
    expect(Math.abs(full.date - utc('2025-01-13T22:27'))).toBeLessThan(15 * 60 * 1000);
    expect(full.title).toMatch(/Wolf/);
  });

  it('names the phase', () => {
    const m = moonAt(utc('2025-01-13T22:27'));
    expect(m.name).toBe('Full moon');
    expect(m.lit).toBeGreaterThan(0.99);
  });
});

describe('eclipses', () => {
  it('sees the March 14, 2025 total lunar eclipse from Los Angeles', () => {
    const [e] = lunarEclipsesSeen(LA, utc('2025-03-01T00:00'), utc('2025-03-31T00:00'));
    expect(e.eclipse).toBe('total');
    expect(sameDay(e.date, '2025-03-14')).toBe(true);
  });

  it('sees the April 8, 2024 eclipse as total in Dallas and partial in Los Angeles', () => {
    const [dallas] = solarEclipsesSeen(DALLAS, utc('2024-04-01T00:00'), utc('2024-04-30T00:00'));
    const [la] = solarEclipsesSeen(LA, utc('2024-04-01T00:00'), utc('2024-04-30T00:00'));
    expect(dallas.eclipse).toBe('total');
    expect(sameDay(dallas.date, '2024-04-08')).toBe(true);
    expect(la.eclipse).toBe('partial');
  });
});

describe('planets', () => {
  it('finds Mars at opposition on January 16, 2025', () => {
    const mars = planetEventsAhead(utc('2024-12-15T00:00'), 60).find((e) => e.title.startsWith('Mars at opposition'));
    expect(Math.abs(mars.date - utc('2025-01-16T03:00'))).toBeLessThan(36 * 3600 * 1000);
  });

  it('finds the close Venus–Jupiter pairing of early March 2023', () => {
    const pair = conjunctionsAhead(utc('2023-02-20T00:00'), 20).find((e) => e.title.startsWith('Venus and Jupiter'));
    expect(pair).toBeTruthy();
    expect(pair.date >= utc('2023-02-28T00:00') && pair.date <= utc('2023-03-04T00:00')).toBe(true);
  });

  it('shows the January 2025 evening planets over Los Angeles', () => {
    const sky = tonight(LA, utc('2025-01-20T20:00'));
    const names = sky.planets.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Venus', 'Mars', 'Jupiter']));
    expect(sky.dusk < sky.dawn).toBe(true);
    expect(sky.planets[0].name).toBe('Venus');
  });

  it('turns azimuths into directions', () => {
    expect(direction(0)).toBe('north');
    expect(direction(90)).toBe('east');
    expect(direction(359)).toBe('north');
  });
});

describe('meteor showers', () => {
  it('knows what’s active and what peaks next', () => {
    expect(showersOn(utc('2026-08-12T00:00')).map((s) => s.id)).toContain('perseids');
    const next = nextPeaks(utc('2026-11-08T00:00'), 60).map((s) => s.id);
    expect(next.slice(0, 3)).toEqual(['taurids', 'leonids', 'geminids']);
  });
});
