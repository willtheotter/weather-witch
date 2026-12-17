import { getPointsNow } from '../api/openMeteo.js';
import { sampleRing } from '../api/nearby.js';
import { useAsync } from '../hooks/useAsync.js';
import { microclimateRegionFor } from '../data/microclimates.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { round } from '../utils/format.js';
import Icon from './icons/Icon.jsx';

const DIR_WORDS = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' };

/**
 * Picks up to six contrasting spots around any place from the terrain: the
 * place itself, the highest and lowest ground nearby, a spot near the coast,
 * and a few compass points to fill in. Distances use the user's units.
 */
function zonesFromTerrain(place, terrain, imperial) {
  const here = terrain.center;
  const land = terrain.ring.filter((p) => p.elevation !== null && p.elevation > 0.5);
  const dist = (km) => (imperial ? `${Math.round(km * 0.621)} mi` : `${km} km`);
  const height = (m) => (imperial ? `${Math.round(m * 3.281).toLocaleString()} ft` : `${Math.round(m).toLocaleString()} m`);
  const zones = [{ name: place.name ?? 'Here', kind: 'Your place', latitude: here.latitude, longitude: here.longitude }];
  const used = new Set();
  const take = (p, kind) => {
    const key = `${p.latitude},${p.longitude}`;
    if (used.has(key) || zones.length >= 6) return;
    used.add(key);
    zones.push({ name: `${dist(p.km)} ${DIR_WORDS[p.dir]}`, kind, latitude: p.latitude, longitude: p.longitude });
  };

  if (land.length) {
    const highest = land.reduce((a, p) => (p.elevation > a.elevation ? p : a));
    const lowest = land.reduce((a, p) => (p.elevation < a.elevation ? p : a));
    const base = here.elevation ?? 0;
    if (highest.elevation - base >= 250) take(highest, `${highest.elevation >= 1500 ? 'Mountains' : 'Higher ground'}, ${height(highest.elevation)}`);
    if (base - lowest.elevation >= 150) take(lowest, `Lower ground, ${height(lowest.elevation)}`);
    const coast = land.filter((p) => p.elevation <= 30).sort((a, b) => a.km - b.km)[0];
    if (coast && base > 40) take(coast, 'Near the coast');
    for (const dir of ['N', 'E', 'S', 'W', 'NE', 'SW']) {
      const p = land.find((x) => x.dir === dir && x.km === 45);
      if (p) take(p, height(p.elevation));
    }
  }
  return zones;
}

export default function MicroclimateStrip({ place, units, onPlace }) {
  const curated = microclimateRegionFor(place);
  const imperial = units === 'imperial';
  const terrain = useAsync(() => (curated ? Promise.resolve(null) : sampleRing(place).catch(() => null)), [curated?.id, place.latitude, place.longitude]);
  const zones = curated ? curated.zones : terrain.data ? zonesFromTerrain(place, terrain.data, imperial) : null;
  const key = zones?.map((z) => `${z.latitude},${z.longitude}`).join('|');
  const points = useAsync(() => (zones?.length > 1 ? getPointsNow(zones, units) : Promise.resolve(null)), [key, units]);

  if (!curated && !terrain.loading && (!zones || zones.length < 2)) return null;
  const title = curated ? `Across the ${curated.label}` : `Around ${place.name ?? 'here'}`;

  const rows =
    points.data && zones
      ? zones.map((zone, i) => {
          const p = Array.isArray(points.data) ? points.data[i] : i === 0 ? points.data : null;
          return {
            zone,
            now: p?.current?.temperature_2m,
            high: p?.daily?.temperature_2m_max?.[0],
            weather: describeWeather(p?.current?.weather_code, p?.current?.is_day === 1),
          };
        })
      : [];
  const highs = rows.map((r) => r.high).filter((h) => typeof h === 'number');
  const min = Math.min(...highs);
  const max = Math.max(...highs);
  const coolest = rows.find((r) => r.high === min);
  const warmest = rows.find((r) => r.high === max);

  return (
    <section className="micro" aria-label={title}>
      <h2>{title}</h2>
      {points.error && <p className="aside">Nearby conditions are unavailable right now.</p>}
      {!points.data && !points.error && <p className="status">Checking the high ground, the low ground and the coast…</p>}
      {highs.length > 1 && (
        <>
          <p className="micro-summary">
            {max - min < 2
              ? `Today’s highs are about the same everywhere nearby, around ${round(max)}°.`
              : `Today’s highs range ${round(max - min)}°, from ${round(min)}° (${coolest.zone.name}) to ${round(max)}° (${warmest.zone.name}).`}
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
                <button
                  type="button"
                  onClick={() =>
                    onPlace({
                      name: curated || r.zone.kind === 'Your place' ? r.zone.name : `${r.zone.name} of ${place.name}`,
                      admin1: place.admin1,
                      country: place.country,
                      countryCode: place.countryCode,
                      latitude: r.zone.latitude,
                      longitude: r.zone.longitude,
                    })
                  }
                >
                  <span className="micro-name">{r.zone.name}</span>
                  <span className="micro-kind">{r.zone.kind}</span>
                  <span className="micro-temp">
                    <Icon name={r.weather.icon} /> {round(r.now)}°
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
