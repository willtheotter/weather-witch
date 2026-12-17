import { AQI_BANDS, aqiBand } from '../../lib/environment.js';
import { round } from '../../utils/format.js';

const SHORT = ['Good', 'Moderate', 'Sensitive', 'Unhealthy', 'Very unhealthy', 'Hazardous'];
const LOWS = [0, 50, 100, 150, 200, 300];
const HIGHS = [50, 100, 150, 200, 300, 500];

/** Where an AQI value sits across six equal-width bands, as a percentage. */
export function aqiPosition(aqi) {
  const i = Math.max(0, AQI_BANDS.findIndex((b) => aqi <= b.max));
  const within = Math.min(1, Math.max(0, (aqi - LOWS[i]) / (HIGHS[i] - LOWS[i])));
  return ((i + within) / AQI_BANDS.length) * 100;
}

/**
 * The US Air Quality Index as six labelled bands with a marker. The words
 * carry the meaning; the colors only repeat it.
 */
export default function AqiScale({ aqi }) {
  if (!Number.isFinite(aqi)) return null;
  const band = aqiBand(aqi);
  return (
    <figure className="aqi-scale" role="img" aria-label={`Air quality index ${round(aqi)}, ${band.label.toLowerCase()}, on a scale from good to hazardous`}>
      <div className="aqi-scale-bar" aria-hidden="true">
        {AQI_BANDS.map((b) => (
          <span key={b.label} style={{ background: b.color }} />
        ))}
        <i className="aqi-scale-marker" style={{ left: `${aqiPosition(aqi)}%` }} />
      </div>
      <ol className="aqi-scale-labels" aria-hidden="true">
        {SHORT.map((label, i) => (
          <li key={label} className={AQI_BANDS[i] === band ? 'current' : undefined}>
            {label}
          </li>
        ))}
      </ol>
    </figure>
  );
}
