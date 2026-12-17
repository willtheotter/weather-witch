import { useAsync } from '../hooks/useAsync.js';
// The point lookups pull in the fire, water and drought adapters; loading them
// after first paint keeps them out of the first page's download.
const point = () => import('../api/point.js');
import { DROUGHT_LEVELS } from '../api/drought.js';
import { FLOW_CLASSES } from '../api/water.js';
import { aqiLevel } from '../api/air.js';
import { round } from '../utils/format.js';
import { ALERT_WORDS } from '../lib/hazardWords.js';

const FLOW = Object.fromEntries(FLOW_CLASSES.map((c) => [c.id, c]));
const distance = (km, imperial) => (imperial ? `${Math.round(km * 0.621)} mi` : `${Math.round(km)} km`);

function Tile({ title, value, sub, tone = 'calm', onOpen, loading, hint }) {
  return (
    <li>
      {/* The name is the visible text (so voice control can say what it sees), plus a hint. */}
      <button type="button" className={`hazard-tile tone-${tone}`} onClick={onOpen}>
        <span className="hazard-title">{title}</span>
        <span className="visually-hidden">: </span>
        <strong className="hazard-value">
          {loading ? (
            <>
              <span aria-hidden="true">…</span>
              <span className="visually-hidden">loading</span>
            </>
          ) : (
            value
          )}
        </strong>
        {/* Always present, so a tile keeps its height when its value arrives. */}
        <span className="hazard-sub">{sub || '\u00a0'}</span>
        <span className="visually-hidden">. {hint}</span>
      </button>
    </li>
  );
}

/**
 * At-a-glance status for the hazards that matter in this region, plus air
 * quality everywhere. A tile jumps to that hazard's section when `onJump`
 * knows it (returns true), and otherwise opens the matching map layer.
 */
