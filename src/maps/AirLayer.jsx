import { useEffect } from 'react';
import { CircleMarker, Tooltip } from 'react-leaflet';
import { aqiLevel, getAirSensors } from '../api/air.js';
import { useViewData } from './useViewData.js';

export const AIR_MIN_ZOOM = 6;

const stamp = (utc) => {
  const t = Date.parse(/Z$/.test(utc) ? utc : `${utc}Z`);
  return Number.isFinite(t) ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
};

/** EPA AirNow monitors, colored by the official AQI categories. */
export default function AirLayer({ onStatus, onSelect, selectedId }) {
  const { data, loading, error, needsZoom } = useViewData(getAirSensors, { minZoom: AIR_MIN_ZOOM });
  const sensors = data?.sensors ?? [];

  useEffect(() => {
    onStatus?.({ loading, error, needsZoom, count: data?.sensors?.length, items: data?.sensors });
  }, [onStatus, data, loading, error, needsZoom]);

  return sensors.map((s) => {
    const level = aqiLevel(s.aqi);
    return (
      <CircleMarker
        key={s.id}
        center={[s.latitude, s.longitude]}
        radius={s.id === selectedId ? 9 : 7}
        bubblingMouseEvents={false}
        eventHandlers={{ click: () => onSelect?.({ kind: 'air', item: s }) }}
        pathOptions={{
          color: s.id === selectedId ? '#ffffff' : 'rgba(0,0,0,0.6)',
          weight: s.id === selectedId ? 3 : 1,
          fillColor: level.color,
          fillOpacity: 0.95,
        }}
      >
        <Tooltip>
          <strong>{s.name}</strong>
          <br />
          AQI {Math.round(s.aqi)} ({level.label.toLowerCase()}) from {s.parameter}
          <br />
          Measured {stamp(s.time)}
          {s.agency ? ` by ${s.agency}` : ''}. Click for the past day.
        </Tooltip>
      </CircleMarker>
    );
  });
}
