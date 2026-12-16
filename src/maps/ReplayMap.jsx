import { useCallback, useEffect, useMemo, useState } from 'react';
import BaseTiles from './BaseTiles.jsx';
import { CircleMarker, MapContainer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import GridLayer from './GridLayer.jsx';
import { getGrid } from '../api/openMeteo.js';
import { UNIT_SYSTEMS } from '../config.js';
import { legendStops } from '../lib/colorScales.js';
import { addDays, isoDate, round } from '../utils/format.js';
import { cToUser, mmToUser, msToUser, precipDigits } from '../lib/units.js';

const VARIABLES = [
  { id: 'precipitation', label: 'Rain', scale: 'precipitation' },
  { id: 'wind_gusts_10m', label: 'Wind gusts', scale: 'gusts' },
  { id: 'temperature_2m', label: 'Temperature', scale: 'temperature' },
];
const MAX_DAYS = 7;
function frameLabel(unixSeconds, offsetSeconds) {
  return new Date((unixSeconds + offsetSeconds) * 1000).toLocaleString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
  });
}

/** Hour-by-hour replay of a past event from the reanalysis archive. */
export default function ReplayMap({ event, units, theme, colors }) {
  const [variableId, setVariableId] = useState('precipitation');
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState(null);
  const variable = VARIABLES.find((v) => v.id === variableId);

  const lastDay = isoDate(addDays(new Date(`${event.start}T12:00:00`), MAX_DAYS - 1));
  const end = event.end < lastDay ? event.end : lastDay;
  const { latitude, longitude } = event.place;
  const bounds = useMemo(
    () => ({ south: latitude - 2.5, north: latitude + 2.5, west: longitude - 3, east: longitude + 3 }),
    [latitude, longitude]
  );
  // The region is fixed, so panning reuses the cached response.
  const load = useCallback(
    () =>
      getGrid(bounds, {
        variables: [variableId],
        endpoint: 'archive',
        hourly: true,
        size: 10,
        params: { start_date: event.start, end_date: end, timezone: 'auto', wind_speed_unit: 'ms' },
      }),
    [bounds, variableId, event.start, end]
  );

  const times = status?.grid?.times ?? [];
  useEffect(() => setFrame(0), [variableId, event.id]);
  useEffect(() => {
    if (!playing || times.length < 2) return undefined;
    const id = setInterval(() => setFrame((f) => (f + 1) % times.length), 250);
    return () => clearInterval(id);
  }, [playing, times.length]);

  const format = {
    precipitation: (v) => `${round(mmToUser(v, units), precipDigits(units))} ${UNIT_SYSTEMS[units].precip}/h`,
    gusts: (v) => `${round(msToUser(v, units))} ${UNIT_SYSTEMS[units].wind}`,
    temperature: (v) => `${round(cToUser(v, units))}°`,
  }[variable.scale];

  return (
    <div className="replay">
      <div className="segmented" role="group" aria-label="Replay layer">
        {VARIABLES.map((v) => (
          <button key={v.id} type="button" aria-pressed={v.id === variableId} onClick={() => setVariableId(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      <MapContainer key={event.id} center={[latitude, longitude]} zoom={7} minZoom={5} maxZoom={10} className="map map-short">
        <BaseTiles theme={theme} />
        <GridLayer load={load} variable={variableId} scale={variable.scale} frame={frame} onStatus={setStatus} cell={5} />
        <CircleMarker center={[latitude, longitude]} radius={5} pathOptions={{ color: colors.night, weight: 2, fillColor: colors.ember, fillOpacity: 1 }} />
      </MapContainer>
      {status?.loading && <p className="status">Loading every hour of this event…</p>}
      {status?.error && <p className="status status-error">The replay is unavailable: {status.error.message}.</p>}
      {times.length > 0 && (
        <div className="radar-timeline">
          <button type="button" className="play" onClick={() => setPlaying((p) => !p)}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <input
            type="range"
            min={0}
            max={times.length - 1}
            value={frame}
            aria-label="Replay time"
            aria-valuetext={frameLabel(times[frame], status.grid.utcOffsetSeconds)}
            onChange={(e) => {
              setPlaying(false);
              setFrame(Number(e.target.value));
            }}
          />
          <output>{frameLabel(times[frame], status.grid.utcOffsetSeconds)}</output>
        </div>
      )}
      <ul className="legend">
        {legendStops(variable.scale).map((s) => (
          <li key={s.value}>
            <span className="key-swatch" style={{ background: s.css }} />
            {format(s.value)}
          </li>
        ))}
      </ul>
      <p className="aside">
        Hourly reanalysis on a grid about 25 km across{event.end > end ? `; showing the first ${MAX_DAYS} days` : ''}.
        Storm cores and canyon gusts are smoothed.
      </p>
    </div>
  );
}
