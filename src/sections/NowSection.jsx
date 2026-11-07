import { UNIT_SYSTEMS } from '../config.js';
import { compass, formatClock, round } from '../utils/format.js';
import { moonPhase } from '../utils/moon.js';
import { precipDigits } from '../lib/units.js';
import { ErrorNote, Loading } from '../components/Status.jsx';
import WitchReading from '../components/WitchReading.jsx';
import SignalsPanel from '../components/SignalsPanel.jsx';
import MicroclimateStrip from '../components/MicroclimateStrip.jsx';
import TodayInHistory from '../components/TodayInHistory.jsx';
import NotificationToggle from '../components/NotificationToggle.jsx';
import RainNowcast from '../components/RainNowcast.jsx';

const AQI_LEVELS = [
  [50, 'Good'],
  [100, 'Moderate'],
  [150, 'Unhealthy for sensitive groups'],
  [200, 'Unhealthy'],
  [300, 'Very unhealthy'],
  [Infinity, 'Hazardous'],
];
const aqiLabel = (aqi) => AQI_LEVELS.find(([max]) => aqi <= max)[1];

function Reading({ term, value, note }) {
  return (
    <div className="reading">
      <dt>{term}</dt>
      <dd>
        {value}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

export default function NowSection({ place, units, weather, onPlace, notifications, onNotifications, refresh }) {
  const { forecast, air, alerts, signals, maybeUS } = weather;
  const u = UNIT_SYSTEMS[units];

  if (forecast.error) return <ErrorNote error={forecast.error} what="current weather" />;
  if (!forecast.data) return <Loading>Reading the sky over {place.name}…</Loading>;

  const { current: c, daily: d } = forecast.data;
  const moon = moonPhase();
  const aqi = air.data?.current?.us_aqi;
  const pressure =
    units === 'imperial' ? `${round(c.pressure_msl * 0.02953, 2)} inHg` : `${round(c.pressure_msl)} hPa`;

  return (
    <div className="now">
      {forecast.data.__stale && (
        <p className="status status-error" role="status">
          You’re offline. Showing the forecast saved at{' '}
          {new Date(forecast.data.__staleTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
        </p>
      )}

      <RainNowcast place={place} units={units} refresh={refresh} />

      <Alerts maybeUS={maybeUS} alerts={alerts} place={place} />

      <WitchReading place={place} weather={weather} units={units} />

      <dl className="readings">
        <Reading
          term="Wind"
          value={`${round(c.wind_speed_10m)} ${u.wind} ${compass(c.wind_direction_10m)}`}
          note={`Gusts to ${round(c.wind_gusts_10m)} ${u.wind}`}
        />
        <Reading
          term="Rain today"
          value={`${d.precipitation_probability_max[0] ?? 0}% chance`}
          note={`${round(d.precipitation_sum[0], precipDigits(units))} ${u.precip} expected`}
        />
        <Reading term="Humidity" value={`${round(c.relative_humidity_2m)}%`} note={`Cloud cover ${c.cloud_cover}%`} />
        <Reading term="Pressure" value={pressure} />
        <Reading term="UV index" value={round(d.uv_index_max[0])} note="Today’s peak" />
        <Reading
          term="Air quality"
          value={aqi === undefined || aqi === null ? '–' : `AQI ${round(aqi)}`}
          note={aqi === undefined || aqi === null ? (air.error ? 'Unavailable' : 'Loading') : aqiLabel(aqi)}
        />
      </dl>

      <p className="almanac">
        Sunrise {formatClock(d.sunrise[0])}, sunset {formatClock(d.sunset[0])}.{' '}
        <span aria-hidden="true">{moon.glyph}</span> {moon.label}, {moon.illumination}% lit.
      </p>

      <SignalsPanel signals={signals} />
      <MicroclimateStrip place={place} units={units} onPlace={onPlace} />
      <TodayInHistory weather={weather} units={units} />
      <NotificationToggle enabled={notifications} onChange={onNotifications} />
    </div>
  );
}

function Alerts({ maybeUS, alerts, place }) {
  if (!maybeUS) return <p className="aside">Official weather alerts are available for US locations only.</p>;
  if (alerts.loading) return null;
  if (alerts.error) return <p className="aside">Weather alerts are unavailable here. The NWS covers US locations only.</p>;
  if (!alerts.data?.length) return <p className="aside">No active weather alerts for {place.name}.</p>;
  return (
    <section className="alerts" aria-label="Active alerts">
      {alerts.data.map((a) => (
        <details key={a.id} className={`alert severity-${(a.severity ?? 'unknown').toLowerCase()}`}>
          <summary>
            <strong>{a.event}</strong>
            <span>{a.headline}</span>
          </summary>
          <p className="alert-body">{a.description}</p>
          {a.instruction && <p className="alert-body">{a.instruction}</p>}
        </details>
      ))}
    </section>
  );
}
