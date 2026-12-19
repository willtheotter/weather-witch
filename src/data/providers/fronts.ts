// Weather fronts and pressure centers from NOAA's Weather Prediction Center.
//
// Now: the coded surface analysis (CODSUS, WMO header ASUS02) from the NWS
// API: WPC's own surface analysis, every 3 hours, with the pressure of each
// high and low. Free, public domain, no key. It comes through the Worker
// (/fronts/analysis) when there is one, for the User-Agent NWS asks for.
//
// Day 1-3: the National Forecast Chart map service (natl_fcst_wx_chart),
// queried as GeoJSON. It updates about twice a day and gives highs and lows
// without their pressures.
//
// Both list each front's points in the order WPC drew it, and WPC's rule is
// that the symbols (triangles, semicircles) sit on the left as you walk along
// the line. The map relies on that to point them the right way.
import { BACKEND } from '../../config.js';
import { getJSON } from '../../api/http.js';
import { recordSuccess } from './core/status';
import { createProvider, HOUR, MINUTE } from './core/provider';

export const NWS_PRODUCTS = 'https://api.weather.gov/products';
export const CODSUS_LIST = `${NWS_PRODUCTS}/types/COD/locations/SUS`;
export const WPC_CHART = 'https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/natl_fcst_wx_chart/MapServer';

// New analyses land every 3 hours, about 90 minutes after their valid time.
export const wpcAnalysis = createProvider('wpc-codsus', { ttl: 30 * MINUTE, retries: 1, persist: true, staleOk: true });
// The forecast chart changes about twice a day.
export const wpcChart = createProvider('wpc-fronts', { ttl: 2 * HOUR, retries: 1, persist: true, staleOk: true });

export type FrontType = 'cold' | 'warm' | 'stationary' | 'occluded' | 'trough';

export interface FrontLine {
  type: FrontType;
  /** [lon, lat] points, in WPC's drawing order (symbols on the left). */
  coords: [number, number][];
}

export interface PressureCenter {
  kind: 'high' | 'low';
  lat: number;
  lon: number;
  /** Hectopascals (millibars), when the source gives it. */
  pressure: number | null;
}

export interface FrontMap {
  /** 'now' is the latest surface analysis; 1-3 are the forecast days. */
  step: 'now' | 1 | 2 | 3;
  /**
   * When the map is valid (ms). A forecast day covers 12Z to 12Z; it is
   * placed at the middle of that period (00Z) for the time slider.
   */
  valid: number;
  /** True for forecast days, which give a 24-hour period, not a moment. */
  dateOnly: boolean;
  /** Forecast days: the start of the period (12Z on the chart's date). */
  from?: number;
  fronts: FrontLine[];
  centers: PressureCenter[];
}

const CODED: Record<string, FrontType> = { COLD: 'cold', WARM: 'warm', STNRY: 'stationary', OCFNT: 'occluded', TROF: 'trough' };

/**
 * A coded position. The 3-hourly bulletin uses 7 digits (LLLOOOO: tenths of a
 * degree); the older one 4 or 5 (LLOO or LLOOO: whole degrees). Longitudes are
 * degrees west; values past 180 wrap to east.
 */
export function decodePosition(code: string): [number, number] | null {
  if (!/^\d{4,7}$/.test(code)) return null;
  const tenths = code.length === 7;
  const lat = Number(code.slice(0, tenths ? 3 : 2)) / (tenths ? 10 : 1);
  let lon = -Number(code.slice(tenths ? 3 : 2)) / (tenths ? 10 : 1);
  if (lon < -180) lon += 360;
  return [lon, lat];
}

/** "VALID 121812Z" (month, day, hour) in the year the bulletin was issued. */
function validTime(code: string, issued: number): number {
  const month = Number(code.slice(0, 2)) - 1;
  const day = Number(code.slice(2, 4));
  const hour = Number(code.slice(4, 6));
  const year = new Date(issued).getUTCFullYear();
  let t = Date.UTC(year, month, day, hour);
  // A bulletin issued in early January can be valid on December 31.
  if (t - issued > 180 * 24 * HOUR) t = Date.UTC(year - 1, month, day, hour);
  return t;
}

