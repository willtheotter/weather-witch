import { useState } from 'react';
import { alertColor, alertRank } from '../api/alerts.js';

const until = (s) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
};

/** Warning, watch or advisory in words, so the color is never the only signal. */
const levelWord = (event = '') => (/Warning/.test(event) ? 'Warning' : /Watch/.test(event) ? 'Watch' : /Advisory/.test(event) ? 'Advisory' : 'Alert');

function AlertItem({ alert: a }) {
  const ends = until(a.ends ?? a.expires);
  return (
    <details className={`alert-item level-${levelWord(a.event).toLowerCase()}`} style={{ '--alert': alertColor(a.event) }}>
      <summary>
        <span className="alert-icon" aria-hidden="true">
          ⚠
        </span>
        <strong>{a.event}</strong>
        {ends && <span> until {ends}</span>}
      </summary>
      {a.headline && <p className="alert-headline">{a.headline}</p>}
      {a.description && <p className="alert-text">{a.description}</p>}
      {a.instruction && <p className="alert-text alert-instruction">{a.instruction}</p>}
      {a.senderName && <p className="aside">Issued by {a.senderName}.</p>}
    </details>
  );
}

/**
 * Official alerts for this exact spot, pinned at the top of Now. It always
 * takes one line (checking, none, or the most serious alert), so nothing
 * below it moves when the alerts arrive; further alerts open on request.
 */
export default function AlertsBanner({ alerts, region, place }) {
  const [showAll, setShowAll] = useState(false);
  const list = [...(alerts?.data ?? [])].sort((a, b) => alertRank(b.event) - alertRank(a.event));

  let content;
  if (list.length) {
    const shown = showAll ? list : list.slice(0, 1);
    content = (
      <>
        {shown.map((a) => (
          <AlertItem key={a.id ?? a.headline} alert={a} />
        ))}
        {list.length > 1 && (
          <button type="button" className="link-button alert-more" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show only the most serious alert' : `+${list.length - 1} more alert${list.length > 2 ? 's' : ''}`}
          </button>
        )}
      </>
    );
  } else if (region && !region.coverage.nwsAlerts) {
    content = <p className="alerts-none">Official alerts are shown for US locations for now.</p>;
  } else if (alerts?.loading) {
    content = <p className="alerts-none">Checking for weather alerts…</p>;
  } else if (alerts?.error) {
    content = <p className="alerts-none">Weather alerts are unavailable right now.</p>;
  } else {
    content = (
      <p className="alerts-none">
        <span className="alert-icon" aria-hidden="true">
          ✓
        </span>
        No active weather alerts for {place?.name ?? 'this place'}.
      </p>
    );
  }

  return (
    <section className={`alerts-banner${list.length ? ' has-alerts' : ''}`} aria-label="Weather alerts" aria-live="polite">
      {content}
    </section>
  );
}
