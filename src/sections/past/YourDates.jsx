import { useState } from 'react';
import { getArchive } from '../../api/openMeteo.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { percentileRank, seasonalWindow } from '../../lib/climate.js';
import { monthDayLabel } from '../../lib/reading.js';
import { precipDigits } from '../../lib/units.js';
import { ARCHIVE_LAG_DAYS, UNIT_SYSTEMS } from '../../config.js';
import { addDays, isoDate, longDate, round } from '../../utils/format.js';
import { describeWeather } from '../../utils/weatherCodes.js';

function DateRow({ entry, place, units, record, onRemove }) {
  const u = UNIT_SYSTEMS[units];
  const day = useAsync(() => getArchive(place, entry.date, entry.date, units), [entry.date, place.latitude, place.longitude, units]);
  const d = day.data?.daily;
  const high = d?.temperature_2m_max?.[0];
  const rank = record && typeof high === 'number' ? percentileRank(seasonalWindow(record, 'tmax', entry.date.slice(5, 10)), high) : null;

  return (
    <li className="your-date">
      <div>
        <strong>{entry.label}</strong>
        <span className="aside"> {longDate(entry.date)}</span>
      </div>
      {day.loading && <span className="status">Looking it up…</span>}
      {day.error && <span className="aside">That date is unavailable.</span>}
      {d && (
        <p>
          {describeWeather(d.weather_code[0]).label}, high {round(high)}
          {u.temp}, low {round(d.temperature_2m_min[0])}
          {u.temp}
          {d.precipitation_sum[0] > 0 ? `, ${round(d.precipitation_sum[0], precipDigits(units))} ${u.precip} of rain` : ', dry'}
          {d.wind_gusts_10m_max[0] ? `, gusts to ${round(d.wind_gusts_10m_max[0])} ${u.wind}` : ''}.
          {rank !== null &&
            ` ${rank >= 50 ? 'Warmer' : 'Cooler'} than ${round(rank >= 50 ? rank : 100 - rank)}% of days around ${monthDayLabel(
              entry.date.slice(5, 10)
            )} here.`}
        </p>
      )}
      <button type="button" className="link-button" onClick={onRemove}>
        Remove
      </button>
    </li>
  );
}

export default function YourDates({ place, units, weather }) {
  const [dates, setDates] = usePersistentState('your-dates', []);
  const [label, setLabel] = useState('');
  const [date, setDate] = useState('');
  const latest = isoDate(addDays(new Date(), -ARCHIVE_LAG_DAYS));

  const add = (e) => {
    e.preventDefault();
    if (!date || date < '1940-01-01' || date > latest) return;
    setDates((list) => [...list, { id: `${date}-${Date.now()}`, label: label.trim() || 'My date', date }].slice(-30));
    setLabel('');
    setDate('');
  };

  return (
    <div className="your-dates">
      <h2>Weather on your days</h2>
      <p className="aside">
        Birthdays, weddings, big games: see what the weather was in {place.name}. Saved on this device.
      </p>
      <form className="date-row" onSubmit={add}>
        <label>
          What happened
          <input type="text" value={label} maxLength={60} placeholder="Our wedding" onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label>
          Date
          <input type="date" min="1940-01-01" max={latest} value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <button type="submit" className="play">
          Add date
        </button>
      </form>
      {dates.length === 0 ? (
        <p className="aside">Add a date to see its weather.</p>
      ) : (
        <ul className="your-date-list">
          {dates.map((entry) => (
            <DateRow
              key={entry.id}
              entry={entry}
              place={place}
              units={units}
              record={weather.climateInUnits}
              onRemove={() => setDates((list) => list.filter((x) => x.id !== entry.id))}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
