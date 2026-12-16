import { getEnsembleWind } from '../api/ensemble.js';
import { useAsync } from '../hooks/useAsync.js';
import { windEventOdds, windEventsFor } from '../lib/windEvents.js';
import { dayName, shortDate } from '../utils/format.js';

function EventOutlook({ event, wind }) {
  const days = wind.data ? windEventOdds(wind.data, event) : [];
  const peak = days.reduce((best, d) => (!best || d.probability > best.probability ? d : best), null);
  const plain = event.name.replace(/^The /, '');
  return (
    <section className="santa-ana" aria-label={`${event.name} outlook`}>
      <h2>{event.name}, next 10 days</h2>
      {wind.loading && <p className="status">Checking every ensemble run for {plain.toLowerCase()}…</p>}
      {wind.error && <p className="aside">The {plain.toLowerCase()} outlook is unavailable right now.</p>}
      {peak && (
        <>
          <p className="history-lead">
            {peak.probability < 0.1
              ? `No ${plain.toLowerCase()} pattern stands out in the next 10 days.`
              : `Best chance: ${dayName(peak.date, { long: true })}, ${Math.round(peak.probability * 100)}% of runs show it.`}
          </p>
          <ol className="odds">
            {days.map((d, i) => (
              <li key={d.date} className={i >= 3 ? 'odds-extended' : undefined}>
                <span className="odds-day">
                  {dayName(d.date)} <small>{shortDate(d.date)}</small>
                </span>
                <span className="odds-bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(d.probability * 100, 1)}%` }} />
                </span>
                <span className="odds-value">{Math.round(d.probability * 100)}%</span>
              </li>
            ))}
          </ol>
          <p className="aside">
            {event.what} Share of {days[0]?.members} ensemble runs with at least 3 hours of these winds gusting {event.gustMph}+ mph
            {event.rhMax !== null ? ` with humidity at or below ${event.rhMax}%` : ''}. Days 4 to 10 give early warning.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * Local wind outlook: whichever named winds blow here (Santa Ana, Diablo,
 * Chinook, mistral…). Shows nothing where none apply. The file keeps its old
 * name so existing imports keep working.
 */
export default function SantaAnaOutlook({ place }) {
  const events = windEventsFor(place);
  const wind = useAsync(
    () => (events.length ? getEnsembleWind(place) : Promise.resolve(null)),
    [events.map((e) => e.id).join(','), place.latitude, place.longitude]
  );
  if (!events.length) return null;
  return events.map((event) => <EventOutlook key={event.id} event={event} wind={wind} />);
}
