// Map styles for the Maps section. "standard" renders the existing BaseTiles;
// the rest are tile stacks. Layers marked `labels` draw above the weather.

const esri = (path) => `https://server.arcgisonline.com/ArcGIS/rest/services/${path}/MapServer/tile/{z}/{y}/{x}`;
const ESRI = 'Tiles &copy; Esri and its data partners';

export const BASEMAPS = [
  { id: 'standard', label: 'Standard' },
  {
    id: 'terrain',
    label: 'Terrain',
    relief: false, // already shaded, with contour lines
    layers: [
      {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        subdomains: 'abc',
        maxNativeZoom: 17,
        attribution: 'Map data &copy; OpenStreetMap contributors, SRTM. Style &copy; OpenTopoMap (CC-BY-SA)',
      },
    ],
  },
  {
    id: 'satellite',
    label: 'Satellite',
    relief: false,
    layers: [
      { url: esri('World_Imagery'), maxNativeZoom: 18, attribution: `${ESRI}, Maxar, Earthstar Geographics` },
      { url: esri('Reference/World_Boundaries_and_Places'), maxNativeZoom: 18, labels: true },
    ],
  },
  {
    id: 'topo',
    label: 'Topographic',
    layers: [{ url: esri('World_Topo_Map'), maxNativeZoom: 18, attribution: ESRI }],
  },
  {
    id: 'usgs',
    label: 'USGS topo (US)',
    usOnly: true,
    layers: [
      {
        url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
        maxNativeZoom: 16,
        attribution: 'USGS The National Map',
      },
    ],
  },
  {
    id: 'physical',
    label: 'Physical relief',
    relief: false,
    note: 'Physical relief is a continent-scale map, so it softens past zoom 8.',
    layers: [{ url: esri('World_Physical_Map'), maxNativeZoom: 8, attribution: `${ESRI}, US National Park Service` }],
  },
  {
    id: 'ocean',
    label: 'Ocean floor',
    note: 'Shades seafloor depth; land is muted.',
    layers: [
      { url: esri('Ocean/World_Ocean_Base'), maxNativeZoom: 13, attribution: `${ESRI}, GEBCO, NOAA` },
      { url: esri('Ocean/World_Ocean_Reference'), maxNativeZoom: 13, labels: true },
    ],
  },
  {
    id: 'light',
    label: 'Light gray',
    layers: [
      { url: esri('Canvas/World_Light_Gray_Base'), maxNativeZoom: 16, attribution: ESRI },
      { url: esri('Canvas/World_Light_Gray_Reference'), maxNativeZoom: 16, labels: true },
    ],
  },
  {
    id: 'dark',
    label: 'Dark gray',
    tone: 'dark',
    layers: [
      { url: esri('Canvas/World_Dark_Gray_Base'), maxNativeZoom: 16, attribution: ESRI },
      { url: esri('Canvas/World_Dark_Gray_Reference'), maxNativeZoom: 16, labels: true },
    ],
  },
];

export const RELIEF_TILES = {
  light: esri('Elevation/World_Hillshade'),
  dark: esri('Elevation/World_Hillshade_Dark'),
};

export const basemapById = (id) => BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0];
