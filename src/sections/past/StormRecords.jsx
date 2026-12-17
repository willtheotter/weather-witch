import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import MiniMap, { Dots } from '../../maps/gl/MiniMap.jsx';
import { KINDS, impactText, money, summarizeEpisodes, withKinds } from '../../lib/disasters.js';
import { HISTORY_RADIUS_KM } from '../../api/disasters.js';
import { longDate } from '../../utils/format.js';

const STORM_CREDIT = 'Storm events: <a href="https://www.ncei.noaa.gov/stormevents/" target="_blank" rel="noopener">NOAA NCEI</a>';

const dist = (km, imperial) => (imperial ? `${Math.round(km * 0.621)} miles` : `${Math.round(km)} km`);

/** One kind of disaster from the NOAA records: map, decades and the list. */
export default function StormRecords({ place, units, theme, colors, episodes, kinds, title, loading, error }) {
  const imperial = units === 'imperial';
  const [showAll, setShowAll] = useState(false);
  const list = useMemo(() => withKinds(episodes).filter((e) => kinds.includes(e.kind)), [episodes, kinds]);
  const summary = useMemo(() => summarizeEpisodes(list), [list]);
  const tick = { fill: colors.mist, fontSize: 12 };

  if (loading) return <p className="status">Searching the storm records…</p>;
  if (error) return <p className="aside">The storm records are unavailable right now.</p>;
  if (!summary) {
    return (
      <p className="history-lead">
        No {title.toLowerCase()} on record within {dist(HISTORY_RADIUS_KM, imperial)} of {place.name}.
      </p>
    );
  }

  const totals = kinds.reduce(
    (acc, k) => {
      const s = summary.byKind[k];
      return s ? { count: acc.count + s.count, deaths: acc.deaths + s.deaths, injuries: acc.injuries + s.injuries, damage: acc.damage + s.damage } : acc;
    },
    { count: 0, deaths: 0, injuries: 0, damage: 0 }
  );
  const ranked = summary.ranked;
  const shown = showAll ? ranked : ranked.slice(0, 12);
  const dots = ranked.filter((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon)).map((e) => ({ ...e, latitude: e.lat, longitude: e.lon }));
  const dotStyle = (e) => ({
    color: KINDS[e.kind].color,
    r: 4 + (((e.deaths ?? 0) * 10 + Math.log10((e.damage ?? 0) + 1)) / maxImpact) * 10,
    tip: `${e.title}, ${longDate(String(e.start).slice(0, 10))}${impactText(e) ? `: ${impactText(e)}` : ''}`,
  });
  const maxImpact = Math.max(1, ...ranked.map((e) => (e.deaths ?? 0) * 10 + Math.log10((e.damage ?? 0) + 1)));

  return (
    <div className="storm-records">
      <p className="history-lead">
        {totals.count.toLocaleString()} {title.toLowerCase()} recorded within {dist(HISTORY_RADIUS_KM, imperial)} since {summary.since}
        {totals.deaths ? `, with ${totals.deaths} ${totals.deaths === 1 ? 'death' : 'deaths'}` : ''}
        {totals.damage ? ` and ${money(totals.damage)} in damage` : ''}.
      </p>

      <MiniMap key={kinds.join()} place={place} zoom={6} theme={theme} units={units} label={`${title} near ${place.name}`}>
        <Dots id="storms" items={dots} style={dotStyle} credit={STORM_CREDIT} />
      </MiniMap>

      {summary.byDecade.length > 1 && (
        <div className="chart">
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={summary.byDecade} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={colors.line} vertical={false} />
              <XAxis dataKey="decade" tick={tick} stroke={colors.line} />
              <YAxis tick={tick} stroke={colors.line} allowDecimals={false} />
              <Tooltip contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }} />
              {kinds.map((k) => (
                <Bar key={k} dataKey={k} name={KINDS[k].label} stackId="a" fill={KINDS[k].color} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <ol className="event-list disaster-ranked">
        {shown.map((e) => (
          <li key={e.id}>
            <span className="event-mag" style={{ '--dot': KINDS[e.kind].color }} aria-hidden="true">
              ●
            </span>
            <span className="event-name">
              {e.title} <span className="aside">({longDate(String(e.start).slice(0, 10))})</span>
            </span>
            <span className="aside">
              {impactText(e) || 'No deaths or damage reported'}. {dist(e.distanceKm, imperial)} away
              {e.location ? `, near ${e.location}` : ''}.
            </span>
          </li>
        ))}
      </ol>
      {ranked.length > 12 && (
        <button type="button" className="link-button" onClick={() => setShowAll((s) => !s)}>
          {showAll ? 'Show the top 12' : `Show all ${ranked.length.toLocaleString()}`}
        </button>
      )}
      <p className="aside">From the NOAA Storm Events Database, worst first. One entry is one storm system, which can include several reports.</p>
    </div>
  );
}
