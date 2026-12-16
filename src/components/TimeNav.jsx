// The main navigation: three time cards (what was, what is, what will be) and
// a row for everything else.
export const TIME_TABS = [
  { id: 'past', label: 'Past', motto: 'What was', glyph: '☾' },
  { id: 'now', label: 'Present', motto: 'What is', glyph: '○' },
  { id: 'forecast', label: 'Future', motto: 'What will be', glyph: '☽' },
];

export const MORE_TABS = [
  { id: 'maps', label: 'Maps' },
  { id: 'hazards', label: 'Natural Disasters' },
  { id: 'earth', label: 'Environment' },
  { id: 'learn', label: 'Learn' },
];

export const ALL_TABS = [...TIME_TABS, ...MORE_TABS];

// Old links (?tab=fire) still land somewhere sensible.
const ALIASES = { fire: 'hazards', present: 'now', future: 'forecast', environment: 'earth', disasters: 'hazards' };
export const normalizeTab = (id) => {
  const t = ALIASES[id] ?? id;
  return ALL_TABS.some((x) => x.id === t) ? t : 'now';
};

export const timeOf = (tab) => (tab === 'past' ? 'past' : tab === 'now' ? 'present' : tab === 'forecast' ? 'future' : 'other');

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
