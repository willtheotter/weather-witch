// Checked against well-known dates, so a mistake shows up here.
import { describe, expect, it } from 'vitest';
import { constellationOf, constellationsUp, eclipticLongitude, moonIngresses, retrogradeEvents, signOf, sunIngresses, zodiacNow } from './zodiac.js';

const LA = { latitude: 34.05, longitude: -118.24 };
const utc = (s) => new Date(`${s}Z`);
const within = (date, from, to) => date >= utc(from) && date <= utc(to);

describe('signs and constellations', () => {
  it('puts the November 8, 2026 Sun in Scorpio, in front of Libra', () => {
    const sun = zodiacNow(utc('2026-11-08T20:00')).find((r) => r.name === 'Sun');
    expect(sun.sign.name).toBe('Scorpio');
    expect(sun.constellation).toBe('Libra');
  });

  it('puts the July 4, 2025 Sun in Cancer, in front of Gemini', () => {
    expect(signOf(eclipticLongitude('Sun', utc('2025-07-04T18:00'))).name).toBe('Cancer');
    expect(constellationOf('Sun', utc('2025-07-04T18:00'))).toBe('Gemini');
  });

  it('finds the Sun entering Sagittarius on November 21–22, 2026', () => {
    const [next] = sunIngresses(utc('2026-11-08T00:00'), 1);
    expect(next.sign.name).toBe('Sagittarius');
    expect(within(next.date, '2026-11-21T00:00', '2026-11-23T00:00')).toBe(true);
  });

  it('sees the Moon change sign two to four times a week', () => {
    const n = moonIngresses(utc('2026-11-08T00:00'), 7).length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(4);
  });
});

describe('retrogrades', () => {
  it('finds Mercury retrograde from about March 15 to April 7, 2025', () => {
    const events = retrogradeEvents(utc('2025-03-01T00:00'), 50, ['Mercury']);
    const turn = events.find((e) => e.kind === 'retrograde');
    const back = events.find((e) => e.kind === 'direct');
    expect(within(turn.date, '2025-03-13T00:00', '2025-03-17T00:00')).toBe(true);
    expect(within(back.date, '2025-04-05T00:00', '2025-04-09T00:00')).toBe(true);
  });
});

describe('constellations overhead', () => {
  it('shows Orion on a January evening in Los Angeles, but not in July', () => {
    const jan = constellationsUp(LA, utc('2026-01-15T05:00')).map((c) => c.name); // 9 PM PST
    const jul = constellationsUp(LA, utc('2026-07-15T04:00')).map((c) => c.name); // 9 PM PDT
    expect(jan).toContain('Orion');
    expect(jul).not.toContain('Orion');
    expect(jul).toContain('Lyra'); // Vega high in the east on summer evenings
  });
});
