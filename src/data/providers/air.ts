// Air quality right now, for one place: EPA AirNow's nearest monitor when
// there is one within 50 km (US, through the Worker, which holds the key),
// otherwise Open-Meteo's modeled US AQI. The AQI scale lives here, once.
import { BACKEND } from '../../config.js';
import { createProvider, MINUTE } from './core/provider';
import type { LatLon } from './core/types';

/** AirNow, always through the Worker (the key stays there). Its own status, for notices and the status dot. */
export const airnow = createProvider('airnow', { ttl: 20 * MINUTE, retries: 1 });

/** The six US AQI categories (EPA), in the app's palette. Always shown with the label, never color alone. */
export const AQI_BANDS = [
  { max: 50, label: 'Good', color: '#58b368' },
  { max: 100, label: 'Moderate', color: '#e9c74b' },
  { max: 150, label: 'Unhealthy for sensitive groups', color: '#ef9a3c' },
  { max: 200, label: 'Unhealthy', color: '#e0533d' },
  { max: 300, label: 'Very unhealthy', color: '#9b4ca5' },
  { max: Infinity, label: 'Hazardous', color: '#7e2337' },
] as const;

export type AqiBand = (typeof AQI_BANDS)[number];
export const aqiBand = (aqi: number): AqiBand => AQI_BANDS.find((b) => aqi <= b.max) ?? AQI_BANDS[AQI_BANDS.length - 1];

export interface AirNowReading {
  aqi: number | null;
  name?: string;
  parameter?: string;
  time?: string;
  distanceKm?: number;
}

/** The nearest AirNow monitor's latest AQI, { aqi: null } when none is near, or null without a Worker. */
export function getAirNow(place: LatLon): Promise<AirNowReading | null> {
  if (!BACKEND) return Promise.resolve(null);
  return airnow.get<AirNowReading>(`${BACKEND}/air/now`, { lat: place.latitude.toFixed(1), lon: place.longitude.toFixed(1) });
}

export interface AirNow {
  aqi: number;
  band: AqiBand;
  /** 'airnow': a measured reading from a monitor; 'model': Open-Meteo's forecast model. */
  source: 'airnow' | 'model';
  station: string | null;
  pollutant: string | null;
  /** ISO time of the reading (UTC for AirNow, local for the model). */
  time: string | null;
}

/** Prefer a measured AirNow reading; fall back to the model. Null when neither has a number. */
export function airQualityNow(
  airnow: AirNowReading | null | undefined,
  model: { current?: { us_aqi?: number | null; time?: string } } | null | undefined
): AirNow | null {
  if (airnow && Number.isFinite(airnow.aqi)) {
    const aqi = Math.round(airnow.aqi as number);
    return { aqi, band: aqiBand(aqi), source: 'airnow', station: airnow.name ?? null, pollutant: airnow.parameter ?? null, time: airnow.time ?? null };
  }
  const m = model?.current?.us_aqi;
  if (typeof m === 'number' && Number.isFinite(m)) {
    const aqi = Math.round(m);
    return { aqi, band: aqiBand(aqi), source: 'model', station: null, pollutant: null, time: model?.current?.time ?? null };
  }
  return null;
}
