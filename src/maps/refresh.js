// Refreshing the map's data. `refreshMap(kind)` makes the cached answers for
// that kind stale and bumps a counter that the layers' loaders depend on, so
// every visible layer asks again. Kinds:
//   all:    everything on the map (the Refresh button)
//   radar:  radar frame lists (auto, every 5 minutes)
//   alerts: NWS alerts (auto, every minute)
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { invalidateCache } from '../api/http.js';

export const RADAR_EVERY = 5 * 60 * 1000;
export const ALERTS_EVERY = 60 * 1000;

export const MATCH = {
  all: () => true,
  radar: (url) => url.includes('mesonet.agron.iastate.edu') || url.includes('rainviewer.com'),
  // NWS alerts: the Worker's /alerts, api.weather.gov, and the in-view polygons from NOAA's map service.
  alerts: (url) => /\/alerts(\/|\?|$)/.test(url) || url.includes('/WWA/watch_warn_adv/'),
};

const state = { all: 0, radar: 0, alerts: 0, at: { all: Date.now(), radar: Date.now(), alerts: Date.now() } };
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function refreshMap(kind = 'all') {
  invalidateCache(`map-${kind}`, MATCH[kind]);
  const now = Date.now();
  state[kind] += 1;
  state.at = kind === 'all' ? { all: now, radar: now, alerts: now } : { ...state.at, [kind]: now };
  notify();
}

/** Changes whenever `kind` (or everything) is refreshed: use it as a dependency of a loader. */
export function useRefreshKey(kind = 'all') {
  return useSyncExternalStore(subscribe, () => `${state.all}.${kind === 'all' ? 0 : state[kind]}`);
}

/** When the map's data was last refreshed (ms), for "Updated 2 min ago". */
export function useLastRefresh() {
  return useSyncExternalStore(subscribe, () => Math.max(state.at.all, state.at.radar, state.at.alerts));
}

/**
 * Refreshes `kind` every `every` ms while `enabled` and the tab is visible.
 * Hidden tabs fetch nothing; on coming back, an overdue refresh runs at once.
 */
export function useAutoRefresh(kind, every, enabled) {
  const timer = useRef(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const stop = () => {
      clearTimeout(timer.current);
      timer.current = null;
    };
    const schedule = () => {
      stop();
      if (document.hidden) return;
      const due = state.at[kind] + every - Date.now();
      timer.current = setTimeout(() => {
        if (!document.hidden) refreshMap(kind);
        schedule();
      }, Math.max(due, 0));
    };
    schedule();
    const unsubscribe = subscribe(schedule); // a manual refresh restarts the clock
    document.addEventListener('visibilitychange', schedule);
    return () => {
      stop();
      unsubscribe();
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [kind, every, enabled]);
}

/** "just now", "2 min ago", "1 h ago". */
export function agoText(ms, now = Date.now()) {
  const mins = Math.floor((now - ms) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ago`;
}
