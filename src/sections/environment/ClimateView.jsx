import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getCo2 } from '../../api/environment.js';
import { getEnso } from '../../api/outlooks.js';
import { hasBackend } from '../../api/backend.js';
import { BASELINE, FUTURE, getProjection, summarizeProjection } from '../../api/projections.js';
import { useAsync } from '../../hooks/useAsync.js';
import { annualHighs, decadeTrend } from '../../lib/climate.js';
import { stripeColor, warmingStripes, yearToDateAnomaly } from '../../lib/environment.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { round } from '../../utils/format.js';
import { Loading } from '../../components/Status.jsx';
import TimeBlock from '../../components/environment/TimeBlock.jsx';

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

/** Around 2040 against 1991–2010, from two climate models side by side. */
function Projection({ place, units }) {
  const imperial = units === 'imperial';
  const data = useAsync(() => getProjection(place), [place.latitude.toFixed(2), place.longitude.toFixed(2)]);
  const models = useMemo(() => summarizeProjection(data.data), [data.data]);
  if (data.loading) return <Loading>Running the climate models forward…</Loading>;
  if (data.error) return <p className="aside">Climate projections are unavailable right now. They’re large requests, so try again in a minute.</p>;
  if (!models.length) return <p className="aside">The climate models have no data for this spot.</p>;

  const temp = (c) => round(Math.abs(imperial ? c * 1.8 : c), 1);
  const rain = (mm) => (imperial ? `${round(mm / 25.4, 1)} in` : `${Math.round(mm)} mm`);
  const signed = (v, unit = '') => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}${unit}`;
  const ROWS = [
    { label: `Hot days (${imperial ? '90 °F' : '32 °C'}+)`, key: 'hotDays' },
    { label: `Warm nights (${imperial ? '68 °F' : '20 °C'}+)`, key: 'warmNights' },
    { label: 'Frost nights', key: 'frostNights' },
    { label: 'High fire-weather days', key: 'fireDays' },
  ];
  const warming = models.map((m) => m.future.meanHighC - m.baseline.meanHighC);
  const lo = Math.min(...warming);
  const hi = Math.max(...warming);

  return (
    <>
      <p className="history-lead">
        By {FUTURE[0]}–{FUTURE[1]}, average daily highs here run about{' '}
        {models.length > 1 && Math.abs(hi - lo) >= 0.1 ? `${temp(lo)}–${temp(hi)}` : temp(hi)}
        {imperial ? '°F' : '°C'} {hi >= 0 ? 'warmer' : 'cooler'} than in {BASELINE[0]}–{BASELINE[1]}
        {models.length > 1 ? `, depending on the model` : ''}.
      </p>
      <div className="table-scroll">
        <table className="projection-table">
          <caption className="visually-hidden">Average per year, then and projected, by model</caption>
          <thead>
            <tr>
              <th scope="col">Per year</th>
              <th scope="col">
                {BASELINE[0]}–{BASELINE[1]}
              </th>
              {models.map((m) => (
                <th scope="col" key={m.model.id}>
                  {FUTURE[0]}–{FUTURE[1]}
                  <small>{m.model.label}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                <td>{Math.round(models[0].baseline[r.key])}</td>
                {models.map((m) => (
                  <td key={m.model.id}>
                    {Math.round(m.future[r.key])} <small>({signed(m.future[r.key] - m.baseline[r.key])})</small>
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Rain and snow</th>
              <td>{rain(models[0].baseline.rainMm)}</td>
              {models.map((m) => (
                <td key={m.model.id}>
                  {rain(m.future.rainMm)}{' '}
                  {m.baseline.rainMm > 0 && <small>({signed(((m.future.rainMm - m.baseline.rainMm) / m.baseline.rainMm) * 100, '%')})</small>}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="aside">
        {models.map((m) => `${m.model.label} (${m.model.from})`).join(' and ')}, high-emissions scenario, bias-corrected against observations by
        Open-Meteo. The baseline column uses the first model. When models disagree, especially on rain, treat the range as the honest answer.
        Fire-weather days use the Fosberg index from each day’s extremes, so they lean high.
      </p>
    </>
  );
}

export default function ClimateView({ place, units, weather, colors }) {
  const u = UNIT_SYSTEMS[units];
  const stripes = useMemo(() => (weather.climate.data ? warmingStripes(weather.climate.data) : null), [weather.climate.data]);
  const ytd = useMemo(() => yearToDateAnomaly(weather.climate.data), [weather.climate.data]);
  const trend = useMemo(() => {
    const series = weather.climateInUnits ? annualHighs(weather.climateInUnits) : null;
    return series ? { rate: decadeTrend(series), first: series[0]?.year } : null;
  }, [weather.climateInUnits]);
  const co2 = useAsync(() => getCo2(), []);
  const enso = useAsync(() => getEnso().catch(() => null), []);
  const tick = { fill: colors.mist, fontSize: 12 };
  const delta = (c) => (units === 'imperial' ? c * 1.8 : c);
  const current = enso.data?.current;

  return (
    <div className="climate">
      <TimeBlock time="present" title="This year and the air above us">
        {ytd && (
          <p className="history-lead">
            {ytd.year} so far ({ytd.days} days) is running {round(Math.abs(delta(ytd.anomaly)), 1)}
            {u.temp} {ytd.anomaly >= 0 ? 'warmer' : 'cooler'} than the 1991–2020 average for the same dates in {place.name}.
          </p>
        )}
        {weather.climate.loading && <Loading>Adding up this year so far…</Loading>}
        {current && (
          <p>
            <strong>The Pacific:</strong> {current.phase === 'Neutral' ? 'neutral conditions' : `${current.phase} conditions`} (Oceanic Niño Index{' '}
            {current.anomaly > 0 ? '+' : ''}
            {current.anomaly.toFixed(1)} for {current.season} {current.year}). What that means for your season is on the Future page.
          </p>
        )}
        <h4>Carbon dioxide</h4>
        {!hasBackend && <p className="aside">The CO₂ record needs the Weather Witch backend (see the README).</p>}
        {co2.loading && hasBackend && <p className="status">Loading the Mauna Loa record…</p>}
        {co2.error && <p className="aside">The CO₂ record is unavailable right now.</p>}
        {co2.data?.series?.length > 0 && (
          <>
            <p>
              {round(co2.data.latest.ppm, 1)} parts per million in {co2.data.latest.label}, up {round(co2.data.latest.ppm - co2.data.series[0].ppm)} ppm since
              measurements began at Mauna Loa in {co2.data.series[0].date.slice(0, 4)}
              {co2.data.yearAgo ? ` and ${round(co2.data.latest.ppm - co2.data.yearAgo.ppm, 1)} ppm in the last year` : ''}.
            </p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={co2.data.series} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  <CartesianGrid stroke={colors.line} vertical={false} />
                  <XAxis dataKey="date" tick={tick} stroke={colors.line} tickFormatter={(d) => d.slice(0, 4)} minTickGap={40} />
                  <YAxis tick={tick} stroke={colors.line} domain={['dataMin - 5', 'dataMax + 5']} />
                  <Tooltip contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }} formatter={(v) => [`${round(v, 1)} ppm`, 'CO₂']} />
                  <Line dataKey="ppm" stroke={colors.ember} dot={false} strokeWidth={1.5} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="aside">Monthly averages from NOAA’s Mauna Loa Observatory. The yearly wiggle is Northern Hemisphere plants breathing in during summer and out in winter.</p>
          </>
        )}
      </TimeBlock>

      <TimeBlock time="future" title={`${place.name} around 2040`}>
        <Projection place={place} units={units} />
      </TimeBlock>

      <TimeBlock time="past" title={`Warming stripes for ${place.name}`}>
        {weather.climate.loading && <Loading>Averaging every year since 1940…</Loading>}
        {stripes && (
          <>
            <div
              className="stripes"
              role="img"
              aria-label={`Yearly average temperature in ${place.name}, ${stripes.years[0].year} to ${stripes.years[stripes.years.length - 1].year}, blue for cooler and red for warmer than 1961–1990`}
            >
              {stripes.years.map((y) => (
                <span key={y.year} style={{ background: stripeColor(y.z) }} title={`${y.year}: ${y.anomaly >= 0 ? '+' : ''}${round(delta(y.anomaly), 1)}°`} />
              ))}
            </div>
            <p className="stripes-axis aside" aria-hidden="true">
              <span>{stripes.years[0].year}</span>
              <span>{stripes.years[stripes.years.length - 1].year}</span>
            </p>
          </>
        )}
        {trend && isNum(trend.rate) && (
          <p className="history-lead">
            Since {trend.first}, average daily highs here have {trend.rate >= 0 ? 'risen' : 'fallen'} about {round(Math.abs(trend.rate), 2)}
            {u.temp} per decade.
          </p>
        )}
        <p className="aside">Each stripe is one year, blue for cooler and red for warmer than 1961–1990, from reanalysis data for this exact location.</p>
      </TimeBlock>
    </div>
  );
}
