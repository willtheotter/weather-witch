import { UNIT_SYSTEMS } from '../config.js';
import { monthDayLabel } from '../lib/reading.js';
import { precipDigits } from '../lib/units.js';
import { round } from '../utils/format.js';

export default function TodayInHistory({ weather, units }) {
  const { forecast, climate, context } = weather;
  const u = UNIT_SYSTEMS[units];
  const label = monthDayLabel(forecast.data.daily.time[0].slice(5, 10));

  let body;
  if (climate.loading) body = <p className="status">Checking every {label} since 1940…</p>;
  else if (climate.error || !context) body = <p className="aside">Historical comparison is unavailable for this place.</p>;
  else {
    const { percentile, firstYear, records } = context;
    const high = round(forecast.data.daily.temperature_2m_max[0]);
    const warmer = percentile >= 50;
    body = (
      <>
        <p className="history-lead">
          Today’s forecast high of {high}
          {u.temp} is {warmer ? 'warmer' : 'cooler'} than {round(warmer ? percentile : 100 - percentile)}% of days around{' '}
          {label} since {firstYear}.
        </p>
        <p>
          {records.hottest && (
            <>
              Hottest {label}: {round(records.hottest.value)}° in {records.hottest.year}.{' '}
            </>
          )}
          {records.coldest && (
            <>
              Coldest night: {round(records.coldest.value)}° in {records.coldest.year}.{' '}
            </>
          )}
          {records.wettest?.value > 0 && (
            <>
              Wettest: {round(records.wettest.value, precipDigits(units))} {u.precip} in {records.wettest.year}.
            </>
          )}
        </p>
        <p className="aside">Records come from a weather-model reanalysis grid, so they can read milder than station records.</p>
      </>
    );
  }

  return (
    <section className="history" aria-label="Today in history">
      <h2>Today in history</h2>
      {body}
    </section>
  );
}
