import { SOURCE_GROUPS } from '../data/sources.js';

/**
 * About & Sources: what Weather Witch is, what it keeps, how it's built to
 * be accessible, and every data source it uses.
 */
export default function AboutSection() {
  return (
    <div className="about">
      <section aria-labelledby="about-what">
        <h2 id="about-what">About Weather Witch</h2>
        <p className="history-lead">
          Weather Witch shows the weather where you are as what was, what is and what will be: today’s conditions and alerts,
          the forecast and how sure it is, and every day on record since 1940, with the disasters and environment around
          you.
        </p>
        <p>
          It’s free, with no ads, pop-ups or accounts. Everything comes from public scientific and government data, credited
          below. Weather Witch is made by Light Me Up Studios.
        </p>
      </section>

      <section aria-labelledby="about-privacy">
        <h2 id="about-privacy">What it keeps</h2>
        <ul className="about-list">
          <li>Your places, recent places and settings stay in this browser. Nothing is tied to you.</li>
          <li>
            To score how accurate forecasts are, the places people look at are logged by location (not by person) and checked
            against what happened.
          </li>
          <li>
            If you turn on notifications, your browser’s notification address and your places are stored so alerts can be
            sent. Turning them off deletes both.
          </li>
          <li>There are no ads, trackers or analytics.</li>
        </ul>
      </section>

      <section aria-labelledby="about-a11y">
        <h2 id="about-a11y">Accessibility</h2>
        <p>Weather Witch aims to meet WCAG 2.2 level AA.</p>
        <ul className="about-list">
          <li>Everything works with a keyboard and a screen reader, and buttons are at least 44 pixels tall.</li>
          <li>Color is never the only signal: levels and warnings are always written out too.</li>
          <li>Animation stops if your device asks for reduced motion, and pages don’t jump while they load.</li>
          <li>Temperatures, wind and rain switch between US and metric units with the °F / °C button.</li>
        </ul>
        <p className="aside">
          Known gap: on the daytime Live sky, some small gray text has too little contrast. Plain dark or Plain light avoids
          it while we fix it.
        </p>
      </section>

      <section aria-labelledby="about-sources">
        <h2 id="about-sources">Data sources</h2>
        <p>
          Weather Witch depends on these organizations and their open data. Forecasts are model output, not official
          warnings: for decisions that matter, follow your local weather service and emergency officials.
        </p>
        {SOURCE_GROUPS.map((g) => (
          <section key={g.title} className="source-group" aria-label={g.title}>
            <h3>{g.title}</h3>
            <dl className="source-credits">
              {g.sources.map((s) => (
                <div key={s.name}>
                  <dt>
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.name}
                    </a>
                    {s.license && <span className="source-license"> ({s.license})</span>}
                  </dt>
                  <dd>{s.use}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </section>
    </div>
  );
}
