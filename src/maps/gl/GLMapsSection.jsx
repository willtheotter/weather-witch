// The MapLibre Maps page, built alongside the Leaflet one until it replaces it.
// Try it with localStorage["ww.gl"] = "1" while it is in progress.
import { useState } from 'react';
import { getDroughtMap } from '../../api/drought.js';
import { getFirePerimeters } from '../../api/fires.js';
import { useAsync } from '../../hooks/useAsync.js';
import GLMap, { MapPanel } from './GLMap.jsx';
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
  const [terrain, setTerrain] = useState(false);

  const radar = useRadarFrames(view, layer === 'rain');
  const frames = radar.frames ?? [];
  const nowIndex = Math.max(
    frames.findIndex((f) => f.kind === 'now'),
    0
  );
  const play = usePlayback(frames.length, { startAt: nowIndex });
  const drought = useAsync(() => (layer === 'drought' ? getDroughtMap() : Promise.resolve(null)), [layer === 'drought']);
  const perimeters = useAsync(() => (layer === 'fires' ? getFirePerimeters() : Promise.resolve(null)), [layer === 'fires']);

  const status = mapStatus(layer, { radar, wind: windStatus, terrain });

  return (
    <section className="card maps-gl">
      <div className="map-controls">
        <div className="chips" role="group" aria-label="Map layer">
          {LAYERS.map(([id, label]) => (
            <button key={id} type="button" className="chip" aria-pressed={layer === id} onClick={() => setLayer(id)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="chip" aria-pressed={terrain} onClick={() => setTerrain((t) => !t)}>
          3D terrain
        </button>
      </div>
      <GLMap
        center={[place.latitude, place.longitude]}
        zoom={6}
        tone={tone}
        basemap="standard"
        terrain={terrain}
        relief={terrain}
        onView={setView}
        label={`Map around ${place.name}`}
        status={status}
      >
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
        {layer === 'rain' && frames.length > 1 && (
          <MapPanel position="bottom">
            <TimeSlider frames={frames} index={play.index} onIndex={play.setIndex} playing={play.playing} onPlaying={play.setPlaying} what="Radar" />
          </MapPanel>
        )}
      </GLMap>
      {selection && <p className="aside">Selected: {selection.kind} {selection.item?.name}</p>}
      {layer === 'wind' && windStatus?.valid && <p className="aside">Wind for {whenText(windStatus.valid)}</p>}
    </section>
  );
}

const whenText = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * One sentence for screen readers: the layer on show and, where it has one,
 * the time its data is for. The radar's frame time is the slider's to announce.
 */
export function mapStatus(layer, { radar, wind, terrain } = {}) {
  const name = Object.fromEntries(LAYERS)[layer] ?? layer;
  let detail = '';
  if (layer === 'rain') detail = radar?.error ? "Radar couldn't load." : radar?.frames ? 'Use the time slider to move through the loop.' : 'Loading radar.';
  if (layer === 'wind') detail = wind?.error ? "Wind couldn't load." : wind?.valid ? `Wind for ${whenText(wind.valid)}.` : 'Loading wind.';
  return `${name} layer.${detail ? ` ${detail}` : ''}${terrain ? ' 3D terrain on.' : ''}`;
}
