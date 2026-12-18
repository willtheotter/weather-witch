// The Maps page on MapLibre: layer picker, toolbar, the map with its time
// slider and legend, the details sheet and the chart below.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDroughtMap } from '../../api/drought.js';
import { getFirePerimeters } from '../../api/fires.js';
import { useAsync } from '../../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { setPalette } from '../../lib/colorScales.js';
import GLMap, { MapPanel, prefersReducedMotion } from './GLMap.jsx';
import GLLayer from './GLLayers.jsx';
import PlaceDot from './PlaceDot.jsx';
import { radarFrameReady, useRadarFrames } from './RadarLayer.jsx';
import TimeSlider, { usePlayback } from './TimeSlider.jsx';
import { gridFrames, useGridData } from './GridOverlay.jsx';
import { NightShade, SavedPlaces, satelliteFor } from './Overlays.jsx';
import { ProbeMark, SelectionHalo } from './Marks.jsx';
import LayerPanel from '../MapPanels.jsx';
import MapLegend from '../MapLegend.jsx';
import { SwipeHandle } from '../SwipeHandle.jsx';
import { useShortcuts } from '../useShortcuts.js';
import { useMapSetting } from '../useMapSetting.js';
import { readMapLink, writeMapLink } from '../useMapLink.js';
import { BASEMAPS, basemapById } from '../basemaps.js';
import { ALL_LAYERS, COMPARE_CHOICES, LAYER_GROUPS, NONE, isLayer, layerLabel } from '../layers.js';
import { CheckIcon, CompareIcon, CubeIcon, ExpandIcon, LinkIcon, OrbitIcon, RecenterIcon, ShrinkIcon } from '../icons.jsx';

const LayerChart = lazy(() => import('../LayerChart.jsx'));
const PointInspector = lazy(() => import('../PointInspector.jsx'));
const MapDetails = lazy(() => import('../MapDetails.jsx'));

// Forecast grids, by layer (the ocean layer's grid depends on its variable).
const GRID_LAYERS = new Set(['temperature', 'smoke', 'snow', 'fireDanger', 'ocean']);
// Layers drawn as pictures, which the opacity slider fades.
const FADES = new Set(['rain', 'wind', 'clouds', ...GRID_LAYERS]);
// Layers whose markers open a details card, for the hint.
const CLICKABLE = {
  water: 'a reservoir, river gauge or forecast ring',
  fires: 'a fire',
  quakes: 'an earthquake',
  air: 'a monitor',
  snowpack: 'a snow site',
};
const SHORTCUTS = [
  ['1–9, 0', 'Switch layers in the order shown'],
  ['[ and ]', 'Previous and next layer'],
  [', and .', 'Step through time'],
  ['Space', 'Play or pause'],
  ['Arrows, + and −', 'Pan and zoom (with the map focused)'],
  ['Esc', 'Close the open card or point'],
  ['R', 'Recenter on your place'],
  ['F', 'Full screen'],
  ['?', 'Show or hide this list'],
];
// Links keep Leaflet's zoom numbers (one higher than MapLibre's), so old links open the same view.
const LINK_ZOOM_OFFSET = 1;

const Loading = () => <p className="aside">Loading…</p>;
const nearestIndex = (times, target) => {
  let best = -1;
  for (let i = 0; i < times.length; i++) if (best < 0 || Math.abs(times[i] - target) < Math.abs(times[best] - target)) best = i;
  return best;
};

