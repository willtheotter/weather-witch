// Data Deck cards for what's in view (ranked lists, quakes), and the slow
// series (drought history, the terrain profile).
import { getElevationProfile } from '../../api/series.js';
import { getDroughtHistory } from '../../api/history.js';
import { DROUGHT_LEVELS } from '../../api/drought.js';
import { storageLevel, snowLevel } from '../../api/water.js';
import { aqiLevel } from '../../api/air.js';
import { alertColor } from '../../api/alerts.js';
import { quakeAge, quakeRadius } from '../../api/quakes.js';
import { hasBackend } from '../../api/backend.js';
import { useAsync } from '../../hooks/useAsync.js';
import Chart from '../../components/charts/Chart.jsx';
import { REPORT_KINDS, ago } from '../obsStyles.js';
import { CHART_HEIGHT, Empty, Frame, dayHour, inView, longDay, peak, short, year } from './Card.jsx';

// ---------- drought: county history since 2000 ----------

export function DroughtChart({ focus, label, colors }) {
  const history = useAsync(
    () => (hasBackend ? getDroughtHistory({ latitude: focus.lat, longitude: focus.lon, name: label }) : Promise.resolve(null)),
    [focus.lat, focus.lon]
  );
  if (!hasBackend) return null;
  const weeks = history.data?.weeks ?? [];
  const rows = weeks.map((w) => ({ ...w, t: Date.parse(`${w.date}T12:00:00`) }));
  const worst = rows.reduce((a, w) => (!a || (w.d3 ?? 0) > (a.d3 ?? 0) ? w : a), null);
  const latest = rows.at(-1);
  return (
    <Frame
      title="Drought"
      source={history.data?.county ? `US Drought Monitor, ${history.data.county}` : undefined}
      summary={
        latest
          ? `Now ${Math.round(latest.d1 ?? 0)}% of the county is in drought.${worst?.d3 > 0 ? ` Extreme drought peaked at ${Math.round(worst.d3)}% on ${longDay(worst.t)}, ${year(worst.t)}.` : ''}`
          : null
      }
      state={history}
      note="Weekly share of the county in each drought level, from the US Drought Monitor. US counties only."
    >
      {rows.length > 1 && (
        <Chart
          title={`Weekly share of ${history.data?.county ?? 'the county'} in each drought level`}
          rows={rows}
          height={CHART_HEIGHT}
          colors={colors}
          x={{ type: 'time', key: 't', label: 'Week of', tick: year, format: (r) => r.date, minGap: 44 }}
          y={{ min: 0, max: 100, unit: '%' }}
          series={[1, 2, 3, 4].map((dm) => ({ key: `d${dm}`, label: `${DROUGHT_LEVELS[dm].label} or worse`, type: 'area', color: DROUGHT_LEVELS[dm].color, width: 0, opacity: 0.85, base: 0, format: (v) => `${Math.round(v)}%` }))}
        />
      )}
    </Frame>
  );
}

// ---------- map only: terrain profile across the view ----------

export function ProfileChart({ focus, label, bounds, imperial, colors }) {
  const profile = useAsync(
    () => (bounds ? getElevationProfile(focus.lat, bounds.west, bounds.east) : Promise.resolve(null)),
    [focus.lat, bounds?.west, bounds?.east]
  );
  const rows = (profile.data ?? []).map((p) => ({
    x: imperial ? p.km * 0.621371 : p.km,
    h: p.meters === null ? null : imperial ? p.meters * 3.28084 : p.meters,
  }));
  const hi = peak(rows, 'h');
  const hUnit = imperial ? 'ft' : 'm';
  const dUnit = imperial ? 'mi' : 'km';
  return (
    <Frame
      title="Terrain"
      summary={hi ? `Highest ground on this line: ${Math.round(hi.h).toLocaleString()} ${hUnit}, ${Math.round(hi.x)} ${dUnit} from the left edge.` : null}
      state={profile}
      note="A west-to-east slice through the marked point (or your place), as wide as the map. Pan or zoom to change it."
    >
      {rows.length > 1 && (
        <Chart
          title={`Elevation along a west-to-east line through ${label}`}
          rows={rows}
          height={CHART_HEIGHT}
          colors={colors}
          x={{ type: 'number', key: 'x', label: `Distance from the left edge (${dUnit})`, tick: (v) => `${Math.round(v)} ${dUnit}`, format: (r) => `${Math.round(r.x)} ${dUnit}` }}
          y={{ min: 0, tick: (v) => Math.round(v).toLocaleString(), width: 52 }}
          series={[{ key: 'h', label: 'Elevation', type: 'area', color: '#b9a27d', opacity: 0.5, width: 2, connect: true, base: 0, format: (v) => `${Math.round(v).toLocaleString()} ${hUnit}` }]}
        />
      )}
    </Frame>
  );
}

