// Point layers on the MapLibre map: earthquakes, snowpack, water (reservoirs,
// river gauges, flood forecasts) and reported wildfires. Each is one GeoJSON
// source with circle layers; tooltips come from HoverTip and the same facts
// are in the details card, so touch and keyboard users don't need hover.
import { useEffect, useMemo } from 'react';
import { getQuakes, quakeAge, quakeRadius } from '../../api/quakes.js';
import { getSnowpack, snowLevel, SNOW_LEVELS, SNOW_OFF_SEASON, getReservoirs, getRiverGauges, getFloodGauges, FLOW_CLASSES, FLOOD_BY_STATUS, storageLevel, formatFlow, formatVolume } from '../../api/water.js';
import { getActiveIncidents } from '../../api/wildfire.js';
import { getFireOutlook } from '../../api/fireOutlook.js';
import { useAsync } from '../../hooks/useAsync.js';
import { destination, haversineKm } from '../../lib/geo.js';
import { compass } from '../../utils/format.js';
import HoverTip from './HoverTip.jsx';
import { prefersReducedMotion, styleReady, useGLMap } from './GLMap.jsx';
import { pointsOf, useLayerClick, useSourceLayers, useViewLoad } from './hooks.js';
import { useRefreshKey } from '../refresh.js';

export const USGS_QUAKE_CREDIT = 'Earthquakes: <a href="https://earthquake.usgs.gov/" target="_blank" rel="noopener">USGS</a>';
export const SNOTEL_CREDIT = 'Snowpack: <a href="https://www.nrcs.usda.gov/wps/portal/wcc/home/" target="_blank" rel="noopener">USDA NRCS SNOTEL</a>';
export const WATER_CREDIT = 'Water: <a href="https://waterdata.usgs.gov/" target="_blank" rel="noopener">USGS</a>, <a href="https://water.noaa.gov/" target="_blank" rel="noopener">NOAA NWPS</a>, reservoir operators';
export const INCIDENT_CREDIT = 'Fire incidents: <a href="https://data-nifc.opendata.arcgis.com/" target="_blank" rel="noopener">NIFC WFIGS</a>';

// Hydrography (rivers, streams, lakes) from The National Map. US only.
export const HYDRO_TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSHydroCached/MapServer/tile/{z}/{y}/{x}';
export const HYDRO_CREDIT = 'Hydrography: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank" rel="noopener">USGS The National Map</a>';

// Leaflet zooms are one higher than MapLibre's (256 vs 512 px tiles).
export const RIVER_MIN_ZOOM = 6;
export const FLOOD_MIN_ZOOM = 4;
export const FIRE_MIN_ZOOM = 3;
const SNOW_CLUSTER_UNTIL = 6;

