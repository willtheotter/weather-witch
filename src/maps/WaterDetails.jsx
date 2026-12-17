import {
  FLOOD_BY_STATUS,
  FLOOD_LEVELS,
  FLOW_CLASSES,
  formatFlow,
  formatVolume,
  getFloodDetail,
  getGaugeHistory,
  getReservoirHistory,
  storageLevel,
} from '../api/water.js';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../api/errors.js';
import Chart from '../components/charts/Chart.jsx';

const FLOW_BY_ID = Object.fromEntries(FLOW_CLASSES.map((c) => [c.id, c]));
const THRESHOLD_COLOR = Object.fromEntries(FLOOD_LEVELS.map((l) => [l.status, l.color]));
const THRESHOLD_LABEL = { action: 'Action', minor: 'Minor flood', moderate: 'Moderate flood', major: 'Major flood' };

const month = (ms) => new Date(ms).toLocaleDateString([], { month: 'short' });
const weekday = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'short' });
const dayHour = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric' });
const longDay = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const dayMs = (date) => Date.parse(`${date}T12:00:00`);

export function Card({ title, subtitle, onClose, link, children }) {
  return (
    <section className="inspector water-details" aria-label={`Details for ${title}`}>
      <header className="inspector-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="aside">{subtitle}</p>}
        </div>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </header>
      {children}
      {link && (
        <p className="aside">
          <a href={link.href} target="_blank" rel="noreferrer">
            {link.label}
          </a>
        </p>
      )}
    </section>
  );
}

export function Status({ state, what }) {
  if (state.loading) return <p className="aside">Loading {what}…</p>;
  if (state.error) return <p className="aside">The {what} isn’t available right now: {friendlyError(state.error)}.</p>;
  return null;
}

// ---------- reservoir: past year as percent of capacity ----------

function ReservoirDetails({ item, imperial, colors, onClose }) {
  const history = useAsync(() => getReservoirHistory(item.id), [item.id]);
  const data = history.data;
  const capacity = data?.capacity ?? item.capacity;
  const pct = (v) => (v === null || v === undefined || !capacity ? null : (v / capacity) * 100);
  const points = (data?.series ?? []).map((p) => ({
    t: dayMs(p.date),
    storage: pct(p.storage),
    normal: pct(p.normal),
    lastYear: pct(p.lastYear),
  }));
  const reported = (data?.series ?? []).filter((p) => p.storage !== null);
  const latest = reported.at(-1);
  const weekAgo = reported.find((p) => dayMs(p.date) >= dayMs(latest?.date ?? '1970-01-01') - 7 * 864e5);
  const change = latest && weekAgo && weekAgo !== latest ? latest.storage - weekAgo.storage : null;
  const comparison = data?.source === 'CDEC' ? 'lastYear' : 'normal';
  const level = storageLevel(item.percentFull);
  const yMax = Math.max(100, ...points.flatMap((p) => [p.storage ?? 0, p[comparison] ?? 0])) + 5;

  return (
    <Card
      title={item.name}
      subtitle={`Reservoir, data from ${item.source === 'CDEC' ? 'California DWR' : 'NRCS'}`}
      onClose={onClose}
      link={data?.url && { href: data.url, label: `Official ${data.source === 'CDEC' ? 'DWR' : 'NRCS'} station page` }}
    >
      <dl className="inspector-grid">
        <div className="inspector-row">
          <dt>Now</dt>
          <dd>
            <strong style={{ color: level.color }}>{Math.round(item.percentFull)}% full</strong>: {formatVolume(item.storage, imperial)} of{' '}
            {formatVolume(item.capacity, imperial)}
          </dd>
        </div>
        {item.percentOfMedian != null && (
          <div className="inspector-row">
            <dt>Compared with usual</dt>
            <dd>{Math.round(item.percentOfMedian)}% of the typical level for this date</dd>
          </div>
        )}
        {change !== null && (
          <div className="inspector-row">
            <dt>Past week</dt>
            <dd>
              {change >= 0 ? 'Up' : 'Down'} {formatVolume(Math.abs(change), imperial)}
            </dd>
          </div>
        )}
      </dl>

      <Status state={history} what="storage history" />
      {points.length > 1 && (
        <div className="inspector-chart">
          <Chart
            title={`${data?.name ?? item.name}: storage over the past year as a percent of capacity`}
            rows={points}
            height={180}
            colors={colors}
            x={{ type: 'time', key: 't', label: 'Date', tick: month, format: (p) => longDay(p.t) }}
            y={{ min: 0, max: Math.ceil(yMax / 10) * 10, unit: '%' }}
            series={[
              { key: 'storage', label: 'This year', type: 'area', color: level.color, opacity: 0.2, width: 2, connect: true, format: (v) => `${Math.round(v)}% full` },
              { key: comparison, label: comparison === 'normal' ? 'Typical for the date' : 'Last year', type: 'line', color: colors.mist, width: 1.5, dash: [5, 4], connect: true, format: (v) => `${Math.round(v)}% full` },
            ]}
            refs={{ hLines: [{ y: 100, color: colors.mist, dash: [2, 4] }] }}
          />
          <p className="aside">
            Past 12 months as a share of capacity. The dashed line is{' '}
            {comparison === 'normal' ? 'the typical level for each date' : 'the same date last year'}; the dotted line is full.
          </p>
        </div>
      )}
    </Card>
  );
}

