import { weatherWitchApi } from '../data/providers/backend';
import { BACKEND } from '../config.js';

// Ground monitors from EPA AirNow, through the Worker (needs an AirNow key there).
export async function getAirSensors({ south, west, north, east }) {
  if (!BACKEND) return null;
  return weatherWitchApi.get(
    `${BACKEND}/air/sensors`,
    { south: south.toFixed(2), west: west.toFixed(2), north: north.toFixed(2), east: east.toFixed(2) },
    { ttl: 15 * 60 * 1000, retries: 1 }
  );
}

export const AQI_LEVELS = [
  { max: 50, label: 'Good', color: '#00e400' },
  { max: 100, label: 'Moderate', color: '#ffff00' },
  { max: 150, label: 'Unhealthy for sensitive groups', color: '#ff7e00' },
  { max: 200, label: 'Unhealthy', color: '#ff0000' },
  { max: 300, label: 'Very unhealthy', color: '#8f3f97' },
  { max: Infinity, label: 'Hazardous', color: '#7e0023' },
];
export const aqiLevel = (aqi) => AQI_LEVELS.find((l) => aqi <= l.max);

/** Past 24 hours of hourly AQI for one monitor: { name, series: [{ time, pm25, ozone }] }. */
export function getAirHistory(sensor) {
  return weatherWitchApi.get(
    `${BACKEND}/air/history`,
    { id: sensor.id, lat: sensor.latitude.toFixed(4), lon: sensor.longitude.toFixed(4) },
    { ttl: 15 * 60 * 1000, retries: 1 }
  );
}
