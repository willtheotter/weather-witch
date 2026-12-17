import { useEffect, useMemo } from 'react';
import { AQI_LEVELS, getAirSensors } from '../../api/air.js';
import HoverTip from './HoverTip.jsx';
import { pointsOf, useLayerClick, useSourceLayers, useViewLoad } from './hooks.js';

export const AIRNOW_CREDIT = 'Air quality: <a href="https://www.airnow.gov/" target="_blank" rel="noopener">U.S. EPA AirNow</a> and partners';
export const AIR_MIN_ZOOM = 6;

// EPA's official AQI colors, by category.
const colorByAqi = ['step', ['get', 'aqi'], AQI_LEVELS[0].color, ...AQI_LEVELS.slice(0, -1).flatMap((l, i) => [l.max + 1, AQI_LEVELS[i + 1].color])];

/** EPA AirNow monitors (zoom 6 and closer), colored by AQI category. */
export default function AirLayer({ view, onStatus, onSelect, selectedId }) {
  const { data, loading, error, needsZoom } = useViewLoad(getAirSensors, view, { minZoom: AIR_MIN_ZOOM });
  const sensors = data?.sensors;
  useEffect(() => {
    onStatus?.({ loading, error, needsZoom, count: sensors?.length, items: sensors });
  }, [onStatus, sensors, loading, error, needsZoom]);

  const byId = useMemo(() => new Map((sensors ?? []).map((s) => [String(s.id), s])), [sensors]);
  const geojson = useMemo(
    () => pointsOf(sensors, (s) => ({ id: String(s.id), aqi: Math.round(s.aqi), name: s.name, parameter: s.parameter, selected: String(s.id) === String(selectedId) })),
    [sensors, selectedId]
  );
  useSourceLayers(
    'air',
    sensors ? { type: 'geojson', data: geojson, attribution: AIRNOW_CREDIT } : null,
    [
      {
        id: 'air-dot',
        type: 'circle',
        paint: {
          'circle-radius': ['case', ['get', 'selected'], 10, 7],
          'circle-color': colorByAqi,
          'circle-stroke-color': ['case', ['get', 'selected'], '#ffffff', 'rgba(0,0,0,0.6)'],
          'circle-stroke-width': ['case', ['get', 'selected'], 3, 1],
        },
      },
      {
        id: 'air-value',
        type: 'symbol',
        minzoom: 8,
        layout: { 'text-field': ['to-string', ['get', 'aqi']], 'text-font': ['Noto Sans Bold'], 'text-size': 10, 'text-allow-overlap': true },
        paint: { 'text-color': ['step', ['get', 'aqi'], '#1c1838', 151, '#ffffff'] },
      },
    ],
    'marker'
  );
  useLayerClick('air-dot', onSelect && ((f) => onSelect({ kind: 'air', item: byId.get(String(f.properties.id)) })));
  return <HoverTip layers={['air-dot']} text={(f) => `${f.properties.name}: AQI ${f.properties.aqi} from ${f.properties.parameter}. Click for the past day.`} />;
}