// ---------- river gauge: past week against the normal range ----------

function GaugeDetails({ item, imperial, colors, onClose }) {
  const history = useAsync(() => getGaugeHistory(item.id), [item.id]);
  const data = history.data;
  const factor = imperial ? 1 : 0.0283168;
  const unit = imperial ? 'ft³/s' : 'm³/s';
  const scale = (v) => (v === null || v === undefined ? null : v * factor);
  const points = (data?.series ?? []).map((p) => ({
    t: Date.parse(p.time),
    flow: scale(p.flow),
    p25: p.p25 !== null && p.p75 !== null ? scale(p.p25) : null,
    p75: p.p25 !== null && p.p75 !== null ? scale(p.p75) : null,
  }));
  const status = FLOW_BY_ID[data?.latest?.status ?? item.status] ?? FLOW_BY_ID.unknown;
  const peak = points.reduce((a, p) => (p.flow !== null && (!a || p.flow > a.flow) ? p : a), null);
  const round = (v) => (v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1));

  return (
    <Card
      title={data?.name ?? item.name}
      subtitle="USGS river gauge"
      onClose={onClose}
      link={data?.url && { href: data.url, label: 'Full record on USGS Water Data' }}
    >
      <dl className="inspector-grid">
        <div className="inspector-row">
          <dt>Now</dt>
          <dd>
            {formatFlow(data?.latest?.flow ?? item.flow, imperial)},{' '}
            <strong style={{ color: status.color }}>{status.label.toLowerCase()}</strong>
          </dd>
        </div>
        {peak && (
          <div className="inspector-row">
            <dt>Highest this week</dt>
            <dd>
              {round(peak.flow)} {unit} on {dayHour(peak.t)}
            </dd>
          </div>
        )}
      </dl>

      <Status state={history} what="flow history" />
      {points.length > 1 && (
        <div className="inspector-chart">
          <Chart
            title={`${data?.name ?? item.name}: flow over the past week against the normal range`}
            rows={points}
            height={180}
            colors={colors}
            x={{ type: 'time', key: 't', label: 'Time', tick: weekday, format: (p) => dayHour(p.t) }}
            y={{ min: 0, tick: (v) => round(v) }}
            series={[
              { key: 'p75', lowKey: 'p25', label: 'Normal range', type: 'band', color: FLOW_BY_ID.normal.color, opacity: 0.2, format: (v) => `${round(v)} ${unit}` },
              { key: 'flow', label: 'Flow', type: 'line', color: status.color, width: 2, format: (v) => `${round(v)} ${unit}` },
            ]}
          />
          <p className="aside">
            Past 7 days, hourly. The green band is the middle half of this gauge’s history for each date, so flow above it is
            higher than usual for the time of year.
          </p>
        </div>
      )}
    </Card>
  );
}

// ---------- flood forecast point: observed and forecast stage ----------

