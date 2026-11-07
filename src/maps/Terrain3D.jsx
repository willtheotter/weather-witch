import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { basemapById } from './basemaps.js';

// Free global elevation tiles (AWS Open Data "Terrain Tiles", terrarium encoding).
const DEM = {
  type: 'raster-dem',
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium',
  tileSize: 256,
  maxzoom: 15,
  attribution: 'Elevation: Terrain Tiles on AWS (Mapzen, SRTM and others)',
};
const FALLBACK = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
  maxNativeZoom: 18,
  attribution: 'Tiles &copy; Esri',
};
const SKY = {
  'sky-color': '#6fa8dc',
  'horizon-color': '#dce8f4',
  'fog-color': '#e6eef6',
  'sky-horizon-blend': 0.5,
  'horizon-fog-blend': 0.6,
  'fog-ground-blend': 0.5,
};

const expand = (url, subdomains = 'abc') => (url.includes('{s}') ? [...subdomains].map((s) => url.replace('{s}', s)) : [url]);

function buildStyle(styleId, exaggeration) {
  const def = basemapById(styleId);
  const layers = def.layers?.length ? def.layers : [FALLBACK];
  const sources = { dem: DEM, hills: { ...DEM } };
  const base = [];
  const labels = [];
  layers.forEach((l, i) => {
    sources[`tiles${i}`] = {
      type: 'raster',
      tiles: expand(l.url, l.subdomains),
      tileSize: 256,
      maxzoom: l.maxNativeZoom ?? 18,
      attribution: l.attribution ?? '',
    };
    (l.labels ? labels : base).push({ id: `tiles${i}`, type: 'raster', source: `tiles${i}` });
  });
  const shade =
    def.relief === false
      ? []
      : [{ id: 'hillshade', type: 'hillshade', source: 'hills', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#3d3a35' } }];
  // An invisible marker layer keeps weather overlays under the place labels.
  return {
    version: 8,
    sources,
    layers: [...base, ...shade, { id: 'overlay-anchor', type: 'background', paint: { 'background-opacity': 0 } }, ...labels],
    terrain: { source: 'dem', exaggeration },
  };
}

/**
 * Tilted 3D terrain with the chosen map style draped over it, plus whatever the
 * active layer can show in 3D:
 *   rasters:  [{ id, tiles: [url], maxzoom, opacity }]   radar, satellite clouds, waterways
 *   polygons: [{ id, data, color }]                      fire perimeters, drought
 *   points:   [{ id, kind, data }]                       GeoJSON points with color, radius, id
 * Clicking the ground calls onPick(lat, lng); clicking a point calls onPickFeature({ kind, id }).
 */
export default function Terrain3D({
  place,
  styleId,
  exaggeration,
  rasters = [],
  polygons = [],
  points = [],
  orbit = false,
  onPick,
  onPickFeature,
  colors,
}) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const ready = useRef(false);
  const latest = useRef({});
  latest.current = { exaggeration, rasters, polygons, points, onPick, onPickFeature };

  const sync = () => {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const { rasters: r, polygons: g, points: p } = latest.current;
    const wanted = new Set([...r.map((x) => `ras-${x.id}`), ...g.map((x) => `poly-${x.id}`), ...p.map((x) => `pts-${x.id}`)]);
    const root = (id) => id.replace(/-line$/, '');

    for (const layer of map.getStyle().layers) {
      if (/^(ras|poly|pts)-/.test(layer.id) && !wanted.has(root(layer.id))) map.removeLayer(layer.id);
    }
    for (const id of Object.keys(map.getStyle().sources)) {
      if (/^(ras|poly|pts)-/.test(id) && !wanted.has(id)) map.removeSource(id);
    }

    for (const x of r) {
      const id = `ras-${x.id}`;
      const key = x.tiles.join('|');
      if (map.getSource(id) && map.getSource(id).wwKey !== key) {
        map.removeLayer(id);
        map.removeSource(id);
      }
      if (!map.getSource(id)) {
        map.addSource(id, { type: 'raster', tiles: x.tiles, tileSize: 256, maxzoom: x.maxzoom ?? 12, attribution: x.attribution ?? '' });
        map.getSource(id).wwKey = key;
        map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': x.opacity ?? 0.75 } }, 'overlay-anchor');
      } else {
        map.setPaintProperty(id, 'raster-opacity', x.opacity ?? 0.75);
      }
    }

    for (const x of g) {
      const id = `poly-${x.id}`;
      const color = ['coalesce', ['get', 'color'], x.color ?? '#ff6a3d'];
      if (map.getSource(id)) {
        map.getSource(id).setData(x.data);
        continue;
      }
      map.addSource(id, { type: 'geojson', data: x.data });
      map.addLayer({ id, type: 'fill', source: id, paint: { 'fill-color': color, 'fill-opacity': 0.4 } }, 'overlay-anchor');
      map.addLayer({ id: `${id}-line`, type: 'line', source: id, paint: { 'line-color': color, 'line-width': 1.5 } }, 'overlay-anchor');
    }

    for (const x of p) {
      const id = `pts-${x.id}`;
      if (map.getSource(id)) {
        map.getSource(id).setData(x.data);
        continue;
      }
      map.addSource(id, { type: 'geojson', data: x.data });
      map.addLayer({
        id,
        type: 'circle',
        source: id,
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['get', 'radius'],
          'circle-opacity': 0.85,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.2,
        },
      });
      map.on('click', id, (e) => {
        const f = e.features?.[0];
        if (!f) return;
        e.originalEvent.wwHandled = true;
        latest.current.onPickFeature?.({ kind: x.kind, id: f.properties.id });
      });
      map.on('mouseenter', id, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', id, () => {
        map.getCanvas().style.cursor = '';
      });
    }
  };

  useEffect(() => {
    ready.current = false;
    const map = new maplibregl.Map({
      container: container.current,
      style: buildStyle(styleId, latest.current.exaggeration),
      center: [place.longitude, place.latitude],
      zoom: 10,
      pitch: 68,
      bearing: -20,
      maxPitch: 85,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl(), 'bottom-left');
    new maplibregl.Marker({ color: colors.ember }).setLngLat([place.longitude, place.latitude]).addTo(map);
    map.on('load', () => {
      try {
        map.setSky?.(SKY);
      } catch {
        // Without sky support the horizon just stays plain.
      }
      ready.current = true;
      sync();
    });
    map.on('click', (e) => {
      if (e.originalEvent.wwHandled) return;
      latest.current.onPick?.(e.lngLat.lat, e.lngLat.lng);
    });
    mapRef.current = map;
    return () => {
      ready.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [place.latitude, place.longitude, styleId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ready.current) mapRef.current?.setTerrain({ source: 'dem', exaggeration });
  }, [exaggeration]);

  useEffect(sync, [rasters, polygons, points]); // eslint-disable-line react-hooks/exhaustive-deps

  // Slow orbit around the center; any drag, touch or scroll stops it.
  useEffect(() => {
    const map = mapRef.current;
    if (!orbit || !map) return undefined;
    let frame = 0;
    let stopped = false;
    const spin = () => {
      if (stopped) return;
      map.rotateTo(map.getBearing() + 0.06, { duration: 0 });
      frame = requestAnimationFrame(spin);
    };
    const stop = () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
    map.once('mousedown', stop);
    map.once('touchstart', stop);
    map.once('wheel', stop);
    frame = requestAnimationFrame(spin);
    return stop;
  }, [orbit]);

  return <div ref={container} className="map map-3d" aria-label="3D terrain map" />;
}