/** Reads a CODSUS bulletin into fronts and pressure centers. */
export function parseCodedSurface(text: string, issued = Date.now()): Omit<FrontMap, 'step' | 'dateOnly'> {
  // Records start with a keyword; lines of bare numbers continue the one before.
  const records: string[][] = [];
  for (const raw of text.split('\n')) {
    const tokens = raw.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    if (/^\d/.test(tokens[0]) && records.length) records[records.length - 1].push(...tokens);
    else records.push(tokens);
  }

  let valid = issued;
  const fronts: FrontLine[] = [];
  const centers: PressureCenter[] = [];
  for (const [key, ...rest] of records) {
    if (key === 'VALID' && /^\d{6}Z$/.test(rest[0] ?? '')) valid = validTime(rest[0], issued);
    else if (key === 'HIGHS' || key === 'LOWS') {
      for (let i = 0; i + 1 < rest.length; i += 2) {
        const at = decodePosition(rest[i + 1]);
        const pressure = Number(rest[i]);
        if (at && Number.isFinite(pressure)) centers.push({ kind: key === 'HIGHS' ? 'high' : 'low', lon: at[0], lat: at[1], pressure });
      }
    } else if (CODED[key]) {
      // Strength words (WK, MDT, STG) may follow the type; positions are the numbers.
      const coords = rest.map(decodePosition).filter((p): p is [number, number] => p !== null);
      if (coords.length >= 2) fronts.push({ type: CODED[key], coords: unwrap(coords) });
    }
  }
  return { valid, fronts, centers };
}

/** Keeps a line from jumping across the map where it crosses the date line. */
function unwrap(coords: [number, number][]): [number, number][] {
  const out: [number, number][] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    let [lon] = coords[i];
    const prev = out[i - 1][0];
    while (lon - prev > 180) lon -= 360;
    while (prev - lon > 180) lon += 360;
    out.push([lon, coords[i][1]]);
  }
  return out;
}

interface ProductList {
  '@graph'?: Array<{ '@id': string; wmoCollectiveId?: string; issuanceTime?: string }>;
}
interface Product {
  productText?: string;
  issuanceTime?: string;
}

/**
 * The latest surface analysis: fronts, highs and lows with pressures. With the
 * API Worker configured it comes through /fronts/analysis (which sends NWS
 * the User-Agent it asks for, and shares one copy among readers); without it,
 * or if the Worker fails, the browser asks api.weather.gov directly.
 */
