import { useMemo } from 'react';
import { useAsync } from './useAsync.js';
import { sampleRing } from '../api/nearby.js';
import { quakesNear } from '../api/point.js';
import { regionProfile } from '../lib/region.js';

/**
 * The region profile for a place; fills in as elevation and quake data arrive.
 * `settled` turns true once both lookups have finished (or failed), so pages
 * can wait for it instead of showing a first guess that then reorders.
 */
export function useRegion(place) {
  const where = [place.latitude, place.longitude];
  const ring = useAsync(() => sampleRing(place).catch(() => null), where);
  const quakes = useAsync(() => quakesNear(place.latitude, place.longitude).catch(() => null), where);
  const settled = !ring.loading && !quakes.loading;
  return useMemo(
    () => ({ ...regionProfile(place, { ring: ring.data, quakes: quakes.data }), settled }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [place.latitude, place.longitude, place.countryCode, place.admin1, ring.data, quakes.data, settled]
  );
}
