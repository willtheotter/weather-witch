import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ComparePlaces from '../components/ComparePlaces.jsx';
import MicroclimateStrip from '../components/MicroclimateStrip.jsx';
import L from 'leaflet';
import { MapContainer, Marker, ScaleControl, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import Basemap from '../maps/Basemap.jsx';
import StyledPane from '../maps/StyledPane.jsx';
import ElevationProbe from '../maps/ElevationProbe.jsx';
import LayerContent, { noStatus } from '../maps/MapLayers.jsx';
import LayerPanel from '../maps/MapPanels.jsx';
import CloudsLayer, { cloudTileUrl, satelliteFor } from '../maps/CloudsLayer.jsx';
import PlaceMarker from '../maps/PlaceMarker.jsx';
import SavedPlacesLayer from '../maps/SavedPlacesLayer.jsx';
import MapLegend from '../maps/MapLegend.jsx';
import NightShade from '../maps/NightShade.jsx';
import CityTemps from '../maps/CityTemps.jsx';
import AlertPatterns from '../maps/AlertPatterns.jsx';
import { useShortcuts } from '../maps/useShortcuts.js';
import { alertRank } from '../api/alerts.js';
import { CheckIcon, CompareIcon, CubeIcon, ExpandIcon, LinkIcon, OrbitIcon, RecenterIcon, ShrinkIcon } from '../maps/icons.jsx';
import { SwipeClip, SwipeHandle } from '../maps/SwipeCompare.jsx';
import { useTimeline } from '../maps/Timeline.jsx';
import { HYDRO_TILES } from '../maps/WaterLayer.jsx';
import { BASEMAPS, basemapById } from '../maps/basemaps.js';
import { ALL_LAYERS, COMPARE_CHOICES, LAYER_GROUPS, NONE, isLayer, layerLabel } from '../maps/layers.js';
import { readMapLink, writeMapLink } from '../maps/useMapLink.js';
import { getRadarFrames } from '../api/radar.js';
import { DROUGHT_LEVELS, getDroughtMap } from '../api/drought.js';
import { snowLevel, storageLevel } from '../api/water.js';
import { aqiLevel } from '../api/air.js';
import { quakeAge, quakeRadius } from '../api/quakes.js';
import { getFirePerimeters } from '../api/fires.js';
import { useAsync } from '../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../config.js';
import '../maps/maps-extra.css';
import { setPalette } from '../lib/colorScales.js';

// MapLibre is large, so the 3D view loads only when someone opens it.
const Terrain3D = lazy(() => import('../maps/Terrain3D.jsx'));
// The chart and the detail cards use the charting library, so they load when first shown.
const LayerChart = lazy(() => import('../maps/LayerChart.jsx'));
const PointInspector = lazy(() => import('../maps/PointInspector.jsx'));
const MapDetails = lazy(() => import('../maps/MapDetails.jsx'));
const Loading = () => <p className="aside is-loading">Loading…</p>;
// The MapLibre rebuild, in progress: localStorage['ww.gl'] = '1' to try it.
const GLMapsSection = lazy(() => import('../maps/gl/GLMapsSection.jsx'));
const useGL = () => {
  try {
    return localStorage.getItem('ww.gl') === '1';
  } catch {
    return false;
  }
};

const HOURLY_GRID = new Set(['temperature', 'smoke', 'snow']);

// Layers whose markers open a details card, and what to call them in the hint.
const CLICKABLE = {
  water: 'a reservoir, river gauge or forecast ring',
  fires: 'a fire',
  quakes: 'an earthquake',
  air: 'a monitor',
  snowpack: 'a snow site',
};
const HOURLY_SAMPLED = new Set(['fireDanger', 'ocean']);

function usePersistentState(key, initial, override) {
  const [value, setValue] = useState(() => {
    if (override !== undefined) return override;
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private browsing or storage full: the choice just won't persist.
    }
  }, [key, value]);
  return [value, setValue];
}

