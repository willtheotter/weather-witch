import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ArchiveView from '../components/ArchiveView.jsx';
import EventDetail from './past/EventDetail.jsx';
import ExtremesView from './past/ExtremesView.jsx';
import AnalogsView from './past/AnalogsView.jsx';
import HistoryMapsView from './past/HistoryMapsView.jsx';
import YourDates from './past/YourDates.jsx';
import { getArchive } from '../api/openMeteo.js';
import { getEventsNear, getEventsOnThisDay, hasBackend } from '../api/backend.js';
import { useAsync } from '../hooks/useAsync.js';
import { ARCHIVE_LAG_DAYS, UNIT_SYSTEMS } from '../config.js';
import { LA_EVENTS } from '../data/laEvents.js';
import { annualHighs, dateRecords, decadeTrend, rainSeason } from '../lib/climate.js';
import { monthDayLabel } from '../lib/reading.js';
import { mmToUser, precipDigits } from '../lib/units.js';
import { addDays, isoDate, longDate, placeLabel, round, shortDate } from '../utils/format.js';
import { ErrorNote, Loading } from '../components/Status.jsx';

const VIEWS = [
  { id: 'today', label: 'On this day' },
  { id: 'extremes', label: 'Records' },
  { id: 'events', label: 'Major events' },
  { id: 'analogs', label: 'Days like today' },
  { id: 'season', label: 'Rain season' },
  { id: 'trend', label: 'Climate trend' },
  { id: 'maps', label: 'Fires, storms, drought' },
  { id: 'dates', label: 'Your dates' },
  { id: 'lookup', label: 'Look up dates' },
];

export default function PastSection({ place, units, weather, colors, theme }) {
  const [view, setView] = useState('today');
  return (
    <section className="past" aria-label="Past weather">
      <div className="segmented segmented-wrap" role="group" aria-label="Past weather view">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {view === 'today' && <OnThisDay place={place} units={units} weather={weather} />}
      {view === 'extremes' && <ExtremesView place={place} units={units} weather={weather} colors={colors} theme={theme} />}
      {view === 'events' && <EventsView place={place} units={units} colors={colors} theme={theme} />}
      {view === 'analogs' && <AnalogsView place={place} units={units} weather={weather} />}
      {view === 'maps' && <HistoryMapsView place={place} theme={theme} colors={colors} />}
      {view === 'dates' && <YourDates place={place} units={units} weather={weather} />}
      {view === 'season' && <RainSeasonView place={place} units={units} weather={weather} colors={colors} />}
      {view === 'trend' && <TrendView place={place} units={units} weather={weather} colors={colors} />}
      {view === 'lookup' && <LookupView place={place} units={units} colors={colors} />}
    </section>
  );
}

/* On this day ---------------------------------------------------------- */

const eventCoversDay = (event, monthDay) => {
  const year = event.start.slice(0, 4);
  const day = `${year}-${monthDay}`;
  return day >= event.start && day <= event.end;
};

