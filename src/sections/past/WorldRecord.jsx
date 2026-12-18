import { useMemo } from 'react';
import MiniMap, { Dots } from '../../maps/gl/MiniMap.jsx';
import { EONET_HISTORY_KM, getEonetHistory } from '../../api/disasters.js';
import { useAsync } from '../../hooks/useAsync.js';

const EONET_CREDIT = 'Events: <a href="https://eonet.gsfc.nasa.gov/" target="_blank" rel="noopener">NASA EONET</a>';
// The category labels are plural; these read right after "1".
const ONE = { Wildfires: 'wildfire', 'Severe storms': 'severe storm', Volcanoes: 'volcano', Floods: 'flood', Earthquakes: 'earthquake', Landslides: 'landslide', 'Temperature extremes': 'temperature extreme', Snow: 'snow event' };
const COLORS = { wildfires: '#ff6a3d', severeStorms: '#2bb3a6', volcanoes: '#d6402b', floods: '#4f8fd8', drought: '#c9a26b', dustHaze: '#c9a46b', landslides: '#9b6a3d', snow: '#9cc8f2', tempExtremes: '#e8743a', earthquakes: '#e0302b' };

/** Outside the US: natural events near the place since 2000, from NASA's archive. */
export default function WorldRecord({ place, theme, colors, units }) {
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
        {list.length} natural events tracked by NASA within about {units === 'metric' ? `${EONET_HISTORY_KM} km` : `${Math.round((EONET_HISTORY_KM * 0.621371) / 10) * 10} miles`} of {place.name} since 2000:{' '}
        {counts.map(([label, n]) => `${n} ${n === 1 ? (ONE[label] ?? label.toLowerCase()) : label.toLowerCase()}`).join(', ')}.
      </p>
      <MiniMap place={place} zoom={4} theme={theme} units={units} label={`Natural events near ${place.name} since 2000`}>
        <Dots
          id="events"
          items={list}
          style={(e) => ({ color: COLORS[e.category] ?? colors.mist, tip: `${e.title}, ${new Date(e.date).getFullYear()}` })}
          credit={EONET_CREDIT}
        />
      </MiniMap>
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
