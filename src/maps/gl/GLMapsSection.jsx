// The MapLibre Maps page, built alongside the Leaflet one until it replaces it.
// Try it with localStorage["ww.gl"] = "1" while it is in progress.
import { useState } from 'react';
import { getDroughtMap } from '../../api/drought.js';
import { getFirePerimeters } from '../../api/fires.js';
import { useAsync } from '../../hooks/useAsync.js';
import GLMap from './GLMap.jsx';
import PlaceDot from './PlaceDot.jsx';
import RadarLayer, { useRadarFrames } from './RadarLayer.jsx';
import TimeSlider, { usePlayback } from './TimeSlider.jsx';
import AlertLayer from './AlertLayer.jsx';
import { FirePerimeters, Hotspots } from './FireLayer.jsx';
import DroughtLayer from './DroughtLayer.jsx';
import AirLayer from './AirLayer.jsx';
import WindLayer from './WindLayer.jsx';

const LAYERS = [
  ['rain', 'Rain'],
  ['wind', 'Wind'],
  ['alerts', 'Alerts'],
  ['fires', 'Fires'],
  ['drought', 'Drought'],
  ['air', 'Air monitors'],
];

export default function GLMapsSection({ place, theme }) {
  const tone = theme === 'light' ? 'light' : 'dark';
  const [layer, setLayer] = useState('rain');
  const [view, setView] = useState(null);
  const [selection, setSelection] = useState(null);
  const [windStatus, setWindStatus] = useState(null);

  const radar = useRadarFrames(view, layer === 'rain');
  const frames = radar.frames ?? [];
  const nowIndex = Math.max(
    frames.findIndex((f) => f.kind === 'now'),
    0
  );
  const play = usePlayback(frames.length, { startAt: nowIndex });
  const drought = useAsync(() => (layer === 'drought' ? getDroughtMap() : Promise.resolve(null)), [layer === 'drought']);
  const perimeters = useAsync(() => (layer === 'fires' ? getFirePerimeters() : Promise.resolve(null)), [layer === 'fires']);

  return (
    <section className="card maps-gl">
      <div className="chips" role="group" aria-label="Map layer">
        {LAYERS.map(([id, label]) => (
          <button key={id} type="button" className="chip" aria-pressed={layer === id} onClick={() => setLayer(id)}>
            {label}
          </button>
        ))}
      </div>
      <GLMap center={[place.latitude, place.longitude]} zoom={6} tone={tone} basemap="standard" onView={setView} label={`Map around ${place.name}`}>
        {layer === 'rain' && <RadarLayer frames={radar.frames} index={play.index} />}
        {layer === 'wind' && <WindLayer onStatus={setWindStatus} />}
        {layer === 'alerts' && <AlertLayer view={view} />}
        {layer === 'fires' && (
          <>
            <FirePerimeters data={perimeters.data} onSelect={setSelection} />
            <Hotspots view={view} />
          </>
        )}
        {layer === 'drought' && <DroughtLayer data={drought.data} />}
        {layer === 'air' && <AirLayer view={view} onSelect={setSelection} selectedId={selection?.item?.id} />}
        <PlaceDot place={place} tone={tone} />
        {layer === 'rain' && (
          <div className="map-panel map-panel-bottom">
            <TimeSlider frames={frames} index={play.index} onIndex={play.setIndex} playing={play.playing} onPlaying={play.setPlaying} what="Radar" />
          </div>
        )}
      </GLMap>
      {selection && <p className="aside">Selected: {selection.kind} {selection.item?.name}</p>}
      {layer === 'wind' && windStatus?.valid && <p className="aside">Wind for {new Date(windStatus.valid).toLocaleString()}</p>}
    </section>
  );
}
