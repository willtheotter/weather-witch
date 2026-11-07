// Map layers, grouped for the picker.
export const LAYER_GROUPS = [
  {
    id: 'weather',
    label: 'Weather',
    layers: [
      { id: 'rain', label: 'Rain' },
      { id: 'wind', label: 'Wind' },
      { id: 'temperature', label: 'Temperature' },
      { id: 'clouds', label: 'Clouds' },
      { id: 'alerts', label: 'Alerts' },
    ],
  },
  {
    id: 'fire',
    label: 'Fire and air',
    layers: [
      { id: 'fires', label: 'Fires' },
      { id: 'fireDanger', label: 'Fire danger' },
      { id: 'smoke', label: 'Smoke' },
      { id: 'air', label: 'Air monitors' },
    ],
  },
  {
    id: 'land',
    label: 'Water and land',
    layers: [
      { id: 'water', label: 'Water' },
      { id: 'snowpack', label: 'Snowpack' },
      { id: 'snow', label: 'Snow depth' },
      { id: 'drought', label: 'Drought' },
      { id: 'ocean', label: 'Ocean' },
      { id: 'quakes', label: 'Earthquakes' },
    ],
  },
];

export const NONE = { id: 'none', label: 'Map only' };
export const SATELLITE = { id: 'satellite', label: 'Satellite photo' };

export const ALL_LAYERS = [...LAYER_GROUPS.flatMap((g) => g.layers), NONE];
export const isLayer = (id) => ALL_LAYERS.some((l) => l.id === id);
export const layerLabel = (id) => [...ALL_LAYERS, SATELLITE].find((l) => l.id === id)?.label ?? id;

// What the swipe comparison can put on the right-hand side.
export const COMPARE_CHOICES = [SATELLITE, ...LAYER_GROUPS.flatMap((g) => g.layers)];
