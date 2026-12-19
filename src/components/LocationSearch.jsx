import { useEffect, useState } from 'react';
import { searchPlaces } from '../api/openMeteo.js';
import { t } from '../i18n/i18n.js';

export default function LocationSearch({ onSelect, recent = [], autoFocus = false }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(null);
  const [showRecent, setShowRecent] = useState(false);
  const recentShown = showRecent && query.trim().length < 2 && recent.length > 0;

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchPlaces(query)
        .then((found) => {
          if (!active) return;
          setResults(found);
          setOpen(true);
          setMessage(found.length ? null : `No places match “${query.trim()}”.`);
        })
        .catch((err) => active && setMessage(`Search is unavailable: ${err.message}`));
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const choose = (place) => {
    onSelect(place);
    setQuery('');
    setResults([]);
    setOpen(false);
    setShowRecent(false);
    setMessage(null);
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setMessage(t('This browser can’t share its location. Search for a city instead.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        choose({
          name: 'Your location',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => setMessage(t('Location access was blocked. Search for a city instead.'))
    );
  };

  return (
    <div className="search">
      <div className="search-row">
        <input
          type="search"
          value={query}
          placeholder={t('Search any city')}
          aria-label={t('Search for a city')}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus={autoFocus}
          aria-controls={(open && results.length > 0) || recentShown ? 'search-results' : undefined}
          onFocus={() => {
            setShowRecent(true);
            if (results.length) setOpen(true);
          }}
          onBlur={() =>
            setTimeout(() => {
              setOpen(false);
              setShowRecent(false);
            }, 150)
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) choose(results[0]);
            if (e.key === 'Escape') {
              setOpen(false);
              setShowRecent(false);
            }
          }}
        />
        <button type="button" className="link-button" onClick={useMyLocation}>
          {t('Use my location')}
        </button>
      </div>
      {recentShown && (
        <ul className="search-results" id="search-results" aria-label={t('Recent places')}>
          <li className="search-results-heading" aria-hidden="true">
            {t('Recent')}
          </li>
          {recent.map((r) => (
            <li key={`${r.latitude},${r.longitude}`}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(r)}>
                {r.name}
                <span>{[r.admin1, r.country].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && results.length > 0 && (
        <ul className="search-results" id="search-results">
          {results.map((r) => (
            <li key={`${r.latitude},${r.longitude}`}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(r)}>
                {r.name}
                <span>{[r.admin1, r.country].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && <p className="search-message">{message}</p>}
    </div>
  );
}
