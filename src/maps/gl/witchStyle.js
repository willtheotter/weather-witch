// Weather Witch's own map style, drawn from OpenFreeMap's vector tiles
// (OpenMapTiles schema; no key, no limits, no cookies). Midnight navy land,
// muted labels, purple accents. Red is never used here: it's for hazards.
//
// Invisible anchor layers set the stacking order for everything we add:
//   weather-anchor: rasters (radar, clouds, color grids) go just below it,
//                   above land, water and roads
//   polygon-anchor: areas (alerts, drought, fire perimeters) go just below
//                   it, above the rasters; borders and labels stay on top
//   marker-anchor:  points go just below it, above labels
import { basemapById } from '../basemaps.js';

export const WEATHER_ANCHOR = 'weather-anchor';
export const POLYGON_ANCHOR = 'polygon-anchor';
export const MARKER_ANCHOR = 'marker-anchor';

const OFM = 'https://tiles.openfreemap.org';
export const OFM_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const TONES = {
  dark: {
    land: '#0c1430',
    landAlt: '#101a3a',
    park: '#12203f',
    ice: '#1a2550',
    water: '#070d22',
    waterLine: '#16224a',
    road: '#1a2350',
    roadMajor: '#262d62',
    border: '#9a7fd1',
    borderState: '#6c5f9e',
    coast: '#5a6aa6',
    building: '#141d40',
    label: '#c3c7df',
    labelStrong: '#ece9f7',
    halo: '#0a1129',
    waterLabel: '#55618f',
  },
  light: {
    land: '#eceaf5',
    landAlt: '#e3e0ef',
    park: '#dfe5e6',
    ice: '#f7f7fb',
    water: '#c9d3e6',
    waterLine: '#b5c1da',
    road: '#ffffff',
    roadMajor: '#d7cfe8',
    border: '#5b2c83',
    borderState: '#a99cc6',
    coast: '#8c9bc0',
    building: '#dcd8e8',
    label: '#545074',
    labelStrong: '#1c1838',
    halo: '#f8f7fc',
    waterLabel: '#5d6f94',
  },
};

const FONT = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];
const FONT_ITALIC = ['Noto Sans Italic'];
const name = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];

const anchor = (id) => ({ id, type: 'background', paint: { 'background-opacity': 0 } });

function vectorLayers(c) {
  const v = (id, layer, type, rest) => ({ id, type, source: 'openmaptiles', 'source-layer': layer, ...rest });
  const roads = (id, classes, minzoom, color, width) =>
    v(id, 'transportation', 'line', {
      minzoom,
      filter: ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], minzoom, width[0], 16, width[1]] },
    });
  const place = (id, classes, minzoom, size, color, font = FONT) =>
    v(id, 'place', 'symbol', {
      minzoom,
      filter: ['match', ['get', 'class'], classes, true, false],
      layout: {
        'text-field': name,
        'text-font': font,
        'text-size': ['interpolate', ['linear'], ['zoom'], minzoom, size[0], 12, size[1]],
        'text-max-width': 8,
        ...(classes.includes('state') ? { 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 } : {}),
      },
      paint: { 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': 1.8, 'text-halo-blur': 0.4 },
    });

  const base = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    v('landcover-ice', 'landcover', 'fill', { filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': c.ice, 'fill-opacity': 0.6 } }),
    v('landcover-wood', 'landcover', 'fill', { filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': c.landAlt, 'fill-opacity': 0.6 } }),
    v('park', 'park', 'fill', { paint: { 'fill-color': c.park, 'fill-opacity': 0.5 } }),
    v('water', 'water', 'fill', { filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } }),
    v('waterway', 'waterway', 'line', { minzoom: 8, paint: { 'line-color': c.waterLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 14, 2] } }),
    v('building', 'building', 'fill', { minzoom: 14, paint: { 'fill-color': c.building, 'fill-opacity': 0.7 } }),
    roads('road-minor', ['minor', 'service', 'tertiary'], 11, c.road, [0.4, 3]),
    roads('road-major', ['primary', 'secondary', 'trunk'], 7, c.road, [0.5, 6]),
    roads('road-motorway', ['motorway'], 5, c.roadMajor, [0.6, 8]),
  ];
  const above = [
    // Coastlines stay visible over radar and other weather.
    v('coastline', 'water', 'line', {
      filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['match', ['get', 'class'], ['ocean', 'sea', 'lake'], true, false]],
      paint: { 'line-color': c.coast, 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.4, 10, 1.2], 'line-opacity': 0.8 },
    }),
    v('boundary-state', 'boundary', 'line', {
      minzoom: 3,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': c.borderState, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.5, 10, 1.4], 'line-dasharray': [3, 2] },
    }),
    v('boundary-country', 'boundary', 'line', {
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1], ['!=', ['get', 'disputed'], 1]],
      paint: { 'line-color': c.border, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 10, 2] },
    }),
    v('water-name', 'water_name', 'symbol', {
      filter: ['==', ['geometry-type'], 'Point'],
      layout: { 'text-field': name, 'text-font': FONT_ITALIC, 'text-size': 12, 'text-max-width': 6, 'text-letter-spacing': 0.1 },
      paint: { 'text-color': c.waterLabel, 'text-halo-color': c.halo, 'text-halo-width': 1 },
    }),
    v('road-name', 'transportation_name', 'symbol', {
      minzoom: 13,
      layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': FONT, 'text-size': 11 },
      paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.2 },
    }),
    place('place-village', ['village', 'hamlet', 'suburb'], 10, [10, 12], c.label),
    place('place-town', ['town'], 7, [10, 13], c.label),
    place('place-state', ['state'], 3, [9, 12], c.label),
    place('place-city', ['city'], 3, [11, 16], c.labelStrong),
    place('place-country', ['country'], 1, [10, 14], c.labelStrong, FONT_BOLD),
  ];
  return { base, above };
}

