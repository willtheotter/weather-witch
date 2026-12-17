import { useState } from 'react';
import { ENSEMBLE_MODEL, UNIT_SYSTEMS } from '../config.js';
import { chanceAtLeast } from '../lib/ensemble.js';
import { precipDigits } from '../lib/units.js';
import { dayName, round, shortDate } from '../utils/format.js';
import Chart from './charts/Chart.jsx';

const pct = (p) => (p === null || p === undefined ? '–' : `${Math.round(p * 100)}%`);

export default function EnsemblePanel({ ensemble, days, units, colors }) {
  const u = UNIT_SYSTEMS[units];
  const [heatLine, setHeatLine] = useState(units === 'imperial' ? 90 : 32);
  const [rainLine, setRainLine] = useState(units === 'imperial' ? 0.25 : 6);
  const anyRain = units === 'imperial' ? 0.01 : 0.3;

  if (ensemble.error) return <p className="aside">Forecast ranges are unavailable right now.</p>;
  if (!days.length) return <p className="status">Running {ENSEMBLE_MODEL.label.toLowerCase()} members…</p>;

  const rows = days
    .filter((d) => d.high)
    .map((d) => ({
      date: d.date,
      label: dayName(d.date),
      median: d.high.p50,
      p10: d.high.p10,
      p25: d.high.p25,
      p75: d.high.p75,
      p90: d.high.p90,
    }));
  const deg = (v) => `${round(v)}${u.temp}`;

  return (
    <section className="ensemble" aria-label="Forecast ranges">
      <h2>Range of outcomes</h2>
      <p className="aside">
        {days[0].members} runs of the {ENSEMBLE_MODEL.label}, each started from slightly different conditions. Where they
        spread apart, the forecast is less certain.
      </p>
      <Chart
        title={`Range of forecast highs from ${days[0].members} ${ENSEMBLE_MODEL.label} runs`}
        rows={rows}
        height={240}
        colors={colors}
        x={{ tick: (r) => r.label, format: (r) => `${dayName(r.date)} ${shortDate(r.date)}`, label: 'Day', every: 2 }}
        y={{ min: (lo) => Math.floor(lo - 3), max: (hi) => Math.ceil(hi + 3), unit: '°' }}
        series={[
          { key: 'p90', lowKey: 'p10', label: 'Possible range (8 in 10 runs)', type: 'band', color: colors.ember, opacity: 0.15, format: deg },
          { key: 'p75', lowKey: 'p25', label: 'Likely range (middle half)', type: 'band', color: colors.ember, opacity: 0.3, format: deg },
          { key: 'median', label: 'Most likely high', type: 'line', color: colors.ember, width: 2.5, format: deg },
        ]}
      />
      <p className="chart-key">
        <span className="key-swatch" style={{ background: colors.ember }} /> Most likely high
        <span className="key-swatch" style={{ background: colors.ember, opacity: 0.5 }} /> Middle half of runs
        <span className="key-swatch" style={{ background: colors.ember, opacity: 0.25 }} /> 8 in 10 runs
      </p>

      <div className="threshold-row">
        <label>
          Chance of a high of at least
          <input type="number" value={heatLine} onChange={(e) => setHeatLine(Number(e.target.value))} />
          {u.temp}
        </label>
        <label>
          Chance of at least
          <input
            type="number"
            step={units === 'imperial' ? 0.05 : 1}
            value={rainLine}
            onChange={(e) => setRainLine(Number(e.target.value))}
          />
          {u.precip} of rain
        </label>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <caption className="visually-hidden">Forecast ranges and probabilities by day</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Likely high</th>
              <th scope="col">
                {heatLine}
                {u.temp}+
              </th>
              <th scope="col">Any rain</th>
              <th scope="col">
                {rainLine} {u.precip}+
              </th>
              <th scope="col">Wettest run</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row">
                  {dayName(d.date)} {shortDate(d.date)}
                </th>
                <td>
                  {d.high ? (
                    <>
                      {round(d.high.p25)}–{round(d.high.p75)}°<small> ({round(d.high.p50)}°)</small>
                    </>
                  ) : (
                    '–'
                  )}
                </td>
                <td>{pct(chanceAtLeast(d.high?.values, heatLine))}</td>
                <td>{pct(chanceAtLeast(d.rain?.values, anyRain))}</td>
                <td>{pct(chanceAtLeast(d.rain?.values, rainLine))}</td>
                <td>{d.rain ? `${round(d.rain.max, precipDigits(units))} ${u.precip}` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
