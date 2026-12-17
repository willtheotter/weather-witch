import { useMemo } from 'react';
import { tonight, direction } from '../../lib/sky.js';
import { clock, localHour } from './skyFormat.js';
import MoonDot from '../icons/MoonDot.jsx';

/** How clear tonight looks from the forecast, for the dark hours. */
function cloudsTonight(sky, forecast) {
  const h = forecast?.hourly;
  if (!h || !sky.dusk || !sky.dawn) return null;
  const offset = forecast.utc_offset_seconds ?? 0;
  const from = localHour(sky.dusk, offset);
  const to = localHour(sky.dawn, offset);
  const hours = h.time.map((t, i) => ({ t, code: h.weather_code?.[i], low: h.cloud_cover_low?.[i] ?? 0 })).filter((x) => x.t >= from && x.t <= to);
  if (!hours.length) return null;
  const clear = hours.filter((x) => x.code <= 1 && x.low < 30).length / hours.length;
  if (clear >= 0.75) return { text: 'Skies look clear for most of the night.', good: true };
  if (clear >= 0.35) return { text: 'Clouds come and go tonight; look for clear breaks.', good: true };
  return { text: 'Clouds look likely to hide the sky for much of tonight.', good: false };
}

function readingFor(sky, clouds) {
  const { moon, planets } = sky;
  const lead = planets[0];
  let headline;
  if (moon.lit >= 0.85 && moon.upInDark) headline = `A ${moon.name.toLowerCase()} rules tonight, bright enough to wash out faint stars.`;
  else if (lead) headline = `${lead.name} leads tonight’s sky${planets.length > 1 ? `, with ${planets.slice(1).map((p) => p.name).join(' and ')} close behind` : ''}.`;
  else if (moon.lit < 0.15) headline = 'A dark, moonless night: the best kind for stars.';
  else headline = `A ${moon.name.toLowerCase()} and a quiet sky tonight.`;
  return clouds && !clouds.good ? `${headline} ${clouds.text}` : headline;
}

/** Present: tonight's moon, planets, meteors and darkness, as a "star reading". */
export default function SkyReading({ place, forecast }) {
  const tz = forecast?.timezone;
  const sky = useMemo(() => tonight(place), [place]);
  const clouds = cloudsTonight(sky, forecast);

  return (
    <section className="sky-reading" aria-label="Tonight’s sky">
      <h2>The stars’ reading for tonight</h2>
      <p className="history-lead">{readingFor(sky, clouds)}</p>

      <div className="sky-moon">
        <span className="sky-moon-glyph" aria-hidden="true">
          <MoonDot angle={sky.moon.angle} size={36} south={place.latitude < 0} />
        </span>
        <div>
          <strong>{sky.moon.name}</strong>, {Math.round(sky.moon.lit * 100)}% lit.
          <br />
          <span className="aside">
            Rises {clock(sky.moon.rise, tz)}, sets {clock(sky.moon.set, tz)}.
            {sky.darkStart && sky.darkEnd ? ` Fully dark from ${clock(sky.darkStart, tz)} to ${clock(sky.darkEnd, tz)}.` : ''}
          </span>
        </div>
      </div>

      {sky.polar ? (
        <p className="aside">The sun doesn’t set far enough below the horizon here tonight for a dark sky.</p>
      ) : sky.planets.length ? (
        <ul className="sky-planets">
          {sky.planets.map((p) => (
            <li key={p.name}>
              <strong>{p.name}</strong> <span className="sky-mag">{p.brightness}</span>
              <span className="aside">
                {' '}
                Best around {clock(p.best.time, tz)}, {Math.round(p.best.altitude)}° up in the {direction(p.best.azimuth)}. Visible{' '}
                {clock(p.first, tz)} to {clock(p.last, tz)}; {p.note}.
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="aside">None of the bright planets climb high enough to see well tonight.</p>
      )}

      {sky.showers.length > 0 && (
        <p>
          <span aria-hidden="true">☄</span> Meteor shower{sky.showers.length > 1 ? 's' : ''} active:{' '}
          {sky.showers.map((s) => s.name).join(', ')}.{' '}
          {sky.moon.lit > 0.6 && sky.moon.upInDark ? 'The bright moon will hide the fainter ones.' : 'Look up after midnight, away from city lights.'}
        </p>
      )}
      {clouds?.good && <p className="aside">{clouds.text}</p>}
      <p className="aside">Positions computed for {place.name}. The best stargazing windows this week are on the Future page.</p>
    </section>
  );
}
