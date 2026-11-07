import { useMemo } from 'react';
import { findAnalogs } from '../../lib/analogs.js';
import { cToUser, kmhToUser, mmToUser, precipDigits, userPrecipToMm, userTempToC, userWindToKmh } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { addDays, compass, dayName, isoDate, longDate, round } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';

export default function AnalogsView({ place, units, weather }) {
  const u = UNIT_SYSTEMS[units];
  const forecast = weather.forecast.data;
  const result = useMemo(() => {
    if (!forecast || !weather.climate.data) return null;
    const d = forecast.daily;
    const target = {
      tmax: userTempToC(d.temperature_2m_max[0], units),
      tmin: userTempToC(d.temperature_2m_min[0], units),
      gust: userWindToKmh(d.wind_gusts_10m_max[0], units),
      dir: d.wind_direction_10m_dominant?.[0],
      precip: userPrecipToMm(d.precipitation_sum[0], units),
    };
    return findAnalogs(weather.climate.data, target, {
      monthDay: d.time[0].slice(5, 10),
      before: isoDate(addDays(new Date(), -7)),
    });
  }, [forecast, weather.climate.data, units]);

  if (weather.climate.error) return <ErrorNote error={weather.climate.error} what="the weather record" />;
  if (!forecast || weather.climate.loading) return <Loading>Looking for days like today…</Loading>;
  if (!result) return <p className="aside">There isn’t enough history here to find similar days.</p>;

  const t = (c) => `${round(cToUser(c, units))}°`;
  const p = (mm) => `${round(mmToUser(mm, units), precipDigits(units))} ${u.precip}`;
  const { summary } = result;
  const d = forecast.daily;

  return (
    <div className="analogs">
      <h2>Days like today in {place.name}</h2>
      <p className="aside">
        Today’s forecast: high {round(d.temperature_2m_max[0])}°, low {round(d.temperature_2m_min[0])}°, gusts to{' '}
        {round(d.wind_gusts_10m_max[0])} {u.wind}
        {d.wind_direction_10m_dominant?.[0] !== undefined && ` from the ${compass(d.wind_direction_10m_dominant[0])}`}.
        These are the closest matches within a month of this date since 1940.
      </p>
      <p className="history-lead">
        After the {summary.count} most similar days, the next day was warmer {summary.warmer} times and cooler{' '}
        {summary.cooler} times, and rain followed within three days {summary.rainy} times.
      </p>
      <ol className="analog-list">
        {result.analogs.map((a) => (
          <li key={a.date}>
            <div className="analog-day">
              <strong>{longDate(a.date)}</strong>
              <span className="aside">
                {t(a.day.tmax)} / {t(a.day.tmin)}
                {a.day.gust ? `, gusts ${round(kmhToUser(a.day.gust, units))} ${u.wind}` : ''}
                {a.day.dir !== null && a.day.dir !== undefined ? ` from the ${compass(a.day.dir)}` : ''}
              </span>
            </div>
            <ul className="analog-next">
              {a.next.map((n) => (
                <li key={n.date}>
                  <span>{dayName(n.date)}</span>
                  <span>
                    {t(n.tmax)} / {t(n.tmin)}
                  </span>
                  <span className={n.precip >= 1 ? 'analog-rain' : 'aside'}>{n.precip >= 1 ? p(n.precip) : 'dry'}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="aside">
        Analogs show what tended to happen next in similar setups. They’re a second opinion, not a forecast; the
        Forecast tab remains the best guide.
      </p>
    </div>
  );
}
