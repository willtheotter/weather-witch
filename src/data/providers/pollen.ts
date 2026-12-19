// Pollen, behind a small pluggable interface.
//
// Today the only free source is Open-Meteo's air-quality API (CAMS), which
// covers Europe only, during pollen season, 4 days ahead. Outside its
// coverage we say "Pollen data isn't available for this region": never a
// made-up zero. A zero inside coverage is real data ("no pollen today").
//
// To add a provider later (for example a paid North American source), write
// a PollenProvider and put it in POLLEN_PROVIDERS ahead of Open-Meteo: the
// first provider whose `covers` matches a place is used.
import { om, OM_URL, type OMSeries } from './openMeteo';
import type { LatLon, ProviderId } from './core/types';

export interface PollenType {
  id: string;
  name: string;
  /** Today's peak, grains/m³. */
  peak: number;
  level: 'Low' | 'Moderate' | 'High' | 'Very high';
}

export type PollenReading =
  | { status: 'available'; source: ProviderId; types: PollenType[] }
  | { status: 'none'; source: ProviderId } // covered, and the data says no pollen today
  | { status: 'unavailable'; message: string };

export interface PollenProvider {
  id: ProviderId;
  name: string;
  covers(place: LatLon): boolean;
  read(place: LatLon, date: string): Promise<PollenReading>;
}

export const UNAVAILABLE: PollenReading = { status: 'unavailable', message: 'Pollen data isn’t available for this region.' };

export const OPEN_METEO_POLLEN = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'mugwort_pollen', 'olive_pollen', 'ragweed_pollen'];

export function pollenLevel(grains: number): PollenType['level'] {
  if (grains >= 200) return 'Very high';
  if (grains >= 50) return 'High';
  if (grains >= 10) return 'Moderate';
  return 'Low';
}

/** "154 grains/m³", "1 grain/m³", "under 1 grain/m³" (a trace still counts as pollen). */
export function grainsLabel(peak: number): string {
  if (peak < 0.5) return 'under 1 grain/m³';
  const n = Math.round(peak);
  return `${n} ${n === 1 ? 'grain' : 'grains'}/m³`;
}

/** "birch" → "Birch". */
export const pollenName = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

// CAMS European domain, roughly: 30°N–72°N, 25°W–45°E.
const inCamsEurope = ({ latitude: lat, longitude: lon }: LatLon) => lat >= 30 && lat <= 72 && lon >= -25 && lon <= 45;

/**
 * Reads Open-Meteo's hourly pollen for `date`. All-null means no coverage
 * (unavailable); numbers mean coverage, even if they're all zero.
 */
export function readOpenMeteoPollen(hourly: OMSeries | undefined, date: string): PollenReading {
  if (!hourly) return UNAVAILABLE;
  const hours = hourly.time.map((t, i) => [String(t), i] as const).filter(([t]) => t.startsWith(date)).map(([, i]) => i);
  let covered = false;
  const types: PollenType[] = [];
  for (const id of OPEN_METEO_POLLEN) {
    const values = hours.map((i) => hourly[id]?.[i]).filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    if (!values.length) continue;
    covered = true;
    const peak = Math.max(...values);
    if (peak > 0) types.push({ id, name: id.replace('_pollen', ''), peak, level: pollenLevel(peak) });
  }
  if (!covered) return UNAVAILABLE;
  return types.length ? { status: 'available', source: 'open-meteo-air', types: types.sort((a, b) => b.peak - a.peak) } : { status: 'none', source: 'open-meteo-air' };
}

const openMeteoPollen: PollenProvider = {
  id: 'open-meteo-air',
  name: 'Open-Meteo (CAMS European air quality)',
  covers: inCamsEurope,
  async read(place, date) {
    const data = await om.air.get<{ hourly?: OMSeries }>(OM_URL.air, {
      latitude: place.latitude.toFixed(2),
      longitude: place.longitude.toFixed(2),
      timezone: 'auto',
      forecast_days: 2,
      hourly: OPEN_METEO_POLLEN,
    });
    return readOpenMeteoPollen(data.hourly, date);
  },
};

/** Providers in order of preference. Add new ones ahead of Open-Meteo. */
export const POLLEN_PROVIDERS: PollenProvider[] = [openMeteoPollen];

/** Pollen for a place today, from the first provider that covers it. */
export async function getPollen(place: LatLon, date: string, providers = POLLEN_PROVIDERS): Promise<PollenReading> {
  const provider = providers.find((p) => p.covers(place));
  return provider ? provider.read(place, date) : UNAVAILABLE;
}
