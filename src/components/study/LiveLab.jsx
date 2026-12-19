import { getLandWater, getMarine } from '../../api/environment.js';
import { useAsync } from '../../hooks/useAsync.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { annualHighs, decadeTrend } from '../../lib/climate.js';
import { aqiBand, marineStatus, waterBalance } from '../../lib/environment.js';
import { inRegion } from '../../lib/signals.js';
import { dewPointC, dewPointFeel } from '../../lib/study.js';
import { cToUser, precipDigits, userTempToC } from '../../lib/units.js';
import { compass, round } from '../../utils/format.js';
import { windEventsFor } from '../../lib/windEvents.js';

function Lab({ title, children, onNavigate, tab, cta, onOpenMap, layer, mapCta }) {
  return (
    <aside className="lab" aria-label={`Live lab: ${title}`}>
      <h3>Live lab: {title}</h3>
      {children}
      <p className="lab-links">
        {onNavigate && tab && (
          <button type="button" className="link-button" onClick={() => onNavigate(tab)}>
            {cta}
          </button>
        )}
        {onOpenMap && layer && (
          <button type="button" className="link-button" onClick={() => onOpenMap(layer)}>
            {mapCta}
          </button>
        )}
      </p>
    </aside>
  );
}

function WaterLab({ place, units }) {
  const u = UNIT_SYSTEMS[units];
  const land = useAsync(() => getLandWater(place, units), [place.latitude, place.longitude, units]);
  if (!land.data) return <p className="status">{land.error ? 'Water data is unavailable right now.' : 'Measuring…'}</p>;
  const today = new Date(Date.now() + land.data.utc_offset_seconds * 1000).toISOString().slice(0, 10);
  const b = waterBalance(land.data.daily, today);
  const d = precipDigits(units);
  return (
    <p>
      In the last 30 days {place.name} got {round(b.rain, d)} {u.precip} of rain, while evapotranspiration demand was{' '}
      {round(b.demand, d)} {u.precip}. The land {b.balance < 0 ? 'lost' : 'gained'} about {round(Math.abs(b.balance), d)}{' '}
      {u.precip} of water overall. Which kind of drought would a long run of months like this lead to first?
    </p>
  );
}

function OceanLab({ place, units }) {
  const u = UNIT_SYSTEMS[units];
  const marine = useAsync(() => getMarine(place, units), [place.latitude, place.longitude, units]);
  if (!marine.data) return <p className="status">{marine.error ? 'Ocean data is unavailable right now.' : 'Reading the sea…'}</p>;
  const now = new Date(Date.now() + marine.data.utc_offset_seconds * 1000).toISOString().slice(0, 13) + ':00';
  const status = marineStatus(marine.data.hourly, now);
  if (!status?.seaTemp) return <p>{place.name} is inland. Pick a coastal place to compare sea and air, or explore any coast on the Ocean map.</p>;
  return (
    <p>
      The sea off {place.name} is {round(status.seaTemp)}
      {u.temp} right now. Compare that with today’s air temperature: when the sea is much cooler than the land, expect a sea
      breeze in the afternoon and a marine layer overnight.
    </p>
  );
}

