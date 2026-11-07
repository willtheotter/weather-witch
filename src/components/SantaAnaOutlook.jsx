import { getEnsembleWind } from '../api/ensemble.js';
import { useAsync } from '../hooks/useAsync.js';
import { santaAnaOdds } from '../lib/ensemble.js';
import { inRegion } from '../lib/signals.js';
import { dayName, shortDate } from '../utils/format.js';

export default function SantaAnaOutlook({ place }) {
  const applies = inRegion(place, 'socal');
  const wind = useAsync(
    () => (applies ? getEnsembleWind(place).then(santaAnaOdds) : Promise.resolve(null)),
    [applies, place.latitude, place.longitude]
  );
  if (!applies) return null;

  const days = wind.data ?? [];
  const peak = days.reduce((best, d) => (!best || d.probability > best.probability ? d : best), null);
  return (
    <section className="santa-ana" aria-label="Santa Ana outlook">
      <h2>Santa Ana outlook, next 10 days</h2>
      {wind.loading && <p className="status">Checking every ensemble run for offshore winds…</p>}
      {wind.error && <p className="aside">The Santa Ana outlook is unavailable right now.</p>}
      {peak && (
        <>
          <p className="history-lead">
            {peak.probability < 0.1
              ? 'No Santa Ana pattern stands out in the next 10 days.'
              : `Best chance: ${dayName(peak.date, { long: true })}, ${Math.round(peak.probability * 100)}% of runs show dry offshore winds.`}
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
            Share of {days[0]?.members} ensemble runs with at least 3 hours of offshore wind gusting 25+ mph and humidity
            at or below 30%. Days 4 to 10 give early warning; the Local signals on the Now tab cover the next three days
            in detail.
          </p>
        </>
      )}
    </section>
  );
}
