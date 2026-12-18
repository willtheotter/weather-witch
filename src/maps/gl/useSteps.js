// Loads a layer's time steps (fronts: now and days 1-3; outlooks: days 1-3)
// while it's on, refetching on refresh and keeping the old steps on screen
// while new ones load. load({ signal }) resolves to an array of steps.
import { useEffect, useRef, useState } from 'react';
import { useRefreshKey } from '../refresh.js';

export function useSteps(load, enabled) {
  const refreshKey = useRefreshKey();
  const loader = useRef(load);
  loader.current = load;
  const [state, setState] = useState({ steps: null, loading: false, error: null });
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    loader.current({ signal: controller.signal }).then(
      (steps) => setState({ steps, loading: false, error: null }),
      (error) => error?.name !== 'AbortError' && setState((s) => ({ ...s, loading: false, error }))
    );
    return () => controller.abort();
  }, [enabled, refreshKey]);
  return state;
}
