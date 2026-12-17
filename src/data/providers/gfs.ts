// NOAA GFS 10 m wind for the map's particles: global, 1°, refreshed every
// 6 hours. Binary GRIB2, so it skips the JSON cache in http.js and keeps its
// own: one copy in memory for 30 minutes, shared by every caller.
import { BACKEND } from '../../config.js';
import { friendlyError } from '../../api/errors.js';
import { recordFailure, recordSuccess } from './core/status';
import { MINUTE } from './core/provider';
import { decodeGrib2, type GribField } from './grib2';
import { fetchGfsWind } from './gfsIndex';

export interface WindField {
  u: GribField;
  v: GribField;
  /** Model run and the time the wind is valid for, epoch ms. */
  run: number;
  valid: number;
}

const TTL = 30 * MINUTE;
let cached: { at: number; promise: Promise<WindField> } | null = null;

async function load(): Promise<WindField> {
  let bytes: ArrayBuffer;
  if (BACKEND) {
    const res = await fetch(`${BACKEND}/gfs/wind`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw Object.assign(new Error(`Wind data answered ${res.status}`), { status: res.status });
    bytes = await res.arrayBuffer();
  } else {
    bytes = (await fetchGfsWind()).bytes;
  }
  const fields = decodeGrib2(bytes);
  const u = fields.find((f) => f.category === 2 && f.parameter === 2);
  const v = fields.find((f) => f.category === 2 && f.parameter === 3);
  if (!u || !v) throw new Error('Wind data was incomplete');
  return { u, v, run: u.run, valid: u.valid };
}

/** The current global wind field (cached 30 minutes; concurrent calls share one request). */
export function getGfsWind(now = Date.now()): Promise<WindField> {
  if (cached && now - cached.at < TTL) return cached.promise;
  const promise = load().then(
    (wind) => {
      recordSuccess('noaa-gfs', Date.now());
      return wind;
    },
    (err) => {
      recordFailure('noaa-gfs', friendlyError(err));
      if (cached?.promise === promise) cached = null; // let the next call retry
      throw err;
    }
  );
  cached = { at: now, promise };
  return promise;
}

/** For tests. */
export const resetGfsCache = () => {
  cached = null;
};
