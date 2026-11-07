import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getCo2 } from '../../api/environment.js';
import { hasBackend } from '../../api/backend.js';
import { useAsync } from '../../hooks/useAsync.js';
import { stripeColor, warmingStripes } from '../../lib/environment.js';
import { tempDeltaToF } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { round } from '../../utils/format.js';
import { Loading } from '../../components/Status.jsx';

export default function ClimateView({ place, units, weather, colors }) {
  const u = UNIT_SYSTEMS[units];
  const stripes = useMemo(() => (weather.climate.data ? warmingStripes(weather.climate.data) : null), [weather.climate.data]);
  const co2 = useAsync(() => getCo2(), []);
  const tick = { fill: colors.mist, fontSize: 12 };
  const delta = (c) => (units === 'imperial' ? tempDeltaToF(c, 'metric') : c);

  const recent = stripes?.years.slice(-10) ?? [];
  const recentAnomaly = recent.length ? recent.reduce((s, y) => s + y.anomaly, 0) / recent.length : null;

  return (
    <div className="climate">
      <h2>Warming stripes for {place.name}</h2>
      {weather.climate.loading && <Loading>Averaging every year since 1940…</Loading>}
      {stripes && (
        <>
          <div className="stripes" role="img" aria-label={`Yearly average temperature in ${place.name}, ${stripes.years[0].year} to ${stripes.years[stripes.years.length - 1].year}, blue for cooler and red for warmer than 1961–1990`}>
            {stripes.years.map((y) => (
              <span key={y.year} style={{ background: stripeColor(y.z) }} title={`${y.year}: ${y.anomaly >= 0 ? '+' : ''}${round(delta(y.anomaly), 1)}°`} />
            ))}
          </div>
          <p className="stripes-axis aside" aria-hidden="true">
            <span>{stripes.years[0].year}</span>
            <span>{stripes.years[stripes.years.length - 1].year}</span>
          </p>
          {recentAnomaly !== null && (
            <p className="history-lead">
              The last 10 years here averaged {round(Math.abs(delta(recentAnomaly)), 1)}
              {u.temp} {recentAnomaly >= 0 ? 'warmer' : 'cooler'} than 1961–1990.
            </p>
          )}
        </>
      )}

      <h2>Carbon dioxide in the atmosphere</h2>
      {!hasBackend && <p className="aside">The CO₂ record needs the Weather Witch backend (see the README).</p>}
      {co2.loading && hasBackend && <p className="status">Loading the Mauna Loa record…</p>}
      {co2.error && <p className="aside">The CO₂ record is unavailable right now.</p>}
      {co2.data?.series?.length > 0 && (
        <>
          <p className="history-lead">
            {round(co2.data.latest.ppm, 1)} parts per million in {co2.data.latest.label}, up {round(co2.data.latest.ppm - co2.data.series[0].ppm)} ppm
            since measurements began at Mauna Loa in {co2.data.series[0].date.slice(0, 4)}
            {co2.data.yearAgo ? ` and ${round(co2.data.latest.ppm - co2.data.yearAgo.ppm, 1)} ppm in the last year` : ''}.
          </p>
          <div className="chart">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={co2.data.series} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={colors.line} vertical={false} />
                <XAxis dataKey="date" tick={tick} stroke={colors.line} tickFormatter={(d) => d.slice(0, 4)} minTickGap={40} />
                <YAxis tick={tick} stroke={colors.line} domain={['dataMin - 5', 'dataMax + 5']} />
                <Tooltip
                  contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
                  formatter={(v) => [`${round(v, 1)} ppm`, 'CO₂']}
                />
                <Line dataKey="ppm" stroke={colors.ember} dot={false} strokeWidth={1.5} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="aside">
            Monthly averages from NOAA’s Mauna Loa Observatory in Hawaii. The yearly wiggle is the Northern Hemisphere’s
            plants breathing in during summer and out during winter.
          </p>
        </>
      )}
    </div>
  );
}
