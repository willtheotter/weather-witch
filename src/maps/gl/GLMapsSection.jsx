// The MapLibre Maps page, built alongside the Leaflet one until it replaces it.
// Try it with localStorage["ww.gl"] = "1" while it is in progress.
import { useMemo, useState } from 'react';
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
import GridOverlay, { gridFrames, useGridData } from './GridOverlay.jsx';
import { FireIncidents, QuakeLayer, SnowpackLayer, WaterLayer } from './PointLayers.jsx';
import { CityTemps, CloudsLayer, NightShade, SavedPlaces, satelliteFor } from './Overlays.jsx';
import { UNIT_SYSTEMS } from '../../config.js';

const LAYERS = [
  ['rain', 'Rain'],
  ['wind', 'Wind'],
  ['temperature', 'Temperature'],
  ['clouds', 'Clouds'],
  ['alerts', 'Alerts'],
  ['smoke', 'Smoke'],
  ['fireDanger', 'Fire danger'],
  ['snow', 'Snow depth'],
  ['sst', 'Sea temperature'],
  ['waves', 'Waves'],
  ['water', 'Water'],
  ['snowpack', 'Snowpack'],
  ['quakes', 'Earthquakes'],
  ['fires', 'Fires'],
  ['drought', 'Drought'],
  ['air', 'Air monitors'],
];

export default function GLMapsSection({ place, theme, units = 'imperial', savedPlaces = [], onPlace }) {
  const imperial = UNIT_SYSTEMS[units]?.precip === 'in';
  const tone = theme === 'light' ? 'light' : 'dark';
  const [layer, setLayer] = useState('rain');
  const [view, setView] = useState(null);
  const [selection, setSelection] = useState(null);
  const [windStatus, setWindStatus] = useState(null);
  const [terrain, setTerrain] = useState(false);
  const [night, setNight] = useState(false);

  const radar = useRadarFrames(view, layer === 'rain');
  const frames = radar.frames ?? [];
  const nowIndex = Math.max(
    frames.findIndex((f) => f.kind === 'now'),
    0
  );
  const play = usePlayback(frames.length, { startAt: nowIndex });
  const gridKind = GRID_LAYERS.has(layer) ? layer : null;
  const gridData = useGridData(gridKind, view, Boolean(gridKind));
  const hours = useMemo(() => gridFrames(gridData.data?.times), [gridData.data]);
  const hourPlay = usePlayback(hours.length, { startAt: Math.max(hours.findIndex((f) => f.kind === 'now'), 0) });
  const drought = useAsync(() => (layer === 'drought' ? getDroughtMap() : Promise.resolve(null)), [layer === 'drought']);
  const perimeters = useAsync(() => (layer === 'fires' ? getFirePerimeters() : Promise.resolve(null)), [layer === 'fires']);

  const status = mapStatus(layer, { radar, wind: windStatus, grid: gridData, terrain });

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
        <div className="chips" role="group" aria-label="Map options">
          <button type="button" className="chip" aria-pressed={night} onClick={() => setNight((n) => !n)}>
            Night
          </button>
          <button type="button" className="chip" aria-pressed={terrain} onClick={() => setTerrain((t) => !t)}>
            3D terrain
          </button>
        </div>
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
        {gridKind && <GridOverlay key={gridKind} kind={gridKind} grid={gridData.grid} data={gridData.data} frame={hourPlay.index} />}
        {layer === 'clouds' && <CloudsLayer satellite={satelliteFor(view?.lon ?? place.longitude)} />}
        {night && <NightShade />}
        {layer === 'temperature' && <CityTemps units={units} time={hours[hourPlay.index]?.time} />}
        {layer === 'quakes' && <QuakeLayer imperial={imperial} onSelect={setSelection} selectedId={selection?.item?.id} />}
        {layer === 'snowpack' && <SnowpackLayer imperial={imperial} onSelect={setSelection} selectedId={selection?.item?.id} />}
        {layer === 'water' && <WaterLayer view={view} show={WATER_ALL} imperial={imperial} onSelect={setSelection} selectedId={selection?.item?.id} />}
        {savedPlaces.length > 0 && <SavedPlaces places={savedPlaces} units={units} current={place} onPlace={onPlace} />}
        {layer === 'wind' && <WindLayer onStatus={setWindStatus} />}
        {layer === 'alerts' && <AlertLayer view={view} />}
        {layer === 'fires' && (
          <>
            <FirePerimeters data={perimeters.data} onSelect={setSelection} />
            <Hotspots view={view} />
            <FireIncidents view={view} units={units} onSelect={setSelection} selectedId={selection?.item?.id} />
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
        {gridKind && hours.length > 1 && (
          <MapPanel position="bottom">
            <TimeSlider frames={hours} index={hourPlay.index} onIndex={hourPlay.setIndex} playing={hourPlay.playing} onPlaying={hourPlay.setPlaying} what={layerName(gridKind)} nowText="now" />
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
const WATER_ALL = { reservoirs: true, rivers: true, floods: true };
const GRID_LAYERS = new Set(['temperature', 'smoke', 'fireDanger', 'snow', 'sst', 'waves']);
const layerName = (id) => Object.fromEntries(LAYERS)[id] ?? id;

export function mapStatus(layer, { radar, wind, grid, terrain } = {}) {
  const name = layerName(layer);
  let detail = '';
  if (layer === 'rain') detail = radar?.error ? "Radar couldn't load." : radar?.frames ? 'Use the time slider to move through the loop.' : 'Loading radar.';
  if (GRID_LAYERS.has(layer)) detail = grid?.error ? `${name} couldn't load.` : grid?.data ? 'Use the time slider to move through the next 24 hours.' : `Loading ${name.toLowerCase()}.`;
  if (layer === 'wind') detail = wind?.error ? "Wind couldn't load." : wind?.valid ? `Wind for ${whenText(wind.valid)}.` : 'Loading wind.';
  return `${name} layer.${detail ? ` ${detail}` : ''}${terrain ? ' 3D terrain on.' : ''}`;
}
