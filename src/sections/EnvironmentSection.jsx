import { useState } from 'react';
import AirView from './environment/AirView.jsx';
import WaterView from './environment/WaterView.jsx';
import OceanView from './environment/OceanView.jsx';
import ClimateView from './environment/ClimateView.jsx';
import ExplainersView from './environment/ExplainersView.jsx';

const VIEWS = [
  { id: 'air', label: 'Air' },
  { id: 'water', label: 'Water' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'climate', label: 'Climate' },
  { id: 'explainers', label: 'How it works' },
];

export default function EnvironmentSection({ place, units, weather, colors }) {
  const [view, setView] = useState('air');
  return (
    <section className="environment" aria-label="Environment">
      <div className="segmented segmented-wrap" role="group" aria-label="Environment view">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {view === 'air' && <AirView place={place} colors={colors} />}
      {view === 'water' && <WaterView place={place} units={units} colors={colors} />}
      {view === 'ocean' && <OceanView place={place} units={units} colors={colors} />}
      {view === 'climate' && <ClimateView place={place} units={units} weather={weather} colors={colors} />}
      {view === 'explainers' && <ExplainersView />}
    </section>
  );
}
