import { airnow } from '../data/providers/air';
import { BACKEND } from '../config.js';

// Ground monitors from EPA AirNow, through the Worker (needs an AirNow key there).
export async function getAirSensors({ south, west, north, east }) {
  if (!BACKEND) return null;
  return airnow.get(
    `${BACKEND}/air/sensors`,
    { south: south.toFixed(2), west: west.toFixed(2), north: north.toFixed(2), east: east.toFixed(2) }
  );
}

// One AQI scale for the whole app (the map, cards and Environment).
export { AQI_BANDS as AQI_LEVELS, aqiBand as aqiLevel } from '../data/providers/air';

/** Past 24 hours of hourly AQI for one monitor: { name, series: [{ time, pm25, ozone }] }. */
export function getAirHistory(sensor) {
  return airnow.get(
    `${BACKEND}/air/history`,
    { id: sensor.id, lat: sensor.latitude.toFixed(4), lon: sensor.longitude.toFixed(4) }
  );
}
