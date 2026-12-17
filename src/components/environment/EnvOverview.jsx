import { useMemo } from 'react';
import { getCo2, getLandWater, getMarine } from '../../api/environment.js';
import { droughtAt } from '../../api/point.js';
import { DROUGHT_LEVELS } from '../../api/drought.js';
import { useAsync } from '../../hooks/useAsync.js';
import { aqiBand, marineStatus, waterBalance, yearToDateAnomaly } from '../../lib/environment.js';
import { precipDigits } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { round } from '../../utils/format.js';

function Card({ title, value, sub, tone = 'calm', onClick }) {
  return (
    <li>
      <button type="button" className={`hazard-tile tone-${tone}`} onClick={onClick}>
        <span className="hazard-title">{title}</span>
        <strong className="hazard-value">{value ?? '…'}</strong>
        {/* Always present, so a card keeps its height when its value arrives. */}
        <span className="hazard-sub">{sub || '\u00a0'}</span>
      </button>
    </li>
  );
}

const localNow = (data) => new Date(Date.now() + (data?.utc_offset_seconds ?? 0) * 1000).toISOString();

/** The environment at a glance; each card opens its view. */
export default function EnvOverview({ place, units, weather, region, onView }) {
  const u = UNIT_SYSTEMS[units];
  const where = [place.latitude, place.longitude];
  const land = useAsync(() => getLandWater(place, units).catch(() => null), [...where, units]);
  const marine = useAsync(() => (region?.coastal ? getMarine(place, units).catch(() => null) : Promise.resolve(null)), [...where, units, region?.coastal]);
  const drought = useAsync(() => (region?.coverage.droughtMonitor ? droughtAt(...where).catch(() => null) : Promise.resolve(null)), [...where, region?.coverage.droughtMonitor]);
  const co2 = useAsync(() => getCo2().catch(() => null), []);
  const ytd = useMemo(() => yearToDateAnomaly(weather.climate.data), [weather.climate.data]);

  const aqi = weather.air.data?.current?.us_aqi;
  const uv = weather.forecast.data?.daily?.uv_index_max?.[0];
  const balance = land.data ? waterBalance(land.data.daily, localNow(land.data).slice(0, 10)) : null;
  const sea = marine.data ? marineStatus(marine.data.hourly, `${localNow(marine.data).slice(0, 13)}:00`) : null;
  const d = precipDigits(units);
  const delta = (c) => (units === 'imperial' ? c * 1.8 : c);

  return (
    <section className="env-overview" aria-label="Environment at a glance">
      <h2>{place.name} at a glance</h2>
      <ul className="hazard-tiles">
        <Card
          title="Air quality"
          value={Number.isFinite(aqi) ? `AQI ${round(aqi)}` : weather.air.error ? 'Unavailable' : null}
          sub={Number.isFinite(aqi) ? aqiBand(aqi).label : null}
          tone={aqi > 100 ? 'alert' : aqi > 50 ? 'watch' : 'calm'}
          onClick={() => onView('air')}
        />
        <Card
          title="UV today"
          value={Number.isFinite(uv) ? `UV ${round(uv)}` : null}
          sub={Number.isFinite(uv) ? (uv >= 8 ? 'Very high: cover up midday' : uv >= 6 ? 'High: sunscreen and shade' : uv >= 3 ? 'Moderate' : 'Low') : null}
          tone={uv >= 8 ? 'alert' : uv >= 6 ? 'watch' : 'calm'}
          onClick={() => onView('air')}
        />
        <Card
          title="Water, last 30 days"
          value={balance ? `${balance.balance < 0 ? '−' : '+'}${round(Math.abs(balance.balance), d)} ${u.precip}` : land.error ? 'Unavailable' : null}
          sub={balance ? (balance.balance < 0 ? 'The land is drying out' : 'The land is gaining water') : null}
          tone={balance && balance.balance < -2 * (units === 'imperial' ? 1 : 25) ? 'watch' : 'calm'}
          onClick={() => onView('water')}
        />
        {region?.coverage.droughtMonitor && (
          <Card
            title="Drought"
            value={drought.data === null || drought.data === undefined ? null : drought.data < 0 ? 'None' : DROUGHT_LEVELS[drought.data].label}
            sub="US Drought Monitor, this week"
            tone={drought.data >= 2 ? 'alert' : drought.data >= 0 ? 'watch' : 'calm'}
            onClick={() => onView('water')}
          />
        )}
        {/* Always shown, so the grid doesn't reflow when the coast check finishes. */}
        <Card
          title="Sea temperature"
          value={
            region?.coastal
              ? Number.isFinite(sea?.seaTemp)
                ? `${round(sea.seaTemp)}${u.temp}`
                : marine.loading
                  ? null
                  : '–'
              : region?.settled === false
                ? null
                : 'No coast nearby'
          }
          sub={Number.isFinite(sea?.waveNow) ? `Waves ${round(sea.waveNow, 1)} ${units === 'imperial' ? 'ft' : 'm'}` : null}
          onClick={() => onView('ocean')}
        />
        <Card
          title={`${ytd?.year ?? 'This year'} so far`}
          value={ytd ? `${ytd.anomaly >= 0 ? '+' : '−'}${round(Math.abs(delta(ytd.anomaly)), 1)}${u.temp}` : weather.climate.loading ? null : '–'}
          sub={ytd ? `${ytd.anomaly >= 0 ? 'Warmer' : 'Cooler'} than 1991–2020` : null}
          tone={ytd && ytd.anomaly >= 1 ? 'watch' : 'calm'}
          onClick={() => onView('climate')}
        />
        <Card
          title="Carbon dioxide"
          value={co2.data?.latest ? `${round(co2.data.latest.ppm)} ppm` : co2.loading ? null : '–'}
          sub={co2.data?.latest ? `Mauna Loa, ${co2.data.latest.label}` : null}
          onClick={() => onView('climate')}
        />
      </ul>
    </section>
  );
}
