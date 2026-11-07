import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { UNIT_SYSTEMS } from '../config.js';
import { precipDigits } from '../lib/units.js';
import { round, shortDate } from '../utils/format.js';
import { ErrorNote, Loading } from './Status.jsx';

/* Shared archive view ------------------------------------------------- */

export default function ArchiveView({ archive, units, colors }) {
  const u = UNIT_SYSTEMS[units];
  if (archive.error) return <ErrorNote error={archive.error} what="historical weather" />;
  if (!archive.data) return <Loading>Opening the record books…</Loading>;

  const d = archive.data.daily;
  const rows = d.time.map((date, i) => ({
    date,
    label: shortDate(date),
    high: d.temperature_2m_max[i],
    low: d.temperature_2m_min[i],
    rain: d.precipitation_sum[i] ?? 0,
    gust: d.wind_gusts_10m_max[i],
  }));
  const peak = (field, better) =>
    rows.reduce((best, r) => (r[field] !== null && (best[field] === null || better(r[field], best[field])) ? r : best), rows[0]);
  const hottest = peak('high', (a, b) => a > b);
  const coldest = peak('low', (a, b) => a < b);
  const windiest = peak('gust', (a, b) => a > b);
  const totalRain = rows.reduce((sum, r) => sum + r.rain, 0);
  const digits = precipDigits(units);
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <>
      <dl className="readings readings-compact">
        <div className="reading">
          <dt>Hottest</dt>
          <dd>
            {round(hottest.high)}
            {u.temp}
            <small>{shortDate(hottest.date)}</small>
          </dd>
        </div>
        <div className="reading">
          <dt>Coldest</dt>
          <dd>
            {round(coldest.low)}
            {u.temp}
            <small>{shortDate(coldest.date)}</small>
          </dd>
        </div>
        <div className="reading">
          <dt>Total rain</dt>
          <dd>
            {round(totalRain, digits)} {u.precip}
          </dd>
        </div>
        <div className="reading">
          <dt>Strongest gust</dt>
          <dd>
            {round(windiest.gust)} {u.wind}
            <small>{shortDate(windiest.date)}</small>
          </dd>
        </div>
      </dl>
      <div className="chart">
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="label" tick={tick} stroke={colors.line} minTickGap={24} />
            <YAxis yAxisId="temp" tick={tick} stroke={colors.line} unit="°" domain={['dataMin - 3', 'dataMax + 3']} allowDecimals={false} />
            <YAxis yAxisId="rain" orientation="right" hide />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              formatter={(value, name) =>
                name === 'Rain' ? [`${round(value, digits)} ${u.precip}`, name] : [`${round(value)}${u.temp}`, name]
              }
            />
            <Bar yAxisId="rain" dataKey="rain" name="Rain" fill={colors.rain} fillOpacity={0.55} />
            <Line yAxisId="temp" dataKey="high" name="High" stroke={colors.ember} strokeWidth={2} dot={false} />
            <Line yAxisId="temp" dataKey="low" name="Low" stroke={colors.frost} strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-key">
        <span className="key-swatch" style={{ background: colors.ember }} /> High
        <span className="key-swatch" style={{ background: colors.frost }} /> Low
        <span className="key-swatch" style={{ background: colors.rain }} /> Rain
      </p>
      <p className="aside">
        These values come from a weather-model reanalysis grid about 10 to 25 km across, so local extremes can read
        milder than station records.
      </p>
    </>
  );
}
