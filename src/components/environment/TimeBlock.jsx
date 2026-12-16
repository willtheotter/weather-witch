const LABELS = {
  present: { motto: 'What is', glyph: '○' },
  future: { motto: 'What will be', glyph: '☽' },
  past: { motto: 'What was', glyph: '☾' },
};

/** A section of an Environment view, labeled and colored by time. */
export default function TimeBlock({ time, title, children }) {
  const t = LABELS[time];
  return (
    <section className={`time-block time-block-${time}`} aria-label={title}>
      <header className="time-block-head">
        <span className="time-block-motto">
          <span aria-hidden="true">{t.glyph}</span> {t.motto}
        </span>
        <h3>{title}</h3>
      </header>
      {children}
    </section>
  );
}
