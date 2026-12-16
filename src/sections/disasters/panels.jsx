// The building blocks of the Disasters page, one per hazard.
import { useAsync } from '../../hooks/useAsync.js';
import { getQuakes, quakeAge } from '../../api/quakes.js';
import { getFloodGauges, getRiverGauges, FLOOD_BY_STATUS, FLOW_CLASSES } from '../../api/water.js';
import { droughtAt } from '../../api/point.js';
import { DROUGHT_LEVELS } from '../../api/drought.js';
import { EONET_CATEGORIES, EONET_FOR_HAZARD, getEonetEvents } from '../../api/eonet.js';
import { alertColor } from '../../api/alerts.js';
import { alertsFor } from '../../lib/hazardWords.js';
import { PREPAREDNESS } from '../../lib/preparedness.js';
import { haversineKm } from '../../lib/geo.js';
import { getTropicalStorms, stormLabel, windText } from '../../api/tropical.js';
import { compass } from '../../utils/format.js';

const LEVEL_TEXT = { high: 'Major risk here', medium: 'Some risk here', low: 'Unlikely here' };
const distance = (km, imperial) => (imperial ? `${Math.round(km * 0.621).toLocaleString()} mi` : `${Math.round(km).toLocaleString()} km`);
const ago = (ms) => {
  const h = Math.round((Date.now() - ms) / 3.6e6);
  if (h < 1) return 'just now';
  if (h < 48) return `${h} hr ago`;
  return `${Math.round(h / 24)} days ago`;
};
const until = (s) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
};

/** Section heading with how much this hazard matters here, and a map link. */
export function HazardHeader({ hazard, onOpenMap }) {
  return (
    <header className="hazard-head">
      <h2>{hazard.label}</h2>
      <span className={`hazard-level level-${hazard.level}`}>{LEVEL_TEXT[hazard.level]}</span>
      <p className="aside">{hazard.why}.</p>
      {hazard.layer && (
        <button type="button" className="link-button" onClick={() => onOpenMap?.(hazard.layer)}>
          See it on the map
        </button>
      )}
    </header>
  );
}

/** Active official alerts for one hazard, with full text. */
export function HazardAlerts({ alerts, hazardId, place, region, label }) {
  const list = alertsFor(alerts.data, hazardId);
  if (!list.length) {
    if (!region.coverage.nwsAlerts) return null;
    if (alerts.loading) return null;
    return <p className="hazard-quiet">No active {label.toLowerCase()} alerts for {place.name}.</p>;
  }
  return (
    <div className="alerts-banner">
      {list.map((a) => (
        <details key={a.id ?? a.headline} className="alert-item" style={{ '--alert': alertColor(a.event) }} open={list.length === 1}>
          <summary>
            <strong>{a.event}</strong>
            {until(a.ends ?? a.expires) && <span> until {until(a.ends ?? a.expires)}</span>}
          </summary>
          {a.headline && <p className="alert-headline">{a.headline}</p>}
          {a.description && <p className="alert-text">{a.description}</p>}
          {a.instruction && <p className="alert-text alert-instruction">{a.instruction}</p>}
        </details>
      ))}
    </div>
  );
}

