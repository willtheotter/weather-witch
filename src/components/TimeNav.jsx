// The main navigation: three time cards (what was, what is, what will be) and
// a row for everything else.
import { MORE_TABS, TIME_TABS, timeOf } from '../lib/tabs.js';

export { ALL_TABS, MORE_TABS, TIME_TABS, normalizeTab, timeOf } from '../lib/tabs.js';

export default function TimeNav({ tab, onTab }) {
  return (
    <nav className="time-nav" aria-label="Sections">
      <ul className="time-cards">
        {TIME_TABS.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className={`time-card time-card-${timeOf(t.id)}`}
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => onTab(t.id)}
            >
              <span className="time-glyph" aria-hidden="true">
                {t.glyph}
              </span>
              <span className="time-label">{t.label}</span>
              <span className="time-motto">{t.motto}</span>
            </button>
          </li>
        ))}
      </ul>
      <ul className="tabs more-tabs">
        {MORE_TABS.map((t) => (
          <li key={t.id}>
            <button type="button" className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
              {t.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
