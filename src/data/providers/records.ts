// Daily climate records since 1940 for a place, in °C and mm.
//
// With the API Worker: GET /records, which answers from NOAA RCC-ACIS station
// records for US places and from a D1-stored Open-Meteo archive elsewhere
// (Open-Meteo counts a long archive request as thousands of calls, so the
// Worker stores each year once and keeps to a daily budget). The answer is
// shaped like an Open-Meteo daily response, plus where it came from.
//
// Without the Worker (local development), the browser asks Open-Meteo directly.
import { BACKEND } from '../../config.js';
import { createProvider, DAY } from './core/provider';
import { recordSuccess } from './core/status';
import { getClimateRecord as getArchiveRecord, type OMResponse } from './openMeteo';
import type { LatLon } from './core/types';

export interface RecordSource {
  source: 'acis' | 'open-meteo';
  station?: { name: string; state: string | null; distanceKm: number; threaded: boolean; from: string };
  cell?: string;
  coverage?: { from: string | null; to: string | null; complete: boolean };
}
export type ClimateRecordResponse = OMResponse & RecordSource;

// Records gain one day a day; the Worker caches for 6 hours.
export const records = createProvider('weather-witch-api', { ttl: DAY / 2, persist: true, timeout: 60000, retries: 1 });

const status = (err: unknown) => Number(/\b(\d{3})\b/.exec(String((err as Error)?.message))?.[1]);

export async function getClimateRecord(place: LatLon): Promise<ClimateRecordResponse> {
  if (!BACKEND) return { ...(await getArchiveRecord(place)), source: 'open-meteo' };
  try {
    const data = await records.get<ClimateRecordResponse>(`${BACKEND}/records`, {
      lat: place.latitude.toFixed(3),
      lon: place.longitude.toFixed(3),
    });
    // The Worker did the upstream fetch; credit the source it used.
    recordSuccess(data.source === 'acis' ? 'rcc-acis' : 'open-meteo-archive', Date.now());
    return data;
  } catch (err) {
    // Route not deployed yet: fall back to asking Open-Meteo directly. Any
    // other failure (like the Worker's daily budget) is passed on, so the
    // page says records couldn't load instead of spending more calls.
    if (status(err) === 404) return { ...(await getArchiveRecord(place)), source: 'open-meteo' };
    throw err;
  }
}

/** One line crediting where the records come from, for the Past page. */
export function describeSource(r: RecordSource | null | undefined, units = 'metric'): string {
  if (!r) return '';
  if (r.source === 'acis' && r.station) {
    const since = r.station.from.slice(0, 4);
    // ThreadEx: the official city record, joining the area's stations over time.
    if (r.station.threaded) {
      return `Records are the official ${r.station.name.replace(/ Area$/, '')} record, which joins the area’s weather stations into one history kept since ${since} (NOAA ThreadEx, via ACIS).`;
    }
    const d = r.station.distanceKm;
    const where = d <= 1 ? '' : units === 'imperial' ? `, ${miles(d)} away` : `, ${d} km away`;
    return `Records are from the ${titleCase(r.station.name)} weather station${where} (NOAA Regional Climate Centers, ACIS), on record since ${since}.`;
  }
  const partial = r.coverage && !r.coverage.complete && r.coverage.from ? ` For now they start in ${r.coverage.from.slice(0, 4)}; earlier years are being filled in.` : '';
  return `Records come from a weather-model reanalysis grid (ERA5, via Open-Meteo), so they can read milder than station records.${partial}`;
}

const miles = (km: number) => {
  const m = Math.max(1, Math.round(km * 0.621371));
  return `${m} mile${m === 1 ? '' : 's'}`;
};
const titleCase = (s: string) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
