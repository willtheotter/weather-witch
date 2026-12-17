// Where to find NOAA GFS 10 m wind on AWS Open Data (public, no key, CORS
// open), shared by the Worker route and the browser's direct fallback.
// GFS runs at 00, 06, 12 and 18 UTC; the 1° files appear about 3.5 hours
// later, one file every 3 forecast hours.

export const GFS_BUCKET = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com';
const HOUR = 3600 * 1000;
const PUBLISH_LAG = 3.5 * HOUR;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function gfsFileUrl(run: number, fh: number): string {
  const d = new Date(run);
  const ymd = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  const hh = pad(d.getUTCHours());
  return `${GFS_BUCKET}/gfs.${ymd}/${hh}/atmos/gfs.t${hh}z.pgrb2.1p00.f${pad(fh, 3)}`;
}

/**
 * Runs and forecast hours to try, best first: the newest run likely to be
 * published, at the forecast hour nearest `now`, then the two runs before.
 */
export function gfsAttempts(now: number): Array<{ run: number; fh: number }> {
  const newest = Math.floor((now - PUBLISH_LAG) / (6 * HOUR)) * 6 * HOUR;
  return [0, 1, 2].map((k) => {
    const run = newest - k * 6 * HOUR;
    const fh = Math.min(120, Math.max(0, Math.round((now - run) / (3 * HOUR)) * 3));
    return { run, fh };
  });
}

/**
 * The byte range of the 10 m U and V wind messages in a GRIB index (.idx).
 * They sit next to each other, so one range covers both. Null if not found.
 */
export function windRange(idx: string): { start: number; end: number } | null {
  const lines = idx.split('\n').filter(Boolean);
  const offset = (line: string) => Number(line.split(':')[1]);
  const u = lines.findIndex((l) => l.includes(':UGRD:10 m above ground:'));
  if (u < 0 || !lines[u + 1]?.includes(':VGRD:10 m above ground:') || !lines[u + 2]) return null;
  const start = offset(lines[u]);
  const end = offset(lines[u + 2]) - 1;
  return Number.isFinite(start) && end > start ? { start, end } : null;
}

/**
 * The newest available 10 m wind (U then V GRIB2 messages, back to back) and
 * which run and forecast hour it came from. Three small requests at most per
 * attempt: the index, then one byte range.
 */
export async function fetchGfsWind(
  now = Date.now(),
  fetcher: typeof fetch = fetch,
  timeout = 20000
): Promise<{ bytes: ArrayBuffer; run: number; fh: number }> {
  let lastError: unknown = null;
  for (const { run, fh } of gfsAttempts(now)) {
    const url = gfsFileUrl(run, fh);
    try {
      const idx = await fetcher(`${url}.idx`, { signal: AbortSignal.timeout(timeout) });
      if (!idx.ok) {
        lastError = new Error(`GFS index ${idx.status}`);
        continue; // not published yet: try the run before
      }
      const range = windRange(await idx.text());
      if (!range) throw new Error('GFS index has no 10 m wind');
      const res = await fetcher(url, { headers: { Range: `bytes=${range.start}-${range.end}` }, signal: AbortSignal.timeout(timeout) });
      // Only a partial response: a 200 would be the whole 40 MB file.
      if (res.status !== 206) {
        await res.body?.cancel();
        throw new Error(`GFS data ${res.status}`);
      }
      const bytes = await res.arrayBuffer();
      if (new TextDecoder().decode(new Uint8Array(bytes, 0, 4)) !== 'GRIB') throw new Error('GFS data was not GRIB');
      return { bytes, run, fh };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError ?? new Error('No GFS run found');
}
