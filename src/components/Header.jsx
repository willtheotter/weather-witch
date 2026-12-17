import LocationSearch from './LocationSearch.jsx';
import { AccountButton } from '../auth/AuthProvider.jsx';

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
        <div className="unit-toggle" role="group" aria-label="Units" onPointerEnter={warm} onFocus={warm}>
          <button type="button" aria-pressed={units === 'imperial'} onClick={() => onUnits('imperial')}>
            °F
          </button>
          <button type="button" aria-pressed={units === 'metric'} onClick={() => onUnits('metric')}>
            °C
          </button>
        </div>
        <label className="theme-select">
          <span className="visually-hidden">Theme</span>
          <select value={theme} onChange={(e) => onTheme(e.target.value)}>
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <AccountButton />
      </div>
    </header>
  );
}
