import { Suspense, lazy, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { UNIT_SYSTEMS } from '../config.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { dayName, formatClock, formatHour, round, shortDate } from '../utils/format.js';
import { currentHourIndex } from '../lib/time.js';
import { precipDigits } from '../lib/units.js';
import { ErrorNote, Loading } from '../components/Status.jsx';
import EnsemblePanel from '../components/EnsemblePanel.jsx';
import SantaAnaOutlook from '../components/SantaAnaOutlook.jsx';
import TrackRecord, { biasByLead } from '../components/TrackRecord.jsx';
import SeasonOutlook from '../components/SeasonOutlook.jsx';
import WitchReading from '../components/WitchReading.jsx';
import HourlyStrip from '../components/HourlyStrip.jsx';
import SignalsPanel from '../components/SignalsPanel.jsx';
import BestTimePlanner from '../components/BestTimePlanner.jsx';
import { TimelineTeaser } from '../components/ForecastTimeline.jsx';
import { confidenceNote, weekendOutlook } from '../lib/outlook.js';

const SkyReading = lazy(() => import('../components/sky/SkyReading.jsx'));
const StarSigns = lazy(() => import('../components/sky/StarSigns.jsx'));
const SkyAhead = lazy(() => import('../components/sky/SkyAhead.jsx'));
const ConstellationsAhead = lazy(() => import('../components/sky/ConstellationsAhead.jsx'));
const AlmanacSheet = lazy(() => import('../components/almanac/AlmanacSheet.jsx'));
import { getTrackRecord } from '../api/backend.js';
import { useAsync } from '../hooks/useAsync.js';
import { usePersistentState } from '../hooks/usePersistentState.js';
import Icon from '../components/icons/Icon.jsx';

function HourTooltip({ active, payload, unit }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <strong>
        {dayName(p.time.slice(0, 10))} {formatClock(p.time)}
      </strong>
      <br />
      {round(p.temp)}
      {unit}, {p.pop}% chance of rain
    </div>
  );
}

const CONFIDENCE_MARK = { high: '●●●', medium: '●●○', low: '●○○', limited: '○○○' };

const VIEWS = [
  { id: 'hourly', label: 'Hourly' },
  { id: 'days', label: '10 Day' },
];

