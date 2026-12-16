import { useMemo, useState } from 'react';
import { findExtremes } from '../../lib/extremes.js';
import { cToUser, kmhToUser, mmToUser, precipDigits } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { addDays, isoDate, longDate, round } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';
import EventDetail from './EventDetail.jsx';

const around = (date, before, after) => [
  isoDate(addDays(new Date(`${date}T12:00:00`), -before)),
  isoDate(addDays(new Date(`${date}T12:00:00`), after)),
];

/** Every list item becomes an event that EventDetail can show and replay. */
export function buildLists(ex, place, units) {
  const u = UNIT_SYSTEMS[units];
  const t = (c) => `${round(cToUser(c, units))}°`;
  const p = (mm) => `${round(mmToUser(mm, units), precipDigits(units))} ${u.precip}`;
  const dayEvent = (kind, label, item, valueText) => {
    const [start, end] = around(item.date, 2, 2);
    return {
      id: `${kind}-${item.date}`,
      title: `${label} #${item.rank}: ${valueText}`,
      kind: label,
      start,
      end,
      place,
      summary: `${longDate(item.date)} reached ${valueText}, number ${item.rank} on the list since ${ex.firstYear}.`,
      line: `${longDate(item.date)}`,
      value: valueText,
    };
  };
  const spanEvent = (kind, label, item, valueText, summary) => ({
    id: `${kind}-${item.start}`,
    title: `${label} #${item.rank}: ${valueText}`,
    kind: label,
    start: item.start,
    end: item.end,
    place,
    summary,
    line: item.start === item.end ? longDate(item.start) : `${longDate(item.start)} to ${longDate(item.end)}`,
    value: valueText,
  });

  return [
    { id: 'hot', title: 'Hottest days', items: ex.hottestDays.map((d) => dayEvent('hot', 'Hottest day', d, t(d.value))) },
    { id: 'cold', title: 'Coldest nights', items: ex.coldestNights.map((d) => dayEvent('cold', 'Coldest night', d, t(d.value))) },
    { id: 'wet', title: 'Wettest days', items: ex.wettestDays.map((d) => dayEvent('wet', 'Wettest day', d, p(d.value))) },
    {
      id: 'storms',
      title: 'Wettest storms',
      items: ex.wettestStorms.map((s) =>
        spanEvent('storm', 'Wettest storm', s, p(s.total), `${p(s.total)} fell over ${s.length} ${s.length === 1 ? 'day' : 'days'}.`)
      ),
    },
    {
      id: 'wind',
      title: 'Windiest days',
      items: ex.windiestDays.map((d) => dayEvent('wind', 'Windiest day', d, `${round(kmhToUser(d.value, units))} ${u.wind} gusts`)),
    },
    {
      id: 'heat',
      title: `Longest heat waves (${t(ex.heatWaves.threshold)}+)`,
      items: ex.heatWaves.list.map((s) =>
        spanEvent(
          'heat',
          'Heat wave',
          s,
          `${s.length} days`,
          `${s.length} days in a row at or above ${t(ex.heatWaves.threshold)}, the hottest 2.5% of days here.`
        )
      ),
    },
    {
      id: 'dry',
      title: 'Longest dry spells',
      items: ex.drySpells.map((s) =>
        spanEvent('dry', 'Dry spell', s, `${s.length} days`, `${s.length} days in a row without measurable rain.`)
      ),
    },
  ].filter((list) => list.items.length);
}

export default function ExtremesView({ place, units, weather, colors, theme }) {
  const extremes = useMemo(() => findExtremes(weather.climate.data), [weather.climate.data]);
  const lists = useMemo(() => (extremes ? buildLists(extremes, place, units) : []), [extremes, place, units]);
  const [selectedId, setSelectedId] = useState(null);
  const [expanded, setExpanded] = useState({});

  if (weather.climate.error) return <ErrorNote error={weather.climate.error} what="the weather record" />;
  if (!extremes) return <Loading>Searching every day since 1940 for extremes…</Loading>;
  const selected = lists.flatMap((l) => l.items).find((e) => e.id === selectedId);

  return (
    <div className="extremes">
      <h2>Record-setters in {place.name} since {extremes.firstYear}</h2>
      <p className="aside">
        Found automatically in the daily record. Top days are at least a week apart, so one heat wave can’t fill a list.
        Choose any entry to see it day by day and replay it.
      </p>
      <div className="extremes-grid">
        {lists.map((list) => {
          const shown = expanded[list.id] ? list.items : list.items.slice(0, 5);
          return (
            <section key={list.id} className="extreme-list">
              <h3>{list.title}</h3>
              <ol>
                {shown.map((item) => (
                  <li key={item.id}>
                    <button type="button" aria-pressed={item.id === selectedId} onClick={() => setSelectedId(item.id)}>
                      <span className="extreme-value">{item.value}</span>
                      <span className="extreme-date">{item.line}</span>
                    </button>
                  </li>
                ))}
              </ol>
              {list.items.length > 5 && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setExpanded((e) => ({ ...e, [list.id]: !e[list.id] }))}
                >
                  {expanded[list.id] ? 'Show top 5' : `Show all ${list.items.length}`}
                </button>
              )}
            </section>
          );
        })}
      </div>
      {selected && <EventDetail event={selected} units={units} colors={colors} theme={theme} />}
    </div>
  );
}
