import { useMemo } from 'react';
import { tonight } from '../../lib/sky.js';
import { constellationsUp, eveningMoment, zodiacNow } from '../../lib/zodiac.js';
import { clock } from './skyFormat.js';
import './sky.css';
import { usePersistentState } from '../../hooks/usePersistentState.js';

/** One line per body: its sign, and the real constellation behind it. */
export function ZodiacTable({ rows, compact = false }) {
  return (
    <table className="zodiac-table">
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">Body</span>
          </th>
          <th scope="col">Astrological sign</th>
          <th scope="col">Actually in front of</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className={r.sign.name === r.constellation ? 'is-match' : undefined}>
            <th scope="row">
              {r.name}
              {r.retrograde && <span className="zodiac-retro" title="Appears to move backward against the stars"> ℞ retrograde</span>}
            </th>
            <td>
              <span className="zodiac-glyph" aria-hidden="true">
                {r.sign.glyph}
              </span>{' '}
              {r.sign.name}
              {!compact && <small> {r.degree}°, {r.sign.element}</small>}
            </td>
            <td>{r.constellation}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Present: where the Sun, Moon and planets sit in the zodiac, and tonight's constellations. */
export default function StarSigns({ place, forecast }) {
  const tz = forecast?.timezone;
  const now = useMemo(() => new Date(), []);
  const rows = useMemo(() => zodiacNow(now), [now]);
  const evening = useMemo(() => eveningMoment(tonight(place, now), now), [place.latitude, place.longitude, now]);
  const up = useMemo(() => constellationsUp(place, evening), [place.latitude, place.longitude, evening]);
  const sun = rows[0];
  const moon = rows[1];
  const retro = rows.filter((r) => r.retrograde);
  // Long, so it starts folded; remembers if you open it.
  const [open, setOpen] = usePersistentState('fold.star-signs', false);

  return (
    <section className="star-signs" aria-label="Star signs and constellations">
      <h2>Star signs and constellations</h2>
      <p className="history-lead">
        The Sun is in {sun.sign.glyph} {sun.sign.name} and the Moon in {moon.sign.glyph} {moon.sign.name}.
        {retro.length > 0 && ` ${retro.map((r) => r.name).join(' and ')} ${retro.length === 1 ? 'is' : 'are'} retrograde.`}
      </p>
      <details className="fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>{open ? 'Hide' : 'Show'} the zodiac table and tonight’s constellations</summary>
      <ZodiacTable rows={rows} />
      <p className="aside">
        Astrology’s signs were fixed about 2,000 years ago. Since then Earth’s slow wobble has shifted the sky about 24°, so the Sun usually
        sits in front of the constellation before its sign. Retrograde planets aren’t really reversing; Earth is overtaking them, or they’re
        overtaking Earth. Signs are tradition, not forecast.
      </p>

      <h3>Constellations tonight</h3>
      <p className="aside">Well placed around {clock(evening, tz)}, highest first.</p>
      <ul className="constellation-list">
        {up.slice(0, 8).map((c) => (
          <li key={c.name}>
            <strong>{c.name}</strong> <span className="constellation-where">{Math.round(c.altitude)}° up in the {c.direction}</span>
            <span className="aside">
              {' '}
              Look for {c.find}. {c.lore}
            </span>
          </li>
        ))}
      </ul>
      </details>
    </section>
  );
}
