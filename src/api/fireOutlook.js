// The next 12 hours of weather at a fire: which way the wind will push it,
// how hard, and how dry it stays.
import { getFireWeather } from './wildfire.js';
import { fosberg } from './sampled.js';
import { UNIT_SYSTEMS } from '../config.js';

export const TO_MPH = { mph: 1, 'km/h': 0.621371, kmh: 0.621371, 'm/s': 2.23694, ms: 2.23694, kn: 1.15078, kt: 1.15078 };

export async function getFireOutlook(fire, units) {
  const [weather] = await getFireWeather([fire], units);
  const h = weather?.hourly ?? {};
  const unit = UNIT_SYSTEMS[units];
  const imperial = unit?.precip === 'in';
  const mph = TO_MPH[unit?.wind] ?? 1;

  const hours = (h.time ?? []).map((time, i) => {
    const temp = h.temperature_2m?.[i];
    const rh = h.relative_humidity_2m?.[i];
    const speed = h.wind_speed_10m?.[i];
    const tempF = imperial ? temp : (temp * 9) / 5 + 32;
    return {
      time,
      temp,
      rh,
      speed,
      gust: h.wind_gusts_10m?.[i],
      direction: h.wind_direction_10m?.[i],
      danger: fosberg(tempF, rh, speed * mph),
    };
  });

  // Average the next 12 hours of wind as vectors: the length of the average
  // (0–1) says how steady the direction is.
  const next = hours.slice(0, 12).filter((x) => Number.isFinite(x.speed) && Number.isFinite(x.direction));
  let x = 0;
  let y = 0;
  let total = 0;
  for (const hour of next) {
    const rad = (hour.direction * Math.PI) / 180;
    x += hour.speed * Math.sin(rad);
    y += hour.speed * Math.cos(rad);
    total += hour.speed;
  }
  const steadiness = total ? Math.hypot(x, y) / total : 0;
  const from = ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
  const speed = next.length ? total / next.length : 0;

  return {
    hours,
    windUnit: unit?.wind ?? 'mph',
    spread: {
      steady: steadiness > 0.6 && speed * mph >= 5,
      toward: (from + 180) % 360,
      speed,
      speedMph: speed * mph,
    },
    gustMax: Math.max(...next.map((hour) => hour.gust ?? 0)),
    humidityMin: Math.min(...next.map((hour) => hour.rh ?? 100)),
    dangerMax: Math.max(...hours.slice(0, 12).map((hour) => hour.danger ?? 0)),
  };
}
