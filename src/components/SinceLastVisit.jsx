import { useEffect, useState } from 'react';
import { round } from '../utils/format.js';

const KEY = 'ww:last-visit';
const MIN_GAP = 60 * 60 * 1000; // only compare against visits at least an hour old

const placeKey = (p) => `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

function snapshot(forecast, alerts) {
  const d = forecast?.daily ?? {};
  return {
    time: Date.now(),
    days: (d.time ?? []).slice(0, 3),
    highs: (d.temperature_2m_max ?? []).slice(0, 3),
    rain: (d.precipitation_probability_max ?? []).slice(0, 3),
    alerts: (alerts ?? []).map((a) => a.id ?? a.event),
    alertNames: Object.fromEntries((alerts ?? []).map((a) => [a.id ?? a.event, a.event])),
  };
}

const ago = (ms) => {
  const h = Math.round((Date.now() - ms) / 3.6e6);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
};

/** "Since your last visit": what changed in the forecast and alerts for this place. */
export default function SinceLastVisit({ place, forecast, alerts }) {
  const [before] = useState(() => read()[placeKey(place)] ?? null);

  // Save today's picture a few seconds after the page settles.
  useEffect(() => {
    if (!forecast) return undefined;
    const id = setTimeout(() => {
      const all = read();
      all[placeKey(place)] = snapshot(forecast, alerts);
      try {
        localStorage.setItem(KEY, JSON.stringify(all));
      } catch {
        // storage full or private mode: skip
      }
    }, 4000);
    return () => clearTimeout(id);
  }, [place, forecast, alerts]);

  if (!before || !forecast || Date.now() - before.time < MIN_GAP) return null;
  const now = snapshot(forecast, alerts);
  const changes = [];

  now.days.forEach((day, i) => {
    const j = before.days.indexOf(day);
    if (j < 0) return;
    const name = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${day}T12:00`).toLocaleDateString([], { weekday: 'long' });
    const dh = now.highs[i] - before.highs[j];
    if (Number.isFinite(dh) && Math.abs(dh) >= 3) changes.push(`${name}’s high ${dh > 0 ? 'rose' : 'dropped'} ${round(Math.abs(dh))}° to ${round(now.highs[i])}°.`);
    const dr = now.rain[i] - before.rain[j];
    if (Number.isFinite(dr) && Math.abs(dr) >= 20) changes.push(`${name}’s rain chance ${dr > 0 ? 'jumped' : 'fell'} to ${now.rain[i]}%.`);
  });
  for (const id of now.alerts) if (!before.alerts.includes(id)) changes.push(`New: ${now.alertNames[id]}.`);
  for (const id of before.alerts) if (!now.alerts.includes(id)) changes.push(`Ended: ${before.alertNames?.[id] ?? 'an alert'}.`);

  return (
    <section className="since-visit" aria-label="Since your last visit">
      <h2>Since your last visit</h2>
      <p className="aside">You last checked {place.name ?? 'here'} {ago(before.time)}.</p>
      {changes.length ? (
        <ul>
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      ) : (
        <p>The forecast has held steady.</p>
      )}
    </section>
  );
}
