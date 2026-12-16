import { useState } from 'react';
import { ERAS, MILESTONES } from '../data/forecastHistory.js';

const TIME_WORDS = { past: 'What was', present: 'What is', future: 'What will be' };

/** From weather witches to weather models: the history of forecasting. */
export default function ForecastTimeline() {
  const [witchOnly, setWitchOnly] = useState(false);
  const list = witchOnly ? MILESTONES.filter((m) => m.witch) : MILESTONES;

  return (
    <div className="timeline">
      <h2>From weather witches to weather models</h2>
      <p className="history-lead">
        For most of history, bad weather was blamed on someone. In medieval Europe, “weather-makers” were said to summon hail, and during the
        witch trials people were executed for raising storms. This is how we went from blaming witches to reading the sky with physics,
        satellites and AI.
      </p>
      <label className="toggle">
        <input type="checkbox" checked={witchOnly} onChange={(e) => setWitchOnly(e.target.checked)} /> Only the witchy bits
      </label>

      {ERAS.map((era) => {
        const items = list.filter((m) => m.era === era.id);
        if (!items.length) return null;
        return (
          <section key={era.id} className={`timeline-era time-${era.time}`}>
            <header className="timeline-era-head">
              <span className="timeline-era-time">{TIME_WORDS[era.time]}</span>
              <h3>{era.label}</h3>
              <span className="aside">{era.span}</span>
            </header>
            <ol className="timeline-list">
              {items.map((m) => (
                <li key={`${m.year}-${m.title}`} className={m.witch ? 'is-witch' : undefined}>
                  <span className="timeline-year">{m.year}</span>
                  <div>
                    <strong>{m.title}</strong>
                    <p>{m.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <p className="aside">Years marked c. are approximate.</p>
    </div>
  );
}

/** A short teaser for the Future page that opens the full timeline on Learn. */
export function TimelineTeaser({ onOpen }) {
  return (
    <aside className="timeline-teaser" aria-label="History of forecasting">
      <span className="time-header-glyph" aria-hidden="true">
        ☽
      </span>
      <div>
        <strong>Why “Weather Witch”?</strong>
        <p>
          People were once tried as witches for raising storms. Today we read the sky with physics, satellites and AI. See how forecasting got
          from there to here.
        </p>
        <button type="button" className="link-button" onClick={onOpen}>
          From weather witches to weather models
        </button>
      </div>
    </aside>
  );
}
