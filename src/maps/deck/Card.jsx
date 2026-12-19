// The frame every Data Deck card shares: title, the value now, a one-line
// witch's note in plain words, a few more numbers, the chart (with its
// "Table" view), and where the numbers come from and when they arrived.
// Heights are reserved while loading, so the deck never jumps.
import { createContext, useContext, useId, useSyncExternalStore } from 'react';
import { getStatus, subscribeStatus } from '../../data/providers/core/status';
import { friendlyError } from '../../api/errors.js';
import Chart from '../../components/charts/Chart.jsx';
import { CARD_SOURCES } from './deckCards.js';

/** The card being drawn, so a chart can find its source without passing it down. */
export const CardId = createContext(null);

export const CHART_HEIGHT = 190;

export const dayHour = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric' });
export const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const tickHour = (ms) => {
  const d = new Date(ms);
  const h = d.getHours();
  return h === 0 ? d.toLocaleDateString([], { weekday: 'short' }) : `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
};
export const longDay = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
export const year = (ms) => String(new Date(ms).getFullYear());
export const short = (s, n = 26) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s);
export const inView = (item, b) => !b || (item.latitude >= b.south && item.latitude <= b.north && item.longitude >= b.west && item.longitude <= b.east);

// "Now", to the minute, so a chart's shape (and its canvas) stays put between renders.
export const nowMinute = () => Math.floor(Date.now() / 60000) * 60000;

/** The row nearest a time. */
export const nearestIndex = (rows, t) => {
  if (!t || !rows.length) return null;
  let best = 0;
  for (let i = 1; i < rows.length; i++) if (Math.abs(rows[i].t - t) < Math.abs(rows[best].t - t)) best = i;
  return best;
};

/** The row for this hour (nearest to now). */
export const nowRow = (rows) => rows[nearestIndex(rows, Date.now())] ?? null;

export const peak = (rows, key, pick = Math.max) => {
  const values = rows.map((r) => r[key]).filter(Number.isFinite);
  if (!values.length) return null;
  const v = pick(...values);
  return rows.find((r) => r[key] === v);
};

/** When any of these providers last answered (ms), kept current as they do. */
function useUpdated(providers = []) {
  return useSyncExternalStore(subscribeStatus, () => Math.max(0, ...providers.map((p) => getStatus(p).lastSuccess ?? 0)));
}

/**
 * An hourly chart: time on x with day names at midnight, a dotted "now", the
 * map's hour marked in the accent color; hovering moves the map to that hour.
 */
export function TimeChart({ title, rows, colors, mapTime, onHoverTime, tick = tickHour, format = dayHour, refs = {}, height = CHART_HEIGHT, ...rest }) {
  const now = nowMinute();
  const inRange = rows.length && now >= rows[0].t && now <= rows.at(-1).t;
  return (
    <Chart
      title={title}
      rows={rows}
      height={height}
      colors={colors}
      x={{ type: 'time', key: 't', label: 'Time', tick, format: (r) => format(r.t), minGap: 40 }}
      refs={{ ...refs, vLines: [...(refs.vLines ?? []), ...(inRange ? [{ x: now, color: colors.mist, dash: [2, 3], label: 'Now' }] : [])] }}
      highlight={nearestIndex(rows, mapTime)}
      highlightColor={colors.ember}
      onHover={onHoverTime ? (i) => onHoverTime(i === null ? null : (rows[i]?.t ?? null)) : undefined}
      {...rest}
    />
  );
}

/**
 *   title    short card title ("Temperature")
 *   cards    numbers: [{ label, value, sub }]; the first is the headline (usually "Now")
 *   summary  the witch's note: one plain sentence about what's coming
 *   note     a small footnote about the data
 *   state    { loading, error } of the request behind the chart
 *   source   overrides the card's usual source name
 */
export function Frame({ title, summary, note, state, cards, source, children }) {
  const id = useContext(CardId);
  const headingId = useId();
  const src = CARD_SOURCES[id] ?? { name: source, providers: [] };
  const updated = useUpdated(src.providers);
  const [lead, ...rest] = cards ?? [];
  const waiting = state?.loading && !children;
  return (
    <article className="deck-card" aria-labelledby={headingId}>
      <header className="deck-head">
        <h3 id={headingId}>{title}</h3>
        {lead && (
          <p className="deck-value">
            <strong>{lead.value}</strong>
            <span>
              {lead.label}
              {lead.sub ? `, ${lead.sub}` : ''}
            </span>
          </p>
        )}
      </header>
      {summary && <p className="deck-note">{summary}</p>}
      {rest.length > 0 && (
        <dl className="deck-stats">
          {rest.map((c) => (
            <div key={c.label}>
              <dt>{c.label}</dt>
              <dd>
                {c.value}
                {c.sub && <span>{c.sub}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="deck-body">
        {waiting && <div className="deck-skeleton" style={{ height: CHART_HEIGHT }} role="status" aria-label={`Loading ${title.toLowerCase()}`} />}
        {state?.error && !state.loading && (
          <p className="deck-empty" style={{ minHeight: CHART_HEIGHT }}>
            This chart isn’t available right now: {friendlyError(state.error)}.
          </p>
        )}
        {!waiting && children}
      </div>
      {note && <p className="deck-foot aside">{note}</p>}
      <p className="deck-source">
        {source ?? src.name}
        {updated > 0 && ` · updated ${clock(updated)}`}
      </p>
    </article>
  );
}

/** A card body with nothing to chart, at the chart's height. */
export const Empty = ({ children }) => (
  <p className="deck-empty" style={{ minHeight: CHART_HEIGHT }}>
    {children}
  </p>
);
