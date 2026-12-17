import { useMemo, useState } from 'react';
import { getArchive } from '../../api/openMeteo.js';
import { getClimateRecord } from '../../data/providers/records';
import { useAsync } from '../../hooks/useAsync.js';
import { parseRecord } from '../../lib/climate.js';
import { eventRanks, ordinal } from '../../lib/ranks.js';
import { cToUser, kmhToUser, mmToUser, precipDigits } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { longDate, round } from '../../utils/format.js';
import ArchiveView from '../../components/ArchiveView.jsx';
import ReplayMap from '../../maps/ReplayMap.jsx';

const formatMoney = (n) =>
  n >= 1e9 ? `${round(n / 1e9, 1)} billion` : n >= 1e6 ? `${round(n / 1e6, 1)} million` : `${Math.round(n).toLocaleString()}`;

export function rankSentence(fact, units) {
  const u = UNIT_SYSTEMS[units];
  const since = `since ${fact.firstYear}`;
  switch (fact.kind) {
    case 'hottest':
      return `${longDate(fact.date)}: ${round(cToUser(fact.value, units))}° was ${fact.rank === 1 ? 'the' : `the ${ordinal(fact.rank)}`} hottest ${fact.scope} here ${since}.`;
    case 'coldest':
      return `${longDate(fact.date)}: ${round(cToUser(fact.value, units))}° was ${fact.rank === 1 ? 'the' : `the ${ordinal(fact.rank)}`} coldest ${fact.scope} here ${since}.`;
    case 'wettest':
      return `${longDate(fact.date)}: ${round(mmToUser(fact.value, units), precipDigits(units))} ${u.precip} was ${
        fact.rank === 1 ? 'the' : `the ${ordinal(fact.rank)}`
      } wettest day here ${since}.`;
    case 'wettest-span':
      return `${round(mmToUser(fact.value, units), precipDigits(units))} ${u.precip} in total: ${
        fact.rank === 1 ? 'the' : `the ${ordinal(fact.rank)}`
      } wettest ${fact.scope} here ${since}.`;
    case 'windiest':
      return `${longDate(fact.date)}: gusts to ${round(kmhToUser(fact.value, units))} ${u.wind}, ${
        fact.rank === 1 ? 'the' : `the ${ordinal(fact.rank)}`
      } windiest day here ${since}.`;
    default:
      return '';
  }
}

/** One event: what happened, how it ranks, daily chart and hourly replay. */
export default function EventDetail({ event, units, colors, theme }) {
  const [replay, setReplay] = useState(false);
  const archive = useAsync(() => getArchive(event.place, event.start, event.end, units), [event.id, units]);
  const record = useAsync(
    () => getClimateRecord(event.place).then(parseRecord),
    [event.place.latitude, event.place.longitude]
  );
  const ranks = useMemo(() => eventRanks(record.data, event.start, event.end), [record.data, event.start, event.end]);

  return (
    <article className="event">
      <h2>{event.title}</h2>
      <p className="event-meta">
        {event.kind}. {event.place.name}, {longDate(event.start)}
        {event.end !== event.start && ` to ${longDate(event.end)}`}.
      </p>
      {event.summary && <p className="event-summary">{event.summary}</p>}
      {(event.deaths > 0 || event.damageUsd > 0) && (
        <p className="aside">
          {event.deaths > 0 && `${event.deaths} ${event.deaths === 1 ? 'death' : 'deaths'}. `}
          {event.damageUsd > 0 && `About $${formatMoney(event.damageUsd)} in reported damage. `}
          Source: NOAA Storm Events Database.
        </p>
      )}

      {record.loading && <p className="status">Ranking this event against every day since 1940…</p>}
      {ranks.length > 0 && (
        <ul className="rank-list">
          {ranks.map((f) => (
            <li key={f.kind} className={f.rank <= 3 ? 'rank-top' : undefined}>
              {rankSentence(f, units)}
            </li>
          ))}
        </ul>
      )}

      <ArchiveView archive={archive} units={units} colors={colors} />

      <button type="button" className="play" onClick={() => setReplay((r) => !r)} aria-expanded={replay}>
        {replay ? 'Hide the replay' : 'Replay on the map'}
      </button>
      {replay && <ReplayMap event={event} units={units} theme={theme} colors={colors} />}
    </article>
  );
}
