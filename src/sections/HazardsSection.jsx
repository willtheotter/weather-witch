import FireSection from './FireSection.jsx';
import { Loading } from '../components/Status.jsx';
import HazardTiles from '../components/HazardTiles.jsx';
import {
  DroughtPanel,
  EarthquakePanel,
  FloodPanel,
  HazardAlerts,
  HazardHeader,
  HurricanePanel,
  NearbyEvents,
  Preparedness,
  WorldEvents,
  useEonet,
} from './disasters/panels.jsx';
import { scrollBehavior } from '../lib/motion.js';

const jump = (id) => document.getElementById(`hz-${id}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });

/**
 * Disasters: every hazard that matters in this region, most important
 * first. Each section has live alerts, current conditions, events NASA is
 * tracking nearby and how to prepare. Hazards that rarely affect this place
 * are folded away at the end.
 */
export default function HazardsSection({ region, onOpenMap, ...props }) {
  const { place, units, weather } = props;
  const eonet = useEonet();
  const main = region.hazards.filter((h) => h.level !== 'low');
  const rare = region.hazards.filter((h) => h.level === 'low');

  const body = (h) => {
    const common = { place, units, region, onOpenMap };
    return (
      <section key={h.id} id={`hz-${h.id}`} className="hazard-section" aria-label={h.label}>
        <HazardHeader hazard={h} onOpenMap={onOpenMap} />
        <HazardAlerts alerts={weather.alerts} hazardId={h.id} place={place} region={region} label={h.label} />
        {h.id === 'wildfire' && <FireSection {...props} />}
        {h.id === 'quakes' && <EarthquakePanel {...common} />}
        {h.id === 'flood' && <FloodPanel {...common} />}
        {h.id === 'hurricane' && <HurricanePanel {...common} />}
        {h.id === 'drought' && <DroughtPanel {...common} />}
        {h.id === 'heat' && <SignalNote weather={weather} ids={['heat']} />}
        {h.id === 'winter' && <SignalNote weather={weather} ids={['freeze', 'lake-effect']} />}
        <NearbyEvents place={place} units={units} hazardId={h.id} events={eonet.data} />
        <Preparedness hazardId={h.id} />
      </section>
    );
  };

  return (
    <div className="disasters">
      {/* The heading doesn't depend on the region, so it paints right away. */}
      <section className="hazards-intro" aria-label="Hazards for this region">
        <h2>Disasters near {place.name}</h2>
        {region.settled ? (
          <>
            <p className="aside">
              {region.label}: ordered by how much each one matters here. Tap a hazard to jump to it.
            </p>
            <ul className="hazard-chips">
              {main.map((h) => (
                <li key={h.id}>
                  <button type="button" className={`hazard-chip level-${h.level}`} onClick={() => jump(h.id)} title={h.why}>
                    {h.label}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          // Until the elevation lookup finishes, the ranking is a guess that
          // would reorder (and move everything) a moment later: hold the space.
          <div className="reserving">
            <Loading>Reading the land around {place.name}…</Loading>
          </div>
        )}
      </section>

      {region.settled && <HazardTiles place={place} region={region} weather={weather} units={units} onOpenMap={onOpenMap} />}

      {region.settled && main.map(body)}

      {region.settled && rare.length > 0 && (
        <details className="hazard-rare">
          <summary>Less likely here: {rare.map((h) => h.label.toLowerCase()).join(', ')}</summary>
          {rare.map(body)}
        </details>
      )}

      <WorldEvents events={eonet.data} error={eonet.error} loading={eonet.loading} />
    </div>
  );
}

/** Reuses the forecast signals (heat, freeze, lake-effect snow) where they apply. */
function SignalNote({ weather, ids }) {
  const hits = (weather.signals ?? []).filter((s) => ids.includes(s.id) && s.level !== 'none');
  if (!hits.length) return <p className="hazard-quiet">Nothing notable in the next few days.</p>;
  return (
    <div className="hazard-body">
      {hits.map((s) => (
        <p key={s.id} className="history-lead">
          <strong>{s.title}:</strong> {s.summary}
        </p>
      ))}
    </div>
  );
}
