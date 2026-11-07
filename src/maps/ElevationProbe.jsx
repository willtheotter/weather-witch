import { CircleMarker, useMapEvents } from 'react-leaflet';

/** Reports map clicks and marks the last clicked point with a dashed ring. */
export default function ElevationProbe({ probe, onPick, colors }) {
  useMapEvents({ click: (e) => onPick(e.latlng.wrap()) });
  if (!probe) return null;
  return (
    <CircleMarker
      pane="markerPane"
      center={[probe.lat, probe.lon]}
      radius={8}
      interactive={false}
      pathOptions={{ color: colors.moonlight ?? '#ffffff', weight: 2, dashArray: '3 3', fill: false }}
    />
  );
}
