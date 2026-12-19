import { useState } from 'react';
import { alertRank, alertTone } from '../api/alerts.js';
import Icon from './icons/Icon.jsx';
import { language, t } from '../i18n/i18n.js';

const until = (s) => {
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? new Date(ms).toLocaleString(language() === 'en' ? [] : language(), { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
};

/** Warning, watch or advisory in words, so the color is never the only signal. */
const levelWord = (event = '') => (/Warning/.test(event) ? 'Warning' : /Watch/.test(event) ? 'Watch' : /Advisory/.test(event) ? 'Advisory' : 'Alert');

function AlertItem({ alert: a }) {
  const ends = until(a.ends ?? a.expires);
  return (
    <details className={`alert-item level-${levelWord(a.event).toLowerCase()}`} style={{ '--alert': alertTone(a.event) }}>
      <summary>
        <Icon name="alert" className="alert-icon" />
        <strong lang="en">{a.event}</strong>
        {ends && <span> {t('until {time}', { time: ends })}</span>}
      </summary>
      {/* NWS text stays as issued, in English, and is marked so screen readers read it as English. */}
      {a.headline && <p className="alert-headline" lang="en">{a.headline}</p>}
      {a.description && <p className="alert-text" lang="en">{a.description}</p>}
      {a.instruction && <p className="alert-text alert-instruction" lang="en">{a.instruction}</p>}
      {a.senderName && <p className="aside">{t('Issued by {office}.', { office: a.senderName })}</p>}
      {language() !== 'en' && <p className="aside">{t('Alert text is shown as the National Weather Service issued it, in English.')}</p>}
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
            {showAll ? t('Show only the most serious alert') : list.length > 2 ? t('+{n} more alerts', { n: list.length - 1 }) : t('+1 more alert')}
          </button>
        )}
      </>
    );
  } else if (region && !region.coverage.nwsAlerts) {
    content = <p className="alerts-none">{t('Official alerts are shown for US locations for now.')}</p>;
  } else if (alerts?.loading) {
    content = <p className="alerts-none">{t('Checking for weather alerts…')}</p>;
  } else if (alerts?.error) {
    content = <p className="alerts-none">{t('Weather alerts are unavailable right now.')}</p>;
  } else {
    content = (
      <p className="alerts-none">
        <Icon name="check" className="alert-icon" />
        {t('No active weather alerts for {place}.', { place: place?.name ?? t('this place') })}
      </p>
    );
  }

  return (
    <section className={`alerts-banner${list.length ? ' has-alerts' : ''}`} aria-label={t('Weather alerts')} aria-live="polite">
      {content}
    </section>
  );
}
