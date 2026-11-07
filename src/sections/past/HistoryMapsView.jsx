import { useMemo, useState } from 'react';
import BaseTiles from '../../maps/BaseTiles.jsx';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CircleMarker, GeoJSON, MapContainer, Polyline, Tooltip as MapTooltip } from 'react-leaflet';
import { fireYear, getDroughtHistory, getFireHistory, getTracksNear } from '../../api/history.js';
import { describeFire } from '../../api/fires.js';
import { hasBackend } from '../../api/backend.js';
import { DROUGHT_LEVELS } from '../../api/drought.js';
import { useAsync } from '../../hooks/useAsync.js';

const MODES = [
  { id: 'fires', label: 'Wildfires' },
  { id: 'storms', label: 'Hurricanes' },
  { id: 'drought', label: 'Drought' },
];
const CATEGORY_COLORS = ['#7fb8d8', '#f1d36b', '#f0a54a', '#e8743a', '#d6402b', '#9b1d48'];

function BaseMap({ place, theme, colors, zoom = 8, children }) {
  return (
    <MapContainer key={`${place.latitude},${place.longitude}`} center={[place.latitude, place.longitude]} zoom={zoom} className="map map-short">
      <BaseTiles theme={theme} />
      {children}
      <CircleMarker center={[place.latitude, place.longitude]} radius={5} pathOptions={{ color: colors.night, weight: 2, fillColor: colors.ember, fillOpacity: 1 }} />
    </MapContainer>
  );
}

function FireHistory({ place, theme, colors }) {
  const fires = useAsync(() => getFireHistory(place), [place.latitude, place.longitude]);
  const [year, setYear] = useState('all');
  const years = useMemo(() => {
    const set = new Set((fires.data?.features ?? []).map((f) => fireYear(f.properties)).filter(Boolean));
    return [...set].sort((a, b) => b - a);
  }, [fires.data]);
  const filtered = useMemo(() => {
    if (!fires.data) return null;
    const features = fires.data.features.filter((f) => year === 'all' || fireYear(f.properties) === Number(year));
    return { ...fires.data, features };
  }, [fires.data, year]);

  return (
    <>
      <div className="date-row">
        <label>
          Fire year
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>
      <BaseMap place={place} theme={theme} colors={colors}>
        {filtered && (
          <GeoJSON
            key={`${year}-${filtered.features.length}`}
            data={filtered}
            style={{ color: '#ff6a3d', weight: 1.2, fillColor: '#ff6a3d', fillOpacity: 0.3 }}
            onEachFeature={(feature, layer) => {
              const fire = describeFire(feature.properties);
              const y = fireYear(feature.properties);
              const acres = fire.acres ? `${Math.round(fire.acres).toLocaleString()} acres` : 'size unknown';
              layer.bindTooltip(`${fire.name}${y ? ` (${y})` : ''}: ${acres}`);
            }}
          />
        )}
      </BaseMap>
      <p className="aside">
        {fires.loading && 'Loading fire perimeters… '}
        {fires.error && `Fire history is unavailable: ${fires.error.message}. `}
        {filtered && `${filtered.features.length} perimeters shown. `}
        Interagency perimeters cover the US, complete from 2021 with certified older fires where available.
      </p>
    </>
  );
}

