import { useMemo } from 'react';
import { useAsync } from './useAsync.js';
import { sampleRing } from '../api/nearby.js';
import { quakesNear } from '../api/point.js';
import { regionProfile } from '../lib/region.js';

/** The region profile for a place; fills in as elevation and quake data arrive. */
export function useRegion(place) {
  const where = [place.latitude, place.longitude];
  const ring = useAsync(() => sampleRing(place).catch(() => null), where);
  const quakes = useAsync(() => quakesNear(place.latitude, place.longitude).catch(() => null), where);
  return useMemo(
    () => regionProfile(place, { ring: ring.data, quakes: quakes.data }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [place.latitude, place.longitude, place.countryCode, place.admin1, ring.data, quakes.data]
  );
}
