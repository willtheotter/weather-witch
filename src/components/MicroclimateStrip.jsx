import { getPointsNow } from '../api/openMeteo.js';
import { useAsync } from '../hooks/useAsync.js';
import { microclimateRegionFor } from '../data/microclimates.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { round } from '../utils/format.js';

export default function MicroclimateStrip({ place, units, onPlace }) {
  const region = microclimateRegionFor(place);
  const points = useAsync(
    () => (region ? getPointsNow(region.zones, units) : Promise.resolve(null)),
    [region?.id, units]
  );
  if (!region) return null;

  const rows = points.data
    ? region.zones.map((zone, i) => ({
        zone,
        now: points.data[i]?.current?.temperature_2m,
        high: points.data[i]?.daily?.temperature_2m_max?.[0],
        weather: describeWeather(points.data[i]?.current?.weather_code, points.data[i]?.current?.is_day === 1),
      }))
    : [];
  const highs = rows.map((r) => r.high).filter((h) => typeof h === 'number');
  const min = Math.min(...highs);
  const max = Math.max(...highs);
  const coolest = rows.find((r) => r.high === min);
  const warmest = rows.find((r) => r.high === max);

  return (
    <section className="micro" aria-label={`${region.label} microclimates`}>
      <h2>Across the {region.label}</h2>
      {points.error && <p className="aside">Microclimate data is unavailable right now.</p>}
      {!points.data && !points.error && <p className="status">Checking the beach, valleys and mountains…</p>}
      {highs.length > 0 && (
        <>
          <p className="micro-summary">
            Today’s highs range {round(max - min)}°, from {round(min)}° in {coolest.zone.name} to {round(max)}° in{' '}
            {warmest.zone.name}.
          </p>
          <div className="micro-scale" aria-hidden="true">
            {rows.map((r) => (
              <span
                key={r.zone.name}
                className="micro-dot"
                style={{ left: `${max === min ? 50 : ((r.high - min) / (max - min)) * 100}%` }}
                title={`${r.zone.name}: ${round(r.high)}°`}
              />
            ))}
          </div>
          <ul className="micro-list">
            {rows.map((r) => (
              <li key={r.zone.name}>
                <button type="button" onClick={() => onPlace({ name: r.zone.name, admin1: place.admin1, country: place.country, countryCode: place.countryCode, latitude: r.zone.latitude, longitude: r.zone.longitude })}>
                  <span className="micro-name">{r.zone.name}</span>
                  <span className="micro-kind">{r.zone.kind}</span>
                  <span className="micro-temp">
                    <span aria-hidden="true">{r.weather.glyph}</span> {round(r.now)}°
                  </span>
                  <span className="micro-high">High {round(r.high)}°</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