function OnThisDay({ place, units, weather }) {
  const u = UNIT_SYSTEMS[units];
  const today = isoDate(new Date());
  const monthDay = today.slice(5, 10);
  const label = monthDayLabel(monthDay);
  const record = weather.climateInUnits;
  const national = useAsync(() => getEventsOnThisDay(place, monthDay), [place.latitude, place.longitude, monthDay]);

  const localEvents = LA_EVENTS.filter((e) => eventCoversDay(e, monthDay));
  const nearby = national.data?.events ?? [];

  const yearsAgo = useMemo(() => {
    if (!record) return [];
    const index = new Map(record.dates.map((d, i) => [d, i]));
    return [1, 10, 25, 50, 75]
      .map((n) => {
        const date = `${Number(today.slice(0, 4)) - n}-${monthDay}`;
        const i = index.get(date);
        return i === undefined ? null : { n, date, high: record.tmax[i], low: record.tmin[i], rain: record.precip[i] };
      })
      .filter(Boolean);
  }, [record, today, monthDay]);

  const records = record ? dateRecords(record, monthDay) : null;

  return (
    <div className="on-this-day">
      <h2>{label} in {place.name}</h2>
      {weather.climate.loading && <Loading>Opening the record books…</Loading>}
      {weather.climate.error && <ErrorNote error={weather.climate.error} what="historical records" />}

      {records && (
        <dl className="readings readings-compact">
          {records.hottest && (
            <div className="reading">
              <dt>Record high</dt>
              <dd>
                {round(records.hottest.value)}
                {u.temp}
                <small>{records.hottest.year}</small>
              </dd>
            </div>
          )}
          {records.coldest && (
            <div className="reading">
              <dt>Record low</dt>
              <dd>
                {round(records.coldest.value)}
                {u.temp}
                <small>{records.coldest.year}</small>
              </dd>
            </div>
          )}
          {records.wettest?.value > 0 && (
            <div className="reading">
              <dt>Wettest</dt>
              <dd>
                {round(records.wettest.value, precipDigits(units))} {u.precip}
                <small>{records.wettest.year}</small>
              </dd>
            </div>
          )}
          <div className="reading">
            <dt>Years on record</dt>
            <dd>{records.years}</dd>
          </div>
        </dl>
      )}

      {yearsAgo.length > 0 && (
        <>
          <h3>This date in years past</h3>
          <ul className="years-ago">
            {yearsAgo.map((y) => (
              <li key={y.n}>
                <span className="years-ago-when">
                  {y.n} {y.n === 1 ? 'year' : 'years'} ago <small>{y.date.slice(0, 4)}</small>
                </span>
                <span>
                  {round(y.high)}° / {round(y.low)}°
                  {y.rain > 0 && `, ${round(y.rain, precipDigits(units))} ${u.precip} of rain`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Events on this date</h3>
      {[...localEvents, ...nearby].length ? (
        <ul className="event-cards">
          {[...localEvents, ...nearby].map((e) => (
            <li key={e.id}>
              <strong>{e.title}</strong> <span className="aside">{longDate(e.start)}</span>
              <p>{e.summary}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="aside">
          No major events on file for {label}
          {hasBackend ? ' near here.' : '. Connecting the backend adds NOAA storm records nationwide.'}
        </p>
      )}
      <p className="aside">Records come from a weather-model reanalysis grid, so they can read milder than station records.</p>
    </div>
  );
}

/* Major events -------------------------------------------------------- */

function EventsView({ place, units, colors, theme }) {
  const nearby = useAsync(() => getEventsNear(place), [place.latitude, place.longitude]);
  const nearbyEvents = nearby.data?.events ?? [];
  const all = [...LA_EVENTS, ...nearbyEvents];
  const [eventId, setEventId] = useState(LA_EVENTS[0].id);
  const event = all.find((e) => e.id === eventId) ?? LA_EVENTS[0];

  return (
    <div className="past-layout">
      <div>
        <h3>Los Angeles highlights</h3>
        <EventList events={LA_EVENTS} selected={event.id} onSelect={setEventId} />
        {hasBackend && (
          <>
            <h3>Major events near {place.name}</h3>
            {nearby.loading && <p className="status">Searching NOAA storm records…</p>}
            {nearby.error && <p className="aside">NOAA storm records are unavailable right now.</p>}
            {!nearby.loading && !nearby.error && !nearbyEvents.length && <p className="aside">No major events on file nearby.</p>}
            <EventList events={nearbyEvents} selected={event.id} onSelect={setEventId} />
          </>
        )}
        <p className="aside">For any place in the world, the Records view finds extremes automatically.</p>
      </div>
      <EventDetail event={event} units={units} colors={colors} theme={theme} />
    </div>
  );
}

function EventList({ events, selected, onSelect }) {
  if (!events.length) return null;
  return (
    <ol className="timeline">
      {events.map((e) => (
        <li key={e.id}>
          <button type="button" aria-pressed={e.id === selected} onClick={() => onSelect(e.id)}>
            <span className="timeline-date">
              {shortDate(e.start)}, {e.start.slice(0, 4)}
            </span>
            {e.title}
          </button>
        </li>
      ))}
    </ol>
  );
}

/* Rain season --------------------------------------------------------- */

function RainSeasonView({ place, units, weather, colors }) {
  const u = UNIT_SYSTEMS[units];
  const season = useMemo(
    () => (weather.climate.data ? rainSeason(weather.climate.data, weather.recent.data) : null),
    [weather.climate.data, weather.recent.data]
  );
  if (weather.climate.error) return <ErrorNote error={weather.climate.error} what="rain history" />;
  if (!season) return <Loading>Adding up the rain since October 1…</Loading>;

  const digits = precipDigits(units);
  const start = new Date(season.startYear, 9, 1, 12);
  const rows = season.normal.map((n, k) => ({
    label: shortDate(isoDate(addDays(start, k))),
    normal: mmToUser(n, units),
    actual: k < season.actual.length ? mmToUser(season.actual[k].total, units) : null,
  }));
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <div className="season">
      <h2>
        Rain season {season.startYear}–{String(season.startYear + 1).slice(2)} in {place.name}
      </h2>
      <p className="history-lead">
        {round(mmToUser(season.toDate, units), digits)} {u.precip} since October 1
        {season.percentOfNormal !== null
          ? `, ${round(season.percentOfNormal)}% of normal for this point in the season (${round(
              mmToUser(season.normalToDate, units),
              digits
            )} ${u.precip}).`
          : '. It’s too early in the season to compare with normal.'}
      </p>
      <p>
        A typical season here brings {round(mmToUser(season.normalTotal, units), digits)} {u.precip}, based on 1991 to
        2020.
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="label" tick={tick} stroke={colors.line} interval={60} />
            <YAxis tick={tick} stroke={colors.line} />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              formatter={(v, name) => [`${round(v, digits)} ${u.precip}`, name]}
            />
            <Line dataKey="normal" name="Normal" stroke={colors.mist} strokeDasharray="4 4" dot={false} strokeWidth={1.5} />
            <Line dataKey="actual" name="This season" stroke={colors.rain} dot={false} strokeWidth={2.5} connectNulls={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-key">
        <span className="key-swatch" style={{ background: colors.rain }} /> This season
        <span className="key-swatch" style={{ background: colors.mist }} /> 1991–2020 normal
      </p>
      <p className="aside">The season runs October 1 to September 30, the water year used across the western US.</p>
    </div>
  );
}

/* Climate trend ------------------------------------------------------- */

function TrendView({ place, units, weather, colors }) {
  const u = UNIT_SYSTEMS[units];
  const series = useMemo(() => (weather.climateInUnits ? annualHighs(weather.climateInUnits) : null), [weather.climateInUnits]);
  if (weather.climate.error) return <ErrorNote error={weather.climate.error} what="climate history" />;
  if (!series) return <Loading>Averaging every year since 1940…</Loading>;
  if (series.length < 20) return <p className="aside">Not enough complete years to show a trend here.</p>;

  const rate = decadeTrend(series);
  const tick = { fill: colors.mist, fontSize: 12 };
  return (
    <div className="trend">
      <h2>Average daily high in {place.name}, by year</h2>
      <p className="history-lead">
        Average highs here have {rate >= 0 ? 'risen' : 'fallen'} about {round(Math.abs(rate), 2)}
        {u.temp} per decade since {series[0].year}.
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="year" tick={tick} stroke={colors.line} minTickGap={30} />
            <YAxis tick={tick} stroke={colors.line} domain={['dataMin - 1', 'dataMax + 1']} unit="°" allowDecimals={false} />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              formatter={(v, name) => [`${round(v, 1)}${u.temp}`, name]}
            />
            <Bar dataKey="mean" name="Year" fill={colors.ember} fillOpacity={0.35} />
            <Line dataKey="trend" name="10-year average" stroke={colors.ember} strokeWidth={2.5} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="aside">
        Complete calendar years only. Values come from a weather-model reanalysis, which is consistent over time but
        smooths local extremes.
      </p>
    </div>
  );
}

/* Look up dates ------------------------------------------------------- */

const MAX_SPAN_DAYS = 366;

function LookupView({ place, units, colors }) {
  const latest = isoDate(addDays(new Date(), -ARCHIVE_LAG_DAYS));
  const [range, setRange] = useState({ start: isoDate(addDays(new Date(), -ARCHIVE_LAG_DAYS - 13)), end: latest });
  const spanDays = (new Date(range.end) - new Date(range.start)) / 86400000;
  const problem =
    spanDays < 0 ? 'The end date must be after the start date.' : spanDays > MAX_SPAN_DAYS ? 'Choose a range of one year or less.' : null;
  const archive = useAsync(
    () => (problem ? Promise.resolve(null) : getArchive(place, range.start, range.end, units)),
    [place.latitude, place.longitude, range.start, range.end, units, problem]
  );

  return (
    <div className="lookup">
      <p>
        Daily weather for <strong>{placeLabel(place)}</strong>, any dates from 1940 to {longDate(latest)}.
      </p>
      <div className="date-row">
        {['start', 'end'].map((field) => (
          <label key={field}>
            {field === 'start' ? 'From' : 'To'}
            <input
              type="date"
              min="1940-01-01"
              max={latest}
              value={range[field]}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, [field]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      {problem ? <p className="status status-error">{problem}</p> : <ArchiveView archive={archive} units={units} colors={colors} />}
    </div>
  );
}
