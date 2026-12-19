import { UNIT_SYSTEMS } from '../config.js';
import { compass, formatClock, round } from '../utils/format.js';
import { t } from '../i18n/i18n.js';

/**
 * Air quality as a chip: a color dot plus the category in words (the color is
 * never the only signal), and where the number comes from. Opens the Air view.
 */
function AqiChip({ air, onOpen }) {
  const a = air?.data;
  if (!a) {
    // Hold the line while loading so the hero doesn't grow; say nothing if there's no reading at all.
    return air?.loading ? <p className="aqi-chip-slot" aria-hidden="true" /> : null;
  }
  const source = a.source === 'airnow' ? (a.station ? `AirNow monitor, ${a.station}` : 'AirNow monitor') : 'modeled (Open-Meteo)';
  return (
    <p className="aqi-chip-slot">
      <button type="button" className="aqi-chip" style={{ '--aqi': a.band.color }} onClick={onOpen}>
        <span className="aqi-dot" aria-hidden="true" />
        <span>
          Air: <strong>{a.band.label}</strong> · AQI {a.aqi}
        </span>
        <small>{source}</small>
      </button>
    </p>
  );
}

/** The opening line on the Now tab: what the sky is doing, in words first. */
export default function SkyHero({ forecast, scene, units, previewing, onEndPreview, air, onOpenAir }) {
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
        <p className="aqi-chip-slot" aria-hidden="true" />
      </section>
    );
  }
  const { current: c, daily: d } = forecast.data;
  const nextSunrise = c.time < d.sunrise[0] ? d.sunrise[0] : d.sunrise[1] ?? d.sunrise[0];
  const sunEvent = scene?.isNight ? t('Sunrise {time}', { time: formatClock(nextSunrise) }) : t('Sunset {time}', { time: formatClock(d.sunset[0]) });

  return (
    <section className="sky-hero" aria-label={t('Current conditions')}>
      <h2 className="sky-phrase">{scene?.phrase ?? t('Current conditions')}</h2>
      <p className="sky-temps">
        <span className="sky-now">
          {round(c.temperature_2m)}
          {u.temp}
        </span>
        <span>
          {t('Feels like {feels}°. High {high}°, low {low}°.', { feels: round(c.apparent_temperature), high: round(d.temperature_2m_max[0]), low: round(d.temperature_2m_min[0]) })}
        </span>
      </p>
      <p className="sky-details">
        {t('Wind {dir} {n} {unit}.', { dir: compass(c.wind_direction_10m), n: round(c.wind_speed_10m), unit: u.wind })} {sunEvent}.
      </p>
      <AqiChip air={air} onOpen={onOpenAir} />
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
