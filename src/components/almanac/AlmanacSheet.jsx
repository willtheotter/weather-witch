import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildAlmanac } from '../../lib/almanac.js';
import { direction } from '../../lib/sky.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { round } from '../../utils/format.js';
import './almanac.css';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const time = (date, tz) =>
  date ? date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz || undefined }).replace(' AM', 'a').replace(' PM', 'p') : '–';
const longTime = (date, tz) =>
  date ? date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz || undefined }) : '–';
/**
 * The moon drawn in ink at its exact phase (angle 0 = new, 180 = full),
 * lit on the right while waxing and on the left while waning (as seen from
 * the Northern Hemisphere; `south` mirrors it for the Southern Hemisphere).
 */
export function MoonDot({ angle, size = 14, label, south = false }) {
  const r = 6;
  const k = Math.cos((angle * Math.PI) / 180); // 1 at new moon, −1 at full
  const waxing = angle < 180;
  const rx = Math.abs(k) * r;
  const limb = waxing ? 1 : 0;
  const terminator = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  const lit = `M 7 1 A ${r} ${r} 0 0 ${limb} 7 13 A ${rx.toFixed(2)} ${r} 0 0 ${terminator} 7 1 Z`;
  return (
    <svg
      className="moon-dot"
      width={size}
      height={size}
      viewBox="0 0 14 14"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
      style={south ? { transform: 'scaleX(-1)' } : undefined}
    >
      <circle cx="7" cy="7" r={r} className="moon-dark" />
      <path d={lit} className="moon-lit" />
      <circle cx="7" cy="7" r={r} className="moon-rim" />
    </svg>
  );
}

