// WMO weather interpretation codes, as returned by Open-Meteo.
const CODES = {
  0: ['Clear sky', '☀️', '🌙'],
  1: ['Mainly clear', '🌤️', '🌙'],
  2: ['Partly cloudy', '⛅', '☁️'],
  3: ['Overcast', '☁️', '☁️'],
  45: ['Fog', '🌫️', '🌫️'],
  48: ['Freezing fog', '🌫️', '🌫️'],
  51: ['Light drizzle', '🌦️', '🌧️'],
  53: ['Drizzle', '🌦️', '🌧️'],
  55: ['Heavy drizzle', '🌧️', '🌧️'],
  56: ['Freezing drizzle', '🌧️', '🌧️'],
  57: ['Heavy freezing drizzle', '🌧️', '🌧️'],
  61: ['Light rain', '🌦️', '🌧️'],
  63: ['Rain', '🌧️', '🌧️'],
  65: ['Heavy rain', '🌧️', '🌧️'],
  66: ['Freezing rain', '🌧️', '🌧️'],
  67: ['Heavy freezing rain', '🌧️', '🌧️'],
  71: ['Light snow', '🌨️', '🌨️'],
  73: ['Snow', '🌨️', '🌨️'],
  75: ['Heavy snow', '❄️', '❄️'],
  77: ['Snow grains', '🌨️', '🌨️'],
  80: ['Light showers', '🌦️', '🌧️'],
  81: ['Showers', '🌧️', '🌧️'],
  82: ['Violent showers', '⛈️', '⛈️'],
  85: ['Snow showers', '🌨️', '🌨️'],
  86: ['Heavy snow showers', '❄️', '❄️'],
  95: ['Thunderstorm', '⛈️', '⛈️'],
  96: ['Thunderstorm with hail', '⛈️', '⛈️'],
  99: ['Severe thunderstorm with hail', '⛈️', '⛈️'],
};

// Line icons (src/components/icons/Icon.jsx) by code, by day and night.
const ICON = (code) => {
  if (code <= 1) return ['sun', 'moon'];
  if (code === 2) return ['partly-day', 'partly-night'];
  if (code === 3) return ['cloud', 'cloud'];
  if (code === 45 || code === 48) return ['fog', 'fog'];
  if (code >= 51 && code <= 55) return ['drizzle', 'drizzle'];
  if (code === 56 || code === 57 || code === 66 || code === 67) return ['sleet', 'sleet'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', 'snow'];
  if (code >= 95) return ['thunder', 'thunder'];
  if (code === 82) return ['thunder', 'thunder'];
  return ['rain', 'rain'];
};

export function describeWeather(code, isDay = true) {
  const entry = CODES[code] ?? ['Unknown', '·', '·'];
  const icon = CODES[code] ? ICON(code)[isDay ? 0 : 1] : 'cloud';
  return { label: entry[0], glyph: isDay ? entry[1] : entry[2], icon };
}
