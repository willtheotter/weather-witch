// Shared types for the data-provider adapters in src/data/providers/.

/** Every external source the app reads. Keys match src/data/apiSources.ts. */
export type ProviderId =
  | 'open-meteo-forecast'
  | 'open-meteo-geocoding'
  | 'open-meteo-archive'
  | 'rcc-acis'
  | 'open-meteo-air'
  | 'open-meteo-ensemble'
  | 'open-meteo-marine'
  | 'open-meteo-flood'
  | 'open-meteo-climate'
  | 'nws-alerts'
  | 'nws-wwa'
  | 'wpc-codsus'
  | 'wpc-fronts'
  | 'spc-outlooks'
  | 'spc-fire'
  | 'wpc-ero'
  | 'nws-obs'
  | 'nws-lsr'
  | 'iem-radar'
  | 'iem-hrrr'
  | 'iem-satellite'
  | 'noaa-gfs'
  | 'rainviewer'
  | 'nasa-firms'
  | 'nifc-wfigs'
  | 'usdm'
  | 'pollen'
  | 'usgs-quakes'
  | 'nasa-eonet'
  | 'noaa-tides'
  | 'noaa-nhc'
  | 'noaa-cpc'
  | 'noaa-water'
  | 'airnow'
  | 'weather-witch-api';

export type UnitSystem = 'imperial' | 'metric';

export interface LatLon {
  latitude: number;
  longitude: number;
}

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** How a provider caches and retries. Durations are milliseconds. */
export interface ProviderPolicy {
  /** How long a response is reused. Match it to how often the source updates. */
  ttl: number;
  timeout?: number;
  retries?: number;
  /** Keep responses in localStorage so they survive a reload. */
  persist?: boolean;
  /** If the network fails, serve an expired persisted copy (marked stale). */
  staleOk?: boolean;
}

export interface FetchOptions extends Partial<ProviderPolicy> {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** An extra the page can do without: a failure isn't reported as the source being down. */
  optional?: boolean;
}

export type Params = Record<string, string | number | boolean | Array<string | number> | null | undefined>;

/** A provider's health, for the APIs & Data page's status dots. */
export interface ProviderStatus {
  id: ProviderId;
  /** When data last arrived from the network (epoch ms). */
  lastSuccess: number | null;
  /** When the last request failed (epoch ms), and why, in plain words. */
  lastFailure: number | null;
  lastError: string | null;
}

/** The result of a call that should never throw into the page. */
export type Settled<T> = { ok: true; data: T } | { ok: false; error: string };
