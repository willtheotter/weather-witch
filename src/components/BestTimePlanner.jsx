import { useMemo } from "react";
import './planner.css';
import {
  ACTIVITIES,
  bestWindows,
  todayAndTomorrow,
  windowReason,
} from "../lib/planner.js";
import { usePersistentState } from "../hooks/usePersistentState.js";
import { moonPhase } from "../utils/moon.js";
import { dayName, formatClock } from "../utils/format.js";
import { t } from '../i18n/i18n.js';

// The window runs to the end of its last hour. Local ISO in, local ISO out.
function hourAfter(iso) {
  const d = new Date(`${iso}:00`);
  d.setHours(d.getHours() + 1);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

const span = (w) => `${formatClock(w.start)}–${formatClock(hourAfter(w.end))}`;

/**
 * "Best time to…": the best window today and tomorrow, each with its reason
 * (or what spoils it). With `week`, the best days of the coming week too.
 */
export default function BestTimePlanner({ forecast, units, week = false }) {
  const [activity, setActivity] = usePersistentState("planner-activity", "run");
  const days = useMemo(
    () => todayAndTomorrow(forecast, units, activity),
    [forecast, units, activity],
  );
  const windows = useMemo(
    () => (week ? bestWindows(forecast, units, activity) : []),
    [forecast, units, activity, week],
  );
  const moon = moonPhase();
  const current = ACTIVITIES.find((a) => a.id === activity) ?? ACTIVITIES[0];

  return (
    <section className="planner" aria-label={t('Best time to')}>
      <h2>{t('Best time to…')}</h2>
      <div
        className="segmented segmented-wrap"
        role="group"
        aria-label={t('Activity')}
      >
        {ACTIVITIES.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={a.id === activity}
            onClick={() => setActivity(a.id)}
          >
            {t(a.label)}
          </button>
        ))}
      </div>
      <dl className="planner-days">
        {days.map((d) => (
          <div key={d.date} className={d.window ? "has-window" : "no-window"}>
            <dt>{d.label}</dt>
            <dd>
              {d.window ? (
                <>
                  <strong>{span(d.window)}</strong>
                  <span className="planner-why">{d.why}</span>
                </>
              ) : (
                <>
                  <strong>{t('No good window')}</strong>
                  <span className="planner-why">{d.why}</span>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {!week ? null : windows.length === 0 ? (
        <p className="history-lead">
          {t("No great window for that in the next week. Check back as the forecast updates.")}
        </p>
      ) : (
        <>
          <h3 className="planner-week">{t('Best days this week')}</h3>
          <ol className="planner-list">
            {windows.map((w, i) => (
              <li key={w.start} className={i === 0 ? "is-best" : undefined}>
                <span className="planner-when">
                  {i === 0 && <span className="planner-badge">{t('Best')}</span>}
                  {dayName(w.start.slice(0, 10), { long: true })}, {span(w)}
                </span>
                <span className="planner-bar" aria-hidden="true">
                  <span style={{ width: `${w.score}%` }} />
                </span>
                <span className="planner-why">{windowReason(w, units)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {current.id === "stargaze" && (
        <p className="aside">
          {t("The moon is {n}% lit tonight ({phase}); a darker moon shows more stars. Cloud scores use low clouds, so high thin clouds can still dim the view.", {
            n: moon.illumination,
            phase: t(moon.label).toLowerCase(),
          })}
        </p>
      )}
      <p className="aside">
        {t(
          current.minHours === 1
            ? "Scored hour by hour from the forecast for comfort, rain, wind and sky. Windows need at least 1 good hour in a row."
            : "Scored hour by hour from the forecast for comfort, rain, wind and sky. Windows need at least {n} good hours in a row.",
          { n: current.minHours },
        )}
      </p>
    </section>
  );
}