export default function GLMapsSection({ place, units = 'imperial', theme, colors = {}, savedPlaces = [], onPlace }) {
  const tone = theme === 'light' ? 'light' : 'dark';
  const imperial = UNIT_SYSTEMS[units]?.precip === 'in';

  // A shared link (?map=…) sets the first view; picking a new place resets it.
  const [link] = useState(readMapLink);
  const placeKey = `${place.latitude},${place.longitude}`;
  const [firstPlaceKey] = useState(placeKey);
  const linkView = link && Number.isFinite(link.lat) && placeKey === firstPlaceKey ? link : null;

  const [layer, setLayer] = useState(() => (link && isLayer(link.layer) ? link.layer : 'rain'));
  const [basemap, setBasemap] = useMapSetting('ww.map.basemap', 'standard', link && BASEMAPS.some((b) => b.id === link.style) ? link.style : undefined);
  const [relief, setRelief] = useMapSetting('ww.map.relief', false);
  const [night, setNight] = useMapSetting('ww.map.night', true);
  const [palette, setPaletteChoice] = useMapSetting('ww.map.palette', 'standard');
  setPalette(palette); // the shared color scales follow this choice
  const [opacity, setOpacity] = useMapSetting('ww.map.opacity', 0.85);
  const [water, setWater] = useMapSetting('ww.map.water', { reservoirs: true, rivers: true, floods: true, waterways: true });
  const [oceanVar, setOceanVar] = useMapSetting('ww.map.ocean', 'sst');
  const [showHelp, setShowHelp] = useState(false);
  const [compare, setCompare] = useState({ on: false, layer: 'satellite', ratio: 0.5 });
  const [threeD, setThreeD] = useState(false);
  const [exaggeration, setExaggeration] = useState(1.4);
  const [orbit, setOrbit] = useState(false);

  const [map, setMap] = useState(null);
  const [view, setView] = useState(null);
  const [probe, setProbe] = useState(null);
  const [selection, setSelection] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shellRef = useRef(null);

  // Status reports from layers, keyed by layer. Setters are stable per key.
  const [statuses, setStatuses] = useState({});
  const statusFor = useMemo(() => {
    const cache = {};
    return (key) => {
      cache[key] ??= (value) => setStatuses((s) => (s[key] === value ? s : { ...s, [key]: value }));
      return cache[key];
    };
  }, []);

  const style = basemapById(basemap);
  const compareLayer = compare.on && compare.layer !== layer ? compare.layer : null;
  const usesRain = layer === 'rain' || compareLayer === 'rain';
  const usesDrought = layer === 'drought' || compareLayer === 'drought';
  const usesFires = layer === 'fires' || compareLayer === 'fires';

  useEffect(() => {
    setProbe(null);
    setSelection(null);
  }, [placeKey]);
  useEffect(() => setSelection(null), [layer]);

  // ----- data shared by the layers and panels -----
  const radar = useRadarFrames(view, usesRain);
  const frames = useMemo(() => radar.frames ?? [], [radar.frames]);
  const nowFrame = Math.max(frames.findIndex((f) => f.kind === 'now'), 0);
  // RainViewer frames load within a request budget: playback waits for each.
  const radarReady = useCallback((i) => frames[0]?.source !== 'rainviewer' || radarFrameReady(frames[i]?.url), [frames]);
  const radarPlay = usePlayback(frames.length, { startAt: nowFrame, ready: radarReady });
  const drought = useAsync(() => (usesDrought ? getDroughtMap() : Promise.resolve(null)), [usesDrought]);
  const perimeters = useAsync(() => (usesFires ? getFirePerimeters() : Promise.resolve(null)), [usesFires]);

  const gridKind = GRID_LAYERS.has(layer) ? (layer === 'ocean' ? oceanVar : layer) : null;
  const grid = useGridData(gridKind, view, Boolean(gridKind));
  const compareKind = compareLayer && GRID_LAYERS.has(compareLayer) ? (compareLayer === 'ocean' ? oceanVar : compareLayer) : null;
  const compareGrid = useGridData(compareKind, view, Boolean(compareKind));
  const hours = useMemo(() => gridFrames(grid.data?.times), [grid.data]);
  const hourPlay = usePlayback(hours.length, { startAt: Math.max(hours.findIndex((f) => f.kind === 'now'), 0) });
  // The panels and chart read each grid layer's state by layer id.
  useEffect(() => {
    if (gridKind) statusFor(layer)({ loading: grid.loading, error: grid.error, times: grid.data?.times ?? [], grid: grid.data ? { times: grid.data.times } : null });
  }, [gridKind, layer, grid, statusFor]);

  const select = useCallback((value) => {
    if (!value?.item) return;
    setSelection(value);
    setProbe(null);
    setSheetOpen(true);
  }, []);
  const pick = useCallback(({ lat, lon }) => {
    setProbe({ lat, lon });
    setSelection(null);
    setSheetOpen(true);
  }, []);

  const timeFrames = layer === 'rain' ? frames : hours;
  const play = layer === 'rain' ? radarPlay : hourPlay;
  const ctx = {
    view,
    radar,
    frame: radarPlay.index,
    grid: { kind: gridKind, grid: grid.grid, data: grid.data },
    hour: hourPlay.index,
    hourTime: hours[hourPlay.index]?.time,
    perimeters: perimeters.data,
    drought: drought.data,
    water,
    units,
    imperial,
    palette,
    opacity,
    satellite: satelliteFor(view?.lon ?? place.longitude),
    status: statusFor,
    onSelect: select,
    selectedId: selection?.item?.id ?? null,
  };
  // The compare side shows the latest frame and reports nothing.
  const quiet = useMemo(() => () => undefined, []);
  const compareCtx = { ...ctx, frame: nowFrame, hour: Math.max(gridFrames(compareGrid.data?.times).findIndex((f) => f.kind === 'now'), 0), grid: { kind: compareKind, grid: compareGrid.grid, data: compareGrid.data }, status: () => quiet, onSelect: undefined, selectedId: null, opacity: compareLayer === 'satellite' ? 1 : opacity };

  // ----- full screen -----
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled;
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    if (!map) return undefined;
    const id = requestAnimationFrame(() => map.resize());
    return () => cancelAnimationFrame(id);
  }, [map, fullscreen, sheetOpen]);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else shellRef.current?.requestFullscreen?.();
  };

  // ----- shareable link -----
  useEffect(() => {
    if (view) writeMapLink({ layer, style: style.id, lat: view.lat, lon: view.lon, zoom: view.zoom + LINK_ZOOM_OFFSET });
  }, [layer, style.id, view]);
  const copyLink = async () => {
    const url = writeMapLink({
      layer,
      style: style.id,
      lat: view?.lat ?? place.latitude,
      lon: view?.lon ?? place.longitude,
      zoom: (view?.zoom ?? 5) + LINK_ZOOM_OFFSET,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  const recenter = () => map?.easeTo({ center: [place.longitude, place.latitude], zoom: Math.max(map.getZoom(), 5), duration: prefersReducedMotion() ? 0 : 600 });

  // ----- 3D orbit: a slow turn, never with reduced motion -----
  useEffect(() => {
    if (!map || !threeD || !orbit || prefersReducedMotion()) return undefined;
    let raf = requestAnimationFrame(function turn() {
      map.setBearing(map.getBearing() + 0.08);
      raf = requestAnimationFrame(turn);
    });
    return () => cancelAnimationFrame(raf);
  }, [map, threeD, orbit]);
  useEffect(() => {
    if (!threeD) setOrbit(false);
  }, [threeD]);

  // ----- chart ↔ map time -----
  const mapTime = timeFrames[play.index] ? timeFrames[play.index].time * 1000 : null;
  const onHoverTime = (ms) => {
    if (ms === null || !timeFrames.length) return;
    const i = nearestIndex(
      timeFrames.map((f) => f.time * 1000),
      ms
    );
    if (i >= 0) {
      play.setPlaying(false);
      play.setIndex(i);
    }
  };

  // ----- keyboard shortcuts (arrows and +/− belong to the focused map) -----
  const layerAt = (offset) => {
    const i = ALL_LAYERS.findIndex((l) => l.id === layer);
    return ALL_LAYERS[(i + offset + ALL_LAYERS.length) % ALL_LAYERS.length].id;
  };
  const stepTime = (delta) => {
    if (timeFrames.length < 2) return;
    play.setPlaying(false);
    play.setIndex((play.index + delta + timeFrames.length) % timeFrames.length);
  };
  const keys = {
    '[': () => setLayer(layerAt(-1)),
    ']': () => setLayer(layerAt(1)),
    ',': () => stepTime(-1),
    '.': () => stepTime(1),
    ' ': () => play.setPlaying((p) => !p),
    Escape: () => {
      setSelection(null);
      setProbe(null);
      setShowHelp(false);
    },
    r: recenter,
    f: () => canFullscreen && toggleFullscreen(),
    '?': () => setShowHelp((v) => !v),
  };
  ALL_LAYERS.slice(0, 10).forEach((l, i) => {
    keys[String((i + 1) % 10)] = () => setLayer(l.id);
  });
  useShortcuts(keys, true, () => {
    const r = shellRef.current?.getBoundingClientRect();
    return Boolean(r) && r.top < window.innerHeight * 0.6 && r.bottom > window.innerHeight * 0.4;
  });

  // ----- swipe the sheet handle sideways to change layers (phones) -----
  const touch = useRef(null);
  const swipeHandlers = {
    onTouchStart: (e) => {
      const t = e.touches[0];
      touch.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e) => {
      const start = touch.current;
      touch.current = null;
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        e.preventDefault();
        setLayer(layerAt(dx < 0 ? 1 : -1));
      }
    },
  };

  const styleNote = style.usOnly && place.countryCode && place.countryCode !== 'US' ? 'USGS topo covers the United States only, so this area may be blank.' : style.note;
  const focus = probe ? { lat: probe.lat, lon: probe.lon } : { lat: place.latitude, lon: place.longitude };
  const status = mapStatus(layer, { radar, wind: statuses.wind, grid, terrain: threeD });

  return (
    <section
      ref={shellRef}
      className={`maps maps-gl${fullscreen ? ' is-fullscreen' : ''}`}
      style={{ '--ww-ember': colors.ember, '--ww-surface': colors.surface, ...(fullscreen ? { background: colors.surface } : {}) }}
      aria-labelledby="maps-title"
      data-layer={layer}
    >
      <h2 id="maps-title" className="visually-hidden">
        Weather maps around {place.name}
      </h2>
      <div className="layer-picker">
        {LAYER_GROUPS.map((g) => (
          <div key={g.id} className="layer-group">
            <span className="layer-group-label" id={`layer-group-${g.id}`}>
              {g.label}
            </span>
            <div className="segmented segmented-wrap" role="group" aria-labelledby={`layer-group-${g.id}`}>
              {g.layers.map((l) => (
                <button key={l.id} type="button" aria-pressed={layer === l.id} onClick={() => setLayer(l.id)}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="layer-group">
          <span className="layer-group-label" aria-hidden="true">
            &nbsp;
          </span>
          <div className="segmented">
            <button type="button" aria-pressed={layer === NONE.id} onClick={() => setLayer(NONE.id)}>
              {NONE.label}
            </button>
          </div>
        </div>
      </div>

      <div className="map-toolbar">
        <label className="map-field">
          Map style
          <select value={style.id} onChange={(e) => setBasemap(e.target.value)}>
            {BASEMAPS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <label className="map-check">
          <input type="checkbox" checked={(relief || threeD) && style.relief !== false} disabled={style.relief === false || threeD} onChange={(e) => setRelief(e.target.checked)} />
          Relief shading
        </label>
        <label className="map-check">
          <input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} />
          Day and night
        </label>
        <label className="map-check">
          <input type="checkbox" checked={palette === 'safe'} onChange={(e) => setPaletteChoice(e.target.checked ? 'safe' : 'standard')} />
          Colorblind-safe colors
        </label>
        {FADES.has(layer) && (
          <label className="map-field">
            Layer opacity
            <input type="range" min={0.2} max={1} step={0.05} value={opacity} aria-valuetext={`${Math.round(opacity * 100)}%`} onChange={(e) => setOpacity(Number(e.target.value))} />
          </label>
        )}
        {threeD && (
          <label className="map-field">
            Terrain height
            <input type="range" min={1} max={3} step={0.1} value={exaggeration} aria-valuetext={`${exaggeration.toFixed(1)} times`} onChange={(e) => setExaggeration(Number(e.target.value))} />
          </label>
        )}
        {compare.on && (
          <label className="map-field">
            Compare with
            <select value={compare.layer} onChange={(e) => setCompare((c) => ({ ...c, layer: e.target.value }))}>
              {COMPARE_CHOICES.filter((c) => c.id !== layer).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="map-actions">
          <button type="button" className="tool-button" aria-pressed={compare.on} onClick={() => setCompare((c) => ({ ...c, on: !c.on }))}>
            <CompareIcon /> Compare
          </button>
          <button type="button" className="tool-button" aria-pressed={threeD} onClick={() => setThreeD((v) => !v)}>
            <CubeIcon /> 3D terrain
          </button>
          {threeD && !prefersReducedMotion() && (
            <button type="button" className="tool-button" aria-pressed={orbit} onClick={() => setOrbit((v) => !v)}>
              <OrbitIcon /> {orbit ? 'Stop orbit' : 'Orbit'}
            </button>
          )}
          <button type="button" className="tool-button" onClick={recenter} disabled={!map}>
            <RecenterIcon /> Recenter
          </button>
          {canFullscreen && (
            <button type="button" className="tool-button" onClick={toggleFullscreen} aria-pressed={fullscreen}>
              {fullscreen ? <ShrinkIcon /> : <ExpandIcon />} {fullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
          <button type="button" className="tool-button" onClick={copyLink}>
            {copied ? <CheckIcon /> : <LinkIcon />} {copied ? 'Link copied' : 'Copy link'}
          </button>
        </div>
      </div>
      {styleNote && <p className="aside map-note">{styleNote}</p>}
      {showHelp && (
        <dl className="shortcut-help" aria-label="Keyboard shortcuts">
          {SHORTCUTS.map(([k, what]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="map-stage">
        <div className="map-frame">
          <GLMap
            key={placeKey}
            center={linkView ? [linkView.lat, linkView.lon] : [place.latitude, place.longitude]}
            zoom={linkView ? linkView.zoom - LINK_ZOOM_OFFSET : 5}
            basemap={style.id}
            tone={tone}
            relief={relief || threeD}
            terrain={threeD}
            exaggeration={exaggeration}
            imperial={imperial}
            onView={setView}
            onClick={pick}
            onMap={setMap}
            label={`Map around ${place.name}`}
            status={status}
          >
            <GLLayer id={layer} ctx={ctx} />
            {night && <NightShade />}
            <SelectionHalo item={selection?.item} />
            <ProbeMark probe={probe} />
            <PlaceDot place={place} tone={tone} />
            {savedPlaces.length > 0 && <SavedPlaces places={savedPlaces} units={units} current={place} onPlace={onPlace} />}
            {timeFrames.length > 1 && (
              <MapPanel position="bottom">
                <TimeSlider
                  frames={timeFrames}
                  index={play.index}
                  onIndex={play.setIndex}
                  playing={play.playing}
                  onPlaying={play.setPlaying}
                  what={layerLabel(layer)}
                  nowText={layer === 'rain' ? 'latest radar' : 'now'}
                  waiting={play.waiting}
                />
              </MapPanel>
            )}
          </GLMap>
          {compareLayer && map && (
            <div className="glmap-compare" style={{ clipPath: `inset(0 0 0 ${compare.ratio * 100}%)` }} aria-hidden="true">
              <GLMap key={`${placeKey}-compare`} center={[place.latitude, place.longitude]} zoom={5} basemap={style.id} tone={tone} relief={relief} follow={map} label="Compare">
                <GLLayer id={compareLayer} ctx={compareCtx} />
              </GLMap>
            </div>
          )}
          {compareLayer && (
            <SwipeHandle ratio={compare.ratio} onRatio={(ratio) => setCompare((c) => ({ ...c, ratio }))} leftLabel={layerLabel(layer)} rightLabel={layerLabel(compareLayer)} />
          )}
          <MapLegend layer={layer} units={units} imperial={imperial} oceanVar={oceanVar} statuses={statuses} palette={palette} />
        </div>

        <div className={`map-panel map-sheet${sheetOpen ? ' is-open' : ''}`} style={{ '--sheet-bg': colors.surface }}>
          <button type="button" className="sheet-handle" aria-expanded={sheetOpen} onClick={() => setSheetOpen((o) => !o)} {...swipeHandlers}>
            {sheetOpen ? 'Hide details' : `${layerLabel(layer)}: legend and details`}
            <span className="sheet-hint" aria-hidden="true">
              swipe for more layers
            </span>
          </button>
          <div className="sheet-body">
            <Suspense fallback={<Loading />}>
              {selection && <MapDetails selection={selection} units={units} imperial={imperial} colors={colors} place={place} onClose={() => setSelection(null)} />}
              {probe ? (
                <PointInspector probe={probe} units={units} imperial={imperial} colors={colors} layer={layer} oceanVar={oceanVar} onSelect={select} onClear={() => setProbe(null)} />
              ) : (
                !selection && (
                  <p className="aside">
                    Click anywhere on the map for elevation, current conditions, alerts and more at that spot
                    {CLICKABLE[layer] ? `, or click ${CLICKABLE[layer]} for its details` : ''}.
                  </p>
                )
              )}
            </Suspense>
            {threeD && <p className="aside">Drag with the right button (or two fingers) to tilt and turn, and use Terrain height to exaggerate the mountains. Every layer works in 3D.</p>}
            <LayerPanel
              layer={layer}
              statuses={statuses}
              units={units}
              imperial={imperial}
              place={place}
              rain={{ region: radar.region, error: radar.error }}
              hourly={{ times: grid.data?.times ?? [] }}
              perimeters={perimeters}
              drought={drought}
              water={water}
              setWater={setWater}
              oceanVar={oceanVar}
              setOceanVar={setOceanVar}
              palette={palette}
            />
          </div>
        </div>
      </div>

      <Suspense fallback={<Loading />}>
        <LayerChart
          layer={layer}
          focus={focus}
          label={probe ? 'the marked point' : place.name}
          units={units}
          imperial={imperial}
          colors={colors}
          statuses={statuses}
          bounds={view?.bounds}
          oceanVar={oceanVar}
          onSelect={select}
          palette={palette}
          mapTime={mapTime}
          onHoverTime={onHoverTime}
        />
      </Suspense>
    </section>
  );
}

const whenText = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * One sentence for screen readers: the layer on show and, where it has one,
 * the time its data is for. The frame time itself is the slider's to announce.
 */
export function mapStatus(layer, { radar, wind, grid, terrain } = {}) {
  const name = layerLabel(layer);
  let detail = '';
  if (layer === 'rain') detail = radar?.error ? "Radar couldn't load." : radar?.frames ? 'Use the time slider to move through the loop.' : 'Loading radar.';
  if (GRID_LAYERS.has(layer)) detail = grid?.error ? `${name} couldn't load.` : grid?.data ? 'Use the time slider to move through the next 24 hours.' : `Loading ${name.toLowerCase()}.`;
  if (layer === 'wind') detail = wind?.error ? "Wind couldn't load." : wind?.valid ? `Wind for ${whenText(wind.valid)}.` : 'Loading wind.';
  return `${name} layer.${detail ? ` ${detail}` : ''}${terrain ? ' 3D terrain on.' : ''}`;
}
