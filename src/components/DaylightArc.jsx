import { formatClock } from '../utils/format.js';
import { dayLengthLabel } from '../lib/daylight.js';

const W = 160;
const H = 62;
const HORIZON = 56; // y of the horizon line
const TOP = 8; // y of the arc's highest point
const HALF = 72; // half the arc's width at the horizon
const CX = W / 2;
// The circle through both horizon points and the top of the arc.
const CY = (HALF ** 2 + HORIZON ** 2 - TOP ** 2) / (2 * (HORIZON - TOP));
const R = CY - TOP;
const RISE = Math.PI - Math.asin((CY - HORIZON) / R); // angle at sunrise (left)
const SET = Math.PI - RISE; // angle at sunset (right)
const point = (t) => {
  const a = RISE + (SET - RISE) * t;
  return [CX + R * Math.cos(a), CY - R * Math.sin(a)];
};

/** Where the sun sits on an arc from sunrise to sunset, and the day's length. */
export default function DaylightArc({ day }) {
  if (!day) return null;
  const [x0, y0] = point(0);
  const [x1, y1] = point(1);
  const sun = day.progress === null ? null : point(day.progress);
  const arc = `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`;

  return (
    <div className="daylight">
      <svg className="daylight-arc" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <line x1="4" x2={W - 4} y1={y0} y2={y0} className="daylight-horizon" />
        <path d={arc} className="daylight-path" />
        {sun && (
          <>
            <path d={arc} className="daylight-done" pathLength="1" strokeDasharray={`${day.progress} 1`} />
            <circle cx={sun[0]} cy={sun[1]} r="6" className="daylight-sun" />
          </>
        )}
      </svg>
      <p className="daylight-text">
        <span>
          <span className="visually-hidden">Sunrise </span>
          <span aria-hidden="true">↑ </span>
          {formatClock(day.sunrise)}
        </span>
        <span className="daylight-length">{dayLengthLabel(day.minutes)} of daylight</span>
        <span>
          <span className="visually-hidden">Sunset </span>
          <span aria-hidden="true">↓ </span>
          {formatClock(day.sunset)}
        </span>
      </p>
    </div>
  );
}
