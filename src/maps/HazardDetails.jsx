import {
  Area,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, Status, chartTheme } from './WaterDetails.jsx';
import { getFireOutlook } from '../api/fireOutlook.js';
import { getQuakeDetail, intensityLabel, quakeAge } from '../api/quakes.js';
import { AQI_LEVELS, aqiLevel, getAirHistory } from '../api/air.js';
import { getSnowHistory, snowLevel } from '../api/water.js';
import { SAMPLED } from '../api/sampled.js';
import { useAsync } from '../hooks/useAsync.js';
import { haversineKm } from '../lib/geo.js';
import { compass } from '../utils/format.js';

const hourTick = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric' });
const dayHour = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric' });
const month = (ms) => new Date(ms).toLocaleDateString([], { month: 'short' });
const longDay = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
const utc = (s) => Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
const distance = (km, imperial) => (imperial ? `${Math.round(km * 0.621371).toLocaleString()} mi` : `${Math.round(km).toLocaleString()} km`);

function ago(ms) {
  const minutes = Math.round((Date.now() - ms) / 60000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hr ago`;
  return `${Math.round(hours / 24)} days ago`;
}

function Rows({ rows }) {
  return (
    <dl className="inspector-grid">
      {rows
        .filter(([, value]) => value !== null && value !== undefined && value !== false && value !== '')
        .map(([label, value]) => (
          <div className="inspector-row" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

// ---------- fire ----------

const dangerLabel = (v) => [...SAMPLED.fireDanger.stops].reverse().find((s) => v >= s.min)?.label.toLowerCase();

export function FireDetails({ item, units, imperial, colors, place, onClose }) {
  const outlook = useAsync(() => getFireOutlook(item, units), [item.id, units]);
  const o = outlook.data;
  const { tick, tooltip } = chartTheme(colors);
  const state = String(item.state ?? '').replace(/^US-/, '');
  const where = [item.county && `${item.county} County`, state].filter(Boolean).join(', ');
  const started = item.discovered ? new Date(item.discovered) : null;
  const points = (o?.hours ?? []).map((h) => ({ t: Date.parse(h.time), wind: h.speed, gust: h.gust, rh: h.rh }));

  let wind = null;
  if (o) {
    wind = o.spread.steady
      ? `Pushing toward the ${compass(o.spread.toward)} at about ${Math.round(o.spread.speed)} ${o.windUnit}, gusts to ${Math.round(o.gustMax)}`
      : `Light or shifting, no steady push (gusts to ${Math.round(o.gustMax)} ${o.windUnit})`;
  }

  return (
    <Card
      title={item.name}
      subtitle={`Wildfire${where ? ` in ${where}` : ''}`}
      onClose={onClose}
      link={{ href: 'https://inciweb.wildfire.gov/', label: 'Official updates on InciWeb (search the fire’s name)' }}
    >
      <Rows
        rows={[
          ['Size', item.acres ? `${Math.round(item.acres).toLocaleString()} acres` : 'Not reported yet'],
          ['Containment', item.contained !== null && item.contained !== undefined ? `${item.contained}%` : 'Not reported yet'],
          ['Started', started && `${started.toLocaleDateString([], { month: 'short', day: 'numeric' })} (${ago(started.getTime())})`],
          ['Cause', item.cause],
          ['From your place', place && distance(haversineKm(place.latitude, place.longitude, item.latitude, item.longitude), imperial)],
          ['Wind, next 12 hours', wind],
          ['Driest it gets', o && Number.isFinite(o.humidityMin) && `${Math.round(o.humidityMin)}% humidity`],
          ['Fire danger peak', o && o.dangerMax > 0 && `index ${Math.round(o.dangerMax)} (${dangerLabel(o.dangerMax)})`],
        ]}
      />
      <Status state={outlook} what="fire weather" />
      {points.length > 1 && (
        <div className="inspector-chart">
          <ResponsiveContainer width="100%" height={170}>
            <ComposedChart data={points} margin={{ top: 6, right: 0, bottom: 0, left: -18 }}>
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={hourTick} minTickGap={28} />
              <YAxis yAxisId="w" tick={tick} stroke={colors.line} domain={[0, 'auto']} />
              <YAxis yAxisId="rh" orientation="right" hide domain={[0, 100]} />
              <Tooltip
                contentStyle={tooltip}
                labelFormatter={dayHour}
                formatter={(v, name) => [name === 'Humidity' ? `${Math.round(v)}%` : `${Math.round(v)} ${o.windUnit}`, name]}
              />
              <Area yAxisId="rh" dataKey="rh" name="Humidity" stroke="none" fill={colors.mist} fillOpacity={0.2} isAnimationActive={false} />
              <Line yAxisId="w" dataKey="gust" name="Gusts" stroke="#ffd23f" strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              <Line yAxisId="w" dataKey="wind" name="Wind" stroke="#ff6a3d" strokeWidth={2} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="aside">
            Next 24 hours at the fire: wind and gusts, with humidity shaded behind. The yellow arrow on the map shows where a
            steady wind will push it.
          </p>
        </div>
      )}
    </Card>
  );
}

// ---------- earthquake ----------

const PAGER = {
  green: 'Green: little or no damage or casualties expected',
  yellow: 'Yellow: some local damage possible',
  orange: 'Orange: significant damage likely',
  red: 'Red: extensive damage likely',
};

export function QuakeDetails({ item, imperial, place, onClose }) {
  const detail = useAsync(() => getQuakeDetail(item.id), [item.id]);
  const d = detail.data;
  const age = quakeAge(item.time);
  const depth = imperial ? `${Math.round(item.depthKm * 0.621371)} mi` : `${Math.round(item.depthKm)} km`;
  const felt =
    d && d.felt > 0
      ? `${d.felt.toLocaleString()} ${d.felt === 1 ? 'person' : 'people'} reported it${d.cdi ? `; strongest shaking ${intensityLabel(d.cdi)}` : ''}`
      : d
        ? 'No reports yet'
        : null;

  return (
    <Card
      title={`Magnitude ${item.mag.toFixed(1)}`}
      subtitle={item.place}
      onClose={onClose}
      link={{ href: d?.url ?? item.url, label: 'Full event page at USGS, including “Did You Feel It?”' }}
    >
      <Rows
        rows={[
          ['When', `${new Date(item.time).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (${ago(item.time)})`],
          ['Depth', `${depth}${item.depthKm < 20 ? ', shallow' : ''}`],
          ['From your place', place && distance(haversineKm(place.latitude, place.longitude, item.latitude, item.longitude), imperial)],
          ['Felt reports', felt],
          ['Estimated shaking', d?.mmi && `${intensityLabel(d.mmi)} at the strongest point`],
          ['Impact estimate', d?.alert && PAGER[d.alert]],
          ['Tsunami', (item.tsunami || d?.tsunami) && 'A tsunami message was issued; check tsunami.gov'],
          ['Magnitude type', d?.magType],
        ]}
      />
      <Status state={detail} what="event details" />
      <p className="aside">
        <span className="key-swatch" style={{ background: age.color, borderRadius: '50%' }} /> {age.label}. Shallow quakes are
        usually felt more strongly than deep ones of the same size.
      </p>
    </Card>
  );
}

// ---------- air monitor ----------

export function AirDetails({ item, colors, onClose }) {
  const history = useAsync(() => getAirHistory(item), [item.id]);
  const points = (history.data?.series ?? []).map((p) => ({ t: utc(p.time), pm25: p.pm25, ozone: p.ozone }));
  const level = aqiLevel(item.aqi);
  const worst = points.reduce((a, p) => {
    const v = Math.max(p.pm25 ?? -1, p.ozone ?? -1);
    return v > (a?.v ?? -1) ? { v, t: p.t } : a;
  }, null);
  const top = Math.max(100, ...points.flatMap((p) => [p.pm25 ?? 0, p.ozone ?? 0])) + 10;
  const { tick, tooltip } = chartTheme(colors);
  let lower = 0;

  return (
    <Card title={item.name} subtitle={`Air quality monitor${item.agency ? `, run by ${item.agency}` : ''}`} onClose={onClose}
      link={{ href: 'https://www.airnow.gov/', label: 'More on AirNow' }}
    >
      <Rows
        rows={[
          ['Now', <span key="now"><strong style={{ color: level.color }}>AQI {Math.round(item.aqi)}</strong>, {level.label.toLowerCase()} (from {item.parameter})</span>],
          ['Worst in past day', worst && worst.v >= 0 && `AQI ${Math.round(worst.v)} around ${hourTick(worst.t)}`],
        ]}
      />
      <Status state={history} what="past day of readings" />
      {points.length > 1 && (
        <div className="inspector-chart">
          <ResponsiveContainer width="100%" height={170}>
            <ComposedChart data={points} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
              {AQI_LEVELS.map((l) => {
                const band = <ReferenceArea key={l.label} y1={lower} y2={Math.min(l.max, top)} fill={l.color} fillOpacity={0.08} stroke="none" ifOverflow="hidden" />;
                lower = l.max;
                return band;
              })}
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={hourTick} minTickGap={28} />
              <YAxis tick={tick} stroke={colors.line} domain={[0, Math.ceil(top / 50) * 50]} />
              <Tooltip contentStyle={tooltip} labelFormatter={dayHour} formatter={(v, name) => [`AQI ${Math.round(v)}`, name]} />
              <Line dataKey="pm25" name="PM2.5" stroke={colors.ember} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
              <Line dataKey="ozone" name="Ozone" stroke={colors.mist} strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="aside">
            Past 24 hours. PM2.5 (fine particles, mostly smoke and exhaust) is solid; ozone is dashed and usually peaks in the
            afternoon. Background colors are the AQI categories.
          </p>
        </div>
      )}
    </Card>
  );
}

// ---------- snowpack ----------

export function SnowDetails({ item, imperial, colors, onClose }) {
  const history = useAsync(() => getSnowHistory(item.id), [item.id]);
  const data = history.data;
  const toUser = (inches) => (inches === null || inches === undefined ? null : imperial ? inches : inches * 25.4);
  const unit = imperial ? 'in' : 'mm';
  const fmt = (v) => (imperial ? v.toFixed(1) : Math.round(v).toLocaleString());
  const points = (data?.series ?? []).map((p) => ({
    t: Date.parse(`${p.date}T12:00:00`),
    swe: toUser(p.swe),
    median: toUser(p.median),
    lastSeason: toUser(p.lastSeason),
  }));
  const lastPeak = points.reduce((a, p) => (p.lastSeason !== null && (!a || p.lastSeason > a.lastSeason) ? p : a), null);
  const level = snowLevel(item.percentOfMedian);
  const { tick, tooltip } = chartTheme(colors);
  const elevation = item.elevationFt
    ? imperial
      ? `${Math.round(item.elevationFt).toLocaleString()} ft`
      : `${Math.round(item.elevationFt * 0.3048).toLocaleString()} m`
    : null;

  return (
    <Card
      title={item.name}
      subtitle={`SNOTEL snow site${elevation ? ` at ${elevation}` : ''}`}
      onClose={onClose}
      link={data?.url && { href: data.url, label: 'Official NRCS site page' }}
    >
      <Rows
        rows={[
          [
            'Now',
            <span key="now">
              {fmt(toUser(item.sweIn))} {unit} of water in the snow
              {item.percentOfMedian !== null && (
                <>
                  , <strong style={{ color: level.color }}>{Math.round(item.percentOfMedian)}% of normal</strong>
                </>
              )}
            </span>,
          ],
          ['Typical peak', data?.typicalPeak && `${fmt(toUser(data.typicalPeak.sweIn))} ${unit} around ${longDay(Date.parse(`${data.typicalPeak.date}T12:00:00`))}`],
          ['Last season’s peak', lastPeak && lastPeak.lastSeason > 0 && `${fmt(lastPeak.lastSeason)} ${unit} around ${longDay(lastPeak.t)}`],
        ]}
      />
      <Status state={history} what="season history" />
      {points.length > 1 && (
        <div className="inspector-chart">
          <ResponsiveContainer width="100%" height={180}>
            <ComposedChart data={points} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tick={tick} stroke={colors.line} tickFormatter={month} minTickGap={24} />
              <YAxis tick={tick} stroke={colors.line} domain={[0, 'auto']} unit={` ${unit}`} />
              <Tooltip contentStyle={tooltip} labelFormatter={longDay} formatter={(v, name) => [`${fmt(v)} ${unit}`, name]} />
              <Line dataKey="median" name="Typical" stroke={colors.mist} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              <Line dataKey="lastSeason" name="Last season" stroke={colors.line} dot={false} isAnimationActive={false} />
              <Area dataKey="swe" name="This season" stroke="#5ab4d6" fill="#5ab4d6" fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="aside">
            The snow season from October to September. Blue is this season so far, dashed is a typical year, and the thin line is
            last season. Snow water is how much water the snow would melt into.
          </p>
        </div>
      )}
    </Card>
  );
}

