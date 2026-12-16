// Which regional version of a lesson or explainer fits a place.
import { REGIONS } from './signals.js';
import { windEventsFor } from './windEvents.js';

const box = (p, s, w, n, e) => p.latitude >= s && p.latitude <= n && p.longitude >= w && p.longitude <= e;

/**
 * place: { latitude, longitude, countryCode }
 * region: the region profile (optional; adds coastal and hazard info)
 */
export function localeOf(place, region) {
  const us = region?.us ?? (place.countryCode ? place.countryCode === 'US' : box(place, 18, -180, 72, -64));
  return {
    us,
    socal: REGIONS.socal.contains(place),
    california: box(place, 32.4, -124.6, 42, -114),
    westCoast: us && place.longitude < -115 && place.latitude > 32 && place.latitude < 49.5,
    eastCoast: us && place.longitude > -82 && place.latitude > 30,
    gulf: us && place.latitude < 31 && place.longitude > -98 && place.longitude < -80,
    westUS: us && place.longitude < -100,
    greatLakes: REGIONS.greatLakes.contains(place),
    desertSouthwest: REGIONS.desertSouthwest.contains(place),
    californiaCoast: REGIONS.californiaCoast.contains(place),
    coastal: Boolean(region?.coastal),
    southern: place.latitude < 0,
    wind: windEventsFor(place)[0] ?? null,
    hazard: (id) => Boolean(region?.hazards?.some((h) => h.id === id && h.level !== 'low')),
  };
}