const selectedRing = (base) => ({
  'circle-stroke-color': ['case', ['get', 'selected'], '#ffffff', base],
  'circle-stroke-width': ['case', ['get', 'selected'], 3, 1],
});
const ago = (time) => {
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} hr ago` : `${Math.round(hours / 24)} days ago`;
};
const pick = (items) => new Map((items ?? []).map((x) => [String(x.id), x]));

// ------------------------------------------------------------ earthquakes

const RIPPLE_MS = 2000;

/**
 * Rings around the last hour's quakes travel outward and fade, one every two
 * seconds (about 30 frames a second, paused with the tab). Readers who prefer
 * less motion keep the still ring.
 */
function useRipple(layerId, on) {
  const { map, styleKey } = useGLMap();
  useEffect(() => {
    if (!map || !on || prefersReducedMotion()) return undefined;
    let frame;
    let last = 0;
    const tick = (t) => {
      frame = requestAnimationFrame(tick);
      if (t - last < 33) return;
      last = t;
      if (!styleReady(map) || !map.getLayer(layerId)) return;
      const p = (t % RIPPLE_MS) / RIPPLE_MS;
      map.setPaintProperty(layerId, 'circle-radius', ['+', ['get', 'r'], 3 + p * 22]);
      map.setPaintProperty(layerId, 'circle-stroke-opacity', 0.85 * (1 - p));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [map, styleKey, layerId, on]);
}

/** USGS earthquakes: size by magnitude, color by age; the last hour gets a ring. */
export function QuakeLayer({ imperial, onStatus, onSelect, selectedId }) {
  const refreshKey = useRefreshKey();
  const quakes = useAsync(() => getQuakes(), [refreshKey], 'quakes');
  const list = quakes.data;
  useEffect(() => {
    const day = (list ?? []).filter((q) => Date.now() - q.time < 864e5);
    const strongest = day.reduce((a, q) => (!a || q.mag > a.mag ? q : a), null);
    onStatus?.({ loading: quakes.loading, error: quakes.error, count: list?.length, strongest, items: list });
  }, [onStatus, list, quakes.loading, quakes.error]);

  const byId = useMemo(() => pick(list), [list]);
  const anyRecent = useMemo(() => (list ?? []).some((q) => Date.now() - q.time < 3.6e6), [list]);
  useRipple('quakes-recent', anyRecent);
  const data = useMemo(
    () =>
      pointsOf(list, (q) => ({
        id: String(q.id),
        r: quakeRadius(q.mag),
        color: quakeAge(q.time)?.color ?? '#999',
        recent: Date.now() - q.time < 3.6e6,
        selected: String(q.id) === String(selectedId),
        tip: `M${q.mag.toFixed(1)} ${q.place}, ${ago(q.time)}, ${imperial ? `${Math.round(q.depthKm * 0.621)} mi` : `${Math.round(q.depthKm)} km`} deep${q.tsunami ? ', tsunami message issued' : ''}. Click for details.`,
      })),
    [list, selectedId, imperial]
  );
  useSourceLayers(
    'quakes',
    list ? { type: 'geojson', data, attribution: USGS_QUAKE_CREDIT } : null,
    [
      {
        id: 'quakes-recent',
        type: 'circle',
        filter: ['get', 'recent'],
        paint: { 'circle-radius': ['+', ['get', 'r'], 9], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.7 },
      },
      { id: 'quakes-dot', type: 'circle', paint: { 'circle-radius': ['get', 'r'], 'circle-color': ['get', 'color'], 'circle-opacity': 0.75, ...selectedRing('rgba(0,0,0,0.6)') } },
    ],
    'marker'
  );
  useLayerClick('quakes-dot', onSelect && ((f) => onSelect({ kind: 'quake', item: byId.get(f.properties.id) })));
  return <HoverTip layers={['quakes-dot']} text={(f) => f.properties.tip} />;
}

// ------------------------------------------------------------ snowpack

/** SNOTEL sites by snowpack against normal for the date; clustered when zoomed out. */
export function SnowpackLayer({ imperial, onStatus, onSelect, selectedId }) {
  const { map } = useGLMap();
  const refreshKey = useRefreshKey();
  const snow = useAsync(() => getSnowpack(), [refreshKey], 'snowpack');
  const stations = snow.data?.stations;
  useEffect(() => {
    onStatus?.({ loading: snow.loading, error: snow.error, count: stations?.length, items: stations });
  }, [onStatus, stations, snow.loading, snow.error]);

  const byId = useMemo(() => pick(stations), [stations]);
  const data = useMemo(
    () =>
      pointsOf(stations, (s) => ({
        id: String(s.id),
        color: snowLevel(s.percentOfMedian).color,
        pct: s.percentOfMedian ?? -1,
        hasPct: s.percentOfMedian === null ? 0 : 1,
        r: 4 + Math.min(6, Math.sqrt(s.sweIn) * 2),
        selected: String(s.id) === String(selectedId),
        tip: `${s.name}: ${imperial ? `${s.sweIn.toFixed(1)} in` : `${Math.round(s.sweIn * 25.4)} mm`} of water in the snow${s.percentOfMedian !== null ? `, ${Math.round(s.percentOfMedian)}% of normal for the date` : ''}. Click for the season.`,
      })),
    [stations, selectedId, imperial]
  );
  // Clusters carry the sum of known percentages and how many there are, for an average.
  const source = stations
    ? {
        type: 'geojson',
        data,
        attribution: SNOTEL_CREDIT,
        cluster: true,
        clusterMaxZoom: SNOW_CLUSTER_UNTIL - 1,
        clusterRadius: 23,
        clusterProperties: { pctSum: ['+', ['case', ['==', ['get', 'hasPct'], 1], ['get', 'pct'], 0]], pctN: ['+', ['get', 'hasPct']] },
      }
    : null;
  const average = ['case', ['>', ['get', 'pctN'], 0], ['/', ['get', 'pctSum'], ['get', 'pctN']], -1];
  useSourceLayers(
    'snowpack',
    source,
    [
      {
        id: 'snowpack-cluster',
        type: 'circle',
        filter: ['has', 'point_count'],
        paint: {
          'circle-radius': ['min', 22, ['+', 8, ['*', 2.5, ['sqrt', ['get', 'point_count']]]]],
          'circle-color': clusterColor(average),
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      },
      {
        id: 'snowpack-count',
        type: 'symbol',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true },
        paint: { 'text-color': '#1c1838' },
      },
      {
        id: 'snowpack-site',
        type: 'circle',
        filter: ['!', ['has', 'point_count']],
        paint: { 'circle-radius': ['case', ['get', 'selected'], 9, ['get', 'r']], 'circle-color': ['get', 'color'], 'circle-opacity': ['case', ['==', ['get', 'hasPct'], 1], 0.95, 0.45], ...selectedRing('rgba(0,0,0,0.55)') },
      },
    ],
    'marker'
  );
  useLayerClick('snowpack-site', onSelect && ((f) => onSelect({ kind: 'snow', item: byId.get(f.properties.id) })));
  useLayerClick('snowpack-cluster', (f) => map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(map.getZoom() + 2, SNOW_CLUSTER_UNTIL) }));
  return <HoverTip layers={['snowpack-site']} text={(f) => f.properties.tip} />;
}

/** A cluster's color from its average percent, by the same levels as single sites (-1: none known). */
function clusterColor(average) {
  const rising = [...SNOW_LEVELS].reverse(); // lowest first, for step
  return ['step', average, SNOW_OFF_SEASON.color, 0, rising[0].color, ...rising.slice(1).flatMap((l) => [l.min, l.color])];
}

// ------------------------------------------------------------ water

const FLOW_BY_ID = Object.fromEntries(FLOW_CLASSES.map((c) => [c.id, c]));

/** Reservoir storage, river flow (zoom 6+) and flood forecasts (zoom 4+). show = { reservoirs, rivers, floods }. */
export function WaterLayer({ view, show, imperial, onStatus, onSelect, selectedId }) {
  useSourceLayers(
    'hydro',
    show.waterways ? { type: 'raster', tiles: [HYDRO_TILES], tileSize: 256, maxzoom: 16, attribution: HYDRO_CREDIT } : null,
    [{ id: 'hydro', type: 'raster', paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 } }],
    'weather'
  );
  const refreshKey = useRefreshKey();
  const reservoirs = useAsync(() => (show.reservoirs ? getReservoirs() : Promise.resolve(null)), [show.reservoirs, refreshKey], show.reservoirs);
  const rivers = useViewLoad(getRiverGauges, view, { minZoom: RIVER_MIN_ZOOM, enabled: Boolean(show.rivers) });
  const floods = useViewLoad(getFloodGauges, view, { minZoom: FLOOD_MIN_ZOOM, enabled: Boolean(show.floods) });
  const res = reservoirs.data?.reservoirs;
  const gauges = rivers.data?.gauges;
  const flood = floods.data;

  useEffect(() => {
    onStatus?.({
      reservoirs: show.reservoirs ? { loading: reservoirs.loading, error: reservoirs.error, count: res?.length, items: res } : null,
      rivers: show.rivers ? { needsZoom: rivers.needsZoom, loading: rivers.loading, error: rivers.error, count: gauges?.length, truncated: rivers.data?.truncated } : null,
      floods: show.floods ? { needsZoom: floods.needsZoom, loading: floods.loading, error: floods.error, count: flood?.length } : null,
    });
  }, [onStatus, show.reservoirs, show.rivers, show.floods, res, gauges, flood, reservoirs.loading, reservoirs.error, rivers.loading, rivers.error, rivers.needsZoom, rivers.data, floods.loading, floods.error, floods.needsZoom]);

  const items = useMemo(() => {
    const all = new Map();
    for (const r of show.reservoirs ? res ?? [] : []) all.set(String(r.id), { kind: 'reservoir', item: r });
    for (const g of show.rivers ? gauges ?? [] : []) all.set(String(g.id), { kind: 'gauge', item: g });
    for (const g of show.floods ? flood ?? [] : []) all.set(String(g.id), { kind: 'flood', item: g });
    return all;
  }, [show.reservoirs, show.rivers, show.floods, res, gauges, flood]);

  const data = useMemo(() => {
    const features = [];
    for (const [id, { kind, item }] of items) {
      const selected = id === String(selectedId);
      let props;
      if (kind === 'reservoir') {
        const outer = Math.max(6, Math.min(24, Math.sqrt(item.capacity) / 70));
        const share = Math.max(0, Math.min(1, item.percentFull / 100));
        props = {
          outer,
          inner: Math.max(2, outer * Math.sqrt(share)),
          color: storageLevel(item.percentFull).color,
          tip: `${item.name}: ${Math.round(item.percentFull)}% full, ${formatVolume(item.storage, imperial)} of ${formatVolume(item.capacity, imperial)}${item.percentOfMedian != null ? `, ${Math.round(item.percentOfMedian)}% of usual for the date` : ''}. Click for the past year.`,
        };
      } else if (kind === 'gauge') {
        const status = FLOW_BY_ID[item.status] ?? FLOW_BY_ID.unknown;
        props = { color: status.color, tip: `${item.name}: ${formatFlow(item.flow, imperial)}, ${status.label.toLowerCase()}. Click for the past week.` };
      } else {
        const level = FLOOD_BY_STATUS[item.status];
        props = { color: level.color, quiet: item.status === 'no_flooding', tip: `${item.name}${item.river ? ` on ${item.river}` : ''}: ${level.label}. Click for the forecast.` };
      }
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [item.longitude, item.latitude] }, properties: { id, kind, selected, ...props } });
    }
    return { type: 'FeatureCollection', features };
  }, [items, selectedId, imperial]);

  const is = (kind) => ['==', ['get', 'kind'], kind];
  useSourceLayers(
    'water',
    items.size ? { type: 'geojson', data, attribution: WATER_CREDIT } : null,
    [
      // Reservoirs: the ring is capacity, the filled core is how full.
      { id: 'water-res-ring', type: 'circle', filter: is('reservoir'), paint: { 'circle-radius': ['get', 'outer'], 'circle-color': ['get', 'color'], 'circle-opacity': 0.12, 'circle-stroke-color': ['case', ['get', 'selected'], '#ffffff', ['get', 'color']], 'circle-stroke-width': ['case', ['get', 'selected'], 4, 2] } },
      { id: 'water-res-core', type: 'circle', filter: is('reservoir'), paint: { 'circle-radius': ['get', 'inner'], 'circle-color': ['get', 'color'], 'circle-opacity': 0.9 } },
      { id: 'water-gauge', type: 'circle', filter: is('gauge'), paint: { 'circle-radius': ['case', ['get', 'selected'], 8, 5], 'circle-color': ['get', 'color'], ...selectedRing('rgba(0,0,0,0.55)') } },
      {
        id: 'water-flood',
        type: 'circle',
        filter: is('flood'),
        paint: {
          'circle-radius': ['case', ['get', 'selected'], 10, ['get', 'quiet'], 3, 7],
          'circle-color': ['case', ['get', 'quiet'], ['get', 'color'], '#ffffff'],
          'circle-opacity': ['case', ['get', 'quiet'], 0.6, 0.85],
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': ['case', ['get', 'selected'], 5, ['get', 'quiet'], 1, 3],
        },
      },
    ],
    'marker'
  );
  const select = onSelect && ((f) => onSelect(items.get(f.properties.id)));
  useLayerClick('water-res-ring', select);
  useLayerClick('water-gauge', select);
  useLayerClick('water-flood', select);
  return <HoverTip layers={['water-res-ring', 'water-gauge', 'water-flood']} text={(f) => f.properties.tip} />;
}

// ------------------------------------------------------------ wildfire incidents

function loadIncidents(view) {
  const lat = (view.north + view.south) / 2;
  const lon = (view.east + view.west) / 2;
  return getActiveIncidents({ latitude: lat, longitude: lon }, Math.min(800, haversineKm(lat, lon, view.north, view.east)));
}

/** Where the wind will push a fire over the next 12 hours, as an arrow. */
export function spreadArrow(fire, spread) {
  if (!spread?.steady) return null;
  const km = 6 + spread.speedMph * 0.8;
  const tip = destination(fire.latitude, fire.longitude, spread.toward, km);
  const left = destination(tip[0], tip[1], spread.toward + 150, km * 0.3);
  const right = destination(tip[0], tip[1], spread.toward - 150, km * 0.3);
  const ll = ([lat, lon]) => [lon, lat];
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { part: 'shaft' }, geometry: { type: 'LineString', coordinates: [[fire.longitude, fire.latitude], ll(tip)] } },
      { type: 'Feature', properties: { part: 'head', tip: `Wind pushing toward the ${compass(spread.toward)} over the next 12 hours` }, geometry: { type: 'LineString', coordinates: [ll(left), ll(tip), ll(right)] } },
    ],
  };
}

/** Reported wildfires sized by acres, with a glow behind large uncontained ones. */
export function FireIncidents({ view, units, onStatus, onSelect, selectedId }) {
  const { data: fires, loading, error, needsZoom } = useViewLoad(loadIncidents, view, { minZoom: FIRE_MIN_ZOOM });
  useEffect(() => {
    onStatus?.({ loading, error, needsZoom, count: fires?.length, items: fires });
  }, [onStatus, fires, loading, error, needsZoom]);
  const selected = (fires ?? []).find((f) => String(f.id) === String(selectedId)) ?? null;
  const outlook = useAsync(() => (selected ? getFireOutlook(selected, units) : Promise.resolve(null)), [selected?.id, units]);

  const byId = useMemo(() => pick(fires), [fires]);
  const data = useMemo(
    () =>
      pointsOf(fires, (f) => ({
        id: String(f.id),
        r: Math.min(22, 5 + Math.sqrt(f.acres ?? 0) / 12),
        glow: (f.acres ?? 0) >= 1000 && !(f.contained >= 100),
        glowR: Math.min(45, 15 + Math.sqrt(f.acres ?? 0) / 8),
        selected: String(f.id) === String(selectedId),
        tip: `${f.name}${f.acres ? `: ${Math.round(f.acres).toLocaleString()} acres` : ''}${f.contained != null ? `, ${f.contained}% contained` : ''}. Click for details and wind.`,
      })),
    [fires, selectedId]
  );
  useSourceLayers(
    'incidents',
    fires ? { type: 'geojson', data, attribution: INCIDENT_CREDIT } : null,
    [
      { id: 'incidents-glow', type: 'circle', filter: ['get', 'glow'], paint: { 'circle-radius': ['get', 'glowR'], 'circle-color': '#ff6a3d', 'circle-opacity': 0.35, 'circle-blur': 1 } },
      { id: 'incidents-dot', type: 'circle', paint: { 'circle-radius': ['get', 'r'], 'circle-color': '#ff6a3d', 'circle-opacity': 0.55, 'circle-stroke-color': ['case', ['get', 'selected'], '#ffffff', '#ff6a3d'], 'circle-stroke-width': ['case', ['get', 'selected'], 3, 2] } },
    ],
    'marker'
  );
  const arrow = useMemo(() => (selected ? spreadArrow(selected, outlook.data?.spread) : null), [selected, outlook.data]);
  useSourceLayers(
    'spread',
    arrow ? { type: 'geojson', data: arrow } : null,
    [
      { id: 'spread-shaft', type: 'line', filter: ['==', ['get', 'part'], 'shaft'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 3, 'line-dasharray': [2.5, 2] } },
      { id: 'spread-head', type: 'line', filter: ['==', ['get', 'part'], 'head'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 3 } },
    ],
    'marker'
  );
  useLayerClick('incidents-dot', onSelect && ((f) => onSelect({ kind: 'fire', item: byId.get(f.properties.id) })));
  return <HoverTip layers={['incidents-dot', 'spread-head']} text={(f) => f.properties.tip} />;
}
