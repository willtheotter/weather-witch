// Day 1-3 risk outlooks from NOAA's prediction centers, as GeoJSON from the
// NWS map services (browser requests allowed, no key, public domain):
//   severe: SPC convective outlook (thunderstorm to high risk)
//   fire:   SPC fire weather outlook (elevated to extremely critical, plus
//           dry thunderstorms), days 1 and 2
//   rain:   WPC excessive rainfall outlook (marginal to high risk of flash flooding)
// Each day covers 12Z to 12Z. Areas nest (a slight risk sits inside a
// marginal one), so they come back sorted lowest risk first, to draw upward.
import { createProvider, HOUR, MINUTE } from './core/provider';

const NWS_MAPS = 'https://mapservices.weather.noaa.gov/vector/rest/services';

// SPC updates day 1 five times a day and day 2 twice; WPC about four times.
export const spcOutlooks = createProvider('spc-outlooks', { ttl: 30 * MINUTE, retries: 1, persist: true, staleOk: true });
export const spcFire = createProvider('spc-fire', { ttl: HOUR, retries: 1, persist: true, staleOk: true });
export const wpcEro = createProvider('wpc-ero', { ttl: HOUR, retries: 1, persist: true, staleOk: true });

export type OutlookKind = 'severe' | 'fire' | 'rain';

export interface OutlookLevel {
  /** Rank within the kind, from 1 (lowest). */
  level: number;
  code: string;
  label: string;
  /** Plain-language meaning, for the legend and popups. */
  meaning: string;
}

/** Risk levels in order, as each center names them. */
export const OUTLOOK_LEVELS: Record<OutlookKind, OutlookLevel[]> = {
  severe: [
    { level: 1, code: 'TSTM', label: 'Thunderstorms', meaning: 'General thunderstorms; severe storms aren’t expected.' },
    { level: 2, code: 'MRGL', label: 'Marginal (1 of 5)', meaning: 'Isolated severe storms possible: limited in how long, how widespread or how strong.' },
    { level: 3, code: 'SLGT', label: 'Slight (2 of 5)', meaning: 'Scattered severe storms possible; short-lived or not widespread, with isolated intense ones.' },
    { level: 4, code: 'ENH', label: 'Enhanced (3 of 5)', meaning: 'Numerous severe storms possible, some of them persistent or widespread or intense.' },
    { level: 5, code: 'MDT', label: 'Moderate (4 of 5)', meaning: 'Widespread severe storms likely, including long-lived, intense ones.' },
    { level: 6, code: 'HIGH', label: 'High (5 of 5)', meaning: 'A severe weather outbreak is expected: widespread, long-lived and very intense storms.' },
  ],
  fire: [
    { level: 1, code: 'IDRT', label: 'Isolated dry thunderstorms', meaning: 'Some lightning with little rain, which can start fires in dry fuels.' },
    { level: 2, code: 'SDRT', label: 'Scattered dry thunderstorms', meaning: 'More widespread lightning with little rain over dry fuels.' },
    { level: 3, code: 'ELEV', label: 'Elevated', meaning: 'Wind and low humidity over dry fuels: fires that start can spread.' },
    { level: 4, code: 'CRIT', label: 'Critical', meaning: 'Strong wind and very low humidity over dry fuels: fires can spread fast.' },
    { level: 5, code: 'EXTM', label: 'Extremely critical', meaning: 'Rare, extreme fire weather: any fire could spread explosively.' },
  ],
  rain: [
    { level: 1, code: 'MRGL', label: 'Marginal (1 of 4)', meaning: 'Isolated flash flooding possible (at least a 5% chance nearby).' },
    { level: 2, code: 'SLGT', label: 'Slight (2 of 4)', meaning: 'Scattered flash flooding possible (at least 15%).' },
    { level: 3, code: 'MDT', label: 'Moderate (3 of 4)', meaning: 'Numerous flash floods likely (at least 40%).' },
    { level: 4, code: 'HIGH', label: 'High (4 of 4)', meaning: 'Widespread, severe flash flooding expected (at least 70%).' },
  ],
};

/** Map service and sublayer ids per day (fire: the wind/humidity outlook, then dry thunderstorms). */
export const OUTLOOK_SOURCES: Record<OutlookKind, { service: string; days: Record<number, number[]> }> = {
  severe: { service: 'outlooks/SPC_wx_outlks', days: { 1: [1], 2: [9], 3: [17] } },
  fire: { service: 'fire_weather/SPC_firewx', days: { 1: [1, 2], 2: [4, 5] } },
  rain: { service: 'hazards/wpc_precip_hazards', days: { 1: [0], 2: [1], 3: [2] } },
};

const PROVIDER = { severe: spcOutlooks, fire: spcFire, rain: wpcEro };