// A soft pulsing ring around whatever marker's card is open.
const haloIcon = L.divIcon({ className: 'selection-halo', html: '<span></span>', iconSize: [44, 44], iconAnchor: [22, 22] });

const SHORTCUTS = [
  ['1–9, 0', 'Switch layers in the order shown'],
  ['[ and ]', 'Previous and next layer'],
  ['← and →', 'Step through time'],
  ['Space', 'Play or pause'],
  ['Esc', 'Close the open card or point'],
  ['R', 'Recenter on your place'],
  ['F', 'Full screen'],
  ['?', 'Show or hide this list'],
];

const nearestIndex = (times, target) => {
  let best = -1;
  for (let i = 0; i < times.length; i++) if (best < 0 || Math.abs(times[i] - target) < Math.abs(times[best] - target)) best = i;
  return best;
};

/** Reports where the map is looking after each pan or zoom. */
function ViewTracker({ onView }) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter().wrap();
      const b = map.wrapLatLngBounds(map.getBounds());
      onView({
        lat: c.lat,
        lon: c.lng,
        zoom: map.getZoom(),
        bounds: { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
      });
    },
  });
  return null;
}

function MapsSectionInner({ place, units, theme, colors, savedPlaces = [], onPlace }) {
  // A shared link (?map=…) sets the first view; picking a new place resets it.
  const [link] = useState(readMapLink);
  const placeKey = `${place.latitude},${place.longitude}`;
  const [firstPlaceKey] = useState(placeKey);
  const linkView = link && Number.isFinite(link.lat) && placeKey === firstPlaceKey ? link : null;

  const [layer, setLayer] = useState(() => (link && isLayer(link.layer) ? link.layer : 'rain'));
  const [basemap, setBasemap] = usePersistentState(
    'ww.map.basemap',
    'standard',
    link && BASEMAPS.some((b) => b.id === link.style) ? link.style : undefined
  );
  const [relief, setRelief] = usePersistentState('ww.map.relief', false);
  const [night, setNight] = usePersistentState('ww.map.night', true);
  const [palette, setPaletteChoice] = usePersistentState('ww.map.palette', 'standard');
  // The shared color scales follow this choice (set before anything below draws).
  setPalette(palette);
  const [showHelp, setShowHelp] = useState(false);
  const [opacity, setOpacity] = usePersistentState('ww.map.opacity', 0.85);
  const [water, setWater] = usePersistentState('ww.map.water', { reservoirs: true, rivers: true, floods: true, waterways: true });
  const [oceanVar, setOceanVar] = usePersistentState('ww.map.ocean', 'sst');

  const [compare, setCompare] = useState({ on: false, layer: 'satellite', ratio: 0.5 });
  const [threeD, setThreeD] = useState(false);
  const [orbit, setOrbit] = useState(false);
  const [exaggeration, setExaggeration] = useState(1.6);

  const [map, setMap] = useState(null);
  const [view, setView] = useState(null);
  const [probe, setProbe] = useState(null);
  const [selection, setSelection] = useState(null); // clicked marker: { kind, item }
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
  const imperial = UNIT_SYSTEMS[units]?.precip === 'in';
  const compareOn = compare.on && !threeD;
  const compareLayer = compareOn && compare.layer !== layer ? compare.layer : null;
  const uses = (id) => layer === id || compareLayer === id;

  useEffect(() => {
    setProbe(null);
    setSelection(null);
  }, [placeKey]);
  useEffect(() => setSelection(null), [layer]);

  // ----- shared data -----
  const usesRain = uses('rain');
  const usesDrought = uses('drought');
  const usesFires = uses('fires');
  const radar = useAsync(() => (usesRain ? getRadarFrames() : Promise.resolve(null)), [usesRain]);
  const drought = useAsync(() => (usesDrought ? getDroughtMap() : Promise.resolve(null)), [usesDrought]);
  const perimeters = useAsync(() => (usesFires ? getFirePerimeters() : Promise.resolve(null)), [usesFires]);

  // ----- rain timeline: past radar frames, then hourly forecast rain -----
  const [step, setStep] = useState(null);
  const [playing, setPlaying] = useState(false);
  const rainTimeline = useMemo(() => {
    const past = (radar.data ?? []).map((f, i) => ({ kind: 'radar', time: f.time, radarIndex: i }));
    const lastPast = past.length ? past[past.length - 1].time : 0;
    const future = (statuses.rainGrid?.grid?.times ?? [])
      .map((time, frame) => ({ kind: 'forecast', time, frame }))
      .filter((f) => f.time > lastPast + 600);
    return [...past, ...future];
  }, [radar.data, statuses.rainGrid]);
  const startIndex = Math.max(rainTimeline.findLastIndex((t) => t.kind === 'radar'), 0);
  const rainIndex = rainTimeline.length ? Math.min(step ?? startIndex, rainTimeline.length - 1) : 0;
  const current = rainTimeline[rainIndex] ?? null;
  useEffect(() => {
    if (!playing || rainTimeline.length < 2) return undefined;
    const id = setInterval(() => setStep((s) => ((s ?? startIndex) + 1) % rainTimeline.length), 700);
    return () => clearInterval(id);
  }, [playing, rainTimeline.length, startIndex]);

  // ----- hourly timeline for every other animated layer -----
  const hourTimes = useMemo(() => {
    if (HOURLY_GRID.has(layer)) return statuses[layer]?.grid?.times ?? [];
    if (HOURLY_SAMPLED.has(layer)) return statuses[layer]?.times ?? [];
    return [];
  }, [layer, statuses]);
  const hourly = useTimeline(hourTimes.length);
  const resetHourly = hourly.reset;
  useEffect(() => resetHourly(), [layer, oceanVar, resetHourly]);

  // Clicking a marker opens its details card; clicking open map opens the point inspector.
  const select = useCallback((value) => {
    setSelection(value);
    setProbe(null);
    setSheetOpen(true);
  }, []);

  // ----- layer contexts for each side -----
  const mainCtx = {
    radarFrames: radar.data,
    radarIndex: current?.kind === 'radar' ? current.radarIndex : -1,
    forecastFrame: current?.kind === 'forecast' ? current.frame : -1,
    hourFrame: hourly.index,
    perimeters: perimeters.data,
    drought: drought.data,
    water,
    oceanVar,
    imperial,
    units,
    palette,
    status: statusFor,
    onSelect: select,
    selectedId: selection?.item?.id ?? null,
  };
  const compareCtx = {
    ...mainCtx,
    radarIndex: radar.data?.length ? radar.data.length - 1 : -1,
    forecastFrame: -1,
    hourFrame: 0,
    status: noStatus,
    onSelect: undefined,
    selectedId: null,
  };

  // ----- full screen -----
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled;
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    if (!map) return undefined;
    const id = requestAnimationFrame(() => map.invalidateSize());
    return () => cancelAnimationFrame(id);
  }, [map, fullscreen, sheetOpen]);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else shellRef.current?.requestFullscreen?.();
  };

  // ----- shareable link -----
  const linkState = view && { layer, style: style.id, lat: view.lat, lon: view.lon, zoom: view.zoom };
  useEffect(() => {
    if (linkState) writeMapLink(linkState);
  }, [layer, style.id, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const copyLink = async () => {
    const lat = view?.lat ?? place.latitude;
    const lon = view?.lon ?? place.longitude;
    const url = writeMapLink({ layer, style: style.id, lat, lon, zoom: view?.zoom ?? 6 });
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  const recenter = () => map?.setView([place.latitude, place.longitude], Math.max(map.getZoom(), 6));

  // ----- chart ↔ map time link -----
  // The hour the map is showing (ms), for the solid line on the chart.
  const mapTime =
    layer === 'rain'
      ? current
        ? current.time * 1000
        : null
      : hourTimes.length
        ? hourTimes[hourly.index] * 1000
        : null;
  // Hovering the chart moves the map to that hour.
  const onHoverTime = (ms) => {
    if (ms === null) return;
    if (layer === 'rain') {
      const i = nearestIndex(rainTimeline.map((t) => t.time * 1000), ms);
      if (i >= 0) {
        setPlaying(false);
        setStep(i);
      }
    } else if (hourTimes.length) {
      const i = nearestIndex(hourTimes.map((t) => t * 1000), ms);
      if (i >= 0) {
        hourly.setPlaying(false);
        hourly.setStep(i);
      }
    }
  };

  // ----- fade the weather in when the layer changes -----
  useEffect(() => {
    const el = map?.getPane('weather');
    if (!el) return;
    el.classList.remove('ww-fade');
    void el.offsetWidth; // restart the animation
    el.classList.add('ww-fade');
  }, [layer, map]);

  // ----- keyboard shortcuts -----
  const layerAt = (offset) => {
    const i = ALL_LAYERS.findIndex((l) => l.id === layer);
    return ALL_LAYERS[(i + offset + ALL_LAYERS.length) % ALL_LAYERS.length].id;
  };
  const stepTime = (delta) => {
    if (layer === 'rain' && rainTimeline.length) {
      setPlaying(false);
      setStep((rainIndex + delta + rainTimeline.length) % rainTimeline.length);
    } else if (hourTimes.length) {
      hourly.setPlaying(false);
      hourly.setStep((hourly.index + delta + hourTimes.length) % hourTimes.length);
    }
  };
  const keys = {
    '[': () => setLayer(layerAt(-1)),
    ']': () => setLayer(layerAt(1)),
    ArrowLeft: () => stepTime(-1),
    ArrowRight: () => stepTime(1),
    ' ': () => (layer === 'rain' ? setPlaying((p) => !p) : hourly.setPlaying((p) => !p)),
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
  // Only while the map is on screen, so Space and the arrows still scroll the rest of the page.
  useShortcuts(keys, !threeD, () => {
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
        e.preventDefault(); // a swipe, not a tap: don't toggle the sheet
        setLayer(layerAt(dx < 0 ? 1 : -1));
      }
    },
  };
  const pick = useCallback((ll) => {
    setProbe({ lat: ll.lat, lon: ll.lng });
    setSelection(null);
    setSheetOpen(true);
  }, []);

  const styleNote =
    style.usOnly && place.countryCode && place.countryCode !== 'US'
      ? 'USGS topo covers the United States only, so this area may be blank.'
      : style.note;

  const satellite = satelliteFor(view?.lon ?? place.longitude);

  // What the active layer can show in 3D: map tiles, outlines, and clickable points.
  const scene3D = useMemo(() => {
    const rasters = [];
    const polygons = [];
    const points = [];
    const pointsOf = (id, kind, items, style) => {
      if (!items?.length) return;
      points.push({
        id,
        kind,
        data: {
          type: 'FeatureCollection',
          features: items.map((item) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [item.longitude, item.latitude] },
            properties: { id: item.id, ...style(item) },
          })),
        },
      });
    };
    const lastRadar = radar.data?.at(-1);
    if (layer === 'rain' && lastRadar) rasters.push({ id: 'radar', tiles: [lastRadar.url], maxzoom: 7, opacity: 0.8 });
    if (layer === 'clouds') rasters.push({ id: 'clouds', tiles: [cloudTileUrl(satellite)], maxzoom: 9, opacity: 0.7 });
    if (layer === 'water' && water.waterways) rasters.push({ id: 'hydro', tiles: [HYDRO_TILES], maxzoom: 16, opacity: 0.9 });
    if (layer === 'fires' && perimeters.data) polygons.push({ id: 'fires', data: perimeters.data, color: '#ff6a3d' });
    if (layer === 'drought' && drought.data) {
      polygons.push({
        id: 'drought',
        data: {
          ...drought.data,
          features: drought.data.features.map((f) => ({
            ...f,
            properties: { ...f.properties, color: DROUGHT_LEVELS[Number(f.properties?.DM)]?.color },
          })),
        },
      });
    }
    if (layer === 'fires') {
      pointsOf('fires', 'fire', statuses.fireIncidents?.items, (f) => ({ color: '#ff6a3d', radius: Math.min(16, 4 + Math.sqrt(f.acres ?? 0) / 14) }));
    }
    if (layer === 'water' && water.reservoirs) {
      pointsOf('reservoirs', 'reservoir', statuses.water?.reservoirs?.items, (r) => ({
        color: storageLevel(r.percentFull).color,
        radius: Math.max(5, Math.min(16, Math.sqrt(r.capacity) / 90)),
      }));
    }
    if (layer === 'quakes') {
      pointsOf('quakes', 'quake', statuses.quakes?.items, (q) => ({ color: quakeAge(q.time).color, radius: Math.min(18, quakeRadius(q.mag) * 0.8) }));
    }
    if (layer === 'air') pointsOf('air', 'air', statuses.air?.items, (a) => ({ color: aqiLevel(a.aqi).color, radius: 6 }));
    if (layer === 'snowpack') {
      pointsOf('snow', 'snow', statuses.snowpack?.items, (x) => ({ color: snowLevel(x.percentOfMedian).color, radius: 4 + Math.min(6, Math.sqrt(x.sweIn) * 2) }));
    }
    return { rasters, polygons, points };
  }, [layer, radar.data, satellite, water.waterways, water.reservoirs, perimeters.data, drought.data, statuses]);

  const KIND_STATUS = { fire: 'fireIncidents', reservoir: 'water', quake: 'quakes', air: 'air', snow: 'snowpack' };
  const pickFeature3D = ({ kind, id }) => {
    const status = statuses[KIND_STATUS[kind]];
    const list = kind === 'reservoir' ? status?.reservoirs?.items : status?.items;
    const item = list?.find((x) => String(x.id) === String(id));
    if (item) select({ kind, item });
  };
  const focus = probe ? { lat: probe.lat, lon: probe.lon } : { lat: place.latitude, lon: place.longitude };
  const focusLabel = probe ? 'the marked point' : place.name;
  const DRAPES = new Set(['rain', 'clouds', 'water', 'fires', 'drought', 'quakes', 'air', 'snowpack', 'none']);


  return (
    <section
      ref={shellRef}
      className={`maps${fullscreen ? ' is-fullscreen' : ''}`}
      style={{
        '--ww-ember': colors.ember,
        '--ww-surface': colors.surface,
        ...(fullscreen ? { background: colors.surface } : {}),
      }}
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
          <span className="layer-group-label" aria-hidden="true">&nbsp;</span>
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
          <input
            type="checkbox"
            checked={relief && style.relief !== false}
            disabled={style.relief === false}
            onChange={(e) => setRelief(e.target.checked)}
          />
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
        {threeD ? (
          <label className="map-field">
            Terrain height
            <input
              type="range"
              min={1}
              max={3}
              step={0.1}
              value={exaggeration}
              aria-valuetext={`${exaggeration.toFixed(1)} times`}
              onChange={(e) => setExaggeration(Number(e.target.value))}
            />
          </label>
        ) : (
          layer !== 'none' && (
            <label className="map-field">
              Layer opacity
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={opacity}
                aria-valuetext={`${Math.round(opacity * 100)}%`}
                onChange={(e) => setOpacity(Number(e.target.value))}
              />
            </label>
          )
        )}
        {compareOn && (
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
          <button type="button" className="tool-button" aria-pressed={compareOn} disabled={threeD} onClick={() => setCompare((c) => ({ ...c, on: !c.on }))}>
            <CompareIcon /> Compare
          </button>
          <button type="button" className="tool-button" aria-pressed={threeD} onClick={() => setThreeD((v) => !v)}>
            <CubeIcon /> 3D
          </button>
          {threeD && (
            <button type="button" className="tool-button" aria-pressed={orbit} onClick={() => setOrbit((v) => !v)}>
              <OrbitIcon /> {orbit ? 'Stop orbit' : 'Orbit'}
            </button>
          )}
          <button type="button" className="tool-button" onClick={recenter} disabled={!map || threeD}>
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
        {threeD ? (
          <Suspense fallback={<div className="map map-3d map-loading">Loading 3D terrain…</div>}>
            <Terrain3D
              place={place}
              styleId={style.id}
              exaggeration={exaggeration}
              rasters={scene3D.rasters}
              polygons={scene3D.polygons}
              points={scene3D.points}
              orbit={orbit}
              onPick={(lat, lng) => pick({ lat, lng })}
              onPickFeature={pickFeature3D}
              colors={colors}
            />
          </Suspense>
        ) : (
          <MapContainer
            ref={setMap}
            key={placeKey}
            center={linkView ? [linkView.lat, linkView.lon] : [place.latitude, place.longitude]}
            zoom={linkView ? linkView.zoom : 6}
            minZoom={3}
            maxZoom={12}
            worldCopyJump
            preferCanvas
            className="map"
          >
            <Basemap id={style.id} theme={theme} relief={relief} />
            <ScaleControl key={imperial ? 'imperial' : 'metric'} position="bottomleft" imperial={imperial} metric={!imperial} />
            <ViewTracker onView={setView} />

            {layer === 'water' && water.waterways && (
              <StyledPane name="hydro" style={{ zIndex: 380, opacity: 0.9, pointerEvents: 'none' }}>
                <TileLayer url={HYDRO_TILES} maxNativeZoom={16} maxZoom={19} attribution="Hydrography: USGS The National Map" />
              </StyledPane>
            )}
            {layer === 'clouds' && <CloudsLayer satellite={satellite} pane="clouds" opacity={opacity} />}

            <StyledPane name="weather" style={{ zIndex: 390, opacity }}>
              <LayerContent id={layer} ctx={mainCtx} />
            </StyledPane>

            {compareLayer && (
              <>
                <StyledPane name="compare" style={{ zIndex: 391, opacity: compareLayer === 'satellite' ? 1 : opacity }}>
                  <LayerContent id={compareLayer} ctx={compareCtx} />
                </StyledPane>
                {compareLayer === 'clouds' && (
                  <CloudsLayer satellite={satellite} pane="compare-clouds" opacity={opacity} />
                )}
                <SwipeClip ratio={compare.ratio} leftPanes={['weather', 'clouds', 'hydro']} rightPanes={['compare', 'compare-clouds']} />
              </>
            )}

            {night && <NightShade />}
            {layer === 'temperature' && <CityTemps units={units} time={hourTimes.length ? hourTimes[hourly.index] : null} />}
            {selection?.item && Number.isFinite(selection.item.latitude) && (
              <Marker
                position={[selection.item.latitude, selection.item.longitude]}
                icon={haloIcon}
                interactive={false}
                keyboard={false}
                zIndexOffset={-100}
              />
            )}
            <ElevationProbe probe={probe} onPick={pick} colors={colors} />
            <PlaceMarker place={place} />
            {savedPlaces.length > 0 && <SavedPlacesLayer places={savedPlaces} units={units} current={place} onPlace={onPlace} />}
          </MapContainer>
        )}

        {compareLayer && (
          <SwipeHandle
            ratio={compare.ratio}
            onRatio={(ratio) => setCompare((c) => ({ ...c, ratio }))}
            leftLabel={layerLabel(layer)}
            rightLabel={layerLabel(compareLayer)}
          />
        )}
        {!threeD && <MapLegend layer={layer} units={units} imperial={imperial} oceanVar={oceanVar} statuses={statuses} palette={palette} />}
        <AlertPatterns colors={(statuses.alerts?.types ?? []).filter((t) => alertRank(t.type) === 2).map((t) => t.color)} />
        </div>

        <div className={`map-panel map-sheet${sheetOpen ? ' is-open' : ''}`} style={{ '--sheet-bg': colors.surface }}>
          <button
            type="button"
            className="sheet-handle"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((o) => !o)}
            {...swipeHandlers}
          >
            {sheetOpen ? 'Hide details' : `${layerLabel(layer)}: legend and details`}
            <span className="sheet-hint" aria-hidden="true">
              swipe for more layers
            </span>
          </button>
          <div className="sheet-body">
            <Suspense fallback={<Loading />}>
            {selection && (
              <MapDetails
                selection={selection}
                units={units}
                imperial={imperial}
                colors={colors}
                place={place}
                onClose={() => setSelection(null)}
              />
            )}
            {probe ? (
              <PointInspector
                probe={probe}
                units={units}
                imperial={imperial}
                colors={colors}
                layer={layer}
                oceanVar={oceanVar}
                onSelect={select}
                onClear={() => setProbe(null)}
              />
            ) : (
              !selection && (
                <p className="aside">
                  Click anywhere on the map for elevation, current conditions, alerts and more at that spot
                  {CLICKABLE[layer] ? `, or click ${CLICKABLE[layer]} for its details` : ''}.
                </p>
              )
            )}
            </Suspense>
            {threeD && (
              <p className="aside">
                Drag to move, right-drag (or two fingers) to tilt and turn, and use Terrain height to exaggerate the
                mountains. {DRAPES.has(layer)
                  ? `${layerLabel(layer)} is draped over the terrain; click anything on it for details.`
                  : `${layerLabel(layer)} only works in 2D, so the 3D view shows the terrain alone.`}{' '}
                Try the Satellite or Terrain map style, and Orbit for a slow fly-around.
              </p>
            )}
            {!threeD && (
              <LayerPanel
                layer={layer}
                statuses={statuses}
                units={units}
                imperial={imperial}
                place={place}
                rain={{ radar, timeline: rainTimeline, index: rainIndex, current, setStep, playing, setPlaying }}
                hourly={{ times: hourTimes, timeline: hourly }}
                perimeters={perimeters}
                drought={drought}
                water={water}
                setWater={setWater}
                oceanVar={oceanVar}
                setOceanVar={setOceanVar}
                palette={palette}
              />
            )}
          </div>
        </div>
      </div>

      <Suspense fallback={<Loading />}>
      <LayerChart
        layer={layer}
        focus={focus}
        label={focusLabel}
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

/**
 * Keeps an error in any map layer, chart or card from blanking the whole app.
 * Shows what went wrong and a button to rebuild the map section.
 */
class MapErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, attempt: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Weather Witch map error:', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="maps map-error" role="alert">
          <h2>The map hit a problem</h2>
          <p className="aside">The rest of Weather Witch still works. Try reloading the map, or pick another layer.</p>
          <pre className="map-error-text">{String(this.state.error?.stack ?? this.state.error).split('\n').slice(0, 6).join('\n')}</pre>
          <button
            type="button"
            className="tool-button"
            onClick={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))}
          >
            Reload the map
          </button>
        </section>
      );
    }
    return <div key={this.state.attempt}>{this.props.children}</div>;
  }
}

export default function MapsSection(props) {
  const { place, units, saved, onPlace } = props;
  return (
    <>
      <MapErrorBoundary>
        {useGL() ? (
          <Suspense fallback={<Loading />}>
            <GLMapsSection {...props} />
          </Suspense>
        ) : (
          <MapsSectionInner {...props} />
        )}
      </MapErrorBoundary>
      {/* Places side by side and temperatures across the area: the map's
          neighbours, moved here from Now. */}
      <div className="maps-extras">
        {saved && <ComparePlaces place={place} saved={saved} units={units} onPlace={onPlace} />}
        <MicroclimateStrip place={place} units={units} onPlace={onPlace} />
      </div>
    </>
  );
}
