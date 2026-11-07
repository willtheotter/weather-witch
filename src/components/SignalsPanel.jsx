const LEVEL_TEXT = { high: 'High', moderate: 'Elevated', low: 'Worth knowing' };

export default function SignalsPanel({ signals }) {
  if (!signals.length) return null;
  const active = signals.filter((s) => s.level !== 'none');
  const quiet = signals.filter((s) => s.level === 'none');

  return (
    <section className="signals" aria-label="Local signals">
      <h2>Local signals</h2>
      {active.length > 0 && (
        <ul className="signal-list">
          {active.map((s) => (
            <li key={s.id} className={`signal signal-${s.level}`}>
              <span className="signal-title">
                {s.title}
                <span className="signal-level">{LEVEL_TEXT[s.level]}</span>
              </span>
              <span className="signal-summary">{s.summary}</span>
            </li>
          ))}
        </ul>
      )}
      {quiet.length > 0 && (
        <p className="aside">
          Also checked: {quiet.map((s) => s.title.toLowerCase()).join(', ')}. Nothing notable in the next few days.
        </p>
      )}
    </section>
  );
}
