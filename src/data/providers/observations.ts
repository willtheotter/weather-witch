// What weather stations and spotters measured, from the NWS map services
// (no key, browser requests allowed, public domain):
//   stations: the latest surface observations (airport METARs, ships, and
//             NDBC buoys with sea temperature and wave height). The service
//             thins them in six density levels; we ask the one that suits
//             the zoom, so a continent shows the main airports and a county
//             shows everything.
//   reports:  local storm reports from the last 24 hours: tornadoes, hail,
//             wind damage, flooding, heavy snow, measured by spotters,
//             emergency managers and NWS offices.
import { createProvider, MINUTE } from './core/provider';
import type { Bounds } from './core/types';

const NWS_MAPS = 'https://mapservices.weather.noaa.gov/vector/rest/services/obs';

// Observations arrive hourly (some every few minutes); reports through the day.
export const nwsObs = createProvider('nws-obs', { ttl: 10 * MINUTE, retries: 1 });
export const nwsReports = createProvider('nws-lsr', { ttl: 5 * MINUTE, retries: 1 });

// ----- stations -----

export interface Station {
  id: string;
  name: string | null;
  kind: 'land' | 'marine';
  time: number | null;
  /** °C, m/s, hPa, m: converted from the service's °F, knots, mb and feet. */
  temperature: number | null;
  dewpoint: number | null;
  windDirection: number | null;
  windSpeed: number | null;
  windGust: number | null;
  pressure: number | null;
  seaTemperature: number | null;
  waveHeight: number | null;
  lat: number;
  lon: number;
}

interface RawStation {
  geometry: { type: string; coordinates: [number, number] } | null;
  properties: Record<string, number | string | null>;
}

const num = (v: unknown, missing = 9999): number | null => {
  const n = typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) && Math.abs(n) < missing ? n : null;
};
const fToC = (f: number | null) => (f === null ? null : Math.round(((f - 32) * 5) / 9 * 10) / 10);
const ktToMs = (kt: number | null) => (kt === null ? null : Math.round(kt * 0.514444 * 10) / 10);
const ftToM = (ft: number | null) => (ft === null ? null : Math.round(ft * 0.3048 * 100) / 100);

/** One station from the service's GeoJSON, in metric units. */
export function readStation(f: RawStation): Station | null {
  if (f.geometry?.type !== 'Point') return null;
  const p = f.properties;
  const [lon, lat] = f.geometry.coordinates;
  const station: Station = {
    id: String(p.stationname ?? ''),
    name: p.locationname ? String(p.locationname).replace(/_/g, ' ') : null,
    kind: p.tblname === 'METAR' || p.tblname === 'SYNOP' ? 'land' : 'marine',
    time: num(p.timeobs, Number.MAX_SAFE_INTEGER),
    temperature: fToC(num(p.temperature)),
    dewpoint: fToC(num(p.dewpoint)),
    windDirection: num(p.winddir, 361),
    windSpeed: ktToMs(num(p.windspeed, 300)),
    windGust: ktToMs(num(p.windgust, 300)),
    pressure: num(p.sealevelpress, 1200),
    seaTemperature: fToC(num(p.sst)),
    waveHeight: ftToM(num(p.waveheight, 200)),
    lat,
    lon,
  };
  return station.id ? station : null;
}

/** The density level (1 sparse to 6 dense) for a zoom; its sublayer id is level × 10. */
export const stationLevel = (zoom: number) => Math.min(6, Math.max(1, Math.floor(zoom) - 2));

/** Stations in view, as many as suit the zoom. */
export async function getStationsInView({ south, west, north, east, zoom = 5 }: Bounds & { zoom?: number }, { signal }: { signal?: AbortSignal } = {}): Promise<Station[]> {
  const data = await nwsObs.get<{ features?: RawStation[] }>(
    `${NWS_MAPS}/surface_obs/MapServer/${stationLevel(zoom) * 10}/query`,
    {
      where: '1=1',
      geometry: `${west.toFixed(2)},${south.toFixed(2)},${east.toFixed(2)},${north.toFixed(2)}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'stationname,locationname,timeobs,temperature,dewpoint,winddir,windspeed,windgust,sealevelpress,sst,waveheight,tblname',
      returnGeometry: 'true',
      geometryPrecision: 3,
      f: 'geojson',
    },
    { signal }
  );
  return (data.features ?? []).map(readStation).filter((s): s is Station => s !== null);
}

// ----- storm reports -----

export type ReportKind = 'tornado' | 'hail' | 'wind' | 'flood' | 'winter' | 'other';

export interface StormReport {
  kind: ReportKind;
  /** What the office called it: "Tstm Wnd Gst", "Hail", "Heavy Snow". */
  event: string;
  magnitude: number | null;
  units: string | null;
  place: string;
  time: number;
  remarks: string | null;
  office: string | null;
  lat: number;
  lon: number;
}

/** Sorts a report's event into a kind the map can draw. */
export function reportKind(event: string): ReportKind {
  const e = event.toLowerCase();
  if (/tornado|funnel|waterspout/.test(e)) return 'tornado';
  if (/hail/.test(e)) return 'hail';
  // Winter first: "Freezing Rain" is ice, not flooding.
  if (/snow|ice|sleet|freez|blizzard|winter|wind chill|extreme cold/.test(e)) return 'winter';
  if (/flood|rain/.test(e)) return 'flood';
  if (/wnd|wind|gust|downburst|dust storm/.test(e)) return 'wind';
  return 'other';
}

interface RawReport {
  geometry: { type: string; coordinates: [number, number] } | null;
  properties: Record<string, string | number | null>;
}

export function readReport(f: RawReport): StormReport | null {
  if (f.geometry?.type !== 'Point') return null;
  const p = f.properties;
  const event = String(p.descript ?? '').trim();
  const time = num(p.lsr_validtime, Number.MAX_SAFE_INTEGER) ?? Date.parse(String(p.valid_time ?? '').replace(' ', 'T').replace(/\+00$/, 'Z'));
  if (!event || !Number.isFinite(time)) return null;
  const [lon, lat] = f.geometry.coordinates;
  const magnitude = Number.parseFloat(String(p.magnitude ?? ''));
  const place = [String(p.loc_desc ?? '').trim(), p.state].filter(Boolean).join(', ');
  return {
    kind: reportKind(event),
    event,
    magnitude: Number.isFinite(magnitude) && magnitude > 0 ? magnitude : null,
    units: p.units ? String(p.units) : null,
    place,
    time,
    remarks: p.remarks ? String(p.remarks).trim() : null,
    office: p.wfo ? String(p.wfo) : null,
    lat,
    lon,
  };
}

/** Every local storm report from the last 24 hours (the US, a few hundred on a busy day), newest first. */
export async function getStormReports({ signal }: { signal?: AbortSignal } = {}): Promise<StormReport[]> {
  const data = await nwsReports.get<{ features?: RawReport[] }>(
    `${NWS_MAPS}/nws_local_storm_reports/MapServer/0/query`,
    { where: '1=1', outFields: 'descript,magnitude,units,loc_desc,state,lsr_validtime,valid_time,remarks,wfo', returnGeometry: 'true', geometryPrecision: 3, f: 'geojson' },
    { signal }
  );
  return (data.features ?? [])
    .map(readReport)
    .filter((r): r is StormReport => r !== null)
    .sort((a, b) => b.time - a.time);
}
