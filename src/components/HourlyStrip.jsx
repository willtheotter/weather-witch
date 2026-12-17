import { useMemo } from 'react';
import { describeWeather } from '../utils/weatherCodes.js';
import { formatClock, formatHour, round } from '../utils/format.js';
import { nextHours, tempLine } from '../lib/hourly.js';
import Icon from './icons/Icon.jsx';

const COL = 52; // px per hour; the line's viewBox uses the same unit
const LINE_H = 44;

/**
 * The next 24 hours at a glance: sky, temperature (with a line showing the
 * shape of the day), chance of rain, and when the sun rises or sets.
 * Plain HTML and one small SVG, so Present doesn't load the chart library.
 */
export default function HourlyStrip({ forecast }) {
  const hours = useMemo(() => nextHours(forecast, 24), [forecast]);
  if (hours.length < 2) return null;

  const width = hours.length * COL;
  const points = tempLine(hours, width, LINE_H, 6);
  const wet = hours.some((h) => (h.pop ?? 0) >= 10);

  return (
    <section className="hourly" aria-labelledby="hourly-title">
      <h2 id="hourly-title">Next 24 hours</h2>
      {/* Scrolls sideways on narrow screens; focusable so keyboards can too. */}
      <div className="hourly-scroll" tabIndex={0} role="region" aria-label="Hourly forecast, scrolls sideways">
        <div className="hourly-track" style={{ width }}>
          {points && (
            <svg className="hourly-line" viewBox={`0 0 ${width} ${LINE_H}`} width={width} height={LINE_H} aria-hidden="true" focusable="false">
              <polyline points={points} />
            </svg>
          )}
          <ol className="hourly-list">
            {hours.map((h, i) => {
              const sky = describeWeather(h.code, h.isDay);
              const pop = h.pop ?? 0;
              return (
                <li key={h.time} className={h.isDay ? 'is-day' : 'is-night'} style={{ width: COL }}>
                  <span className="hourly-temp">{round(h.temp)}°</span>
                  <span className="hourly-glyph" title={sky.label}>
                    <Icon name={sky.icon} label={sky.label} />
                  </span>
                  {wet && (
                    <span className={`hourly-pop${pop >= 50 ? ' is-likely' : ''}`} title={`${pop}% chance of rain`}>
                      <span className="hourly-pop-well" aria-hidden="true">
                        <span className="hourly-pop-bar" style={{ height: `${pop}%` }} />
                      </span>
                      <span className="hourly-pop-text" aria-hidden={pop < 10 ? 'true' : undefined}>
                        {pop >= 10 ? `${pop}%` : '\u00a0'}
                      </span>
                      <span className="visually-hidden">{pop >= 10 ? ' chance of rain' : `${pop}% chance of rain`}</span>
                    </span>
                  )}
                  <span className="hourly-time">{i === 0 ? 'Now' : formatHour(h.time)}</span>
                  {h.sun && (
                    <span className="hourly-sun" title={`${h.sun.kind === 'sunrise' ? 'Sunrise' : 'Sunset'} ${formatClock(h.sun.time)}`}>
                      <span aria-hidden="true">{h.sun.kind === 'sunrise' ? '↑' : '↓'}</span>
                      <span className="visually-hidden">{h.sun.kind === 'sunrise' ? 'Sunrise' : 'Sunset'}</span> {formatClock(h.sun.time).replace(' ', '')}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      {!wet && <p className="aside hourly-dry">No rain in the next 24 hours.</p>}
    </section>
  );
}
