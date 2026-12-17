// USGS Earthquake Hazards Program: real-time feeds (updated every minute)
// and the ComCat catalog for history. Public domain, no key.
import { createProvider, MINUTE } from './core/provider';

export const USGS_FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary';
export const USGS_DETAIL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail';
export const USGS_FDSN = 'https://earthquake.usgs.gov/fdsnws/event/1/query';

// Feeds refresh every minute; five minutes is plenty for a weather app.
export const usgsQuakes = createProvider('usgs-quakes', { ttl: 5 * MINUTE });
