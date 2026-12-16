import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { KINDS, impactText, money } from '../../lib/disasters.js';
import { HISTORY_RADIUS_KM } from '../../api/disasters.js';
import { longDate } from '../../utils/format.js';

const dist = (km, imperial) => (imperial ? `${Math.round(km * 0.621)} miles` : `${Math.round(km)} km`);

/**
 * Everything that has hit near this place, at a glance: a card per kind of
 * disaster, a decade-by-decade chart, and the worst events on record.
 */
export default function DisasterOverview({ place, units, summary, quakes, tracks, onMode, colors, loading }) {
  const imperial = units === 'imperial';
  const tick = { fill: colors.mist, fontSize: 12 };
  const kinds = summary ? Object.entries(summary.byKind).filter(([k]) => k !== 'other').sort((a, b) => b[1].count - a[1].count) : [];
  const strongestQuake = quakes?.[0];
  const storms = tracks?.storms ?? [];
  const strongestStorm = storms.reduce((a, s) => (!a || s.category > a.category ? s : a), null);
  const MODE_FOR = { tornado: 'tornado', flood: 'flood', heat: 'heatcold', winter: 'heatcold', storm: 'severe', hurricane: 'storms', fire: 'fires', drought: 'drought' };

  return (
    <div className="disaster-overview">
      <p className="history-lead">
        {summary
          ? `${summary.total.toLocaleString()} storm events recorded within ${dist(HISTORY_RADIUS_KM, imperial)} of ${place.name} since ${summary.since}.`
          : `What has struck near ${place.name}, from the records available here.`}
      </p>
      {loading && <p className="status">Opening the record books…</p>}

      <ul className="hazard-tiles disaster-cards">
        {kinds.map(([kind, k]) => (
          <li key={kind}>
            <button type="button" className="hazard-tile" style={{ borderLeftColor: KINDS[kind].color }} onClick={() => onMode(MODE_FOR[kind] ?? 'overview')}>
              <span className="hazard-title">{KINDS[kind].label}</span>
              <strong className="hazard-value">{k.count.toLocaleString()}</strong>
              <span className="hazard-sub">
                {[k.deaths ? `${k.deaths} deaths` : null, k.damage ? money(k.damage) : null].filter(Boolean).join(', ') || 'No deaths or damage reported'}
              </span>
            </button>
          </li>
        ))}
        {strongestQuake && (
          <li>
            <button type="button" className="hazard-tile" style={{ borderLeftColor: '#e0302b' }} onClick={() => onMode('quakes')}>
              <span className="hazard-title">Earthquakes, M5+ since 1900</span>
              <strong className="hazard-value">{quakes.length}</strong>
              <span className="hazard-sub">
                Strongest M{strongestQuake.mag.toFixed(1)} in {new Date(strongestQuake.time).getUTCFullYear()}
              </span>
            </button>
          </li>
        )}
        {strongestStorm && (
          <li>
            <button type="button" className="hazard-tile" style={{ borderLeftColor: KINDS.hurricane.color }} onClick={() => onMode('storms')}>
              <span className="hazard-title">Tropical storm tracks nearby</span>
              <strong className="hazard-value">{storms.length}</strong>
              <span className="hazard-sub">
                Strongest: {strongestStorm.name} ({strongestStorm.season}), {strongestStorm.categoryLabel}
              </span>
            </button>
          </li>
        )}
      </ul>

      {summary?.byDecade?.length > 1 && (
        <>
          <h3>Decade by decade</h3>
          <div className="chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={summary.byDecade} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={colors.line} vertical={false} />
                <XAxis dataKey="decade" tick={tick} stroke={colors.line} />
                <YAxis tick={tick} stroke={colors.line} allowDecimals={false} />
                <Tooltip contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }} />
                {kinds.map(([kind]) => (
                  <Bar key={kind} dataKey={kind} name={KINDS[kind].label} stackId="a" fill={KINDS[kind].color} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="aside">
            Recorded storm events per decade. Earlier decades have fewer reports partly because fewer kinds of events were tracked then, not
            only because less happened.
          </p>
        </>
      )}

      {summary?.ranked?.length > 0 && (
        <>
          <h3>The worst on record here</h3>
          <ol className="event-list disaster-ranked">
            {summary.ranked.slice(0, 10).map((e) => (
              <li key={e.id}>
                <span className="event-mag" style={{ '--dot': KINDS[e.kind].color }} aria-hidden="true">
                  ●
                </span>
                <span className="event-name">
                  {e.title} <span className="aside">({longDate(String(e.start).slice(0, 10))})</span>
                </span>
                <span className="aside">
                  {KINDS[e.kind].label}. {impactText(e) || 'No deaths or damage reported'}. {dist(e.distanceKm, imperial)} away.
                </span>
              </li>
            ))}
          </ol>
          <p className="aside">Ranked by deaths, then injuries, then damage, from the NOAA Storm Events Database. Damage is in dollars of the year it happened.</p>
        </>
      )}
    </div>
  );
}
