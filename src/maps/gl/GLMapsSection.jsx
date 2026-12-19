// The Maps page on MapLibre: layer picker, toolbar, the map with its time
// slider and legend, the details sheet and the chart below.
import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { getDroughtMap } from '../../api/drought.js';
import { getFirePerimeters } from '../../api/fires.js';
import { useAsync } from '../../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { setPalette } from '../../lib/colorScales.js';
import GLMap, { MapPanel, prefersReducedMotion } from './GLMap.jsx';
import GLLayer from './GLLayers.jsx';
import PlaceDot from './PlaceDot.jsx';
import { radarFrameReady, useRadarFrames } from './RadarLayer.jsx';
import TimeSlider, { describeFrame, usePlayback } from './TimeSlider.jsx';
import { gridFrames, useGridData } from './GridOverlay.jsx';
import { frontFrames, useFrontSteps } from './FrontsLayer.jsx';
import { useOutlookDays } from './OutlookLayer.jsx';
import { useStormReports } from './ObservationLayers.jsx';
import { outlookFrames } from '../outlookStyles.js';
import { NightShade, SavedPlaces, satelliteFor } from './Overlays.jsx';
import { ProbeMark, SelectionHalo } from './Marks.jsx';
import LayerPanel from '../MapPanels.jsx';
import ControlPanel, { LayerToggles, PanelSection, PresetPicker } from '../ControlPanel.jsx';
import { useMediaQuery } from '../useMediaQuery.js';
import MapLegend from '../MapLegend.jsx';
import { SwipeHandle } from '../SwipeHandle.jsx';
import { useShortcuts } from '../useShortcuts.js';
import { useMapSetting } from '../useMapSetting.js';
import { readMapLink, writeMapLink, writeMapMoment } from '../useMapLink.js';
import { useFullscreen } from '../useFullscreen.js';
import { ALERTS_EVERY, RADAR_EVERY, agoText, refreshMap, useAutoRefresh, useLastRefresh, useRefreshKey } from '../refresh.js';
import { useTick } from '../../hooks/useTick.js';
import { BASEMAPS, basemapById } from '../basemaps.js';
import { ALL_LAYERS, COMPARE_CHOICES, NONE, isLayer, layerLabel } from '../layers.js';
import { uncovered } from '../coverage.js';
import { GRID_LAYERS, STEPPED_LAYERS, focusOf, onlyLayer, timeDriver, toggleLayer } from '../layerSet.js';
import { presetById, presetIsOn, presetLayers, presetSaid } from '../presets.js';
import { CheckIcon, CompareIcon, LinkIcon, OrbitIcon, RecenterIcon } from '../icons.jsx';
import MapControls from './MapControls.jsx';

const DataDeck = lazy(() => import('../deck/DataDeck.jsx'));
const PointInspector = lazy(() => import('../PointInspector.jsx'));
const MapDetails = lazy(() => import('../MapDetails.jsx'));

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
  ['1–9, 0', 'Turn layers on or off, in the order shown'],
  ['[ and ]', 'Show only the previous or next layer'],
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

