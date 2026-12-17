import { weatherWitchApi } from '../data/providers/backend';
import { useMemo } from 'react';
import { BACKEND } from '../config.js';
import { alertColor } from '../api/alerts.js';
import { useAsync } from '../hooks/useAsync.js';

function getAlertHistory(place) {
  if (!BACKEND) return Promise.resolve(null);
  return weatherWitchApi.get(
    `${BACKEND}/alerts/history`,
    { lat: place.latitude.toFixed(2), lon: place.longitude.toFixed(2), name: place.name },
    { ttl: 15 * 60 * 1000, retries: 1 }
  );
}

const monthLabel = (iso) => new Date(iso).toLocaleDateString([], { month: 'long', year: 'numeric' });
const dayLabel = (iso) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Every official alert recorded here over the past year: totals by kind, then a timeline. */
export default function AlertHistory({ place, region }) {
  const history = useAsync(() => getAlertHistory(place), [place.latitude, place.longitude]);
  const alerts = useMemo(() => history.data?.alerts ?? [], [history.data]);

  const byEvent = useMemo(() => {
    const counts = new Map();
    for (const a of alerts) counts.set(a.event, (counts.get(a.event) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [alerts]);

  const byMonth = useMemo(() => {
    const groups = new Map();
    for (const a of alerts) {
      const when = a.onset ?? a.firstSeen;
      const key = when.slice(0, 7);
      if (!groups.has(key)) groups.set(key, { label: monthLabel(when), items: [] });
      groups.get(key).items.push(a);
    }
    return [...groups.values()];
  }, [alerts]);

  if (region && !region.coverage.nwsAlerts) {
    return <p className="aside">Alert history uses National Weather Service alerts, so it covers US locations.</p>;
  }
  if (!BACKEND) return <p className="aside">Alert history needs the Weather Witch backend (see the README).</p>;
  const max = byEvent[0]?.[1] ?? 1;

  return (
    <div className="alert-history">
      <h2>Alerts in {place.name} this past year</h2>
      {history.loading && <p className="status">Opening the alert log…</p>}
      {history.error && <p className="aside">Alert history is unavailable right now.</p>}
      {history.data && (
        <p className="aside">
          {history.data.since
            ? `Weather Witch has recorded every official alert here since ${new Date(history.data.since).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}.`
            : 'Weather Witch started recording alerts here just now; check back to see the history build up.'}
        </p>
      )}
      {history.data && !alerts.length && <p className="history-lead">No official alerts recorded here yet.</p>}

      {byEvent.length > 0 && (
        <ul className="alert-counts">
          {byEvent.map(([event, n]) => (
            <li key={event}>
              <span className="alert-count-name">{event}</span>
              <span className="alert-count-bar" aria-hidden="true">
                <span style={{ width: `${(n / max) * 100}%`, background: alertColor(event) }} />
              </span>
              <span className="alert-count-n">{n}</span>
            </li>
          ))}
        </ul>
      )}

      {byMonth.map((m) => (
        <section key={m.label} className="alert-month">
          <h3>{m.label}</h3>
          <ul className="event-list">
            {m.items.map((a) => (
              <li key={a.id}>
                <span className="event-mag" style={{ '--dot': alertColor(a.event) }} aria-hidden="true">
                  ●
                </span>
                <span className="event-name">{a.event}</span>
                <span className="aside">
                  {dayLabel(a.onset ?? a.firstSeen)}
                  {a.headline ? `. ${a.headline}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
