// Plain-language summary of the next three hours of rain in 15-minute steps.
import { formatClock } from '../utils/format.js';

/** Start of the current 15-minute slot, as the local naive ISO string Open-Meteo uses. */
export function currentSlot(now, offsetMs) {
  const local = new Date(now.getTime() + offsetMs);
  local.setUTCMinutes(Math.floor(local.getUTCMinutes() / 15) * 15, 0, 0);
  return local.toISOString().slice(0, 16);
}

export function summarizeNowcast(data, units, now = new Date()) {
  const m = data?.minutely_15;
  if (!m?.time?.length) return null;
  const threshold = units === 'imperial' ? 0.004 : 0.1;
  const slots = m.time.map((time, i) => ({ time, value: m.precipitation[i] ?? 0 }));
  const offset = (data.utc_offset_seconds ?? 0) * 1000;
  const upcoming = slots.filter((s) => s.time >= currentSlot(now, offset));
  const wet = (s) => s.value >= threshold;
  const minutesUntil = (iso) => {
    const t = Date.parse(`${iso}:00Z`) - offset;
    return Math.max(0, Math.round((t - now.getTime()) / 60000));
  };

  if (!upcoming.length) return { status: 'unknown', message: 'Short-range rain data is unavailable.', slots };
  if (wet(upcoming[0])) {
    const stop = upcoming.findIndex((s) => !wet(s));
    return {
      status: 'raining',
      slots: upcoming,
      message:
        stop === -1
          ? 'Rain now, continuing for at least the next few hours.'
          : `Rain now, easing around ${formatClock(upcoming[stop].time)}.`,
    };
  }
  const start = upcoming.findIndex(wet);
  if (start === -1) return { status: 'dry', slots: upcoming, message: 'No rain expected in the next 3 hours.' };
  const after = upcoming.slice(start).findIndex((s) => !wet(s));
  const duration = after === -1 ? null : after * 15;
  const mins = minutesUntil(upcoming[start].time);
  return {
    status: 'starting',
    slots: upcoming,
    message: `Rain likely starting around ${formatClock(upcoming[start].time)} (in about ${mins} minutes)${
      duration ? `, lasting about ${duration} minutes` : ''
    }.`,
  };
}
