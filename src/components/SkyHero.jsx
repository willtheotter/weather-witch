import { UNIT_SYSTEMS } from '../config.js';
import { compass, formatClock, round } from '../utils/format.js';

/** The opening line on the Now tab: what the sky is doing, in words first. */
export default function SkyHero({ forecast, scene, units, previewing, onEndPreview }) {
  const u = UNIT_SYSTEMS[units];
  if (!forecast.data) {
    // Same shape as the loaded hero (invisible stand-in lines), so the
    // heading doesn't move when the numbers arrive.
    return (
      <section className="sky-hero" aria-live="polite">
        <h2 className="sky-phrase">{forecast.error ? 'The sky is hidden right now' : 'Reading the sky…'}</h2>
        <p className="sky-temps reserved" aria-hidden="true">
          <span className="sky-now">00{u.temp}</span>
          <span>Feels like 00°. High 00°, low 00°.</span>
        </p>
        <p className="sky-details reserved" aria-hidden="true">
          Wind 0 {u.wind}.
        </p>
      </section>
    );
  }
  const { current: c, daily: d } = forecast.data;
  const nextSunrise = c.time < d.sunrise[0] ? d.sunrise[0] : d.sunrise[1] ?? d.sunrise[0];
  const sunEvent = scene?.isNight ? `Sunrise ${formatClock(nextSunrise)}` : `Sunset ${formatClock(d.sunset[0])}`;

  return (
    <section className="sky-hero" aria-label="Current conditions">
      <h2 className="sky-phrase">{scene?.phrase ?? 'Current conditions'}</h2>
      <p className="sky-temps">
        <span className="sky-now">
          {round(c.temperature_2m)}
          {u.temp}
        </span>
        <span>
          Feels like {round(c.apparent_temperature)}°. High {round(d.temperature_2m_max[0])}°, low {round(d.temperature_2m_min[0])}°.
        </span>
      </p>
      <p className="sky-details">
        Wind {compass(c.wind_direction_10m)} {round(c.wind_speed_10m)} {u.wind}. {sunEvent}.
      </p>
      {previewing && (
        <p className="sky-preview">
          Previewing a sky that isn’t the live weather.{' '}
          <button type="button" className="link-button" onClick={onEndPreview}>
            Show the live sky
          </button>
        </p>
      )}
    </section>
  );
}
