import { alertColor, alertRank } from '../api/alerts.js';

const until = (s) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
};

/** Official alerts for this exact spot, most serious first, with the full text one tap away. */
export default function AlertsBanner({ alerts, region, place }) {
  const list = [...(alerts?.data ?? [])].sort((a, b) => alertRank(b.event) - alertRank(a.event));
  if (!list.length) {
    if (region && !region.coverage.nwsAlerts) {
      return <p className="aside alerts-none">Official alerts are shown for US locations for now.</p>;
    }
    if (alerts?.loading) return null;
    if (alerts?.error) return <p className="aside alerts-none">Weather alerts are unavailable right now.</p>;
    return <p className="aside alerts-none">No active weather alerts for {place?.name ?? 'this place'}.</p>;
  }
  return (
    <section className="alerts-banner" aria-label="Active alerts">
      {list.map((a) => {
        const ends = until(a.ends ?? a.expires);
        return (
          <details key={a.id ?? a.headline} className="alert-item" style={{ '--alert': alertColor(a.event) }}>
            <summary>
              <strong>{a.event}</strong>
              {ends && <span> until {ends}</span>}
            </summary>
            {a.headline && <p className="alert-headline">{a.headline}</p>}
            {a.description && <p className="alert-text">{a.description}</p>}
            {a.instruction && <p className="alert-text alert-instruction">{a.instruction}</p>}
            {a.senderName && <p className="aside">Issued by {a.senderName}.</p>}
          </details>
        );
      })}
    </section>
  );
}
