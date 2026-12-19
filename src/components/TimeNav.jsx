// The main navigation. Past / Now / Future stay pinned to the top of the
// screen on every page; the other pages sit in a second row below them.
import { MORE_TABS, TIME_TABS, timeOf } from '../lib/tabs.js';
import { t } from '../i18n/i18n.js';

export { ALL_TABS, MORE_TABS, TIME_TABS, normalizeTab, timeOf } from '../lib/tabs.js';

/** Past / Now / Future: a compact bar that stays on screen while scrolling. */
export function TimeBar({ tab, onTab }) {
  return (
    <nav className="time-bar" aria-label={t('Past, now and future')}>
      <ul className="time-cards">
        {TIME_TABS.map((tb) => (
          <li key={tb.id}>
            <button
              type="button"
              className={`time-card time-card-${timeOf(tb.id)}`}
              aria-current={tab === tb.id ? 'page' : undefined}
              onClick={() => onTab(tb.id)}
            >
              <span className="time-glyph" aria-hidden="true">
                {tb.glyph}
              </span>
              <span className="time-label">{t(tb.label)}</span>
              <span className="time-motto" aria-hidden="true">
                {t(tb.motto)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Maps, Disasters, Environment, Learn. */
export default function TimeNav({ tab, onTab }) {
  return (
    <nav className="more-nav" aria-label={t('More pages')}>
      <ul className="tabs more-tabs">
        {MORE_TABS.map((tb) => (
          <li key={tb.id}>
            <button type="button" className="tab" aria-current={tab === tb.id ? 'page' : undefined} onClick={() => onTab(tb.id)}>
              {t(tb.label)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
