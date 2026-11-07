import { useEffect, useRef, useState } from 'react';
import { usePersistentState } from '../hooks/usePersistentState.js';
import { useAccount } from '../auth/AuthProvider.jsx';
import { getSavedPlaces, hasBackend, putSavedPlaces } from '../api/backend.js';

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

export function mergePlaces(remote, local) {
  const seen = new Set();
  const out = [];
  for (const p of [...remote, ...local]) {
    const key = placeKey(p);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(slim(p));
  }
  return out.slice(0, MAX_PLACES);
}

/**
 * Saved places: kept on this device, and synced to the account when the
 * user is signed in and the Worker is configured.
 * syncState: 'device' | 'syncing' | 'synced' | 'error'
 */
export function useSavedPlaces() {
  const [places, setPlaces] = usePersistentState('saved-places', []);
  const { enabled, signedIn, getToken } = useAccount();
  const [syncState, setSyncState] = useState('device');
  const canSync = enabled && signedIn && hasBackend;
  const latest = useRef(places);
  latest.current = places;
  // Keep the token getter in a ref so a new function identity from Clerk
  // never re-triggers the sync effect.
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  useEffect(() => {
    if (!canSync) {
      setSyncState('device');
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        setSyncState('syncing');
        const token = await tokenRef.current();
        const remote = await getSavedPlaces(token);
        const merged = mergePlaces(remote?.places ?? [], latest.current);
        if (!active) return;
        setPlaces(merged);
        await putSavedPlaces(token, merged);
        if (active) setSyncState('synced');
      } catch {
        if (active) setSyncState('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [canSync, setPlaces]);

  const save = async (next) => {
    setPlaces(next);
    if (!canSync) return;
    try {
      setSyncState('syncing');
      await putSavedPlaces(await tokenRef.current(), next);
      setSyncState('synced');
    } catch {
      setSyncState('error');
    }
  };

  const isSaved = (place) => places.some((p) => placeKey(p) === placeKey(place));
  const toggle = (place) =>
    save(isSaved(place) ? places.filter((p) => placeKey(p) !== placeKey(place)) : [...places, slim(place)].slice(-MAX_PLACES));
  const remove = (place) => save(places.filter((p) => placeKey(p) !== placeKey(place)));

  return { places, isSaved, toggle, remove, syncState, canSync };
}