// ---------- marker layers: ranked bars of what's in view ----------

/**
 * A ranked list of what's in view: each row a button (opens its card on the
 * map) with a bar for its value. HTML rather than canvas, so it reads and
 * tabs like any list.
 */
export function Bars({ title, lead, summary, note, rows, unit, onSelect, kind, max }) {
  if (!rows.length)
    return (
      <Frame title={title} cards={lead ? [lead] : undefined}>
        <Empty>Nothing in view right now. Pan or zoom out to include more.</Empty>
      </Frame>
    );
  const top = max ?? Math.max(...rows.map((r) => r.value ?? 0), 1);
  const clickable = Boolean(onSelect && kind);
  return (
    <Frame title={title} cards={lead ? [lead] : undefined} summary={summary} note={note}>
      <ol className={`rank-bars${max === 100 ? ' rank-bars-percent' : ''}`}>
        {rows.map((r) => {
          const body = (
            <>
              <span className="rank-name">{r.name}</span>
              <span className="rank-track" aria-hidden="true">
                <span className="rank-fill" style={{ width: `${Math.max(1, Math.min(100, ((r.value ?? 0) / top) * 100))}%`, background: r.color }} />
              </span>
              <span className="rank-value">{r.detail ?? `${r.value}${unit ?? ''}`}</span>
            </>
          );
          return (
            <li key={r.key}>
              {clickable && r.item ? (
                <button type="button" className="rank-row" onClick={() => onSelect({ kind, item: r.item })}>
                  {body}
                </button>
              ) : (
                <div className="rank-row">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </Frame>
  );
}

export function MarkerChart({ layer, statuses, bounds, imperial, colors, onSelect }) {
  if (layer === 'water') {
    const list = (statuses.water?.reservoirs?.items ?? []).filter((r) => inView(r, bounds));
    const rows = [...list]
      .sort((a, b) => b.capacity - a.capacity)
      .slice(0, 12)
      .map((r) => ({
        key: r.id,
        name: short(r.name),
        value: Math.round(r.percentFull),
        color: storageLevel(r.percentFull).color,
        detail: `${Math.round(r.percentFull)}% full`,
        item: r,
      }));
    const avg = list.length ? list.reduce((a, r) => a + r.percentFull, 0) / list.length : null;
    return (
      <Bars
        title="Reservoirs"
        lead={avg !== null ? { value: `${Math.round(avg)}%`, label: 'full on average' } : { value: '0', label: 'in view' }}
        summary={avg !== null ? `${list.length} reservoirs in view, ${Math.round(avg)}% full on average.` : null}
        note="Sorted by size, biggest first. Click a bar to open its history."
        rows={rows}
        unit="%"
        max={100}
        colors={colors}
        onSelect={onSelect}
        kind="reservoir"
      />
    );
  }
  if (layer === 'fires') {
    const list = (statuses.fireIncidents?.items ?? []).filter((f) => inView(f, bounds) && f.acres);
    const rows = [...list]
      .sort((a, b) => b.acres - a.acres)
      .slice(0, 10)
      .map((f) => ({
        key: f.id,
        name: short(f.name),
        value: Math.round(f.acres),
        color: f.contained >= 100 ? '#9aa3ad' : '#ff6a3d',
        detail: `${Math.round(f.acres).toLocaleString()} acres${f.contained !== null && f.contained !== undefined ? `, ${f.contained}% contained` : ''}`,
        item: f,
      }));
    const total = list.reduce((a, f) => a + f.acres, 0);
    return (
      <Bars
        title="Fires"
        lead={{ value: String(list.length), label: `active fire${list.length === 1 ? '' : 's'} in view` }}
        summary={list.length ? `${list.length} reported fires in view, ${Math.round(total).toLocaleString()} acres in all.` : null}
        note="Gray bars are fully contained. Click a bar for the fire’s details and wind."
        rows={rows}
        unit=" acres"
        colors={colors}
        onSelect={onSelect}
        kind="fire"
      />
    );
  }
  if (layer === 'air') {
    const list = (statuses.air?.items ?? []).filter((s) => inView(s, bounds));
    const rows = [...list]
      .sort((a, b) => b.aqi - a.aqi)
      .slice(0, 12)
      .map((s) => ({ key: s.id, name: short(s.name), value: Math.round(s.aqi), color: aqiLevel(s.aqi).color, detail: `AQI ${Math.round(s.aqi)} (${s.parameter})`, item: s }));
    return (
      <Bars
        title="Air monitors"
        lead={rows.length ? { value: `AQI ${rows[0].value}`, label: 'worst in view' } : { value: '0', label: 'monitors in view' }}
        summary={list.length ? `${list.length} monitors in view; the worst reads AQI ${rows[0]?.value}.` : null}
        note="Measured AQI from ground monitors. Click a bar for that monitor’s past day."
        rows={rows}
        unit=""
        colors={colors}
        onSelect={onSelect}
        kind="air"
      />
    );
  }
  if (layer === 'snowpack') {
    const list = (statuses.snowpack?.items ?? []).filter((s) => inView(s, bounds));
    const rows = [...list]
      .filter((s) => s.sweIn > 0)
      .sort((a, b) => b.sweIn - a.sweIn)
      .slice(0, 12)
      .map((s) => {
        const v = imperial ? s.sweIn : s.sweIn * 25.4;
        return {
          key: s.id,
          name: short(s.name),
          value: Number(v.toFixed(1)),
          color: snowLevel(s.percentOfMedian).color,
          detail: `${v.toFixed(1)} ${imperial ? 'in' : 'mm'} of snow water${s.percentOfMedian !== null ? `, ${Math.round(s.percentOfMedian)}% of normal` : ''}`,
          item: s,
        };
      });
    return (
      <Bars
        title="Snowpack"
        lead={{ value: String(list.length), label: 'snow sites in view' }}
        summary={list.length ? `${list.length} snow sites in view, ${rows.length} with snow on the ground.` : null}
        note="Snow water at each site; colors compare it with normal for the date. Click a bar to see the whole season."
        rows={rows}
        unit={imperial ? ' in' : ' mm'}
        colors={colors}
        onSelect={onSelect}
        kind="snow"
      />
    );
  }
  if (layer === 'alerts') {
    const types = statuses.alerts?.types ?? [];
    const rows = types.slice(0, 12).map((t) => ({ key: t.type, name: short(t.type, 30), value: t.count, color: t.color ?? alertColor(t.type), detail: `${t.count} area${t.count === 1 ? '' : 's'}` }));
    return (
      <Bars
        title="Alerts"
        lead={{ value: String(types.reduce((a, t) => a + t.count, 0)), label: 'alert areas in view' }}
        summary={types.length ? `${types.reduce((a, t) => a + t.count, 0)} alert areas of ${types.length} kinds.` : null}
        note="Warnings first, then watches and advisories. Click inside an alert on the map to read it."
        rows={rows}
        unit=""
        colors={colors}
      />
    );
  }
  return null;
}

export function QuakeChart({ statuses, bounds, colors, onSelect }) {
  const list = (statuses.quakes?.items ?? []).filter((q) => inView(q, bounds));
  const rows = list
    .map((q) => ({ t: q.time, mag: q.mag, size: Math.min(14, Math.max(3, quakeRadius(q.mag) * 0.7)), color: quakeAge(q.time).color, item: q }))
    .sort((a, b) => a.t - b.t);
  const big = list.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);
  return (
    <Frame
      title="Earthquakes"
      summary={list.length ? `${list.length} quakes in view. Strongest: magnitude ${big.mag.toFixed(1)}, ${big.place}.` : 'No quakes in view this week.'}
      note="Each dot is a quake, placed by time and magnitude. Click one for details."
    >
      {rows.length > 0 && (
        <Chart
          title="Earthquakes in view over the past week, by time and magnitude"
          rows={rows}
          height={CHART_HEIGHT}
          colors={colors}
          x={{ type: 'time', key: 't', label: 'Time', tick: longDay, format: (r) => `${dayHour(r.t)}, ${r.item.place}`, minGap: 56 }}
          y={{ min: 0, max: (hi) => Math.ceil(hi + 0.5) }}
          series={[{ key: 'mag', label: 'Magnitude', type: 'points', color: colors.ember, colorOf: (r) => r.color, sizeOf: (r) => r.size, format: (v) => `M${v.toFixed(1)}` }]}
          onSelect={onSelect ? (i) => rows[i] && onSelect({ kind: 'quake', item: rows[i].item }) : undefined}
        />
      )}
    </Frame>
  );
}


const inViewLatLon = (r, b) => !b || (r.lat >= b.south && r.lat <= b.north && r.lon >= b.west && r.lon <= b.east);

export function ReportsChart({ reports, bounds }) {
  const list = (reports ?? []).filter((r) => inViewLatLon(r, bounds));
  const counts = Object.entries(REPORT_KINDS)
    .map(([k, v]) => ({ key: k, name: v.label, value: list.filter((r) => r.kind === k).length, color: v.color }))
    .filter((r) => r.value)
    .sort((a, b) => b.value - a.value);
  const latest = list[0];
  return (
    <Bars
      title="Storm reports"
      lead={{ value: String(list.length), label: 'reports in view, last 24 hours' }}
      summary={latest ? `Latest: ${latest.event.toLowerCase()} near ${latest.place}, ${ago(latest.time)}.` : null}
      note="Preliminary reports from spotters, emergency managers and NWS offices. Tap a dot on the map for the details."
      rows={counts}
      unit=""
    />
  );
}
