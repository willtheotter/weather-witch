import { Suspense, lazy } from 'react';
import { UNIT_SYSTEMS } from '../config.js';
import { compass, formatClock, round } from '../utils/format.js';
import { moonPhase } from '../utils/moon.js';
import { precipDigits } from '../lib/units.js';
import { ErrorNote, Loading } from '../components/Status.jsx';
import AlertsBanner from '../components/AlertsBanner.jsx';
import RainNowcast from '../components/RainNowcast.jsx';
import HourlyStrip from '../components/HourlyStrip.jsx';
import DaylightArc from '../components/DaylightArc.jsx';
import { daylight, uvLevel } from '../lib/daylight.js';
import SinceLastVisit from '../components/SinceLastVisit.jsx';
import HazardTiles from '../components/HazardTiles.jsx';
import SignalsPanel from '../components/SignalsPanel.jsx';
import MicroclimateStrip from '../components/MicroclimateStrip.jsx';
import TodayInHistory from '../components/TodayInHistory.jsx';
import NotificationToggle from '../components/NotificationToggle.jsx';
import ComparePlaces from '../components/ComparePlaces.jsx';

// The astronomy library loads only when this section appears.
const SkyReading = lazy(() => import('../components/sky/SkyReading.jsx'));
const StarSigns = lazy(() => import('../components/sky/StarSigns.jsx'));

function Reading({ term, value, note, tone }) {
  return (
    <div className="reading">
      <dt>{term}</dt>
      <dd className={tone ? `tone-${tone}` : undefined}>
        {value}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

/**
 * Present: what is, right here, right now. In order of urgency:
 * official alerts, rain in the next hour, what changed since your last visit,
 * the conditions, the hazards that matter in this region, local signals,
 * nearby places and today against history. (The witch's reading lives on
 * Future now, since it's a forecast.)
 */
export default function PresentSection({ place, units, weather, region, saved, onPlace, onOpenMap, notifications, onNotifications, refresh }) {
  const { forecast, alerts, signals } = weather;
  const u = UNIT_SYSTEMS[units];

  if (forecast.error) return <ErrorNote error={forecast.error} what="current weather" />;
  if (!forecast.data) return <Loading>Reading the sky over {place.name}…</Loading>;

  const { current: c, daily: d } = forecast.data;
  const moon = moonPhase();
  const day = daylight(forecast.data);
  const uv = uvLevel(d.uv_index_max[0]);
  const pressure = units === 'imperial' ? `${round(c.pressure_msl * 0.02953, 2)} inHg` : `${round(c.pressure_msl)} hPa`;

  return (
    <div className="now present">
      {forecast.data.__stale && (
        <p className="status status-error" role="status">
          You’re offline. Showing the forecast saved at{' '}
          {new Date(forecast.data.__staleTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
        </p>
      )}

      <AlertsBanner alerts={alerts} region={region} place={place} />
      <RainNowcast place={place} units={units} refresh={refresh} />
      <SinceLastVisit place={place} forecast={forecast.data} alerts={alerts.data} />

      <HourlyStrip forecast={forecast.data} />

      <section className="conditions" aria-labelledby="conditions-title">
        <h2 id="conditions-title">Conditions</h2>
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
          <Reading term="UV index" value={round(d.uv_index_max[0])} note={uv ? `${uv.label}, today’s peak` : 'Today’s peak'} tone={uv && `uv-${uv.tone}`} />
          <Reading term="Moon" value={moon.label} note={`${moon.illumination}% lit`} />
        </dl>
        {day ? (
          <DaylightArc day={day} />
        ) : (
          <p className="almanac">
            Sunrise {formatClock(d.sunrise[0])}, sunset {formatClock(d.sunset[0])}.
          </p>
        )}
      </section>

      <HazardTiles place={place} region={region} weather={weather} units={units} onOpenMap={onOpenMap} />
      <SignalsPanel signals={signals} />
      <ComparePlaces place={place} saved={saved} units={units} onPlace={onPlace} />
      <MicroclimateStrip place={place} units={units} onPlace={onPlace} />
      <Suspense fallback={<p className="status">Reading the stars…</p>}>
        <SkyReading place={place} forecast={forecast.data} />
        <StarSigns place={place} forecast={forecast.data} />
      </Suspense>
      <TodayInHistory weather={weather} units={units} />
      <NotificationToggle enabled={notifications} onChange={onNotifications} place={place} savedPlaces={saved?.places ?? []} />
    </div>
  );
}