export default function HazardTiles({ place, region, weather, units, onOpenMap, onJump, hasSection = () => false }) {
  const imperial = units === 'imperial';
  const lat = place.latitude;
  const lon = place.longitude;
  const deps = [lat, lon];
  const wants = new Set(region.hazards.filter((h) => h.level !== 'low').map((h) => h.id));

  const air = useAsync(() => point().then((m) => m.modeledAir(lat, lon)).catch(() => null), deps);
  const fire = useAsync(() => (wants.has('wildfire') ? point().then((m) => m.nearestFire(lat, lon)).catch(() => null) : Promise.resolve(null)), [...deps, wants.has('wildfire')]);
  const quakes = useAsync(() => point().then((m) => m.quakesNear(lat, lon)).catch(() => null), deps);
  const gauge = useAsync(() => (wants.has('flood') ? point().then((m) => m.nearestGauge(lat, lon)).catch(() => null) : Promise.resolve(null)), [...deps, wants.has('flood')]);
  const drought = useAsync(() => (wants.has('drought') ? point().then((m) => m.droughtAt(lat, lon)).catch(() => null) : Promise.resolve(null)), [...deps, wants.has('drought')]);
  const snow = useAsync(() => (wants.has('winter') ? point().then((m) => m.nearestSnowSite(lat, lon)).catch(() => null) : Promise.resolve(null)), [...deps, wants.has('winter')]);

  const alerts = weather.alerts.data ?? [];
  const activeAlert = (id) => alerts.find((a) => ALERT_WORDS[id]?.test(a.event ?? ''));
  const tiles = [];

  // Air quality: everywhere.
  const level = air.data && aqiLevel(air.data.aqi);
  tiles.push({
    key: 'air',
    title: 'Air quality',
    value: air.data ? `AQI ${round(air.data.aqi)}` : air.loading ? null : 'Unavailable',
    sub: level?.label,
    tone: !air.data ? 'calm' : air.data.aqi > 100 ? 'alert' : air.data.aqi > 50 ? 'watch' : 'calm',
    layer: 'smoke',
    loading: air.loading,
  });

  for (const h of region.hazards) {
    if (h.level === 'low' || tiles.length >= 6) continue;
    const alert = activeAlert(h.id);
    if (h.id === 'wildfire') {
      const f = fire.data;
      tiles.push({
        key: h.id,
        title: 'Wildfire',
        value: alert ? alert.event : f ? `${distance(f.distanceKm, imperial)} away` : region.coverage.firePerimeters ? 'None nearby' : 'See disasters',
        sub: alert ? 'Active alert' : f ? `${f.name}${f.acres ? `, ${Math.round(f.acres).toLocaleString()} acres` : ''}` : region.coverage.firePerimeters ? `No active fires within ${imperial ? '155 mi' : '250 km'}` : null,
        tone: alert || (f && f.distanceKm < 40) ? 'alert' : f && f.distanceKm < 120 ? 'watch' : 'calm',
        layer: 'fires',
        loading: fire.loading,
      });
    } else if (h.id === 'quakes') {
      const q = quakes.data;
      const big = q?.strongest;
      tiles.push({
        key: h.id,
        title: 'Earthquakes',
        value: q ? (q.count ? `${q.count} this week` : 'Quiet this week') : null,
        sub: big ? `Strongest M${big.mag.toFixed(1)}, ${distance(big.distanceKm, imperial)} away` : null,
        tone: big && big.mag >= 5 && big.distanceKm < 150 ? 'alert' : big && big.mag >= 4 && big.distanceKm < 100 ? 'watch' : 'calm',
        layer: 'quakes',
        loading: quakes.loading,
      });
    } else if (h.id === 'flood') {
      const g = gauge.data;
      const status = g && FLOW[g.status];
      tiles.push({
        key: h.id,
        title: 'Rivers and floods',
        value: alert ? alert.event : status ? status.label : region.coverage.riverGauges ? 'No gauge nearby' : 'See disasters',
        sub: alert ? 'Active alert' : g ? g.name : null,
        tone: alert ? 'alert' : g?.status === 'much-above' ? 'watch' : 'calm',
        layer: 'water',
        loading: gauge.loading,
      });
    } else if (h.id === 'drought') {
      const d = drought.data;
      tiles.push({
        key: h.id,
        title: 'Drought',
        value: d === null || d === undefined ? (region.coverage.droughtMonitor ? null : 'US only for now') : d < 0 ? 'None' : DROUGHT_LEVELS[d]?.label,
        sub: d >= 0 ? 'US Drought Monitor, this week' : null,
        tone: d >= 3 ? 'alert' : d >= 1 ? 'watch' : 'calm',
        layer: 'drought',
        loading: drought.loading,
      });
    } else if (h.id === 'heat') {
      const pct = weather.context?.percentile;
      const high = weather.forecast.data?.daily?.temperature_2m_max?.[0];
      tiles.push({
        key: h.id,
        title: 'Heat',
        value: alert ? alert.event : Number.isFinite(high) ? `High ${round(high)}°` : null,
        sub: alert ? 'Active alert' : Number.isFinite(pct) ? `Warmer than ${round(pct)}% of days this time of year` : null,
        tone: alert ? 'alert' : pct >= 95 ? 'watch' : 'calm',
        layer: 'temperature',
        loading: weather.forecast.loading,
      });
    } else if (h.id === 'winter') {
      const s = snow.data;
      tiles.push({
        key: h.id,
        title: 'Snow and ice',
        value: alert ? alert.event : s ? `${imperial ? s.sweIn.toFixed(1) + ' in' : Math.round(s.sweIn * 25.4) + ' mm'} snow water` : 'No snow site nearby',
        sub: alert ? 'Active alert' : s ? `${s.name}${s.percentOfMedian !== null ? `, ${Math.round(s.percentOfMedian)}% of normal` : ''}` : null,
        tone: alert ? 'alert' : 'calm',
        layer: s ? 'snowpack' : 'snow',
        loading: snow.loading,
      });
    } else {
      // Hurricanes, tornadoes, tsunamis, volcanoes: what alerts say right now.
      tiles.push({
        key: h.id,
        title: h.label,
        value: alert ? alert.event : region.coverage.nwsAlerts ? 'No active alerts' : 'Watch zone',
        sub: alert ? 'Active alert' : h.why,
        tone: alert ? 'alert' : 'calm',
        layer: h.layer,
      });
    }
  }

  return (
    <section className="hazard-check" aria-label="Hazard check">
      <div className="region-card">
        <h2>Hazard check</h2>
        <p className="aside">
          {region.label}. Watching for {region.top.length ? region.top.map((h) => h.label.toLowerCase()).join(', ') : 'everyday weather'}
          {region.elevation !== null ? `, at ${imperial ? `${Math.round(region.elevation * 3.281).toLocaleString()} ft` : `${Math.round(region.elevation)} m`}` : ''}.
        </p>
      </div>
      <ul className="hazard-tiles">
        {tiles.map(({ key, ...t }) => (
          <Tile
            key={key}
            {...t}
            hint={hasSection(key) ? 'Jump to details.' : 'Open on the map.'}
            onOpen={() => (hasSection(key) ? onJump(key) : onOpenMap?.(t.layer))}
          />
        ))}
      </ul>
    </section>
  );
}