export default function LiveLab({ lab, place, units, weather, onNavigate, region, onOpenMap }) {
  const maps = { onOpenMap };
  const u = UNIT_SYSTEMS[units];
  const f = weather.forecast.data;
  if (!f) return <p className="status">Loading live data for the lab…</p>;
  const c = f.current;

  switch (lab) {
    case 'atmosphere': {
      const elevationM = f.elevation ?? 0;
      const above = Math.exp(-elevationM / 8400) * 100;
      return (
        <Lab title="the air above you" onNavigate={onNavigate} tab="now" cta="See current conditions">
          <p>
            Sea-level pressure in {place.name} is {round(c.pressure_msl)} hPa, {c.pressure_msl >= 1013 ? 'above' : 'below'} the
            1013 hPa average. {place.name} sits about {units === 'imperial' ? `${round(elevationM * 3.281)} ft` : `${round(elevationM)} m`}{' '}
            above sea level, so roughly {round(above)}% of the atmosphere’s mass is above you right now.
          </p>
          <p className="aside">The second figure uses a simple exponential model of air density with height.</p>
        </Lab>
      );
    }
    case 'humidity': {
      const tempC = userTempToC(c.temperature_2m, units);
      const dewC = dewPointC(tempC, c.relative_humidity_2m);
      const dewF = (dewC * 9) / 5 + 32;
      return (
        <Lab title="how moist is the air?" onNavigate={onNavigate} tab="forecast" cta="See the humidity in the forecast">
          <p>
            It’s {round(c.temperature_2m)}
            {u.temp} with {round(c.relative_humidity_2m)}% relative humidity, which works out to a dew point of{' '}
            {round(cToUser(dewC, units))}
            {u.temp}: {dewPointFeel(dewF)}. If the air cooled to {round(cToUser(dewC, units))}
            {u.temp} tonight, you’d see dew or fog.
          </p>
        </Lab>
      );
    }
    case 'wind': {
      const dir = c.wind_direction_10m;
      const coastal = inRegion(place, 'californiaCoast');
      const event = windEventsFor(place)[0];
      const santaAna = event ? weather.signals.find((s) => s.id === event.id) : null;
      return (
        <Lab title="today’s wind" {...maps} layer="wind" mapCta="Watch the wind map">
          <p>
            The wind is from the {compass(dir)} at {round(c.wind_speed_10m)} {u.wind}, gusting to {round(c.wind_gusts_10m)}{' '}
            {u.wind}.
            {coastal && (dir >= 180 && dir <= 315 ? ' That’s onshore flow off the ocean, like a sea breeze.' : dir <= 100 ? ' That’s offshore flow from the interior, the Santa Ana direction.' : '')}
          </p>
          {santaAna && (
            <p>
              <strong>{santaAna.title}:</strong> {santaAna.summary}
            </p>
          )}
          {!event && <p className="aside">No named local wind is tracked here; the downslope winds in this lesson show up in places like Los Angeles, Denver and the Alps.</p>}
        </Lab>
      );
    }
    case 'fronts': {
      const hpa = c.pressure_msl;
      return (
        <Lab title="fronts near you" {...maps} layer="fronts" mapCta="See today’s fronts on the map">
          {Number.isFinite(hpa) ? (
            <p>
              Sea-level pressure in {place.name} is {Math.round(hpa)} hPa, {hpa >= 1020 ? 'on the high side: fair weather is likely' : hpa <= 1005 ? 'on the low side: watch for clouds and rain' : 'close to the average of about 1013'}. Open the map and find the
              nearest front. Which air mass is on your side of it?
            </p>
          ) : (
            <p>Open the map and find the front nearest you. Which side of it are you on, and which way are its symbols pointing?</p>
          )}
          <p className="aside">Watch the time slider: the fronts move from today’s analysis through three days of forecast.</p>
        </Lab>
      );
    }
    case 'water':
      return (
        <Lab title="is the land gaining or losing water?" onNavigate={onNavigate} tab="earth" cta="Explore water on the Environment page" {...maps} layer={region?.coverage.reservoirs ? 'water' : 'drought'} mapCta={region?.coverage.reservoirs ? 'Find the reservoir most below normal' : 'See the drought map'}>
          <WaterLab place={place} units={units} />
        </Lab>
      );
    case 'ocean':
      return (
        <Lab title="sea versus land" onNavigate={onNavigate} tab="earth" cta="See waves and sea temperature" {...maps} layer="ocean" mapCta="Compare sea temperatures on the map">
          <OceanLab place={place} units={units} />
        </Lab>
      );
    case 'climate': {
      const series = weather.climateInUnits ? annualHighs(weather.climateInUnits) : null;
      const rate = series ? decadeTrend(series) : null;
      return (
        <Lab title="your local climate trend" onNavigate={onNavigate} tab="earth" cta="See the warming stripes" {...maps} layer="drought" mapCta="Compare with the drought map">
          {rate === null ? (
            <p className="status">{weather.climate.loading ? 'Averaging every year since 1940…' : 'Not enough history here.'}</p>
          ) : (
            <p>
              Since {series[0].year}, the average daily high in {place.name} has {rate >= 0 ? 'risen' : 'fallen'} about{' '}
              {round(Math.abs(rate), 2)}
              {u.temp} per decade. Is that one place’s weather, or climate? What would you need to look at to decide?
            </p>
          )}
        </Lab>
      );
    }
    case 'air': {
      const aqi = weather.air.data?.current?.us_aqi;
      return (
        <Lab title="the air you’re breathing" onNavigate={onNavigate} tab="earth" cta="Break down today’s pollutants" {...maps} layer={region?.coverage.airMonitors ? 'air' : 'smoke'} mapCta={region?.coverage.airMonitors ? 'Compare air monitors on the map' : 'Watch smoke on the map'}>
          {aqi === undefined || aqi === null ? (
            <p className="status">Air quality data is loading or unavailable.</p>
          ) : (
            <p>
              The AQI in {place.name} is {round(aqi)}, {aqiBand(aqi).label.toLowerCase()}. PM2.5 is{' '}
              {round(weather.air.data.current.pm2_5)} µg/m³ and ozone {round(weather.air.data.current.ozone)} µg/m³. Check back
              in mid-afternoon on a sunny day: has ozone risen?
            </p>
          )}
        </Lab>
      );
    }
    case 'fire': {
      const fire = weather.signals.find((s) => s.id === 'fire-weather');
      return (
        <Lab title="today’s fire weather" onNavigate={onNavigate} tab="hazards" cta="Open Disasters" {...maps} layer="fireDanger" mapCta="See fire danger on the map">
          <p>{fire ? fire.summary : 'Fire weather is loading.'}</p>
          <p className="aside">Which side of the fire behavior triangle does this index measure, and which two does it leave out?</p>
        </Lab>
      );
    }
    case 'microclimate': {
      const hi = f.daily.temperature_2m_max[0];
      const lo = f.daily.temperature_2m_min[0];
      return (
        <Lab title="microclimates" onNavigate={onNavigate} tab="now" cta="Compare nearby places on the Now page" {...maps} layer="temperature" mapCta="See temperatures across the region">
          <p>
            Today {place.name} ranges from {round(lo)}° to {round(hi)}°, a {round(hi - lo)}° swing.
            {' '}The Now page compares nearby high and low ground side by side. Which
            habitats near you would favor heat-tolerant plants, and which cool, foggy ones?
          </p>
        </Lab>
      );
    }
    default:
      return null;
  }
}
