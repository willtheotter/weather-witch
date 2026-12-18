// "Check now" on the APIs & Data page: one light request per source that has
// one, through the app's own adapters, so caches and in-flight dedupe apply
// (a source asked recently answers from cache and costs nothing). Each
// adapter records its own success or failure, which moves the dots.
import { getForecast } from '../../data/providers/openMeteo';
import { getAlerts } from '../../data/providers/nws';
import { getRainViewerFrames, getUSRadarFrames } from '../../data/providers/radar';
import { getHotspots, getIncidentsNear } from '../../data/providers/fires';
import { getDroughtMap } from '../../data/providers/drought';
import { getAirNow } from '../../data/providers/air';
import { getQuakes } from '../../api/quakes.js';
import { getEonetEvents } from '../../api/eonet.js';
import { getSeasonalOutlook } from '../../api/outlooks.js';

const around = (p, d = 1) => ({ south: p.latitude - d, north: p.latitude + d, west: p.longitude - d, east: p.longitude + d });

/** source id → (place, units) => Promise. US-only sources are skipped elsewhere. */
export const CHECKS = {
  'open-meteo': (p, units) => getForecast(p, units),
  nws: (p) => getAlerts(p),
  iem: () => getUSRadarFrames(),
  rainviewer: () => getRainViewerFrames(),
  firms: (p) => getHotspots(around(p)),
  wfigs: (p) => getIncidentsNear(p),
  'usgs-quakes': () => getQuakes(),
  eonet: () => getEonetEvents(),
  usdm: () => getDroughtMap(),
  airnow: (p) => getAirNow(p),
  'noaa-cpc': (p) => getSeasonalOutlook(p),
};

/** Runs every check at once; resolves when all have settled. */
export async function checkAll(place, units, onEach) {
  await Promise.allSettled(
    Object.entries(CHECKS).map(([id, run]) =>
      Promise.resolve()
        .then(() => run(place, units))
        .catch(() => null) // the adapter has already recorded the failure
        .finally(() => onEach?.(id))
    )
  );
}