export async function getSurfaceAnalysis(options: { signal?: AbortSignal } = {}): Promise<FrontMap> {
  if (BACKEND) {
    try {
      // Not through wpcAnalysis: a missing or failing Worker isn't an outage of
      // the source, since the direct request below takes over.
      const body = (await getJSON(`${BACKEND}/fronts/analysis`, {}, { ttl: 30 * MINUTE, persist: true, retries: 0, timeout: 10000, signal: options.signal })) as Product;
      if (body.productText) {
        recordSuccess('wpc-codsus', Date.now());
        return { step: 'now', dateOnly: false, ...parseCodedSurface(body.productText, Date.parse(body.issuanceTime ?? '') || Date.now()) };
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
  }
  return getSurfaceAnalysisDirect(options);
}

async function getSurfaceAnalysisDirect(options: { signal?: AbortSignal }): Promise<FrontMap> {
  const headers = { Accept: 'application/ld+json' };
  const list = await wpcAnalysis.get<ProductList>(CODSUS_LIST, {}, { headers, signal: options.signal });
  // ASUS02 is the 3-hourly, tenth-of-a-degree analysis.
  const latest = list['@graph']?.find((p) => p.wmoCollectiveId === 'ASUS02');
  if (!latest) throw new Error('No surface analysis has been issued lately');
  const product = await wpcAnalysis.get<Product>(latest['@id'], {}, { headers, ttl: 6 * HOUR, signal: options.signal });
  if (!product.productText) throw new Error('The surface analysis was empty');
  const issued = Date.parse(product.issuanceTime ?? latest.issuanceTime ?? '') || Date.now();
  return { step: 'now', dateOnly: false, ...parseCodedSurface(product.productText, issued) };
}

// ----- forecast chart (Day 1-3) -----

/** Sublayer ids in the chart service: fronts and highs/lows for each day. */
export const CHART_LAYERS = { 1: { fronts: 2, centers: 1 }, 2: { fronts: 14, centers: 13 }, 3: { fronts: 26, centers: 25 } } as const;

const CHART_TYPE: Record<string, FrontType> = {
  'Cold Front Valid': 'cold',
  'Warm Front Valid': 'warm',
  'Stationary Front Valid': 'stationary',
  'Occluded Front Valid': 'occluded',
  'Trough Valid': 'trough',
};

interface ChartFeature {
  geometry: { type: string; coordinates: unknown } | null;
  properties: { feat?: string; popupconte?: string };
}
interface ChartCollection {
  features?: ChartFeature[];
}

/** "Cold Front Valid: Fri Dec 18 2026" -> 12Z that day, when the chart's period starts. */
export function chartDate(popup: string | undefined): number | null {
  const m = popup?.match(/Valid:\s*\w{3}\s+(\w{3})\s+(\d{1,2})\s+(\d{4})/);
  if (!m) return null;
  const t = Date.parse(`${m[1]} ${m[2]}, ${m[3]} 12:00:00 UTC`);
  return Number.isFinite(t) ? t : null;
}

/** Reads one forecast day from the chart service's GeoJSON. */
export function readChart(step: 1 | 2 | 3, frontsGeo: ChartCollection, centersGeo: ChartCollection): FrontMap {
  const fronts: FrontLine[] = [];
  let valid: number | null = null;
  for (const f of frontsGeo.features ?? []) {
    const type = CHART_TYPE[f.properties.feat ?? ''];
    valid ??= chartDate(f.properties.popupconte);
    if (!type || !f.geometry) continue;
    const parts = f.geometry.type === 'MultiLineString' ? (f.geometry.coordinates as [number, number][][]) : f.geometry.type === 'LineString' ? [f.geometry.coordinates as [number, number][]] : [];
    for (const part of parts) if (part.length >= 2) fronts.push({ type, coords: part.map(([lon, lat]) => [round(lon), round(lat)]) });
  }
  const centers: PressureCenter[] = [];
  for (const f of centersGeo.features ?? []) {
    const feat = f.properties.feat ?? '';
    valid ??= chartDate(f.properties.popupconte);
    if (f.geometry?.type !== 'Point' || !/^(High|Low)/.test(feat)) continue;
    const [lon, lat] = f.geometry.coordinates as [number, number];
    centers.push({ kind: feat.startsWith('High') ? 'high' : 'low', lon: round(lon), lat: round(lat), pressure: null });
  }
  const from = valid ?? Date.now() + (step - 1) * 24 * HOUR;
  return { step, valid: from + 12 * HOUR, from, dateOnly: true, fronts, centers };
}

// The service stores 0.1° positions as long floats (-119.90000000039959).
const round = (n: number) => Math.round(n * 1000) / 1000;

const query = { where: '1=1', outFields: 'feat,popupconte', returnGeometry: 'true', f: 'geojson' };

/** Forecast fronts and highs/lows for day 1, 2 or 3. */
export async function getForecastFronts(step: 1 | 2 | 3, options: { signal?: AbortSignal } = {}): Promise<FrontMap> {
  const ids = CHART_LAYERS[step];
  const [frontsGeo, centersGeo] = await Promise.all([
    wpcChart.get<ChartCollection>(`${WPC_CHART}/${ids.fronts}/query`, query, { signal: options.signal }),
    wpcChart.get<ChartCollection>(`${WPC_CHART}/${ids.centers}/query`, query, { signal: options.signal }),
  ]);
  return readChart(step, frontsGeo, centersGeo);
}

/**
 * Now plus days 1-3, in that order. A step that fails is left out, so the
 * analysis still shows if the chart service is down (and the other way round).
 * Rejects only when every step fails.
 */
export async function getFrontSteps(options: { signal?: AbortSignal } = {}): Promise<FrontMap[]> {
  const settled = await Promise.allSettled([getSurfaceAnalysis(options), getForecastFronts(1, options), getForecastFronts(2, options), getForecastFronts(3, options)]);
  const maps = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!maps.length) throw (settled[0] as PromiseRejectedResult).reason;
  return maps; // already in step order: now, day 1, 2, 3
}
