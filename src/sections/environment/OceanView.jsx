import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getMarine } from '../../api/environment.js';
import { useAsync } from '../../hooks/useAsync.js';
import { marineStatus } from '../../lib/environment.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { dayName, formatClock, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';

export default function OceanView({ place, units, colors }) {
  const u = UNIT_SYSTEMS[units];
  const length = units === 'imperial' ? 'ft' : 'm';
  const marine = useAsync(() => getMarine(place, units), [place.latitude, place.longitude, units]);
  if (marine.error) return <ErrorNote error={marine.error} what="ocean conditions" />;
  if (!marine.data) return <Loading>Reading the sea…</Loading>;

  const nowIso = new Date(Date.now() + marine.data.utc_offset_seconds * 1000).toISOString().slice(0, 13) + ':00';
  const status = marineStatus(marine.data.hourly, nowIso);
  if (!status) return <p className="aside">{place.name} is inland, so there’s no ocean forecast here. Try a coastal place.</p>;

  const h = marine.data.hourly;
  const rows = h.time.map((t, i) => ({ t, wave: h.wave_height[i], swell: h.swell_wave_height?.[i] })).filter((_, i) => i % 2 === 0);
  const tick = { fill: colors.mist, fontSize: 12 };

  return (
    <div className="ocean">
      <h2>The ocean off {place.name}</h2>
      <dl className="readings readings-compact">
        <div className="reading">
          <dt>Sea temperature</dt>
          <dd>
            {round(status.seaTemp)}
            {u.temp}
          </dd>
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
          <dd>
            {status.peak.time ? `${round(status.peak.value, 1)} ${length}` : '–'}
            {status.peak.time && (
              <small>
                {dayName(status.peak.time.slice(0, 10))} {formatClock(status.peak.time)}
              </small>
            )}
          </dd>
        </div>
      </dl>
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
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
      <p className="aside">
        Open-water values a few miles offshore. Surf at a given beach depends on its shape and the swell direction, and this
        is not a rip current or surf safety forecast.
      </p>
    </div>
  );
}
