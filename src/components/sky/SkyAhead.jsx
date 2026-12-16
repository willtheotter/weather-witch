import { useMemo } from 'react';
import { skyAhead } from '../../lib/sky.js';
import { KIND_GLYPH, day, longDay } from './skyFormat.js';

function EventList({ events, tz, long = false }) {
  return (
    <ol className="sky-events">
      {events.map((e) => (
        <li key={`${e.kind}-${e.date.toISOString()}-${e.title}`} className={`sky-event kind-${e.kind}`}>
          <span className="sky-event-glyph" aria-hidden="true">
            {KIND_GLYPH[e.kind] ?? '✦'}
          </span>
          <span className="sky-event-date">{long ? longDay(e.date, tz) : day(e.date, tz)}</span>
          <span className="sky-event-title">{e.title}</span>
          <span className="sky-event-detail aside">{e.detail}</span>
        </li>
      ))}
    </ol>
  );
}

/** Future: what the sky has coming, from full moons to eclipses years away. */
export default function SkyAhead({ place, forecast }) {
  const tz = forecast?.timezone;
  const ahead = useMemo(() => skyAhead(place), [place.latitude, place.longitude]);
  return (
    <section className="sky-ahead" aria-label="The sky ahead">
      <h2>The stars ahead</h2>
      <p className="aside">Moon phases, meteor showers and planet events for the next three months, as seen from {place.name}.</p>
      <EventList events={ahead.soon} tz={tz} />
      <h3>Eclipses you can see from here</h3>
      {ahead.eclipses.length ? (
        <EventList events={ahead.eclipses} tz={tz} long />
      ) : (
        <p className="aside">No solar or lunar eclipses are visible from {place.name} in the next five years.</p>
      )}
    </section>
  );
}
