import { useMemo } from 'react';
import { tonight } from '../../lib/sky.js';
import { constellationsAhead, eveningMoment, moonIngresses, retrogradeEvents, sunIngresses } from '../../lib/zodiac.js';
import { clock, day, longDay } from './skyFormat.js';
import './sky.css';

/** Future: constellations rising into the evening sky, and coming changes in the zodiac. */
export default function ConstellationsAhead({ place, forecast }) {
  const tz = forecast?.timezone;
  const now = useMemo(() => new Date(), []);
  const evening = useMemo(() => eveningMoment(tonight(place, now), now), [place.latitude, place.longitude, now]);
  const ahead = useMemo(() => constellationsAhead(place, evening), [place.latitude, place.longitude, evening]);
  const sun = useMemo(() => sunIngresses(now, 3), [now]);
  const moon = useMemo(() => moonIngresses(now, 7), [now]);
  const retro = useMemo(() => retrogradeEvents(now, 180), [now]);

  return (
    <section className="constellations-ahead" aria-label="Constellations coming up">
      <h2>Constellations coming up</h2>
      <p className="aside">The sky shifts about two hours earlier each month, so new constellations climb into the evening while others sink into the sunset.</p>
      <div className="ahead-columns">
        {ahead.map((a) => (
          <div key={a.months}>
            <h3>
              {a.months === 1 ? 'In a month' : `In ${a.months} months`} <small>{longDay(a.date, tz)}, {clock(a.date, tz)}</small>
            </h3>
            {a.rising.length ? (
              <ul className="constellation-list">
                {a.rising.slice(0, 5).map((c) => (
                  <li key={c.name}>
                    <strong>{c.name}</strong> <span className="constellation-where">rising, {Math.round(c.altitude)}° up in the {c.direction}</span>
                    <span className="aside"> Look for {c.find}.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="aside">The same constellations as tonight, a little further west.</p>
            )}
          </div>
        ))}
      </div>

      <h3>Coming up in the zodiac</h3>
      <ol className="sky-events">
        {sun.map((s) => (
          <li key={s.date.toISOString()} className="sky-event">
            <span className="sky-event-glyph" aria-hidden="true">
              {s.sign.glyph}
            </span>
            <span className="sky-event-date">{day(s.date, tz)}</span>
            <span className="sky-event-title">The Sun enters {s.sign.name}</span>
          </li>
        ))}
        {retro.map((r) => (
          <li key={`${r.name}-${r.date.toISOString()}`} className="sky-event">
            <span className="sky-event-glyph" aria-hidden="true">
              ℞
            </span>
            <span className="sky-event-date">{day(r.date, tz)}</span>
            <span className="sky-event-title">
              {r.name} {r.kind === 'retrograde' ? 'turns retrograde' : 'turns direct again'} in {r.sign.name}
            </span>
          </li>
        ))}
      </ol>
      {moon.length > 0 && (
        <p className="aside">
          The Moon changes sign every two or three days. This week: {moon.map((m) => `${m.sign.glyph} ${m.sign.name} ${day(m.date, tz, { month: undefined, day: undefined })} ${clock(m.date, tz)}`).join(', ')}.
        </p>
      )}
    </section>
  );
}