/** What to do, briefly, with the official guide. */
export function Preparedness({ hazardId }) {
  const prep = PREPAREDNESS[hazardId];
  if (!prep) return null;
  return (
    <details className="prep">
      <summary>How to prepare</summary>
      <ul>
        {prep.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <p className="aside">
        <a href={prep.link} target="_blank" rel="noreferrer">
          Full guide on Ready.gov
        </a>
        . Outside the US, follow your national or local emergency agency.
      </p>
    </details>
  );
}

/**
 * Invisible stand-ins shaped like the event list, so the page below doesn't
 * jump when the real rows arrive.
 */
function ReservedRows({ rows }) {
  return (
    <ol className="event-list reserved" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i}>
          <button type="button" tabIndex={-1} disabled>
            <span className="event-mag">0.0</span>
            <span className="event-name">&nbsp;</span>
            <span className="aside">&nbsp;</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Recent earthquakes within 500 km, plus the strongest anywhere this week. */
export function EarthquakePanel({ place, units, onOpenMap }) {
  const imperial = units === 'imperial';
  const quakes = useAsync(() => getQuakes(), []);
  const all = quakes.data ?? [];
  const near = all
    .map((q) => ({ ...q, distanceKm: haversineKm(place.latitude, place.longitude, q.latitude, q.longitude) }))
    .filter((q) => q.distanceKm <= 500)
    .sort((a, b) => b.time - a.time);
  const strongestHere = near.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);
  const strongestWorld = all.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);

  return (
    <div className="hazard-body">
      {quakes.loading && (
        <>
          <p className="status history-lead">Checking the USGS feed…</p>
          <ReservedRows rows={10} />
        </>
      )}
      {quakes.error && <p className="aside">Earthquake data is unavailable right now.</p>}
      {quakes.data && (
        <p className="history-lead">
          {near.length
            ? `${near.length} earthquake${near.length === 1 ? '' : 's'} within ${imperial ? '310 mi' : '500 km'} this week; the strongest was magnitude ${strongestHere.mag.toFixed(1)}, ${strongestHere.place}.`
            : `No earthquakes within ${imperial ? '310 mi' : '500 km'} this week.`}{' '}
          {strongestWorld && `Strongest worldwide: M${strongestWorld.mag.toFixed(1)}, ${strongestWorld.place}.`}
        </p>
      )}
      {near.length > 0 && (
        <ol className="event-list">
          {near.slice(0, 10).map((q) => (
            <li key={q.id}>
              <button type="button" onClick={() => onOpenMap?.('quakes')}>
                <span className="event-mag" style={{ '--dot': quakeAge(q.time).color }}>
                  {q.mag.toFixed(1)}
                </span>
                <span className="event-name">{q.place}</span>
                <span className="aside">
                  {distance(q.distanceKm, imperial)} away, {ago(q.time)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Flood forecasts and river levels nearby (US), plus flood alerts above. */
export function FloodPanel({ place, units, region }) {
  const lat = place.latitude;
  const lon = place.longitude;
  const forecasts = useAsync(
    () => (region.coverage.riverGauges ? getFloodGauges({ south: lat - 1.2, north: lat + 1.2, west: lon - 1.5, east: lon + 1.5 }) : Promise.resolve(null)),
    [lat, lon, region.coverage.riverGauges]
  );
  const rivers = useAsync(
    () => (region.coverage.riverGauges ? getRiverGauges({ south: lat - 0.6, north: lat + 0.6, west: lon - 0.8, east: lon + 0.8 }).catch(() => null) : Promise.resolve(null)),
    [lat, lon, region.coverage.riverGauges]
  );
  if (!region.coverage.riverGauges) return <p className="aside">River gauges and flood forecasts cover the United States for now.</p>;

  const flooding = (forecasts.data ?? []).filter((g) => g.status !== 'no_flooding');
  const counts = {};
  for (const g of rivers.data?.gauges ?? []) counts[g.status] = (counts[g.status] ?? 0) + 1;
  const high = (counts['much-above'] ?? 0) + (counts.above ?? 0);

  return (
    <div className="hazard-body">
      {forecasts.loading && <p className="status">Checking river forecasts…</p>}
      {forecasts.data && (
        <p className="history-lead">
          {flooding.length
            ? `${flooding.length} river forecast point${flooding.length === 1 ? '' : 's'} nearby expect high water.`
            : `No flooding forecast at the ${forecasts.data.length} river forecast points nearby.`}
          {rivers.data?.gauges?.length ? ` ${high} of ${rivers.data.gauges.length} stream gauges are running above normal for the date.` : ''}
        </p>
      )}
      {flooding.length > 0 && (
        <ol className="event-list">
          {flooding.slice(0, 8).map((g) => (
            <li key={g.id}>
              <span className="event-mag" style={{ '--dot': FLOOD_BY_STATUS[g.status]?.color }} aria-hidden="true">
                ●
              </span>
              <span className="event-name">
                {g.name}
                {g.river ? ` on ${g.river}` : ''}
              </span>
              <span className="aside">{FLOOD_BY_STATUS[g.status]?.label}</span>
            </li>
          ))}
        </ol>
      )}
      {rivers.data?.gauges?.length > 0 && (
        <ul className="legend">
          {FLOW_CLASSES.filter((c) => counts[c.id]).map((c) => (
            <li key={c.id}>
              <span className="key-swatch" style={{ background: c.color, borderRadius: '50%' }} />
              {counts[c.id]} {c.label.toLowerCase()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** This week's US Drought Monitor class at the place. */
export function DroughtPanel({ place, region }) {
  const level = useAsync(() => (region.coverage.droughtMonitor ? droughtAt(place.latitude, place.longitude).catch(() => null) : Promise.resolve(null)), [
    place.latitude,
    place.longitude,
  ]);
  if (!region.coverage.droughtMonitor) return <p className="aside">The drought map covers the United States for now.</p>;
  const d = level.data;
  return (
    <div className="hazard-body">
      {level.loading && <p className="status">Checking this week’s drought map…</p>}
      {d !== null && d !== undefined && (
        <p className="history-lead">
          {d < 0 ? `${place.name} isn’t in drought this week.` : `${place.name} is in ${DROUGHT_LEVELS[d].label.toLowerCase()} this week.`} The Drought layer on
          the map charts your county’s history back to 2000.
        </p>
      )}
    </div>
  );
}

/** NASA's open natural events near the place for one hazard (any country). */
export function NearbyEvents({ place, units, hazardId, events, radiusKm = 1500 }) {
  const cats = EONET_FOR_HAZARD[hazardId];
  if (!cats || !events) return null;
  const imperial = units === 'imperial';
  const near = events
    .filter((e) => cats.includes(e.category))
    .map((e) => ({ ...e, distanceKm: haversineKm(place.latitude, place.longitude, e.latitude, e.longitude) }))
    .filter((e) => e.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 6);
  if (!near.length) return null;
  return (
    <div className="hazard-body">
      <h3>Tracked by NASA nearby</h3>
      <ul className="event-list">
        {near.map((e) => (
          <li key={e.id}>
            <span className="event-name">
              {e.url ? (
                <a href={e.url} target="_blank" rel="noreferrer">
                  {e.title}
                </a>
              ) : (
                e.title
              )}
            </span>
            <span className="aside">
              {distance(e.distanceKm, imperial)} away{e.magnitude ? `, ${e.magnitude}` : ''}, updated {ago(Date.parse(e.date))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Everything NASA is tracking worldwide right now, by kind. */
export function WorldEvents({ events, error, loading }) {
  if (loading) return <p className="status">Loading NASA’s world events…</p>;
  if (error) return <p className="aside">The world events feed is unavailable right now.</p>;
  if (!events?.length) return null;
  const counts = {};
  for (const e of events) counts[e.category] = (counts[e.category] ?? 0) + 1;
  const latest = [...events].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 8);
  return (
    <section className="hazard-section" aria-label="Around the world">
      <header className="hazard-head">
        <h2>Around the world</h2>
        <p className="aside">Natural events NASA is tracking right now, from its Earth Observatory Natural Event Tracker.</p>
      </header>
      <ul className="hazard-chips">
        {Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([cat, n]) => (
            <li key={cat} className="hazard-chip static">
              {EONET_CATEGORIES[cat] ?? cat}: {n}
            </li>
          ))}
      </ul>
      <ul className="event-list">
        {latest.map((e) => (
          <li key={e.id}>
            <span className="event-name">
              {e.url ? (
                <a href={e.url} target="_blank" rel="noreferrer">
                  {e.title}
                </a>
              ) : (
                e.title
              )}
            </span>
            <span className="aside">
              {e.categoryLabel}, updated {ago(Date.parse(e.date))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** NASA's open events, loaded once for the whole page. */
export function useEonet() {
  return useAsync(() => getEonetEvents(), []);
}

/** Active hurricanes and tropical storms (NHC), nearest first, with the official cone. */
export function HurricanePanel({ place, units, region }) {
  const imperial = units === 'imperial';
  const storms = useAsync(() => getTropicalStorms().catch((e) => Promise.reject(e)), []);
  const list = (storms.data?.storms ?? [])
    .map((s) => ({ ...s, distanceKm: haversineKm(place.latitude, place.longitude, s.latitude, s.longitude) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    <div className="hazard-body">
      {storms.loading && <p className="status">Checking the National Hurricane Center…</p>}
      {storms.error && <p className="aside">The hurricane feed is unavailable right now.</p>}
      {storms.data && !list.length && (
        <p className="history-lead">
          No active storms in the Atlantic or eastern Pacific right now. Typhoons and cyclones in other oceans appear under
          Tracked by NASA nearby.
        </p>
      )}
      {list.length > 0 && (
        <ul className="storm-cards">
          {list.map((s) => (
            <li key={s.id} className="storm-card">
              <div className="storm-card-head">
                <strong>{s.name}</strong> <span className="aside">{stormLabel(s)}</span>
              </div>
              <p>
                Winds {windText(s.intensityKt, imperial)}
                {s.pressureMb ? `, pressure ${s.pressureMb} mb` : ''}
                {Number.isFinite(s.movementDir) ? `, moving ${compass(s.movementDir)}` : ''}. About{' '}
                {imperial ? `${Math.round(s.distanceKm * 0.621).toLocaleString()} miles` : `${Math.round(s.distanceKm).toLocaleString()} km`} from{' '}
                {place.name}.
              </p>
              {s.coneImage && (
                <img
                  className="storm-cone"
                  src={s.coneImage}
                  alt={`National Hurricane Center forecast cone for ${s.name}`}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
              )}
              <p className="aside">
                {s.advisoryUrl && (
                  <a href={s.advisoryUrl} target="_blank" rel="noreferrer">
                    Latest advisory
                  </a>
                )}
                {s.advisoryUrl && s.graphicsUrl && ' · '}
                {s.graphicsUrl && (
                  <a href={s.graphicsUrl} target="_blank" rel="noreferrer">
                    All forecast graphics
                  </a>
                )}
                {s.lastUpdate ? ` Updated ${new Date(s.lastUpdate).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="aside">From the National Hurricane Center. The cone shows where the center may go; impacts often reach well outside it.</p>
    </div>
  );
}
