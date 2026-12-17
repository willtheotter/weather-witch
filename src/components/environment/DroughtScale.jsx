import { DROUGHT_LEVELS } from '../../api/drought.js';

const SHORT = ['None', 'D0 dry', 'D1', 'D2', 'D3', 'D4'];

/**
 * This week's US Drought Monitor level as six labelled steps, none to D4,
 * with the current one marked. Shares the AQI scale's look; the words carry
 * the meaning and the colors repeat it.
 */
export default function DroughtScale({ level }) {
  if (level === null || level === undefined) return null;
  const step = level < 0 ? 0 : level + 1;
  const label = level < 0 ? 'no drought' : DROUGHT_LEVELS[level].label.toLowerCase();
  return (
    <figure className="aqi-scale" role="img" aria-label={`Drought this week: ${label}, on a scale from none to exceptional (D4)`}>
      <div className="aqi-scale-bar" aria-hidden="true">
        <span style={{ background: 'var(--line)' }} />
        {DROUGHT_LEVELS.map((l) => (
          <span key={l.dm} style={{ background: l.color }} />
        ))}
        <i className="aqi-scale-marker" style={{ left: `${((step + 0.5) / 6) * 100}%` }} />
      </div>
      <ol className="aqi-scale-labels" aria-hidden="true">
        {SHORT.map((s, i) => (
          <li key={s} className={i === step ? 'current' : undefined}>
            {s}
          </li>
        ))}
      </ol>
    </figure>
  );
}
