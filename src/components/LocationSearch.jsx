import { useEffect, useState } from 'react';
import { searchPlaces } from '../api/openMeteo.js';

export default function LocationSearch({ onSelect }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(null);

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
    setMessage(null);
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setMessage('This browser can’t share its location. Search for a city instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        choose({
          name: 'Your location',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => setMessage('Location access was blocked. Search for a city instead.')
    );
  };

  return (
    <div className="search">
      <div className="search-row">
        <input
          type="search"
          value={query}
          placeholder="Search any city"
          aria-label="Search for a city"
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) choose(results[0]);
            if (e.key === 'Escape') setOpen(false);
          }}
        />
        <button type="button" className="link-button" onClick={useMyLocation}>
          Use my location
        </button>
      </div>
      {open && results.length > 0 && (
        <ul className="search-results">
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
