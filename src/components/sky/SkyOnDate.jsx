import { useMemo, useState } from 'react';
import { lunarEclipsesSeen, solarEclipsesSeen, tonight, direction } from '../../lib/sky.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { KIND_GLYPH, clock, longDay } from './skyFormat.js';
import { zodiacNow } from '../../lib/zodiac.js';
import { ZodiacTable } from './StarSigns.jsx';
import MoonDot from '../icons/MoonDot.jsx';

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Local noon on a date at this place, so "that night" means the evening after. */
function noonAt(iso, offsetSeconds) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12) - offsetSeconds * 1000);
}

/** Past: the night sky on any date since 1900, and every eclipse seen here since 1950. */
export default function SkyOnDate({ place, forecast }) {
  const tz = forecast?.timezone;
  const offset = forecast?.utc_offset_seconds ?? 0;
  const [yourDates] = usePersistentState('your-dates', []);
  const fallback = `${new Date().getFullYear() - 25}${todayIso().slice(4)}`;
  const [date, setDate] = useState(yourDates[0]?.date ?? fallback);
  const [showAll, setShowAll] = useState(false);

  const sky = useMemo(() => (date ? tonight(place, noonAt(date, offset)) : null), [date, place, offset]);
  const signs = useMemo(() => (date ? zodiacNow(noonAt(date, offset)).filter((r) => r.name === 'Sun' || r.name === 'Moon') : null), [date, offset]);
  const eclipses = useMemo(() => {
    const from = new Date(Date.UTC(1950, 0, 1));
    const to = new Date();
    return [...lunarEclipsesSeen(place, from, to), ...solarEclipsesSeen(place, from, to)].sort((a, b) => b.date - a.date);
  }, [place]);
  const shown = showAll ? eclipses : eclipses.slice(0, 12);

  return (
    <div className="sky-history">
      <h2>The stars over {place.name} on any night</h2>
      <div className="date-row">
        <label>
          Date
          <input type="date" min="1900-01-01" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {yourDates.length > 0 && (
        <ul className="hazard-chips" aria-label="Your dates">
          {yourDates.slice(0, 6).map((d) => (
            <li key={d.id}>
              <button type="button" className="hazard-chip" aria-pressed={d.date === date} onClick={() => setDate(d.date)}>
                {d.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {sky && (
        <div className="sky-reading">
          <div className="sky-moon">
            <span className="sky-moon-glyph" aria-hidden="true">
              <MoonDot angle={sky.moon.angle} size={36} south={place.latitude < 0} />
            </span>
            <div>
              <strong>{longDay(noonAt(date, offset), tz)}</strong>
              <br />A {sky.moon.name.toLowerCase()}, {Math.round(sky.moon.lit * 100)}% lit.
            </div>
          </div>
          {sky.planets.length ? (
            <ul className="sky-planets">
              {sky.planets.map((p) => (
                <li key={p.name}>
                  <strong>{p.name}</strong> <span className="sky-mag">{p.brightness}</span>
                  <span className="aside">
                    {' '}
                    highest around {clock(p.best.time, tz)} in the {direction(p.best.azimuth)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="aside">No bright planets were well placed that night.</p>
          )}
          {sky.showers.length > 0 && <p className="aside">☄ Meteor shower active: {sky.showers.map((s) => s.name).join(', ')}.</p>}
          {signs && (
            <>
              <h4>Sun and Moon signs that day</h4>
              <ZodiacTable rows={signs} compact />
              <p className="aside">At midday. The Moon changes sign every two or three days, so on a sign-change day it depends on the hour.</p>
            </>
          )}
          <p className="aside">Times shown in {place.name}’s current time zone.</p>
        </div>
      )}

      <h3>Eclipses seen from {place.name} since 1950</h3>
      <ol className="sky-events">
        {shown.map((e) => (
          <li key={`${e.kind}-${e.date.toISOString()}`} className={`sky-event kind-${e.kind}`}>
            <span className="sky-event-glyph" aria-hidden="true">
              {KIND_GLYPH[e.kind]}
            </span>
            <span className="sky-event-date">{longDay(e.date, tz)}</span>
            <span className="sky-event-title">{e.title}</span>
          </li>
        ))}
      </ol>
      {eclipses.length > 12 && (
        <button type="button" className="link-button" onClick={() => setShowAll((s) => !s)}>
          {showAll ? 'Show the latest 12' : `Show all ${eclipses.length}`}
        </button>
      )}
      <p className="aside">
        Partial and total solar eclipses visible here, and lunar eclipses with the moon above the horizon. Computed with astronomy-engine.
      </p>
    </div>
  );
}
