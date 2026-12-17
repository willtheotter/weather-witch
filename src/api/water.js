import { FLOOD_FORECASTS, noaaWater } from '../data/providers/noaa';
import { weatherWitchApi } from '../data/providers/backend';
import { BACKEND } from '../config.js';

const MINUTE = 60 * 1000;

// Reservoir storage: NRCS (western US) and California DWR, merged by the Worker.
export async function getReservoirs() {
  if (!BACKEND) return null;
  return weatherWitchApi.get(`${BACKEND}/water/reservoirs`, {}, { ttl: 60 * MINUTE, retries: 1 });
}

// USGS river gauges in view, each classed against the historical range for today's date.
export async function getRiverGauges({ south, west, north, east }) {
  if (!BACKEND) return null;
  return weatherWitchApi.get(
    `${BACKEND}/water/rivers`,
    { south: south.toFixed(2), west: west.toFixed(2), north: north.toFixed(2), east: east.toFixed(2) },
    { ttl: 15 * MINUTE, retries: 1 }
  );
}

export const STORAGE_LEVELS = [
  { min: 90, label: '90% full or more', color: '#2b5fb8' },
  { min: 75, label: '75–90% full', color: '#4fa7c9' },
  { min: 50, label: '50–75% full', color: '#7fbf6a' },
  { min: 25, label: '25–50% full', color: '#e3a53c' },
  { min: -Infinity, label: 'Under 25% full', color: '#b5452e' },
];

export const storageLevel = (percent) => STORAGE_LEVELS.find((l) => percent >= l.min) ?? STORAGE_LEVELS.at(-1);

export const FLOW_CLASSES = [
  { id: 'much-above', label: 'Much above normal', color: '#2b4fa8' },
  { id: 'above', label: 'Above normal', color: '#5ab4d6' },
  { id: 'normal', label: 'Normal for the date', color: '#3fae5a' },
  { id: 'below', label: 'Below normal', color: '#e3a53c' },
  { id: 'much-below', label: 'Much below normal', color: '#a3402a' },
  { id: 'unknown', label: 'No history for today', color: '#8a8f98' },
];

const AF_TO_MILLION_M3 = 0.00123348;
const CFS_TO_M3S = 0.0283168;

export function formatVolume(acreFeet, imperial) {
  if (imperial) return `${Math.round(acreFeet).toLocaleString()} acre-feet`;
  const m3 = acreFeet * AF_TO_MILLION_M3;
  return `${m3 < 10 ? m3.toFixed(1) : Math.round(m3).toLocaleString()} million m³`;
}

export function formatFlow(cfs, imperial) {
  if (imperial) return `${Math.round(cfs).toLocaleString()} ft³/s`;
  const m3s = cfs * CFS_TO_M3S;
  return `${m3s < 10 ? m3s.toFixed(1) : Math.round(m3s).toLocaleString()} m³/s`;
}

// SNOTEL snowpack (western US mountains), through the Worker.
export async function getSnowpack() {
  if (!BACKEND) return null;
  return weatherWitchApi.get(`${BACKEND}/water/snow`, {}, { ttl: 60 * MINUTE, retries: 1 });
}

export const SNOW_LEVELS = [
  { min: 150, label: 'Over 150% of normal', color: '#2b4fa8' },
  { min: 110, label: '110–150% of normal', color: '#5ab4d6' },
  { min: 90, label: 'Near normal (90–110%)', color: '#7fbf6a' },
  { min: 70, label: '70–90% of normal', color: '#e8cf45' },
  { min: 50, label: '50–70% of normal', color: '#e3a53c' },
  { min: -Infinity, label: 'Under 50% of normal', color: '#a3402a' },
];
export const SNOW_OFF_SEASON = { label: 'Too early in the season to compare', color: '#8a8f98' };
export const snowLevel = (percent) =>
  percent === null || percent === undefined ? SNOW_OFF_SEASON : SNOW_LEVELS.find((l) => percent >= l.min);

// NWS river forecast points: the worst flood category forecast over the full
// forecast period (National Water Prediction Service). Called directly; no key.

export async function getFloodGauges({ south, west, north, east }) {
  const data = await noaaWater.get(
    FLOOD_FORECASTS,
    {
      where: '1=1',
      geometry: `${west},${south},${east},${north}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'gaugelid,status,location,waterbody,forecast,units,flood,fcsttime,url',
      outSR: 4326,
      f: 'geojson',
    },
    { ttl: 15 * MINUTE }
  );
  return (data.features ?? [])
    .map((f) => {
      const p = f.properties ?? {};
      const [lon, lat] = f.geometry?.coordinates ?? [];
      return {
        id: p.gaugelid ?? `${lat},${lon}`,
        name: p.location ?? p.gaugelid,
        river: p.waterbody,
        status: p.status,
        forecast: p.forecast,
        units: p.units,
        floodStage: p.flood,
        time: p.fcsttime,
        url: p.url,
        latitude: lat,
        longitude: lon,
      };
    })
    .filter((g) => Number.isFinite(g.latitude) && FLOOD_BY_STATUS[g.status]);
}

export const FLOOD_LEVELS = [
  { status: 'major', label: 'Major flooding forecast', color: '#b23ad9' },
  { status: 'moderate', label: 'Moderate flooding forecast', color: '#e0302b' },
  { status: 'minor', label: 'Minor flooding forecast', color: '#f08a2b' },
  { status: 'action', label: 'Rising to near flood stage', color: '#e8cf45' },
  { status: 'no_flooding', label: 'No flooding forecast', color: '#3fae5a' },
];
export const FLOOD_BY_STATUS = Object.fromEntries(FLOOD_LEVELS.map((l) => [l.status, l]));

// Click-through details (through the Worker).
const detail = (path, id, ttl) => weatherWitchApi.get(`${BACKEND}/water/${path}`, { id }, { ttl, retries: 1 });
export const getReservoirHistory = (id) => detail('reservoir', id, 60 * MINUTE);
export const getGaugeHistory = (id) => detail('gauge', id, 15 * MINUTE);
export const getFloodDetail = (id) => detail('flood', id, 15 * MINUTE);
export const getSnowHistory = (id) => weatherWitchApi.get(`${BACKEND}/water/snow/history`, { id }, { ttl: 60 * MINUTE, retries: 1 });
