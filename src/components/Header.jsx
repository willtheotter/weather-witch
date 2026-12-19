import LocationSearch from './LocationSearch.jsx';
import { language, switchLanguage, t } from '../i18n/i18n.js';

const THEMES = [
  { id: 'sky', label: 'Live sky' },
  { id: 'light', label: 'Plain light' },
  { id: 'dark', label: 'Plain dark' },
];

export default function Header({ onPlace, recent, units, onUnits, onPrefetchUnits, theme, onTheme }) {
  const other = units === 'imperial' ? 'metric' : 'imperial';
  const warm = () => onPrefetchUnits?.(other);
  return (
    <header className="masthead">
      <h1 className="wordmark">
        <span aria-hidden="true" className="wordmark-moon">☾</span>
        Weather Witch
      </h1>
      <LocationSearch onSelect={onPlace} recent={recent} />
      <div className="masthead-controls">
        <div className="unit-toggle" role="group" aria-label={t('Units')} onPointerEnter={warm} onFocus={warm}>
          <button type="button" aria-pressed={units === 'imperial'} onClick={() => onUnits('imperial')}>
            °F
          </button>
          <button type="button" aria-pressed={units === 'metric'} onClick={() => onUnits('metric')}>
            °C
          </button>
        </div>
        <button type="button" className="link-button lang-switch" lang={language() === 'es' ? 'en' : 'es'} onClick={() => switchLanguage(language() === 'es' ? 'en' : 'es')}>
          {language() === 'es' ? 'English' : 'Español'}
        </button>
        <label className="theme-select">
          <span className="visually-hidden">{t('Theme')}</span>
          <select value={theme} onChange={(e) => onTheme(e.target.value)}>
            {THEMES.map((th) => (
              <option key={th.id} value={th.id}>
                {t(th.label)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  );
}
