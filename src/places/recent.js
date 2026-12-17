// Recently viewed regions, newest first, kept on this device only.
import { usePersistentState } from '../hooks/usePersistentState.js';

export const MAX_RECENT = 6;

const key = (p) => `${Number(p.latitude).toFixed(2)},${Number(p.longitude).toFixed(2)}`;
const valid = (p) => p && Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude)) && p.name;

/** Puts `place` first, drops an older copy of it, and keeps at most `max`. */
export function addRecent(list, place, max = MAX_RECENT) {
  const clean = (Array.isArray(list) ? list : []).filter(valid);
  if (!valid(place)) return clean.slice(0, max);
  const entry = {
    name: place.name,
    admin1: place.admin1,
    country: place.country,
    countryCode: place.countryCode,
    latitude: Number(place.latitude),
    longitude: Number(place.longitude),
  };
  return [entry, ...clean.filter((p) => key(p) !== key(entry))].slice(0, max);
}

/** [recent places, remember(place)], stored in localStorage (errors are ignored). */
export function useRecentPlaces() {
  const [recent, setRecent] = usePersistentState('recent-places', []);
  const remember = (place) => setRecent((list) => addRecent(list, place));
  return [Array.isArray(recent) ? recent.filter(valid) : [], remember];
}
