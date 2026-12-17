import { useEffect } from 'react';
import LocationSearch from './LocationSearch.jsx';
import { useResolvedTheme } from '../hooks/useTheme.js';
import { placeLabel } from '../utils/format.js';

// A few starting points spread across climates, for people who'd rather
// look around before sharing or typing a location.
const STARTERS = [
  { name: 'New York', admin1: 'New York', country: 'United States', countryCode: 'US', latitude: 40.7128, longitude: -74.006 },
  { name: 'Miami', admin1: 'Florida', country: 'United States', countryCode: 'US', latitude: 25.7617, longitude: -80.1918 },
  { name: 'Denver', admin1: 'Colorado', country: 'United States', countryCode: 'US', latitude: 39.7392, longitude: -104.9903 },
  { name: 'Los Angeles', admin1: 'California', country: 'United States', countryCode: 'US', latitude: 34.0522, longitude: -118.2437 },
  { name: 'London', country: 'United Kingdom', countryCode: 'GB', latitude: 51.5074, longitude: -0.1278 },
  { name: 'Tokyo', country: 'Japan', countryCode: 'JP', latitude: 35.6762, longitude: 139.6503 },
];

/**
 * The first visit, with no place in the link and none remembered: pick a
 * region instead of being dropped into someone else's weather. Location is
 * only asked for when "Use my location" is pressed.
 */
export default function FirstVisit({ recent = [], onPlace }) {
  useResolvedTheme('dark', null);
  useEffect(() => {
    document.title = 'Choose a region — Weather Witch';
  }, []);

  const choices = recent.length ? recent : STARTERS;
  return (
    <div className="app first-visit">
      <header className="masthead">
        <h1 className="wordmark">
          <span aria-hidden="true" className="wordmark-moon">☾</span>
          Weather Witch
        </h1>
      </header>
      <main className="sheet first-visit-sheet">
        <h2>Where should we read the weather?</h2>
        <p className="aside">
          Search for a town or city, or use your location. Weather Witch remembers your last place on this device, and
          every page has a link you can share.
        </p>
        <LocationSearch onSelect={onPlace} autoFocus />
        <h3 className="first-visit-or">{recent.length ? 'Recent places' : 'Or start with'}</h3>
        <ul className="first-visit-places">
          {choices.map((p) => (
            <li key={`${p.latitude},${p.longitude}`}>
              <button type="button" className="chip" onClick={() => onPlace(p)}>
                {placeLabel(p)}
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
