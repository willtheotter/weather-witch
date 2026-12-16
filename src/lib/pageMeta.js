// The browser tab title and meta description for the current place and page,
// so tabs, bookmarks and history read "Denver: 54°F, partly cloudy".
import { describeWeather } from '../utils/weatherCodes.js';

const APP = 'Weather Witch';

const PAGE_TITLES = {
  past: (where) => `Weather history for ${where}`,
  forecast: (where) => `Forecast for ${where}`,
  maps: (where) => `Weather maps around ${where}`,
  hazards: (where) => `Natural hazards near ${where}`,
  earth: (where) => `Air, water and environment in ${where}`,
  learn: () => 'Learn the weather',
};

const placeLabel = (place) => [place.name, place.admin1 && place.admin1 !== place.name ? place.admin1 : null].filter(Boolean).join(', ');

/** `current` is Open-Meteo's `current` block (optional); `tempUnit` is '°F' or '°C'. */
export function pageMeta({ place, tab, current, tempUnit }) {
  const where = placeLabel(place);
  const sky = current && Number.isFinite(current.temperature_2m)
    ? `${Math.round(current.temperature_2m)}${tempUnit}, ${describeWeather(current.weather_code, current.is_day !== 0).label.toLowerCase()}`
    : null;

  const page = PAGE_TITLES[tab]?.(where);
  const title = page ? `${page} · ${APP}` : sky ? `${where}: ${sky} · ${APP}` : `${where} weather · ${APP}`;
  const description = sky
    ? `Right now in ${where}: ${sky}. Forecasts, maps, alerts and weather history from ${APP}.`
    : `Current weather, forecasts, maps and weather history for ${where}, from ${APP}.`;
  return { title, description };
}
