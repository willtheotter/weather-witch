import { API_SOURCES } from '../data/apiSources';
import FeedbackForm from '../components/FeedbackForm.jsx';
import NotificationToggle from '../components/NotificationToggle.jsx';
import QuietHours from '../components/QuietHours.jsx';
import { LANGUAGES, language, switchLanguage, t } from '../i18n/i18n.js';

const ANALYTICS = Boolean(import.meta.env.VITE_CF_ANALYTICS_TOKEN);

/**
 * About & Sources: what Weather Witch is, what it keeps, how it's built to
 * be accessible, and credit to every data source (the details are on the
 * APIs & Data page).
 */
export default function AboutSection({ onNavigate, notifications = false, onNotifications = () => {}, place = null, savedPlaces = [] }) {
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
          below. Weather Witch is made by{' '}
          <a href="https://lightmeupwill.com/" target="_blank" rel="noreferrer">
            Light Me Up Studios
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="about-alerts">
        <h2 id="about-alerts">Alerts on this device</h2>
        <p>
          Official warnings for {place?.name ?? 'your place'}
          {savedPlaces.length ? ` and ${savedPlaces.length} saved place${savedPlaces.length === 1 ? '' : 's'}` : ''}, checked every 5 minutes. Each alert is sent once.
        </p>
        <NotificationToggle enabled={notifications} onChange={onNotifications} place={place} savedPlaces={savedPlaces} />
        <QuietHours enabled={notifications} />
      </section>

      <section aria-labelledby="about-language">
        <h2 id="about-language">{t('Language')}</h2>
        <div className="segmented" role="group" aria-label={t('Language')}>
          {LANGUAGES.map((l) => (
            <button key={l.id} type="button" lang={l.id} aria-pressed={language() === l.id} onClick={() => language() !== l.id && switchLanguage(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
        <p className="aside">
          {t('Spanish is a first translation and needs review by a native speaker.')} Official alerts stay in English, as the National Weather Service issues
          them. Saved on this device and in the link (<code>?lang=es</code>).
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
          <li>If you send feedback, the message, its topic and any reply email you add are kept so we can read them.</li>
          <li>
            {ANALYTICS
              ? 'There are no ads or trackers. Visits are counted with Cloudflare Web Analytics, which uses no cookies and doesn’t follow you across sites.'
              : 'There are no ads, trackers or analytics.'}
          </li>
        </ul>
      </section>

      <section aria-labelledby="about-a11y">
        <h2 id="about-a11y">Accessibility</h2>
        <p>Weather Witch aims to meet WCAG 2.2 level AA.</p>
        <ul className="about-list">
          <li>Everything works with a keyboard and a screen reader, and buttons are at least 44 pixels tall.</li>
          <li>Color is never the only signal: levels and warnings are always written out too. Amber means an alert to know about; red is kept for hazards.</li>
          <li>On the Live sky, text sits on midnight navy panels so it stays readable over sun and cloud.</li>
          <li>Animation stops if your device asks for reduced motion, and pages don’t jump while they load.</li>
          <li>Temperatures, wind and rain switch between US and metric units with the °F / °C button.</li>
        </ul>
      </section>

      <section aria-labelledby="about-feedback">
        <h2 id="about-feedback">Feedback</h2>
        <p>Found something wrong, or have an idea? Tell us.</p>
        <FeedbackForm />
      </section>

      <section aria-labelledby="about-sources">
        <h2 id="about-sources">Data sources</h2>
        <p>
          Weather Witch depends on these organizations and their open data. Forecasts are model output, not official
          warnings: for decisions that matter, follow your local weather service and emergency officials.
        </p>
        <p>
          {API_SOURCES.map((src, k) => (
            <span key={src.id}>
              {k > 0 && (k === API_SOURCES.length - 1 ? ' and ' : ', ')}
              <a href={src.homepage} target="_blank" rel="noreferrer">
                {src.name}
              </a>
            </span>
          ))}
          .
        </p>
        <p>
          <button type="button" className="link-button" onClick={() => onNavigate?.('data')}>
            See every API, its limits and terms, and how the data flows
          </button>
        </p>
      </section>
    </div>
  );
}
