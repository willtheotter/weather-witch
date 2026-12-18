// Keeping RainViewer's radar under its published limit: 100 requests a
// minute per IP (since January 2026). Each radar frame is its own tile set,
// so a 13-frame loop on a desktop map can ask for hundreds of tiles a
// minute. Tiles are cacheable for two days, so only tiles this page hasn't
// fetched yet cost anything: we work out which tiles a frame needs for the
// view, count the new ones, and spend from a one-minute sliding budget.

export interface TileBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

const MAX_LAT = 85.0511;

/**
 * The tile zoom MapLibre asks a raster source for: its zoom is in 512-pixel
 * units, so a 256-pixel source uses one level more, rounded (raster sources
 * round), held within the source's zoom range.
 */
export function tileZoom(mapZoom: number, maxZoom: number, tileSize = 256, minZoom = 0): number {
  const z = Math.round(mapZoom + Math.log2(512 / tileSize));
  return Math.max(minZoom, Math.min(maxZoom, z));
}

const lonToX = (lon: number, n: number) => Math.floor(((lon + 180) / 360) * n);
function latToY(lat: number, n: number) {
  const r = (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
}

/** "z/x/y" for every tile covering the bounds at zoom z (wrapping across the antimeridian). */
export function tilesCovering(b: TileBounds, z: number): string[] {
  const n = 2 ** z;
  const span = Math.min(b.east - b.west, 360);
  const x0 = lonToX(b.west, n);
  const x1 = lonToX(b.west + span, n);
  const y0 = Math.max(0, latToY(b.north, n));
  const y1 = Math.min(n - 1, latToY(b.south, n));
  const out = new Set<string>();
  for (let x = x0; x <= Math.min(x1, x0 + n - 1); x++) {
    const wx = ((x % n) + n) % n;
    for (let y = y0; y <= y1; y++) out.add(`${z}/${wx}/${y}`);
  }
  return [...out];
}

/** A sliding-window request budget: at most `limit` requests in any `windowMs`. */
export class RequestBudget {
  private log: Array<{ t: number; n: number }> = [];
  constructor(
    readonly limit: number,
    readonly windowMs = 60_000
  ) {}

  private prune(now: number) {
    this.log = this.log.filter((e) => now - e.t < this.windowMs);
  }

  /** Requests still allowed right now. */
  room(now = Date.now()): number {
    this.prune(now);
    return this.limit - this.log.reduce((s, e) => s + e.n, 0);
  }

  /**
   * Whether n requests may go now. A batch bigger than the whole budget may
   * go only into an empty window, so one huge view can't wait forever.
   */
  allows(n: number, now = Date.now()): boolean {
    if (n <= 0) return true;
    const room = this.room(now);
    return n <= room || room === this.limit;
  }

  spend(n: number, now = Date.now()) {
    if (n > 0) this.log.push({ t: now, n });
  }

  /** How long until n requests are allowed (0 if now). */
  waitMs(n: number, now = Date.now()): number {
    if (this.allows(n, now)) return 0;
    let room = this.room(now);
    for (const e of this.log) {
      room += e.n;
      if (room >= Math.min(n, this.limit)) return Math.max(0, e.t + this.windowMs - now) + 50;
    }
    return this.windowMs;
  }
}

/**
 * Tiles a frame still needs for this view: those not fetched before. `seen`
 * holds "frame|z/x/y" keys for tiles already requested this session.
 */
export const freshTiles = (seen: Set<string>, frame: string, tiles: string[]) => tiles.filter((t) => !seen.has(`${frame}|${t}`));