// 1st, 2nd, 3rd, 4th … 21st, 22nd, 23rd.
const ordinal = (n) => {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${suffix[(v - 20) % 10] || suffix[v] || suffix[0]}`;
};

const hm = (min) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;

/** The almanac itself: used on screen and, in a copy outside the app, for printing. */
function AlmanacBody({ al, place, units, tz }) {
  const u = UNIT_SYSTEMS[units];
  const imperial = units === 'imperial';
  const n = al.normals;
  const firstNormal = al.days[0].normal;
  const lastNormal = al.days[al.days.length - 1].normal;
  const cells = [...Array(al.firstWeekday).fill(null), ...al.days];
  while (cells.length % 7) cells.push(null);
  const rain = (v) => `${round(v, imperial ? 2 : 0)} ${u.precip}`;

  return (
    <article className="almanac-page" aria-label={`Almanac for ${place.name}, ${MONTHS[al.month]} ${al.year}`}>
      <header className="almanac-head">
        <p className="almanac-mark">
          <span aria-hidden="true">☾</span> The Weather Witch’s Almanac
        </p>
        <h2 className="almanac-title">
          {MONTHS[al.month]} {al.year}
        </h2>
        <p className="almanac-place">{[place.name, place.admin1, place.country].filter(Boolean).join(', ')}</p>
        <blockquote className="almanac-epigraph">
          {al.lore}
          <span className="almanac-small"> Traditional saying; folklore, not forecast.</span>
        </blockquote>
      </header>

      <div className="almanac-columns">
        <section>
          <h3>The month in brief</h3>
          <ul className="almanac-facts">
            {firstNormal && lastNormal && (
              <li>
                Typical highs {round(firstNormal.high)}° to {round(lastNormal.high)}°, lows {round(firstNormal.low)}° to {round(lastNormal.low)}°.
              </li>
            )}
            {n?.rain !== null && n?.rain !== undefined && (
              <li>
                About {rain(n.rain)} of rain on {round(n.wetDays)} {round(n.wetDays) === 1 ? 'day' : 'days'} in a typical {MONTHS[al.month]}.
              </li>
            )}
            {n?.recordHigh && (
              <li>
                Record high {round(n.recordHigh.value)}° ({n.recordHigh.year}); record low {round(n.recordLow.value)}° ({n.recordLow.year}).
              </li>
            )}
            {al.daylight && (
              <li>
                Daylight {al.daylight.change >= 0 ? 'grows' : 'shrinks'} from {hm(al.daylight.first)} to {hm(al.daylight.last)} ({al.daylight.change >= 0 ? '+' : '−'}
                {Math.round(Math.abs(al.daylight.change))} minutes).
              </li>
            )}
          </ul>
        </section>

        <section>
          <h3>The moon</h3>
          <ul className="almanac-facts">
            {al.phases.map((p) => (
              <li key={p.date.toISOString()}>
                <MoonDot angle={p.quarter * 90} south={place.latitude < 0} /> {p.name}: {longTime(p.date, tz)}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3>In the sky</h3>
          <ul className="almanac-facts">
            {al.eclipses.map((e) => (
              <li key={e.date.toISOString()}>
                <span aria-hidden="true">{e.kind === 'lunar-eclipse' ? '◐' : '◑'}</span> {e.title}, {longTime(e.date, tz)}.
              </li>
            ))}
            {al.showers.map((s) => (
              <li key={s.id}>
                <span aria-hidden="true">☄</span> {s.name}
                {s.peakDay ? `, peak around the ${ordinal(s.peakDay)}${s.moonLit !== null ? ` (moon ${Math.round(s.moonLit * 100)}% lit)` : ''}` : ', active'}.
              </li>
            ))}
            {al.planets.slice(0, 4).map((p) => (
              <li key={p.name}>
                <span aria-hidden="true">✦</span> {p.name}, {p.brightness}, best mid-month in the {direction(p.best.azimuth)}.
              </li>
            ))}
            {!al.eclipses.length && !al.showers.length && !al.planets.length && <li>A quiet month in the sky.</li>}
          </ul>
        </section>

        <section className="almanac-zodiac">
          <h3>The zodiac</h3>
          <ul className="almanac-facts">
            {al.zodiac.sunChanges.length ? (
              al.zodiac.sunChanges.map((c) => (
                <li key={c.date.toISOString()}>
                  {al.zodiac.sunStart.glyph} The Sun is in {al.zodiac.sunStart.name} until the {ordinal(c.day)}, then enters {c.sign.glyph} {c.sign.name} at{' '}
                  {time(c.date, tz)}.
                </li>
              ))
            ) : (
              <li>
                {al.zodiac.sunStart.glyph} The Sun stays in {al.zodiac.sunStart.name} all month.
              </li>
            )}
            {al.zodiac.stations.map((r) => (
              <li key={`${r.name}-${r.day}`}>
                ℞ {r.name} turns {r.kind === 'retrograde' ? 'retrograde' : 'direct'} on the {ordinal(r.day)}, in {r.sign.name}.
              </li>
            ))}
            <li>
              Mid-month:{' '}
              {al.zodiac.planets
                .map((p) => `${p.name} ${p.sign.glyph}${p.retrograde ? ' ℞' : ''}`)
                .join(', ')}
              .
            </li>
          </ul>
          <p className="almanac-small">The Moon’s sign is printed beside each day. Signs are tradition, not forecast.</p>
        </section>
      </div>

      <table className="almanac-calendar">
        <caption className="visually-hidden">
          Each day of {MONTHS[al.month]} {al.year}: moon phase and sign, sunrise, sunset and typical high and low
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((w) => (
              <th key={w} scope="col">
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: cells.length / 7 }, (_, row) => (
            <tr key={row}>
              {cells.slice(row * 7, row * 7 + 7).map((d, i) =>
                d ? (
                  <td key={d.day} className={d.marks.length ? 'has-marks' : undefined}>
                    <span className="cal-day">{d.day}</span>
                    <span className="cal-moon" title={`${d.moon.name}, ${Math.round(d.moon.lit * 100)}% lit`}>
                      <MoonDot angle={d.moon.angle} south={place.latitude < 0} label={`${d.moon.name}, ${Math.round(d.moon.lit * 100)}% lit`} />
                      <span className="cal-sign" title={`Moon in ${d.moonSign.name}`}>
                        {d.moonSign.glyph}
                      </span>
                    </span>
                    <span className="cal-sun">
                      ↑{time(d.sunrise, tz)} ↓{time(d.sunset, tz)}
                    </span>
                    {d.normal && (
                      <span className="cal-normal">
                        {round(d.normal.high)}° / {round(d.normal.low)}°
                      </span>
                    )}
                    {d.marks.map((m) => (
                      <span key={`${m.kind}-${m.label}`} className={`cal-mark cal-mark-${m.kind}`}>
                        {m.kind === 'phase' ? '' : `${m.glyph} `}
                        {m.label}
                      </span>
                    ))}
                  </td>
                ) : (
                  <td key={`empty-${row}-${i}`} className="cal-empty" aria-hidden="true" />
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="almanac-foot">
        Sunrise and sunset in local time; ↑ rises, ↓ sets. Typical highs and lows are 1991–2020 averages from weather reanalysis. Signs are the
        tropical zodiac. Sun, moon, planets and signs computed with astronomy-engine. weatherwitch.app
      </footer>
    </article>
  );
}

/** Future page: a printable one-page almanac for any month. */
export default function AlmanacSheet({ place, units, weather }) {
  const now = new Date();
  const [offset, setOffset] = useState(0);
  const target = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const year = target.getFullYear();
  const month = target.getMonth();
  const tz = weather.forecast.data?.timezone;
  const offsetSeconds = weather.forecast.data?.utc_offset_seconds ?? 0;

  const al = useMemo(
    () => buildAlmanac(place, year, month, { record: weather.climateInUnits, offsetSeconds, wetDay: units === 'imperial' ? 0.01 : 0.25 }),
    [place, year, month, weather.climateInUnits, offsetSeconds, units]
  );

  // Printing shows only the copy of the almanac placed outside the app.
  useEffect(() => {
    const after = () => document.documentElement.classList.remove('print-almanac');
    window.addEventListener('afterprint', after);
    return () => window.removeEventListener('afterprint', after);
  }, []);
  const print = () => {
    document.documentElement.classList.add('print-almanac');
    window.print();
  };

  return (
    <section className="almanac-section" aria-label="Monthly almanac">
      <div className="almanac-toolbar">
        <h2>The almanac</h2>
        <div className="almanac-buttons">
          <button type="button" className="link-button" onClick={() => setOffset((o) => o - 1)}>
            <span aria-hidden="true">← </span>
            <span className="visually-hidden">Previous month: </span>
            {MONTHS[(month + 11) % 12]}
          </button>
          {offset !== 0 && (
            <button type="button" className="link-button" onClick={() => setOffset(0)}>
              This month
            </button>
          )}
          <button type="button" className="link-button" onClick={() => setOffset((o) => o + 1)}>
            <span className="visually-hidden">Next month: </span>
            {MONTHS[(month + 1) % 12]}
            <span aria-hidden="true"> →</span>
          </button>
          <button type="button" className="play" onClick={print}>
            Print or save as PDF
          </button>
        </div>
      </div>
      {weather.climate.loading && <p className="status">Gathering every {MONTHS[month]} since 1940 for the typical weather…</p>}
      <AlmanacBody al={al} place={place} units={units} tz={tz} />
      {createPortal(
        <div className="almanac-print-copy">
          <AlmanacBody al={al} place={place} units={units} tz={tz} />
        </div>,
        document.body
      )}
    </section>
  );
}