export interface OutlookArea {
  type: 'Feature';
  geometry: { type: string; coordinates: unknown };
  properties: { level: number; code: string; label: string; dry: boolean };
}

export interface OutlookDay {
  kind: OutlookKind;
  day: number;
  /** The period: 12Z on the day to 12Z the next (ms). */
  from: number;
  to: number;
  /** The middle of the period, where the time slider puts it. */
  valid: number;
  /** When the center issued it (ms), if given. */
  issued: number | null;
  areas: OutlookArea[];
}

interface RawFeature {
  geometry: { type: string; coordinates: unknown } | null;
  properties: Record<string, unknown>;
}
interface RawCollection {
  features?: RawFeature[];
}

/** "202612181300" (SPC) or "2026-12-18 12:00:00" (WPC), both UTC. */
export function parseCenterTime(value: unknown): number | null {
  const s = String(value ?? '');
  let m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (!m) m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

/** Which level a feature is, from its code or label. Null for "no area" placeholders. */
export function levelOf(kind: OutlookKind, props: Record<string, unknown>): OutlookLevel | null {
  const levels = OUTLOOK_LEVELS[kind];
  const code = String(props.label ?? props.LABEL ?? '').toUpperCase();
  const byCode = levels.find((l) => l.code === code);
  if (byCode) return byCode;
  // WPC writes "Slight (At Least 15%)"; SPC's label2 reads "Critical Fire Weather Area" and the like.
  const text = String(props.outlook ?? props.label2 ?? props.LABEL2 ?? '').toLowerCase();
  if (!text) return null;
  if (kind === 'fire') {
    if (text.includes('extremely')) return levels[4];
    if (text.includes('critical')) return levels[3];
    if (text.includes('elevated')) return levels[2];
    if (text.includes('scattered')) return levels[1];
    if (text.includes('isolated')) return levels[0];
    return null;
  }
  return levels.find((l) => text.startsWith(l.label.split(' ')[0].toLowerCase())) ?? null;
}

const startOf = (p: Record<string, unknown>) => parseCenterTime(p.valid ?? p.VALID ?? p.start_time);
const endOf = (p: Record<string, unknown>) => parseCenterTime(p.expire ?? p.EXPIRE ?? p.end_time);
const issueOf = (p: Record<string, unknown>) => parseCenterTime(p.issue ?? p.ISSUE ?? p.issue_time);

/** One day's outlook from its map-service GeoJSON (one or more sublayers). */
export function readOutlook(kind: OutlookKind, day: number, collections: RawCollection[], now = Date.now()): OutlookDay {
  const areas: OutlookArea[] = [];
  let from: number | null = null;
  let to: number | null = null;
  let issued: number | null = null;
  collections.forEach((collection, i) => {
    for (const f of collection.features ?? []) {
      from ??= startOf(f.properties);
      to ??= endOf(f.properties);
      issued ??= issueOf(f.properties);
      const level = levelOf(kind, f.properties);
      if (!level || !f.geometry || !/Polygon$/.test(f.geometry.type)) continue;
      areas.push({ type: 'Feature', geometry: f.geometry, properties: { level: level.level, code: level.code, label: level.label, dry: kind === 'fire' && i > 0 } });
    }
  });
  // Without any feature to date it, assume the usual 12Z-12Z period.
  if (from === null) {
    const d = new Date(now);
    from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + day - 1 - (d.getUTCHours() < 12 ? 1 : 0), 12);
  }
  to ??= from + 24 * HOUR;
  areas.sort((a, b) => a.properties.level - b.properties.level);
  return { kind, day, from, to, valid: Math.round((from + to) / 2), issued, areas };
}

const query = { where: '1=1', outFields: '*', returnGeometry: 'true', geometryPrecision: 3, f: 'geojson' };

/** One day of an outlook. */
export async function getOutlookDay(kind: OutlookKind, day: number, options: { signal?: AbortSignal } = {}): Promise<OutlookDay> {
  const { service, days } = OUTLOOK_SOURCES[kind];
  const ids = days[day];
  if (!ids) throw new Error(`No day ${day} ${kind} outlook`);
  const collections = await Promise.all(ids.map((id) => PROVIDER[kind].get<RawCollection>(`${NWS_MAPS}/${service}/MapServer/${id}/query`, query, { signal: options.signal })));
  return readOutlook(kind, day, collections);
}

/** Every day the center issues (3 for severe and rain, 2 for fire). A failed day is left out. */
export async function getOutlook(kind: OutlookKind, options: { signal?: AbortSignal } = {}): Promise<OutlookDay[]> {
  const days = Object.keys(OUTLOOK_SOURCES[kind].days).map(Number);
  const settled = await Promise.allSettled(days.map((d) => getOutlookDay(kind, d, options)));
  const ok = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!ok.length) throw (settled[0] as PromiseRejectedResult).reason;
  return ok;
}
