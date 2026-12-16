import { useMemo } from 'react';
import { CircleMarker, MapContainer, Tooltip as MapTooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import BaseTiles from '../../maps/BaseTiles.jsx';
import { getEonetHistory } from '../../api/disasters.js';
import { useAsync } from '../../hooks/useAsync.js';

const COLORS = { wildfires: '#ff6a3d', severeStorms: '#2bb3a6', volcanoes: '#d6402b', floods: '#4f8fd8', drought: '#c9a26b', dustHaze: '#c9a46b', landslides: '#9b6a3d', snow: '#9cc8f2', tempExtremes: '#e8743a', earthquakes: '#e0302b' };

/** Outside the US: natural events near the place since 2000, from NASA's archive. */
export default function WorldRecord({ place, theme, colors }) {
  const events = useAsync(() => getEonetHistory(place), [place.latitude, place.longitude]);
  const list = (events.data ?? []).filter((e) => e.category !== 'seaLakeIce' && e.category !== 'waterColor' && e.category !== 'manmade');
  const counts = useMemo(() => {
    const c = {};
    for (const e of list) c[e.categoryLabel] = (c[e.categoryLabel] ?? 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [list]);

  if (events.loading) return <p className="status">Searching NASA’s event archive…</p>;
  if (events.error) return <p className="aside">NASA’s event archive is unavailable right now.</p>;
  if (!list.length) return <p className="history-lead">NASA’s archive has no major natural events recorded near {place.name} since 2000.</p>;

  return (
    <div className="world-record">
      <p className="history-lead">
        {list.length} natural events tracked by NASA within about 370 miles of {place.name} since 2000:{' '}
        {counts.map(([label, n]) => `${n} ${label.toLowerCase()}`).join(', ')}.
      </p>
      <MapContainer key={`${place.latitude},${place.longitude}`} center={[place.latitude, place.longitude]} zoom={5} className="map map-short">
        <BaseTiles theme={theme} />
        {list.map((e) => (
          <CircleMarker key={e.id} center={[e.latitude, e.longitude]} radius={6} pathOptions={{ color: 'rgba(0,0,0,0.45)', weight: 1, fillColor: COLORS[e.category] ?? colors.mist, fillOpacity: 0.6 }}>
            <MapTooltip>
              {e.title}, {new Date(e.date).getFullYear()}
            </MapTooltip>
          </CircleMarker>
        ))}
        <CircleMarker center={[place.latitude, place.longitude]} radius={5} pathOptions={{ color: colors.night, weight: 2, fillColor: colors.ember, fillOpacity: 1 }} />
      </MapContainer>
      <ol className="event-list">
        {list.slice(0, 20).map((e) => (
          <li key={e.id}>
            <span className="event-mag" style={{ '--dot': COLORS[e.category] ?? colors.mist }} aria-hidden="true">
              ●
            </span>
            <span className="event-name">
              {e.url ? (
                <a href={e.url} target="_blank" rel="noreferrer">
                  {e.title}
                </a>
              ) : (
                e.title
              )}
            </span>
            <span className="aside">
              {e.categoryLabel}, {new Date(e.date).toLocaleDateString([], { month: 'long', year: 'numeric' })}
            </span>
          </li>
        ))}
      </ol>
      <p className="aside">From NASA’s Earth Observatory Natural Event Tracker, which records major events from 2000 on. Smaller local events aren’t included.</p>
    </div>
  );
}