/** The weekend in one card: a sentence, then each day. */
function WeekendCard({ daily, confidence }) {
  const w = weekendOutlook(daily, confidence);
  if (!w) return null;
  return (
    <section className="weekend" aria-labelledby="weekend-title">
      <h2 id="weekend-title">{w.days[0].name === 'Today' ? 'The rest of the weekend' : 'This weekend'}</h2>
      <p className="weekend-summary">{w.summary}</p>
      <ul className="weekend-days">
        {w.days.map((d) => {
          const sky = describeWeather(d.code);
          return (
            <li key={d.date}>
              <span className="weekend-name">{d.name}</span>
              <span className="weekend-glyph">
                <Icon name={sky.icon} />
              </span>
              <span>{sky.label}</span>
              <span>
                {round(d.high)}° / {round(d.low)}°
              </span>
              <span>{d.pop}% chance of rain</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Pad the temperature axis and round its ends to fives, so the top and
// bottom ticks are whole, readable numbers.
const TEMP_DOMAIN = [(min) => Math.floor((min - 3) / 5) * 5, (max) => Math.ceil((max + 3) / 5) * 5];

export default function ForecastSection({ place, units, weather, colors, onOpenTimeline }) {
  const { forecast, confidence, models, ensemble, ensembleDays } = weather;
  const u = UNIT_SYSTEMS[units];
  const [view, setView] = usePersistentState('future-view', 'hourly');
  const [allDays, setAllDays] = useState(false);
  const track = useAsync(() => getTrackRecord(place), [place.latitude, place.longitude]);
  const [adjust, setAdjust] = usePersistentState('adjust-bias', false);
  const bias = biasByLead(track.data, units);
  if (forecast.error) return <ErrorNote error={forecast.error} what="the forecast" />;
  if (!forecast.data) return <Loading>Consulting the models for {place.name}…</Loading>;

  const { hourly, daily } = forecast.data;
  const start = currentHourIndex(forecast.data);
  const hours = hourly.time.slice(start, start + 48).map((time, i) => ({
    time,
    label: formatHour(time),
    temp: hourly.temperature_2m[start + i],
    pop: hourly.precipitation_probability[start + i] ?? 0,
  }));

  const lows = daily.temperature_2m_min;
  // With "adjust for local bias" on, subtract how warm or cool forecasts have
  // run here at each lead (days 1–7, once there are enough checked forecasts).
  const highs = daily.temperature_2m_max.map((h, i) => (adjust && bias[i] !== undefined ? h - bias[i] : h));
  const adjusted = (i) => adjust && bias[i] !== undefined && Math.abs(bias[i]) >= 0.5;
  const floor = Math.min(...lows);
  const span = Math.max(...highs) - floor || 1;
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <section className="forecast" aria-label="Forecast">
      <WitchReading place={place} weather={weather} units={units} />

      <div className="segmented future-views" role="group" aria-label="Forecast view">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>

      {view === 'hourly' && (
      <>
      <HourlyStrip forecast={forecast.data} />
      <section aria-label="Next 48 hours">
      <h2>Next 48 hours</h2>
      <div className="chart">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={hours} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="label" interval={5} tick={tick} stroke={colors.line} />
            <YAxis yAxisId="temp" tick={tick} stroke={colors.line} unit="°" domain={TEMP_DOMAIN} allowDecimals={false} />
            <YAxis yAxisId="pop" orientation="right" domain={[0, 100]} hide />
            <Tooltip content={<HourTooltip unit={u.temp} />} cursor={{ stroke: colors.mist }} />
            <Bar yAxisId="pop" dataKey="pop" fill={colors.rain} fillOpacity={0.4} radius={[2, 2, 0, 0]} />
            <Line yAxisId="temp" type="monotone" dataKey="temp" stroke={colors.ember} strokeWidth={2.5} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-key">
        <span className="key-swatch" style={{ background: colors.ember }} /> Temperature
        <span className="key-swatch" style={{ background: colors.rain }} /> Chance of rain
      </p>
      </section>

      <BestTimePlanner forecast={forecast.data} units={units} />
      </>
      )}

      {view === 'days' && (
      <>
      <WeekendCard daily={daily} confidence={confidence} />
      <section aria-label="Next 10 days">
      <h2>{allDays ? `Next ${daily.time.length} days` : 'Next 10 days'}</h2>
      <p className="confidence-note">{confidenceNote(confidence) ?? (models.error ? '\u00a0' : 'Checking how closely the forecast models agree…')}</p>
      <ol className="days" id="day-list">
        {daily.time.slice(0, allDays ? daily.time.length : 10).map((day, i) => {
          const sky = describeWeather(daily.weather_code[i]);
          const pop = daily.precipitation_probability_max[i];
          const rain = daily.precipitation_sum[i];
          const conf = confidence[i];
          return (
            <li key={day} className={i >= 7 ? 'day day-uncertain' : 'day'}>
              <span className="day-name">
                {i === 0 ? 'Today' : dayName(day)}
                <small>{shortDate(day)}</small>
              </span>
              <span className="day-glyph" title={sky.label}>
                <Icon name={sky.icon} label={sky.label} />
              </span>
              <span className="day-low">{round(lows[i])}°</span>
              <span className="day-range" aria-hidden="true">
                <span
                  style={{
                    left: `${((lows[i] - floor) / span) * 100}%`,
                    width: `${Math.max(((highs[i] - lows[i]) / span) * 100, 3)}%`,
                  }}
                />
              </span>
              <span className="day-high" title={adjusted(i) ? 'Adjusted for local bias' : undefined}>
                {round(highs[i])}°{adjusted(i) && <sup aria-label="adjusted">*</sup>}
              </span>
              <span className="day-rain">
                {pop === null || pop === undefined ? '–' : `${pop}%`}
                {rain > 0 && <small>{`${round(rain, precipDigits(units))} ${u.precip}`}</small>}
              </span>
              <span className={`day-confidence confidence-${conf?.level ?? 'limited'}`} title={conf?.label ?? 'Model data loading'}>
                <span aria-hidden="true">{CONFIDENCE_MARK[conf?.level ?? 'limited']}</span>
                <span className="visually-hidden">{conf?.label ?? 'Model data loading'}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {daily.time.length > 10 && (
        <button type="button" className="link-button show-more-days" aria-expanded={allDays} aria-controls="day-list" onClick={() => setAllDays((v) => !v)}>
          {allDays ? 'Show 10 days' : `Show days 11–${daily.time.length}`}
        </button>
      )}
      <p className="aside">
        Dots show how closely four independent forecast models agree on each day’s high and on whether it rains. Days 8
        and later are shown fainter because long-range forecasts are much less certain.
      </p>

      {Object.keys(bias).length > 0 && adjust && (
        <p className="aside">* Adjusted for how forecasts have run here recently (see the track record below).</p>
      )}

      <ModelCheck confidence={confidence} models={models} units={units} />
      </section>
      </>
      )}

      <SignalsPanel signals={weather.signals} />
      <EnsemblePanel ensemble={ensemble} days={ensembleDays} units={units} colors={colors} />
      {/* Local winds for this region: Santa Ana, Diablo, Chinook, mistral… (nothing where none apply). */}
      <SantaAnaOutlook place={place} />
      <TrackRecord track={track} units={units} adjust={adjust} onAdjust={setAdjust} />
      <SeasonOutlook place={place} weather={weather} />
      <Suspense fallback={<p className="status">Reading the stars…</p>}>
        <SkyReading place={place} forecast={forecast.data} />
        <StarSigns place={place} forecast={forecast.data} />
      </Suspense>
      <Suspense fallback={<p className="status">Charting the stars ahead…</p>}>
        <SkyAhead place={place} forecast={forecast.data} />
        <ConstellationsAhead place={place} forecast={forecast.data} />
      </Suspense>
      <Suspense fallback={<p className="status">Setting the almanac’s type…</p>}>
        <AlmanacSheet place={place} units={units} weather={weather} />
      </Suspense>
      {onOpenTimeline && <TimelineTeaser onOpen={onOpenTimeline} />}
    </section>
  );
}

function ModelCheck({ confidence, models, units }) {
  const u = UNIT_SYSTEMS[units];
  if (models.error) return <p className="aside">Model comparison is unavailable right now.</p>;
  if (!confidence.length) return null;
  const days = confidence.slice(0, 10);
  const modelList = days[0].models.length ? days[0].models : days.find((d) => d.models.length)?.models ?? [];

  return (
    <details className="model-check">
      <summary>Compare the models day by day</summary>
      <div className="table-scroll">
        <table>
          <caption className="visually-hidden">Forecast high and rain by model</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              {modelList.map((m) => (
                <th scope="col" key={m.id}>
                  {m.label}
                </th>
              ))}
              <th scope="col">Agreement</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row">
                  {dayName(d.date)} {shortDate(d.date)}
                </th>
                {modelList.map((m) => {
                  const entry = d.models.find((x) => x.id === m.id);
                  return (
                    <td key={m.id}>
                      {entry ? (
                        <>
                          {round(entry.high)}°
                          {entry.rain > 0 && <small>{` ${round(entry.rain, precipDigits(units))} ${u.precip}`}</small>}
                        </>
                      ) : (
                        '–'
                      )}
                    </td>
                  );
                })}
                <td>{d.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