function FloodDetails({ item, imperial, colors, onClose }) {
  const detail = useAsync(() => getFloodDetail(item.id), [item.id]);
  const data = detail.data;
  const toUser = (ft) => (imperial ? ft : ft * 0.3048);
  const unit = imperial ? 'ft' : 'm';
  const observed = (data?.observed ?? []).map((p) => ({ t: Date.parse(p.time), observed: toUser(p.value) }));
  const forecast = (data?.forecast ?? []).map((p) => ({ t: Date.parse(p.time), forecast: toUser(p.value) }));
  // Join the forecast to the last observation so the two lines meet.
  if (observed.length && forecast.length) forecast.unshift({ t: observed.at(-1).t, forecast: observed.at(-1).observed });
  const points = [...observed, ...forecast].sort((a, b) => a.t - b.t);
  const crest = forecast.slice(1).reduce((a, p) => (!a || p.forecast > a.forecast ? p : a), null);
  const thresholds = (data?.thresholds ?? []).map((t) => ({ ...t, value: toUser(t.stage) }));
  const status = FLOOD_BY_STATUS[item.status];
  const values = [...points.map((p) => p.observed ?? p.forecast), ...thresholds.map((t) => t.value)].filter(Number.isFinite);

  return (
    <Card
      title={data?.name ?? item.name}
      subtitle={item.river ? `NWS river forecast point on ${item.river}` : 'NWS river forecast point'}
      onClose={onClose}
      link={{ href: data?.url ?? `https://water.noaa.gov/gauges/${String(item.id).toLowerCase()}`, label: 'Full forecast at the National Water Prediction Service' }}
    >
      <dl className="inspector-grid">
        {status && (
          <div className="inspector-row">
            <dt>Outlook</dt>
            <dd>
              <strong style={{ color: status.color }}>{status.label}</strong>
            </dd>
          </div>
        )}
        {observed.length > 0 && (
          <div className="inspector-row">
            <dt>Water level now</dt>
            <dd>
              {observed.at(-1).observed.toFixed(1)} {unit}
            </dd>
          </div>
        )}
        {crest && (
          <div className="inspector-row">
            <dt>Forecast peak</dt>
            <dd>
              {crest.forecast.toFixed(1)} {unit} around {dayHour(crest.t)}
            </dd>
          </div>
        )}
      </dl>

      <Status state={detail} what="river forecast" />
      {points.length > 1 ? (
        <div className="inspector-chart">
          <Chart
            title={`${data?.name ?? item.name}: water level observed and forecast, with flood stages`}
            rows={points}
            height={190}
            colors={colors}
            x={{ type: 'time', key: 't', label: 'Time', tick: weekday, format: (p) => dayHour(p.t) }}
            y={{ min: Math.floor(Math.min(...values) - 1), max: Math.ceil(Math.max(...values) + 1), unit: ` ${unit}` }}
            series={[
              { key: 'observed', label: 'Observed', type: 'line', color: colors.moonlight, width: 2, connect: true, format: (v) => `${v.toFixed(1)} ${unit}` },
              { key: 'forecast', label: 'Forecast', type: 'line', color: status?.color ?? colors.ember, width: 2, dash: [6, 4], connect: true, format: (v) => `${v.toFixed(1)} ${unit}` },
            ]}
            refs={{
              hLines: thresholds.map((t) => ({ y: t.value, color: THRESHOLD_COLOR[t.category], dash: [4, 3], label: THRESHOLD_LABEL[t.category] })),
              vLines: [{ x: Math.floor(Date.now() / 60000) * 60000, color: colors.mist, label: 'now' }],
            }}
          />
          <p className="aside">Solid line: measured water level. Dashed: the NWS forecast. Colored lines mark flood stages.</p>
        </div>
      ) : (
        data?.hydrograph && <img className="water-hydrograph" src={data.hydrograph} alt={`NWS forecast chart for ${data.name}`} />
      )}
    </Card>
  );
}

/** Details card for whatever water marker was clicked. */
export default function WaterDetails({ selection, imperial, colors, onClose }) {
  const props = { item: selection.item, imperial, colors, onClose };
  if (selection.kind === 'reservoir') return <ReservoirDetails key={selection.item.id} {...props} />;
  if (selection.kind === 'gauge') return <GaugeDetails key={selection.item.id} {...props} />;
  if (selection.kind === 'flood') return <FloodDetails key={selection.item.id} {...props} />;
  return null;
}
