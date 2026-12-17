// Radar: what's falling now, the last 55 minutes, and the next hours.
//
// United States: Iowa Environmental Mesonet (IEM) tiles of the NWS NEXRAD
// composite (base reflectivity, every 5 minutes, full zoom), and HRRR model
// simulated reflectivity for the future frames. Free for any lawful use;
// IEM asks for credit.
//
// Elsewhere: RainViewer's global mosaic. Its free API is for personal and
// educational use and caps tiles at zoom 7, so it's the fallback only.
// Required credit: "Weather data by RainViewer", linked.
//
// Tiles themselves are loaded by the map; this adapter fetches the small
// JSON files that say which frames exist and when they're valid.
import { createProvider, MINUTE } from './core/provider';

const IEM = 'https://mesonet.agron.iastate.edu';
/** `/cache/` tiles carry a 5-minute cache header (right for "latest" layers that change). */
export const IEM_TILES = `${IEM}/cache/tile.py/1.0.0`;
export const IEM_RADAR_META = `${IEM}/data/gis/images/4326/USCOMP/n0q_0.json`;
export const IEM_HRRR_META = `${IEM}/data/gis/images/4326/hrrr/refd_0000.json`;
export const RAINVIEWER = 'https://api.rainviewer.com/public/weather-maps.json';

// NEXRAD composites arrive every 5 minutes; HRRR runs hourly.
export const iemRadar = createProvider('iem-radar', { ttl: 5 * MINUTE, retries: 1 });
export const iemHrrr = createProvider('iem-hrrr', { ttl: 15 * MINUTE, retries: 1 });
export const rainviewer = createProvider('rainviewer', { ttl: 5 * MINUTE, retries: 1 });

export interface RadarFrame {
  /** Valid time, epoch seconds. */
  time: number;
  kind: 'past' | 'now' | 'forecast';
  /** XYZ tile URL template. */
  url: string;
  maxZoom: number;
  source: 'iem-radar' | 'iem-hrrr' | 'rainviewer';
}

const tile = (layer: string) => `${IEM_TILES}/${layer}/{z}/{x}/{y}.png`;
const seconds = (iso: string) => Math.floor(Date.parse(iso) / 1000);

/** The 12 NEXRAD frames (−55 min … now), oldest first, from IEM's latest valid time. */
export function nexradFrames(validIso: string): RadarFrame[] {
  const now = seconds(validIso);
  const frames: RadarFrame[] = [];
  for (let ago = 55; ago >= 5; ago -= 5) {
    frames.push({
      time: now - ago * 60,
      kind: 'past',
      url: tile(`nexrad-n0q-900913-m${String(ago).padStart(2, '0')}m`),
      maxZoom: 16,
      source: 'iem-radar',
    });
  }
  frames.push({ time: now, kind: 'now', url: tile('nexrad-n0q-900913'), maxZoom: 16, source: 'iem-radar' });
  return frames;
}

/**
 * HRRR future frames every 15 minutes after `afterSec`, up to `hours` ahead.
 * Forecast minutes count from the model run's start (`initIso`), which is
 * often hours before now, so each frame's minute is (valid − init).
 */
export function hrrrFrames(initIso: string, afterSec: number, hours = 3, maxForecastMinutes = 18 * 60): RadarFrame[] {
  const init = seconds(initIso);
  const step = 15 * 60;
  const first = Math.ceil((afterSec + 1) / step) * step;
  const frames: RadarFrame[] = [];
  for (let t = first; t <= afterSec + hours * 3600; t += step) {
    const minute = (t - init) / 60;
    if (minute < 15 || minute > maxForecastMinutes) continue;
    frames.push({
      time: t,
      kind: 'forecast',
      url: tile(`hrrr::REFD-F${String(minute).padStart(4, '0')}-0`),
      maxZoom: 12,
      source: 'iem-hrrr',
    });
  }
  return frames;
}

/** US radar: the past 55 minutes plus HRRR's next hours. HRRR failing still leaves the loop. */
export async function getUSRadarFrames({ hoursAhead = 3 } = {}): Promise<RadarFrame[]> {
  const meta = await iemRadar.get<{ meta: { valid: string } }>(IEM_RADAR_META);
  const past = nexradFrames(meta.meta.valid);
  const now = past[past.length - 1].time;
  const hrrr = await iemHrrr.get<{ model_init_utc: string }>(IEM_HRRR_META).catch(() => null);
  return hrrr ? [...past, ...hrrrFrames(hrrr.model_init_utc, now, hoursAhead)] : past;
}

interface RainViewerIndex {
  host: string;
  radar?: { past?: Array<{ time: number; path: string }>; nowcast?: Array<{ time: number; path: string }> };
}

/** Global radar outside the US (zoom 7 at most). */
export async function getRainViewerFrames(): Promise<RadarFrame[]> {
  const data = await rainviewer.get<RainViewerIndex>(RAINVIEWER);
  const past = data.radar?.past ?? [];
  return past.map((f, i) => ({
    time: f.time,
    kind: i === past.length - 1 ? 'now' : 'past',
    url: `${data.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,
    maxZoom: 7,
    source: 'rainviewer',
  }));
}

/** Satellite cloud imagery (GOES infrared, ~5-minute updates) from IEM. */
export const cloudTileUrl = (satellite: 'west' | 'east' = 'west') => tile(`goes_${satellite === 'east' ? 'east' : 'west'}_conus_ch13`);
