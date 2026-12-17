import { lazy, Suspense, useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ArchiveView from '../components/ArchiveView.jsx';
import EventDetail from './past/EventDetail.jsx';
import ExtremesView, { buildLists } from './past/ExtremesView.jsx';
import AnalogsView from './past/AnalogsView.jsx';
import HistoryMapsView from './past/HistoryMapsView.jsx';
import YourDates from './past/YourDates.jsx';
import AlertHistory from '../components/AlertHistory.jsx';
import TodayInHistory from '../components/TodayInHistory.jsx';

const SkyOnDate = lazy(() => import('../components/sky/SkyOnDate.jsx'));
import { getArchive } from '../api/openMeteo.js';
import { describeSource } from '../data/providers/records';
import { getEventsNear, getEventsOnThisDay, hasBackend } from '../api/backend.js';
import { useAsync } from '../hooks/useAsync.js';
import { ARCHIVE_LAG_DAYS, UNIT_SYSTEMS } from '../config.js';
import { notableEventsNear } from '../data/notableEvents.js';
import { findExtremes } from '../lib/extremes.js';
import { annualHighs, dateRecords, decadeTrend, monthlyComparison, rainSeason, seasonInfo, seasonStartFor } from '../lib/climate.js';
import { SOURCE_LABELS, byDecade, mergeTimeline } from '../lib/timeline.js';
import { monthDayLabel } from '../lib/reading.js';
import { mmToUser, precipDigits } from '../lib/units.js';
import { addDays, isoDate, longDate, placeLabel, round, shortDate } from '../utils/format.js';
import { ErrorNote, Loading } from '../components/Status.jsx';

// Ordered as a walk back through time: today's date in history, the big
// events and records, the slow climate changes, then your own dates.
const VIEWS = [
  { id: 'today', label: 'On this day' },
  { id: 'events', label: 'Major events' },
  { id: 'extremes', label: 'Records' },
  { id: 'analogs', label: 'Days like today' },
  { id: 'maps', label: 'Disaster history' },
  { id: 'alerts', label: 'Alert history' },
  { id: 'sky', label: 'Sky history' },
  { id: 'trend', label: 'Climate trend' },
  { id: 'season', label: 'Rain season' },
  { id: 'dates', label: 'Your dates' },
  { id: 'lookup', label: 'Look up dates' },
];

export default function PastSection({ place, units, weather, colors, theme, region }) {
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
      {view === 'today' && (
        <>
          <OnThisDay place={place} units={units} weather={weather} />
          {/* Below, not above: it waits for the forecast, and arriving here moves nothing. */}
          {weather.forecast.data && <TodayInHistory weather={weather} units={units} />}
        </>
      )}
      {view === 'extremes' && <ExtremesView place={place} units={units} weather={weather} colors={colors} theme={theme} />}
      {view === 'events' && <EventsView place={place} units={units} weather={weather} colors={colors} theme={theme} />}
      {view === 'analogs' && <AnalogsView place={place} units={units} weather={weather} />}
      {view === 'maps' && <HistoryMapsView place={place} theme={theme} colors={colors} region={region} units={units} />}
      {view === 'alerts' && <AlertHistory place={place} region={region} />}
      {view === 'sky' && (
        <Suspense fallback={<p className="status">Turning back the stars…</p>}>
          <SkyOnDate place={place} forecast={weather.forecast.data} />
        </Suspense>
      )}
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

  const localEvents = notableEventsNear(place).filter((e) => eventCoversDay(e, monthDay));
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
      {record?.source && <p className="aside">{describeSource(record.source)}</p>}
    </div>
  );
}

/* Major events -------------------------------------------------------- */

function EventsView({ place, units, weather, colors, theme }) {
  const nearby = useAsync(() => getEventsNear(place), [place.latitude, place.longitude]);
  const notable = useMemo(() => notableEventsNear(place), [place]);

  // The top entry of each record list (hottest day, wettest storm, windiest
  // day…) becomes an event, so every place in the world has a few to explore.
  const biggest = useMemo(() => {
    const ex = findExtremes(weather.climate.data);
    return ex ? buildLists(ex, place, units).map((l) => l.items[0]).filter(Boolean) : [];
  }, [weather.climate.data, place, units]);

  const timeline = useMemo(
    () => mergeTimeline({ notable, noaa: nearby.data?.events ?? [], record: biggest }),
    [notable, nearby.data, biggest]
  );
  const [eventId, setEventId] = useState(null);
  const event = timeline.find((e) => e.id === eventId) ?? timeline[0];
  const pending = [
    hasBackend && nearby.loading && 'NOAA storm records',
    weather.climate.loading && 'the daily record since 1940',
  ].filter(Boolean);

  return (
    <div className="past-layout">
      <div>
        <h3>Events near {place.name}, newest first</h3>
        <p className="aside">
          Notable events, NOAA storm records{place.countryCode && place.countryCode !== 'US' ? ' (US only)' : ''} and the biggest
          days in the local record, in one timeline.
        </p>
        {pending.length > 0 && <p className="status">Still searching {pending.join(' and ')}…</p>}
        {nearby.error && <p className="aside">NOAA storm records are unavailable right now.</p>}
        {weather.climate.error && <p className="aside">The weather record is unavailable right now.</p>}
        {byDecade(timeline).map((g) => (
          <section key={g.decade} className="timeline-decade" aria-label={g.decade}>
            <h4>{g.decade}</h4>
            <EventList events={g.events} selected={event?.id} onSelect={setEventId} />
          </section>
        ))}
        <p className="aside">The Records view lists the top days in every category.</p>
      </div>
      {event ? <EventDetail event={event} units={units} colors={colors} theme={theme} /> : <Loading>Gathering events…</Loading>}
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
            {e.source && <span className="timeline-source">{SOURCE_LABELS[e.source]}</span>}
          </button>
        </li>
      ))}
    </ol>
  );
}

