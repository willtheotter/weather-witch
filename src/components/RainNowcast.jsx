import { getNowcast } from '../api/openMeteo.js';
import { useAsync } from '../hooks/useAsync.js';
import { summarizeNowcast } from '../lib/nowcast.js';
import { formatClock, round } from '../utils/format.js';
import { UNIT_SYSTEMS } from '../config.js';
import { precipDigits } from '../lib/units.js';

export default function RainNowcast({ place, units, refresh }) {
  const nowcast = useAsync(() => getNowcast(place, units).then((d) => summarizeNowcast(d, units)), [
    place.latitude,
    place.longitude,
    units,
    refresh,
  ]);
  const summary = nowcast.data;
  if (!summary || summary.status === 'unknown') return null;
  const max = Math.max(...summary.slots.map((s) => s.value), units === 'imperial' ? 0.02 : 0.5);
  const u = UNIT_SYSTEMS[units];

  return (
    <section className={`nowcast nowcast-${summary.status}`} aria-label="Rain in the next 3 hours">
      <p className="nowcast-message">{summary.message}</p>
      {summary.status !== 'dry' && (
        <div className="nowcast-bars" aria-hidden="true">
          {summary.slots.map((s) => (
            <span key={s.time} title={`${formatClock(s.time)}: ${round(s.value, precipDigits(units))} ${u.precip}`}>
              <span style={{ height: `${(s.value / max) * 100}%` }} />
            </span>
          ))}
        </div>
      )}
      {summary.status !== 'dry' && (
        <p className="nowcast-axis aside" aria-hidden="true">
          <span>{formatClock(summary.slots[0].time)}</span>
          <span>{formatClock(summary.slots[summary.slots.length - 1].time)}</span>
        </p>
      )}
    </section>
  );
}
