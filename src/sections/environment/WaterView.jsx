import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getLandWater, getRiver } from '../../api/environment.js';
import { useAsync } from '../../hooks/useAsync.js';
import { riverStatus, soilStatus, waterBalance } from '../../lib/environment.js';
import { precipDigits } from '../../lib/units.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { longDate, round, shortDate } from '../../utils/format.js';
import { ErrorNote, Loading } from '../../components/Status.jsx';

export default function WaterView({ place, units, colors }) {
  const u = UNIT_SYSTEMS[units];
  const land = useAsync(() => getLandWater(place, units), [place.latitude, place.longitude, units]);
  const river = useAsync(() => getRiver(place), [place.latitude, place.longitude]);
  const tick = { fill: colors.mist, fontSize: 12 };

  if (land.error) return <ErrorNote error={land.error} what="soil and water data" />;
  if (!land.data) return <Loading>Measuring the water in the ground…</Loading>;

  const now = new Date(Date.now() + land.data.utc_offset_seconds * 1000).toISOString().slice(0, 13);
  const today = now.slice(0, 10);
  const soil = soilStatus(land.data.hourly, `${now}:00`);
  const balance = waterBalance(land.data.daily, today);
  const digits = precipDigits(units);
  const soilRows = land.data.hourly.time
    .map((t, i) => ({ t, top: land.data.hourly.soil_moisture_0_to_1cm[i], deep: land.data.hourly.soil_moisture_9_to_27cm[i] }))
    .filter((_, i) => i % 3 === 0);
  const flow = river.data ? riverStatus(river.data.daily, today) : null;

  return (
    <div className="water">
      <h2>Water in the land</h2>
      <p className="history-lead">
        Over the past 30 days, {round(balance.rain, digits)} {u.precip} of rain fell while the air could have evaporated{' '}
        {round(balance.demand, digits)} {u.precip} from wet ground and plants
        {balance.balance < 0 ? `, a shortfall of ${round(-balance.balance, digits)} ${u.precip}.` : `, a surplus of ${round(balance.balance, digits)} ${u.precip}.`}
      </p>
      {soil && (
        <p>
          The topsoil is {soil.label} right now ({round(soil.now * 100)}% water by volume), {soil.position < 0.15 ? 'near the driest' : soil.position > 0.85 ? 'near the wettest' : 'in the middle of the range'} it’s been this month.
        </p>
      )}
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={soilRows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="t" tick={tick} stroke={colors.line} tickFormatter={(t) => shortDate(t.slice(0, 10))} minTickGap={40} />
            <YAxis tick={tick} stroke={colors.line} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              labelFormatter={(t) => longDate(t.slice(0, 10))}
              formatter={(v, name) => [`${round(v * 100)}%`, name]}
            />
            <ReferenceLine x={soilRows.find((r) => r.t >= `${now}:00`)?.t} stroke={colors.mist} strokeDasharray="3 3" label={{ value: 'now', fill: colors.mist, fontSize: 12 }} />
            <Line dataKey="top" name="Topsoil (0–1 cm)" stroke={colors.ember} dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line dataKey="deep" name="Root zone (9–27 cm)" stroke={colors.rain} dot={false} strokeWidth={2} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-key">
        <span className="key-swatch" style={{ background: colors.ember }} /> Topsoil
        <span className="key-swatch" style={{ background: colors.rain }} /> Root zone
      </p>
      <p className="aside">
        Modeled soil moisture; actual values depend on soil type and irrigation. Topsoil reacts within hours, the root zone
        over weeks.
      </p>

      <h3>Nearest river</h3>
      {river.loading && <p className="status">Checking river flow…</p>}
      {(river.error || (river.data && !flow)) && <p className="aside">No modeled river flow near this point.</p>}
      {flow && (
        <>
          <p>
            Flow is about {round(flow.now, 1)} m³/s
            {flow.ratio !== null &&
              `, ${flow.ratio > 1.5 ? `${round(flow.ratio, 1)}× its 30-day average` : flow.ratio < 0.67 ? `well below its 30-day average` : 'close to its 30-day average'}`}
            . The highest forecast run reaches {round(flow.peak.value, 1)} m³/s around {longDate(flow.peak.date)}.
          </p>
          <div className="chart">
            <ResponsiveContainer width="100%" height={200}>
              <ComposedChart
                data={river.data.daily.time.map((d, i) => ({
                  d,
                  flow: river.data.daily.river_discharge[i],
                  range: [river.data.daily.river_discharge_min?.[i], river.data.daily.river_discharge_max?.[i]],
                }))}
                margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
              >
                <CartesianGrid stroke={colors.line} vertical={false} />
                <XAxis dataKey="d" tick={tick} stroke={colors.line} tickFormatter={shortDate} minTickGap={40} />
                <YAxis tick={tick} stroke={colors.line} />
                <Tooltip
                  contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
                  formatter={(v, name) => [Array.isArray(v) ? `${round(v[0], 1)}–${round(v[1], 1)} m³/s` : `${round(v, 1)} m³/s`, name]}
                />
                <ReferenceLine x={today} stroke={colors.mist} strokeDasharray="3 3" />
                <Area dataKey="range" name="Forecast range" stroke="none" fill={colors.rain} fillOpacity={0.2} isAnimationActive={false} />
                <Line dataKey="flow" name="Flow" stroke={colors.rain} dot={false} strokeWidth={2} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="aside">
            From the Global Flood Awareness System on a 5 km grid; it follows the largest modeled river near this point, which
            may not be the creek closest to you. Not a flood warning service.
          </p>
        </>
      )}
    </div>
  );
}