/* Rain season --------------------------------------------------------- */

function RainSeasonView({ place, units, weather, colors }) {
  const u = UNIT_SYSTEMS[units];
  const startMonth = seasonStartFor(place);
  const info = seasonInfo(startMonth);
  const season = useMemo(
    () => (weather.climate.data ? rainSeason(weather.climate.data, weather.recent.data, new Date(), startMonth) : null),
    [weather.climate.data, weather.recent.data, startMonth]
  );
  if (weather.climate.error) return <ErrorNote error={weather.climate.error} what="rain history" />;
  if (!season) return <Loading>Adding up the rain since {info.start} 1…</Loading>;

  const digits = precipDigits(units);
  const start = new Date(season.startYear, startMonth, 1, 12);
  const rows = season.normal.map((n, k) => ({
    label: shortDate(isoDate(addDays(start, k))),
    normal: mmToUser(n, units),
    actual: k < season.actual.length ? mmToUser(season.actual[k].total, units) : null,
  }));
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <div className="season">
      <h2>
        {info.calendar ? `Rain in ${season.startYear}` : `Rain season ${season.startYear}–${String(season.startYear + 1).slice(2)}`} in {place.name}
      </h2>
      <p className="history-lead">
        {round(mmToUser(season.toDate, units), digits)} {u.precip} since {info.start} 1
        {season.percentOfNormal !== null
          ? `, ${round(season.percentOfNormal)}% of normal for this point in the season (${round(
              mmToUser(season.normalToDate, units),
              digits
            )} ${u.precip}).`
          : '. It’s too early in the season to compare with normal.'}
      </p>
      <p>
        A typical {info.calendar ? 'year' : 'season'} here brings {round(mmToUser(season.normalTotal, units), digits)} {u.precip}, based on 1991 to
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
      <p className="aside">{info.note}</p>
    </div>
  );
}

/* Climate trend ------------------------------------------------------- */

/** This year month by month against the 1991–2020 normal. */
function ThisYear({ place, units, weather, colors }) {
  const u = UNIT_SYSTEMS[units];
  const year = Number((weather.forecast.data?.daily.time[0] ?? isoDate(new Date())).slice(0, 4));
  const rows = useMemo(() => monthlyComparison(weather.climateInUnits, year), [weather.climateInUnits, year]);
  if (!rows.length) return null;
  const tick = { fill: colors.mist, fontSize: 12 };
  const full = rows.filter((r) => !r.partial && r.normalHigh !== null);
  const warmer = full.filter((r) => r.high > r.normalHigh).length;
  const digits = precipDigits(units);
  const temps = rows.flatMap((r) => [r.high, r.normalHigh]).filter(Number.isFinite);
  const domain = [Math.floor(Math.min(...temps) / 5) * 5 - 5, Math.ceil(Math.max(...temps) / 5) * 5 + 5];
  return (
    <section className="this-year" aria-labelledby="this-year-title">
      <h2 id="this-year-title">{year} in {place.name}, month by month</h2>
      {full.length > 0 && (
        <p className="history-lead">
          {warmer} of {full.length} complete months this year had warmer highs than the 1991–2020 average.
        </p>
      )}
      <div className="chart">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="month" tick={tick} stroke={colors.line} />
            <YAxis tick={tick} stroke={colors.line} domain={domain} unit="°" allowDecimals={false} />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              formatter={(v, name) => [`${round(v, 1)}${u.temp}`, name]}
            />
            <Bar dataKey="high" name={`${year} average high`} fill={colors.ember} fillOpacity={0.45} />
            <Line dataKey="normalHigh" name="1991–2020 average" stroke={colors.moonlight} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-key">
        <span className="key-swatch" style={{ background: colors.ember }} /> {year} average high
        <span className="key-swatch key-dashed" style={{ borderColor: colors.moonlight }} /> 1991–2020 average
      </p>
      <div className="table-scroll">
        <table className="this-year-rain">
          <caption>Rain by month ({u.precip})</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {rows.map((r) => (
                <th scope="col" key={r.month}>
                  {r.month}
                  {r.partial && <span aria-label=", so far">*</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{year}</th>
              {rows.map((r) => (
                <td key={r.month}>{round(r.rain, digits)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">Average</th>
              {rows.map((r) => (
                <td key={r.month}>{r.normalRain === null ? '–' : round(r.normalRain, digits)}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.partial) && <p className="aside">* So far: the record runs about a week behind today.</p>}
    </section>
  );
}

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
      <ThisYear place={place} units={units} weather={weather} colors={colors} />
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