export default function GLMapsSection({ place, units = 'imperial', theme, colors = {}, savedPlaces = [], onPlace, onLearn }) {
  const tone = theme === 'light' ? 'light' : 'dark';
  const imperial = UNIT_SYSTEMS[units]?.precip === 'in';

  // A shared link (?map=…) sets the first view; picking a new place resets it.
  const [link] = useState(readMapLink);
  const placeKey = `${place.latitude},${place.longitude}`;
  const [firstPlaceKey] = useState(placeKey);
  const linkView = link && Number.isFinite(link.lat) && placeKey === firstPlaceKey ? link : null;

  // Every layer that's on, and the one picked last, which the details, chart and keys follow.
  const [layers, setLayers] = useState(() => link?.layers ?? (link && isLayer(link.layer) ? onlyLayer(link.layer) : ['rain']));
  const [picked, setPicked] = useState(() => (link && isLayer(link.layer) ? link.layer : null));
  const layer = focusOf(layers, picked);
  // The preset picked last; it counts as on while all its layers are.
  const [presetId, setPresetId] = useState(() => link?.preset ?? null);
  const preset = presetIsOn(presetById(presetId), layers) ? presetById(presetId) : null;
  const [basemap, setBasemap] = useMapSetting('ww.map.basemap', 'standard', link && BASEMAPS.some((b) => b.id === link.style) ? link.style : undefined);
  const [relief, setRelief] = useMapSetting('ww.map.relief', false);
  const [night, setNight] = useMapSetting('ww.map.night', true);
  const [palette, setPaletteChoice] = useMapSetting('ww.map.palette', 'standard');
  setPalette(palette); // the shared color scales follow this choice
  // Opacity per layer, for layers drawn as pictures; the old single setting is the default.
  const [opacity] = useMapSetting('ww.map.opacity', 0.85);
  const [opacities, setOpacities] = useMapSetting('ww.map.opacities', {});
  const opacityOf = (id) => opacities[id] ?? opacity;
  const setLayerOpacity = (id, value) => setOpacities((o) => ({ ...o, [id]: value }));
  const [water, setWater] = useMapSetting('ww.map.water', { reservoirs: true, rivers: true, floods: true, waterways: true });
  const [oceanVar, setOceanVar] = useMapSetting('ww.map.ocean', 'sst');
  const [showHelp, setShowHelp] = useState(false);
  const [compare, setCompare] = useState({ on: false, layer: 'satellite', ratio: 0.5 });
  const [threeD, setThreeD] = useState(false);
  const [exaggeration, setExaggeration] = useState(1.4);
  const [orbit, setOrbit] = useState(false);

  const [map, setMap] = useState(null);
  const [view, setView] = useState(null);
  const [probe, setProbe] = useState(() => link?.pt ?? null);
  const [selection, setSelection] = useState(null);
  // The panel: a column beside the map on wide screens (which can be hidden), a bottom sheet on phones.
  const panelId = useId();
  const wide = useMediaQuery('(min-width: 701px)');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [panelTab, setPanelTab] = useState('layers');
  const [panelCollapsed, setPanelCollapsed] = useMapSetting('ww.map.panelCollapsed', false);
  const panelHidden = wide && panelCollapsed;
  const togglePanel = () => (wide ? setPanelCollapsed((c) => !c) : setSheetOpen((o) => !o));
  /** Show the Details tab, opening the panel wherever it is. */
  const showDetails = useCallback(() => {
    setPanelTab('details');
    setSheetOpen(true);
    setPanelCollapsed(false);
  }, [setPanelCollapsed]);
  const [copied, setCopied] = useState(false);
  // One polite live region for the map's controls and layer changes.
  const [said, setSaid] = useState('');
  const say = useCallback((text) => setSaid(text), []);
  const toggle = useCallback(
    (id) => {
      const next = toggleLayer(layers, id);
      setLayers(next.layers);
      if (next.layers.includes(id)) setPicked(id);
      say(next.said);
    },
    [layers, say]
  );
  // Regional layers looking at a place they don't cover: say so, and offer a global one.
  const notes = useMemo(
    () =>
      Object.fromEntries(
        uncovered(layers, view).map(({ id, where, instead }) => [
          id,
          <>
            Covers {where} only, so there’s nothing here.{' '}
            {instead && !layers.includes(instead) && (
              <button type="button" className="link-button" onClick={() => toggle(instead)}>
                Show {layerLabel(instead).toLowerCase()} instead
              </button>
            )}
          </>,
        ])
      ),
    [layers, view, toggle]
  );
  const choosePreset = useCallback(
    (p) => {
      setLayers(presetLayers(p));
      setPicked(p.focus);
      setPresetId(p.id);
      say(presetSaid(p));
    },
    [say]
  );
    /** Just this layer, as the number keys, [ and ] and the phone sheet's swipe do. */
  const setLayer = useCallback(
    (id) => {
      setLayers(onlyLayer(id));
      setPicked(id);
      say(id === NONE.id ? 'All layers off.' : `Showing ${layerLabel(id)} only.`);
    },
    [say]
  );
  const shellRef = useRef(null);
  const stageRef = useRef(null);
  const fs = useFullscreen(stageRef);
  const fullscreen = fs.active;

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
  const compareLayer = compare.on && !layers.includes(compare.layer) ? compare.layer : null;
  const uses = (id) => layers.includes(id) || compareLayer === id;
  const usesRain = uses('rain');
  const usesDrought = uses('drought');
  const usesFires = uses('fires');

  // A new place clears the tapped point (but not on first load, so a shared link's point stays).
  const shownPlace = useRef(placeKey);
  useEffect(() => {
    if (shownPlace.current === placeKey) return;
    shownPlace.current = placeKey;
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
  const refreshKey = useRefreshKey();
  const drought = useAsync(() => (usesDrought ? getDroughtMap() : Promise.resolve(null)), [usesDrought, refreshKey], usesDrought);
  const perimeters = useAsync(() => (usesFires ? getFirePerimeters() : Promise.resolve(null)), [usesFires, refreshKey], usesFires);

  const gridLayer = layers.find((l) => GRID_LAYERS.has(l)) ?? null;
  const gridKind = gridLayer ? (gridLayer === 'ocean' ? oceanVar : gridLayer) : null;
  const grid = useGridData(gridKind, view, Boolean(gridKind));
  const compareKind = compareLayer && GRID_LAYERS.has(compareLayer) ? (compareLayer === 'ocean' ? oceanVar : compareLayer) : null;
  const compareGrid = useGridData(compareKind, view, Boolean(compareKind));
  const hours = useMemo(() => gridFrames(grid.data?.times), [grid.data]);
  const hourPlay = usePlayback(hours.length, { startAt: Math.max(hours.findIndex((f) => f.kind === 'now'), 0) });
  // Layers that step by day: fronts (the surface analysis, then days 1-3)
  // and the risk outlooks (days 1-3; fire weather 1-2).
  const fronts = useFrontSteps(layers.includes('fronts'));
  const severe = useOutlookDays('severe', layers.includes('severe'));
  const fireOutlook = useOutlookDays('fireOutlook', layers.includes('fireOutlook'));
  const floodOutlook = useOutlookDays('floodOutlook', layers.includes('floodOutlook'));
  const reports = useStormReports(layers.includes('reports'));
  useEffect(() => {
    if (layers.includes('reports')) statusFor('reports')({ loading: reports.loading, error: reports.error, reports: reports.steps });
  }, [layers, reports, statusFor]);
  const stepData = useMemo(() => ({ fronts, severe, fireOutlook, floodOutlook }), [fronts, severe, fireOutlook, floodOutlook]);
  const stepFrames = useMemo(
    () => ({
      fronts: frontFrames(fronts.steps),
      severe: outlookFrames(severe.steps),
      fireOutlook: outlookFrames(fireOutlook.steps),
      floodOutlook: outlookFrames(floodOutlook.steps),
    }),
    [fronts.steps, severe.steps, fireOutlook.steps, floodOutlook.steps]
  );
  useEffect(() => {
    for (const [id, st] of Object.entries(stepData)) if (layers.includes(id)) statusFor(id)({ loading: st.loading, error: st.error, steps: st.steps });
  }, [layers, stepData, statusFor]);
  // The panels and chart read each grid layer's state by layer id.
  useEffect(() => {
    if (gridKind) statusFor(gridLayer)({ loading: grid.loading, error: grid.error, times: grid.data?.times ?? [], grid: grid.data ? { times: grid.data.times } : null });
  }, [gridKind, gridLayer, grid, statusFor]);

  // ----- refresh: the button refetches everything on the map, skipping the
  // cache; radar and alerts also refresh themselves while the tab is visible -----
  useAutoRefresh('radar', RADAR_EVERY, layers.includes('rain'));
  useAutoRefresh('alerts', ALERTS_EVERY, layers.includes('alerts'));
  const lastRefresh = useLastRefresh();
  useTick(30 * 1000); // keeps "Updated 2 min ago" current
  const busy = Boolean((usesRain && radar.loading) || grid.loading || drought.loading || perimeters.loading || layers.some((id) => statuses[id]?.loading));
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!refreshing || busy) return undefined;
    // Done: hold the spinner a moment so a fast refresh still reads as one.
    const id = setTimeout(() => {
      setRefreshing(false);
      say('Map data updated.');
    }, 500);
    return () => clearTimeout(id);
  }, [refreshing, busy, say]);
  const refreshAll = () => {
    setRefreshing(true);
    say('Refreshing the map’s data…');
    refreshMap('all');
  };

  const select = useCallback((value) => {
    if (!value?.item) return;
    setSelection(value);
    setProbe(null);
    showDetails();
  }, [showDetails]);
  const pick = useCallback(({ lat, lon }) => {
    setProbe({ lat, lon });
    setSelection(null);
    showDetails();
  }, [showDetails]);

  // One time slider: it shows the driving layer's frames, and the other
  // animated layer (radar or a forecast grid) follows to its nearest frame.
  const driver = timeDriver(layers, layer);
  const stepped = STEPPED_LAYERS.has(driver);
  const stepPlay = usePlayback(stepped ? stepFrames[driver].length : 0);
  const timeFrames = useMemo(() => (driver === 'rain' ? frames : stepped ? stepFrames[driver] : driver ? hours : []), [driver, frames, stepped, stepFrames, hours]);
  const play = driver === 'rain' ? radarPlay : stepped ? stepPlay : hourPlay;
  const sliderTime = timeFrames[play.index]?.time;
  // "Now" on the slider means each layer's own latest (the fronts analysis is a few hours older than radar).
  const atNow = timeFrames[play.index]?.kind === 'now';
  const follow = (list, own) => {
    if (sliderTime === undefined || !list.length) return own;
    const now = atNow ? list.findIndex((f) => f.kind === 'now') : -1;
    return now >= 0 ? now : Math.max(nearestIndex(list.map((f) => f.time), sliderTime), 0);
  };
  const frameIndex = driver === 'rain' ? radarPlay.index : follow(frames, radarPlay.index);
  const hourIndex = driver === 'rain' || stepped ? follow(hours, hourPlay.index) : hourPlay.index;
  // Each stepped layer shows the step the slider is on, or the nearest one.
  const steps = Object.fromEntries([...STEPPED_LAYERS].map((id) => [id, stepData[id].steps?.[id === driver ? stepPlay.index : follow(stepFrames[id], 0)] ?? null]));
  const ctx = {
    view,
    radar,
    frame: frameIndex,
    grid: { kind: gridKind, grid: grid.grid, data: grid.data },
    hour: hourIndex,
    hourTime: hours[hourIndex]?.time,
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
    fronts: steps.fronts,
    steps,
    reports: reports.steps,
    onLearn,
  };
  // The compare side shows the latest frame and reports nothing.
  const quiet = useMemo(() => () => undefined, []);
  const compareCtx = { ...ctx, frame: nowFrame, hour: Math.max(gridFrames(compareGrid.data?.times).findIndex((f) => f.kind === 'now'), 0), grid: { kind: compareKind, grid: compareGrid.grid, data: compareGrid.data }, status: () => quiet, onSelect: undefined, selectedId: null, opacity: compareLayer === 'satellite' ? 1 : opacity };

  // ----- full screen: the map stage only (see useFullscreen); MapLibre follows its size itself -----
  const toggleFullscreen = fs.toggle;

  // ----- shareable link -----
  useEffect(() => {
    if (view) writeMapLink({ layer, layers, preset: preset?.id, style: style.id, lat: view.lat, lon: view.lon, zoom: view.zoom + LINK_ZOOM_OFFSET });
  }, [layer, layers, preset, style.id, view]);
  const copyLink = async () => {
    const url = writeMapLink({
      layer,
      layers,
      preset: preset?.id,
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
  // The tapped point and the slider's time go in the link too (not while playing).
  // Only a time someone moved to: the frame the slider starts on ("now", or a stepped layer's first) isn't written.
  const startFrame = Math.max(
    timeFrames.findIndex((f) => f.kind === 'now'),
    0
  );
  const movedTime = timeFrames.length > 1 && play.index !== startFrame;
  useEffect(() => {
    if (!play.playing) writeMapMoment({ pt: probe, t: mapTime && movedTime ? mapTime / 1000 : null });
  }, [probe, mapTime, movedTime, play.playing]);
  // A shared link's time: go to its nearest frame once the frames arrive.
  const restoredTime = useRef(!link?.t);
  useEffect(() => {
    if (restoredTime.current || timeFrames.length < 2) return;
    restoredTime.current = true;
    const i = nearestIndex(
      timeFrames.map((f) => f.time),
      link.t
    );
    if (i >= 0) play.setIndex(i);
  }, [timeFrames, link, play]);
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
  const goNow = () => {
    play.setPlaying(false);
    play.setIndex(Math.max(timeFrames.findIndex((f) => f.kind === 'now'), 0));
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
    f: toggleFullscreen,
    '?': () => setShowHelp((v) => !v),
  };
  ALL_LAYERS.slice(0, 10).forEach((l, i) => {
    keys[String((i + 1) % 10)] = () => (l.id === NONE.id ? setLayer(l.id) : toggle(l.id));
  });
  useShortcuts(keys, true, () => {
    if (fullscreen) return true;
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
  const status = mapStatus(layer, { layers, radar, wind: statuses.wind, grid, fronts: statuses.fronts, statuses, terrain: threeD });

  return (
    <section
      ref={shellRef}
      className="maps maps-gl"
      style={{ '--ww-ember': colors.ember, '--ww-surface': colors.surface }}
      aria-labelledby="maps-title"
      data-layer={layer}
    >
      <h2 id="maps-title" className="visually-hidden">
        Weather maps around {place.name}
      </h2>
      <p className="visually-hidden" aria-live="polite">
        {said}
      </p>
      <div
        ref={stageRef}
        className={`map-stage${fullscreen ? ' is-fullscreen' : ''}${fs.mode === 'overlay' ? ' is-overlay' : ''}${panelHidden ? ' is-panel-collapsed' : ''}`}
        style={{ '--stage-bg': colors.surface }}
        {...(fs.mode === 'overlay' ? { role: 'dialog', 'aria-modal': true, 'aria-label': `Full-screen map around ${place.name}` } : {})}
      >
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
            {layers.map((id) => (
              <GLLayer key={id} id={id} ctx={{ ...ctx, opacity: opacityOf(id) }} />
            ))}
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
                  what={layerLabel(driver)}
                  nowText={driver === 'rain' ? 'latest radar' : driver === 'fronts' ? 'latest analysis' : 'now'}
                  pastText={driver === 'fronts' ? 'Now' : undefined}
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
          <MapControls
            map={map}
            threeD={threeD}
            onThreeD={setThreeD}
            fullscreen={fs}
            onLocate={pick}
            onSay={say}
            panel={{ id: panelId, open: wide ? !panelHidden : sheetOpen, toggle: togglePanel }}
          />
          <MapLegend layers={layers} units={units} imperial={imperial} oceanVar={oceanVar} statuses={statuses} palette={palette} />
        </div>

        <ControlPanel
          id={panelId}
          open={sheetOpen}
          collapsed={panelHidden}
          tab={panelTab}
          onTab={setPanelTab}
          surface={colors.surface}
          handle={{ label: sheetOpen ? 'Hide panel' : `Layers and details · ${layers.length ? layers.map(layerLabel).join(', ') : 'no layers on'}`, onClick: () => setSheetOpen((o) => !o), ...swipeHandlers }}
          layersTab={
            <>
              <div className="panel-refresh">
                <button type="button" className="tool-button" onClick={refreshAll} disabled={refreshing} aria-busy={refreshing}>
                  <span className={`refresh-icon${refreshing ? ' is-spinning' : ''}`} aria-hidden="true">
                    ↻
                  </span>
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
                <span className="panel-updated">{refreshing ? 'Asking each source again' : `Updated ${agoText(lastRefresh)}`}</span>
              </div>
              <PresetPicker preset={preset} onPick={choosePreset} />
              <LayerToggles layers={layers} onToggle={toggle} onNone={() => setLayer(NONE.id)} fades={FADES} opacityOf={opacityOf} onOpacity={setLayerOpacity} notes={notes} />
              {timeFrames.length > 1 && (
                <PanelSection title="Time">
                  <p className="panel-readout">
                    {layerLabel(driver)}: {describeFrame(timeFrames[play.index], undefined, driver === 'rain' ? 'latest radar' : 'now')}
                  </p>
                  <div className="panel-buttons">
                    <button type="button" className="tool-button" onClick={() => stepTime(-1)} aria-label="Earlier frame">
                      <span aria-hidden="true">◀</span> Earlier
                    </button>
                    <button type="button" className="tool-button" onClick={goNow} aria-pressed={timeFrames[play.index]?.kind === 'now'}>
                      Now
                    </button>
                    <button type="button" className="tool-button" onClick={() => stepTime(1)} aria-label="Later frame">
                      Later <span aria-hidden="true">▶</span>
                    </button>
                    <button type="button" className="tool-button" onClick={() => play.setPlaying((p) => !p)} aria-pressed={play.playing}>
                      {play.playing ? 'Pause' : 'Play'}
                    </button>
                  </div>
                </PanelSection>
              )}
              <PanelSection title="Map">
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
                {styleNote && <p className="aside map-note">{styleNote}</p>}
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
                      {COMPARE_CHOICES.filter((c) => !layers.includes(c.id)).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="panel-buttons">
                  <button type="button" className="tool-button" aria-pressed={compare.on} onClick={() => setCompare((c) => ({ ...c, on: !c.on }))}>
                    <CompareIcon /> Compare
                  </button>
                  {threeD && !prefersReducedMotion() && (
                    <button type="button" className="tool-button" aria-pressed={orbit} onClick={() => setOrbit((v) => !v)}>
                      <OrbitIcon /> {orbit ? 'Stop orbit' : 'Orbit'}
                    </button>
                  )}
                  <button type="button" className="tool-button" onClick={recenter} disabled={!map}>
                    <RecenterIcon /> Recenter
                  </button>
                  <button type="button" className="tool-button" onClick={copyLink}>
                    {copied ? <CheckIcon /> : <LinkIcon />} {copied ? 'Link copied' : 'Copy link'}
                  </button>
                  <button type="button" className="tool-button" aria-expanded={showHelp} onClick={() => setShowHelp((v) => !v)}>
                    Keyboard shortcuts
                  </button>
                </div>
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
              </PanelSection>
            </>
          }
          detailsTab={
            <>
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
              {layer !== NONE.id && (
                <PanelSection title={`About ${layerLabel(layer)}`}>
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
                    frontStep={ctx.fronts}
                    steps={ctx.steps}
                    onLearn={onLearn}
                  />
                </PanelSection>
              )}
            </>
          }
        />
      </div>

      <Suspense fallback={<Loading />}>
        <DataDeck
          layers={layers}
          reports={ctx.reports}
          focus={focus}
          label={probe ? latLonText(probe) : place.name}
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

const latLonText = ({ lat, lon }) => `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
const whenText = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * One sentence for screen readers: the layer on show and, where it has one,
 * the time its data is for. The frame time itself is the slider's to announce.
 */
const OUTLOOK_IDS = new Set(['severe', 'fireOutlook', 'floodOutlook']);
export function mapStatus(layer, { layers = [layer], radar, wind, grid, fronts, statuses, terrain } = {}) {
  const name = layerLabel(layer);
  const others = layers.filter((l) => l !== layer).map(layerLabel);
  let detail = '';
  if (layer === 'rain') detail = radar?.error ? "Radar couldn't load." : radar?.frames ? 'Use the time slider to move through the loop.' : 'Loading radar.';
  if (GRID_LAYERS.has(layer)) detail = grid?.error ? `${name} couldn't load.` : grid?.data ? 'Use the time slider to move through the next 24 hours.' : `Loading ${name.toLowerCase()}.`;
  if (OUTLOOK_IDS.has(layer)) detail = statuses?.[layer]?.steps ? 'Use the time slider for the next days. Tap an area for its risk level.' : statuses?.[layer]?.error ? `${name} outlook couldn't load.` : `Loading the ${name.toLowerCase()} outlook.`;
  if (layer === 'fronts') detail = fronts?.steps?.length ? 'Use the time slider for the next three days. Tap a front for what it means.' : fronts?.error ? "Fronts couldn't load." : 'Loading fronts.';
  if (layer === 'wind') detail = wind?.error ? "Wind couldn't load." : wind?.valid ? `Wind for ${whenText(wind.valid)}.` : 'Loading wind.';
  const also = others.length ? ` Also on: ${others.join(', ')}.` : '';
  return `${name} layer.${detail ? ` ${detail}` : ''}${also}${terrain ? ' 3D terrain on.' : ''}`;
}
