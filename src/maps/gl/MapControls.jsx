// The map's own buttons in one compact stack at its top right: zoom, compass
// (reset north), locate me, 2D/3D tilt and full screen. Living in one stack,
// they never overlap the control panel or the legend, and they stay on the
// map in full screen. Every button is 44px with a spoken name.
import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './GLMap.jsx';
import { CloseIcon, CompassIcon, CubeIcon, ExpandIcon, LayersIcon, LocateIcon, MinusIcon, PlusIcon } from '../icons.jsx';

const duration = () => (prefersReducedMotion() ? 0 : 400);

/**
 *   map:          the MapLibre map
 *   threeD, onThreeD(bool)
 *   fullscreen:   { active, toggle, buttonRef }
 *   onLocate({lat, lon}): the reader's position, once found
 *   onSay(text):  a sentence for screen readers
 *   panel:        { id, open, toggle } for the layers and details panel
 */
export default function MapControls({ map, threeD, onThreeD, fullscreen, onLocate, onSay, panel }) {
  const [camera, setCamera] = useState({ zoom: 0, bearing: 0, pitch: 0 });
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!map) return undefined;
    const read = () => setCamera({ zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
    read();
    map.on('move', read);
    return () => map.off('move', read);
  }, [map]);

  const turned = Math.abs(camera.bearing) > 0.5;
  const heading = Math.round(((camera.bearing % 360) + 360) % 360);
  const resetNorth = () => {
    map?.easeTo({ bearing: 0, duration: duration() });
    onSay?.('Map turned to face north.');
  };

  const locate = () => {
    if (!navigator.geolocation) {
      onSay?.("This browser can't share your location.");
      return;
    }
    setLocating(true);
    onSay?.('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const at = { lat: coords.latitude, lon: coords.longitude };
        map?.easeTo({ center: [at.lon, at.lat], zoom: Math.max(map.getZoom(), 8), duration: duration() });
        onLocate?.(at);
        onSay?.('Map centered on your location.');
      },
      (err) => {
        setLocating(false);
        onSay?.(err.code === 1 ? 'Location is turned off for this site.' : "Couldn't find your location.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  };

  const maxed = map ? camera.zoom >= map.getMaxZoom() - 0.01 : false;
  const minned = map ? camera.zoom <= map.getMinZoom() + 0.01 : false;

  return (
    <div className="map-controls" role="group" aria-label="Map controls">
      {panel && (
        <div className="map-controls-group">
          <button type="button" onClick={panel.toggle} aria-expanded={panel.open} aria-controls={panel.id} aria-label="Layers and details panel" title={panel.open ? 'Hide the panel' : 'Show layers and details'}>
            <LayersIcon />
          </button>
        </div>
      )}
      <div className="map-controls-group">
        <button type="button" onClick={() => map?.zoomIn({ duration: duration() })} disabled={!map || maxed} aria-label="Zoom in" title="Zoom in">
          <PlusIcon />
        </button>
        <button type="button" onClick={() => map?.zoomOut({ duration: duration() })} disabled={!map || minned} aria-label="Zoom out" title="Zoom out">
          <MinusIcon />
        </button>
      </div>
      <div className="map-controls-group">
        <button
          type="button"
          onClick={resetNorth}
          disabled={!map}
          aria-label={turned ? `Reset to north (now facing ${heading}°)` : 'Reset to north (already facing north)'}
          title="Reset north"
          className={turned ? '' : 'is-quiet'}
        >
          <span className="compass-needle" style={{ transform: `rotate(${-camera.bearing}deg)` }}>
            <CompassIcon />
          </span>
        </button>
        <button type="button" onClick={locate} disabled={!map || locating} aria-label={locating ? 'Finding your location' : 'Show my location'} title="My location" aria-busy={locating}>
          <LocateIcon />
        </button>
        <button type="button" onClick={() => onThreeD(!threeD)} aria-pressed={threeD} aria-label="3D terrain and tilt" title={threeD ? 'Back to flat 2D' : 'Tilt to 3D terrain'}>
          <CubeIcon />
        </button>
      </div>
      <div className="map-controls-group">
        <button
          ref={fullscreen.buttonRef}
          type="button"
          onClick={fullscreen.toggle}
          aria-pressed={fullscreen.active}
          aria-label={fullscreen.active ? 'Exit full screen' : 'Full screen'}
          title={fullscreen.active ? 'Exit full screen (Esc)' : 'Full screen (F)'}
          className={fullscreen.active ? 'is-close' : ''}
        >
          {fullscreen.active ? <CloseIcon /> : <ExpandIcon />}
        </button>
      </div>
    </div>
  );
}
