import { usePersistentState } from '../hooks/usePersistentState.js';

const MAX_PLACES = 25;

export const placeKey = (p) => `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;

const slim = (p) => ({
  name: p.name,
  admin1: p.admin1,
  country: p.country,
  countryCode: p.countryCode,
  latitude: p.latitude,
  longitude: p.longitude,
});

/** Saved places, kept on this device (localStorage). */
export function useSavedPlaces() {
  const [places, setPlaces] = usePersistentState('saved-places', []);

  const isSaved = (place) => places.some((p) => placeKey(p) === placeKey(place));
  const toggle = (place) =>
    setPlaces(isSaved(place) ? places.filter((p) => placeKey(p) !== placeKey(place)) : [...places, slim(place)].slice(-MAX_PLACES));
  const remove = (place) => setPlaces(places.filter((p) => placeKey(p) !== placeKey(place)));

  return { places, isSaved, toggle, remove };
}
