import { useEffect, useRef, useState } from 'react';
import { CircleMarker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { FLOOD_BY_STATUS, FLOW_CLASSES, formatFlow, formatVolume, getFloodGauges, getReservoirs, getRiverGauges, storageLevel } from '../api/water.js';
import { useViewData } from './useViewData.js';
import { useAsync } from '../hooks/useAsync.js';

// Hydrography overlay (rivers, streams, lakes) from The National Map. US only.
export const HYDRO_TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSHydroCached/MapServer/tile/{z}/{y}/{x}';
export const RIVER_MIN_ZOOM = 7;
export const FLOOD_MIN_ZOOM = 5;

const FLOW_BY_ID = Object.fromEntries(FLOW_CLASSES.map((c) => [c.id, c]));

function viewOf(map) {
  const b = map.wrapLatLngBounds(map.getBounds());
  return {
    zoom: map.getZoom(),
    south: Math.max(b.getSouth(), -85),
    west: Math.max(b.getWest(), -180),
    north: Math.min(b.getNorth(), 85),
    east: Math.min(b.getEast(), 180),
  };
}

const day = (iso) => new Date(`${iso}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });
const stamp = (iso) =>
  new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function ReservoirMarker({ r, imperial, onSelect, selected }) {
  // Ring area tracks capacity; the filled core tracks how full it is.
  const outer = Math.max(6, Math.min(24, Math.sqrt(r.capacity) / 70));
  const share = Math.max(0, Math.min(1, r.percentFull / 100));
  const inner = Math.max(2, outer * Math.sqrt(share));
  const level = storageLevel(r.percentFull);
  const center = [r.latitude, r.longitude];
  return (
    <>
      <CircleMarker
        center={center}
        radius={outer}
        bubblingMouseEvents={false}
        eventHandlers={{ click: () => onSelect?.({ kind: 'reservoir', item: r }) }}
        pathOptions={{ color: selected ? '#ffffff' : level.color, weight: selected ? 4 : 2, fillColor: level.color, fillOpacity: 0.12 }}
      >
        <Tooltip>
          <strong>{r.name}</strong>
          <br />
          {Math.round(r.percentFull)}% full: {formatVolume(r.storage, imperial)} of {formatVolume(r.capacity, imperial)}
          {r.percentOfMedian != null && (
            <>
              <br />
              {Math.round(r.percentOfMedian)}% of the usual level for this date
            </>
          )}
          <br />
          Reported {day(r.date)}. Click for the past year.
        </Tooltip>
      </CircleMarker>
      <CircleMarker
        center={center}
        radius={inner}
        interactive={false}
        pathOptions={{ stroke: false, fillColor: level.color, fillOpacity: 0.9 }}
      />
    </>
  );
}

function GaugeMarker({ g, imperial, onSelect, selected }) {
  const status = FLOW_BY_ID[g.status] ?? FLOW_BY_ID.unknown;
  return (
    <CircleMarker
      center={[g.latitude, g.longitude]}
      radius={selected ? 8 : 5}
      bubblingMouseEvents={false}
      eventHandlers={{ click: () => onSelect?.({ kind: 'gauge', item: g }) }}
      pathOptions={{ color: selected ? '#ffffff' : 'rgba(0,0,0,0.55)', weight: selected ? 3 : 1, fillColor: status.color, fillOpacity: 0.95 }}
    >
      <Tooltip>
        <strong>{g.name}</strong>
        <br />
        {formatFlow(g.flow, imperial)}, {status.label.toLowerCase()}
        <br />
        Updated {stamp(g.time)}. Click for the past week.
      </Tooltip>
    </CircleMarker>
  );
}

function FloodMarker({ g, onSelect, selected }) {
  const level = FLOOD_BY_STATUS[g.status];
  const quiet = g.status === 'no_flooding' && !selected;
  const crest = g.forecast && g.forecast !== '-999' ? `${g.forecast} ${g.units ?? ''}`.trim() : null;
  return (
    <CircleMarker
      center={[g.latitude, g.longitude]}
      radius={selected ? 10 : quiet ? 3 : 7}
      bubblingMouseEvents={false}
      eventHandlers={{ click: () => onSelect?.({ kind: 'flood', item: g }) }}
      pathOptions={
        quiet
          ? { color: level.color, weight: 1, fillColor: level.color, fillOpacity: 0.6 }
          : { color: level.color, weight: selected ? 5 : 3, fillColor: '#ffffff', fillOpacity: 0.85 }
      }
    >
      <Tooltip>
        <strong>{g.name}</strong>
        {g.river ? ` on ${g.river}` : ''}
        <br />
        {level.label}
        {crest && `, highest forecast ${crest}`}
        {g.floodStage && g.floodStage !== '-999' ? ` (flood stage ${g.floodStage} ${g.units ?? ''})` : ''}
        <br />
        Click for the forecast.
      </Tooltip>
    </CircleMarker>
  );
}

/** Reservoir storage, river flow and flood forecasts. `show` = { reservoirs, rivers, floods }. */
export default function WaterLayer({ show, imperial, onStatus, onSelect, selectedId }) {
  const map = useMap();
  const [view, setView] = useState(() => viewOf(map));
  const timer = useRef();

  useMapEvents({
    moveend: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setView(viewOf(map)), 350);
    },
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const reservoirs = useAsync(() => (show.reservoirs ? getReservoirs() : Promise.resolve(null)), [show.reservoirs]);

  const wantRivers = show.rivers && view.zoom >= RIVER_MIN_ZOOM;
  const [rivers, setRivers] = useState({ data: null, loading: false, error: null });
  useEffect(() => {
    if (!wantRivers) {
      setRivers({ data: null, loading: false, error: null });
      return undefined;
    }
    let live = true;
    setRivers((r) => ({ ...r, loading: true, error: null }));
    getRiverGauges(view).then(
      (data) => live && setRivers({ data, loading: false, error: null }),
      (error) => live && setRivers({ data: null, loading: false, error })
    );
    return () => {
      live = false;
    };
  }, [wantRivers, wantRivers ? view : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const floods = useViewData(getFloodGauges, { minZoom: FLOOD_MIN_ZOOM, enabled: Boolean(show.floods) });

  useEffect(() => {
    onStatus?.({
      floods: show.floods
        ? { needsZoom: floods.needsZoom, loading: floods.loading, error: floods.error, count: floods.data?.length }
        : null,
      reservoirs: show.reservoirs
        ? {
            loading: reservoirs.loading,
            error: reservoirs.error,
            count: reservoirs.data?.reservoirs?.length,
            items: reservoirs.data?.reservoirs,
          }
        : null,
      rivers: show.rivers
        ? {
            needsZoom: view.zoom < RIVER_MIN_ZOOM,
            loading: rivers.loading,
            error: rivers.error,
            count: rivers.data?.gauges?.length,
            truncated: rivers.data?.truncated,
          }
        : null,
    });
  }, [onStatus, show.reservoirs, show.rivers, show.floods, reservoirs.loading, reservoirs.error, reservoirs.data, rivers, view.zoom, floods.data, floods.loading, floods.error, floods.needsZoom]);

  useEffect(() => () => onStatus?.(null), [onStatus]);

  return (
    <>
      {show.rivers &&
        wantRivers &&
        (rivers.data?.gauges ?? []).map((g) => (
          <GaugeMarker key={g.id} g={g} imperial={imperial} onSelect={onSelect} selected={selectedId === g.id} />
        ))}
      {show.reservoirs &&
        (reservoirs.data?.reservoirs ?? []).map((r) => (
          <ReservoirMarker key={r.id} r={r} imperial={imperial} onSelect={onSelect} selected={selectedId === r.id} />
        ))}
      {show.floods &&
        (floods.data ?? []).map((g) => <FloodMarker key={g.id} g={g} onSelect={onSelect} selected={selectedId === g.id} />)}
    </>
  );
}
