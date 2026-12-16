import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getMarine } from '../../api/environment.js';
import { getTides, nearestTideStation } from '../../api/tides.js';
import { sampleRing } from '../../api/nearby.js';
import { useAsync } from '../../hooks/useAsync.js';
import { marineStatus, seaTrend } from '../../lib/environment.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { dayName, formatClock, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';
import TimeBlock from '../../components/environment/TimeBlock.jsx';

const DIR_WORDS = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' };
const localIso = (data) => `${new Date(Date.now() + data.utc_offset_seconds * 1000).toISOString().slice(0, 13)}:00`;

/** High and low tides at the nearest NOAA station (US coasts). */
function Tides({ place, units, region }) {
  const station = useAsync(() => (region?.us && region?.coastal ? nearestTideStation(place).catch(() => null) : Promise.resolve(null)), [place.latitude, place.longitude, region?.us, region?.coastal]);
  const tides = useAsync(() => (station.data ? getTides(station.data.id, units).catch(() => null) : Promise.resolve(null)), [station.data?.id, units]);
  if (!region?.us || !region?.coastal) return null;
  if (station.loading || tides.loading) return <p className="status">Checking the tide tables…</p>;
  if (!station.data || !tides.data?.length) return null;
  const unit = units === 'metric' ? 'm' : 'ft';
  const next = tides.data.filter((t) => t.time.replace(' ', 'T') >= new Date().toISOString().slice(0, 16)).slice(0, 4);
  const list = next.length ? next : tides.data.slice(0, 4);
  return (
    <>
      <h4>Tides at {station.data.name}</h4>
      <ul className="event-list">
        {list.map((t) => {
          const iso = t.time.replace(' ', 'T');
          return (
            <li key={t.time}>
              <span className="event-mag">{t.high ? '▲' : '▼'}</span>
              <span className="event-name">
                {t.high ? 'High' : 'Low'} tide, {round(t.height, 1)} {unit}
              </span>
              <span className="aside">
                {dayName(iso.slice(0, 10))} {formatClock(iso)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="aside">
        NOAA predictions, {units === 'metric' ? `${round(station.data.km)} km` : `${round(station.data.km * 0.621)} miles`} away, in the station’s local time,
        measured from mean lower low water.
      </p>
    </>
  );
}

export default function OceanView({ place, units, colors, region }) {
  const u = UNIT_SYSTEMS[units];
  const length = units === 'imperial' ? 'ft' : 'm';
  const marineHere = useAsync(() => getMarine(place, units, { pastDays: 30 }), [place.latitude, place.longitude, units]);
  const hereStatus = marineHere.data ? marineStatus(marineHere.data.hourly, localIso(marineHere.data)) : null;

  // Inland but near the sea: use the closest open water in the ring.
  const ring = useAsync(() => sampleRing(place).catch(() => null), [place.latitude, place.longitude]);
  const sea = (ring.data?.ring ?? []).filter((p) => p.elevation !== null && p.elevation <= 0.5).sort((a, b) => a.km - b.km)[0] ?? null;
  const needSea = Boolean(marineHere.data && !hereStatus && sea);
  const marineSea = useAsync(() => (needSea ? getMarine(sea, units, { pastDays: 30 }) : Promise.resolve(null)), [needSea ? `${sea.latitude},${sea.longitude}` : null, units]);

  if (marineHere.error) return <ErrorNote error={marineHere.error} what="ocean conditions" />;
  if (!marineHere.data || (needSea && marineSea.loading)) return <Loading>Reading the sea…</Loading>;

  const marine = hereStatus ? marineHere.data : marineSea.data;
  const status = hereStatus ?? (marine ? marineStatus(marine.hourly, localIso(marine)) : null);
  if (!status) {
    return (
      <p className="aside">
        {place.name} is too far inland for an ocean forecast; there’s no open water within {units === 'imperial' ? '28 miles' : '45 km'}. Try a coastal place, or
        the Ocean layer on the Maps page to explore any coast.
      </p>
    );
  }
  const where = hereStatus ? `off ${place.name}` : `${units === 'imperial' ? `${Math.round(sea.km * 0.621)} miles` : `${sea.km} km`} ${DIR_WORDS[sea.dir]} of ${place.name}`;
  const nowIso = localIso(marine);
  const trend = seaTrend(marine.hourly, nowIso);
  const h = marine.hourly;
  const ahead = h.time.map((t, i) => ({ t, wave: h.wave_height[i], swell: h.swell_wave_height?.[i] })).filter((r, i) => r.t >= nowIso.slice(0, 13) && i % 2 === 0);
  const tick = { fill: colors.mist, fontSize: 12 };
  const tempDelta = (v) => round(Math.abs(v), 1);

  return (
    <div className="ocean">
      <h2>The ocean {where}</h2>
      <TimeBlock time="present" title="The sea right now">
        <dl className="readings readings-compact">
          <div className="reading">
            <dt>Sea temperature</dt>
            <dd>{Number.isFinite(status.seaTemp) ? `${round(status.seaTemp)}${u.temp}` : '–'}</dd>
          </div>
          <div className="reading">
            <dt>Waves now</dt>
            <dd>
              {round(status.waveNow, 1)} {length}
              {status.periodNow ? <small>every {round(status.periodNow)} seconds</small> : null}
            </dd>
          </div>
          <div className="reading">
            <dt>Biggest this week</dt>
            <dd>{status.peak.time ? `${round(status.peak.value, 1)} ${length}` : '–'}</dd>
          </div>
        </dl>
        <Tides place={place} units={units} region={region} />
      </TimeBlock>

      <TimeBlock time="future" title="Waves for the week">
        <div className="chart">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={ahead} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={colors.line} vertical={false} />
              <XAxis dataKey="t" tick={tick} stroke={colors.line} tickFormatter={(t) => dayName(t.slice(0, 10))} interval={11} />
              <YAxis tick={tick} stroke={colors.line} unit={` ${length}`} />
              <Tooltip
                contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
                labelFormatter={(t) => `${dayName(t.slice(0, 10))} ${shortDate(t.slice(0, 10))}, ${formatClock(t)}`}
                formatter={(v, name) => [`${round(v, 1)} ${length}`, name]}
              />
              <Line dataKey="wave" name="Wave height" stroke={colors.rain} dot={false} strokeWidth={2} isAnimationActive={false} />
              <Line dataKey="swell" name="Swell" stroke={colors.mist} dot={false} strokeWidth={1.5} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {status.peak.time && (
          <p className="aside">
            Biggest waves around {dayName(status.peak.time.slice(0, 10), { long: true })} {formatClock(status.peak.time)}. Open-water values a few miles
            offshore; this is not a surf or rip current forecast.
          </p>
        )}
      </TimeBlock>

      <TimeBlock time="past" title="The last month">
        {trend ? (
          <p className="history-lead">
            The sea is {tempDelta(trend.change) < 0.3 ? 'about the same temperature as' : `${tempDelta(trend.change)}${u.temp} ${trend.change > 0 ? 'warmer' : 'cooler'} than`} {trend.days} days ago (
            {round(trend.then)}
            {u.temp} then, {round(trend.now)}
            {u.temp} now).
          </p>
        ) : (
          <p className="aside">Not enough recent sea temperature data here.</p>
        )}
      </TimeBlock>
    </div>
  );
}
