import { useEffect, useRef, useState } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';

export function viewOf(map) {
  const b = map.wrapLatLngBounds(map.getBounds());
  return {
    zoom: map.getZoom(),
    width: map.getSize().x,
    height: map.getSize().y,
    south: Math.max(b.getSouth(), -85),
    west: Math.max(b.getWest(), -180),
    north: Math.min(b.getNorth(), 85),
    east: Math.min(b.getEast(), 180),
  };
}

/** The current map view, updated a moment after panning or zooming stops. */
export function useMapView(delay = 350) {
  const map = useMap();
  const [view, setView] = useState(() => viewOf(map));
  const timer = useRef();
  useMapEvents({
    moveend: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setView(viewOf(map)), delay);
    },
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return view;
}

/** Loads data for the current view; skips the request below minZoom. */
export function useViewData(load, { minZoom = 0, enabled = true, key = '' } = {}) {
  const view = useMapView();
  const want = enabled && view.zoom >= minZoom;
  const [state, setState] = useState({ data: null, loading: false, error: null });

  useEffect(() => {
    if (!want) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    let live = true;
    // Panning again cancels the request for the old view (see api/http.js).
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve(load(view, { signal: controller.signal })).then(
      (data) => live && setState({ data, loading: false, error: null }),
      (error) => live && error?.name !== 'AbortError' && setState({ data: null, loading: false, error })
    );
    return () => {
      live = false;
      controller.abort();
    };
  }, [want, want ? view : null, key]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, view, needsZoom: enabled && view.zoom < minZoom };
}