function StormHistory({ place, theme, colors }) {
  const tracks = useAsync(() => getTracksNear(place), [place.latitude, place.longitude]);
  const [selected, setSelected] = useState(null);
  const storms = tracks.data?.storms ?? [];
  if (!hasBackend) return <p className="aside">Hurricane history needs the Weather Witch backend (see the README).</p>;

  return (
    <>
      <BaseMap place={place} theme={theme} colors={colors} zoom={5}>
        {storms.map((s) => (
          <Polyline
            key={s.id}
            positions={s.track.map(([lat, lon]) => [lat, lon])}
            pathOptions={{
              color: CATEGORY_COLORS[s.category] ?? colors.mist,
              weight: s.id === selected ? 4 : 2,
              opacity: selected && s.id !== selected ? 0.35 : 0.9,
            }}
            eventHandlers={{ click: () => setSelected(s.id) }}
          >
            <MapTooltip>
              {s.name} {s.season}: {s.categoryLabel}, closest {Math.round(s.closestKm)} km
            </MapTooltip>
          </Polyline>
        ))}
      </BaseMap>
      {tracks.loading && <p className="status">Finding storms that passed nearby…</p>}
      {tracks.error && <p className="aside">Hurricane history is unavailable right now.</p>}
      {!tracks.loading && !tracks.error && !storms.length && (
        <p className="aside">No tropical storms or hurricanes on record passed within 300 km of {place.name}.</p>
      )}
      {storms.length > 0 && (
        <ol className="storm-list">
          {storms.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={s.id === selected} onClick={() => setSelected(s.id)}>
                <span className="key-swatch" style={{ background: CATEGORY_COLORS[s.category] ?? colors.mist }} />
                {s.name} ({s.season}) <span className="aside">{s.categoryLabel}, passed {Math.round(s.closestKm)} km away</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="aside">Tracks from NOAA’s IBTrACS archive, tropical-storm strength and above. Colors show peak strength.</p>
    </>
  );
}

function DroughtHistory({ place, colors }) {
  const history = useAsync(() => getDroughtHistory(place), [place.latitude, place.longitude]);
  if (!hasBackend) return <p className="aside">The drought timeline needs the Weather Witch backend (see the README).</p>;
  if (history.loading) return <p className="status">Loading weekly drought maps since 2000…</p>;
  if (history.error || !history.data?.weeks?.length) {
    return <p className="aside">The drought timeline covers US counties only, and isn’t available for this place.</p>;
  }
  const { weeks, county } = history.data;
  const worst = weeks.reduce((a, b) => (b.d3 > a.d3 ? b : a));
  const tick = { fill: colors.mist, fontSize: 12 };
  return (
    <>
      <p className="history-lead">
        Share of {county} in drought each week since {weeks[0].date.slice(0, 4)}.
        {worst.d3 > 0 && ` Extreme drought peaked at ${Math.round(worst.d3)}% of the county in ${worst.date.slice(0, 7)}.`}
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={weeks} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid stroke={colors.line} vertical={false} />
            <XAxis dataKey="date" tick={tick} stroke={colors.line} tickFormatter={(d) => d.slice(0, 4)} minTickGap={40} />
            <YAxis tick={tick} stroke={colors.line} domain={[0, 100]} unit="%" />
            <Tooltip
              contentStyle={{ background: colors.surface, border: `1px solid ${colors.line}`, color: colors.moonlight }}
              formatter={(v, name) => [`${Math.round(v)}%`, name]}
            />
            {[1, 2, 3, 4].map((dm) => (
              <Area
                key={dm}
                dataKey={`d${dm}`}
                name={`${DROUGHT_LEVELS[dm].label} or worse`}
                stroke="none"
                fill={DROUGHT_LEVELS[dm].color}
                fillOpacity={0.85}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ul className="legend">
        {DROUGHT_LEVELS.slice(1).map((l) => (
          <li key={l.dm}>
            <span className="key-swatch" style={{ background: l.color }} />
            {l.label} or worse
          </li>
        ))}
      </ul>
      <p className="aside">Weekly county statistics from the US Drought Monitor.</p>
    </>
  );
}

export default function HistoryMapsView({ place, theme, colors }) {
  const [mode, setMode] = useState('fires');
  return (
    <div className="history-maps">
      <h2>Fire, storm and drought history near {place.name}</h2>
      <div className="segmented" role="group" aria-label="History layer">
        {MODES.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      {mode === 'fires' && <FireHistory place={place} theme={theme} colors={colors} />}
      {mode === 'storms' && <StormHistory place={place} theme={theme} colors={colors} />}
      {mode === 'drought' && <DroughtHistory place={place} colors={colors} />}
    </div>
  );
}