const expand = (url, subdomains = 'abc') => (url.includes('{s}') ? [...subdomains].map((s) => url.replace('{s}', s)) : [url]);

/** Raster tile stacks (satellite, topo…) as a MapLibre style, with the same anchors. */
function rasterLayers(def) {
  const sources = {};
  const base = [];
  const labels = [];
  def.layers.forEach((l, i) => {
    sources[`basemap${i}`] = {
      type: 'raster',
      tiles: expand(l.url, l.subdomains),
      tileSize: 256,
      maxzoom: l.maxNativeZoom ?? 18,
      attribution: l.attribution ?? '',
    };
    (l.labels ? labels : base).push({ id: `basemap${i}`, type: 'raster', source: `basemap${i}` });
  });
  return { sources, base, above: labels };
}

const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const DEM_SOURCE = {
  type: 'raster-dem',
  tiles: [DEM_TILES],
  encoding: 'terrarium',
  tileSize: 256,
  maxzoom: 15,
  attribution: 'Elevation: Terrain Tiles on AWS (Mapzen, SRTM and others)',
};

/**
 * The full MapLibre style for a basemap choice.
 *   basemap: an id from BASEMAPS ('standard' is the vector Witch style)
 *   tone:    'dark' | 'light' (the site theme)
 *   relief:  add hill shading
 */
export function witchStyle({ basemap = 'standard', tone = 'dark', relief = false } = {}) {
  const def = basemapById(basemap);
  const c = TONES[tone] ?? TONES.dark;
  const vector = !def.layers?.length;
  const { sources, base, above } = vector
    ? { sources: { openmaptiles: { type: 'vector', url: `${OFM}/planet`, attribution: OFM_ATTRIBUTION } }, ...vectorLayers(c) }
    : rasterLayers(def);

  const shade =
    relief && def.relief !== false
      ? [
          {
            id: 'relief',
            type: 'hillshade',
            source: 'relief-dem',
            paint: {
              'hillshade-exaggeration': 0.4,
              'hillshade-shadow-color': tone === 'dark' ? '#02040d' : '#5a5570',
              'hillshade-highlight-color': tone === 'dark' ? '#2a3466' : '#ffffff',
            },
          },
        ]
      : [];
  if (shade.length) sources['relief-dem'] = { ...DEM_SOURCE };

  return {
    version: 8,
    glyphs: `${OFM}/fonts/{fontstack}/{range}.pbf`,
    sources,
    layers: [...base, ...shade, anchor(WEATHER_ANCHOR), anchor(POLYGON_ANCHOR), ...above, anchor(MARKER_ANCHOR)],
  };
}

