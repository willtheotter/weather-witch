// The browser tab title and meta description for the current place and page,
// named for the page ("Now · Denver, Colorado — Weather Witch") with the
// place in the description, for tabs, bookmarks, history and link previews.
import { describeWeather } from '../utils/weatherCodes.js';
import { ALL_TABS } from './tabs.js';

const APP = 'Weather Witch';

// Literal page names, matching the navigation.
const LABELS = Object.fromEntries(ALL_TABS.map((t) => [t.id, t.label]));

const DESCRIPTIONS = {
  forecast: (where) => `Hourly and 16-day forecast for ${where}, with how closely the forecast models agree.`,
  past: (where) => `Weather history for ${where}: records for today, big events and every day since 1940.`,
  maps: (where) => `Radar, temperature, wind, fire and flood maps around ${where}.`,
  hazards: (where) => `Earthquakes, wildfires, floods, storms and other hazards near ${where}, ordered by what matters there.`,
  earth: (where) => `Air quality, water, oceans and the environment in ${where}.`,
  learn: (where) => `Learn how weather works, with examples from ${where}.`,
  about: () => `About ${APP}: what it keeps, accessibility and feedback.`,
  data: () => `Every free API behind ${APP}: what each is for, its limits and terms, how the data flows, and lessons learned.`,
};

const placeLabel = (place) => [place.name, place.admin1 && place.admin1 !== place.name ? place.admin1 : null].filter(Boolean).join(', ');

/**
 * Title "Now · Denver, Colorado — Weather Witch" (Learn has no place);
 * the description always names the place. `current` is Open-Meteo's
 * `current` block (optional); `tempUnit` is '°F' or '°C'.
 */
export function pageMeta({ place, tab, current, tempUnit }) {
  const where = placeLabel(place);
  const label = LABELS[tab] ?? LABELS.now;
  const title = tab === 'learn' || tab === 'about' || tab === 'data' ? `${label} — ${APP}` : `${label} · ${where} — ${APP}`;

  const sky = current && Number.isFinite(current.temperature_2m)
    ? `${Math.round(current.temperature_2m)}${tempUnit}, ${describeWeather(current.weather_code, current.is_day !== 0).label.toLowerCase()}`
    : null;
  const description =
    DESCRIPTIONS[tab]?.(where) ??
    (sky
      ? `Right now in ${where}: ${sky}. Alerts, today at a glance and rain in the next hours, from ${APP}.`
      : `Current weather for ${where}: alerts, today at a glance and rain in the next hours, from ${APP}.`);
  return { title, description };
}
