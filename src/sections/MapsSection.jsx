// The Maps page: the MapLibre map, kept from blanking the app by an error
// boundary, then the map's neighbours (places side by side, the microclimate strip).
import { Component, Suspense, lazy, useEffect, useState } from 'react';
import ComparePlaces from '../components/ComparePlaces.jsx';
import MicroclimateStrip from '../components/MicroclimateStrip.jsx';
import '../maps/maps-extra.css';

// The map engine is the biggest download on the site. It starts after the
// page's first paint, so the header and navigation never wait on it.
const GLMapsSection = lazy(() => import('../maps/gl/GLMapsSection.jsx'));

function useAfterFirstPaint() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let timer;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setReady(true), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  return ready;
}

/** The map's footprint while its code loads, so nothing below it moves. */
const MapSkeleton = () => (
  <div className="map-skeleton" role="status" aria-label="Loading the map…">
    <span className="skel map-skeleton-map" />
    <span className="skel map-skeleton-panel" />
  </div>
);

/**
 * Keeps an error in any map layer, chart or card from blanking the whole app.
 * Shows what went wrong and a button to rebuild the map section.
 */
class MapErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, attempt: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Weather Witch map error:', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="maps map-error" role="alert">
          <h2>The map hit a problem</h2>
          <p className="aside">The rest of Weather Witch still works. Try reloading the map, or pick another layer.</p>
          <pre className="map-error-text">{String(this.state.error?.stack ?? this.state.error).split('\n').slice(0, 6).join('\n')}</pre>
          <button
            type="button"
            className="tool-button"
            onClick={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))}
          >
            Reload the map
          </button>
        </section>
      );
    }
    return <div key={this.state.attempt}>{this.props.children}</div>;
  }
}

export default function MapsSection(props) {
  const { place, units, saved, onPlace } = props;
  const ready = useAfterFirstPaint();
  return (
    <>
      <MapErrorBoundary>
        {ready ? (
          <Suspense fallback={<MapSkeleton />}>
            <GLMapsSection {...props} />
          </Suspense>
        ) : (
          <MapSkeleton />
        )}
      </MapErrorBoundary>
      {/* Places side by side and temperatures across the area: the map's
          neighbours, moved here from Now. */}
      <div className="maps-extras">
        {saved && <ComparePlaces place={place} saved={saved} units={units} onPlace={onPlace} />}
        <MicroclimateStrip place={place} units={units} onPlace={onPlace} />
      </div>
    </>
  );
}
