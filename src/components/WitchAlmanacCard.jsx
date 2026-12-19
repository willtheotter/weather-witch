// The Witch's Almanac for today: moon phase and how much of it is lit
// (computed on the device), sunrise and sunset, both golden hours, and day
// length with its change since yesterday.
import { formatClock } from '../utils/format.js';
import { moonPhase } from '../utils/moon.js';
import { dayLengthLabel } from '../lib/daylight.js';
import { changeLabel, sunDay } from '../lib/sunTimes.js';
import './witchAlmanac.css';
import { t } from '../i18n/i18n.js';

export default function WitchAlmanacCard({ place, forecast }) {
  const date = forecast?.daily?.time?.[0];
  if (!place || !date) return null;
  const offset = (forecast.utc_offset_seconds ?? 0) * 1000;
  const local = (ms) => (ms === null ? null : new Date(ms + offset).toISOString().slice(0, 16));
  const clock = (ms) => formatClock(local(ms));
  const sun = sunDay(place.latitude, place.longitude, date);
  // Open-Meteo's times are the reference for sunrise and sunset; the card's own math fills in the rest.
  const sunrise = forecast.daily.sunrise?.[0] ?? local(sun.sunrise);
  const sunset = forecast.daily.sunset?.[0] ?? local(sun.sunset);
  const moon = moonPhase(new Date(Date.parse(`${date}T12:00:00Z`) - offset));

  return (
    <section className="witch-almanac" aria-labelledby="witch-almanac-title">
      <h2 id="witch-almanac-title">
        <span aria-hidden="true">☾</span> {t('The Witch’s Almanac')}
      </h2>
      <dl>
        <div>
          <dt>{t('Moon')}</dt>
          <dd>
            <span aria-hidden="true">{moon.glyph}</span> {t('{phase}, {n}% lit', { phase: t(moon.label), n: moon.illumination })}
          </dd>
        </div>
        <div>
          <dt>{t('Sunrise · sunset')}</dt>
          <dd>
            {formatClock(sunrise)} · {formatClock(sunset)}
          </dd>
        </div>
        {sun.golden && (
          <div>
            <dt>{t('Golden hour')}</dt>
            <dd>
              {t('{morning} and {evening}', { morning: `${clock(sun.golden.morning[0])}–${clock(sun.golden.morning[1])}`, evening: `${clock(sun.golden.evening[0])}–${clock(sun.golden.evening[1])}` })}
            </dd>
          </div>
        )}
        <div>
          <dt>{t('Day length')}</dt>
          <dd>
            {sun.minutes === null ? t('No sunrise or sunset today') : dayLengthLabel(sun.minutes)}
            {sun.changeSeconds !== null && <span className="witch-almanac-change">{changeLabel(sun.changeSeconds)}</span>}
          </dd>
        </div>
      </dl>
    </section>
  );
}
