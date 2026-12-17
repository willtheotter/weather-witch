// The MapLibre Maps page, built alongside the Leaflet one until it replaces it.
// Try it with localStorage["ww.gl"] = "1" while it is in progress.
import { useState } from 'react';
import GLMap from './GLMap.jsx';
import PlaceDot from './PlaceDot.jsx';

export default function GLMapsSection({ place, theme }) {
  const [view, setView] = useState(null);
  return (
    <section className="card maps-gl">
      <GLMap
        center={[place.latitude, place.longitude]}
        zoom={6}
        tone={theme === 'light' ? 'light' : 'dark'}
        basemap="standard"
        onView={setView}
        label={`Map around ${place.name}`}
      >
        <PlaceDot place={place} tone={theme === 'light' ? 'light' : 'dark'} />
      </GLMap>
      <p className="aside">{view ? `Zoom ${view.zoom.toFixed(1)}` : ''}</p>
    </section>
  );
}
