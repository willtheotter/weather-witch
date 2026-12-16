import { useEffect, useMemo, useState } from 'react';
import BaseTiles from '../../maps/BaseTiles.jsx';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CircleMarker, GeoJSON, MapContainer, Polyline, Tooltip as MapTooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { fireYear, getDroughtHistory, getFireHistory, getTracksNear } from '../../api/history.js';
import { describeFire } from '../../api/fires.js';
import { hasBackend } from '../../api/backend.js';
import { DROUGHT_LEVELS } from '../../api/drought.js';
import { useAsync } from '../../hooks/useAsync.js';
import { getQuakeHistory } from '../../api/quakes.js';
import { getDisasterHistory } from '../../api/disasters.js';
import { summarizeEpisodes } from '../../lib/disasters.js';
import DisasterOverview from './DisasterOverview.jsx';
import StormRecords from './StormRecords.jsx';
import WorldRecord from './WorldRecord.jsx';
import './disasters.css';

// Which history views make sense here: hurricanes only where they happen,
// US-only archives only in the US, earthquakes and the overview everywhere.
const MODES = [
  { id: 'overview', label: 'Overview', available: () => true, fixed: true },
  { id: 'fires', label: 'Wildfires', hazard: 'wildfire', available: (r) => r.coverage.firePerimeters },
  { id: 'storms', label: 'Hurricanes', hazard: 'hurricane', available: (r) => r.hazards.some((h) => h.id === 'hurricane') },
  { id: 'tornado', label: 'Tornadoes', hazard: 'tornado', available: (r) => r.us, records: ['tornado'] },
  { id: 'flood', label: 'Floods', hazard: 'flood', available: (r) => r.us, records: ['flood'] },
  { id: 'heatcold', label: 'Heat and cold', hazard: ['heat', 'winter'], available: (r) => r.us, records: ['heat', 'winter'] },
  { id: 'severe', label: 'Wind and hail', hazard: 'tornado', available: (r) => r.us, records: ['storm'] },
  { id: 'quakes', label: 'Earthquakes', hazard: 'quakes', available: () => true },
  { id: 'drought', label: 'Drought', hazard: 'drought', available: (r) => r.coverage.droughtMonitor },
  { id: 'world', label: 'Worldwide record', available: (r) => !r.us },
];
const LEVEL = { high: 3, medium: 2, low: 1 };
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

function QuakeHistory({ place, theme, colors, units }) {
  const quakes = useAsync(() => getQuakeHistory(place), [place.latitude, place.longitude]);
  const list = quakes.data ?? [];
  const imperial = units === 'imperial';
  const year = (ms) => new Date(ms).getUTCFullYear();
  return (
    <>
      <BaseMap place={place} theme={theme} colors={colors} zoom={6}>
        {list.map((q) => (
          <CircleMarker
            key={q.id}
            center={[q.latitude, q.longitude]}
            radius={Math.max(4, (q.mag - 4) * 6)}
            pathOptions={{ color: 'rgba(0,0,0,0.5)', weight: 1, fillColor: '#e0302b', fillOpacity: 0.45 }}
          >
            <MapTooltip>
              M{q.mag.toFixed(1)}, {year(q.time)}: {q.place}
            </MapTooltip>
          </CircleMarker>
        ))}
      </BaseMap>
      {quakes.loading && <p className="status">Searching the USGS catalog back to 1900…</p>}
      {quakes.error && <p className="aside">Earthquake history is unavailable right now.</p>}
      {quakes.data && !list.length && (
        <p className="aside">No magnitude 5 or larger earthquakes on record within {imperial ? '190 miles' : '300 km'} since 1900.</p>
      )}
      {list.length > 0 && (
        <>
          <p className="history-lead">
            The strongest earthquake on record within {imperial ? '190 miles' : '300 km'} was magnitude {list[0].mag.toFixed(1)} in{' '}
            {year(list[0].time)}, {list[0].place}.
          </p>
          <ol className="storm-list">
            {list.slice(0, 12).map((q) => (
              <li key={q.id}>
                <a href={q.url} target="_blank" rel="noreferrer">
                  M{q.mag.toFixed(1)} ({year(q.time)})
                </a>{' '}
                <span className="aside">{q.place}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="aside">Magnitude 5 and larger since 1900, from the USGS earthquake catalog. Older records are less complete.</p>
    </>
  );
}

export default function HistoryMapsView({ place, theme, colors, region, units }) {
  // Show the views that work here; after the overview, in the order this region's hazards matter.
  const modes = useMemo(() => {
    if (!region) return MODES.filter((m) => m.id !== 'world');
    const rank = (m) => {
      const ids = Array.isArray(m.hazard) ? m.hazard : [m.hazard];
      return Math.max(0, ...ids.map((id) => LEVEL[region.hazards.find((h) => h.id === id)?.level] ?? 0));
    };
    const available = MODES.filter((m) => m.available(region));
    return [...available.filter((m) => m.fixed), ...available.filter((m) => !m.fixed).sort((a, b) => rank(b) - rank(a))];
  }, [region]);
  const [mode, setMode] = useState('overview');
  useEffect(() => {
    if (!modes.some((m) => m.id === mode)) setMode('overview');
  }, [modes, mode]);

  // Loaded once and shared by the overview and the storm-record views.
  const us = region ? region.us : true;
  const records = useAsync(() => (us ? getDisasterHistory(place) : Promise.resolve(null)), [place.latitude, place.longitude, us]);
  const summary = useMemo(() => summarizeEpisodes(records.data?.episodes), [records.data]);
  const quakes = useAsync(() => getQuakeHistory(place).catch(() => null), [place.latitude, place.longitude]);
  const tracks = useAsync(() => (hasBackend && modes.some((m) => m.id === 'storms') ? getTracksNear(place).catch(() => null) : Promise.resolve(null)), [place.latitude, place.longitude, modes]);
  const current = modes.find((m) => m.id === mode) ?? modes[0];

  return (
    <div className="history-maps">
      <h2>Disaster history near {place.name}</h2>
      <div className="segmented segmented-wrap" role="group" aria-label="History view">
        {modes.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === current.id} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      {current.id === 'overview' && (
        <DisasterOverview
          place={place}
          units={units}
          colors={colors}
          summary={summary}
          quakes={quakes.data}
          tracks={tracks.data}
          loading={records.loading || quakes.loading}
          onMode={(id) => setMode(modes.some((m) => m.id === id) ? id : 'overview')}
        />
      )}
      {current.records && (
        <StormRecords
          place={place}
          units={units}
          theme={theme}
          colors={colors}
          episodes={records.data?.episodes}
          kinds={current.records}
          title={current.label}
          loading={records.loading}
          error={records.error}
        />
      )}
      {current.id === 'fires' && <FireHistory place={place} theme={theme} colors={colors} />}
      {current.id === 'storms' && <StormHistory place={place} theme={theme} colors={colors} />}
      {current.id === 'quakes' && <QuakeHistory place={place} theme={theme} colors={colors} units={units} />}
      {current.id === 'drought' && <DroughtHistory place={place} colors={colors} />}
      {current.id === 'world' && <WorldRecord place={place} theme={theme} colors={colors} />}
      {records.data?.truncated && current.records && (
        <p className="aside">This area has so many records that only the 3,000 most severe are shown.</p>
      )}
    </div>
  );
}
