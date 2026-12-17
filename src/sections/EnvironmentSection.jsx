import AirView from './environment/AirView.jsx';
import WaterView from './environment/WaterView.jsx';
import OceanView from './environment/OceanView.jsx';
import ClimateView from './environment/ClimateView.jsx';
import ExplainersView from './environment/ExplainersView.jsx';
import EnvOverview from '../components/environment/EnvOverview.jsx';
import ViewBoundary from '../components/ViewBoundary.jsx';
import { usePersistentState } from '../hooks/usePersistentState.js';
import { scrollBehavior } from '../lib/motion.js';

const VIEWS = [
  { id: 'air', label: 'Air', glyph: '≋' },
  { id: 'water', label: 'Water', glyph: '∿' },
  { id: 'ocean', label: 'Ocean', glyph: '≈' },
  { id: 'climate', label: 'Climate', glyph: '◐' },
  { id: 'explainers', label: 'How it works', glyph: '✧' },
];

/**
 * Environment: the place at a glance, then Air, Water, Ocean and Climate, each
 * told as what is, what will be and what was. Each view has its own error
 * boundary, so one failing data source can't blank the page.
 */
export default function EnvironmentSection({ place, units, weather, colors, region, onOpenMap }) {
  const [view, setView] = usePersistentState('environment-view', 'air');
  const common = { place, units, colors, region, onOpenMap };
  const current = VIEWS.find((v) => v.id === view) ?? VIEWS[0];
  const choose = (id) => {
    setView(id);
    document.getElementById('env-views')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };

  return (
    <section className="environment" aria-label="Environment">
      <ViewBoundary name="overview" resetKey={`${place.latitude},${place.longitude}`}>
        <EnvOverview place={place} units={units} weather={weather} region={region} onView={choose} />
      </ViewBoundary>

      <div id="env-views" className="segmented segmented-wrap env-tabs" role="group" aria-label="Environment view">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={current.id === v.id} onClick={() => setView(v.id)}>
            <span aria-hidden="true">{v.glyph}</span> {v.label}
          </button>
        ))}
      </div>

      <ViewBoundary key={current.id} name={`${current.label} view`} resetKey={`${place.latitude},${place.longitude},${units}`}>
        {current.id === 'air' && <AirView {...common} airNow={weather?.airNow} />}
        {current.id === 'water' && <WaterView {...common} />}
        {current.id === 'ocean' && <OceanView {...common} />}
        {current.id === 'climate' && <ClimateView place={place} units={units} weather={weather} colors={colors} />}
        {current.id === 'explainers' && <ExplainersView place={place} region={region} />}
      </ViewBoundary>
    </section>
  );
}
