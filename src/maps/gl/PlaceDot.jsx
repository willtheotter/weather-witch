import { useSourceLayers } from './hooks.js';

const INK = {
  dark: { text: '#f1ece0', halo: '#0c1430' },
  light: { text: '#1c1838', halo: '#f8f7fc' },
};

/**
 * The chosen place: a purple dot with a pale ring and its name beside it,
 * above the map's own labels (which give way to it).
 */
export default function PlaceDot({ place, tone = 'dark' }) {
  const ink = INK[tone] ?? INK.dark;
  useSourceLayers(
    'place',
    {
      type: 'geojson',
      data: { type: 'Feature', geometry: { type: 'Point', coordinates: [place.longitude, place.latitude] }, properties: { name: place.name } },
    },
    [
      { id: 'place-ring', type: 'circle', paint: { 'circle-radius': 11, 'circle-color': '#f1ece0', 'circle-opacity': 0.9 } },
      { id: 'place-dot', type: 'circle', paint: { 'circle-radius': 7, 'circle-color': '#5b2c83', 'circle-stroke-color': '#c7adf5', 'circle-stroke-width': 1.5 } },
      {
        id: 'place-name',
        type: 'symbol',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 14,
          'text-anchor': 'left',
          'text-offset': [1.1, 0],
          'text-allow-overlap': true,
        },
        paint: { 'text-color': ink.text, 'text-halo-color': ink.halo, 'text-halo-width': 1.6 },
      },
    ],
    'marker'
  );
  return null;
}
