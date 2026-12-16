import { useEffect } from 'react';
import { currentHourIndex, whenLabel } from '../lib/time.js';

const SEEN_KEY = 'ww:notified';
const RAIN_COOLDOWN = 6 * 60 * 60 * 1000;

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY)) ?? { alerts: [], rain: {} };
  } catch {
    return { alerts: [], rain: {} };
  }
}

function writeSeen(seen) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ alerts: seen.alerts.slice(-100), rain: seen.rain }));
  } catch {
    // ignore
  }
}

export async function notify(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options = { body, tag, icon: '/icon-192.png' };
  const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (registration) registration.showNotification(title, options);
  else new Notification(title, options);
}

/**
 * While Weather Witch is open, sends a notification for each new NWS alert
 * and when rain becomes likely within two hours. (Background push while the
 * app is closed needs Web Push from the Worker; see the README.)
 */
export function useWeatherWatch({ enabled, place, forecast, alerts }) {
  useEffect(() => {
    if (!enabled) return;
    const seen = readSeen();

    for (const alert of alerts ?? []) {
      if (seen.alerts.includes(alert.id)) continue;
      seen.alerts.push(alert.id);
      notify(`${alert.event}: ${place.name}`, alert.headline ?? '', alert.id);
    }

    if (forecast) {
      const h = forecast.hourly;
      const start = currentHourIndex(forecast);
      const soon = [start, start + 1, start + 2].find((i) => (h.precipitation_probability[i] ?? 0) >= 60);
      const key = `${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}`;
      if (soon !== undefined && Date.now() - (seen.rain[key] ?? 0) > RAIN_COOLDOWN) {
        seen.rain[key] = Date.now();
        notify(
          `Rain soon in ${place.name}`,
          `${h.precipitation_probability[soon]}% chance of rain by ${whenLabel(h.time[soon])}.`,
          `rain-${key}`
        );
      }
    }
    writeSeen(seen);
  }, [enabled, place, forecast, alerts]);
}
