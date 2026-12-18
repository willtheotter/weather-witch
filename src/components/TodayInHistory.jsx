import { useMemo } from 'react';
import { UNIT_SYSTEMS } from '../config.js';
import { dateHistory, dateNormal } from '../lib/climate.js';
import { monthDayLabel } from '../lib/reading.js';
import { precipDigits } from '../lib/units.js';
import { describeSource } from '../data/providers/records';
import { round } from '../utils/format.js';
import Chart from './charts/Chart.jsx';

/**
 * Today's forecast high against this date in every year on record: one dot
 * per year, the 1991–2020 normal and today's high as lines, the record years
 * marked. The words above it say the same thing for anyone not looking.
 */
export default function TodayInHistory({ weather, units, colors = {} }) {
  const { forecast, climate, context, climateInUnits: record } = weather;
  const u = UNIT_SYSTEMS[units];
  const monthDay = forecast.data.daily.time[0].slice(5, 10);
  const label = monthDayLabel(monthDay);
  const high = forecast.data.daily.temperature_2m_max[0];

  const years = useMemo(() => (record ? dateHistory(record, monthDay).filter((r) => r.high !== null) : []), [record, monthDay]);
  const normal = useMemo(() => (record ? dateNormal(record, monthDay) : null), [record, monthDay]);

  let body;
  if (climate.loading) body = <p className="status">Checking every {label} since 1940…</p>;
  else if (climate.error || !context) body = <p className="aside">Historical comparison is unavailable for this place.</p>;
  else {
    const { percentile, firstYear, records } = context;
    const warmer = percentile >= 50;
    const diff = normal ? round(high - normal.high) : null;
    const hotYear = records.hottest?.year;
    const deg = (v) => `${round(v)}${u.temp}`;
    body = (
      <>
        <p className="history-lead">
          Today’s forecast high of {deg(high)} is {warmer ? 'warmer' : 'cooler'} than {round(warmer ? percentile : 100 - percentile)}% of days around{' '}
          {label} since {firstYear}
          {diff !== null && (
            <>
              , and {diff === 0 ? 'right at' : `${Math.abs(diff)}° ${diff > 0 ? 'above' : 'below'}`} the 1991–2020 normal of {deg(normal.high)}
            </>
          )}
          .
        </p>
        {years.length >= 10 && (
          <Chart
            title={`High temperature on ${label} each year since ${years[0].year}, with the 1991–2020 normal and today’s forecast`}
            rows={years}
            height={220}
            colors={colors}
            x={{ type: 'number', key: 'year', min: years[0].year - 1, max: years[years.length - 1].year + 1, label: 'Year', format: (r) => String(r.year), tick: (v) => String(v) }}
            y={{ min: (lo) => Math.floor(Math.min(lo, high) - 4), max: (hi) => Math.ceil(Math.max(hi, high) + 4), unit: '°' }}
            series={[
              {
                key: 'high',
                label: 'High',
                type: 'points',
                color: colors.mist,
                colorOf: (r) => (r.year === hotYear ? colors.ember : r.high > (normal?.high ?? Infinity) ? colors.moonlight : colors.mist),
                sizeOf: (r) => (r.year === hotYear ? 5 : 3),
                format: (v, r) => `${deg(v)}${r.year === hotYear ? ' (record)' : ''}`,
              },
            ]}
            refs={{
              hLines: [
                ...(normal ? [{ y: normal.high, color: colors.mist, dash: [5, 4], label: `Normal ${deg(normal.high)}` }] : []),
                { y: high, color: colors.ember, width: 1.5, label: `Today ${deg(high)}` },
              ],
            }}
          />
        )}
        <p>
          {records.hottest && (
            <>
              Hottest {label}: {deg(records.hottest.value)} in {records.hottest.year}.{' '}
            </>
          )}
          {records.coldest && (
            <>
              Coldest night: {deg(records.coldest.value)} in {records.coldest.year}.{' '}
            </>
          )}
          {records.wettest?.value > 0 && (
            <>
              Wettest: {round(records.wettest.value, precipDigits(units))} {u.precip} in {records.wettest.year}.
            </>
          )}
        </p>
        {record?.source && <p className="aside">{describeSource(record.source, units)}</p>}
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
