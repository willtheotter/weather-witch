// The next hours of the forecast, shaped for the hourly strip on Present.
import { currentHourIndex } from './time.js';

/**
 * Returns up to `count` hours starting with the current one:
 * { time, temp, feels, pop, code, isDay, sun } where `sun` is
 * { kind: 'sunrise' | 'sunset', time } when the sun rises or sets in that hour.
 */
export function nextHours(forecast, count = 24) {
  const h = forecast?.hourly;
  if (!h?.time?.length || !forecast.current?.time) return [];
  const start = currentHourIndex(forecast);
  const d = forecast.daily ?? {};
  const sunEvents = [
    ...(d.sunrise ?? []).map((time) => ({ kind: 'sunrise', time })),
    ...(d.sunset ?? []).map((time) => ({ kind: 'sunset', time })),
  ].filter((e) => e.time);

  // Daylight by date: [sunrise, sunset) for each day in the daily arrays.
  const daylight = new Map((d.time ?? []).map((day, i) => [day, [d.sunrise?.[i], d.sunset?.[i]]]));
  const isDayAt = (time) => {
    const [rise, set] = daylight.get(time.slice(0, 10)) ?? [];
    if (!rise || !set) return true;
    // Compare the hour's middle, so a sunset at 4:45 makes 4 PM a day hour.
    const mid = `${time.slice(0, 13)}:30`;
    return mid >= rise && mid < set;
  };

  const out = [];
  for (let i = start; i < Math.min(start + count, h.time.length); i++) {
    const time = h.time[i];
    const hour = time.slice(0, 13);
    out.push({
      time,
      temp: h.temperature_2m?.[i] ?? null,
      feels: h.apparent_temperature?.[i] ?? null,
      pop: h.precipitation_probability?.[i] ?? null,
      code: h.weather_code?.[i] ?? null,
      isDay: isDayAt(time),
      sun: sunEvents.find((e) => e.time.slice(0, 13) === hour) ?? null,
    });
  }
  return out;
}

/**
 * Points for a temperature line through `hours`, in a box `width` × `height`.
 * The vertical scale covers at least `minSpan` degrees, so a 2° wobble stays
 * a gentle wave instead of filling the box.
 */
export function tempLine(hours, width, height, pad = 4, minSpan = 10) {
  const temps = hours.map((x) => x.temp).filter((t) => Number.isFinite(t));
  if (temps.length < 2) return '';
  const mid = (Math.min(...temps) + Math.max(...temps)) / 2;
  const span = Math.max(Math.max(...temps) - Math.min(...temps), minSpan);
  const lo = mid - span / 2;
  const step = width / hours.length;
  return hours
    .map((x, i) => (Number.isFinite(x.temp) ? `${(i + 0.5) * step},${pad + (1 - (x.temp - lo) / span) * (height - pad * 2)}` : null))
    .filter(Boolean)
    .join(' ');
}
