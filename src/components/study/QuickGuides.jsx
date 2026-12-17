import { QUICK_GUIDES } from '../../data/quickGuides.js';

// Simple line drawings, one per guide (24×24, drawn in currentColor).
const ICONS = {
  rain: (
    <>
      <path d="M7 15a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 7.5a3.75 3.75 0 0 1 .25 7.5H7Z" />
      <path d="M8 18.5 7 21M12 18.5 11 21M16 18.5 15 21" />
    </>
  ),
  thermometer: (
    <>
      <path d="M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0Z" />
      <path d="M12 9v7" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2.5 20h19L12 3Z" />
      <path d="M12 10v4.5M12 17.2v.3" />
    </>
  ),
  air: <path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  models: (
    <>
      <path d="M3 17c3-1 5-7 9-7" />
      <path d="M12 10c3 0 5 3 9 2M12 10c3 0 5 5 9 7M12 10c3 0 6-1 9-4" />
    </>
  ),
  drop: <path d="M12 3.5s-6 6.6-6 10.5a6 6 0 0 0 12 0c0-3.9-6-10.5-6-10.5Z" />,
  quake: <path d="M2 12h4l2-5 3 10 3-13 3 11 2-3h3" />,
  drought: (
    <>
      <circle cx="17" cy="6" r="2.5" />
      <path d="M3 20h18M5 20l2-4 3 2 2-5 3 3 2-2 2 6" />
    </>
  ),
};

export function GuideIcon({ name }) {
  return (
    <svg className="guide-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

/** Quick guides: one idea per card, scannable in seconds. */
export default function QuickGuides({ onNavigate, onOpenLesson }) {
  return (
    <div className="guides">
      <h2>Quick guides</h2>
      <p className="history-lead">The ideas behind what Weather Witch shows, a minute or less each.</p>
      <ul className="guide-grid">
        {QUICK_GUIDES.map((g) => (
          <li key={g.id}>
            <article className="guide" aria-labelledby={`guide-${g.id}`}>
              <GuideIcon name={g.icon} />
              <h3 id={`guide-${g.id}`}>{g.title}</h3>
              <ul className="guide-points">
                {g.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <button
                type="button"
                className="link-button guide-see"
                onClick={() => (g.see.lesson ? onOpenLesson(g.see.lesson) : onNavigate(g.see.tab))}
              >
                {g.see.label}
              </button>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
