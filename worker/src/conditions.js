// Compact "can we play outside?" conditions for Common Court and other
// studio apps: GET /conditions?lat=34.05&lon=-118.24
import { cachedJSON, json, numberParam } from './http.js';

const AQI_POOR = 150;
const AQI_FAIR = 100;

export function verdictFor({ feelsLikeF, gustMph, rainChanceNext3h, aqi, raining }) {
  const reasons = [];
  let verdict = 'good';
  const downgrade = (to, reason) => {
    reasons.push(reason);
    if (to === 'poor' || verdict === 'good') verdict = to;
  };
  if (raining) downgrade('poor', 'Raining now');
  else if (rainChanceNext3h >= 50) downgrade('poor', 'Rain likely in the next 3 hours');
  else if (rainChanceNext3h >= 25) downgrade('fair', 'Some chance of rain');
  if (feelsLikeF >= 100) downgrade('poor', 'Dangerous heat');
  else if (feelsLikeF >= 90) downgrade('fair', 'Hot; bring water');
  if (feelsLikeF <= 40) downgrade('fair', 'Cold');
  if (aqi > AQI_POOR) downgrade('poor', 'Unhealthy air');
  else if (aqi > AQI_FAIR) downgrade('fair', 'Air unhealthy for sensitive groups');
  if (gustMph >= 30) downgrade('fair', 'Gusty wind');
  return { verdict, reasons };
}

export async function handleConditions(request, env, ctx) {
  const url = new URL(request.url);
  const lat = numberParam(url, 'lat', { min: -90, max: 90 }).toFixed(2);
  const lon = numberParam(url, 'lon', { min: -180, max: 180 }).toFixed(2);
  const prefix = env.OPEN_METEO_API_KEY ? 'customer-' : '';
  const key = env.OPEN_METEO_API_KEY ? `&apikey=${env.OPEN_METEO_API_KEY}` : '';

  const [weather, air] = await Promise.all([
    cachedJSON(
      request,
      ctx,
      `https://${prefix}api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto` +
        '&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m' +
        `&hourly=precipitation_probability&forecast_hours=3&temperature_unit=fahrenheit&wind_speed_unit=mph${key}`,
      600
    ),
    cachedJSON(
      request,
      ctx,
      `https://${prefix}air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi${key}`,
      1800
    ).catch(() => null),
  ]);

  const c = weather.current;
  const facts = {
    temperatureF: Math.round(c.temperature_2m),
    feelsLikeF: Math.round(c.apparent_temperature),
    windMph: Math.round(c.wind_speed_10m),
    gustMph: Math.round(c.wind_gusts_10m),
    raining: c.precipitation > 0,
    rainChanceNext3h: Math.max(0, ...(weather.hourly?.precipitation_probability ?? []).filter((v) => v !== null)),
    aqi: air?.current?.us_aqi ?? null,
  };
  return json(
    { ...facts, ...verdictFor(facts), updated: c.time, source: 'Weather Witch (Open-Meteo data)' },
    200,
    { 'Cache-Control': 'public, max-age=600' }
  );
}
